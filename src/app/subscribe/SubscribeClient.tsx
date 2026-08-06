"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { Spinner, inputClass } from "@/components/ui";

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
  const [code, setCode] = useState("");
  const [checking, setChecking] = useState(false);
  const [promo, setPromo] = useState<{
    valid: boolean;
    message: string;
    amountKobo: number;
    free: boolean;
  } | null>(null);
  const [comped, setComped] = useState<string | null>(null);

  const displayPrice = promo?.valid
    ? promo.free
      ? "Free"
      : `₦${(promo.amountKobo / 100).toLocaleString()}`
    : price;

  async function checkCode() {
    if (!code.trim()) return;
    setChecking(true);
    setError("");
    try {
      const res = await fetch("/api/promo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        // Codes are scoped per product, so the endpoint has to be told which.
        body: JSON.stringify({ code, product: "subscription" }),
      });
      setPromo(await res.json());
    } catch {
      setError("Couldn't check that code.");
    } finally {
      setChecking(false);
    }
  }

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
        body: JSON.stringify({
          orderId,
          promoCode: promo?.valid ? code : undefined,
        }),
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
      // A 100% code grants access directly — there's no Paystack redirect.
      if (json.free) {
        setComped(json.message ?? "Your coaching is active.");
        return;
      }
      location.href = json.authorizationUrl;
    } catch {
      setError("Couldn't reach the server.");
    } finally {
      setLoading(false);
    }
  }

  if (comped) {
    return (
      <div className="w-full max-w-md rounded-2xl border-2 border-[var(--color-green)] bg-white p-8 text-center shadow-sm">
        <div className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-full bg-[var(--color-wash)] text-3xl text-[var(--color-green)]">
          ✓
        </div>
        <h1 className="text-2xl font-bold">You&apos;re in.</h1>
        <p className="mt-3 leading-relaxed text-[var(--color-muted)]">{comped}</p>
        <a
          href="/coach"
          className="mt-7 inline-flex rounded-xl bg-[var(--color-green)] px-6 py-3.5 font-semibold text-white transition-colors hover:bg-[var(--color-green-dark)]"
        >
          Open my coach
        </a>
      </div>
    );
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
          {/* Promo */}
          <div className="mx-auto mb-6 max-w-sm text-left">
            <div className="flex gap-2">
              <input
                className={`${inputClass} py-2.5`}
                placeholder="Promo code (optional)"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                onKeyDown={(e) => e.key === "Enter" && checkCode()}
                aria-label="Promo code"
              />
              <button
                type="button"
                onClick={checkCode}
                disabled={checking || !code.trim()}
                className="shrink-0 rounded-xl border-2 border-[var(--color-rule)] bg-white px-5 font-semibold transition-colors hover:border-[var(--color-green)] disabled:opacity-40"
              >
                {checking ? <Spinner /> : "Apply"}
              </button>
            </div>
            {promo?.message ? (
              <p
                className={`mt-2 text-sm ${
                  promo.valid ? "text-[var(--color-green)]" : "text-red-600"
                }`}
              >
                {promo.valid ? "✓ " : ""}
                {promo.message}
              </p>
            ) : null}
          </div>

          <div className="flex items-baseline justify-center gap-2">
            {promo?.valid && !promo.free ? (
              <span className="text-xl text-[var(--color-muted)] line-through">
                {price}
              </span>
            ) : null}
            <span className="text-4xl font-bold text-[var(--color-green-dark)]">
              {displayPrice}
            </span>
            {!promo?.free && <span className="text-[var(--color-muted)]">/ month</span>}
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
                <Spinner /> {promo?.free ? "Setting up…" : "Taking you to payment…"}
              </>
            ) : promo?.free ? (
              <>Start coaching — free</>
            ) : (
              <>Start coaching — {displayPrice}/mo</>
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
