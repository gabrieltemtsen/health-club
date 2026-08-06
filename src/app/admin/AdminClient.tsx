"use client";

import { useCallback, useEffect, useState } from "react";
import { Spinner, inputClass } from "@/components/ui";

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

        {s.failedDeliveries > 0 && (
          <div className="rounded-xl border-2 border-amber-300 bg-amber-50 px-5 py-4">
            <p className="font-semibold text-amber-900">
              {s.failedDeliveries} plan{s.failedDeliveries > 1 ? "s" : ""} paid for but not
              emailed
            </p>
            <p className="mt-1 text-sm text-amber-800">
              Find them in the table below and hit Resend. The customer can still open
              their plan from the success page link.
            </p>
          </div>
        )}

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
                  <tr key={o.id}>
                    <td className="py-2.5 pr-3 whitespace-nowrap text-[var(--color-muted)]">
                      {new Date(o.createdAt).toLocaleDateString("en-GB", {
                        day: "2-digit",
                        month: "short",
                      })}
                    </td>
                    <td className="py-2.5 pr-3 font-medium">{o.name}</td>
                    <td className="py-2.5 pr-3 text-[var(--color-muted)]">{o.email}</td>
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
