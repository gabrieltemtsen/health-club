import { NextResponse } from "next/server";
import { sendReminderEmail } from "@/lib/email";
import { computeMetrics, computeTargets } from "@/lib/engine";
import { basePriceKobo, formatNaira } from "@/lib/promo";
import { decideReminder, explainSkip } from "@/lib/reminders";
import { getOrder, listOrders, saveOrder, trackEvent } from "@/lib/store";
import { createUnsubToken } from "@/lib/tokens";
import { publicOrigin } from "@/lib/urls";

export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * Sends one reminder to one person, from the admin panel.
 *
 * Timing is overridden — you decided to press the button, so the "wait 3 hours"
 * rule doesn't apply. The three safety rules still do: never to someone who has
 * paid, never past three reminders, never to someone who unsubscribed. Those
 * aren't judgement calls, so the button can't override them.
 */
export async function POST(req: Request) {
  const expected = process.env.ADMIN_PASSWORD;
  if (!expected || req.headers.get("x-admin-password") !== expected) {
    return NextResponse.json({ error: "Unauthorised" }, { status: 401 });
  }

  let orderId = "";
  try {
    const body = (await req.json()) as { orderId?: string };
    orderId = String(body.orderId ?? "");
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const order = await getOrder(orderId);
  if (!order) return NextResponse.json({ error: "Order not found." }, { status: 404 });

  // Recompute the paid-email set fresh: they may have paid since the dashboard
  // was last loaded, and this is the check that must not go stale.
  const all = await listOrders(1000);
  const paidEmails = new Set(
    all
      .filter((o) => o.status === "paid" || o.status === "delivered")
      .map((o) => o.email.toLowerCase().trim())
  );

  const decision = decideReminder(order, paidEmails, Date.now(), {
    ignoreTiming: true,
  });

  if (!decision.send) {
    return NextResponse.json(
      { ok: false, error: explainSkip(decision.reason), reason: decision.reason },
      { status: 409 }
    );
  }

  try {
    const metrics = computeMetrics(order.intake);
    const targets = computeTargets(order.intake, metrics);
    const origin = publicOrigin();

    await sendReminderEmail({
      email: order.email,
      name: order.name,
      stage: decision.stage.stage,
      resumeUrl: `${origin}/resume/${order.id}`,
      unsubscribeUrl: `${origin}/api/unsubscribe?t=${encodeURIComponent(
        createUnsubToken(order.email)
      )}`,
      price: formatNaira(basePriceKobo()),
      kcal: targets.kcal,
      proteinG: targets.proteinG,
      targetKg: metrics.estimatedWeeks
        ? Number((order.intake.weightKg - metrics.weightToChangeKg).toFixed(1))
        : undefined,
      weeks: metrics.estimatedWeeks ?? undefined,
    });

    await saveOrder({
      ...order,
      remindersSent: (order.remindersSent ?? 0) + 1,
      lastReminderAt: new Date().toISOString(),
    });

    await trackEvent(`reminder_manual_stage_${decision.stage.stage}`);

    return NextResponse.json({
      ok: true,
      stage: decision.stage.stage,
      sentTo: order.email,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error("[admin] manual reminder failed", order.email, message);
    return NextResponse.json({ ok: false, error: message }, { status: 502 });
  }
}
