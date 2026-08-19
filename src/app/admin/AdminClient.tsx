"use client";

import { Fragment, useCallback, useEffect, useState } from "react";
import { Spinner, inputClass } from "@/components/ui";
import { isUsableNumber, waLink, waNumber } from "@/lib/whatsapp";

// ────────────────────────────────────────────────────────────────────────────
// Admin dashboard: revenue, funnel, who's buying, and a retry button for
// failed email deliveries.
//
// Auth is a shared password held in sessionStorage and sent as a header. That
// is deliberately simple — it's a single-operator tool behind a secret URL,
// not a multi-tenant admin panel. Put it behind Vercel password protection or
// an auth proxy if more than one person needs access.
// ────────────────────────────────────────────────────────────────────────────

interface Stats {
  backend: string;
  urls: { configured: string | null; resolved: string; usingFallback: boolean };
  origin: string;
  email: { hasApiKey: boolean; from: string | null; replyTo: string | null };
  recovery: {
    abandoned: number;
    remindersSent: number;
    peopleReminded: number;
    recovered: number;
    recoveredRevenueNaira: number;
    unsubscribed: number;
    pendingNudge: number;
    list: {
      id: string;
      name: string;
      email: string;
      phone?: string;
      goal: string;
      kcal: number;
      proteinG: number;
      hoursAgo: number;
      remindersSent: number;
      unsubscribed: boolean;
      dueNow: boolean;
      canSend: boolean;
      nextStage: number | null;
      blockedBy: string | null;
      waitingFor: string | null;
    }[];
  };
  subscribers: {
    total: number;
    active: number;
    pastDue: number;
    cancelled: number;
    planOnly: number;
    missingSignIn: number;
    list: {
      email: string;
      name: string;
      status: string;
      checkIns: number;
      chatMessages: number;
      periodEnd?: string;
    }[];
  };
  summary: {
    previews: number;
    paidOrders: number;
    delivered: number;
    failedDeliveries: number;
    revenueNaira: number;
    conversionRate: number;
    averageOrderNaira: number;
    today: { previews: number; paid: number };
    last7: { previews: number; paid: number; revenueNaira: number };
    last30: { previews: number; paid: number };
  };
  series: { date: string; previews: number; paid: number; revenue: number }[];
  breakdowns: Record<string, [string, number][]>;
  orders: {
    id: string;
    createdAt: string;
    paidAt?: string;
    name: string;
    email: string;
    phone?: string;
    status: string;
    amountNaira: number;
    promoCode?: string;
    goal: string;
    emailError?: string;
    lastCheckoutError?: string;
  }[];
}

const KEY = "hc-admin-pw";

export default function AdminClient() {
  const [password, setPassword] = useState("");
  const [authed, setAuthed] = useState(false);
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [resending, setResending] = useState<string | null>(null);
  const [testTo, setTestTo] = useState("");
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{
    ok: boolean;
    error?: string;
    hint?: string;
  } | null>(null);
  const [backfilling, setBackfilling] = useState(false);
  const [backfillResult, setBackfillResult] = useState<string | null>(null);
  const [nudging, setNudging] = useState<string | null>(null);
  const [nudgeNote, setNudgeNote] = useState<string | null>(null);

  const load = useCallback(async (pw: string) => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/admin/stats", { headers: { "x-admin-password": pw } });
      if (res.status === 401) {
        setError("Wrong password.");
        setAuthed(false);
        sessionStorage.removeItem(KEY);
        return;
      }
      setStats(await res.json());
      setAuthed(true);
      sessionStorage.setItem(KEY, pw);
    } catch {
      setError("Couldn't load stats.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const saved = sessionStorage.getItem(KEY);
    if (saved) {
      setPassword(saved);
      load(saved);
    }
  }, [load]);

  async function backfill() {
    setBackfilling(true);
    setBackfillResult(null);
    try {
      const res = await fetch("/api/admin/backfill", {
        method: "POST",
        headers: { "x-admin-password": password },
      });
      const json = await res.json();
      setBackfillResult(
        json.ok
          ? `Done — ${json.created} sign-in record${json.created === 1 ? "" : "s"} created from ${json.paidOrders} paid orders.`
          : `Failed: ${json.error ?? "unknown error"}`
      );
      await load(password);
    } catch {
      setBackfillResult("Couldn't reach the server.");
    } finally {
      setBackfilling(false);
    }
  }

  async function sendReminder(id: string, name: string) {
    if (!confirm(`Send a reminder email to ${name}?`)) return;
    setNudging(id);
    setNudgeNote(null);
    try {
      const res = await fetch("/api/admin/send-reminder", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-admin-password": password },
        body: JSON.stringify({ orderId: id }),
      });
      const json = await res.json();
      setNudgeNote(
        json.ok
          ? `Sent reminder ${json.stage} of 3 to ${json.sentTo}.`
          : `Not sent: ${json.error}`
      );
      await load(password);
    } catch {
      setNudgeNote("Couldn't reach the server.");
    } finally {
      setNudging(null);
    }
  }

  async function sendTest() {
    setTesting(true);
    setTestResult(null);
    try {
      const res = await fetch("/api/admin/test-email", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-admin-password": password },
        body: JSON.stringify({ to: testTo }),
      });
      setTestResult(await res.json());
    } catch {
      setTestResult({ ok: false, error: "Couldn't reach the server." });
    } finally {
      setTesting(false);
    }
  }

  async function resend(orderId: string) {
    setResending(orderId);
    try {
      const res = await fetch("/api/admin/resend", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-admin-password": password },
        body: JSON.stringify({ orderId }),
      });
      const json = await res.json();
      if (!json.ok) alert(`Failed: ${json.error}`);
      await load(password);
    } finally {
      setResending(null);
    }
  }

  if (!authed) {
    return (
      <main className="grid min-h-screen place-items-center bg-[var(--color-wash)]/40 px-5">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            load(password);
          }}
          className="w-full max-w-sm rounded-2xl border border-[var(--color-rule)] bg-white p-8 shadow-sm"
        >
          <h1 className="text-xl font-bold">Admin</h1>
          <p className="mt-1 text-sm text-[var(--color-muted)]">
            Enter the dashboard password.
          </p>
          <input
            className={`${inputClass} mt-5`}
            type="password"
            autoFocus
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Password"
          />
          {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
          <button
            type="submit"
            disabled={loading}
            className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--color-green)] py-3 font-semibold text-white disabled:opacity-50"
          >
            {loading ? <Spinner /> : "Sign in"}
          </button>
        </form>
      </main>
    );
  }

  if (!stats) {
    return (
      <main className="grid min-h-screen place-items-center">
        <Spinner className="h-8 w-8 text-[var(--color-green)]" />
      </main>
    );
  }

  const s = stats.summary;
  const maxRevenue = Math.max(1, ...stats.series.map((d) => d.revenue));
  const maxPreviews = Math.max(1, ...stats.series.map((d) => d.previews));

  return (
    <main className="min-h-screen bg-[var(--color-wash)]/30 pb-16">
      <header className="border-b border-[var(--color-rule)] bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-4">
          <div>
            <h1 className="text-lg font-bold">Dashboard</h1>
            <p className="text-xs text-[var(--color-muted)]">
              Storage: {stats.backend}
              {stats.backend === "local-file" && (
                <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-amber-800">
                  set Upstash before going live on Vercel
                </span>
              )}
            </p>
          </div>
          <button
            onClick={() => load(password)}
            disabled={loading}
            className="rounded-xl border-2 border-[var(--color-rule)] px-4 py-2 text-sm font-semibold hover:border-[var(--color-green)]"
          >
            {loading ? <Spinner /> : "Refresh"}
          </button>
        </div>
      </header>

      <div className="mx-auto max-w-6xl space-y-5 px-5 py-6">
        {/* Headline metrics */}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Metric label="Revenue (all time)" value={`₦${s.revenueNaira.toLocaleString()}`} sub={`₦${s.last7.revenueNaira.toLocaleString()} in last 7 days`} />
          <Metric label="Paid orders" value={String(s.paidOrders)} sub={`${s.delivered} delivered`} accent />
          <Metric label="Conversion" value={`${s.conversionRate.toFixed(1)}%`} sub={`${s.previews} started the quiz`} />
          <Metric label="Average order" value={`₦${Math.round(s.averageOrderNaira).toLocaleString()}`} sub={`${s.today.paid} paid today`} />
        </div>

        {stats.backend === "local-file" && (
          <div className="rounded-xl border-2 border-red-300 bg-red-50 px-5 py-4">
            <p className="font-semibold text-red-900">
              Orders are being written to disk, not a database
            </p>
            <p className="mt-1 text-sm text-red-800">
              On Vercel the filesystem is wiped between requests, so paid orders
              will disappear. Set <code>UPSTASH_REDIS_REST_URL</code> and{" "}
              <code>UPSTASH_REDIS_REST_TOKEN</code> and redeploy before taking any
              more payments.
            </p>
          </div>
        )}

        {stats.urls?.usingFallback && (
          <div className="rounded-xl border-2 border-amber-300 bg-amber-50 px-5 py-4">
            <p className="font-semibold text-amber-900">
              NEXT_PUBLIC_APP_URL isn&apos;t set correctly
            </p>
            <p className="mt-1 text-sm text-amber-800">
              Configured as <code>{stats.urls.configured ?? "(not set)"}</code>;
              falling back to <code>{stats.urls.resolved}</code>. Payment redirects
              are safe either way — they follow the customer&apos;s own host — but
              links inside emails use this value, so set it to your real domain.
            </p>
          </div>
        )}

        {s.failedDeliveries > 0 && (
          <div className="rounded-xl border-2 border-amber-300 bg-amber-50 px-5 py-4">
            <p className="font-semibold text-amber-900">
              {s.failedDeliveries} plan{s.failedDeliveries > 1 ? "s" : ""} paid for but not
              emailed
            </p>
            <p className="mt-1 text-sm text-amber-800">
              The exact error is shown against each order below. Fix the cause, then hit
              Resend. Customers can still open their plan from the success page link, so
              nobody has lost anything.
            </p>
          </div>
        )}

        {/* Abandoned-checkout recovery */}
        <Panel title="Abandoned checkouts">
          <div className="grid gap-3 text-sm sm:grid-cols-4">
            {[
              ["Abandoned", stats.recovery?.abandoned ?? 0],
              ["Nudges sent", stats.recovery?.remindersSent ?? 0],
              ["Recovered", stats.recovery?.recovered ?? 0],
              ["Recovered \u20a6", Math.round(stats.recovery?.recoveredRevenueNaira ?? 0).toLocaleString()],
            ].map(([label, n]) => (
              <div key={String(label)} className="rounded-xl bg-[var(--color-wash)] px-3 py-3 text-center">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--color-muted)]">
                  {label}
                </p>
                <p className="mt-1 text-lg font-bold text-[var(--color-green-dark)]">{n}</p>
              </div>
            ))}
          </div>
          <p className="mt-3 text-sm text-[var(--color-muted)]">
            {stats.recovery?.peopleReminded ?? 0} people emailed ·{" "}
            {stats.recovery?.unsubscribed ?? 0} unsubscribed
            {(stats.recovery?.peopleReminded ?? 0) > 0 && (
              <>
                {" "}· recovery rate{" "}
                <strong>
                  {(
                    ((stats.recovery?.recovered ?? 0) /
                      (stats.recovery?.peopleReminded || 1)) *
                    100
                  ).toFixed(0)}
                  %
                </strong>
              </>
            )}
          </p>

          {nudgeNote && (
            <p className="mt-3 rounded-xl bg-[var(--color-wash)] px-4 py-3 text-sm">
              {nudgeNote}
            </p>
          )}

          {(stats.recovery?.list?.length ?? 0) === 0 ? (
            <p className="mt-4 text-sm text-[var(--color-muted)]">
              No abandoned checkouts right now.
            </p>
          ) : (
            <div className="-mx-5 mt-4 overflow-x-auto px-5">
              <table className="w-full min-w-[680px] text-sm">
                <thead>
                  <tr className="border-b border-[var(--color-rule)] text-left text-xs uppercase tracking-wide text-[var(--color-muted)]">
                    <th className="pb-2 pr-3 font-semibold">Who</th>
                    <th className="pb-2 pr-3 font-semibold">Goal</th>
                    <th className="pb-2 pr-3 font-semibold">Waiting</th>
                    <th className="pb-2 pr-3 font-semibold">Nudges</th>
                    <th className="pb-2 font-semibold" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-rule)]">
                  {stats.recovery.list.map((r) => (
                    <tr key={r.id}>
                      <td className="py-2.5 pr-3">
                        <span className="font-medium">{r.name}</span>
                        <span className="block text-[11px] text-[var(--color-muted)]">
                          {r.email}
                        </span>
                        {r.phone &&
                          (isUsableNumber(r.phone) ? (
                            <span className="mt-1 flex flex-wrap items-center gap-1.5">
                              {(["nudge", "encourage"] as const).map((tone) => (
                                <a
                                  key={tone}
                                  href={waLink(r.phone!, {
                                    firstName: r.name,
                                    goal: r.goal as "lose" | "maintain" | "gain",
                                    kcal: r.kcal,
                                    proteinG: r.proteinG,
                                    resumeUrl: `${stats.origin}/resume/${r.id}`,
                                    alreadyNudged: r.remindersSent > 0,
                                  }, tone)}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="rounded-md bg-[#229ED9]/10 px-2 py-0.5 text-[11px] font-semibold text-[#0B6E96] hover:bg-[#229ED9]/20"
                                >
                                  {tone === "nudge" ? "WhatsApp" : "Warmer"}
                                </a>
                              ))}
                            </span>
                          ) : (
                            <span
                              className="block text-[11px] text-[var(--color-muted)]"
                              title="Doesn't look like a valid Nigerian mobile number"
                            >
                              {r.phone} (unusable)
                            </span>
                          ))}
                      </td>
                      <td className="py-2.5 pr-3 capitalize">{r.goal}</td>
                      <td className="py-2.5 pr-3 whitespace-nowrap text-[var(--color-muted)]">
                        {r.hoursAgo < 48
                          ? `${r.hoursAgo}h`
                          : `${Math.floor(r.hoursAgo / 24)}d`}
                      </td>
                      <td className="py-2.5 pr-3">
                        <span className="text-[var(--color-muted)]">
                          {r.remindersSent}/3
                        </span>
                        {r.dueNow && (
                          <span className="ml-2 rounded bg-[var(--color-wash)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--color-green)]">
                            due
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 whitespace-nowrap text-right">
                        {r.canSend ? (
                          <button
                            onClick={() => sendReminder(r.id, r.name)}
                            disabled={nudging === r.id}
                            className="rounded-lg border-2 border-[var(--color-rule)] px-3 py-1.5 text-xs font-semibold transition-colors hover:border-[var(--color-green)] disabled:opacity-50"
                          >
                            {nudging === r.id
                              ? "Sending…"
                              : `Send nudge ${r.nextStage}`}
                          </button>
                        ) : (
                          <span className="text-xs text-[var(--color-muted)]">
                            {r.blockedBy}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>

        {/* Sign-in & coaching */}
        <Panel title="Sign-in & coaching">
          <div className="grid gap-3 text-sm sm:grid-cols-4">
            {[
              ["Can sign in", stats.subscribers?.total ?? 0],
              ["Paying", stats.subscribers?.active ?? 0],
              ["Plan only", stats.subscribers?.planOnly ?? 0],
              ["Cancelled", stats.subscribers?.cancelled ?? 0],
            ].map(([label, n]) => (
              <div key={String(label)} className="rounded-xl bg-[var(--color-wash)] px-3 py-3 text-center">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--color-muted)]">
                  {label}
                </p>
                <p className="mt-1 text-lg font-bold text-[var(--color-green-dark)]">{n}</p>
              </div>
            ))}
          </div>

          {(stats.subscribers?.missingSignIn ?? 0) > 0 && (
            <div className="mt-4 rounded-xl border-2 border-amber-300 bg-amber-50 px-4 py-3">
              <p className="font-semibold text-amber-900">
                {stats.subscribers.missingSignIn} customer
                {stats.subscribers.missingSignIn > 1 ? "s" : ""} paid but can&apos;t sign in
              </p>
              <p className="mt-1 text-sm text-amber-800">
                They bought before sign-in identities existed. Requesting a link
                silently does nothing for them. Backfill fixes it — safe to run
                repeatedly, and it never touches a paying subscriber.
              </p>
              <button
                onClick={backfill}
                disabled={backfilling}
                className="mt-3 rounded-xl bg-[var(--color-green)] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
              >
                {backfilling ? <Spinner /> : "Backfill sign-in records"}
              </button>
            </div>
          )}

          {backfillResult && (
            <p className="mt-3 rounded-xl bg-[var(--color-wash)] px-4 py-3 text-sm">
              {backfillResult}
            </p>
          )}

          {(stats.subscribers?.list?.length ?? 0) > 0 && (
            <div className="-mx-5 mt-4 overflow-x-auto px-5">
              <table className="w-full min-w-[560px] text-sm">
                <thead>
                  <tr className="border-b border-[var(--color-rule)] text-left text-xs uppercase tracking-wide text-[var(--color-muted)]">
                    <th className="pb-2 pr-3 font-semibold">Email</th>
                    <th className="pb-2 pr-3 font-semibold">Status</th>
                    <th className="pb-2 pr-3 font-semibold">Check-ins</th>
                    <th className="pb-2 font-semibold">Messages</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-rule)]">
                  {stats.subscribers.list.map((s) => (
                    <tr key={s.email}>
                      <td className="py-2 pr-3">{s.email}</td>
                      <td className="py-2 pr-3">
                        <StatusPill status={s.status === "none" ? "preview" : s.status} />
                      </td>
                      <td className="py-2 pr-3">{s.checkIns}</td>
                      <td className="py-2">{s.chatMessages}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>

        {/* Email diagnostics */}
        <Panel title="Email delivery">
          <div className="grid gap-2 text-sm sm:grid-cols-3">
            <div>
              <p className="text-xs uppercase tracking-wide text-[var(--color-muted)]">
                API key
              </p>
              <p className={stats.email?.hasApiKey ? "font-semibold text-[var(--color-green)]" : "font-semibold text-red-600"}>
                {stats.email?.hasApiKey ? "Set" : "Missing"}
              </p>
            </div>
            <div className="sm:col-span-2">
              <p className="text-xs uppercase tracking-wide text-[var(--color-muted)]">
                Sending as
              </p>
              <p className="font-mono text-xs">
                {stats.email?.from ?? "(not set — defaults to onboarding@resend.dev)"}
              </p>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            <input
              className={`${inputClass} max-w-xs py-2.5`}
              placeholder="you@example.com"
              value={testTo}
              onChange={(e) => setTestTo(e.target.value)}
              aria-label="Test email recipient"
            />
            <button
              onClick={sendTest}
              disabled={testing}
              className="rounded-xl border-2 border-[var(--color-rule)] px-5 py-2.5 text-sm font-semibold hover:border-[var(--color-green)] disabled:opacity-50"
            >
              {testing ? <Spinner /> : "Send test email"}
            </button>
          </div>

          {testResult && (
            <div
              className={`mt-3 rounded-xl px-4 py-3 text-sm ${
                testResult.ok
                  ? "bg-[var(--color-wash)] text-[var(--color-green-dark)]"
                  : "bg-red-50 text-red-800"
              }`}
            >
              <p className="font-semibold">
                {testResult.ok ? "Sent. Check the inbox." : "Failed"}
              </p>
              {testResult.error && (
                <p className="mt-1 break-words font-mono text-xs">{testResult.error}</p>
              )}
              {testResult.hint && <p className="mt-2">{testResult.hint}</p>}
            </div>
          )}
        </Panel>

        {/* Funnel */}
        <Panel title="The funnel">
          <div className="space-y-3">
            {[
              ["Started the quiz", s.previews, s.previews],
              ["Paid", s.paidOrders, s.previews],
              ["Plan delivered", s.delivered, s.previews],
            ].map(([label, value, total]) => {
              const pct = (total as number) ? ((value as number) / (total as number)) * 100 : 0;
              return (
                <div key={label as string}>
                  <div className="mb-1 flex justify-between text-sm">
                    <span className="font-medium">{label}</span>
                    <span className="text-[var(--color-muted)]">
                      {value} · {pct.toFixed(1)}%
                    </span>
                  </div>
                  <div className="h-2.5 overflow-hidden rounded-full bg-[var(--color-rule)]">
                    <div
                      className="h-full rounded-full bg-[var(--color-green)] transition-all"
                      style={{ width: `${Math.max(2, pct)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </Panel>

        {/* 14-day chart */}
        <Panel title="Last 14 days">
          <div className="flex items-end gap-1.5 overflow-x-auto pb-2" style={{ height: 160 }}>
            {stats.series.map((d) => (
              <div key={d.date} className="group flex min-w-[26px] flex-1 flex-col items-center gap-1">
                <div className="relative flex h-full w-full items-end justify-center gap-0.5">
                  <div
                    className="w-1/2 rounded-t bg-[var(--color-rule)]"
                    style={{ height: `${(d.previews / maxPreviews) * 100}%` }}
                    title={`${d.previews} previews`}
                  />
                  <div
                    className="w-1/2 rounded-t bg-[var(--color-green)]"
                    style={{ height: `${(d.revenue / maxRevenue) * 100}%` }}
                    title={`₦${d.revenue.toLocaleString()}`}
                  />
                </div>
                <span className="text-[9px] text-[var(--color-muted)]">
                  {d.date.slice(8)}
                </span>
              </div>
            ))}
          </div>
          <div className="mt-3 flex gap-4 text-xs text-[var(--color-muted)]">
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-[var(--color-rule)]" /> Quiz starts
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-[var(--color-green)]" /> Revenue
            </span>
          </div>
        </Panel>

        {/* Who's buying */}
        <div className="grid gap-4 lg:grid-cols-3">
          {(
            [
              ["goal", "Goal"],
              ["sex", "Sex"],
              ["trainingPlace", "Trains at"],
              ["dietStyle", "Diet"],
              ["budget", "Budget"],
              ["activity", "Activity"],
              ["wantsFasting", "Wants fasting"],
              ["promoCode", "Promo codes used"],
              ["channel", "Payment method"],
            ] as const
          ).map(([key, label]) => {
            const rows = stats.breakdowns[key] ?? [];
            const total = rows.reduce((sum, r) => sum + r[1], 0) || 1;
            return (
              <Panel key={key} title={label}>
                {rows.length === 0 ? (
                  <p className="text-sm text-[var(--color-muted)]">No data yet.</p>
                ) : (
                  <div className="space-y-2">
                    {rows.slice(0, 6).map(([name, n]) => (
                      <div key={name}>
                        <div className="flex justify-between text-sm">
                          <span className="capitalize">{name.replace(/-/g, " ")}</span>
                          <span className="text-[var(--color-muted)]">{n}</span>
                        </div>
                        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-[var(--color-rule)]">
                          <div
                            className="h-full rounded-full bg-[var(--color-green-light)]"
                            style={{ width: `${(n / total) * 100}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </Panel>
            );
          })}
        </div>

        {/* Orders */}
        <Panel title={`Orders (${stats.orders.length})`}>
          <div className="-mx-5 overflow-x-auto px-5">
            <table className="w-full min-w-[760px] text-sm">
              <thead>
                <tr className="border-b border-[var(--color-rule)] text-left text-xs uppercase tracking-wide text-[var(--color-muted)]">
                  <th className="pb-2 pr-3 font-semibold">Date</th>
                  <th className="pb-2 pr-3 font-semibold">Name</th>
                  <th className="pb-2 pr-3 font-semibold">Email</th>
                  <th className="pb-2 pr-3 font-semibold">Goal</th>
                  <th className="pb-2 pr-3 font-semibold">Status</th>
                  <th className="pb-2 pr-3 font-semibold">Amount</th>
                  <th className="pb-2 font-semibold" />
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-rule)]">
                {stats.orders.map((o) => (
                  <Fragment key={o.id}>
                  <tr>
                    <td className="py-2.5 pr-3 whitespace-nowrap text-[var(--color-muted)]">
                      {new Date(o.createdAt).toLocaleDateString("en-GB", {
                        day: "2-digit",
                        month: "short",
                      })}
                    </td>
                    <td className="py-2.5 pr-3 font-medium">{o.name}</td>
                    <td className="py-2.5 pr-3 text-[var(--color-muted)]">
                      {o.email}
                      {o.phone && (
                        <a
                          href={`https://wa.me/${waNumber(o.phone)}`}
                          target="_blank"
                          rel="noreferrer"
                          className="mt-0.5 block text-[11px] text-[var(--color-green)] underline underline-offset-2"
                        >
                          {o.phone}
                        </a>
                      )}
                    </td>
                    <td className="py-2.5 pr-3 capitalize">{o.goal}</td>
                    <td className="py-2.5 pr-3">
                      <StatusPill status={o.status} error={o.emailError} />
                    </td>
                    <td className="py-2.5 pr-3 whitespace-nowrap font-medium">
                      {o.amountNaira > 0 ? `₦${o.amountNaira.toLocaleString()}` : "—"}
                      {o.promoCode && (
                        <span className="ml-1.5 rounded bg-[var(--color-wash)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--color-green)]">
                          {o.promoCode}
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 whitespace-nowrap text-right">
                      {(o.status === "paid" || o.status === "delivered") && (
                        <>
                          <a
                            href={`/plan/${o.id}`}
                            target="_blank"
                            rel="noreferrer"
                            className="mr-2 text-[var(--color-green)] underline underline-offset-2"
                          >
                            View
                          </a>
                          <button
                            onClick={() => resend(o.id)}
                            disabled={resending === o.id}
                            className="text-[var(--color-muted)] underline underline-offset-2 hover:text-[var(--color-ink)]"
                          >
                            {resending === o.id ? "Sending…" : "Resend"}
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                  {(o.emailError || o.lastCheckoutError) && (
                    <tr>
                      <td colSpan={7} className="pb-2.5">
                        {o.emailError && (
                          <p className="rounded-lg bg-red-50 px-3 py-2 font-mono text-[11px] leading-relaxed break-words text-red-800">
                            email: {o.emailError}
                          </p>
                        )}
                        {o.lastCheckoutError && (
                          <p className="mt-1 rounded-lg bg-amber-50 px-3 py-2 font-mono text-[11px] leading-relaxed break-words text-amber-900">
                            payment: {o.lastCheckoutError}
                          </p>
                        )}
                      </td>
                    </tr>
                  )}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      </div>
    </main>
  );
}

function Metric({
  label,
  value,
  sub,
  accent,
}: {
  label: string;
  value: string;
  sub?: string;
  accent?: boolean;
}) {
  return (
    <div
      className={`rounded-2xl border p-5 ${
        accent
          ? "border-[var(--color-green)] bg-[var(--color-wash)]"
          : "border-[var(--color-rule)] bg-white"
      }`}
    >
      <p className="text-xs font-semibold uppercase tracking-wide text-[var(--color-muted)]">
        {label}
      </p>
      <p className="mt-1.5 text-2xl font-bold text-[var(--color-green-dark)]">{value}</p>
      {sub && <p className="mt-0.5 text-xs text-[var(--color-muted)]">{sub}</p>}
    </div>
  );
}

function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-[var(--color-rule)] bg-white p-5">
      <h2 className="mb-4 font-bold">{title}</h2>
      {children}
    </section>
  );
}

function StatusPill({ status, error }: { status: string; error?: string }) {
  const map: Record<string, string> = {
    delivered: "bg-green-100 text-green-800",
    paid: "bg-blue-100 text-blue-800",
    pending: "bg-amber-100 text-amber-800",
    preview: "bg-gray-100 text-gray-600",
    failed: "bg-red-100 text-red-800",
  };
  return (
    <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${map[status] ?? map.preview}`}>
      {error ? "email failed" : status}
    </span>
  );
}
