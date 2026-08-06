import type { Intake, Macros, Plan } from "./engine/types";

// ────────────────────────────────────────────────────────────────────────────
// The subscriber record.
//
// One per email address. Holds everything the coach needs to be genuinely
// personal: the plan they bought, what's happened to their body since, and
// what they've already talked to it about.
//
// Deliberately keyed by email rather than an opaque id — email is how they
// pay, how they're delivered to, and how they sign in, so making it the
// identity avoids three separate lookups that can drift apart.
// ────────────────────────────────────────────────────────────────────────────

export type SubscriptionStatus =
  | "none" // bought a one-off plan, never subscribed
  | "active"
  | "past_due" // a renewal charge failed; still has access for now
  | "cancelled" // cancelled but paid up to periodEnd
  | "expired";

export interface CheckIn {
  date: string; // ISO date, no time — one check-in per day
  weightKg: number;
  waistCm?: number;
  energy?: number; // 1–5
  note?: string;
}

export interface ChatMessage {
  role: "user" | "model";
  content: string;
  at: string;
}

export interface Subscriber {
  email: string;
  name: string;
  createdAt: string;

  /** The plan/order this person's coaching is grounded in. */
  planId?: string;
  /** Kept current as they check in, so recalculation uses today's body. */
  intake?: Intake;

  status: SubscriptionStatus;
  paystackCustomerCode?: string;
  paystackSubscriptionCode?: string;
  /** Needed to cancel a subscription through Paystack's API. */
  paystackEmailToken?: string;
  subscribedAt?: string;
  /** Access runs to here even after cancellation. */
  periodEnd?: string;
  cancelledAt?: string;

  checkIns: CheckIn[];
  chat: ChatMessage[];

  /** Which weekly lesson they're up to, so it doesn't repeat. */
  weekIndex: number;
  lastWeeklyEmailAt?: string;
}

export function newSubscriber(email: string, name: string): Subscriber {
  return {
    email: email.toLowerCase().trim(),
    name,
    createdAt: new Date().toISOString(),
    status: "none",
    checkIns: [],
    chat: [],
    weekIndex: 0,
  };
}

/** Has access to the coach right now? */
export function hasCoachAccess(sub: Subscriber | null): boolean {
  if (!sub) return false;
  if (sub.status === "active" || sub.status === "past_due") return true;
  // A cancelled subscriber keeps what they paid for until the period ends.
  if (sub.status === "cancelled" && sub.periodEnd) {
    return new Date(sub.periodEnd) > new Date();
  }
  return false;
}

// ── Progress ────────────────────────────────────────────────────────────────

export interface ProgressSummary {
  latestWeightKg: number | null;
  startWeightKg: number | null;
  changeKg: number | null;
  /** Average weekly change over the trailing four weeks. */
  weeklyRateKg: number | null;
  checkInCount: number;
  daysSinceLastCheckIn: number | null;
  /** Plain-English read on whether it's working. */
  verdict: string;
}

export function summariseProgress(sub: Subscriber): ProgressSummary {
  const sorted = [...sub.checkIns].sort((a, b) => a.date.localeCompare(b.date));

  if (sorted.length === 0) {
    return {
      latestWeightKg: null,
      startWeightKg: sub.intake?.weightKg ?? null,
      changeKg: null,
      weeklyRateKg: null,
      checkInCount: 0,
      daysSinceLastCheckIn: null,
      verdict:
        "No check-ins yet, so there's nothing to read into. The first weigh-in is the baseline everything else is measured against.",
    };
  }

  const first = sorted[0];
  const last = sorted[sorted.length - 1];
  const startWeightKg = sub.intake?.weightKg ?? first.weightKg;
  const changeKg = Number((last.weightKg - startWeightKg).toFixed(1));

  const daysSinceLastCheckIn = Math.floor(
    (Date.now() - new Date(last.date).getTime()) / 864e5
  );

  // Rate over the trailing 28 days. Comparing only the first and last readings
  // would let a single bloated morning six weeks ago define the trend.
  const cutoff = new Date(Date.now() - 28 * 864e5).toISOString().slice(0, 10);
  const recent = sorted.filter((c) => c.date >= cutoff);
  let weeklyRateKg: number | null = null;
  if (recent.length >= 2) {
    const a = recent[0];
    const b = recent[recent.length - 1];
    const days =
      (new Date(b.date).getTime() - new Date(a.date).getTime()) / 864e5;
    if (days >= 6) {
      weeklyRateKg = Number((((b.weightKg - a.weightKg) / days) * 7).toFixed(2));
    }
  }

  return {
    latestWeightKg: last.weightKg,
    startWeightKg,
    changeKg,
    weeklyRateKg,
    checkInCount: sorted.length,
    daysSinceLastCheckIn,
    verdict: verdictFor(sub, changeKg, weeklyRateKg, sorted.length),
  };
}

function verdictFor(
  sub: Subscriber,
  changeKg: number,
  weeklyRate: number | null,
  count: number
): string {
  const goal = sub.intake?.goal ?? "lose";

  if (count < 2) {
    return "One check-in logged. Two more weeks and there'll be a trend worth reading.";
  }
  if (weeklyRate === null) {
    return `${Math.abs(changeKg)} kg ${changeKg < 0 ? "down" : "up"} so far. Check in weekly and the rate becomes readable.`;
  }

  const moving = Math.abs(weeklyRate) >= 0.15;

  if (goal === "lose") {
    if (weeklyRate <= -0.9)
      return `Dropping ${Math.abs(weeklyRate)} kg a week — faster than planned. Worth easing up: at this rate you're likely losing muscle alongside fat.`;
    if (weeklyRate <= -0.2)
      return `Down ${Math.abs(weeklyRate)} kg a week. That's exactly the range you want. Don't change anything.`;
    if (!moving)
      return "Weight is flat over the last month. Usually this is portions creeping up rather than anything metabolic — worth weighing your staples for a week.";
    return `Up ${weeklyRate} kg a week, which is the wrong direction for your goal. Something's drifted; the coach can help work out what.`;
  }

  if (goal === "gain") {
    if (weeklyRate >= 0.6)
      return `Gaining ${weeklyRate} kg a week — faster than muscle can actually be built, so some of that is fat. Worth pulling back.`;
    if (weeklyRate >= 0.1)
      return `Up ${weeklyRate} kg a week. That's a good rate for lean gaining.`;
    if (!moving)
      return "Weight is flat. On a gaining plan that almost always means you're eating less than you think — add 150 kcal and reassess in two weeks.";
    return `Down ${Math.abs(weeklyRate)} kg a week, which is the wrong direction. You're under-eating relative to the target.`;
  }

  return moving
    ? `Weight is moving ${weeklyRate > 0 ? "up" : "down"} ${Math.abs(weeklyRate)} kg a week.`
    : "Weight is holding steady, which is the goal. Watch your lifts — if they're climbing, you're recomposing.";
}

/**
 * The user's body as of their latest check-in. Recalculating against a weight
 * from three months ago is how a plan quietly stops fitting the person.
 */
export function currentIntake(sub: Subscriber): Intake | null {
  if (!sub.intake) return null;
  const latest = [...sub.checkIns].sort((a, b) => b.date.localeCompare(a.date))[0];
  if (!latest) return sub.intake;
  return { ...sub.intake, weightKg: latest.weightKg };
}

export interface WeeklyUpdate {
  targets: Macros;
  changed: boolean;
  deltaKcal: number;
  message: string;
}

/** Compares freshly-computed targets against the plan they're working from. */
export function describeTargetChange(
  previous: Macros | undefined,
  next: Macros
): WeeklyUpdate {
  if (!previous) {
    return {
      targets: next,
      changed: false,
      deltaKcal: 0,
      message: `Your target is ${next.kcal} kcal and ${next.proteinG} g of protein a day.`,
    };
  }

  const deltaKcal = next.kcal - previous.kcal;
  // Sub-50 kcal moves are noise from a single weigh-in, not a real change.
  if (Math.abs(deltaKcal) < 50) {
    return {
      targets: previous,
      changed: false,
      deltaKcal: 0,
      message: `Your target is unchanged at ${previous.kcal} kcal and ${previous.proteinG} g of protein.`,
    };
  }

  return {
    targets: next,
    changed: true,
    deltaKcal,
    message:
      deltaKcal < 0
        ? `You've lost enough weight that your body now burns less. Your target drops by ${Math.abs(deltaKcal)} kcal to ${next.kcal} kcal a day — this is normal and expected, not a punishment.`
        : `You've gained enough that your body burns more. Your target rises by ${deltaKcal} kcal to ${next.kcal} kcal a day.`,
  };
}

/** Newest first, capped — chat history can't grow without bound. */
export const MAX_CHAT_MESSAGES = 60;

export function appendChat(
  sub: Subscriber,
  role: ChatMessage["role"],
  content: string
): ChatMessage[] {
  const next = [...sub.chat, { role, content, at: new Date().toISOString() }];
  return next.slice(-MAX_CHAT_MESSAGES);
}

/** A compact digest of the plan for the model's system prompt. */
export function planDigest(plan: Plan): string {
  const m = plan.metrics;
  const t = plan.targets;
  const lines = [
    `Goal: ${plan.intake.goal}`,
    `Current weight at time of plan: ${plan.intake.weightKg} kg, height ${plan.intake.heightCm} cm, age ${plan.intake.age}, sex ${plan.intake.sex}`,
    plan.intake.targetWeightKg ? `Target weight: ${plan.intake.targetWeightKg} kg` : "",
    `BMI ${m.bmi} (${m.bmiCategory}); maintenance ~${m.tdee} kcal`,
    `Daily targets: ${t.kcal} kcal, ${t.proteinG} g protein, ${t.carbsG} g carbs, ${t.fatG} g fat`,
    `Diet style: ${plan.intake.dietStyle}; allergies: ${plan.intake.allergies.join(", ") || "none"}; budget: ${plan.intake.budget}`,
    `Meals per day: ${plan.intake.mealsPerDay}`,
    `Training: ${plan.workout.split}, ${plan.workout.daysPerWeek} days/week, ${plan.workout.place}`,
    `Fasting: ${plan.fasting.recommended ? plan.fasting.protocol : "not recommended for this person"}`,
    plan.intake.healthFlags.filter((f) => f !== "none").length
      ? `Health flags: ${plan.intake.healthFlags.filter((f) => f !== "none").join(", ")}`
      : "",
    plan.proteinGap
      ? `Known protein gap: meals average ${plan.proteinGap.averageG} g against a ${plan.proteinGap.targetG} g target.`
      : "",
    "",
    "Day 1 of their meal plan:",
    ...plan.week[0].meals.map(
      (meal) =>
        `  ${meal.slot} (${meal.kcal} kcal): ${meal.items.map((i) => `${i.food} — ${i.portion}`).join("; ")}`
    ),
  ];
  return lines.filter(Boolean).join("\n");
}
