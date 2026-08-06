import { NextResponse } from "next/server";
import {
  ensureSubscriptionPlan,
  initializeSubscription,
  newReference,
  subscriptionPriceKobo,
} from "@/lib/paystack";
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
  try {
    const body = (await req.json()) as { orderId?: string };
    orderId = String(body.orderId ?? "");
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

  try {
    const planCode = await ensureSubscriptionPlan();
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
      },
    });

    await trackEvent("subscription_started");

    return NextResponse.json({
      authorizationUrl: init.authorization_url,
      reference: init.reference,
      amountKobo: subscriptionPriceKobo(),
    });
  } catch (err) {
    console.error("[subscribe] init failed", err);
    return NextResponse.json(
      { error: "We couldn't start the subscription. Please try again shortly." },
      { status: 502 }
    );
  }
}
