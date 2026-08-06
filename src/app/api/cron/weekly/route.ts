import { NextResponse } from "next/server";
import { sendWeeklyEmail } from "@/lib/email";
import { computeMetrics, computeTargets } from "@/lib/engine";
import { generateWeek } from "@/lib/engine/meals";
import { lessonFor } from "@/lib/lessons";
import { getOrder, listSubscribers, saveSubscriber, trackEvent } from "@/lib/store";
import {
  currentIntake,
  describeTargetChange,
  hasCoachAccess,
  summariseProgress,
} from "@/lib/subscriber";

export const runtime = "nodejs";
export const maxDuration = 300;

/**
 * The Monday email. Triggered by Vercel Cron (see vercel.json).
 *
 * For each active subscriber: read their progress, recalculate targets against
 * their current weight, generate a fresh week of food so it doesn't get
 * boring, and attach the next lesson.
 *
 * Failures are per-subscriber. One bad record must not stop the other 500
 * emails going out.
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  const auth = req.headers.get("authorization");
  const provided = auth?.replace(/^Bearer\s+/i, "");

  // Vercel Cron sends the secret as a Bearer token. Reject anything else so
  // this can't be triggered by anyone who finds the URL.
  if (!secret || provided !== secret) {
    return NextResponse.json({ error: "Unauthorised" }, { status: 401 });
  }

  const all = await listSubscribers();
  const active = all.filter(hasCoachAccess);

  let sent = 0;
  const failures: { email: string; error: string }[] = [];

  for (const sub of active) {
    try {
      const progress = summariseProgress(sub);
      const intake = currentIntake(sub);
      if (!intake) continue;

      const metrics = computeMetrics(intake);
      const targets = computeTargets(intake, metrics);

      const order = sub.planId ? await getOrder(sub.planId) : null;
      const update = describeTargetChange(order?.plan?.targets, targets);

      // A fresh rotation each week. Seeding off the week index is what makes
      // the food actually different rather than the same seven days again.
      const week = generateWeek(
        { ...intake, email: `${intake.email}#w${sub.weekIndex}` },
        update.targets
      );
      const dayOne = week[0];

      await sendWeeklyEmail({
        email: sub.email,
        name: sub.name,
        verdict: progress.verdict,
        targetMessage: update.message,
        targetsChanged: update.changed,
        lesson: lessonFor(sub.weekIndex),
        sampleDay: dayOne.meals.map((m) => ({
          slot: m.slot,
          items: m.items.map((i) => `${i.food} (${i.portion})`).join(", "),
          kcal: m.kcal,
        })),
        needsCheckIn:
          progress.daysSinceLastCheckIn === null || progress.daysSinceLastCheckIn >= 9,
      });

      sub.weekIndex += 1;
      sub.lastWeeklyEmailAt = new Date().toISOString();
      await saveSubscriber(sub);
      sent++;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error("[cron] weekly email failed for", sub.email, message);
      failures.push({ email: sub.email, error: message });
    }
  }

  await trackEvent("weekly_emails_sent");

  return NextResponse.json({
    ok: true,
    subscribers: all.length,
    active: active.length,
    sent,
    failed: failures.length,
    failures: failures.slice(0, 20),
  });
}
