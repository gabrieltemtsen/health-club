import type { Order } from "./store";

// ────────────────────────────────────────────────────────────────────────────
// Abandoned-checkout reminders.
//
// Everyone who finishes the quiz has their numbers calculated and stored, even
// if they never pay. Those are the warmest leads the business has: they gave a
// real email, saw their own calorie target, and stopped at the price.
//
// The logic lives here, pure and testable, because the failure modes are all
// reputational. Emailing someone who already paid, or emailing the same person
// six times, turns a useful nudge into spam and gets the sending domain
// blacklisted — which would then break plan delivery for paying customers.
//
// Three rules the code enforces rather than trusts:
//   1. Never email anyone who has a paid order under that address.
//   2. Never exceed three reminders, ever.
//   3. Never email anyone who unsubscribed.
// ────────────────────────────────────────────────────────────────────────────

export interface ReminderStage {
  stage: 1 | 2 | 3;
  /** Hours after the quiz was completed before this one may send. */
  afterHours: number;
  label: string;
}

export const REMINDER_STAGES: ReminderStage[] = [
  { stage: 1, afterHours: 3, label: "Your plan is still waiting" },
  { stage: 2, afterHours: 26, label: "Still thinking it over?" },
  { stage: 3, afterHours: 74, label: "Last one from us" },
];

export const MAX_REMINDERS = REMINDER_STAGES.length;

/**
 * Minimum gap between two reminders to the same person, regardless of stage
 * thresholds. Guards against a backfilled or clock-skewed order firing the
 * whole sequence in one cron run.
 */
const MIN_GAP_HOURS = 20;

export type SkipReason =
  | "already-paid"
  | "unsubscribed"
  | "max-reminders"
  | "too-soon"
  | "too-recent"
  | "no-email"
  | "not-abandoned"
  | "too-old";

export type ReminderDecision =
  | { send: true; stage: ReminderStage }
  | { send: false; reason: SkipReason };

/** Orders older than this are cold — chasing them reads as spam. */
const ABANDON_WINDOW_DAYS = 14;

function hoursSince(iso: string, now: number): number {
  return (now - new Date(iso).getTime()) / 3_600_000;
}

/**
 * Decides whether an order should get a reminder right now.
 *
 * `paidEmails` is the set of addresses that have *any* paid order — passed in
 * rather than looked up so this stays pure and so one query covers the batch.
 */
export function decideReminder(
  order: Order,
  paidEmails: Set<string>,
  now: number = Date.now(),
  /**
   * Skips the *timing* checks only, for a human pressing "send" in the admin
   * panel. The three safety rules above are never skippable — deciding when to
   * nudge someone is a judgement call, deciding whether to email a paying
   * customer is not.
   */
  options: { ignoreTiming?: boolean } = {}
): ReminderDecision {
  const email = order.email?.toLowerCase().trim();
  if (!email) return { send: false, reason: "no-email" };

  // Only ever chase an unfinished checkout.
  if (order.status !== "preview" && order.status !== "pending") {
    return { send: false, reason: "not-abandoned" };
  }

  // The single most important check: they may have paid under a different
  // order (a retry, a second attempt), and emailing a paying customer "you
  // haven't paid" is the worst outcome here.
  if (paidEmails.has(email)) return { send: false, reason: "already-paid" };

  if (order.remindersUnsubscribed) return { send: false, reason: "unsubscribed" };

  const sent = order.remindersSent ?? 0;
  if (sent >= MAX_REMINDERS) return { send: false, reason: "max-reminders" };

  const next = REMINDER_STAGES[sent];
  if (!next) return { send: false, reason: "max-reminders" };

  // A human clicking "send" has already decided the timing is right.
  if (options.ignoreTiming) return { send: true, stage: next };

  const age = hoursSince(order.createdAt, now);
  if (age > ABANDON_WINDOW_DAYS * 24) return { send: false, reason: "too-old" };
  if (age < next.afterHours) return { send: false, reason: "too-soon" };

  if (order.lastReminderAt && hoursSince(order.lastReminderAt, now) < MIN_GAP_HOURS) {
    return { send: false, reason: "too-recent" };
  }

  return { send: true, stage: next };
}

/** Human-readable reason a person isn't due yet, for the admin panel. */
export function explainSkip(reason: SkipReason): string {
  switch (reason) {
    case "already-paid": return "Already paid";
    case "unsubscribed": return "Unsubscribed";
    case "max-reminders": return "Had all 3";
    case "too-soon": return "Too soon";
    case "too-recent": return "Nudged recently";
    case "too-old": return "Gone cold";
    case "not-abandoned": return "Not abandoned";
    case "no-email": return "No email";
  }
}

/**
 * Picks the orders to email in this run.
 *
 * Deduplicates by email address: if someone ran the quiz four times we chase
 * the most recent attempt only, so they get one message rather than four.
 */
export function selectForReminder(
  orders: Order[],
  now: number = Date.now()
): { order: Order; stage: ReminderStage }[] {
  const paidEmails = new Set(
    orders
      .filter((o) => o.status === "paid" || o.status === "delivered")
      .map((o) => o.email.toLowerCase().trim())
  );

  const byEmail = new Map<string, { order: Order; stage: ReminderStage }>();

  for (const order of orders) {
    const decision = decideReminder(order, paidEmails, now);
    if (!decision.send) continue;

    const key = order.email.toLowerCase().trim();
    const existing = byEmail.get(key);
    // Keep the newest attempt — it reflects their latest answers.
    if (!existing || order.createdAt > existing.order.createdAt) {
      byEmail.set(key, { order, stage: decision.stage });
    }
  }

  return [...byEmail.values()];
}
