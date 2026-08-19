import { NextResponse } from "next/server";
import { fulfilOrder } from "@/lib/fulfil";
import { initializeTransaction, newReference } from "@/lib/paystack";
import { applyPromo, basePriceKobo } from "@/lib/promo";
import { clientIp, rateLimit } from "@/lib/ratelimit";
import { getOrder, trackEvent, updateOrder } from "@/lib/store";
import { appOrigin } from "@/lib/urls";

export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * Starts checkout for an existing preview order.
 *
 * Two paths:
 *   • 100% promo (or a discount that lands under Paystack's ₦100 floor) —
 *     fulfil immediately, no payment.
 *   • Everything else — initialise a Paystack transaction and hand back the
 *     authorization URL.
 *
 * The price is recomputed server-side from the code. The client's idea of the
 * amount is never trusted.
 */
export async function POST(req: Request) {
  const limit = rateLimit(`checkout:${clientIp(req)}`, 15, 60_000);
  if (!limit.ok) {
    return NextResponse.json({ error: "Too many requests." }, { status: 429 });
  }

  let body: { orderId?: string; promoCode?: string };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const orderId = String(body.orderId ?? "");
  const order = await getOrder(orderId);
  if (!order) {
    return NextResponse.json({ error: "We couldn't find that order." }, { status: 404 });
  }

  // Already bought — don't charge twice, just send them to the plan.
  if (order.status === "paid" || order.status === "delivered") {
    return NextResponse.json({ free: true, orderId: order.id, alreadyPaid: true });
  }

  const promo = applyPromo(body.promoCode);
  const amountKobo = promo.valid ? promo.amountKobo : basePriceKobo();

  // ── Free path ────────────────────────────────────────────────────────────
  if (promo.valid && promo.free) {
    await updateOrder(order.id, {
      status: "pending",
      promoCode: promo.code,
      amountKobo: 0,
      channel: "promo",
    });
    await trackEvent("checkout_free_promo");

    const result = await fulfilOrder(order.id, { channel: "promo", amountKobo: 0 });
    return NextResponse.json({
      free: true,
      orderId: order.id,
      emailSent: result.ok,
      message: result.ok
        ? "Your plan is on its way to your inbox."
        : "Your plan is ready — the email didn't go through, but you can open it right here.",
    });
  }

  // ── Paid path ────────────────────────────────────────────────────────────
  // Derived from the request, so a wrong NEXT_PUBLIC_APP_URL can never send a
  // paying customer to someone else's localhost.
  const appUrl = appOrigin(req);

  // A FRESH reference for every attempt. Paystack rejects a reference it has
  // already seen, so reusing the one minted at quiz time meant anyone who
  // opened the payment page once and came back could never pay again — the
  // second attempt collided with the first and failed forever.
  const reference = newReference();

  try {
    const init = await initializeTransaction({
      email: order.email,
      amountKobo,
      reference,
      callbackUrl: `${appUrl}/success?ref=${encodeURIComponent(reference)}`,
      metadata: {
        orderId: order.id,
        name: order.name,
        goal: order.intake.goal,
        promoCode: promo.valid ? promo.code : undefined,
        // The full intake rides along with the transaction. Paystack then acts
        // as a second copy of everything needed to rebuild the plan, so a lost
        // or wiped datastore degrades into a slow recovery rather than a
        // customer who paid and got nothing.
        intake: order.intake,
        custom_fields: [
          { display_name: "Plan", variable_name: "plan", value: `${order.intake.goal} plan` },
        ],
      },
    });

    await updateOrder(order.id, {
      status: "pending",
      amountKobo,
      promoCode: promo.valid ? promo.code : undefined,
      reference: init.reference,
      // Keep the history so an older reference still resolves to this order.
      references: [
        ...new Set([...(order.references ?? []), order.reference, init.reference]),
      ].filter(Boolean),
    });
    await trackEvent("checkout_started");

    return NextResponse.json({
      free: false,
      authorizationUrl: init.authorization_url,
      reference: init.reference,
      amountKobo,
    });
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    // Log the real Paystack message. The old generic-only version made a
    // reproducible, user-specific failure impossible to diagnose from logs.
    console.error(
      `[checkout] paystack init failed for ${order.email} (order ${order.id}, ref ${reference}): ${detail}`
    );
    await trackEvent("checkout_init_failed");

    // Record it on the order so /admin can show what actually went wrong.
    await updateOrder(order.id, { lastCheckoutError: detail.slice(0, 300) });

    return NextResponse.json(
      {
        error:
          "We couldn't start the payment. Please try again — if it keeps failing, message us on Telegram and we'll take payment another way.",
      },
      { status: 502 }
    );
  }
}
