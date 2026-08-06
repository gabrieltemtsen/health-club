import type { FastingPlan, HealthFlag, Intake } from "./types";

// ────────────────────────────────────────────────────────────────────────────
// Fasting protocol selection.
//
// The evidence: alternate-day fasting, 5:2 and time-restricted eating all
// produce meaningful weight loss (roughly 1–13% of body weight over 2–52
// weeks), and are broadly comparable to plain calorie restriction rather than
// magically better. A 2025 head-to-head found 5:2 and 16:8 similarly effective.
//
// So the honest framing, which this plan uses: fasting is a *tool for eating
// less without counting*, not a metabolic cheat code. We pick the gentlest
// protocol that fits the person's life, and we refuse to prescribe it at all
// where it's contraindicated.
// ────────────────────────────────────────────────────────────────────────────

const HARD_CONTRAINDICATIONS: HealthFlag[] = [
  "pregnant",
  "breastfeeding",
  "eating-disorder-history",
];

const NEEDS_DOCTOR: HealthFlag[] = ["diabetes", "ulcer", "thyroid", "hypertension"];

export function generateFasting(intake: Intake): FastingPlan {
  const flags = intake.healthFlags.filter((f) => f !== "none");
  const blocked = flags.filter((f) => HARD_CONTRAINDICATIONS.includes(f));
  const caution = flags.filter((f) => NEEDS_DOCTOR.includes(f));

  const reasonLabels: Record<string, string> = {
    pregnant: "you are pregnant",
    breastfeeding: "you are breastfeeding",
    "eating-disorder-history": "you told us you have a history of disordered eating",
    diabetes: "you have diabetes",
    ulcer: "you have an ulcer",
    thyroid: "you have a thyroid condition",
    hypertension: "you have high blood pressure",
  };

  // Absolute no.
  if (blocked.length > 0 || intake.age < 18) {
    const why =
      intake.age < 18
        ? "you are under 18"
        : blocked.map((b) => reasonLabels[b]).join(" and ");
    return {
      recommended: false,
      protocol: "No fasting — not appropriate for you right now",
      window: "Eat at regular intervals through the day",
      schedule: [
        "Eat every 3–4 hours. Do not skip breakfast.",
        "Hit your protein target at each meal.",
        "Your calorie target already creates the change you want. Fasting adds risk here without adding benefit.",
      ],
      rampUp: [],
      rules: [
        "Three to four structured meals a day.",
        "Never go more than 5 waking hours without eating.",
        "If you feel dizzy, shaky or unusually cold, eat — and speak to your doctor.",
      ],
      breakFastWith: "n/a",
      warnings: [
        `We have deliberately left fasting out of your plan because ${why}. This is not a limitation of the plan — it is the correct clinical call.`,
        "Please speak to a doctor or a registered dietitian before starting any restrictive eating pattern.",
      ],
    };
  }

  // They didn't ask for it, and they're gaining weight — fasting works against them.
  if (!intake.wantsFasting || intake.goal === "gain") {
    return {
      recommended: false,
      protocol:
        intake.goal === "gain"
          ? "No fasting — it works against a weight-gain goal"
          : "No fasting — not part of your plan",
      window: "Regular meals across the day",
      schedule:
        intake.goal === "gain"
          ? [
              "Eat every 3 hours while awake — 4 to 5 feeds a day.",
              "Never skip a meal. A missed meal on a gaining plan is a lost day.",
              "Add a shake or a peanut-butter sandwich if solid food is hard to finish.",
            ]
          : [
              "Three to four meals a day, spaced evenly.",
              "Protein at every meal.",
            ],
      rampUp: [],
      rules: [
        "Consistency beats timing. When you eat matters far less than what and how much.",
      ],
      breakFastWith: "n/a",
      warnings: [],
    };
  }

  // Choose the protocol. Beginners ramp; experienced fasters can go straight in.
  const experienced = intake.experience !== "beginner";
  const aggressive = intake.pace === "fast" && experienced;

  if (aggressive) {
    return {
      recommended: true,
      protocol: "5:2 — two low-calorie days a week",
      window: "Normal eating 5 days; ~600 kcal on 2 non-consecutive days",
      // 5:2 has no daily window, so nothing to put on a calendar each day.
      schedule: [
        "Monday & Thursday are your low days (pick any two that aren't back to back).",
        "On a low day: one meal of ~600 kcal, built almost entirely from protein and vegetables. Pepper soup, grilled fish and a large salad is the template.",
        "On the other five days: eat your normal calorie target from this plan. Not more.",
        "Train on your normal days, not your low days, wherever the schedule allows.",
      ],
      rampUp: [
        "Week 1 — Run one low day only. Get through it, note how you feel.",
        "Week 2 — Two low days, but set them at 800 kcal.",
        "Week 3 onward — Two full low days at 600 kcal.",
      ],
      rules: [
        "Water, black coffee, plain tea and zobo without sugar are free all day.",
        "Do not 'make up' for a low day by overeating the next day. That single habit cancels the entire protocol.",
        "If a low day lands on a family occasion, move it. Fasting bends around your life, not the other way round.",
      ],
      breakFastWith:
        "Protein first — eggs, fish or beans — then vegetables, then your starch. It blunts the rebound hunger that makes people binge.",
      warnings: buildWarnings(caution, reasonLabels),
    };
  }

  if (experienced) {
    return {
      recommended: true,
      protocol: "16:8 — daily time-restricted eating",
      window: "Eat between 12:00pm and 8:00pm. Fast the other 16 hours.",
      windowStartHour: 12,
      windowEndHour: 20,
      schedule: [
        "12:00pm — First meal. Make it the biggest and highest in protein.",
        "4:00pm — Second meal or a substantial snack.",
        "7:30pm — Last meal. Kitchen closes at 8:00pm.",
        "8:00pm – 12:00pm next day — Water, black coffee, unsweetened tea and zobo only.",
      ],
      rampUp: [
        "Week 1 — 14:10 (eat 10am–8pm). Let your body adjust.",
        "Week 2 onward — 16:8 (eat 12pm–8pm).",
      ],
      rules: [
        "The window can move. If you train early, eat 10am–6pm instead. What matters is that it's the same window most days.",
        "Fasting does not license overeating in the window. Your calorie target still governs.",
        "Protein at every meal in the window — you have fewer meals to hit the same target.",
        "Sleep is part of the fast. Going to bed at 11pm makes a 16-hour fast almost effortless.",
      ],
      breakFastWith:
        "Break with protein and vegetables, not with bread or a sugary drink. A big first meal of rice on an empty stomach is what makes people crash at 3pm.",
      warnings: buildWarnings(caution, reasonLabels),
    };
  }

  // Beginner — gentle, ramped.
  return {
    recommended: true,
    protocol: "12:12 building to 16:8 — beginner ramp",
    window: "Start with a 12-hour eating window and narrow it by an hour a week",
    // Starts at 12:12 (8am-8pm). The ramp narrows it later; the calendar
    // reflects where they begin, not where they end up.
    windowStartHour: 8,
    windowEndHour: 20,
    schedule: [
      "Weeks 1–2 — 12:12. Eat between 8:00am and 8:00pm. For most people this only means cutting out late-night eating.",
      "Weeks 3–4 — 14:10. Eat between 10:00am and 8:00pm.",
      "Weeks 5–6 — 16:8. Eat between 12:00pm and 8:00pm.",
      "Stop at whichever step feels sustainable. 14:10 you keep forever beats 16:8 you quit in a fortnight.",
    ],
    rampUp: [
      "The single highest-value change is closing the kitchen after 8:00pm. Do that first and change nothing else for a week.",
    ],
    rules: [
      "Water, black coffee, plain tea and unsweetened zobo are allowed during the fast.",
      "Hunger in the first week comes in waves and passes in about 20 minutes. Drink water and wait it out.",
      "If you are genuinely lightheaded rather than just hungry, eat. This is not a test of will.",
      "Your calorie target still applies inside the window. Fasting is a tool for eating less, not a licence to eat anything.",
    ],
    breakFastWith:
      "Protein and vegetables first, starch second. Eggs and a salad, or beans and steamed vegetables, before the yam.",
    warnings: buildWarnings(caution, reasonLabels),
  };
}

function buildWarnings(
  caution: HealthFlag[],
  labels: Record<string, string>
): string[] {
  const base = [
    "Fasting is not magic. In head-to-head trials it produces about the same weight loss as simply eating fewer calories — it works because it makes eating less easier to do, not because of the clock itself.",
    "Stop and eat if you feel faint, confused, or your heart is racing.",
  ];
  if (caution.length > 0) {
    base.unshift(
      `Because ${caution
        .map((c) => labels[c])
        .join(" and ")}, please clear this fasting schedule with your doctor before you start — especially if you take medication that is timed around meals.`
    );
  }
  return base;
}
