import { NextResponse } from "next/server";
import { emailFromRequest } from "@/lib/auth";
import { computeMetrics, computeTargets } from "@/lib/engine";
import { getOrder, getSubscriber, saveSubscriber, trackEvent } from "@/lib/store";
import {
  currentIntake,
  describeTargetChange,
  hasCoachAccess,
  summariseProgress,
} from "@/lib/subscriber";

export const runtime = "nodejs";

/**
 * Logs a weigh-in and recalculates targets against the new bodyweight.
 *
 * This is what makes the subscription worth paying for: as they lose weight
 * their maintenance falls, and a target set twelve weeks ago quietly stops
 * producing a deficit. Recalculating is the whole point.
 */
export async function POST(req: Request) {
  const email = emailFromRequest(req);
  if (!email) return NextResponse.json({ error: "Please sign in." }, { status: 401 });

  const sub = await getSubscriber(email);
  if (!sub || !hasCoachAccess(sub)) {
    return NextResponse.json({ error: "Subscription isn't active." }, { status: 402 });
  }

  let body: { weightKg?: unknown; waistCm?: unknown; energy?: unknown; note?: unknown };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const weightKg = Number(body.weightKg);
  if (!Number.isFinite(weightKg) || weightKg < 30 || weightKg > 300) {
    return NextResponse.json(
      { error: "Enter a weight between 30 kg and 300 kg." },
      { status: 400 }
    );
  }

  const waistRaw = Number(body.waistCm);
  const waistCm =
    Number.isFinite(waistRaw) && waistRaw >= 40 && waistRaw <= 200 ? waistRaw : undefined;

  const energyRaw = Number(body.energy);
  const energy =
    Number.isFinite(energyRaw) && energyRaw >= 1 && energyRaw <= 5
      ? Math.round(energyRaw)
      : undefined;

  const today = new Date().toISOString().slice(0, 10);

  // One entry per day — a second weigh-in replaces the first rather than
  // stacking, so the trend maths isn't skewed by someone weighing four times.
  sub.checkIns = [
    ...sub.checkIns.filter((c) => c.date !== today),
    {
      date: today,
      weightKg: Number(weightKg.toFixed(1)),
      waistCm,
      energy,
      note: typeof body.note === "string" ? body.note.slice(0, 400) : undefined,
    },
  ];

  // Recalculate against today's body.
  let update = null;
  const intake = currentIntake(sub);
  if (intake) {
    const fresh = { ...intake, weightKg };
    const metrics = computeMetrics(fresh);
    const targets = computeTargets(fresh, metrics);

    let previous = undefined;
    if (sub.planId) {
      const order = await getOrder(sub.planId);
      previous = order?.plan?.targets;
    }

    update = describeTargetChange(previous, targets);
    sub.intake = fresh;
  }

  await saveSubscriber(sub);
  await trackEvent("checkin_logged");

  return NextResponse.json({
    ok: true,
    progress: summariseProgress(sub),
    update,
  });
}
