import { NextResponse } from "next/server";
import {
  listOrders,
  listSubscribers,
  readStats,
  storageBackend,
} from "@/lib/store";
import { computeMetrics, computeTargets } from "@/lib/engine";
import { decideReminder, explainSkip } from "@/lib/reminders";
import { publicOrigin, urlDiagnostics } from "@/lib/urls";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function authorised(req: Request): boolean {
  const expected = process.env.ADMIN_PASSWORD;
  if (!expected) return false;
  const given =
    req.headers.get("x-admin-password") ??
    new URL(req.url).searchParams.get("password");
  return Boolean(given) && given === expected;
}

export async function GET(req: Request) {
  if (!authorised(req)) {
    return NextResponse.json({ error: "Unauthorised" }, { status: 401 });
  }

  const [orders, events, subscribers] = await Promise.all([
    listOrders(1000),
    readStats(),
    listSubscribers(),
  ]);

  const paid = orders.filter((o) => o.status === "paid" || o.status === "delivered");
  const revenueKobo = paid.reduce((s, o) => s + (o.amountKobo || 0), 0);

  const today = new Date().toISOString().slice(0, 10);
  const last7 = new Date(Date.now() - 7 * 864e5).toISOString();
  const last30 = new Date(Date.now() - 30 * 864e5).toISOString();

  const count = <T,>(items: T[], fn: (t: T) => string | undefined) => {
    const out: Record<string, number> = {};
    items.forEach((i) => {
      const k = fn(i);
      if (k) out[k] = (out[k] ?? 0) + 1;
    });
    return Object.entries(out).sort((a, b) => b[1] - a[1]);
  };

  // Daily series for the chart, oldest first.
  const series: { date: string; previews: number; paid: number; revenue: number }[] = [];
  for (let i = 13; i >= 0; i--) {
    const d = new Date(Date.now() - i * 864e5).toISOString().slice(0, 10);
    const dayOrders = orders.filter((o) => o.createdAt.slice(0, 10) === d);
    const dayPaid = dayOrders.filter(
      (o) => o.status === "paid" || o.status === "delivered"
    );
    series.push({
      date: d,
      previews: dayOrders.length,
      paid: dayPaid.length,
      revenue: dayPaid.reduce((s, o) => s + (o.amountKobo || 0), 0) / 100,
    });
  }

  return NextResponse.json({
    backend: storageBackend,
    urls: urlDiagnostics(),
    origin: publicOrigin(),
    // Config presence only — never the key itself.
    email: {
      hasApiKey: Boolean(process.env.RESEND_API_KEY),
      from: process.env.EMAIL_FROM || null,
      replyTo: process.env.EMAIL_REPLY_TO || null,
    },
    summary: {
      previews: orders.length,
      paidOrders: paid.length,
      delivered: orders.filter((o) => o.status === "delivered").length,
      failedDeliveries: orders.filter((o) => o.emailError).length,
      revenueNaira: revenueKobo / 100,
      conversionRate: orders.length ? (paid.length / orders.length) * 100 : 0,
      averageOrderNaira: paid.length ? revenueKobo / paid.length / 100 : 0,
      today: {
        previews: orders.filter((o) => o.createdAt.slice(0, 10) === today).length,
        paid: paid.filter((o) => (o.paidAt ?? "").slice(0, 10) === today).length,
      },
      last7: {
        previews: orders.filter((o) => o.createdAt >= last7).length,
        paid: paid.filter((o) => (o.paidAt ?? "") >= last7).length,
        revenueNaira:
          paid.filter((o) => (o.paidAt ?? "") >= last7).reduce((s, o) => s + o.amountKobo, 0) / 100,
      },
      last30: {
        previews: orders.filter((o) => o.createdAt >= last30).length,
        paid: paid.filter((o) => (o.paidAt ?? "") >= last30).length,
      },
    },
    // Who can sign in, and who's actually paying for coaching. A paid order
    // with no subscriber record means that customer cannot sign in at all.
    subscribers: {
      total: subscribers.length,
      canSignIn: subscribers.length,
      active: subscribers.filter((s) => s.status === "active").length,
      pastDue: subscribers.filter((s) => s.status === "past_due").length,
      cancelled: subscribers.filter((s) => s.status === "cancelled").length,
      planOnly: subscribers.filter((s) => s.status === "none").length,
      missingSignIn: Math.max(
        0,
        new Set(paid.map((o) => o.email.toLowerCase())).size -
          new Set(subscribers.map((s) => s.email.toLowerCase())).size
      ),
      list: subscribers
        .slice(0, 100)
        .map((s) => ({
          email: s.email,
          name: s.name,
          status: s.status,
          checkIns: s.checkIns.length,
          chatMessages: s.chat.length,
          periodEnd: s.periodEnd,
        })),
    },
    // Abandoned-checkout recovery. `pendingNudge` is the live pipeline: people
    // who finished the quiz, haven't paid, and haven't had all three nudges.
    recovery: {
      abandoned: orders.filter(
        (o) => o.status === "preview" || o.status === "pending"
      ).length,
      remindersSent: orders.reduce((s, o) => s + (o.remindersSent ?? 0), 0),
      peopleReminded: orders.filter((o) => (o.remindersSent ?? 0) > 0).length,
      recovered: orders.filter((o) => o.recoveredFromReminder).length,
      recoveredRevenueNaira:
        orders
          .filter((o) => o.recoveredFromReminder)
          .reduce((s, o) => s + (o.amountKobo || 0), 0) / 100,
      unsubscribed: orders.filter((o) => o.remindersUnsubscribed).length,
      pendingNudge: orders.filter(
        (o) =>
          (o.status === "preview" || o.status === "pending") &&
          !o.remindersUnsubscribed &&
          (o.remindersSent ?? 0) < 3
      ).length,
      // The live list, so the dashboard *is* the dry run — you can always see
      // exactly who would be emailed and why before pressing anything.
      list: (() => {
        const paidEmails = new Set(paid.map((o) => o.email.toLowerCase().trim()));
        const seen = new Set<string>();
        return orders
          .filter((o) => o.status === "preview" || o.status === "pending")
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
          .filter((o) => {
            // One row per person — their newest attempt.
            const key = o.email.toLowerCase().trim();
            if (seen.has(key)) return false;
            seen.add(key);
            return true;
          })
          .slice(0, 100)
          .map((o) => {
            const auto = decideReminder(o, paidEmails);
            const manual = decideReminder(o, paidEmails, Date.now(), {
              ignoreTiming: true,
            });
            const hours = Math.floor(
              (Date.now() - new Date(o.createdAt).getTime()) / 3_600_000
            );
            // Their real targets, so the WhatsApp message can quote them
            // rather than sounding like a template.
            const metrics = computeMetrics(o.intake);
            const targets = computeTargets(o.intake, metrics);

            return {
              id: o.id,
              name: o.name,
              email: o.email,
              phone: o.phone,
              goal: o.intake.goal,
              kcal: targets.kcal,
              proteinG: targets.proteinG,
              hoursAgo: hours,
              remindersSent: o.remindersSent ?? 0,
              unsubscribed: Boolean(o.remindersUnsubscribed),
              /** Would the automatic schedule send right now? */
              dueNow: auto.send,
              /** Can you send by hand? (safety rules only) */
              canSend: manual.send,
              nextStage: manual.send ? manual.stage.stage : null,
              blockedBy: manual.send ? null : explainSkip(manual.reason),
              waitingFor: auto.send ? null : explainSkip(auto.reason),
            };
          });
      })(),
    },
    series,
    breakdowns: {
      goal: count(orders, (o) => o.intake.goal),
      sex: count(orders, (o) => o.intake.sex),
      activity: count(orders, (o) => o.intake.activity),
      trainingPlace: count(orders, (o) => o.intake.trainingPlace),
      dietStyle: count(orders, (o) => o.intake.dietStyle),
      budget: count(orders, (o) => o.intake.budget),
      wantsFasting: count(orders, (o) => (o.intake.wantsFasting ? "yes" : "no")),
      promoCode: count(paid, (o) => o.promoCode),
      channel: count(paid, (o) => o.channel),
      source: count(orders, (o) => o.source),
    },
    events,
    orders: orders.slice(0, 200).map((o) => ({
      id: o.id,
      createdAt: o.createdAt,
      paidAt: o.paidAt,
      name: o.name,
      email: o.email,
      phone: o.phone,
      status: o.status,
      amountNaira: (o.amountKobo || 0) / 100,
      promoCode: o.promoCode,
      goal: o.intake.goal,
      emailError: o.emailError,
      lastCheckoutError: o.lastCheckoutError,
    })),
  });
}
