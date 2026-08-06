import { publicOrigin } from "./urls";

// ────────────────────────────────────────────────────────────────────────────
// JSON-LD structured data.
//
// This is what gets you an FAQ dropdown and a price in the search result rather
// than a plain blue link. Every claim here has to match what's visible on the
// page — Google treats structured data that contradicts the page as spam, and
// the penalty is worse than having none.
// ────────────────────────────────────────────────────────────────────────────

const brand = () => process.env.NEXT_PUBLIC_BRAND_NAME || "Health Club";

export function organisationSchema() {
  const origin = publicOrigin();
  return {
    "@type": "Organization",
    "@id": `${origin}/#organization`,
    name: brand(),
    url: origin,
    logo: {
      "@type": "ImageObject",
      url: `${origin}/icon.svg`,
      width: 64,
      height: 64,
    },
    description:
      "Personalised meal, training and fasting plans built around Nigerian food.",
    areaServed: { "@type": "Country", name: "Nigeria" },
    knowsAbout: [
      "Nigerian nutrition",
      "weight loss",
      "intermittent fasting",
      "strength training",
    ],
  };
}

export function websiteSchema() {
  const origin = publicOrigin();
  return {
    "@type": "WebSite",
    "@id": `${origin}/#website`,
    url: origin,
    name: brand(),
    inLanguage: "en-NG",
    publisher: { "@id": `${origin}/#organization` },
  };
}

export function productSchema(priceNaira: number, monthlyNaira: number) {
  const origin = publicOrigin();
  return {
    "@type": "Product",
    "@id": `${origin}/#product`,
    name: "Personalised Nigerian meal, workout & fasting plan",
    description:
      "A 14-page PDF with a 7-day meal plan built from Nigerian market food, a " +
      "4-week training plan for your equipment, a fasting schedule matched to " +
      "your health, and a shopping list.",
    brand: { "@type": "Brand", name: brand() },
    category: "Health & Nutrition",
    // Two offers because there are genuinely two products at different prices.
    offers: [
      {
        "@type": "Offer",
        name: "The plan — one-time",
        price: priceNaira.toFixed(2),
        priceCurrency: "NGN",
        availability: "https://schema.org/InStock",
        url: origin,
      },
      {
        "@type": "Offer",
        name: "Coaching — monthly",
        price: monthlyNaira.toFixed(2),
        priceCurrency: "NGN",
        availability: "https://schema.org/InStock",
        url: `${origin}/subscribe`,
        priceSpecification: {
          "@type": "UnitPriceSpecification",
          price: monthlyNaira.toFixed(2),
          priceCurrency: "NGN",
          billingDuration: 1,
          billingIncrement: 1,
          unitCode: "MON",
        },
      },
    ],
    // No aggregateRating: inventing review counts to win stars is both a
    // Google penalty and a lie about customers who don't exist yet.
  };
}

/** Powers the FAQ dropdown in search results. Must mirror the visible page. */
export function faqSchema(faqs: { q: string; a: string }[]) {
  return {
    "@type": "FAQPage",
    mainEntity: faqs.map((f) => ({
      "@type": "Question",
      name: f.q,
      acceptedAnswer: { "@type": "Answer", text: f.a },
    })),
  };
}

export function howToSchema() {
  const origin = publicOrigin();
  return {
    "@type": "HowTo",
    name: "How to get a personalised Nigerian meal plan",
    description:
      "Answer nine questions, see your calorie and protein targets free, then get the full plan as a PDF.",
    totalTime: "PT3M",
    estimatedCost: { "@type": "MonetaryAmount", currency: "NGN", value: "1500" },
    step: [
      {
        "@type": "HowToStep",
        name: "Answer nine questions",
        text: "Your goal, body, activity level, equipment, diet and health. Takes about two minutes and needs no account.",
        url: `${origin}/#start`,
      },
      {
        "@type": "HowToStep",
        name: "See your numbers free",
        text: "Your BMI, daily energy burn, calorie target and protein target, calculated with the Mifflin-St Jeor equation.",
        url: `${origin}/#start`,
      },
      {
        "@type": "HowToStep",
        name: "Get the full plan",
        text: "A 14-page PDF emailed to you with your 7-day meal plan, 4-week training plan, fasting schedule and market list.",
        url: `${origin}/#start`,
      },
    ],
  };
}

/**
 * Wraps a set of schema objects in a single @graph, which is the correct way to
 * express several linked entities on one page.
 */
export function graph(...nodes: object[]) {
  return { "@context": "https://schema.org", "@graph": nodes };
}

/** Serialises safely for embedding in a <script> tag. */
export function jsonLd(data: object): string {
  // `</script>` inside JSON would close the tag early; escaping the slash
  // prevents that without changing the parsed value.
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
