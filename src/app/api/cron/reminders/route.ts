import { NextResponse } from "next/server";
import { sendReminderEmail } from "@/lib/email";
import { computeMetrics, computeTargets } from "@/lib/engine";
import { basePriceKobo, formatNaira } from "@/lib/promo";
import { selectForReminder } from "@/lib/reminders";
import { listOrders, saveOrder, trackEvent } from "@/lib/store";
import { createUnsubToken } from "@/lib/tokens";
import { publicOrigin } from "@/lib/urls";

export const runtime = "nodejs";
export const maxDuration = 300;

/**
 * Sends abandoned-checkout reminders. Triggered hourly by Vercel Cron.
 *
 * Runs hourly rather than daily so the first nudge lands the same evening,
 * while `lib/reminders.ts` decides who is actually due — the schedule is dumb
 * on purpose and the eligibility rules are the tested part.
 *
 * `?dry=1` reports who would be emailed without sending anything, which is how
 * you check the cadence against real data before trusting it.
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  const provided = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!secret || provided !== secret) {
    return NextResponse.json({ error: "Unauthorised" }, { status: 401 });
  }

  const dryRun = new URL(req.url).searchParams.get("dry") === "1";
  const orders = await listOrders(1000);
  const due = selectForReminder(orders);
  const price = formatNaira(basePriceKobo());
  const origin = publicOrigin();

  if (dryRun) {
    return NextResponse.json({
      dryRun: true,
      totalOrders: orders.length,
      wouldSend: due.length,
      recipients: due.map((d) => ({
        email: d.order.email,
        stage: d.stage.stage,
        createdAt: d.order.createdAt,
        remindersSoFar: d.order.remindersSent ?? 0,
      })),
    });
  }

  let sent = 0;
  const failures: { email: string; error: string }[] = [];

  for (const { order, stage } of due) {
    try {
      const metrics = computeMetrics(order.intake);
      const targets = computeTargets(order.intake, metrics);

      await sendReminderEmail({
        email: order.email,
        name: order.name,
        stage: stage.stage,
        resumeUrl: `${origin}/resume/${order.id}`,
        unsubscribeUrl: `${origin}/api/unsubscribe?t=${encodeURIComponent(
          createUnsubToken(order.email)
        )}`,
        price,
        kcal: targets.kcal,
        proteinG: targets.proteinG,
        targetKg: metrics.estimatedWeeks
          ? Number((order.intake.weightKg - metrics.weightToChangeKg).toFixed(1))
          : undefined,
        weeks: metrics.estimatedWeeks ?? undefined,
      });

      // Record the send before anything else can fail, so a crash mid-loop
      // can't cause the same person to be emailed twice on the next run.
      await saveOrder({
        ...order,
        remindersSent: (order.remindersSent ?? 0) + 1,
        lastReminderAt: new Date().toISOString(),
      });

      await trackEvent(`reminder_sent_stage_${stage.stage}`);
      sent++;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error("[cron] reminder failed for", order.email, message);
      failures.push({ email: order.email, error: message });
    }
  }

  return NextResponse.json({
    ok: true,
    totalOrders: orders.length,
    due: due.length,
    sent,
    failed: failures.length,
    failures: failures.slice(0, 20),
  });
}
