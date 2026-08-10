"use client";

import { useState } from "react";
import type { Preview } from "@/lib/engine";

// ────────────────────────────────────────────────────────────────────────────
// The free results.
//
// This screen decides whether someone pays, and the first version failed on
// real users: too much prose, and "BMI 30.1" meant nothing to them. So the
// rule here is that every number must be *shown* — a marker on a scale, two
// bars side by side, a line from now to a date — with at most one sentence
// underneath.
//
// Anything longer lives behind a "what does this mean?" tap. People who want
// the detail can have it; nobody is made to read it to understand their own
// numbers.
// ────────────────────────────────────────────────────────────────────────────

function Explainer({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="mt-2">
      <button
        onClick={() => setOpen((v) => !v)}
        className="inline-flex items-center gap-1 text-[13px] font-semibold text-[var(--color-green)]"
        aria-expanded={open}
      >
        <span
          aria-hidden
          className="grid h-4 w-4 place-items-center rounded-full border border-[var(--color-green)] text-[10px] leading-none"
        >
          ?
        </span>
        What does this mean?
      </button>
      {open && (
        <p className="mt-2 rounded-xl bg-[var(--color-wash)] px-3.5 py-3 text-[13px] leading-relaxed text-[var(--color-ink-soft)]">
          {children}
        </p>
      )}
    </div>
  );
}

/** BMI as a marker on a coloured scale — instantly readable, no maths. */
function BmiScale({ bmi }: { bmi: Preview["bmi"] }) {
  // Widths are proportional to each band's share of the drawn 15–40 range.
  const bands = [
    { label: "Under", width: 14, colour: "#8FB4D9" },
    { label: "Healthy", width: 26, colour: "#0E7A4F" },
    { label: "Over", width: 20, colour: "#C9A227" },
    { label: "Obese", width: 40, colour: "#C4622D" },
  ];

  return (
    <div>
      <div className="flex items-end justify-between">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--color-muted)]">
            Where you are now
          </p>
          <p className="mt-1 text-3xl font-bold text-[var(--color-ink)]">
            {bmi.value}
            <span className="ml-2 text-base font-semibold text-[var(--color-muted)]">
              {bmi.category}
            </span>
          </p>
        </div>
      </div>

      <div className="relative mt-5 pt-6">
        {/* Marker */}
        <div
          className="absolute top-0 -translate-x-1/2 transition-all duration-700"
          style={{ left: `${bmi.position}%` }}
        >
          <div className="flex flex-col items-center">
            <span className="rounded-md bg-[var(--color-ink)] px-2 py-0.5 text-[10px] font-bold text-white">
              You
            </span>
            <span
              aria-hidden
              className="h-2 w-0.5 bg-[var(--color-ink)]"
            />
          </div>
        </div>

        <div className="flex h-3 overflow-hidden rounded-full">
          {bands.map((b) => (
            <div
              key={b.label}
              style={{ width: `${b.width}%`, background: b.colour }}
              title={b.label}
            />
          ))}
        </div>

        <div className="mt-1.5 flex text-[10px] font-medium text-[var(--color-muted)]">
          {bands.map((b) => (
            <span key={b.label} style={{ width: `${b.width}%` }} className="text-center">
              {b.label}
            </span>
          ))}
        </div>
      </div>

      <p className="mt-4 text-[15px] leading-relaxed text-[var(--color-ink-soft)]">
        {bmi.plain}
      </p>
      <p className="mt-1 text-[13px] text-[var(--color-muted)]">
        Healthy for your height: {bmi.healthyRange[0]}–{bmi.healthyRange[1]} kg
      </p>
      <Explainer>{bmi.whatIsIt}</Explainer>
    </div>
  );
}

/** Two bars: what you burn vs what you eat. The gap is the whole product. */
function EnergyGap({ energy }: { energy: Preview["energy"] }) {
  const isDeficit = energy.direction === "deficit";
  const gapLabel =
    energy.direction === "maintain"
      ? "Matched"
      : `${Math.abs(energy.gap).toLocaleString()} kcal ${isDeficit ? "gap" : "extra"}`;

  return (
    <div>
      <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--color-muted)]">
        Why it works
      </p>

      <div className="mt-4 space-y-3">
        <div>
          <div className="mb-1 flex items-baseline justify-between text-sm">
            <span className="font-semibold">Your body burns</span>
            <span className="font-bold">{energy.burns.toLocaleString()}</span>
          </div>
          <div className="h-8 overflow-hidden rounded-lg bg-[var(--color-rule)]">
            <div
              className="h-full rounded-lg bg-[var(--color-ink)]/75 transition-all duration-700"
              style={{ width: `${energy.burnsWidth}%` }}
            />
          </div>
        </div>

        <div>
          <div className="mb-1 flex items-baseline justify-between text-sm">
            <span className="font-semibold">You&apos;ll eat</span>
            <span className="font-bold text-[var(--color-green)]">
              {energy.eats.toLocaleString()}
            </span>
          </div>
          <div className="h-8 overflow-hidden rounded-lg bg-[var(--color-rule)]">
            <div
              className="h-full rounded-lg bg-[var(--color-green)] transition-all duration-700"
              style={{ width: `${energy.eatsWidth}%` }}
            />
          </div>
        </div>
      </div>

      {energy.direction !== "maintain" && (
        <div className="mt-4 flex items-center gap-2.5 rounded-xl bg-[var(--color-wash)] px-4 py-3">
          <span className="text-xl font-bold text-[var(--color-green)]">
            {isDeficit ? "↓" : "↑"}
          </span>
          <div>
            <p className="text-sm font-bold text-[var(--color-green-dark)]">{gapLabel}</p>
            <p className="text-[13px] leading-snug text-[var(--color-ink-soft)]">
              {isDeficit
                ? "This is what comes off you as fat, every day."
                : "This is what builds new muscle, every day."}
            </p>
          </div>
        </div>
      )}

      <Explainer>{energy.whatIsIt}</Explainer>
    </div>
  );
}

/** Now → target, with a real date. Makes the goal feel reachable. */
function Timeline({ timeline }: { timeline: NonNullable<Preview["timeline"]> }) {
  return (
    <div>
      <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--color-muted)]">
        Your timeline
      </p>

      <div className="mt-4 flex items-center gap-3">
        <div className="text-center">
          <p className="text-2xl font-bold">{timeline.fromKg}</p>
          <p className="text-[11px] text-[var(--color-muted)]">kg now</p>
        </div>

        <div className="relative flex-1">
          <div className="h-1.5 rounded-full bg-gradient-to-r from-[var(--color-rule)] to-[var(--color-green)]" />
          <p className="mt-2 text-center text-[11px] font-semibold text-[var(--color-green)]">
            {timeline.weeks} weeks
          </p>
        </div>

        <div className="text-center">
          <p className="text-2xl font-bold text-[var(--color-green)]">{timeline.toKg}</p>
          <p className="text-[11px] text-[var(--color-muted)]">kg target</p>
        </div>
      </div>

      <p className="mt-3 text-[15px] leading-relaxed text-[var(--color-ink-soft)]">
        {timeline.plain} On track for{" "}
        <strong className="text-[var(--color-ink)]">{timeline.targetDate}</strong>.
      </p>
    </div>
  );
}

/** Macros as one stacked bar. Nobody needs three numbers explained. */
function Plate({ plate }: { plate: Preview["plate"] }) {
  const parts = [
    { label: "Protein", g: plate.proteinG, pct: plate.proteinPct, colour: "var(--color-green)" },
    { label: "Carbs", g: plate.carbsG, pct: plate.carbsPct, colour: "#8FD9B6" },
    { label: "Fat", g: plate.fatG, pct: plate.fatPct, colour: "#C9A227" },
  ];

  return (
    <div>
      <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--color-muted)]">
        What that food is made of
      </p>

      <div className="mt-3 flex h-7 overflow-hidden rounded-lg">
        {parts.map((p) => (
          <div
            key={p.label}
            style={{ width: `${p.pct}%`, background: p.colour }}
            className="transition-all duration-700"
          />
        ))}
      </div>

      <div className="mt-3 grid grid-cols-3 gap-2">
        {parts.map((p) => (
          <div key={p.label} className="text-center">
            <span
              aria-hidden
              className="mx-auto mb-1 block h-2 w-2 rounded-full"
              style={{ background: p.colour }}
            />
            <p className="text-sm font-bold">{p.g} g</p>
            <p className="text-[11px] text-[var(--color-muted)]">{p.label}</p>
          </div>
        ))}
      </div>

      <p className="mt-3 text-[14px] leading-relaxed text-[var(--color-ink-soft)]">
        {plate.plain}
      </p>
    </div>
  );
}

export default function Results({ preview }: { preview: Preview }) {
  return (
    <div className="animate-fade-up overflow-hidden rounded-2xl border border-[var(--color-rule)] bg-white shadow-[var(--shadow-card)]">
      <div className="bg-grain px-6 py-6 sm:px-8">
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--color-green-light)]">
          Your free results
        </p>
        <h2 className="mt-2 text-2xl font-bold leading-tight text-white sm:text-[28px]">
          {preview.headline}
        </h2>
      </div>

      {/* The headline number, made unmissable */}
      <div className="grid grid-cols-2 divide-x divide-[var(--color-rule)] border-b border-[var(--color-rule)]">
        <div className="px-4 py-5 text-center">
          <p className="text-3xl font-bold text-[var(--color-green)] sm:text-4xl">
            {preview.targets.kcal.toLocaleString()}
          </p>
          <p className="mt-0.5 text-[12px] font-medium text-[var(--color-muted)]">
            calories a day
          </p>
        </div>
        <div className="px-4 py-5 text-center">
          <p className="text-3xl font-bold text-[var(--color-green)] sm:text-4xl">
            {preview.targets.proteinG}
            <span className="text-xl">g</span>
          </p>
          <p className="mt-0.5 text-[12px] font-medium text-[var(--color-muted)]">
            protein a day
          </p>
        </div>
      </div>

      <div className="divide-y divide-[var(--color-rule)]">
        <div className="px-6 py-6 sm:px-8">
          <BmiScale bmi={preview.bmi} />
        </div>

        <div className="px-6 py-6 sm:px-8">
          <EnergyGap energy={preview.energy} />
        </div>

        {preview.timeline && (
          <div className="px-6 py-6 sm:px-8">
            <Timeline timeline={preview.timeline} />
          </div>
        )}

        <div className="px-6 py-6 sm:px-8">
          <Plate plate={preview.plate} />
        </div>
      </div>
    </div>
  );
}
