import { notFound } from "next/navigation";
import CalendarExport from "@/components/CalendarExport";
import { buildPlan } from "@/lib/engine";
import { formatNaira } from "@/lib/promo";
import { getOrder, getSubscriber, updateOrder } from "@/lib/store";
import { hasCoachAccess } from "@/lib/subscriber";
import SupportLink from "@/components/SupportLink";

export const metadata = { title: "Your plan", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

/**
 * The web copy of the plan. Same content as the PDF, but readable on a phone
 * without downloading anything — which matters a lot on Nigerian mobile data.
 */
export default async function PlanPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const order = await getOrder(id);
  if (!order) notFound();

  if (order.status !== "paid" && order.status !== "delivered") {
    return (
      <main className="grid min-h-screen place-items-center px-5">
        <div className="max-w-md rounded-2xl border border-[var(--color-rule)] bg-white p-8 text-center">
          <h1 className="text-xl font-bold">This plan isn&apos;t unlocked yet</h1>
          <p className="mt-2 text-[var(--color-muted)]">
            It looks like the payment didn&apos;t complete. Nothing has been charged.
          </p>
          <a
            href="/"
            className="mt-6 inline-flex rounded-xl bg-[var(--color-green)] px-6 py-3 font-semibold text-white"
          >
            Start again
          </a>
        </div>
      </main>
    );
  }

  const plan = order.plan ?? buildPlan(order.intake, order.id);
  if (!order.plan) await updateOrder(order.id, { plan });

  // Never sell coaching to someone who already pays for it. This page is the
  // one customers return to repeatedly, so a stale upsell here would be a
  // standing irritation rather than a one-off mistake.
  const subscriber = await getSubscriber(order.email);
  const subscribed = hasCoachAccess(subscriber);
  const monthly = formatNaira(
    Number(process.env.NEXT_PUBLIC_SUBSCRIPTION_KOBO ?? 150000)
  );

  const m = plan.metrics;
  const t = plan.targets;

  return (
    <main className="min-h-screen bg-[var(--color-wash)]/30 pb-20">
      {/* Header */}
      <header className="bg-[var(--color-green-dark)] px-5 py-10 text-white sm:py-14">
        <div className="mx-auto max-w-3xl">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--color-green-light)]">
            {process.env.NEXT_PUBLIC_BRAND_NAME || "Health Club"}
          </p>
          <h1 className="mt-3 text-3xl font-bold leading-tight sm:text-4xl">
            {plan.intake.name}&apos;s plan
          </h1>
          <p className="mt-2 text-[var(--color-green-light)]">
            {new Date(plan.createdAt).toLocaleDateString("en-GB", {
              day: "numeric",
              month: "long",
              year: "numeric",
            })}
          </p>
          <div className="no-print mt-6 flex flex-wrap gap-3">
            <a
              href={`/api/plan/${plan.id}/pdf`}
              className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 font-semibold text-[var(--color-green-dark)] transition-opacity hover:opacity-90"
            >
              ↓ Download the PDF
            </a>
            <a
              href="#calendar"
              className="inline-flex items-center gap-2 rounded-xl border border-white/25 px-5 py-3 font-semibold text-white transition-colors hover:bg-white/10"
            >
              Add to calendar
            </a>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-3xl space-y-5 px-5 py-8">
        {/* Numbers */}
        <Card>
          <H2>Your numbers</H2>
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              ["Calories", `${t.kcal}`, "kcal/day"],
              ["Protein", `${t.proteinG} g`, "per day"],
              ["Carbs", `${t.carbsG} g`, "per day"],
              ["Fat", `${t.fatG} g`, "per day"],
            ].map(([l, v, u]) => (
              <div key={l} className="rounded-xl bg-[var(--color-wash)] px-4 py-4 text-center">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--color-muted)]">
                  {l}
                </p>
                <p className="mt-1 text-xl font-bold text-[var(--color-green)]">{v}</p>
                <p className="text-[11px] text-[var(--color-muted)]">{u}</p>
              </div>
            ))}
          </div>

          <dl className="mt-5 divide-y divide-[var(--color-rule)] text-[15px]">
            {[
              ["BMI", `${m.bmi} — ${m.bmiCategory}`],
              ["Resting metabolic rate", `${m.bmr} kcal`],
              ["Daily energy burn", `${m.tdee} kcal`],
              ["Healthy weight for your height", `${m.healthyWeightRange[0]}–${m.healthyWeightRange[1]} kg`],
              ["Water", `${m.waterLitres} litres a day`],
              ...(m.targetDate ? [["Estimated target date", m.targetDate]] : []),
            ].map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4 py-2.5">
                <dt className="text-[var(--color-muted)]">{k}</dt>
                <dd className="text-right font-semibold">{v}</dd>
              </div>
            ))}
          </dl>
        </Card>

        <Card>
          <H2>The strategy</H2>
          <p className="mt-3 leading-relaxed text-[var(--color-ink-soft)]">{plan.strategy}</p>
          <h3 className="mt-6 font-bold">The habits that carry it</h3>
          <ul className="mt-3 space-y-2.5">
            {plan.habits.map((h) => (
              <Bullet key={h}>{h}</Bullet>
            ))}
          </ul>
        </Card>

        {/* Fasting */}
        <Card>
          <H2>{plan.fasting.recommended ? "Your fasting protocol" : "Meal timing"}</H2>
          <p className="mt-3 text-lg font-bold text-[var(--color-green)]">
            {plan.fasting.protocol}
          </p>
          <p className="text-[var(--color-muted)]">{plan.fasting.window}</p>

          {plan.fasting.rampUp.length > 0 && (
            <>
              <h3 className="mt-5 font-bold">Easing in</h3>
              <ul className="mt-2 space-y-2">
                {plan.fasting.rampUp.map((r) => (
                  <Bullet key={r}>{r}</Bullet>
                ))}
              </ul>
            </>
          )}

          <h3 className="mt-5 font-bold">Schedule</h3>
          <ul className="mt-2 space-y-2">
            {plan.fasting.schedule.map((s) => (
              <Bullet key={s}>{s}</Bullet>
            ))}
          </ul>

          {plan.fasting.rules.length > 0 && (
            <>
              <h3 className="mt-5 font-bold">Rules</h3>
              <ul className="mt-2 space-y-2">
                {plan.fasting.rules.map((r) => (
                  <Bullet key={r}>{r}</Bullet>
                ))}
              </ul>
            </>
          )}

          {plan.fasting.warnings.map((w) => (
            <p
              key={w}
              className="mt-4 rounded-xl border-l-4 border-[var(--color-amber)] bg-amber-50/60 px-4 py-3 text-sm leading-relaxed"
            >
              {w}
            </p>
          ))}
        </Card>

        {/* Calendar */}
        <Card id="calendar">
          <H2>Put it in your calendar</H2>
          <div className="mt-3">
            <CalendarExport planId={plan.id} hasFasting={plan.fasting.recommended} />
          </div>
        </Card>

        {/* Meals */}
        <Card>
          <H2>Your 7-day meal plan</H2>
          <p className="mt-2 text-[var(--color-muted)]">
            Days are interchangeable — they all hit the same target.
          </p>
          {plan.proteinGap && (
            <div className="mt-4 rounded-xl border-l-4 border-[var(--color-amber)] bg-amber-50/60 px-4 py-3">
              <p className="font-bold text-[var(--color-amber)]">
                Closing your protein gap
              </p>
              <ul className="mt-2 space-y-1.5">
                {plan.proteinGap.advice.map((line) => (
                  <li key={line} className="text-sm leading-relaxed text-[var(--color-ink-soft)]">
                    {line}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="mt-5 space-y-5">
            {plan.week.map((day) => (
              <div key={day.day} className="overflow-hidden rounded-xl border border-[var(--color-rule)]">
                <div className="flex flex-wrap items-baseline justify-between gap-2 bg-[var(--color-green-dark)] px-4 py-3">
                  <p className="font-bold text-white">{day.day}</p>
                  <p className="text-sm text-[var(--color-green-light)]">
                    {day.totals.kcal} kcal · {day.totals.proteinG} g protein
                  </p>
                </div>
                <div className="divide-y divide-[var(--color-rule)]">
                  {day.meals.map((meal) => (
                    <div key={meal.slot} className="px-4 py-3.5">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <p className="font-semibold">{meal.slot}</p>
                        <p className="text-xs text-[var(--color-muted)]">
                          {meal.time} · {meal.kcal} kcal · {meal.proteinG} g protein
                        </p>
                      </div>
                      <ul className="mt-2 space-y-1.5">
                        {meal.items.map((item, i) => (
                          <li
                            key={`${item.food}-${i}`}
                            className="flex flex-wrap items-baseline justify-between gap-x-3 text-[15px]"
                          >
                            <span className="text-[var(--color-ink-soft)]">{item.food}</span>
                            <span className="flex gap-3">
                              <span className="font-medium text-[var(--color-green)]">
                                {item.portion}
                              </span>
                              <span className="text-sm text-[var(--color-muted)]">
                                {item.kcal} kcal
                              </span>
                            </span>
                          </li>
                        ))}
                      </ul>
                      {meal.note && (
                        <p className="mt-2 text-sm italic text-[var(--color-amber)]">
                          Tip: {meal.note}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </Card>

        {/* Grocery */}
        <Card>
          <H2>Your market list</H2>
          <div className="mt-4 space-y-5">
            {plan.groceryList.map((g) => (
              <div key={g.category}>
                <h3 className="font-bold text-[var(--color-green)]">{g.category}</h3>
                <ul className="mt-2 space-y-1.5">
                  {g.items.map((i) => (
                    <li key={i} className="flex items-start gap-2.5 text-[15px]">
                      <span className="mt-1.5 h-3 w-3 shrink-0 rounded-sm border-2 border-[var(--color-green)]" />
                      <span className="text-[var(--color-ink-soft)]">{i}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </Card>

        {/* Workout */}
        <Card>
          <H2>Your training plan</H2>
          <p className="mt-2 font-semibold text-[var(--color-green)]">
            {plan.workout.split} · {plan.workout.daysPerWeek} days a week
          </p>
          <p className="mt-3 rounded-xl bg-[var(--color-wash)] px-4 py-3 text-[15px] leading-relaxed">
            <strong>Progression:</strong> {plan.workout.progression}
          </p>

          <div className="mt-5 space-y-5">
            {plan.workout.days.map((d) => (
              <div key={d.day} className="overflow-hidden rounded-xl border border-[var(--color-rule)]">
                <div className="flex flex-wrap items-baseline justify-between gap-2 bg-[var(--color-green-dark)] px-4 py-3">
                  <p className="font-bold text-white">
                    {d.day} — {d.focus}
                  </p>
                  <p className="text-sm text-[var(--color-green-light)]">~{d.durationMin} min</p>
                </div>
                <div className="px-4 py-3.5">
                  <p className="text-sm italic text-[var(--color-muted)]">
                    Warm-up: {d.warmup}
                  </p>
                  <ol className="mt-3 space-y-3">
                    {d.exercises.map((ex, i) => (
                      <li key={ex.name}>
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <p className="font-semibold">
                            <span className="text-[var(--color-green)]">{i + 1}.</span>{" "}
                            {ex.name}
                          </p>
                          <p className="text-sm">
                            <span className="font-semibold text-[var(--color-green)]">
                              {ex.sets}
                            </span>
                            <span className="text-[var(--color-muted)]"> · rest {ex.rest}</span>
                          </p>
                        </div>
                        <p className="mt-0.5 text-sm text-[var(--color-muted)]">{ex.cue}</p>
                      </li>
                    ))}
                  </ol>
                  {d.finisher && (
                    <p className="mt-3 text-sm font-semibold text-[var(--color-amber)]">
                      Finisher: {d.finisher}
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>

          <h3 className="mt-6 font-bold">Four weeks of progression</h3>
          <ul className="mt-2 space-y-2">
            {plan.workout.weeklyProgression.map((w) => (
              <Bullet key={w}>{w}</Bullet>
            ))}
          </ul>
          <p className="mt-4 rounded-xl bg-[var(--color-wash)] px-4 py-3 text-[15px] leading-relaxed">
            <strong>Rest days:</strong> {plan.workout.restDayGuidance}
          </p>
        </Card>

        {/* Tracking */}
        <Card>
          <H2>Tracking progress</H2>
          <ul className="mt-3 space-y-2.5">
            {plan.tracking.map((t2) => (
              <Bullet key={t2}>{t2}</Bullet>
            ))}
          </ul>
        </Card>

        {/* FAQ */}
        <Card>
          <H2>Questions you&apos;re about to have</H2>
          <div className="mt-4 space-y-5">
            {plan.faq.map((f) => (
              <div key={f.q}>
                <h3 className="font-bold text-[var(--color-green)]">{f.q}</h3>
                <p className="mt-1.5 leading-relaxed text-[var(--color-ink-soft)]">{f.a}</p>
              </div>
            ))}
          </div>
        </Card>

        {/* Coaching — placed straight after the FAQ, which is exactly where a
            fixed list of answers runs out and a real question begins. */}
        {subscribed ? (
          <Card>
            <H2>Your coach</H2>
            <p className="mt-2.5 leading-relaxed text-[var(--color-muted)]">
              Your coaching is active. It knows this plan — ask it anything, or log
              this week&apos;s weight to keep your targets accurate.
            </p>
            <a
              href="/coach"
              className="mt-4 inline-flex rounded-xl bg-[var(--color-green)] px-6 py-3 font-semibold text-white transition-colors hover:bg-[var(--color-green-dark)]"
            >
              Open my coach
            </a>
          </Card>
        ) : (
          <section className="overflow-hidden rounded-2xl bg-grain shadow-sm">
            <div className="px-5 py-7 sm:px-7 sm:py-8">
              <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[var(--color-green-light)]">
                Optional · {monthly}/month
              </p>
              <h2 className="mt-2.5 text-xl font-bold leading-snug text-white sm:text-2xl">
                Got a question that isn&apos;t on that list?
              </h2>
              <p className="mt-3 text-[15px] leading-relaxed text-[#bfded0]">
                This page can&apos;t tell you what to order at a buka tonight, or why
                the scale hasn&apos;t moved in two weeks. Coaching adds an AI that
                knows this exact plan — your targets, your meals, your training — plus
                weekly check-ins that recalculate your numbers as your body changes,
                and fresh food every Monday.
              </p>

              <ul className="mt-5 grid gap-2 sm:grid-cols-2">
                {[
                  "Ask anything, any time",
                  "Targets that keep up with you",
                  "A new 7-day rotation weekly",
                  "Cancel in two clicks",
                ].map((t) => (
                  <li
                    key={t}
                    className="flex items-start gap-2 text-sm text-[#d6e9df]"
                  >
                    <span className="mt-0.5 text-[var(--color-green-light)]">✓</span>
                    {t}
                  </li>
                ))}
              </ul>

              <a
                href={`/subscribe?order=${encodeURIComponent(plan.id)}`}
                className="mt-6 inline-flex rounded-xl bg-white px-6 py-3.5 font-semibold text-[var(--color-green-dark)] transition-transform hover:-translate-y-0.5"
              >
                See how coaching works
              </a>
              <p className="mt-3 text-[13px] text-[#9fc7b4]">
                Your plan is yours either way — this changes nothing about it.
              </p>
            </div>
          </section>
        )}

        <Card>
          <H2>Need a hand?</H2>
          <p className="mt-2.5 leading-relaxed text-[var(--color-muted)]">
            Something not making sense, or a portion you can&apos;t work out? Message
            me directly — I read every one.
          </p>
          <div className="mt-4">
            <SupportLink variant="card" />
          </div>
        </Card>

        <Card>
          <H2>Before you start</H2>
          <ul className="mt-3 space-y-2.5">
            {plan.disclaimers.map((d) => (
              <Bullet key={d}>{d}</Bullet>
            ))}
          </ul>
        </Card>
      </div>
    </main>
  );
}

function Card({ children, id }: { children: React.ReactNode; id?: string }) {
  return (
    <section
      id={id}
      className="scroll-mt-5 rounded-2xl border border-[var(--color-rule)] bg-white p-5 shadow-sm sm:p-7"
    >
      {children}
    </section>
  );
}

function H2({ children }: { children: React.ReactNode }) {
  return <h2 className="text-xl font-bold sm:text-2xl">{children}</h2>;
}

function Bullet({ children }: { children: React.ReactNode }) {
  return (
    <li className="flex items-start gap-2.5 text-[15px] leading-relaxed">
      <span className="mt-0.5 shrink-0 font-bold text-[var(--color-green)]">•</span>
      <span className="text-[var(--color-ink-soft)]">{children}</span>
    </li>
  );
}
