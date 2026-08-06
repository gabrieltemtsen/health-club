import { buildPlan } from "./engine";
import { sendPlanEmail } from "./email";
import { renderPlanPdf } from "./pdf";
import { getOrder, trackEvent, updateOrder, type Order } from "./store";

// ────────────────────────────────────────────────────────────────────────────
// Fulfilment: build the plan → render the PDF → email it.
//
// Called from two places (the Paystack webhook and the success-page verify
// fallback), so it must be idempotent. An order that is already `delivered`
// returns immediately rather than emailing the customer twice.
// ────────────────────────────────────────────────────────────────────────────

export async function fulfilOrder(
  orderId: string,
  meta: { channel?: string; amountKobo?: number } = {}
): Promise<{ ok: boolean; alreadyDone: boolean; order: Order | null }> {
  const order = await getOrder(orderId);
  if (!order) return { ok: false, alreadyDone: false, order: null };

  if (order.status === "delivered") {
    return { ok: true, alreadyDone: true, order };
  }

  const paidAt = order.paidAt ?? new Date().toISOString();
  const plan = order.plan ?? buildPlan(order.intake, order.id);

  // Mark paid first. If the email provider is down we still have a paid order
  // on record with a plan attached, and the customer can open it via the link.
  await updateOrder(orderId, {
    status: "paid",
    paidAt,
    plan,
    channel: meta.channel ?? order.channel,
    amountKobo: meta.amountKobo ?? order.amountKobo,
  });
  await trackEvent("order_paid");

  try {
    const pdf = await renderPlanPdf(plan);
    await sendPlanEmail(plan, pdf);
    const delivered = await updateOrder(orderId, {
      status: "delivered",
      deliveredAt: new Date().toISOString(),
      emailError: undefined,
    });
    await trackEvent("plan_delivered");
    return { ok: true, alreadyDone: false, order: delivered };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error("[fulfil] delivery failed", orderId, message);
    const failed = await updateOrder(orderId, { emailError: message });
    await trackEvent("delivery_failed");
    // The order stays `paid`. The success page still shows the plan link, and
    // the admin dashboard surfaces the failure so it can be retried.
    return { ok: false, alreadyDone: false, order: failed };
  }
}
