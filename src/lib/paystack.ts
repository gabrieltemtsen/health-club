import crypto from "node:crypto";

// ────────────────────────────────────────────────────────────────────────────
// Paystack.
//
// The secret key never leaves the server. Transactions are initialised
// server-side, and fulfilment happens on the webhook (with a verify-by-
// reference fallback for when the user lands back on the success page before
// the webhook arrives).
// ────────────────────────────────────────────────────────────────────────────

const BASE = "https://api.paystack.co";

function secretKey(): string {
  const key = process.env.PAYSTACK_SECRET_KEY;
  if (!key) throw new Error("PAYSTACK_SECRET_KEY is not set");
  return key;
}

export interface InitResult {
  authorization_url: string;
  access_code: string;
  reference: string;
}

export async function initializeTransaction(params: {
  email: string;
  amountKobo: number;
  reference: string;
  callbackUrl: string;
  metadata?: Record<string, unknown>;
}): Promise<InitResult> {
  const res = await fetch(`${BASE}/transaction/initialize`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${secretKey()}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      email: params.email,
      amount: params.amountKobo,
      reference: params.reference,
      callback_url: params.callbackUrl,
      currency: "NGN",
      channels: ["card", "bank", "ussd", "bank_transfer", "mobile_money"],
      metadata: params.metadata ?? {},
    }),
    cache: "no-store",
  });

  const json = (await res.json()) as {
    status: boolean;
    message: string;
    data?: InitResult;
  };

  if (!json.status || !json.data) {
    throw new Error(`Paystack init failed: ${json.message}`);
  }
  return json.data;
}

export interface VerifyResult {
  status: string; // "success" | "failed" | "abandoned"
  reference: string;
  amount: number;
  channel?: string;
  paid_at?: string;
  customer?: { email?: string };
  metadata?: Record<string, unknown>;
}

export async function verifyTransaction(
  reference: string
): Promise<VerifyResult | null> {
  const res = await fetch(
    `${BASE}/transaction/verify/${encodeURIComponent(reference)}`,
    {
      headers: { Authorization: `Bearer ${secretKey()}` },
      cache: "no-store",
    }
  );
  const json = (await res.json()) as {
    status: boolean;
    data?: VerifyResult;
  };
  return json.status && json.data ? json.data : null;
}

/**
 * Verifies the x-paystack-signature header against the RAW request body.
 * The body must be the exact bytes Paystack sent — re-serialising parsed JSON
 * will change key order or whitespace and the HMAC will not match.
 */
export function isValidWebhookSignature(
  rawBody: string,
  signature: string | null
): boolean {
  if (!signature) return false;
  const expected = crypto
    .createHmac("sha512", secretKey())
    .update(rawBody, "utf8")
    .digest("hex");

  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(signature, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

// ── Subscriptions ───────────────────────────────────────────────────────────

/** Monthly coaching price in kobo, before any discount. */
export function subscriptionPriceKobo(): number {
  const raw = Number(process.env.NEXT_PUBLIC_SUBSCRIPTION_KOBO ?? 150000);
  return Number.isFinite(raw) && raw > 0 ? Math.round(raw) : 150000;
}

/**
 * Finds a monthly coaching plan at the given price on Paystack, creating it if
 * it doesn't exist.
 *
 * There is one Paystack plan per distinct price, because a subscription is
 * bound to a plan and a plan's amount is fixed — that's how a percentage
 * discount becomes a recurring discount. A 30% code produces (and then reuses)
 * a "… — 30% off" plan at ₦1,050.
 *
 * Doing this on demand means no dashboard step to forget and no plan code to
 * mistype into an env var. Results are cached per-price for the lifetime of the
 * serverless instance.
 */
const cachedPlanCodes = new Map<number, string>();

function planNameFor(amountKobo: number, percentOff: number): string {
  const base = "Health Club Coaching (monthly)";
  return percentOff > 0 ? `${base} — ${percentOff}% off` : base;
}

export async function ensureSubscriptionPlan(
  amountKobo: number = subscriptionPriceKobo(),
  percentOff = 0
): Promise<string> {
  // An explicitly configured plan code only applies to the undiscounted price;
  // a discounted subscription still needs its own plan.
  if (process.env.PAYSTACK_PLAN_CODE && percentOff === 0) {
    return process.env.PAYSTACK_PLAN_CODE;
  }

  const cached = cachedPlanCodes.get(amountKobo);
  if (cached) return cached;

  const name = planNameFor(amountKobo, percentOff);

  const listRes = await fetch(`${BASE}/plan?perPage=100`, {
    headers: { Authorization: `Bearer ${secretKey()}` },
    cache: "no-store",
  });
  const list = (await listRes.json()) as {
    status: boolean;
    data?: { plan_code: string; name: string; amount: number; interval: string }[];
  };

  // Match on amount and interval rather than name — the amount is what the
  // customer is actually charged, and it's the field that must be right.
  const existing = list.data?.find(
    (p) => p.amount === amountKobo && p.interval === "monthly"
  );
  if (existing) {
    cachedPlanCodes.set(amountKobo, existing.plan_code);
    return existing.plan_code;
  }

  const createRes = await fetch(`${BASE}/plan`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${secretKey()}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      name,
      amount: amountKobo,
      interval: "monthly",
      currency: "NGN",
      description: "Weekly check-ins, recalculated targets and an AI coach.",
    }),
  });
  const created = (await createRes.json()) as {
    status: boolean;
    message: string;
    data?: { plan_code: string };
  };
  if (!created.status || !created.data) {
    throw new Error(`Paystack plan create failed: ${created.message}`);
  }

  cachedPlanCodes.set(amountKobo, created.data.plan_code);
  return created.data.plan_code;
}

/** Initialises a transaction that starts a recurring subscription. */
export async function initializeSubscription(params: {
  email: string;
  reference: string;
  callbackUrl: string;
  planCode: string;
  metadata?: Record<string, unknown>;
}): Promise<InitResult> {
  const res = await fetch(`${BASE}/transaction/initialize`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${secretKey()}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      email: params.email,
      reference: params.reference,
      callback_url: params.callbackUrl,
      plan: params.planCode,
      // Card only: bank transfer and USSD are one-off rails and can't carry a
      // recurring mandate, so offering them here produces a subscription that
      // silently never renews.
      channels: ["card"],
      metadata: params.metadata ?? {},
    }),
    cache: "no-store",
  });

  const json = (await res.json()) as {
    status: boolean;
    message: string;
    data?: InitResult;
  };
  if (!json.status || !json.data) {
    throw new Error(`Paystack subscription init failed: ${json.message}`);
  }
  return json.data;
}

export async function disableSubscription(
  subscriptionCode: string,
  emailToken: string
): Promise<boolean> {
  const res = await fetch(`${BASE}/subscription/disable`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${secretKey()}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ code: subscriptionCode, token: emailToken }),
  });
  const json = (await res.json()) as { status: boolean; message: string };
  if (!json.status) console.error("[paystack] disable failed:", json.message);
  return json.status;
}

export function newReference(): string {
  return `hc_${Date.now().toString(36)}_${crypto
    .randomBytes(6)
    .toString("hex")}`;
}
