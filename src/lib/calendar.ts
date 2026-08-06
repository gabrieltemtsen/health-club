import type { Plan } from "./engine/types";

// ────────────────────────────────────────────────────────────────────────────
// Calendar export (RFC 5545 .ics).
//
// The temptation is to dump all 28 meals into someone's calendar. That buries
// their real appointments and gets the whole thing deleted within a day, so
// meals are opt-in and off by default. What's on by default is the small set
// of events that actually change behaviour: training sessions, the Sunday
// shop-and-prep block, and the weekly weigh-in.
//
// Times are deliberately *floating* — no timezone and no Z suffix. A 7:30am
// breakfast should be 7:30am wherever the person happens to be, and floating
// times mean we never ship a VTIMEZONE block or guess at DST.
// ────────────────────────────────────────────────────────────────────────────

export interface CalendarOptions {
  workouts: boolean;
  meals: boolean;
  prep: boolean;
  weighIn: boolean;
  fasting: boolean;
  /** 24h hour for training sessions. */
  workoutHour: number;
  /** How many weeks of events to generate. */
  weeks: number;
}

export const DEFAULT_CALENDAR_OPTIONS: CalendarOptions = {
  workouts: true,
  meals: false,
  prep: true,
  weighIn: true,
  fasting: true,
  workoutHour: 18,
  weeks: 12,
};

/** Slot name → 24h start hour. */
const SLOT_HOURS: Record<string, number> = {
  Breakfast: 7.5,
  Lunch: 13,
  Dinner: 19,
  Snack: 16,
  "Main meal 1": 12,
  "Main meal 2": 18.5,
};

/**
 * Which weekdays training lands on, by frequency. Spread so there's recovery
 * between sessions rather than five days stacked and a two-day gap.
 * 0 = Sunday … 6 = Saturday.
 */
const WORKOUT_DAYS: Record<number, number[]> = {
  1: [3],
  2: [2, 4],
  3: [1, 3, 5],
  4: [1, 2, 4, 5],
  5: [1, 2, 3, 4, 5],
  6: [1, 2, 3, 4, 5, 6],
};

const ICS_DAYS = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"];

// ── RFC 5545 primitives ─────────────────────────────────────────────────────

/** Escapes TEXT values: backslash, semicolon, comma and newlines. */
function esc(value: string): string {
  return String(value)
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r?\n/g, "\\n");
}

/**
 * Folds lines to 75 octets, as the spec requires. Folding counts bytes rather
 * than characters, so this measures UTF-8 length — otherwise a line full of
 * en dashes folds in the wrong place and some clients drop the event.
 */
function fold(line: string): string {
  const bytes = Buffer.from(line, "utf8");
  if (bytes.length <= 75) return line;

  const out: string[] = [];
  let start = 0;
  let limit = 75;

  while (start < bytes.length) {
    let end = Math.min(start + limit, bytes.length);
    // Don't split a multi-byte character: continuation bytes are 10xxxxxx.
    while (end > start && end < bytes.length && (bytes[end] & 0xc0) === 0x80) end--;
    out.push(
      (start === 0 ? "" : " ") + bytes.subarray(start, end).toString("utf8")
    );
    start = end;
    limit = 74; // continuation lines lose one octet to the leading space
  }
  return out.join("\r\n");
}

function pad(n: number): string {
  return String(Math.floor(n)).padStart(2, "0");
}

/** Local floating date-time: YYYYMMDDTHHMMSS, no timezone. */
function localStamp(date: Date, hour: number): string {
  const h = Math.floor(hour);
  const m = Math.round((hour - h) * 60);
  return (
    `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}` +
    `T${pad(h)}${pad(m)}00`
  );
}

/** UTC stamp, for DTSTAMP which must be absolute. */
function utcStamp(date: Date): string {
  return date.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

interface EventInput {
  uid: string;
  start: Date;
  startHour: number;
  durationMin: number;
  summary: string;
  description?: string;
  /** Weekly recurrence on these ICS weekdays. */
  byDay?: string[];
  /** Daily recurrence. */
  daily?: boolean;
  count: number;
  alarmMinutesBefore?: number;
}

function buildEvent(e: EventInput, dtstamp: string): string[] {
  const endHour = e.startHour + e.durationMin / 60;
  const lines = [
    "BEGIN:VEVENT",
    `UID:${e.uid}`,
    `DTSTAMP:${dtstamp}`,
    `DTSTART:${localStamp(e.start, e.startHour)}`,
    `DTEND:${localStamp(e.start, endHour)}`,
    `SUMMARY:${esc(e.summary)}`,
  ];

  if (e.description) lines.push(`DESCRIPTION:${esc(e.description)}`);

  if (e.byDay?.length) {
    lines.push(`RRULE:FREQ=WEEKLY;BYDAY=${e.byDay.join(",")};COUNT=${e.count}`);
  } else if (e.daily) {
    lines.push(`RRULE:FREQ=DAILY;COUNT=${e.count}`);
  }

  if (e.alarmMinutesBefore !== undefined) {
    lines.push(
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      `TRIGGER:-PT${e.alarmMinutesBefore}M`,
      `DESCRIPTION:${esc(e.summary)}`,
      "END:VALARM"
    );
  }

  lines.push("TRANSP:TRANSPARENT", "END:VEVENT");
  return lines;
}

// ── Builder ─────────────────────────────────────────────────────────────────

/** Next occurrence of `weekday` (0=Sun) at or after today. */
function nextWeekday(weekday: number): Date {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  const delta = (weekday - d.getDay() + 7) % 7;
  d.setDate(d.getDate() + delta);
  return d;
}

function tomorrow(): Date {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + 1);
  return d;
}

export function buildIcs(plan: Plan, opts: CalendarOptions): string {
  const brand = process.env.NEXT_PUBLIC_BRAND_NAME || "Health Club";
  const dtstamp = utcStamp(new Date());
  const weeks = Math.min(52, Math.max(1, Math.round(opts.weeks)));

  const lines: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    `PRODID:-//${esc(brand)}//Plan Export//EN`,
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${esc(`${brand} — ${plan.intake.name.split(" ")[0]}'s plan`)}`,
    "X-WR-TIMEZONE:Africa/Lagos",
  ];

  let seq = 0;
  const uid = () => `hc-${plan.id}-${seq++}@healthclub`;

  // ── Training ─────────────────────────────────────────────────────────────
  if (opts.workouts && plan.workout.days.length > 0) {
    const days =
      WORKOUT_DAYS[plan.workout.daysPerWeek] ?? WORKOUT_DAYS[3];

    plan.workout.days.forEach((session, i) => {
      const weekday = days[i % days.length];
      if (weekday === undefined) return;

      const detail = [
        session.focus,
        "",
        `Warm-up: ${session.warmup}`,
        "",
        ...session.exercises.map(
          (ex, n) => `${n + 1}. ${ex.name} — ${ex.sets}, rest ${ex.rest}`
        ),
        session.finisher ? `\nFinisher: ${session.finisher}` : "",
        "",
        plan.workout.progression,
      ]
        .filter((l) => l !== undefined)
        .join("\n");

      lines.push(
        ...buildEvent(
          {
            uid: uid(),
            start: nextWeekday(weekday),
            startHour: opts.workoutHour,
            durationMin: session.durationMin,
            summary: `Train — ${session.focus}`,
            description: detail,
            byDay: [ICS_DAYS[weekday]],
            count: weeks,
            alarmMinutesBefore: 30,
          },
          dtstamp
        )
      );
    });
  }

  // ── Meals (opt-in) ───────────────────────────────────────────────────────
  if (opts.meals) {
    // One recurring event per slot, using day one as the template. Putting all
    // seven distinct days in would mean 28 separate series and a calendar
    // nobody can read.
    plan.week[0].meals.forEach((meal) => {
      const hour = SLOT_HOURS[meal.slot] ?? 12;
      const detail = [
        `${meal.kcal} kcal · ${meal.proteinG} g protein`,
        "",
        ...meal.items.map((i) => `• ${i.food} — ${i.portion} (${i.kcal} kcal)`),
        meal.note ? `\nTip: ${meal.note}` : "",
        "",
        "Any day of your plan can be swapped for any other — they hit the same target.",
      ]
        .filter(Boolean)
        .join("\n");

      lines.push(
        ...buildEvent(
          {
            uid: uid(),
            start: tomorrow(),
            startHour: hour,
            durationMin: 40,
            summary: `${meal.slot} — ${meal.kcal} kcal`,
            description: detail,
            daily: true,
            count: weeks * 7,
            alarmMinutesBefore: 10,
          },
          dtstamp
        )
      );
    });
  }

  // ── Fasting window ───────────────────────────────────────────────────────
  if (
    opts.fasting &&
    plan.fasting.recommended &&
    plan.fasting.windowStartHour !== undefined &&
    plan.fasting.windowEndHour !== undefined
  ) {
    lines.push(
      ...buildEvent(
        {
          uid: uid(),
          start: tomorrow(),
          startHour: plan.fasting.windowStartHour,
          durationMin: 15,
          summary: "Eating window opens",
          description: `${plan.fasting.protocol}\n\n${plan.fasting.breakFastWith}`,
          daily: true,
          count: weeks * 7,
        },
        dtstamp
      ),
      ...buildEvent(
        {
          uid: uid(),
          start: tomorrow(),
          startHour: plan.fasting.windowEndHour,
          durationMin: 15,
          summary: "Kitchen closes",
          description: `${plan.fasting.protocol}\n\nWater, black coffee, plain tea and unsweetened zobo are fine from here.`,
          daily: true,
          count: weeks * 7,
          alarmMinutesBefore: 30,
        },
        dtstamp
      )
    );
  }

  // ── Sunday shop and prep ─────────────────────────────────────────────────
  if (opts.prep) {
    const list = plan.groceryList
      .map((g) => `${g.category}\n${g.items.map((i) => `• ${i}`).join("\n")}`)
      .join("\n\n");

    lines.push(
      ...buildEvent(
        {
          uid: uid(),
          start: nextWeekday(0),
          startHour: 10,
          durationMin: 90,
          summary: "Market run — this week's food",
          description: `Your week's list:\n\n${list}`,
          byDay: ["SU"],
          count: weeks,
          alarmMinutesBefore: 60,
        },
        dtstamp
      ),
      ...buildEvent(
        {
          uid: uid(),
          start: nextWeekday(0),
          startHour: 16,
          durationMin: 90,
          summary: "Cook this week's protein",
          description:
            "Boil eggs, cook the beans, grill or bake the chicken and fish, portion it into containers.\n\nThis is the single highest-value 90 minutes of your week. The plan fails on Wednesday evenings when nothing is ready and buka is three minutes away.",
          byDay: ["SU"],
          count: weeks,
          alarmMinutesBefore: 30,
        },
        dtstamp
      )
    );
  }

  // ── Weekly weigh-in ──────────────────────────────────────────────────────
  if (opts.weighIn) {
    lines.push(
      ...buildEvent(
        {
          uid: uid(),
          start: nextWeekday(6),
          startHour: 7,
          durationMin: 10,
          summary: "Weigh in + measure waist",
          description:
            "Same day, same time, first thing, after the toilet and before food or water.\n\nJudge the four-week trend, never a single reading — body water swings 1–2 kg from salt, sleep and stress, which is more than a good week of fat loss.",
          byDay: ["SA"],
          count: weeks,
          alarmMinutesBefore: 0,
        },
        dtstamp
      )
    );
  }

  lines.push("END:VCALENDAR");

  // CRLF endings are required by the spec; some clients reject bare LF.
  return lines.map(fold).join("\r\n") + "\r\n";
}

/** Parses querystring options, falling back to the defaults. */
export function parseCalendarOptions(params: URLSearchParams): CalendarOptions {
  const bool = (key: string, fallback: boolean) => {
    const v = params.get(key);
    if (v === null) return fallback;
    return v === "1" || v === "true";
  };

  const hourRaw = Number(params.get("hour"));
  const weeksRaw = Number(params.get("weeks"));

  return {
    workouts: bool("workouts", DEFAULT_CALENDAR_OPTIONS.workouts),
    meals: bool("meals", DEFAULT_CALENDAR_OPTIONS.meals),
    prep: bool("prep", DEFAULT_CALENDAR_OPTIONS.prep),
    weighIn: bool("weighin", DEFAULT_CALENDAR_OPTIONS.weighIn),
    fasting: bool("fasting", DEFAULT_CALENDAR_OPTIONS.fasting),
    workoutHour:
      Number.isFinite(hourRaw) && hourRaw >= 4 && hourRaw <= 22
        ? hourRaw
        : DEFAULT_CALENDAR_OPTIONS.workoutHour,
    weeks:
      Number.isFinite(weeksRaw) && weeksRaw >= 1 && weeksRaw <= 52
        ? Math.round(weeksRaw)
        : DEFAULT_CALENDAR_OPTIONS.weeks,
  };
}
