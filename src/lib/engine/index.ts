import {
  explainBmi,
  explainEnergy,
  explainPlate,
  explainTimeline,
  headline,
  type BmiExplained,
  type EnergyExplained,
  type PlateExplained,
  type TimelineExplained,
} from "./explain";
import { generateFasting } from "./fasting";
import { buildGroceryList, generateWeek } from "./meals";
import { computeMetrics, computeTargets } from "./nutrition";
import { generateWorkout } from "./workouts";
import type { BodyMetrics, DayPlan, Intake, Macros, Plan } from "./types";

export * from "./types";
export * from "./explain";
export { computeMetrics, computeTargets } from "./nutrition";

/**
 * The free teaser shown before the paywall.
 *
 * Everything here is designed to be *drawn* rather than read. Real users found
 * the old prose-heavy version hard going and didn't know what BMI meant, so
 * each figure now arrives with a position on a scale and one plain sentence.
 */
export interface Preview {
  metrics: BodyMetrics;
  targets: Macros;
  headline: string;
  /** One short line, not a paragraph. */
  summary: string;
  bmi: BmiExplained;
  energy: EnergyExplained;
  timeline: TimelineExplained | null;
  plate: PlateExplained;
  sampleDay: { slot: string; summary: string }[];
  fastingProtocol: string;
  fastingWindow: string;
  workoutSplit: string;
  trainingDays: number;
}

export function buildPreview(intake: Intake): Preview {
  const metrics = computeMetrics(intake);
  const targets = computeTargets(intake, metrics);
  const week = generateWeek(intake, targets);
  const fasting = generateFasting(intake);
  const workout = generateWorkout(intake);

  const day = week[0];

  return {
    metrics,
    targets,
    headline: headline(intake, targets, metrics),
    summary: summaryFor(intake, metrics, targets),
    bmi: explainBmi(metrics, intake),
    energy: explainEnergy(metrics, targets, intake),
    timeline: explainTimeline(metrics, intake),
    plate: explainPlate(targets),
    // Deliberately blurred detail: slot names and calories, not the actual
    // foods or portions. Enough to prove the plan is real, not enough to use.
    sampleDay: day.meals.map((m) => ({
      slot: m.slot,
      summary: `${m.kcal} kcal · ${m.proteinG} g protein`,
    })),
    fastingProtocol: fasting.protocol,
    fastingWindow: fasting.window,
    workoutSplit: workout.split,
    trainingDays: workout.daysPerWeek,
  };
}

/** Two short sentences maximum. The visuals carry the explaining. */
function summaryFor(intake: Intake, m: BodyMetrics, t: Macros): string {
  if (intake.goal === "lose") {
    return `No food is banned and nothing is imported — your plan is built from jollof, beans, eba and efo riro, just measured properly.`;
  }
  if (intake.goal === "gain") {
    return `Built from Nigerian food you already eat, in the amounts that actually add size.`;
  }
  return `Built from Nigerian food you already eat, at the amount that holds your weight steady.`;
}

export function buildPlan(intake: Intake, id: string): Plan {
  const metrics = computeMetrics(intake);
  const targets = computeTargets(intake, metrics);
  const week = generateWeek(intake, targets);
  const workout = generateWorkout(intake);
  const fasting = generateFasting(intake);

  return {
    id,
    createdAt: new Date().toISOString(),
    intake,
    metrics,
    targets,
    strategy: strategyFor(intake, metrics, targets),
    week,
    proteinGap: proteinGapFor(intake, week, targets),
    workout,
    fasting,
    groceryList: buildGroceryList(week),
    habits: habitsFor(intake),
    tracking: trackingFor(intake),
    faq: faqFor(intake),
    disclaimers: DISCLAIMERS,
  };
}

// ── Narrative copy ──────────────────────────────────────────────────────────


function strategyFor(intake: Intake, m: BodyMetrics, t: Macros) {
  const gap = m.tdee - t.kcal;
  const parts: string[] = [];

  if (intake.goal === "lose") {
    parts.push(
      `Your body burns roughly ${m.tdee} kcal on an average day. We're feeding it ${t.kcal}, a shortfall of about ${gap} kcal — small enough that you keep your muscle, your energy and your sanity, large enough to move the scale about ${(
        (gap * 7) /
        7700
      ).toFixed(2)} kg a week.`
    );
    parts.push(
      `Protein is set high at ${t.proteinG} g. In a deficit protein is what decides whether the weight you lose is fat or muscle, and it is the macronutrient that keeps you full for the fewest calories.`
    );
  } else if (intake.goal === "gain") {
    parts.push(
      `Your body burns roughly ${m.tdee} kcal a day. We're feeding it ${t.kcal} — a surplus of about ${t.kcal - m.tdee} kcal. Deliberately modest: past this point you gain fat faster than muscle, and there is no shortcut around that.`
    );
    parts.push(
      `${t.proteinG} g of protein a day gives your body the raw material. The training tells it what to build. Neither works without the other.`
    );
  } else {
    parts.push(
      `${t.kcal} kcal is your maintenance. The goal here is recomposition — training hard, eating ${t.proteinG} g of protein, and letting your body trade fat for muscle at the same weight.`
    );
  }

  parts.push(
    `The meals below are built from food you can buy at any Nigerian market. Nothing imported, nothing you have to explain to your family.`
  );

  return parts.join(" ");
}

/**
 * Some combinations — vegetarian on a tight budget especially — simply cannot
 * reach 2 g/kg from whole food available in a Nigerian market. Rather than
 * quietly printing a target the meals don't meet, or silently lowering the
 * target, the plan states the gap and says how to close it.
 */
function proteinGapFor(intake: Intake, week: DayPlan[], targets: Macros) {
  const averageG = Math.round(
    week.reduce((s, d) => s + d.totals.proteinG, 0) / week.length
  );
  if (averageG >= targets.proteinG * 0.9) return undefined;

  const shortfall = targets.proteinG - averageG;
  const advice: string[] = [
    `The meals above average about ${averageG} g of protein a day, which is roughly ${shortfall} g short of your ${targets.proteinG} g target. That is a limit of the food itself, not a mistake — here is how to close it.`,
  ];

  if (intake.dietStyle === "vegan") {
    advice.push(
      "Add 40 g of dry soya chunks to any meal — about 20 g of protein for very little money and almost no extra calories.",
      "A pea or soy protein shake covers 20–25 g in one go. One scoop a day closes most of this gap on its own.",
      "Increase the beans portion at one meal by half a cup: roughly 8 g more protein."
    );
  } else if (intake.dietStyle === "vegetarian") {
    advice.push(
      "Add two boiled eggs to breakfast: 13 g of protein for 155 kcal, and the cheapest fix available.",
      "A pot of plain Greek yoghurt as a snack adds 17 g for 100 kcal.",
      "40 g of dry soya chunks in your stew adds about 20 g."
    );
  } else {
    advice.push(
      "Add two boiled eggs to any meal: 13 g for 155 kcal.",
      "Swap one starch portion for an extra 100 g of grilled chicken or fish.",
      "A whey shake covers 20–25 g in one go if you're short at the end of the day."
    );
  }

  advice.push(
    "If none of that is practical, don't lose sleep over it. Getting close to the target consistently beats hitting it exactly twice a week."
  );

  return { averageG, targetG: targets.proteinG, advice };
}

function habitsFor(intake: Intake): string[] {
  const base = [
    "Drink a full glass of water before every meal. It costs nothing and reliably cuts intake.",
    "Eat the vegetables on your plate first, the protein second, the swallow or rice last.",
    "Weigh yourself once a week, same day, same time, first thing in the morning after the toilet and before food. Daily weighing measures water, not fat.",
    "Sleep 7–8 hours. Under-slept people eat roughly 300 kcal more the next day without noticing.",
    "Cook the week's protein on Sunday. The plan fails on Wednesday evenings when there's nothing ready and buka is 3 minutes away.",
    "Measure oil with a spoon, never by pouring. Two extra tablespoons a day is 240 kcal — enough to erase the entire deficit.",
  ];

  if (intake.goal === "lose") {
    base.push(
      "Walk 7,000–10,000 steps a day. Over a week this burns more than your gym sessions do.",
      "Drink your calories only if you planned them. One bottle of soft drink is 150 kcal and leaves you no fuller than water."
    );
  }
  if (intake.goal === "gain") {
    base.push(
      "If you can't finish the food, drink some of it. Milk, peanut butter and oats in a blender is 600 easy calories.",
      "Never skip a meal. On a gaining plan a missed meal is a lost day — you cannot make it up tomorrow."
    );
  }
  return base;
}

function trackingFor(intake: Intake): string[] {
  return [
    "Weight — once a week, same conditions. Judge the 4-week trend line, not any single number.",
    "Waist — measure at the belly button, first thing in the morning, once a week. When the scale stalls this usually keeps moving, and it is the better health marker anyway.",
    "Photos — front, side, back, same spot, same light, first of every month. You will not notice the change day to day. You will absolutely notice it in the photos.",
    intake.goal === "gain"
      ? "Strength — log every set. If the weight on the bar isn't climbing over a month, you are not eating enough."
      : "Strength — log every set. Keeping your lifts while the scale falls is proof you're losing fat, not muscle.",
    "Energy and sleep — a one-to-five score each morning. If it trends down for a week, you're pushing too hard. Eat at maintenance for a few days.",
  ];
}

function faqFor(intake: Intake) {
  const faq = [
    {
      q: "Do I have to eat exactly these meals?",
      a: "No. Swap any meal for another day's meal in this plan — they're built to the same calorie target. Or swap like for like: any protein for another protein, any swallow for another swallow at the same portion. The structure matters, the specific dish doesn't.",
    },
    {
      q: "What happens when I eat out or there's an owambe?",
      a: "Eat, enjoy it, and go back to the plan at the next meal. One large meal is roughly 1,000 kcal over — about a third of a day's surplus, which the rest of the week absorbs easily. What derails people isn't the party; it's writing off the following four days because of it.",
    },
    {
      q: "Is it normal for the scale not to move some weeks?",
      a: "Yes, and it will happen to you. Body water swings by 1–2 kg from salt, sleep, stress and your cycle — enough to hide a real week of fat loss completely. This is exactly why you judge the four-week trend, not any single weigh-in.",
    },
    {
      q: "Can I drink alcohol?",
      a: "It fits if you budget it, but be honest about the maths: a bottle of beer is about 150 kcal, a shot of spirit about 100, and neither fills you up at all. Two or three bottles is a meal's worth of calories that leaves you hungry.",
    },
    {
      q: "Should I take supplements?",
      a: "Almost certainly not, beyond possibly a vitamin D and a whey protein if you struggle to hit your protein target from food. Fat burners, detox teas and slimming pills do not work; some of what's sold in Nigerian markets is actively unsafe. Save the money for food.",
    },
  ];

  if (intake.goal === "lose") {
    faq.push({
      q: "Why is my calorie target not lower? I want faster results.",
      a: "Because deficits deeper than about 25% below maintenance cost you muscle, tank your energy, and — the part nobody mentions — almost nobody sticks to them past three weeks. The rate in this plan is the fastest one you'll still be following in three months.",
    });
  }
  if (intake.goal === "gain") {
    faq.push({
      q: "Why am I not gaining faster?",
      a: "Muscle is built slowly — realistically 0.25–0.5 kg a month for a beginner, less after that. Eating more than this plan prescribes doesn't speed muscle up; it just adds fat. If the scale hasn't moved in two weeks, add 150 kcal and reassess.",
    });
  }

  return faq;
}

const DISCLAIMERS = [
  "This plan is general nutrition and exercise information, not medical advice, and it has not been reviewed by a doctor who knows your history.",
  "Speak to a doctor before starting if you are pregnant or breastfeeding, are under 18, have diabetes, heart, kidney or liver disease, high blood pressure, a thyroid condition, or take any prescription medication — particularly medication timed around meals.",
  "If you have any history of disordered eating, please work with a professional rather than following a calorie target from a PDF.",
  "Stop and seek medical advice if you experience chest pain, dizziness, fainting, or unusual shortness of breath during exercise.",
  "Calorie and macronutrient figures for foods are planning estimates drawn from published food composition data. Real portions vary. Consistency over months matters far more than precision on any given day.",
];
