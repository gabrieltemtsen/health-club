"use client";

import { useMemo, useState } from "react";

// ────────────────────────────────────────────────────────────────────────────
// Calendar export picker.
//
// Meals default to OFF. Twenty-eight recurring events a week buries someone's
// real calendar and gets the whole subscription deleted, so the noisy option
// has to be chosen deliberately and the cost of choosing it is stated.
// ────────────────────────────────────────────────────────────────────────────

const OPTIONS = [
  {
    key: "workouts",
    label: "Training sessions",
    hint: "Spread across the week, with the full session in the notes",
    on: true,
  },
  {
    key: "prep",
    label: "Sunday market run + cook-up",
    hint: "Your shopping list travels with the event",
    on: true,
  },
  {
    key: "weighin",
    label: "Saturday weigh-in",
    hint: "Same day, same time — the only way the trend means anything",
    on: true,
  },
  {
    key: "fasting",
    label: "Eating window",
    hint: "When it opens, and when the kitchen closes",
    on: true,
  },
  {
    key: "meals",
    label: "Every meal",
    hint: "Adds 3–4 daily reminders. Useful at first, noisy after a fortnight.",
    on: false,
  },
] as const;

const HOURS = [
  { value: 6, label: "6am" },
  { value: 6.5, label: "6:30am" },
  { value: 7, label: "7am" },
  { value: 12.5, label: "12:30pm" },
  { value: 17, label: "5pm" },
  { value: 18, label: "6pm" },
  { value: 19, label: "7pm" },
  { value: 20, label: "8pm" },
];

export default function CalendarExport({
  planId,
  hasFasting,
}: {
  planId: string;
  hasFasting: boolean;
}) {
  const [on, setOn] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(OPTIONS.map((o) => [o.key, o.on]))
  );
  const [hour, setHour] = useState(18);
  const [weeks, setWeeks] = useState(12);

  const visible = OPTIONS.filter((o) => o.key !== "fasting" || hasFasting);
  const anySelected = visible.some((o) => on[o.key]);

  const href = useMemo(() => {
    const p = new URLSearchParams();
    visible.forEach((o) => p.set(o.key, on[o.key] ? "1" : "0"));
    if (!hasFasting) p.set("fasting", "0");
    p.set("hour", String(hour));
    p.set("weeks", String(weeks));
    return `/api/plan/${planId}/calendar?${p.toString()}`;
  }, [on, hour, weeks, planId, hasFasting, visible]);

  const eventCount = useMemo(() => {
    let n = 0;
    if (on.workouts) n += 4;
    if (on.prep) n += 2;
    if (on.weighin) n += 1;
    if (on.fasting && hasFasting) n += 14;
    if (on.meals) n += 21;
    return n;
  }, [on, hasFasting]);

  return (
    <div>
      <p className="text-[15px] leading-relaxed text-[var(--color-muted)]">
        Puts your plan into Google Calendar, Apple Calendar or Outlook as
        reminders. Pick what you want — you can always download it again with
        different choices.
      </p>

      <div className="mt-4 space-y-2">
        {visible.map((o) => (
          <label
            key={o.key}
            className={`flex cursor-pointer items-start gap-3 rounded-xl border-2 px-4 py-3 transition-colors ${
              on[o.key]
                ? "border-[var(--color-green)] bg-[var(--color-wash)]"
                : "border-[var(--color-rule)] hover:border-[var(--color-green-light)]"
            }`}
          >
            <input
              type="checkbox"
              checked={Boolean(on[o.key])}
              onChange={(e) => setOn((s) => ({ ...s, [o.key]: e.target.checked }))}
              className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--color-green)]"
            />
            <span className="min-w-0">
              <span className="block text-[15px] font-semibold">{o.label}</span>
              <span className="mt-0.5 block text-sm leading-snug text-[var(--color-muted)]">
                {o.hint}
              </span>
            </span>
          </label>
        ))}
      </div>

      {on.workouts && (
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <label className="text-sm font-semibold">Train at</label>
          <select
            value={hour}
            onChange={(e) => setHour(Number(e.target.value))}
            className="rounded-xl border-2 border-[var(--color-rule)] bg-white px-3 py-2 text-sm focus:border-[var(--color-green)] focus:outline-none"
          >
            {HOURS.map((h) => (
              <option key={h.value} value={h.value}>
                {h.label}
              </option>
            ))}
          </select>

          <label className="text-sm font-semibold">for</label>
          <select
            value={weeks}
            onChange={(e) => setWeeks(Number(e.target.value))}
            className="rounded-xl border-2 border-[var(--color-rule)] bg-white px-3 py-2 text-sm focus:border-[var(--color-green)] focus:outline-none"
          >
            {[4, 8, 12, 26].map((w) => (
              <option key={w} value={w}>
                {w} weeks
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <a
          href={anySelected ? href : undefined}
          aria-disabled={!anySelected}
          className={`inline-flex items-center gap-2 rounded-xl px-6 py-3 font-semibold transition-colors ${
            anySelected
              ? "bg-[var(--color-green)] text-white hover:bg-[var(--color-green-dark)]"
              : "cursor-not-allowed bg-[var(--color-rule)] text-[var(--color-muted)]"
          }`}
        >
          Add to calendar
        </a>
        {anySelected && (
          <span className="text-sm text-[var(--color-muted)]">
            about {eventCount} reminders a week
          </span>
        )}
      </div>

      <p className="mt-4 text-[13px] leading-relaxed text-[var(--color-muted)]">
        <strong>On a phone:</strong> tap the button and your calendar app will
        offer to import it.{" "}
        <strong>On a computer:</strong> it downloads a{" "}
        <code className="rounded bg-[var(--color-wash)] px-1">.ics</code> file —
        open it, or in Google Calendar use Settings → Import &amp; export.
      </p>
    </div>
  );
}
