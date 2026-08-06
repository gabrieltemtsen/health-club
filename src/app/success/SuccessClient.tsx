"use client";

import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import SupportLink from "@/components/SupportLink";
import { Spinner } from "@/components/ui";

type State =
  | { kind: "checking" }
  | { kind: "done"; orderId: string; name: string; email: string; emailFailed: boolean }
  | { kind: "pending" }
  | { kind: "failed"; message: string };

/**
 * Post-payment landing.
 *
 * The webhook is the authoritative fulfilment path, but the customer often
 * gets here first. This polls the verify endpoint for a few seconds rather
 * than showing a scary error the moment the plan isn't ready.
 */
export default function SuccessClient() {
  const params = useSearchParams();
  const reference = params.get("ref") ?? params.get("reference");
  const [state, setState] = useState<State>({ kind: "checking" });
  const attempts = useRef(0);

  useEffect(() => {
    if (!reference) {
      setState({ kind: "failed", message: "We couldn't find a payment reference in this link." });
      return;
    }

    let stop = false;

    async function poll() {
      if (stop) return;
      attempts.current += 1;
      try {
        const res = await fetch(`/api/verify?ref=${encodeURIComponent(reference!)}`);
        const json = await res.json();

        if (json.status === "delivered" || json.status === "paid") {
          setState({
            kind: "done",
            orderId: json.orderId,
            name: json.name ?? "",
            email: json.email ?? "",
            emailFailed: Boolean(json.emailFailed),
          });
          return;
        }

        if (json.status === "failed" || json.status === "abandoned") {
          setState({
            kind: "failed",
            message: "That payment didn't go through. Nothing has been charged.",
          });
          return;
        }
      } catch {
        /* keep polling — this is usually a transient network blip */
      }

      // ~30 seconds of patience before we tell them to check their email.
      if (attempts.current < 15) setTimeout(poll, 2000);
      else setState({ kind: "pending" });
    }

    poll();
    return () => {
      stop = true;
    };
  }, [reference]);

  const card = "w-full max-w-lg rounded-2xl border border-[var(--color-rule)] bg-white p-8 text-center shadow-sm sm:p-10";

  if (state.kind === "checking") {
    return (
      <div className={card}>
        <div className="mx-auto mb-5 grid h-14 w-14 place-items-center rounded-full bg-[var(--color-wash)] text-[var(--color-green)]">
          <Spinner className="h-6 w-6" />
        </div>
        <h1 className="text-xl font-bold">Confirming your payment…</h1>
        <p className="mt-2 text-[var(--color-muted)]">
          This usually takes a few seconds. Don&apos;t close this page.
        </p>
      </div>
    );
  }

  if (state.kind === "failed") {
    return (
      <div className={card}>
        <div className="mx-auto mb-5 grid h-14 w-14 place-items-center rounded-full bg-red-50 text-2xl">
          ✕
        </div>
        <h1 className="text-xl font-bold">Payment not completed</h1>
        <p className="mt-2 text-[var(--color-muted)]">{state.message}</p>
        <a
          href="/"
          className="mt-6 inline-flex rounded-xl bg-[var(--color-green)] px-6 py-3 font-semibold text-white transition-colors hover:bg-[var(--color-green-dark)]"
        >
          Try again
        </a>
        <div className="mt-5">
          <SupportLink
            variant="card"
            reason="If your bank says you were charged, don't pay again — message me on Telegram with the time and I'll check it against Paystack."
          />
        </div>
      </div>
    );
  }

  if (state.kind === "pending") {
    return (
      <div className={card}>
        <div className="mx-auto mb-5 grid h-14 w-14 place-items-center rounded-full bg-amber-50 text-2xl">
          ⏳
        </div>
        <h1 className="text-xl font-bold">Still processing</h1>
        <p className="mt-2 leading-relaxed text-[var(--color-muted)]">
          Your payment is going through but confirmation is taking longer than usual.
          Your plan will arrive by email within a few minutes — nothing is lost.
        </p>
        <div className="mt-5">
          <SupportLink
            variant="card"
            reason="If it hasn't arrived in 15 minutes, message me on Telegram — I can see your payment and send your plan manually."
          />
        </div>
      </div>
    );
  }

  const first = state.name.split(" ")[0] || "there";

  return (
    <div className={card}>
      <div className="mx-auto mb-5 grid h-14 w-14 place-items-center rounded-full bg-[var(--color-wash)] text-3xl text-[var(--color-green)]">
        ✓
      </div>
      <h1 className="text-2xl font-bold">Thank you, {first}.</h1>
      <p className="mt-3 leading-relaxed text-[var(--color-muted)]">
        {state.emailFailed ? (
          <>
            Your plan is ready. The email didn&apos;t go through — open it directly
            below, and save the link.
          </>
        ) : (
          <>
            Your plan is on its way to <strong>{state.email}</strong>.
          </>
        )}
      </p>

      {!state.emailFailed && (
        <div className="mt-5 rounded-xl border-l-4 border-[var(--color-amber)] bg-[var(--color-amber-soft)] px-4 py-3.5 text-left">
          <p className="text-sm font-bold text-[#7a4d05]">
            Not there in a couple of minutes? Check your spam folder.
          </p>
          <p className="mt-1.5 text-[13px] leading-relaxed text-[#7a4d05]/90">
            On Gmail, also check <strong>Promotions</strong>. Marking it{" "}
            <em>Not spam</em> means your weekly emails arrive properly too. Either
            way, your plan is safe — the buttons below always work.
          </p>
        </div>
      )}

      <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:justify-center">
        <a
          href={`/plan/${state.orderId}`}
          className="inline-flex items-center justify-center rounded-xl bg-[var(--color-green)] px-6 py-3.5 font-semibold text-white transition-colors hover:bg-[var(--color-green-dark)]"
        >
          Open my plan
        </a>
        <a
          href={`/api/plan/${state.orderId}/pdf`}
          className="inline-flex items-center justify-center rounded-xl border-2 border-[var(--color-rule)] px-6 py-3.5 font-semibold transition-colors hover:border-[var(--color-green-light)]"
        >
          Download PDF
        </a>
      </div>

      <p className="mt-6 text-sm text-[var(--color-muted)]">
        Bookmark this page — the link above is your permanent copy.
      </p>

      <div className="rule-fade my-7" />

      {/* Coaching offered only here, after they have a plan for it to coach on. */}
      <div className="rounded-2xl bg-[var(--color-cream)] p-5 text-left">
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--color-green)]">
          Optional
        </p>
        <p className="mt-2 font-bold text-[var(--color-ink)]">
          Want it to answer back?
        </p>
        <p className="mt-1.5 text-sm leading-relaxed text-[var(--color-muted)]">
          Add coaching and you get an AI that knows this plan inside out, weekly
          check-ins that recalculate your targets, and fresh food every Monday.
        </p>
        <a
          href={`/subscribe?order=${encodeURIComponent(state.orderId)}`}
          className="mt-4 inline-flex rounded-xl border-2 border-[var(--color-green)] px-5 py-2.5 text-sm font-semibold text-[var(--color-green-dark)] transition-colors hover:bg-[var(--color-green)] hover:text-white"
        >
          See how coaching works
        </a>
      </div>
    </div>
  );
}
