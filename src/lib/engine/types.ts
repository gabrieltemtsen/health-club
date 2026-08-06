// ────────────────────────────────────────────────────────────────────────────
// Domain types for the plan engine.
// Everything the user tells us lives in `Intake`. Everything we give back
// lives in `Plan`. The engine is a pure function between the two, which makes
// it trivial to unit-test and impossible for a UI bug to corrupt someone's
// calorie target.
// ────────────────────────────────────────────────────────────────────────────

export type Sex = "male" | "female";

export type Goal = "lose" | "maintain" | "gain";

export type ActivityLevel =
  | "sedentary"
  | "light"
  | "moderate"
  | "very"
  | "athlete";

export type Pace = "gentle" | "steady" | "fast";

export type TrainingPlace = "none" | "home" | "gym";

export type Experience = "beginner" | "intermediate" | "advanced";

export type DietStyle =
  | "everything"
  | "no-pork"
  | "pescatarian"
  | "vegetarian"
  | "vegan";

export type Budget = "low" | "medium" | "high";

/** Things that make aggressive dieting or fasting a bad idea. */
export type HealthFlag =
  | "pregnant"
  | "breastfeeding"
  | "diabetes"
  | "hypertension"
  | "ulcer"
  | "eating-disorder-history"
  | "thyroid"
  | "none";

export interface Intake {
  name: string;
  email: string;
  phone?: string;

  sex: Sex;
  age: number; // years
  heightCm: number;
  weightKg: number;
  targetWeightKg?: number;

  goal: Goal;
  pace: Pace;
  activity: ActivityLevel;

  trainingPlace: TrainingPlace;
  daysPerWeek: number; // 0–7
  experience: Experience;

  dietStyle: DietStyle;
  allergies: string[]; // free-text tags, matched against food.tags
  budget: Budget;
  mealsPerDay: 2 | 3 | 4;

  wantsFasting: boolean;
  healthFlags: HealthFlag[];
}

// ── Outputs ────────────────────────────────────────────────────────────────

export interface Macros {
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
}

export interface BodyMetrics {
  bmi: number;
  bmiCategory: string;
  bmr: number;
  tdee: number;
  healthyWeightRange: [number, number];
  /** Positive = to lose, negative = to gain. kg. */
  weightToChangeKg: number;
  estimatedWeeks: number | null;
  targetDate: string | null;
  waterLitres: number;
  idealProteinG: number;
}

export interface FoodPortion {
  food: string;
  portion: string;
  kcal: number;
  proteinG: number;
}

export interface MealSlot {
  slot: string; // "Breakfast", "Lunch", …
  time: string; // "7:00 – 8:00am"
  items: FoodPortion[];
  kcal: number;
  proteinG: number;
  note?: string;
}

export interface DayPlan {
  day: string; // "Day 1 — Monday"
  meals: MealSlot[];
  totals: Macros;
}

export interface WorkoutExercise {
  name: string;
  sets: string; // "3 × 8–12"
  rest: string; // "60–90s"
  cue: string;
}

export interface WorkoutDay {
  day: string;
  focus: string;
  warmup: string;
  exercises: WorkoutExercise[];
  finisher?: string;
  durationMin: number;
}

export interface WorkoutPlan {
  split: string;
  daysPerWeek: number;
  place: TrainingPlace;
  progression: string;
  days: WorkoutDay[];
  weeklyProgression: string[]; // week 1..4 notes
  restDayGuidance: string;
}

export interface FastingPlan {
  recommended: boolean;
  protocol: string;
  window: string;
  /**
   * The eating window in 24h local hours, for calendar export.
   * Kept as numbers rather than parsed back out of `window` prose — a regex
   * over human copy is exactly the kind of thing that breaks silently when
   * someone rewords a sentence.
   */
  windowStartHour?: number;
  windowEndHour?: number;
  schedule: string[];
  rampUp: string[];
  rules: string[];
  breakFastWith: string;
  warnings: string[];
}

export interface Plan {
  id: string;
  createdAt: string;
  intake: Intake;
  metrics: BodyMetrics;
  targets: Macros;
  strategy: string;
  week: DayPlan[];
  /**
   * Set when the week's meals can't reach the protein target from the food the
   * user's diet and budget allow. Honest disclosure beats a plan that quietly
   * under-delivers by 30%.
   */
  proteinGap?: { averageG: number; targetG: number; advice: string[] };
  workout: WorkoutPlan;
  fasting: FastingPlan;
  groceryList: { category: string; items: string[] }[];
  habits: string[];
  tracking: string[];
  faq: { q: string; a: string }[];
  disclaimers: string[];
}
