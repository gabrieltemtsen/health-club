import { NextResponse } from "next/server";
import { sendWelcomeEmail } from "@/lib/email";
import {
  ensureSubscriptionPlan,
  initializeSubscription,
  newReference,
  subscriptionPriceKobo,
} from "@/lib/paystack";
import { applyPromo } from "@/lib/promo";
import { clientIp, rateLimit } from "@/lib/ratelimit";
import { getOrder, getSubscriber, saveSubscriber, trackEvent } from "@/lib/store";
import { hasCoachAccess, newSubscriber } from "@/lib/subscriber";
import { appOrigin } from "@/lib/urls";

export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * Starts a monthly coaching subscription.
 *
 * Takes the id of a plan they've already bought, so the coach has something to
 * be grounded in from the first message. Subscribing without a plan would give
 * them a chatbot with no context, which isn't the product.
 */
export async function POST(req: Request) {
  const limit = rateLimit(`subscribe:${clientIp(req)}`, 10, 60_000);
  if (!limit.ok) {
    return NextResponse.json({ error: "Too many requests." }, { status: 429 });
  }

  let orderId = "";
  let promoCode: string | undefined;
  try {
    const body = (await req.json()) as { orderId?: string; promoCode?: string };
    orderId = String(body.orderId ?? "");
    promoCode = body.promoCode ? String(body.promoCode) : undefined;
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const order = await getOrder(orderId);
  if (!order) {
    return NextResponse.json({ error: "We couldn't find that plan." }, { status: 404 });
  }
  if (order.status !== "paid" && order.status !== "delivered") {
    return NextResponse.json(
      { error: "That plan hasn't been paid for." },
      { status: 402 }
    );
  }

  const existing = await getSubscriber(order.email);
  if (hasCoachAccess(existing)) {
    return NextResponse.json({
      alreadySubscribed: true,
      message: "You're already subscribed.",
    });
  }

  // Create or refresh the subscriber record before payment, so the webhook has
  // somewhere to land regardless of what order things arrive in.
  const sub = existing ?? newSubscriber(order.email, order.name);
  sub.name = order.name;
  sub.planId = order.id;
  sub.intake = order.intake;
  await saveSubscriber(sub);

  // The price is always recomputed server-side from the code. The client's idea
  // of the amount is never trusted.
  const promo = applyPromo(promoCode, "subscription");
  const amountKobo = promo.valid ? promo.amountKobo : subscriptionPriceKobo();

  // ── Comped access: no Paystack involvement at all ────────────────────────
  if (promo.valid && promo.free) {
    const months = promo.compMonths ?? 1;
    const periodEnd = new Date();
    periodEnd.setMonth(periodEnd.getMonth() + months);

    sub.status = "active";
    sub.subscribedAt ??= new Date().toISOString();
    sub.periodEnd = periodEnd.toISOString();
    sub.cancelledAt = undefined;
    // No subscription code, so nothing will auto-renew — comped access simply
    // lapses at periodEnd, which is what "free for N months" should mean.
    sub.paystackSubscriptionCode = undefined;
    await saveSubscriber(sub);

    await trackEvent("subscription_comped");

    try {
      await sendWelcomeEmail(sub.email, sub.name);
    } catch (err) {
      console.error("[subscribe] welcome email failed", err);
    }

    return NextResponse.json({
      free: true,
      months,
      message: `${promo.label} — you have ${months} month${months === 1 ? "" : "s"} of coaching. Nothing has been charged.`,
    });
  }

  // ── Paid path ────────────────────────────────────────────────────────────
  try {
    // One Paystack plan per price, so a percentage code becomes a recurring
    // discount rather than a one-off one.
    const planCode = await ensureSubscriptionPlan(
      amountKobo,
      promo.valid ? promo.percentOff : 0
    );
    // Fresh every attempt — Paystack rejects a reused reference.
    const reference = newReference();

    const init = await initializeSubscription({
      email: order.email,
      reference,
      callbackUrl: `${appOrigin(req)}/coach?welcome=1`,
      planCode,
      metadata: {
        kind: "subscription",
        orderId: order.id,
        name: order.name,
        email: order.email,
        promoCode: promo.valid ? promo.code : undefined,
      },
    });

    await trackEvent("subscription_started");

    return NextResponse.json({
      authorizationUrl: init.authorization_url,
      reference: init.reference,
      amountKobo,
      promoCode: promo.valid ? promo.code : undefined,
    });
  } catch (err) {
    console.error("[subscribe] init failed", err);
    return NextResponse.json(
      { error: "We couldn't start the subscription. Please try again shortly." },
      { status: 502 }
    );
  }
}
