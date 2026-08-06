import fs from "node:fs/promises";
import path from "node:path";
import type { Intake, Plan } from "./engine/types";

// ────────────────────────────────────────────────────────────────────────────
// Storage.
//
// Two backends behind one interface:
//   • Upstash Redis (REST, no SDK needed) when the env vars are present.
//   • A local JSON file otherwise.
//
// On Vercel the filesystem is ephemeral, so production MUST set Upstash. The
// app logs a loud warning if it doesn't.
// ────────────────────────────────────────────────────────────────────────────

export type OrderStatus = "preview" | "pending" | "paid" | "delivered" | "failed";

export interface Order {
  id: string;
  reference: string;
  createdAt: string;
  paidAt?: string;
  deliveredAt?: string;
  status: OrderStatus;
  email: string;
  name: string;
  phone?: string;
  /** Kobo actually charged (0 for a fully-discounted promo order). */
  amountKobo: number;
  promoCode?: string;
  channel?: string;
  intake: Intake;
  plan?: Plan;
  /** Where the visitor came from, for attribution. */
  source?: string;
  emailError?: string;
}

const REDIS_URL = process.env.UPSTASH_REDIS_REST_URL;
const REDIS_TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN;
const useRedis = Boolean(REDIS_URL && REDIS_TOKEN);

const DATA_DIR = path.join(process.cwd(), ".data");
const DATA_FILE = path.join(DATA_DIR, "orders.json");

if (!useRedis && process.env.NODE_ENV === "production") {
  console.warn(
    "[store] No Upstash Redis configured. Orders will be written to disk, " +
      "which is WIPED between requests on serverless hosts like Vercel. " +
      "Set UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN."
  );
}

// ── Redis (REST) ────────────────────────────────────────────────────────────

async function redis(command: unknown[]): Promise<unknown> {
  const res = await fetch(REDIS_URL!, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${REDIS_TOKEN}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(command),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Redis error ${res.status}: ${await res.text()}`);
  const json = (await res.json()) as { result: unknown };
  return json.result;
}

// ── File fallback ───────────────────────────────────────────────────────────

async function readFileDb(): Promise<Record<string, Order>> {
  try {
    return JSON.parse(await fs.readFile(DATA_FILE, "utf8"));
  } catch {
    return {};
  }
}

async function writeFileDb(db: Record<string, Order>) {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(DATA_FILE, JSON.stringify(db, null, 2), "utf8");
}

// ── Public API ──────────────────────────────────────────────────────────────

export async function saveOrder(order: Order): Promise<void> {
  if (useRedis) {
    await redis(["SET", `order:${order.id}`, JSON.stringify(order)]);
    await redis(["SET", `ref:${order.reference}`, order.id]);
    await redis(["ZADD", "orders", String(Date.parse(order.createdAt)), order.id]);
    return;
  }
  const db = await readFileDb();
  db[order.id] = order;
  await writeFileDb(db);
}

export async function getOrder(id: string): Promise<Order | null> {
  if (useRedis) {
    const raw = (await redis(["GET", `order:${id}`])) as string | null;
    return raw ? (JSON.parse(raw) as Order) : null;
  }
  const db = await readFileDb();
  return db[id] ?? null;
}

export async function getOrderByReference(
  reference: string
): Promise<Order | null> {
  if (useRedis) {
    const id = (await redis(["GET", `ref:${reference}`])) as string | null;
    return id ? getOrder(id) : null;
  }
  const db = await readFileDb();
  return Object.values(db).find((o) => o.reference === reference) ?? null;
}

export async function listOrders(limit = 500): Promise<Order[]> {
  if (useRedis) {
    const ids = (await redis(["ZREVRANGE", "orders", "0", String(limit - 1)])) as
      | string[]
      | null;
    if (!ids?.length) return [];
    const raws = (await redis([
      "MGET",
      ...ids.map((i) => `order:${i}`),
    ])) as (string | null)[];
    return raws
      .filter((r): r is string => Boolean(r))
      .map((r) => JSON.parse(r) as Order);
  }
  const db = await readFileDb();
  return Object.values(db)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, limit);
}

export async function updateOrder(
  id: string,
  patch: Partial<Order>
): Promise<Order | null> {
  const existing = await getOrder(id);
  if (!existing) return null;
  const merged = { ...existing, ...patch };
  await saveOrder(merged);
  return merged;
}

/** Counts a funnel event. Cheap, aggregate-only, no personal data. */
export async function trackEvent(name: string): Promise<void> {
  const day = new Date().toISOString().slice(0, 10);
  try {
    if (useRedis) {
      await redis(["HINCRBY", `stats:${day}`, name, "1"]);
      await redis(["HINCRBY", "stats:all", name, "1"]);
      return;
    }
    const file = path.join(DATA_DIR, "stats.json");
    let stats: Record<string, Record<string, number>> = {};
    try {
      stats = JSON.parse(await fs.readFile(file, "utf8"));
    } catch {
      /* first write */
    }
    stats[day] ??= {};
    stats[day][name] = (stats[day][name] ?? 0) + 1;
    await fs.mkdir(DATA_DIR, { recursive: true });
    await fs.writeFile(file, JSON.stringify(stats, null, 2), "utf8");
  } catch (err) {
    // Analytics must never break a checkout.
    console.error("[store] trackEvent failed", err);
  }
}

export async function readStats(): Promise<Record<string, Record<string, number>>> {
  if (useRedis) {
    const out: Record<string, Record<string, number>> = {};
    for (let i = 0; i < 30; i++) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const day = d.toISOString().slice(0, 10);
      const raw = (await redis(["HGETALL", `stats:${day}`])) as string[] | null;
      if (raw?.length) {
        const obj: Record<string, number> = {};
        for (let j = 0; j < raw.length; j += 2) obj[raw[j]] = Number(raw[j + 1]);
        out[day] = obj;
      }
    }
    return out;
  }
  try {
    return JSON.parse(
      await fs.readFile(path.join(DATA_DIR, "stats.json"), "utf8")
    );
  } catch {
    return {};
  }
}

export const storageBackend = useRedis ? "upstash-redis" : "local-file";
