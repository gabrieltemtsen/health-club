"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { Spinner, inputClass } from "@/components/ui";

export default function SignInClient() {
  const params = useSearchParams();
  const errorParam = params.get("error");

  const [email, setEmail] = useState("");
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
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
      setSent(true);
    } catch {
      setError("Couldn't reach the server.");
    } finally {
      setSending(false);
    }
  }

  if (sent) {
    return (
      <div className="w-full max-w-md rounded-2xl border border-[var(--color-rule)] bg-white p-8 text-center shadow-sm">
        <div className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-full bg-[var(--color-wash)] text-2xl">
          ✉
        </div>
        <h1 className="text-xl font-bold">Check your email</h1>
        <p className="mt-2 leading-relaxed text-[var(--color-muted)]">
          If <strong>{email}</strong> has a plan with us, there&apos;s a sign-in link
          on its way. It works for 20 minutes.
        </p>
        <button
          onClick={() => setSent(false)}
          className="mt-6 text-sm text-[var(--color-muted)] underline underline-offset-4"
        >
          Use a different email
        </button>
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
        No password. Enter the email you used for your plan and we&apos;ll send you a
        link.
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
