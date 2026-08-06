import { NextResponse } from "next/server";
import { sendWelcomeEmail } from "@/lib/email";
import { findOrRecoverOrder, fulfilOrder } from "@/lib/fulfil";
import { isValidWebhookSignature } from "@/lib/paystack";
import {
  getOrder,
  getSubscriber,
  getSubscriberBySubscriptionCode,
  saveSubscriber,
  trackEvent,
  updateOrder,
} from "@/lib/store";
import { newSubscriber } from "@/lib/subscriber";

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

  // ── Subscription lifecycle ───────────────────────────────────────────────
  if (event.event?.startsWith("subscription.") || event.event === "invoice.update") {
    await handleSubscriptionEvent(event.event, data);
    return NextResponse.json({ received: true });
  }

  if (event.event !== "charge.success") {
    // Acknowledge everything else so Paystack stops retrying it.
    return NextResponse.json({ received: true });
  }

  // A charge carrying a plan is a subscription payment (first or renewal),
  // not a one-off plan purchase. Route it accordingly.
  if (data.plan && typeof data.plan === "object") {
    await handleSubscriptionCharge(data);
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

// ── Subscription handling ───────────────────────────────────────────────────

function monthFromNow(from?: string): string {
  const d = from ? new Date(from) : new Date();
  d.setMonth(d.getMonth() + 1);
  return d.toISOString();
}

/**
 * A successful charge against a plan — either the first payment or a monthly
 * renewal. Both mean the same thing: access runs for another month.
 */
async function handleSubscriptionCharge(data: Record<string, unknown>) {
  const customer = data.customer as { email?: string; customer_code?: string } | undefined;
  const email = customer?.email?.toLowerCase();
  if (!email) return;

  const existing = await getSubscriber(email);
  const sub =
    existing ??
    newSubscriber(email, (data.metadata as { name?: string })?.name ?? email);

  sub.status = "active";
  sub.paystackCustomerCode = customer?.customer_code ?? sub.paystackCustomerCode;
  sub.subscribedAt ??= new Date().toISOString();
  sub.periodEnd = monthFromNow(String(data.paid_at ?? ""));
  sub.cancelledAt = undefined;

  // Backfill the plan link if they subscribed before we saw their order.
  if (!sub.planId) {
    const orderId = (data.metadata as { orderId?: string })?.orderId;
    if (orderId) {
      const order = await getOrder(orderId);
      if (order) {
        sub.planId = order.id;
        sub.intake = order.intake;
        sub.name = order.name;
      }
    }
  }

  await saveSubscriber(sub);
  await trackEvent(existing?.subscribedAt ? "subscription_renewed" : "subscription_created");

  if (!existing?.subscribedAt) {
    try {
      await sendWelcomeEmail(sub.email, sub.name);
    } catch (err) {
      console.error("[webhook] welcome email failed", err);
    }
  }
}

async function handleSubscriptionEvent(
  eventName: string,
  data: Record<string, unknown>
) {
  const customer = data.customer as { email?: string } | undefined;
  const code = String(data.subscription_code ?? "");

  const sub =
    (customer?.email ? await getSubscriber(customer.email.toLowerCase()) : null) ??
    (code ? await getSubscriberBySubscriptionCode(code) : null);
  if (!sub) return;

  switch (eventName) {
    case "subscription.create":
      sub.paystackSubscriptionCode = code || sub.paystackSubscriptionCode;
      // Required to cancel later — Paystack won't disable without it, and
      // there's no way to fetch it back afterwards.
      sub.paystackEmailToken = String(data.email_token ?? sub.paystackEmailToken ?? "");
      sub.status = "active";
      sub.periodEnd = data.next_payment_date
        ? new Date(String(data.next_payment_date)).toISOString()
        : monthFromNow();
      break;

    case "subscription.not_renew":
      // They turned off auto-renew; access continues to the end of the period.
      sub.status = "cancelled";
      sub.cancelledAt = new Date().toISOString();
      break;

    case "subscription.disable":
      sub.status =
        String(data.status ?? "") === "complete" ? "expired" : "cancelled";
      sub.cancelledAt ??= new Date().toISOString();
      break;

    case "invoice.update":
    case "invoice.payment_failed": {
      const paid = data.paid === true || String(data.status ?? "") === "success";
      if (!paid) {
        // Keep access on during a failed renewal. Paystack retries, and cutting
        // someone off over a bank blip is a worse error than a few free days.
        sub.status = "past_due";
      }
      break;
    }
  }

  await saveSubscriber(sub);
  await trackEvent(`sub_${eventName.replace(/\./g, "_")}`);
}
