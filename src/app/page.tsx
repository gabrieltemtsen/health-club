import Flow from "@/components/Flow";
import { basePriceKobo, formatNaira } from "@/lib/promo";
import { telegramHandle, telegramUrl } from "@/lib/support";
import {
  faqSchema,
  graph,
  howToSchema,
  jsonLd,
  organisationSchema,
  productSchema,
  websiteSchema,
} from "@/lib/schema";

const brand = process.env.NEXT_PUBLIC_BRAND_NAME || "Health Club";

/**
 * Single source for the FAQ: rendered on the page and fed to the FAQPage
 * schema. Keeping them in one array is what stops the structured data drifting
 * out of sync with the visible copy — which Google treats as spam.
 */
function faqs(price: string) {
  return [
    {
      q: `Why ${price}? What's the catch?`,
      a: `One payment, one PDF. No subscription, no saved card. A dietitian in Lagos charges ₦15,000–₦50,000 — this is cheap because it's automated, and we say so.`,
    },
    {
      q: "Do I have to create an account?",
      a: "No. Answer the questions, pay, and the PDF lands in your inbox. Coaching later uses an emailed link — still no password.",
    },
    {
      q: "What if the plan doesn't fit my life?",
      a: `Swap any day for any other day — they all hit the same target. Any protein swaps for any other protein. If it still doesn't work, message me on Telegram (@${telegramHandle()}) and I'll sort it.`,
    },
    {
      q: "Is this safe if I have a health condition?",
      a: "We ask about pregnancy, diabetes, blood pressure, ulcers, thyroid and disordered eating, and adjust the plan — sometimes by refusing to sell you one. But we're not your doctor. If you manage a condition, show the plan to whoever does.",
    },
    {
      q: "How does the AI coach work?",
      a: "It knows your plan, targets and check-ins, so answers are about you. It stays on food and training — it won't diagnose anything or discuss medication.",
    },
    {
      q: "How do I pay?",
      a: "Paystack — card, transfer, USSD or mobile money. Coaching needs a card, since recurring billing can't run on a transfer. Your card never touches our servers.",
    },
  ];
}

export default function Home() {
  const priceKobo = basePriceKobo();
  const monthlyKobo = Number(process.env.NEXT_PUBLIC_SUBSCRIPTION_KOBO ?? 150000);
  const price = formatNaira(priceKobo);
  const monthly = formatNaira(monthlyKobo);
  const faqList = faqs(price);

  const schema = graph(
    organisationSchema(),
    websiteSchema(),
    productSchema(priceKobo / 100, monthlyKobo / 100),
    howToSchema(),
    faqSchema(faqList)
  );

  return (
    <main className="min-h-screen bg-white">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLd(schema) }}
      />
      {/* ── Nav ──────────────────────────────────────────────────────────── */}
      <header className="sticky top-0 z-20 border-b border-[var(--color-rule)]/70 bg-white/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-3.5">
          <a href="/" className="flex items-center gap-2">
            <Mark />
            <span className="text-[15px] font-bold tracking-tight text-[var(--color-green-dark)]">
              {brand}
            </span>
          </a>
          <div className="flex items-center gap-1 sm:gap-3">
            <a
              href="#whats-inside"
              className="hidden rounded-lg px-3 py-2 text-sm font-medium text-[var(--color-muted)] transition-colors hover:text-[var(--color-ink)] sm:block"
            >
              What you get
            </a>
            <a
              href="/signin"
              className="rounded-lg px-3 py-2 text-sm font-medium text-[var(--color-muted)] transition-colors hover:text-[var(--color-ink)]"
            >
              Sign in
            </a>
            <a
              href="#start"
              className="rounded-xl bg-[var(--color-green)] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[var(--color-green-dark)]"
            >
              Start free
            </a>
          </div>
        </div>
      </header>

      {/* ── Hero ─────────────────────────────────────────────────────────── */}
      <section className="bg-grain relative overflow-hidden">
        <div className="mx-auto max-w-6xl px-5 pb-20 pt-16 sm:pb-28 sm:pt-24">
          <div className="grid items-center gap-14 lg:grid-cols-[1.05fr_0.95fr]">
            <div className="animate-fade-up">
              <p className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3.5 py-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--color-green-light)]">
                <span className="h-1.5 w-1.5 rounded-full bg-[var(--color-green-light)]" />
                Built for Nigerian food
              </p>

              <h1 className="mt-6 text-[38px] font-bold leading-[1.08] tracking-tight text-white sm:text-[54px]">
                A plan that knows
                <br />
                what <span className="text-[var(--color-green-light)]">eba</span> costs
                you.
              </h1>

              <p className="mt-6 max-w-lg text-[17px] leading-relaxed text-[#bfded0] sm:text-[18px]">
                Answer 9 questions. See your calorie number free. No almond flour,
                no quinoa — just the food you already eat, measured properly.
              </p>

              <div className="mt-9 flex flex-wrap items-center gap-3">
                <a
                  href="#start"
                  className="rounded-xl bg-white px-7 py-4 font-semibold text-[var(--color-green-dark)] shadow-lg transition-transform hover:-translate-y-0.5"
                >
                  See my numbers — free
                </a>
                <span className="text-sm text-[#9fc7b4]">
                  Full plan {price} · no subscription
                </span>
              </div>

              <div className="mt-10 flex flex-wrap gap-x-7 gap-y-3 text-sm text-[#9fc7b4]">
                {["No account needed", "PDF in your inbox", "Paystack secured"].map(
                  (t) => (
                    <span key={t} className="flex items-center gap-2">
                      <Check /> {t}
                    </span>
                  )
                )}
              </div>
            </div>

            {/* Plan card mock */}
            <div className="animate-fade-up stagger-2 lg:justify-self-end">
              <PlanCardMock />
            </div>
          </div>
        </div>
      </section>

      {/* ── The funnel ───────────────────────────────────────────────────── */}
      <section id="start" className="bg-soft scroll-mt-16">
        <div className="mx-auto max-w-2xl px-5 py-16 sm:py-20">
          <div className="mb-9 text-center">
            <h2 className="text-[26px] font-bold sm:text-3xl">
              Start with your numbers
            </h2>
            <p className="mt-3 text-[var(--color-muted)]">
              2 minutes. No card, no account.
            </p>
          </div>
          <Flow price={price} />
        </div>
      </section>

      {/* ── What's inside ────────────────────────────────────────────────── */}
      <section id="whats-inside" className="scroll-mt-16 border-t border-[var(--color-rule)] bg-[var(--color-cream)]">
        <div className="mx-auto max-w-6xl px-5 py-18 sm:py-24">
          <div className="mx-auto mb-12 max-w-2xl text-center">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--color-green)]">
              The plan
            </p>
            <h2 className="mt-3 text-[28px] font-bold sm:text-[36px]">
              Fourteen pages, written for you
            </h2>
            <p className="mt-4 text-[17px] leading-relaxed text-[var(--color-muted)]">
              Built for your numbers — not a template with your name pasted on top.
            </p>
          </div>

          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {[
              {
                n: "01",
                title: "A 7-day meal plan",
                body: "Jollof, beans, amala, efo riro — with the portion sizes written down.",
              },
              {
                n: "02",
                title: "A 4-week workout plan",
                body: "For a full gym or a bedroom floor. Gets harder each week, on purpose.",
              },
              {
                n: "03",
                title: "A fasting schedule",
                body: "16:8, 5:2, or an easy start at 12:12 — whichever suits you.",
              },
              {
                n: "04",
                title: "A market list",
                body: "One trip, one week, sorted by market section.",
              },
              {
                n: "05",
                title: "A progress tracker",
                body: "What to measure, and why the scale alone will mislead you.",
              },
              {
                n: "06",
                title: "Straight answers",
                body: "Owambe. Plateaus. Supplements. The questions you'd google badly.",
              },
            ].map((f) => (
              <div
                key={f.title}
                className="group rounded-2xl border border-[var(--color-rule)] bg-white p-6 transition-all hover:border-[var(--color-green-light)] hover:shadow-[var(--shadow-card)]"
              >
                <span className="text-[11px] font-bold tracking-widest text-[var(--color-green-light)]">
                  {f.n}
                </span>
                <h3 className="mt-3 text-[17px] font-bold">{f.title}</h3>
                <p className="mt-2 text-[15px] leading-relaxed text-[var(--color-muted)]">
                  {f.body}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Coaching upsell ──────────────────────────────────────────────── */}
      <section className="border-t border-[var(--color-rule)] bg-white">
        <div className="mx-auto max-w-6xl px-5 py-18 sm:py-24">
          <div className="overflow-hidden rounded-3xl bg-grain">
            <div className="grid gap-10 p-8 sm:p-12 lg:grid-cols-2 lg:items-center">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--color-green-light)]">
                  Optional · {monthly}/month
                </p>
                <h2 className="mt-3 text-[28px] font-bold leading-tight text-white sm:text-[34px]">
                  A PDF can&apos;t answer you at 8pm.
                </h2>
                <p className="mt-4 text-[16px] leading-relaxed text-[#bfded0]">
                  An AI coach that knows your plan and your numbers. Targets that
                  update as your body changes. New food every week.
                </p>
                <ul className="mt-6 space-y-3">
                  {[
                    "Ask anything, any time — grounded in your actual plan",
                    "Weekly check-in, and targets that keep up with you",
                    "A new 7-day rotation every Monday",
                    "Cancel in two clicks",
                  ].map((t) => (
                    <li key={t} className="flex items-start gap-2.5 text-[15px] text-[#d6e9df]">
                      <span className="mt-0.5 text-[var(--color-green-light)]">
                        <Check />
                      </span>
                      {t}
                    </li>
                  ))}
                </ul>
                <p className="mt-6 text-sm text-[#9fc7b4]">
                  Offered after you get your plan, never before.
                </p>
              </div>

              <ChatMock />
            </div>
          </div>
        </div>
      </section>

      {/* ── Honest positioning ───────────────────────────────────────────── */}
      <section className="border-t border-[var(--color-rule)] bg-[var(--color-cream)]">
        <div className="mx-auto max-w-4xl px-5 py-18 sm:py-24">
          <h2 className="text-[26px] font-bold sm:text-[34px]">
            What this is — and what it isn&apos;t
          </h2>

          <div className="mt-8 grid gap-4 sm:grid-cols-2">
            <div className="rounded-2xl border border-[var(--color-rule)] bg-white p-6">
              <p className="mb-4 text-xs font-bold uppercase tracking-[0.14em] text-[var(--color-green)]">
                What it is
              </p>
              <ul className="space-y-3 text-[15px] leading-relaxed text-[var(--color-ink-soft)]">
                {[
                  "Calorie and protein targets from a published equation",
                  "Meals from real Nigerian food composition data",
                  "Training built on progressive overload",
                  "Fasting matched to your experience and health",
                ].map((t) => (
                  <li key={t} className="flex gap-2.5">
                    <span className="mt-0.5 text-[var(--color-green)]">
                      <Check />
                    </span>
                    {t}
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-2xl border border-[var(--color-rule)] bg-white p-6">
              <p className="mb-4 text-xs font-bold uppercase tracking-[0.14em] text-[var(--color-amber)]">
                What it isn&apos;t
              </p>
              <ul className="space-y-3 text-[15px] leading-relaxed text-[var(--color-ink-soft)]">
                {[
                  "Medical advice, or a replacement for your doctor",
                  "A detox, a cleanse, or a fat-melting tea",
                  "A guaranteed result — nobody honest promises that",
                  "Fast. Nothing here works in two weeks.",
                ].map((t) => (
                  <li key={t} className="flex gap-2.5">
                    <span className="mt-0.5 text-[var(--color-amber)]">·</span>
                    {t}
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="mt-5 rounded-2xl border-l-4 border-[var(--color-green)] bg-white px-6 py-5">
            <p className="text-[15px] leading-relaxed text-[var(--color-ink-soft)]">
              <strong>On fasting:</strong> 16:8, 5:2 and alternate-day fasting all work
              — but only about as well as just eating less. Fasting helps because it
              makes eating less easier, not because the clock is magic.
            </p>
          </div>

          <div className="mt-5 rounded-2xl border-l-4 border-[var(--color-amber)] bg-[var(--color-amber-soft)] px-6 py-5">
            <p className="text-[15px] leading-relaxed text-[var(--color-ink-soft)]">
              <strong>And we do turn people away.</strong> Already underweight and
              asking to lose more? We decline and point you to a doctor. Pregnant,
              under 18, or a history of disordered eating? Fasting comes out entirely.
              We&apos;d rather lose the sale.
            </p>
          </div>
        </div>
      </section>

      {/* ── FAQ ──────────────────────────────────────────────────────────── */}
      <section className="border-t border-[var(--color-rule)] bg-white">
        <div className="mx-auto max-w-3xl px-5 py-18 sm:py-24">
          <h2 className="text-[26px] font-bold sm:text-[34px]">Before you buy</h2>

          <div className="mt-8 space-y-3">
            {faqList.map((item) => (
              <details
                key={item.q}
                className="group rounded-2xl border border-[var(--color-rule)] bg-white px-6 py-4 transition-colors open:border-[var(--color-green-light)] open:bg-[var(--color-cream)]"
              >
                <summary className="cursor-pointer list-none font-semibold [&::-webkit-details-marker]:hidden">
                  <span className="flex items-center justify-between gap-4">
                    {item.q}
                    <span className="shrink-0 text-xl leading-none text-[var(--color-green)] transition-transform group-open:rotate-45">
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

          <div className="mt-12 rounded-2xl bg-grain px-8 py-10 text-center">
            <h3 className="text-[22px] font-bold text-white sm:text-[26px]">
              Your numbers are free. Start there.
            </h3>
            <p className="mx-auto mt-3 max-w-md text-[15px] text-[#bfded0]">
              Two minutes, no card. Decide after you see them.
            </p>
            <a
              href="#start"
              className="mt-7 inline-flex rounded-xl bg-white px-8 py-4 font-semibold text-[var(--color-green-dark)] transition-transform hover:-translate-y-0.5"
            >
              Start now
            </a>
          </div>
        </div>
      </section>

      {/* ── Footer ───────────────────────────────────────────────────────── */}
      <footer className="border-t border-[var(--color-rule)] bg-[var(--color-cream)]">
        <div className="mx-auto max-w-6xl px-5 py-12">
          <div className="flex flex-wrap items-start justify-between gap-8">
            <div className="flex items-center gap-2">
              <Mark />
              <span className="text-[15px] font-bold text-[var(--color-green-dark)]">
                {brand}
              </span>
            </div>
            <div className="flex flex-wrap gap-6 text-sm sm:gap-8">
              <a href="#start" className="text-[var(--color-muted)] hover:text-[var(--color-ink)]">
                Get a plan
              </a>
              {/* Internal link to the indexable content page — this is how the
                  crawler finds it and how readers convert into the funnel. */}
              <a
                href="/nigerian-food-calories"
                className="text-[var(--color-muted)] hover:text-[var(--color-ink)]"
              >
                Calories in Nigerian food
              </a>
              <a href="/signin" className="text-[var(--color-muted)] hover:text-[var(--color-ink)]">
                Sign in
              </a>
              <a
                href={telegramUrl()}
                target="_blank"
                rel="noreferrer noopener"
                className="text-[var(--color-muted)] hover:text-[var(--color-ink)]"
              >
                Help
              </a>
            </div>
          </div>

          <div className="rule-fade my-8" />

          <p className="max-w-3xl text-[13px] leading-relaxed text-[var(--color-muted)]">
            General nutrition and exercise information, not medical advice. Speak to a
            doctor before starting if you are pregnant or breastfeeding, under 18, or
            manage diabetes, heart, kidney or liver disease, high blood pressure or a
            thyroid condition. If you have any history of disordered eating, please work
            with a professional rather than a PDF.
          </p>
          <p className="mt-5 text-[13px] text-[var(--color-muted)]">
            © {new Date().getFullYear()} {brand}. Payments secured by Paystack.
          </p>
        </div>
      </footer>
    </main>
  );
}

// ── Small presentational pieces ─────────────────────────────────────────────

function Mark() {
  return (
    <span
      aria-hidden
      className="grid h-7 w-7 place-items-center rounded-lg bg-[var(--color-green)] text-white"
    >
      <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none">
        <path
          d="M4 11.5c3.2 0 5-1.6 6-3.4C11.2 5.9 12.6 4 16 4c0 6-3.4 12-8 12-2.8 0-4-2-4-4.5Z"
          fill="currentColor"
        />
      </svg>
    </span>
  );
}

function Check() {
  return (
    <svg viewBox="0 0 14 14" className="h-3.5 w-3.5" fill="none" aria-hidden>
      <path
        d="M2 7.4 5.2 10.6 12 3.8"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Mock of the delivered plan, so the hero shows the product rather than describing it. */
function PlanCardMock() {
  return (
    <div className="relative mx-auto w-full max-w-sm">
      <div className="absolute -right-3 -top-3 hidden rotate-3 rounded-2xl border border-white/15 bg-white/5 p-5 sm:block sm:h-full sm:w-full" />
      <div className="relative rounded-2xl bg-white p-6 shadow-[var(--shadow-lift)]">
        <div className="flex items-baseline justify-between">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[var(--color-muted)]">
              Daily target
            </p>
            <p className="mt-1 text-3xl font-bold text-[var(--color-green)]">2,090</p>
            <p className="text-xs text-[var(--color-muted)]">kcal · 200 g protein</p>
          </div>
          <span className="rounded-full bg-[var(--color-wash)] px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-[var(--color-green)]">
            Fat loss
          </span>
        </div>

        <div className="rule-fade my-5" />

        <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[var(--color-muted)]">
          Day 1 — Monday
        </p>
        <div className="mt-3 space-y-3">
          {[
            ["Breakfast", "Boiled eggs, oats, banana", "627"],
            ["Lunch", "Grilled titus, efo riro, eba", "837"],
            ["Dinner", "Peppered chicken, salad, yam", "627"],
          ].map(([slot, food, kcal]) => (
            <div key={slot} className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[13px] font-semibold text-[var(--color-ink)]">{slot}</p>
                <p className="truncate text-[12px] text-[var(--color-muted)]">{food}</p>
              </div>
              <p className="shrink-0 text-[12px] font-semibold text-[var(--color-green)]">
                {kcal} kcal
              </p>
            </div>
          ))}
        </div>

        <div className="mt-5 rounded-xl bg-[var(--color-amber-soft)] px-3.5 py-2.5">
          <p className="text-[11.5px] leading-relaxed text-[#7a4d05]">
            <strong>Tip:</strong> mould the eba before you sit down. Eating from the bowl
            is how a 300 kcal portion becomes 900.
          </p>
        </div>
      </div>
    </div>
  );
}

/** Mock coach exchange — shows the tone, which is the thing being sold. */
function ChatMock() {
  return (
    <div className="rounded-2xl bg-white/8 p-4 ring-1 ring-white/12 backdrop-blur-sm sm:p-5">
      <div className="space-y-3">
        <div className="flex justify-end">
          <p className="max-w-[85%] rounded-2xl rounded-br-md bg-white px-4 py-2.5 text-[14px] text-[var(--color-ink)]">
            I&apos;m at a buka. What should I get?
          </p>
        </div>
        <div className="flex justify-start">
          <p className="max-w-[90%] rounded-2xl rounded-bl-md bg-[var(--color-green-dark)]/70 px-4 py-3 text-[14px] leading-relaxed text-[#e2f2ea] ring-1 ring-white/10">
            Beans and one wrap of eba, with grilled fish if they have it — lands around
            700 kcal, which fits your lunch slot fine. Skip the dodo, that&apos;s another
            300. If it&apos;s only fried food, get the smallest portion and make dinner
            protein and vegetables.
          </p>
        </div>
        <div className="flex justify-end">
          <p className="max-w-[85%] rounded-2xl rounded-br-md bg-white px-4 py-2.5 text-[14px] text-[var(--color-ink)]">
            Scale hasn&apos;t moved in 2 weeks 😞
          </p>
        </div>
        <div className="flex justify-start">
          <p className="max-w-[90%] rounded-2xl rounded-bl-md bg-[var(--color-green-dark)]/70 px-4 py-3 text-[14px] leading-relaxed text-[#e2f2ea] ring-1 ring-white/10">
            Two weeks flat isn&apos;t a plateau — water shifts alone can mask a fortnight
            of real loss. Your waist is down 1.5 cm over the same period, which is the
            better signal. Don&apos;t cut anything yet.
          </p>
        </div>
      </div>
    </div>
  );
}
