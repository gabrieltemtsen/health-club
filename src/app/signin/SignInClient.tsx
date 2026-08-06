"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import SupportLink from "@/components/SupportLink";
import { Spinner, inputClass } from "@/components/ui";

export default function SignInClient({ sender }: { sender: string }) {
  const params = useSearchParams();
  const errorParam = params.get("error");

  const [email, setEmail] = useState("");
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<{
    found: boolean | null;
    hasPaidOrder?: boolean;
    message: string;
  } | null>(null);
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSending(true);
    setError("");
    try {
      const res = await fetch("/api/auth/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Something went wrong.");
        return;
      }
      setResult({
        found: json.found ?? null,
        hasPaidOrder: json.hasPaidOrder,
        message: json.message ?? "",
      });
    } catch {
      setError("Couldn't reach the server.");
    } finally {
      setSending(false);
    }
  }

  const reset = () => {
    setResult(null);
    setError("");
  };

  // No account for that address — say so, and give them somewhere to go.
  if (result && result.found === false) {
    return (
      <div className="w-full max-w-md rounded-2xl border border-[var(--color-rule)] bg-white p-8 shadow-sm">
        <div className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-full bg-amber-50 text-2xl">
          ?
        </div>
        <h1 className="text-center text-xl font-bold">
          {result.hasPaidOrder ? "Almost there" : "No plan for that email"}
        </h1>
        <p className="mt-3 text-center leading-relaxed text-[var(--color-muted)]">
          {result.hasPaidOrder ? (
            result.message
          ) : (
            <>
              We couldn&apos;t find a plan for <strong>{email}</strong>.
            </>
          )}
        </p>

        {!result.hasPaidOrder && (
          <div className="mt-6 space-y-3 rounded-xl bg-[var(--color-cream)] px-5 py-4 text-sm leading-relaxed text-[var(--color-ink-soft)]">
            <p className="font-semibold text-[var(--color-ink)]">Two things to try:</p>
            <p>
              <strong>Did you buy with a different email?</strong> Your sign-in uses
              the address your plan was sent to — check your inbox for the delivery
              email and use that one.
            </p>
            <p>
              <strong>Haven&apos;t bought a plan yet?</strong> Sign-in is only for
              people with a plan. Your results are free, so start there.
            </p>
          </div>
        )}

        <div className="mt-6 flex flex-col gap-2.5">
          {!result.hasPaidOrder && (
            <a
              href="/#start"
              className="inline-flex items-center justify-center rounded-xl bg-[var(--color-green)] px-6 py-3.5 font-semibold text-white transition-colors hover:bg-[var(--color-green-dark)]"
            >
              Get my plan — free results first
            </a>
          )}
          <button
            onClick={reset}
            className="inline-flex items-center justify-center rounded-xl border-2 border-[var(--color-rule)] px-6 py-3 font-semibold transition-colors hover:border-[var(--color-green)]"
          >
            Try a different email
          </button>
        </div>

        <div className="mt-5">
          <SupportLink
            variant="card"
            reason={
              result.hasPaidOrder
                ? "You've paid and we can see your order — message me on Telegram and I'll get your access working in minutes."
                : "If you're sure you bought a plan with this address, message me on Telegram and I'll find it."
            }
          />
        </div>
      </div>
    );
  }

  if (result) {
    return (
      <div className="w-full max-w-md rounded-2xl border border-[var(--color-rule)] bg-white p-8 text-center shadow-sm">
        <div className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-full bg-[var(--color-wash)] text-2xl">
          ✉
        </div>
        <h1 className="text-xl font-bold">Check your email</h1>
        <p className="mt-2 leading-relaxed text-[var(--color-muted)]">
          {result.found === true ? (
            <>
              A sign-in link is on its way to <strong>{email}</strong>. It works for
              20 minutes.
            </>
          ) : (
            <>
              If <strong>{email}</strong> has a plan with us, there&apos;s a sign-in
              link on its way. It works for 20 minutes.
            </>
          )}
        </p>
        {/* Prominent, not small print. A brand-new sending domain sending a
            transactional link is exactly the mail Gmail filters, and a customer
            who doesn't think to check spam concludes the site is broken. */}
        <div className="mt-6 rounded-xl border-l-4 border-[var(--color-amber)] bg-[var(--color-amber-soft)] px-4 py-3.5 text-left">
          <p className="text-sm font-bold text-[#7a4d05]">
            Not there? Check your spam folder.
          </p>
          <p className="mt-1.5 text-[13px] leading-relaxed text-[#7a4d05]/90">
            On Gmail, also look under <strong>Promotions</strong> and{" "}
            <strong>All Mail</strong>. It comes from{" "}
            <span className="font-mono">{sender}</span> — marking it{" "}
            <em>Not spam</em> means your plan and weekly emails land properly too.
          </p>
        </div>

        <button
          onClick={reset}
          className="mt-5 text-sm text-[var(--color-muted)] underline underline-offset-4"
        >
          Use a different email
        </button>

        <p className="mt-4 text-[13px] text-[var(--color-muted)]">
          Nothing after checking spam? Message {" "}
          <SupportLink /> on Telegram.
        </p>
      </div>
    );
  }

  return (
    <form
      onSubmit={submit}
      className="w-full max-w-md rounded-2xl border border-[var(--color-rule)] bg-white p-8 shadow-sm"
    >
      <h1 className="text-2xl font-bold">Sign in</h1>
      <p className="mt-2 text-[15px] leading-relaxed text-[var(--color-muted)]">
        No password — we&apos;ll email you a link. Use the same address your plan was
        sent to.
      </p>
      {/* Says the quiet part out loud: sign-in is for existing customers, and a
          visitor who lands here by mistake needs pointing at the funnel. */}
      <p className="mt-2 text-[13px] leading-relaxed text-[var(--color-muted)]">
        This is for people who already have a plan. If you haven&apos;t got one yet,{" "}
        <a
          href="/#start"
          className="font-semibold text-[var(--color-green)] underline underline-offset-2"
        >
          start here — your results are free
        </a>
        .
      </p>

      {errorParam === "expired" && (
        <p className="mt-4 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
          That link has expired. Enter your email for a fresh one.
        </p>
      )}
      {errorParam === "unknown" && (
        <p className="mt-4 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
          We couldn&apos;t find an account for that address.
        </p>
      )}

      <input
        className={`${inputClass} mt-5`}
        type="email"
        autoFocus
        required
        autoComplete="email"
        placeholder="you@example.com"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
      />

      {error && <p className="mt-2 text-sm text-red-600">{error}</p>}

      <button
        type="submit"
        disabled={sending}
        className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--color-green)] py-3.5 font-semibold text-white transition-colors hover:bg-[var(--color-green-dark)] disabled:opacity-50"
      >
        {sending ? <Spinner /> : "Email me a link"}
      </button>

      <p className="mt-5 text-center text-sm text-[var(--color-muted)]">
        Don&apos;t have a plan yet?{" "}
        <a href="/" className="font-semibold text-[var(--color-green)] underline underline-offset-4">
          Start here
        </a>
      </p>
    </form>
  );
}
