"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { Spinner } from "@/components/ui";

const FEATURES = [
  {
    title: "A coach that knows your plan",
    body: "Ask anything, any time. It has your calorie target, your meals, your training and your check-ins — so the answers are about you, not generic advice.",
  },
  {
    title: "Targets that keep up with you",
    body: "As you lose weight your body burns less, and a target set in January stops working by March. Check in weekly and yours gets recalculated.",
  },
  {
    title: "New food every week",
    body: "A fresh 7-day rotation each Monday, at your current numbers. Boredom is the most common reason people quit a meal plan.",
  },
  {
    title: "One thing worth knowing",
    body: "A short, specific lesson each week — the oil you're not measuring, why the scale lies, what to do about owambe.",
  },
];

export default function SubscribeClient({ price }: { price: string }) {
  const params = useSearchParams();
  const orderId = params.get("order");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function subscribe() {
    if (!orderId) {
      setError("We need to know which plan this is for. Open the link from your plan email.");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId }),
      });
      const json = await res.json();
      if (json.alreadySubscribed) {
        location.href = "/coach";
        return;
      }
      if (!res.ok) {
        setError(json.error ?? "Couldn't start the subscription.");
        return;
      }
      location.href = json.authorizationUrl;
    } catch {
      setError("Couldn't reach the server.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="w-full max-w-lg">
      <div className="overflow-hidden rounded-2xl border border-[var(--color-rule)] bg-white shadow-sm">
        <div className="bg-[var(--color-green-dark)] px-7 py-8 text-white">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--color-green-light)]">
            Coaching
          </p>
          <h1 className="mt-3 text-3xl font-bold leading-tight">
            The plan told you what to do. This helps you actually do it.
          </h1>
          <p className="mt-3 text-[15px] leading-relaxed text-[#C9E9D8]">
            A PDF can&apos;t answer questions at 8pm when you&apos;re staring at a
            menu. This can.
          </p>
        </div>

        <div className="space-y-5 px-7 py-7">
          {FEATURES.map((f) => (
            <div key={f.title} className="flex gap-3">
              <span className="mt-1 shrink-0 text-[var(--color-green)]">✓</span>
              <div>
                <p className="font-semibold text-[var(--color-ink)]">{f.title}</p>
                <p className="mt-0.5 text-sm leading-relaxed text-[var(--color-muted)]">
                  {f.body}
                </p>
              </div>
            </div>
          ))}
        </div>

        <div className="border-t border-[var(--color-rule)] bg-[var(--color-wash)] px-7 py-7 text-center">
          <div className="flex items-baseline justify-center gap-2">
            <span className="text-4xl font-bold text-[var(--color-green-dark)]">
              {price}
            </span>
            <span className="text-[var(--color-muted)]">/ month</span>
          </div>
          <p className="mt-1 text-sm text-[var(--color-muted)]">
            Cancel any time, in two clicks, from your coach page.
          </p>

          <button
            onClick={subscribe}
            disabled={loading}
            className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--color-green)] py-4 font-semibold text-white transition-colors hover:bg-[var(--color-green-dark)] disabled:opacity-50"
          >
            {loading ? (
              <>
                <Spinner /> Taking you to payment…
              </>
            ) : (
              <>Start coaching — {price}/mo</>
            )}
          </button>

          {error && (
            <p role="alert" className="mt-3 text-sm text-red-600">
              {error}
            </p>
          )}

          <p className="mt-3 text-xs leading-relaxed text-[var(--color-muted)]">
            Card payment via Paystack — recurring billing needs a card, so transfer
            and USSD aren&apos;t available for this.
          </p>
        </div>
      </div>

      <p className="mt-5 text-center text-sm text-[var(--color-muted)]">
        Already subscribed?{" "}
        <a href="/signin" className="font-semibold text-[var(--color-green)] underline underline-offset-4">
          Sign in
        </a>
      </p>
    </div>
  );
}
