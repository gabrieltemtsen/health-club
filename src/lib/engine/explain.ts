import type { BodyMetrics, Intake, Macros } from "./types";

// ────────────────────────────────────────────────────────────────────────────
// Plain-language explanations of the numbers.
//
// Real users told us the results screen was "too much reading" and that they
// didn't know what BMI was. Both are fair: showing someone "BMI 30.1" and a
// paragraph of prose asks them to do the interpreting.
//
// So this module turns each number into (a) something drawable and (b) one
// short sentence in words a person actually uses. The UI shows the picture
// first and keeps the sentence to a line.
// ────────────────────────────────────────────────────────────────────────────

export interface BmiExplained {
  value: number;
  category: string;
  /** 0–100, where the marker sits on the drawn scale. */
  position: number;
  /** One line, in plain words. */
  plain: string;
  /** Healthy weight range for their height, in kg. */
  healthyRange: [number, number];
  /** Shown behind a "what is this?" tap, for anyone who wants it. */
  whatIsIt: string;
}

// The drawn scale spans BMI 15–40. Beyond that the marker pins to the ends —
// the exact position stops being informative once you're off the chart.
const SCALE_MIN = 15;
const SCALE_MAX = 40;

export function explainBmi(metrics: BodyMetrics, intake: Intake): BmiExplained {
  const { bmi, bmiCategory, healthyWeightRange } = metrics;
  const position = Math.min(
    100,
    Math.max(0, ((bmi - SCALE_MIN) / (SCALE_MAX - SCALE_MIN)) * 100)
  );

  const [low, high] = healthyWeightRange;
  const overBy = Number((intake.weightKg - high).toFixed(1));
  const underBy = Number((low - intake.weightKg).toFixed(1));

  let plain: string;
  if (bmi < 18.5) {
    plain = `You're about ${underBy} kg below the healthy range for your height.`;
  } else if (bmi < 25) {
    plain = `You're in the healthy range for your height. Nice place to start from.`;
  } else if (bmi < 30) {
    plain = `You're about ${overBy} kg above the healthy range for your height.`;
  } else {
    plain = `You're about ${overBy} kg above the healthy range for your height. That's very common, and it's fixable.`;
  }

  return {
    value: bmi,
    category: bmiCategory,
    position,
    plain,
    healthyRange: healthyWeightRange,
    whatIsIt:
      "BMI is just your weight compared to your height. It's a rough guide, not a verdict — it can't tell muscle from fat, so a muscular person can score 'overweight' and be perfectly healthy. Useful as a starting point, not something to take personally.",
  };
}

export interface EnergyExplained {
  /** What their body burns on an average day. */
  burns: number;
  /** What the plan feeds them. */
  eats: number;
  /** Positive = deficit, negative = surplus. */
  gap: number;
  direction: "deficit" | "surplus" | "maintain";
  plain: string;
  whatIsIt: string;
  /** Bar widths as percentages of the larger of the two, for drawing. */
  burnsWidth: number;
  eatsWidth: number;
}

export function explainEnergy(
  metrics: BodyMetrics,
  targets: Macros,
  intake: Intake
): EnergyExplained {
  const burns = metrics.tdee;
  const eats = targets.kcal;
  const gap = burns - eats;
  const max = Math.max(burns, eats);

  const direction: EnergyExplained["direction"] =
    intake.goal === "lose" ? "deficit" : intake.goal === "gain" ? "surplus" : "maintain";

  let plain: string;
  if (direction === "deficit") {
    plain = `Your body burns ${burns.toLocaleString()} a day. Eat ${eats.toLocaleString()} and the ${Math.abs(gap).toLocaleString()} difference comes off you as fat.`;
  } else if (direction === "surplus") {
    plain = `Your body burns ${burns.toLocaleString()} a day. Eat ${eats.toLocaleString()} and the extra ${Math.abs(gap).toLocaleString()} is what builds new muscle.`;
  } else {
    plain = `Your body burns ${burns.toLocaleString()} a day, and that's what you'll eat. Same weight, better shape.`;
  }

  return {
    burns,
    eats,
    gap,
    direction,
    plain,
    whatIsIt:
      "A calorie is just a unit of energy. Your body spends a certain amount every day keeping you alive and moving. Eat less than that and it makes up the difference from your fat stores. Eat more and it stores the extra. That's the whole mechanism — everything else is detail.",
    burnsWidth: Math.round((burns / max) * 100),
    eatsWidth: Math.round((eats / max) * 100),
  };
}

export interface TimelineExplained {
  fromKg: number;
  toKg: number;
  changeKg: number;
  weeks: number;
  targetDate: string;
  perWeek: number;
  plain: string;
}

export function explainTimeline(
  metrics: BodyMetrics,
  intake: Intake
): TimelineExplained | null {
  if (!metrics.estimatedWeeks || !metrics.targetDate) return null;

  const changeKg = Math.abs(metrics.weightToChangeKg);
  const toKg = Number((intake.weightKg - metrics.weightToChangeKg).toFixed(1));
  const perWeek = Number((changeKg / metrics.estimatedWeeks).toFixed(2));
  const losing = metrics.weightToChangeKg > 0;

  return {
    fromKg: intake.weightKg,
    toKg,
    changeKg,
    weeks: metrics.estimatedWeeks,
    targetDate: metrics.targetDate,
    perWeek,
    plain: `About ${perWeek} kg a week — steady enough to keep, fast enough to see.`,
  };
}

export interface PlateExplained {
  proteinG: number;
  carbsG: number;
  fatG: number;
  proteinPct: number;
  carbsPct: number;
  fatPct: number;
  plain: string;
}

/** Macros as a share of calories, for a simple stacked bar. */
export function explainPlate(targets: Macros): PlateExplained {
  const pKcal = targets.proteinG * 4;
  const cKcal = targets.carbsG * 4;
  const fKcal = targets.fatG * 9;
  const total = Math.max(1, pKcal + cKcal + fKcal);

  return {
    proteinG: targets.proteinG,
    carbsG: targets.carbsG,
    fatG: targets.fatG,
    proteinPct: Math.round((pKcal / total) * 100),
    carbsPct: Math.round((cKcal / total) * 100),
    fatPct: Math.round((fKcal / total) * 100),
    plain: `${targets.proteinG} g of protein is the number that matters most — it's what stops you losing muscle along with the fat, and it keeps you full.`,
  };
}

/** One short line for the top of the results. No paragraph. */
export function headline(intake: Intake, targets: Macros, metrics: BodyMetrics) {
  const first = intake.name.split(" ")[0] || "there";

  if (intake.goal === "lose" && metrics.estimatedWeeks) {
    return `${first}, here's your ${Math.abs(metrics.weightToChangeKg)} kg in ${metrics.estimatedWeeks} weeks.`;
  }
  if (intake.goal === "gain") {
    return `${first}, here's how you put on real size.`;
  }
  return `${first}, here are your numbers.`;
}
