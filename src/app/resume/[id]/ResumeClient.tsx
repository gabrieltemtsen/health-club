"use client";

import { useState } from "react";
import Results from "@/components/Results";
import SupportLink from "@/components/SupportLink";
import { Spinner, inputClass } from "@/components/ui";
import type { Preview } from "@/lib/engine";

/**
 * Their saved results plus a single button. No quiz, no re-entry — the whole
 * point is that one tap from an email gets them to payment.
 */
export default function ResumeClient({
  orderId,
  firstName,
  preview,
  price,
}: {
  orderId: string;
  firstName: string;
  preview: Preview;
  price: string;
}) {
  const [code, setCode] = useState("");
  const [checking, setChecking] = useState(false);
  const [promo, setPromo] = useState<{
    valid: boolean;
    message: string;
    amountKobo: number;
    free: boolean;
  } | null>(null);
  const [paying, setPaying] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState<string | null>(null);

  const displayPrice = promo?.valid
    ? promo.free
      ? "Free"
      : `₦${(promo.amountKobo / 100).toLocaleString()}`
    : price;

  async function checkCode() {
    if (!code.trim()) return;
    setChecking(true);
    try {
      const res = await fetch("/api/promo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, product: "plan" }),
      });
      setPromo(await res.json());
    } catch {
      setError("Couldn't check that code.");
    } finally {
      setChecking(false);
    }
  }

  async function pay() {
    setPaying(true);
    setError("");
    try {
      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId, promoCode: promo?.valid ? code : undefined }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Something went wrong.");
        return;
      }
      if (json.free) {
        setDone(json.orderId);
        return;
      }
      window.location.href = json.authorizationUrl;
    } catch {
      setError("Couldn't reach the payment page.");
    } finally {
      setPaying(false);
    }
  }

  if (done) {
    return (
      <main className="grid min-h-screen place-items-center bg-[var(--color-wash)]/40 px-5 py-16">
        <div className="w-full max-w-md rounded-2xl border-2 border-[var(--color-green)] bg-white p-8 text-center">
          <div className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-full bg-[var(--color-wash)] text-3xl text-[var(--color-green)]">
            ✓
          </div>
          <h1 className="text-2xl font-bold">Your plan is ready.</h1>
          <p className="mt-2 text-[var(--color-muted)]">Check your inbox.</p>
          <a
            href={`/plan/${done}`}
            className="mt-6 inline-flex rounded-xl bg-[var(--color-green)] px-6 py-3.5 font-semibold text-white"
          >
            Open my plan
          </a>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-soft">
      <div className="mx-auto max-w-2xl px-5 py-10 sm:py-14">
        <div className="mb-6 text-center">
          <h1 className="text-2xl font-bold sm:text-[28px]">
            Welcome back, {firstName}.
          </h1>
          <p className="mt-2 text-[var(--color-muted)]">
            Your numbers are saved. Nothing to fill in again.
          </p>
        </div>

        <Results preview={preview} />

        <div className="mt-5 overflow-hidden rounded-2xl border-2 border-[var(--color-green)] bg-white">
          <div className="border-b border-[var(--color-rule)] px-6 py-5">
            <h2 className="text-lg font-bold">Unlock the full plan</h2>
            <p className="mt-1.5 text-[15px] text-[var(--color-muted)]">
              {preview.summary}
            </p>
          </div>

          <div className="bg-[var(--color-wash)] px-6 py-6">
            <ul className="grid gap-2 sm:grid-cols-2">
              {[
                "7-day meal plan with portions",
                "4-week workout plan",
                "Your fasting schedule",
                "A market list to shop from",
              ].map((f) => (
                <li key={f} className="flex items-start gap-2 text-sm">
                  <span className="mt-0.5 text-[var(--color-green)]">✓</span>
                  <span className="text-[var(--color-ink-soft)]">{f}</span>
                </li>
              ))}
            </ul>

            <div className="mt-5 flex gap-2">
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
                className="shrink-0 rounded-xl border-2 border-[var(--color-rule)] bg-white px-5 font-semibold hover:border-[var(--color-green)] disabled:opacity-40"
              >
                {checking ? <Spinner /> : "Apply"}
              </button>
            </div>
            {promo?.message && (
              <p
                className={`mt-2 text-sm ${
                  promo.valid ? "text-[var(--color-green)]" : "text-red-600"
                }`}
              >
                {promo.valid ? "✓ " : ""}
                {promo.message}
              </p>
            )}

            <div className="mt-5 flex items-baseline justify-center gap-2">
              {promo?.valid && !promo.free && (
                <span className="text-lg text-[var(--color-muted)] line-through">
                  {price}
                </span>
              )}
              <span className="text-3xl font-bold text-[var(--color-green-dark)]">
                {displayPrice}
              </span>
              <span className="text-sm text-[var(--color-muted)]">one-time</span>
            </div>

            <button
              onClick={pay}
              disabled={paying}
              className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--color-green)] py-4 font-semibold text-white transition-colors hover:bg-[var(--color-green-dark)] disabled:opacity-50"
            >
              {paying ? (
                <>
                  <Spinner /> Taking you to payment…
                </>
              ) : (
                <>Get my plan — {displayPrice}</>
              )}
            </button>

            {error && (
              <p role="alert" className="mt-3 text-center text-sm text-red-600">
                {error}
              </p>
            )}

            <p className="mt-3 text-center text-xs text-[var(--color-muted)]">
              Paystack · card, transfer, USSD · no subscription
            </p>
          </div>
        </div>

        <div className="mt-5">
          <SupportLink variant="card" reason="Questions before you pay? Ask me anything on Telegram." />
        </div>
      </div>
    </main>
  );
}
