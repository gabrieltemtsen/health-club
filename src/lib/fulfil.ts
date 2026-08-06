import { buildPlan } from "./engine";
import { sendPlanEmail } from "./email";
import { verifyTransaction } from "./paystack";
import { renderPlanPdf } from "./pdf";
import {
  getOrder,
  getOrderByReference,
  saveOrder,
  trackEvent,
  updateOrder,
  type Order,
} from "./store";
import { validateIntake } from "./validate";

// ────────────────────────────────────────────────────────────────────────────
// Fulfilment: build the plan → render the PDF → email it.
//
// Called from two places (the Paystack webhook and the success-page verify
// fallback), so it must be idempotent. An order that is already `delivered`
// returns immediately rather than emailing the customer twice.
// ────────────────────────────────────────────────────────────────────────────

/**
 * Finds an order by Paystack reference, rebuilding it from the transaction's
 * metadata if the datastore no longer has it.
 *
 * This exists because the failure it covers is the worst one the system can
 * have: money taken, nothing delivered, and no way to reconstruct what the
 * customer asked for. Storing the intake on the transaction means Paystack is
 * effectively a backup, and a wiped store costs a slow lookup rather than a
 * refund and an apology.
 */
export async function findOrRecoverOrder(
  reference: string
): Promise<{ order: Order | null; recovered: boolean }> {
  const existing = await getOrderByReference(reference);
  if (existing) return { order: existing, recovered: false };

  const tx = await verifyTransaction(reference);
  if (!tx || tx.status !== "success") return { order: null, recovered: false };

  const meta = (tx.metadata ?? {}) as Record<string, unknown>;
  const result = validateIntake(meta.intake);
  if (!result.ok || !result.intake) {
    console.error("[fulfil] cannot recover order — no usable intake", reference);
    return { order: null, recovered: false };
  }

  const order: Order = {
    // Reuse the original id where we have it, so any link already emailed or
    // bookmarked by the customer keeps working.
    id: typeof meta.orderId === "string" && meta.orderId ? meta.orderId : reference,
    reference,
    createdAt: tx.paid_at ?? new Date().toISOString(),
    paidAt: tx.paid_at ?? new Date().toISOString(),
    status: "paid",
    email: result.intake.email,
    name: result.intake.name,
    phone: result.intake.phone,
    amountKobo: tx.amount,
    promoCode: typeof meta.promoCode === "string" ? meta.promoCode : undefined,
    channel: tx.channel,
    intake: result.intake,
  };

  await saveOrder(order);
  await trackEvent("order_recovered");
  console.warn("[fulfil] recovered lost order from Paystack metadata", reference);
  return { order, recovered: true };
}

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
