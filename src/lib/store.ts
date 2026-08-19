import fs from "node:fs/promises";
import path from "node:path";
import type { Intake, Plan } from "./engine/types";
import type { Subscriber } from "./subscriber";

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
  /** The most recent Paystack reference for this order. */
  reference: string;
  /**
   * Every reference ever used for this order.
   *
   * Paystack rejects a reference it has already seen, so each payment attempt
   * needs a fresh one — otherwise a customer who abandons the Paystack page and
   * comes back is permanently unable to pay. We keep the history so a webhook
   * or verify callback naming an older reference still resolves to this order.
   */
  references?: string[];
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
  /** The last Paystack initialise error, so /admin can show why pay failed. */
  lastCheckoutError?: string;

  // ── Abandoned-checkout reminders ──
  /** How many nudges this order has had. Hard-capped; see lib/reminders.ts. */
  remindersSent?: number;
  lastReminderAt?: string;
  /** Set by the one-click unsubscribe link. Never emailed again. */
  remindersUnsubscribed?: boolean;
  /** Set when a reminder is followed by payment, so recovery is measurable. */
  recoveredFromReminder?: boolean;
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
    // Index every reference this order has used, so a late webhook naming an
    // earlier attempt still finds it.
    const refs = new Set([order.reference, ...(order.references ?? [])]);
    for (const ref of refs) {
      if (ref) await redis(["SET", `ref:${ref}`, order.id]);
    }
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
  return (
    Object.values(db).find(
      (o) => o.reference === reference || o.references?.includes(reference)
    ) ?? null
  );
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

// ── Subscribers ─────────────────────────────────────────────────────────────

const SUB_FILE = path.join(DATA_DIR, "subscribers.json");

function subKey(email: string) {
  return `sub:${email.toLowerCase().trim()}`;
}

async function readSubFile(): Promise<Record<string, Subscriber>> {
  try {
    return JSON.parse(await fs.readFile(SUB_FILE, "utf8"));
  } catch {
    return {};
  }
}

export async function saveSubscriber(sub: Subscriber): Promise<void> {
  const email = sub.email.toLowerCase().trim();
  const record = { ...sub, email };

  if (useRedis) {
    await redis(["SET", subKey(email), JSON.stringify(record)]);
    await redis(["SADD", "subscribers", email]);
    return;
  }
  const db = await readSubFile();
  db[email] = record;
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(SUB_FILE, JSON.stringify(db, null, 2), "utf8");
}

export async function getSubscriber(email: string): Promise<Subscriber | null> {
  const key = email.toLowerCase().trim();
  if (useRedis) {
    const raw = (await redis(["GET", subKey(key)])) as string | null;
    return raw ? (JSON.parse(raw) as Subscriber) : null;
  }
  return (await readSubFile())[key] ?? null;
}

export async function updateSubscriber(
  email: string,
  patch: Partial<Subscriber>
): Promise<Subscriber | null> {
  const existing = await getSubscriber(email);
  if (!existing) return null;
  const merged = { ...existing, ...patch };
  await saveSubscriber(merged);
  return merged;
}

export async function listSubscribers(): Promise<Subscriber[]> {
  if (useRedis) {
    const emails = (await redis(["SMEMBERS", "subscribers"])) as string[] | null;
    if (!emails?.length) return [];
    const raws = (await redis([
      "MGET",
      ...emails.map((e) => subKey(e)),
    ])) as (string | null)[];
    return raws
      .filter((r): r is string => Boolean(r))
      .map((r) => JSON.parse(r) as Subscriber);
  }
  return Object.values(await readSubFile());
}

/** Finds a subscriber by their Paystack subscription code (for webhooks). */
export async function getSubscriberBySubscriptionCode(
  code: string
): Promise<Subscriber | null> {
  const all = await listSubscribers();
  return all.find((s) => s.paystackSubscriptionCode === code) ?? null;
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
