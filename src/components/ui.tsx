"use client";

import type { ReactNode } from "react";

// Small shared primitives. Kept in one file so the visual language stays
// consistent — every card, field and button in the funnel comes from here.

export function OptionCard({
  selected,
  onClick,
  title,
  subtitle,
  icon,
  compact,
}: {
  selected: boolean;
  onClick: () => void;
  title: string;
  subtitle?: string;
  icon?: ReactNode;
  compact?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={`group w-full rounded-xl border-2 text-left transition-all ${
        compact ? "px-4 py-3" : "px-4 py-4"
      } ${
        selected
          ? "border-[var(--color-green)] bg-[var(--color-wash)] shadow-sm"
          : "border-[var(--color-rule)] bg-white hover:border-[var(--color-green-light)] hover:bg-[var(--color-wash)]/50"
      }`}
    >
      <div className="flex items-start gap-3">
        {icon ? (
          <span className="mt-0.5 shrink-0 text-xl leading-none">{icon}</span>
        ) : null}
        <span className="min-w-0 flex-1">
          <span
            className={`block font-semibold ${
              selected ? "text-[var(--color-green-dark)]" : "text-[var(--color-ink)]"
            }`}
          >
            {title}
          </span>
          {subtitle ? (
            <span className="mt-0.5 block text-sm leading-snug text-[var(--color-muted)]">
              {subtitle}
            </span>
          ) : null}
        </span>
        <span
          aria-hidden
          className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full border-2 transition-colors ${
            selected
              ? "border-[var(--color-green)] bg-[var(--color-green)]"
              : "border-[var(--color-rule)] group-hover:border-[var(--color-green-light)]"
          }`}
        >
          {selected ? (
            <svg viewBox="0 0 12 12" className="h-3 w-3 text-white" fill="none">
              <path
                d="M2.5 6.3 4.8 8.6 9.5 3.9"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          ) : null}
        </span>
      </div>
    </button>
  );
}

export function Field({
  label,
  hint,
  suffix,
  error,
  children,
}: {
  label: string;
  hint?: string;
  suffix?: string;
  error?: string;
  children: ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-semibold text-[var(--color-ink)]">
        {label}
      </span>
      {hint ? (
        <span className="mb-2 block text-sm text-[var(--color-muted)]">{hint}</span>
      ) : null}
      <span className="relative block">
        {children}
        {suffix ? (
          <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-sm font-medium text-[var(--color-muted)]">
            {suffix}
          </span>
        ) : null}
      </span>
      {error ? (
        <span className="mt-1.5 block text-sm text-red-600">{error}</span>
      ) : null}
    </label>
  );
}

export const inputClass =
  "w-full rounded-xl border-2 border-[var(--color-rule)] bg-white px-4 py-3 text-[var(--color-ink)] transition-colors placeholder:text-[var(--color-muted)]/60 focus:border-[var(--color-green)] focus:outline-none";

export function PrimaryButton({
  children,
  onClick,
  disabled,
  type = "button",
  full,
}: {
  children: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  type?: "button" | "submit";
  full?: boolean;
}) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--color-green)] px-6 py-3.5 font-semibold text-white shadow-sm transition-all hover:bg-[var(--color-green-dark)] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-40 ${
        full ? "w-full" : ""
      }`}
    >
      {children}
    </button>
  );
}

export function GhostButton({
  children,
  onClick,
}: {
  children: ReactNode;
  onClick?: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex items-center gap-1.5 rounded-xl px-4 py-3.5 font-medium text-[var(--color-muted)] transition-colors hover:text-[var(--color-ink)]"
    >
      {children}
    </button>
  );
}

export function Spinner({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg className={`animate-spin ${className}`} viewBox="0 0 24 24" fill="none">
      <circle
        cx="12"
        cy="12"
        r="10"
        stroke="currentColor"
        strokeWidth="3"
        className="opacity-25"
      />
      <path
        d="M22 12a10 10 0 0 1-10 10"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
      />
    </svg>
  );
}
