import { NextResponse } from "next/server";
import { emailFromRequest } from "@/lib/auth";
import { disableSubscription } from "@/lib/paystack";
import { getSubscriber, saveSubscriber, trackEvent } from "@/lib/store";

export const runtime = "nodejs";

/**
 * Cancels a subscription.
 *
 * Access continues to the end of the period they've already paid for — taking
 * it away the moment they cancel would be charging for a month and delivering
 * part of it.
 */
export async function POST(req: Request) {
  const email = emailFromRequest(req);
  if (!email) return NextResponse.json({ error: "Please sign in." }, { status: 401 });

  const sub = await getSubscriber(email);
  if (!sub) return NextResponse.json({ error: "Not found." }, { status: 404 });

  if (sub.paystackSubscriptionCode && sub.paystackEmailToken) {
    await disableSubscription(sub.paystackSubscriptionCode, sub.paystackEmailToken);
  } else {
    console.warn("[cancel] missing subscription code or token for", email);
  }

  sub.status = "cancelled";
  sub.cancelledAt = new Date().toISOString();
  await saveSubscriber(sub);
  await trackEvent("subscription_cancelled");

  return NextResponse.json({
    ok: true,
    periodEnd: sub.periodEnd,
    message: sub.periodEnd
      ? `Cancelled. You keep access until ${new Date(sub.periodEnd).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}.`
      : "Cancelled. You won't be charged again.",
  });
}
