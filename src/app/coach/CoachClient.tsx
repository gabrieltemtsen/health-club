"use client";

import { useEffect, useRef, useState } from "react";
import type { Macros } from "@/lib/engine/types";
import type { CheckIn, ProgressSummary, SubscriptionStatus } from "@/lib/subscriber";
import SupportLink from "@/components/SupportLink";
import { Spinner, inputClass } from "@/components/ui";

interface Msg {
  role: "user" | "model";
  content: string;
}

const SUGGESTIONS = [
  "I'm eating out tonight — what should I order?",
  "Why has my weight stopped moving?",
  "Can I swap eba for rice?",
  "I missed three days. What now?",
];

export default function CoachClient({
  name,
  status,
  periodEnd,
  planId,
  targets,
  progress,
  checkIns,
  history,
}: {
  name: string;
  status: SubscriptionStatus;
  periodEnd: string | null;
  planId: string | null;
  targets: Macros | null;
  progress: ProgressSummary;
  checkIns: CheckIn[];
  history: { role: "user" | "model"; content: string }[];
}) {
  const first = name.split(" ")[0] || "there";
  const [tab, setTab] = useState<"coach" | "progress">("coach");
  const [messages, setMessages] = useState<Msg[]>(history);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [error, setError] = useState("");
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, streaming]);

  async function send(text: string) {
    const message = text.trim();
    if (!message || streaming) return;

    setInput("");
    setError("");
    setMessages((m) => [...m, { role: "user", content: message }, { role: "model", content: "" }]);
    setStreaming(true);

    try {
      const res = await fetch("/api/coach/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message }),
      });

      if (!res.ok || !res.body) {
        const json = await res.json().catch(() => ({ error: "Something went wrong." }));
        setError(json.error ?? "Something went wrong.");
        setMessages((m) => m.slice(0, -1));
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let acc = "";
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        acc += decoder.decode(value, { stream: true });
        // Replace the trailing placeholder as tokens arrive.
        setMessages((m) => [...m.slice(0, -1), { role: "model", content: acc }]);
      }
    } catch {
      setError("Lost connection. Try again.");
      setMessages((m) => m.slice(0, -1));
    } finally {
      setStreaming(false);
      inputRef.current?.focus();
    }
  }

  return (
    <main className="min-h-screen bg-[var(--color-wash)]/40">
      <header className="sticky top-0 z-10 border-b border-[var(--color-rule)] bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-5 py-3">
          <div className="min-w-0">
            <p className="truncate text-sm font-bold text-[var(--color-green-dark)]">
              Coach · {first}
            </p>
            {targets && (
              <p className="truncate text-xs text-[var(--color-muted)]">
                {targets.kcal} kcal · {targets.proteinG} g protein
              </p>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-1 rounded-xl bg-[var(--color-wash)] p-1">
            {(["coach", "progress"] as const).map((t) => (
              <button
                key={t}
                onClick={() => setTab(t)}
                className={`rounded-lg px-3 py-1.5 text-sm font-semibold capitalize transition-colors ${
                  tab === t
                    ? "bg-white text-[var(--color-green-dark)] shadow-sm"
                    : "text-[var(--color-muted)]"
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        </div>
      </header>

      {status === "past_due" && (
        <div className="border-b border-amber-200 bg-amber-50 px-5 py-2.5 text-center text-sm text-amber-900">
          Your last payment didn&apos;t go through. We&apos;ll retry — your access
          continues in the meantime.
        </div>
      )}
      {status === "cancelled" && periodEnd && (
        <div className="border-b border-[var(--color-rule)] bg-white px-5 py-2.5 text-center text-sm text-[var(--color-muted)]">
          Cancelled — you keep access until{" "}
          {new Date(periodEnd).toLocaleDateString("en-GB", {
            day: "numeric",
            month: "long",
          })}
          .
        </div>
      )}

      <div className="mx-auto max-w-3xl px-5 py-5">
        {tab === "coach" ? (
          <>
            <div className="space-y-4 pb-40">
              {messages.length === 0 && (
                <div className="rounded-2xl border border-[var(--color-rule)] bg-white p-6">
                  <h1 className="text-xl font-bold">Ask me anything, {first}.</h1>
                  <p className="mt-2 text-[15px] leading-relaxed text-[var(--color-muted)]">
                    I know your plan, your targets and your check-ins. Questions about
                    food, training, portions, or why the scale is being annoying — all
                    fair game.
                  </p>
                  <div className="mt-5 grid gap-2">
                    {SUGGESTIONS.map((s) => (
                      <button
                        key={s}
                        onClick={() => send(s)}
                        className="rounded-xl border border-[var(--color-rule)] px-4 py-3 text-left text-sm transition-colors hover:border-[var(--color-green)] hover:bg-[var(--color-wash)]/60"
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {messages.map((m, i) => (
                <div
                  key={i}
                  className={m.role === "user" ? "flex justify-end" : "flex justify-start"}
                >
                  <div
                    className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-4 py-3 text-[15px] leading-relaxed ${
                      m.role === "user"
                        ? "bg-[var(--color-green)] text-white"
                        : "border border-[var(--color-rule)] bg-white text-[var(--color-ink-soft)]"
                    }`}
                  >
                    {m.content || (
                      <span className="inline-flex items-center gap-2 text-[var(--color-muted)]">
                        <Spinner className="h-3.5 w-3.5" /> thinking
                      </span>
                    )}
                  </div>
                </div>
              ))}
              {error && (
                <p role="alert" className="text-center text-sm text-red-600">
                  {error}
                </p>
              )}
              <div ref={endRef} />
            </div>

            {/* Composer */}
            <div className="fixed inset-x-0 bottom-0 border-t border-[var(--color-rule)] bg-white/95 backdrop-blur">
              <div className="mx-auto flex max-w-3xl items-end gap-2 px-5 py-3">
                <textarea
                  ref={inputRef}
                  rows={1}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      send(input);
                    }
                  }}
                  placeholder="Ask your coach…"
                  className={`${inputClass} max-h-32 flex-1 resize-none py-3`}
                />
                <button
                  onClick={() => send(input)}
                  disabled={streaming || !input.trim()}
                  className="shrink-0 rounded-xl bg-[var(--color-green)] px-5 py-3 font-semibold text-white transition-colors hover:bg-[var(--color-green-dark)] disabled:opacity-40"
                >
                  {streaming ? <Spinner /> : "Send"}
                </button>
              </div>
              <p className="pb-2 text-center text-[11px] text-[var(--color-muted)]">
                Not medical advice. See a doctor for anything clinical.
              </p>
            </div>
          </>
        ) : (
          <ProgressTab
            progress={progress}
            checkIns={checkIns}
            planId={planId}
            periodEnd={periodEnd}
            status={status}
          />
        )}
      </div>
    </main>
  );
}

function ProgressTab({
  progress,
  checkIns,
  planId,
  periodEnd,
  status,
}: {
  progress: ProgressSummary;
  checkIns: CheckIn[];
  planId: string | null;
  periodEnd: string | null;
  status: SubscriptionStatus;
}) {
  const [weight, setWeight] = useState("");
  const [waist, setWaist] = useState("");
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState<{ verdict: string; update?: string } | null>(null);
  const [error, setError] = useState("");
  const [cancelling, setCancelling] = useState(false);

  async function submit() {
    setSaving(true);
    setError("");
    try {
      const res = await fetch("/api/coach/checkin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ weightKg: Number(weight), waistCm: waist ? Number(waist) : undefined }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Couldn't save that.");
        return;
      }
      setResult({ verdict: json.progress.verdict, update: json.update?.message });
      setWeight("");
      setWaist("");
    } catch {
      setError("Couldn't reach the server.");
    } finally {
      setSaving(false);
    }
  }

  async function cancel() {
    if (!confirm("Cancel your subscription? You keep access until the end of the month you've paid for.")) return;
    setCancelling(true);
    try {
      const res = await fetch("/api/subscribe/cancel", { method: "POST" });
      const json = await res.json();
      alert(json.message ?? "Cancelled.");
      location.reload();
    } finally {
      setCancelling(false);
    }
  }

  const sorted = [...checkIns].sort((a, b) => a.date.localeCompare(b.date));
  const weights = sorted.map((c) => c.weightKg);
  const min = Math.min(...weights, Infinity);
  const max = Math.max(...weights, -Infinity);
  const span = max - min || 1;

  return (
    <div className="space-y-5 pb-16">
      <section className="rounded-2xl border border-[var(--color-rule)] bg-white p-6">
        <h2 className="font-bold">Log this week</h2>
        <p className="mt-1 text-sm text-[var(--color-muted)]">
          First thing in the morning, after the toilet, before food.
        </p>
        <div className="mt-4 flex flex-wrap gap-3">
          <input
            className={`${inputClass} w-32 py-2.5`}
            type="number"
            inputMode="decimal"
            placeholder="kg"
            value={weight}
            onChange={(e) => setWeight(e.target.value)}
            aria-label="Weight in kilograms"
          />
          <input
            className={`${inputClass} w-36 py-2.5`}
            type="number"
            inputMode="decimal"
            placeholder="waist cm"
            value={waist}
            onChange={(e) => setWaist(e.target.value)}
            aria-label="Waist in centimetres"
          />
          <button
            onClick={submit}
            disabled={saving || !weight}
            className="rounded-xl bg-[var(--color-green)] px-6 py-2.5 font-semibold text-white disabled:opacity-40"
          >
            {saving ? <Spinner /> : "Save"}
          </button>
        </div>
        {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
        {result && (
          <div className="mt-4 space-y-2 rounded-xl bg-[var(--color-wash)] px-4 py-3 text-sm leading-relaxed">
            <p>{result.verdict}</p>
            {result.update && <p className="font-semibold text-[var(--color-green-dark)]">{result.update}</p>}
          </div>
        )}
      </section>

      <section className="rounded-2xl border border-[var(--color-rule)] bg-white p-6">
        <h2 className="font-bold">Where you are</h2>
        <p className="mt-2 text-[15px] leading-relaxed text-[var(--color-ink-soft)]">
          {progress.verdict}
        </p>

        <div className="mt-4 grid grid-cols-3 gap-3">
          {[
            ["Now", progress.latestWeightKg !== null ? `${progress.latestWeightKg} kg` : "—"],
            [
              "Change",
              progress.changeKg !== null
                ? `${progress.changeKg > 0 ? "+" : ""}${progress.changeKg} kg`
                : "—",
            ],
            ["Per week", progress.weeklyRateKg !== null ? `${progress.weeklyRateKg} kg` : "—"],
          ].map(([label, value]) => (
            <div key={label} className="rounded-xl bg-[var(--color-wash)] px-3 py-4 text-center">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--color-muted)]">
                {label}
              </p>
              <p className="mt-1 text-lg font-bold text-[var(--color-green)]">{value}</p>
            </div>
          ))}
        </div>

        {sorted.length >= 2 && (
          <div className="mt-5">
            <div className="flex h-28 items-end gap-1.5">
              {sorted.map((c) => (
                <div key={c.date} className="group relative flex-1" title={`${c.date}: ${c.weightKg} kg`}>
                  <div
                    className="w-full rounded-t bg-[var(--color-green-light)] transition-colors group-hover:bg-[var(--color-green)]"
                    style={{ height: `${8 + ((c.weightKg - min) / span) * 92}%` }}
                  />
                </div>
              ))}
            </div>
            <div className="mt-1.5 flex justify-between text-[11px] text-[var(--color-muted)]">
              <span>{sorted[0].date.slice(5)}</span>
              <span>{sorted[sorted.length - 1].date.slice(5)}</span>
            </div>
          </div>
        )}
      </section>

      <section className="rounded-2xl border border-[var(--color-rule)] bg-white p-6">
        <h2 className="font-bold">Your plan</h2>
        <div className="mt-3 flex flex-wrap gap-2">
          {planId && (
            <>
              <a
                href={`/plan/${planId}`}
                className="rounded-xl border-2 border-[var(--color-rule)] px-4 py-2.5 text-sm font-semibold hover:border-[var(--color-green)]"
              >
                View plan
              </a>
              <a
                href={`/api/plan/${planId}/pdf`}
                className="rounded-xl border-2 border-[var(--color-rule)] px-4 py-2.5 text-sm font-semibold hover:border-[var(--color-green)]"
              >
                Download PDF
              </a>
              <a
                href={`/plan/${planId}#calendar`}
                className="rounded-xl border-2 border-[var(--color-rule)] px-4 py-2.5 text-sm font-semibold hover:border-[var(--color-green)]"
              >
                Add to calendar
              </a>
            </>
          )}
          <form action="/api/auth/signout" method="post">
            <button
              type="submit"
              onClick={async (e) => {
                e.preventDefault();
                await fetch("/api/auth/signout", { method: "POST" });
                location.href = "/";
              }}
              className="rounded-xl border-2 border-[var(--color-rule)] px-4 py-2.5 text-sm font-semibold hover:border-[var(--color-green)]"
            >
              Sign out
            </button>
          </form>
        </div>

        {status !== "cancelled" && (
          <button
            onClick={cancel}
            disabled={cancelling}
            className="mt-4 text-sm text-[var(--color-muted)] underline underline-offset-4 hover:text-red-600"
          >
            {cancelling ? "Cancelling…" : "Cancel subscription"}
          </button>
        )}
        {status === "cancelled" && periodEnd && (
          <p className="mt-4 text-sm text-[var(--color-muted)]">
            Cancelled. Access until{" "}
            {new Date(periodEnd).toLocaleDateString("en-GB", {
              day: "numeric",
              month: "long",
              year: "numeric",
            })}
            .
          </p>
        )}
      </section>

      {/* Billing questions and bugs need a human, not the AI coach. */}
      <section className="rounded-2xl border border-[var(--color-rule)] bg-white p-6">
        <h2 className="font-bold">Something wrong?</h2>
        <p className="mt-1.5 text-sm leading-relaxed text-[var(--color-muted)]">
          Billing, access, or anything the coach can&apos;t help with — message a real
          person.
        </p>
        <div className="mt-4">
          <SupportLink variant="card" />
        </div>
      </section>
    </div>
  );
}
