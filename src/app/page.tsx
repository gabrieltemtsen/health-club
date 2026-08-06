import Flow from "@/components/Flow";
import { basePriceKobo, formatNaira } from "@/lib/promo";

const brand = process.env.NEXT_PUBLIC_BRAND_NAME || "Health Club";

export default function Home() {
  const price = formatNaira(basePriceKobo());

  return (
    <main className="min-h-screen bg-white">
      {/* Header */}
      <header className="border-b border-[var(--color-rule)]">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-5 py-4">
          <span className="text-[15px] font-bold tracking-tight text-[var(--color-green-dark)]">
            {brand}
          </span>
          <span className="rounded-full bg-[var(--color-wash)] px-3 py-1 text-xs font-semibold text-[var(--color-green)]">
            {price} · one-time
          </span>
        </div>
      </header>

      {/* Hero */}
      <section className="mx-auto max-w-5xl px-5 pb-2 pt-12 sm:pt-16">
        <div className="mx-auto max-w-2xl text-center">
          <p className="mb-4 inline-block rounded-full border border-[var(--color-rule)] px-4 py-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--color-green)]">
            Built for Nigerian food
          </p>
          <h1 className="text-[34px] font-bold leading-[1.12] tracking-tight text-[var(--color-ink)] sm:text-5xl">
            A weight plan that knows what{" "}
            <span className="text-[var(--color-green)]">eba</span> costs you.
          </h1>
          <p className="mx-auto mt-5 max-w-xl text-[17px] leading-relaxed text-[var(--color-muted)]">
            Answer nine questions. Get your real calorie number free — then a full
            meal plan, workout plan and fasting schedule built from food you can
            actually buy at Mile 12.
          </p>

          <div className="mt-7 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-sm text-[var(--color-muted)]">
            <span className="flex items-center gap-1.5">
              <span className="text-[var(--color-green)]">✓</span> No account
            </span>
            <span className="flex items-center gap-1.5">
              <span className="text-[var(--color-green)]">✓</span> No subscription
            </span>
            <span className="flex items-center gap-1.5">
              <span className="text-[var(--color-green)]">✓</span> PDF in your inbox
            </span>
          </div>
        </div>
      </section>

      {/* The funnel */}
      <section id="start" className="mx-auto max-w-2xl px-5 py-10 sm:py-12">
        <Flow price={price} />
      </section>

      {/* What's inside */}
      <section className="border-t border-[var(--color-rule)] bg-[var(--color-wash)]/40">
        <div className="mx-auto max-w-5xl px-5 py-14 sm:py-20">
          <div className="mx-auto mb-10 max-w-2xl text-center">
            <h2 className="text-2xl font-bold sm:text-3xl">What you actually get</h2>
            <p className="mt-3 text-[var(--color-muted)]">
              One PDF, around 14 pages, written for you specifically. Not a template
              with your name pasted at the top.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[
              {
                icon: "🍚",
                title: "A 7-day meal plan",
                body: "Every meal, every portion, in cups and wraps and grams. Jollof, beans, amala, efo riro — sized to your calorie target instead of banned from it.",
              },
              {
                icon: "🏋🏾",
                title: "A 4-week workout plan",
                body: "Written for your equipment, whether that's a full gym or a bedroom floor. Real progression built in, so week four is harder than week one.",
              },
              {
                icon: "⏱",
                title: "A fasting schedule",
                body: "16:8, 5:2 or a gentle ramp from 12:12 — whichever suits your experience. And if fasting is a bad idea for you, we say so and leave it out.",
              },
              {
                icon: "🧾",
                title: "A market list",
                body: "One trip, one week, organised by section. The reason most meal plans die on Wednesday is that nothing was bought on Sunday.",
              },
              {
                icon: "📈",
                title: "A progress tracker",
                body: "The five things worth measuring, and a four-week log. The scale alone will lie to you for weeks at a time.",
              },
              {
                icon: "❓",
                title: "Straight answers",
                body: "What to do about owambe. Why the scale stalls. Whether supplements are worth it. The questions you'd otherwise google badly.",
              },
            ].map((f) => (
              <div
                key={f.title}
                className="rounded-2xl border border-[var(--color-rule)] bg-white p-6"
              >
                <div className="mb-3 text-2xl">{f.icon}</div>
                <h3 className="font-bold text-[var(--color-ink)]">{f.title}</h3>
                <p className="mt-2 text-[15px] leading-relaxed text-[var(--color-muted)]">
                  {f.body}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Honest positioning */}
      <section className="mx-auto max-w-3xl px-5 py-14 sm:py-20">
        <h2 className="text-2xl font-bold sm:text-3xl">
          What this is — and what it isn&apos;t
        </h2>
        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          <div className="rounded-2xl border border-[var(--color-rule)] p-6">
            <p className="mb-3 text-sm font-bold uppercase tracking-wide text-[var(--color-green)]">
              What it is
            </p>
            <ul className="space-y-2.5 text-[15px] leading-relaxed text-[var(--color-ink-soft)]">
              <li>A calorie and protein target from the Mifflin-St Jeor equation</li>
              <li>Meals built from published Nigerian food composition data</li>
              <li>Training that follows standard progressive-overload principles</li>
              <li>A fasting protocol matched to your experience and health</li>
            </ul>
          </div>
          <div className="rounded-2xl border border-[var(--color-rule)] p-6">
            <p className="mb-3 text-sm font-bold uppercase tracking-wide text-[var(--color-amber)]">
              What it isn&apos;t
            </p>
            <ul className="space-y-2.5 text-[15px] leading-relaxed text-[var(--color-ink-soft)]">
              <li>Medical advice, or a substitute for a doctor who knows you</li>
              <li>A detox, a cleanse, or anything you have to buy monthly</li>
              <li>A promise of a fixed result — nobody honest can give you that</li>
              <li>Fast. Nothing here works in two weeks, and we won&apos;t pretend it does.</li>
            </ul>
          </div>
        </div>

        <p className="mt-6 rounded-2xl bg-[var(--color-wash)] px-6 py-5 text-[15px] leading-relaxed text-[var(--color-ink-soft)]">
          On fasting specifically: the research is clear that 16:8, 5:2 and
          alternate-day fasting all produce real weight loss — and roughly the same
          amount as simply eating fewer calories. Fasting works because it makes
          eating less easier to do, not because the clock does something magic. Your
          plan treats it that way.
        </p>
      </section>

      {/* FAQ */}
      <section className="border-t border-[var(--color-rule)] bg-[var(--color-wash)]/40">
        <div className="mx-auto max-w-3xl px-5 py-14 sm:py-20">
          <h2 className="text-2xl font-bold sm:text-3xl">Before you buy</h2>
          <div className="mt-8 space-y-4">
            {[
              {
                q: `Why ${price}? What's the catch?`,
                a: "There isn't one. It's a one-time payment for one PDF. No subscription, no stored card, no upsell email in a week. A dietitian consultation in Lagos runs ₦15,000–₦50,000 — this is a fraction of that because it's automated, and we're upfront that it's automated.",
              },
              {
                q: "Do I have to create an account?",
                a: "No. You answer the questions, pay, and the PDF lands in your inbox. We keep your answers so we can rebuild your plan if the email goes missing, and that's the whole of it.",
              },
              {
                q: "What if the plan doesn't fit my life?",
                a: "Every meal in the week is built to the same calorie target, so days are interchangeable, and any protein swaps for any other protein. The structure is what matters. If it's genuinely unusable, reply to the delivery email — a real person reads those.",
              },
              {
                q: "Is this safe if I have a health condition?",
                a: "We ask about pregnancy, breastfeeding, diabetes, blood pressure, ulcers, thyroid conditions and disordered eating, and the plan changes based on your answers — in some cases we'll decline to sell you a plan and tell you to see a doctor. But we're not your doctor and we can't be. If you manage a condition, show the plan to the person who does.",
              },
              {
                q: "How do I pay?",
                a: "Paystack handles it — card, bank transfer, USSD or mobile money. Your card details never touch our servers.",
              },
            ].map((item) => (
              <details
                key={item.q}
                className="group rounded-2xl border border-[var(--color-rule)] bg-white px-6 py-4 open:shadow-sm"
              >
                <summary className="cursor-pointer list-none font-semibold text-[var(--color-ink)] marker:hidden">
                  <span className="flex items-center justify-between gap-4">
                    {item.q}
                    <span className="shrink-0 text-[var(--color-green)] transition-transform group-open:rotate-45">
                      +
                    </span>
                  </span>
                </summary>
                <p className="mt-3 text-[15px] leading-relaxed text-[var(--color-muted)]">
                  {item.a}
                </p>
              </details>
            ))}
          </div>

          <div className="mt-10 text-center">
            <a
              href="#start"
              className="inline-flex items-center justify-center rounded-xl bg-[var(--color-green)] px-8 py-4 font-semibold text-white transition-colors hover:bg-[var(--color-green-dark)]"
            >
              Start — free results first
            </a>
          </div>
        </div>
      </section>

      <footer className="border-t border-[var(--color-rule)]">
        <div className="mx-auto max-w-5xl px-5 py-10">
          <p className="text-sm font-bold text-[var(--color-green-dark)]">{brand}</p>
          <p className="mt-3 max-w-2xl text-[13px] leading-relaxed text-[var(--color-muted)]">
            General nutrition and exercise information, not medical advice. Speak to
            a doctor before starting if you are pregnant or breastfeeding, under 18,
            or manage diabetes, heart, kidney or liver disease, high blood pressure or
            a thyroid condition. If you have any history of disordered eating, please
            work with a professional rather than a PDF.
          </p>
          <p className="mt-5 text-[13px] text-[var(--color-muted)]">
            © {new Date().getFullYear()} {brand}. Payments secured by Paystack.
          </p>
        </div>
      </footer>
    </main>
  );
}
