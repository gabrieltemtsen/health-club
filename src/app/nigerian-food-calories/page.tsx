import type { Metadata } from "next";
import { FOODS, type Food } from "@/lib/engine/foods";
import { faqSchema, graph, jsonLd, organisationSchema, websiteSchema } from "@/lib/schema";
import FoodTable, { type Row } from "./FoodTable";

const brand = process.env.NEXT_PUBLIC_BRAND_NAME || "Health Club";

const description =
  "Calories and protein in common Nigerian foods — jollof rice, eba, egusi, " +
  "titus, moi moi and more, per realistic portion. Free, searchable table.";

export const metadata: Metadata = {
  title: "Calories in Nigerian food — a searchable table",
  description,
  alternates: { canonical: "/nigerian-food-calories" },
  openGraph: {
    type: "article",
    title: `Calories in Nigerian food — a searchable table`,
    description,
    url: "/nigerian-food-calories",
  },
  keywords: [
    "calories in Nigerian food",
    "calories in jollof rice",
    "calories in eba",
    "calories in egusi soup",
    "how many calories in pounded yam",
    "Nigerian food calorie chart",
    "protein in Nigerian food",
    "calories in moi moi",
    "calories in akara",
  ],
};

/** Maps the engine's internal roles onto categories a reader would recognise. */
function groupFor(food: Food): string {
  if (food.role === "protein") return "Protein";
  if (food.role === "staple") return "Swallows & starches";
  if (food.role === "veg") return "Soups & vegetables";
  return "Snacks, fruit & drinks";
}

const FAQS = [
  {
    q: "How many calories are in a plate of jollof rice?",
    a: "About 265 kcal per cup of cooked jollof rice (roughly 160 g). A typical restaurant or party plate holds two to three cups, so 530–800 kcal before you add any protein. The oil in the base stew is what moves this number most — a pot cooked with two tablespoons rather than half a cup is dramatically lighter per serving.",
  },
  {
    q: "How many calories are in eba, amala and pounded yam?",
    a: "A medium wrap of eba (about 180 g) is roughly 290 kcal, amala about 260 kcal, and pounded yam about 300 kcal for 200 g. They're broadly similar. Wheat swallow is the useful outlier: at about 250 kcal for the same size it carries more fibre and four times the protein, which makes it the easiest single swap in a Nigerian fat-loss diet.",
  },
  {
    q: "Which Nigerian soup is lowest in calories?",
    a: "Okra soup at around 150 kcal a serving, then efo riro at about 190 kcal. Egusi is the heaviest at roughly 320 kcal, because melon seed and palm oil are both calorie-dense. You don't need to avoid egusi — one ladle instead of three is the whole adjustment.",
  },
  {
    q: "What's the cheapest high-protein food in Nigeria?",
    a: "Eggs and beans, comfortably. Two boiled eggs give 13 g of protein for 155 kcal, and a cup of cooked beans gives 15 g for 240 kcal. Titus (mackerel) is the best value fish and brings omega-3 with it. Soya chunks are the cheapest option per gram of protein if you don't mind them.",
  },
  {
    q: "Are these numbers exact?",
    a: "No, and no calorie table is. These are planning estimates drawn from published Nigerian food composition data and standardised portions. Real cooking varies — especially with oil, which is the single biggest source of error. Being roughly right consistently over months matters far more than being precisely right on any given day.",
  },
];

export default function NigerianFoodCaloriesPage() {
  const rows: Row[] = FOODS.map((f) => ({
    name: f.name,
    unit: f.unit,
    kcal: f.kcal,
    proteinG: f.proteinG,
    carbsG: f.carbsG,
    fatG: f.fatG,
    group: groupFor(f),
  }));

  const lowestCalorieProtein = [...FOODS]
    .filter((f) => f.role === "protein" && f.proteinG >= 20)
    .sort((a, b) => a.kcal / a.proteinG - b.kcal / b.proteinG)
    .slice(0, 3);

  const schema = graph(
    organisationSchema(),
    websiteSchema(),
    faqSchema(FAQS),
    {
      "@type": "Article",
      headline: "Calories in Nigerian food — a searchable table",
      description,
      inLanguage: "en-NG",
      about: { "@type": "Thing", name: "Nigerian food nutrition" },
    }
  );

  return (
    <main className="min-h-screen bg-white">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLd(schema) }}
      />

      <header className="border-b border-[var(--color-rule)]">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-5 py-3.5">
          <a href="/" className="text-[15px] font-bold text-[var(--color-green-dark)]">
            {brand}
          </a>
          <a
            href="/#start"
            className="rounded-xl bg-[var(--color-green)] px-4 py-2 text-sm font-semibold text-white hover:bg-[var(--color-green-dark)]"
          >
            Get my plan — free results
          </a>
        </div>
      </header>

      <article className="mx-auto max-w-4xl px-5 py-12 sm:py-16">
        <nav aria-label="Breadcrumb" className="mb-6 text-sm text-[var(--color-muted)]">
          <a href="/" className="underline underline-offset-4 hover:text-[var(--color-ink)]">
            Home
          </a>
          <span aria-hidden> / </span>
          <span>Calories in Nigerian food</span>
        </nav>

        <h1 className="text-[32px] font-bold leading-tight sm:text-[44px]">
          Calories in Nigerian food
        </h1>

        <p className="mt-5 text-[17px] leading-relaxed text-[var(--color-ink-soft)]">
          Most calorie tables are built around food nobody here eats. This one
          covers {FOODS.length} everyday Nigerian foods with realistic portions —
          a wrap of eba, a cup of jollof, a ladle of egusi — rather than
          abstract 100 g figures you then have to convert.
        </p>

        <p className="mt-4 text-[15px] leading-relaxed text-[var(--color-muted)]">
          Figures are planning estimates from published Nigerian food composition
          data. Real portions vary, and oil is the biggest source of error — a
          stew poured rather than measured can add several hundred calories a day
          without changing how the food tastes.
        </p>

        <div className="mt-10">
          <FoodTable rows={rows} />
        </div>

        {/* Genuinely useful reading, not filler for the crawler */}
        <section className="mt-14">
          <h2 className="text-[24px] font-bold sm:text-[30px]">
            What the numbers actually tell you
          </h2>

          <h3 className="mt-8 text-[19px] font-bold">
            The swallow is the dial, not the enemy
          </h3>
          <p className="mt-2.5 text-[15px] leading-relaxed text-[var(--color-ink-soft)]">
            Eba, amala and pounded yam land within about 40 kcal of each other per
            wrap. Swapping between them changes almost nothing; changing the
            <em> size</em> of the wrap changes everything. This is why a good plan
            sizes your starch to your calorie target and leaves the protein and
            vegetables alone.
          </p>

          <h3 className="mt-8 text-[19px] font-bold">
            Oil is the invisible meal
          </h3>
          <p className="mt-2.5 text-[15px] leading-relaxed text-[var(--color-ink-soft)]">
            One tablespoon of groundnut oil is about 120 kcal. Three extra
            tablespoons across a day — poured, not measured — is roughly 360 kcal
            you never tasted separately, which is enough to erase most people&apos;s
            entire deficit. Measuring oil into the pot with a spoon is the single
            highest-value habit on this page.
          </p>

          <h3 className="mt-8 text-[19px] font-bold">
            Best protein per calorie
          </h3>
          <p className="mt-2.5 text-[15px] leading-relaxed text-[var(--color-ink-soft)]">
            If you&apos;re trying to stay full while eating less, these give you the
            most protein for the fewest calories:
          </p>
          <ul className="mt-3 space-y-2">
            {lowestCalorieProtein.map((f) => (
              <li key={f.id} className="flex gap-2.5 text-[15px] text-[var(--color-ink-soft)]">
                <span className="text-[var(--color-green)]">•</span>
                <span>
                  <strong>{f.name}</strong> — {f.proteinG} g protein for {f.kcal} kcal
                  ({f.unit})
                </span>
              </li>
            ))}
          </ul>

          <h3 className="mt-8 text-[19px] font-bold">
            Frying roughly doubles it
          </h3>
          <p className="mt-2.5 text-[15px] leading-relaxed text-[var(--color-ink-soft)]">
            Boiled plantain is about 180 kcal; the same plantain as dodo is closer
            to 350. Grilled chicken breast is about 250 kcal; fried with skin it&apos;s
            nearer 400. Nothing needs banning — but knowing the multiplier lets you
            spend it deliberately.
          </p>
        </section>

        {/* FAQ — mirrors the JSON-LD exactly */}
        <section className="mt-14">
          <h2 className="text-[24px] font-bold sm:text-[30px]">Common questions</h2>
          <div className="mt-6 space-y-3">
            {FAQS.map((f) => (
              <details
                key={f.q}
                className="group rounded-2xl border border-[var(--color-rule)] px-6 py-4 open:bg-[var(--color-cream)]"
              >
                <summary className="cursor-pointer list-none font-semibold [&::-webkit-details-marker]:hidden">
                  <span className="flex items-center justify-between gap-4">
                    <h3 className="inline text-[16px] font-semibold">{f.q}</h3>
                    <span className="shrink-0 text-xl leading-none text-[var(--color-green)] transition-transform group-open:rotate-45">
                      +
                    </span>
                  </span>
                </summary>
                <p className="mt-3 text-[15px] leading-relaxed text-[var(--color-muted)]">
                  {f.a}
                </p>
              </details>
            ))}
          </div>
        </section>

        <section className="mt-14 rounded-2xl bg-grain px-7 py-9 text-center sm:px-10">
          <h2 className="text-[22px] font-bold text-white sm:text-[27px]">
            Knowing the numbers is the easy part
          </h2>
          <p className="mx-auto mt-3 max-w-lg text-[15px] leading-relaxed text-[#bfded0]">
            The hard part is what goes on the plate tonight. Answer nine questions
            and get your own calorie and protein targets free — then a full 7-day
            meal plan built from exactly these foods.
          </p>
          <a
            href="/#start"
            className="mt-7 inline-flex rounded-xl bg-white px-7 py-3.5 font-semibold text-[var(--color-green-dark)] transition-transform hover:-translate-y-0.5"
          >
            See my numbers — free
          </a>
        </section>

        <p className="mt-10 text-[13px] leading-relaxed text-[var(--color-muted)]">
          General nutrition information, not medical advice. Speak to a doctor
          before changing your diet if you are pregnant or breastfeeding, under 18,
          or manage a health condition.
        </p>
      </article>
    </main>
  );
}
