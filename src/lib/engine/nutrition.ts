import type {
  ActivityLevel,
  BodyMetrics,
  Goal,
  Intake,
  Macros,
  Pace,
  Sex,
} from "./types";

// ────────────────────────────────────────────────────────────────────────────
// The maths. Every constant here is sourced from published guidance rather
// than invented, because this is the part of the product a user could actually
// be harmed by if it were wrong.
// ────────────────────────────────────────────────────────────────────────────

/**
 * Mifflin-St Jeor. The most accurate of the common predictive BMR equations
 * for non-athletic adults (Frankenfield et al., J Am Diet Assoc 2005).
 */
export function bmr(sex: Sex, weightKg: number, heightCm: number, age: number) {
  const base = 10 * weightKg + 6.25 * heightCm - 5 * age;
  return Math.round(sex === "male" ? base + 5 : base - 161);
}

const ACTIVITY_FACTOR: Record<ActivityLevel, number> = {
  sedentary: 1.2, // desk job, little/no deliberate exercise
  light: 1.375, // light exercise 1–3 days/week
  moderate: 1.55, // moderate exercise 3–5 days/week
  very: 1.725, // hard exercise 6–7 days/week
  athlete: 1.9, // physical job or two-a-day training
};

export function tdee(basal: number, activity: ActivityLevel) {
  return Math.round(basal * ACTIVITY_FACTOR[activity]);
}

/** ~7,700 kcal of energy per kg of body mass. */
const KCAL_PER_KG = 7700;

/** Target rate of change in kg/week. */
const PACE_KG_PER_WEEK: Record<Goal, Record<Pace, number>> = {
  lose: { gentle: 0.25, steady: 0.5, fast: 0.75 },
  maintain: { gentle: 0, steady: 0, fast: 0 },
  gain: { gentle: 0.125, steady: 0.25, fast: 0.375 },
};

/**
 * Hard floors. Going below these without medical supervision risks
 * micronutrient deficiency and muscle loss.
 */
const KCAL_FLOOR: Record<Sex, number> = { female: 1200, male: 1500 };

export function bmi(weightKg: number, heightCm: number) {
  const m = heightCm / 100;
  return Number((weightKg / (m * m)).toFixed(1));
}

export function bmiCategory(value: number) {
  if (value < 18.5) return "Underweight";
  if (value < 25) return "Healthy weight";
  if (value < 30) return "Overweight";
  if (value < 35) return "Obese (class I)";
  if (value < 40) return "Obese (class II)";
  return "Obese (class III)";
}

export function healthyWeightRange(heightCm: number): [number, number] {
  const m = heightCm / 100;
  return [
    Number((18.5 * m * m).toFixed(1)),
    Number((24.9 * m * m).toFixed(1)),
  ];
}

/**
 * Protein is prescribed against a *reference* weight, not raw scale weight.
 * Someone at 140 kg does not need 300 g of protein a day — dosing on total
 * mass over-prescribes badly at high body fat. We cap the reference at 15%
 * above the top of the healthy range, which approximates lean body mass
 * without asking the user for a body-fat number they don't have.
 */
function referenceWeight(weightKg: number, heightCm: number) {
  const cap = healthyWeightRange(heightCm)[1] * 1.15;
  return Math.min(weightKg, cap);
}

export function computeMetrics(intake: Intake): BodyMetrics {
  const { sex, age, heightCm, weightKg, goal, pace } = intake;

  const basal = bmr(sex, weightKg, heightCm, age);
  const maintenance = tdee(basal, intake.activity);
  const bmiValue = bmi(weightKg, heightCm);
  const range = healthyWeightRange(heightCm);

  // Where are they trying to get to? If they didn't say, aim for the middle
  // of the healthy BMI range (for loss) or +8% body mass (for gain).
  let target = intake.targetWeightKg;
  if (!target) {
    if (goal === "lose") target = Number(((range[0] + range[1]) / 2).toFixed(1));
    else if (goal === "gain") target = Number((weightKg * 1.08).toFixed(1));
    else target = weightKg;
  }

  const delta = Number((weightKg - target).toFixed(1)); // + = lose, − = gain
  const perWeek = PACE_KG_PER_WEEK[goal][pace];
  const estimatedWeeks =
    goal === "maintain" || perWeek === 0 || Math.abs(delta) < 0.5
      ? null
      : Math.max(1, Math.ceil(Math.abs(delta) / perWeek));

  let targetDate: string | null = null;
  if (estimatedWeeks) {
    const d = new Date();
    d.setDate(d.getDate() + estimatedWeeks * 7);
    targetDate = d.toLocaleDateString("en-GB", {
      day: "numeric",
      month: "long",
      year: "numeric",
    });
  }

  const ref = referenceWeight(weightKg, heightCm);

  return {
    bmi: bmiValue,
    bmiCategory: bmiCategory(bmiValue),
    bmr: basal,
    tdee: maintenance,
    healthyWeightRange: range,
    weightToChangeKg: delta,
    estimatedWeeks,
    targetDate,
    // 35 ml per kg of body weight, the standard clinical estimate. Nudged up
    // for a hot climate and for anyone training.
    waterLitres: Number(Math.min(4.5, (weightKg * 35) / 1000 + 0.5).toFixed(1)),
    idealProteinG: Math.round(ref * 1.8),
  };
}

export function computeTargets(intake: Intake, metrics: BodyMetrics): Macros {
  const { goal, pace, sex, weightKg, heightCm } = intake;
  const maintenance = metrics.tdee;

  const perWeek = PACE_KG_PER_WEEK[goal][pace];
  const dailyDelta = Math.round((perWeek * KCAL_PER_KG) / 7);

  let kcal: number;
  if (goal === "lose") {
    kcal = maintenance - dailyDelta;
    // Never cut more than 25% below maintenance — deeper cuts reliably
    // cost lean mass and tank adherence.
    kcal = Math.max(kcal, Math.round(maintenance * 0.75));
    kcal = Math.max(kcal, KCAL_FLOOR[sex]);
  } else if (goal === "gain") {
    kcal = maintenance + dailyDelta;
    // Cap the surplus at 20%: past that you're mostly adding fat.
    kcal = Math.min(kcal, Math.round(maintenance * 1.2));
  } else {
    kcal = maintenance;
  }

  kcal = Math.round(kcal / 10) * 10;

  const ref = referenceWeight(weightKg, heightCm);

  // Protein: 1.6–2.2 g/kg spans the range where resistance-trained adults stop
  // seeing added benefit (Morton et al., Br J Sports Med 2018). Highest in a
  // deficit, where protein protects lean mass and blunts hunger.
  const proteinPerKg = goal === "lose" ? 2.2 : goal === "gain" ? 1.8 : 1.6;
  const proteinG = Math.round(ref * proteinPerKg);

  // Fat: 0.8 g/kg, floored at 20% of calories to protect hormone production
  // and fat-soluble vitamin absorption.
  const fatG = Math.max(
    Math.round(ref * 0.8),
    Math.round((kcal * 0.2) / 9)
  );

  // Carbs take the remainder — they're the training fuel and the lever that
  // makes the plan liveable on a Nigerian plate.
  const carbsG = Math.max(
    50,
    Math.round((kcal - proteinG * 4 - fatG * 9) / 4)
  );

  return { kcal, proteinG, carbsG, fatG };
}

/** How calories are spread across the day, by number of meals. */
export function mealSplit(mealsPerDay: number): number[] {
  if (mealsPerDay === 2) return [0.45, 0.55];
  if (mealsPerDay === 3) return [0.3, 0.4, 0.3];
  return [0.27, 0.35, 0.28, 0.1];
}

export function slotNames(mealsPerDay: number): { slot: string; time: string }[] {
  if (mealsPerDay === 2)
    return [
      { slot: "Main meal 1", time: "12:00 – 1:00pm" },
      { slot: "Main meal 2", time: "6:00 – 7:30pm" },
    ];
  if (mealsPerDay === 3)
    return [
      { slot: "Breakfast", time: "7:00 – 8:30am" },
      { slot: "Lunch", time: "1:00 – 2:00pm" },
      { slot: "Dinner", time: "6:30 – 8:00pm" },
    ];
  return [
    { slot: "Breakfast", time: "7:00 – 8:30am" },
    { slot: "Lunch", time: "1:00 – 2:00pm" },
    { slot: "Dinner", time: "6:30 – 8:00pm" },
    { slot: "Snack", time: "Between meals" },
  ];
}
