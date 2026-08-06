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

export function newReference(): string {
  return `hc_${Date.now().toString(36)}_${crypto
    .randomBytes(6)
    .toString("hex")}`;
}
