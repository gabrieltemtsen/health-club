import { NextResponse } from "next/server";
import { findOrRecoverOrder, fulfilOrder } from "@/lib/fulfil";
import { isValidWebhookSignature } from "@/lib/paystack";
import { trackEvent, updateOrder } from "@/lib/store";

export const runtime = "nodejs";
export const maxDuration = 60;
// The signature is computed over the raw bytes, so this route must never be
// cached or transformed.
export const dynamic = "force-dynamic";

/**
 * Paystack webhook — the authoritative fulfilment trigger.
 *
 * Paystack expects a 200 within a few seconds and retries for up to 72 hours
 * on failure, so this returns fast and treats fulfilment as idempotent work.
 */
export async function POST(req: Request) {
  // Must read the raw text, not req.json(). Re-serialising parsed JSON changes
  // whitespace and key order, and the HMAC will not match.
  const raw = await req.text();
  const signature = req.headers.get("x-paystack-signature");

  if (!isValidWebhookSignature(raw, signature)) {
    console.warn("[webhook] rejected: bad signature");
    return new NextResponse("Invalid signature", { status: 401 });
  }

  let event: { event?: string; data?: Record<string, unknown> };
  try {
    event = JSON.parse(raw);
  } catch {
    return new NextResponse("Bad payload", { status: 400 });
  }

  const data = event.data ?? {};
  const reference = String(data.reference ?? "");

  if (event.event !== "charge.success") {
    // Acknowledge everything else so Paystack stops retrying it.
    return NextResponse.json({ received: true });
  }

  const { order } = await findOrRecoverOrder(reference);
  if (!order) {
    console.warn("[webhook] no order for reference", reference);
    // 200 anyway: retrying won't conjure an order, and a 500 here would have
    // Paystack hammering us hourly for three days.
    return NextResponse.json({ received: true });
  }

  const amountKobo = Number(data.amount ?? order.amountKobo);
  const channel = data.channel ? String(data.channel) : undefined;

  // Guard against a tampered or partial charge.
  if (amountKobo < order.amountKobo) {
    console.error("[webhook] underpayment", reference, amountKobo, order.amountKobo);
    await updateOrder(order.id, { status: "failed" });
    await trackEvent("underpayment");
    return NextResponse.json({ received: true });
  }

  await fulfilOrder(order.id, { channel, amountKobo });
  return NextResponse.json({ received: true });
}
