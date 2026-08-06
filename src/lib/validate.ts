import type {
  ActivityLevel,
  Budget,
  DietStyle,
  Experience,
  Goal,
  HealthFlag,
  Intake,
  Pace,
  Sex,
  TrainingPlace,
} from "./engine/types";

// ────────────────────────────────────────────────────────────────────────────
// Input validation. No schema library — the shape is small and fixed, and
// hand-rolling it keeps the serverless bundle lean.
//
// This is a trust boundary: everything here arrives from the browser and is
// fed into a calorie calculation that a person will act on. Reject rather
// than coerce anything that could produce a dangerous target.
// ────────────────────────────────────────────────────────────────────────────

const SEXES: Sex[] = ["male", "female"];
const GOALS: Goal[] = ["lose", "maintain", "gain"];
const PACES: Pace[] = ["gentle", "steady", "fast"];
const ACTIVITIES: ActivityLevel[] = ["sedentary", "light", "moderate", "very", "athlete"];
const PLACES: TrainingPlace[] = ["none", "home", "gym"];
const EXPERIENCES: Experience[] = ["beginner", "intermediate", "advanced"];
const DIETS: DietStyle[] = ["everything", "no-pork", "pescatarian", "vegetarian", "vegan"];
const BUDGETS: Budget[] = ["low", "medium", "high"];
const FLAGS: HealthFlag[] = [
  "pregnant",
  "breastfeeding",
  "diabetes",
  "hypertension",
  "ulcer",
  "eating-disorder-history",
  "thyroid",
  "none",
];

export interface ValidationResult {
  ok: boolean;
  errors: string[];
  intake?: Intake;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i;

export function validateIntake(raw: unknown): ValidationResult {
  const errors: string[] = [];
  const b = (raw ?? {}) as Record<string, unknown>;

  const name = String(b.name ?? "").trim();
  if (name.length < 2) errors.push("Please enter your name.");
  if (name.length > 80) errors.push("That name is too long.");

  const email = String(b.email ?? "").trim().toLowerCase();
  if (!EMAIL_RE.test(email)) errors.push("Please enter a valid email address.");

  const phone = String(b.phone ?? "").trim() || undefined;

  const age = num(b.age);
  if (age === null || age < 13 || age > 90)
    errors.push("Age must be between 13 and 90.");

  const heightCm = num(b.heightCm);
  if (heightCm === null || heightCm < 120 || heightCm > 230)
    errors.push("Height must be between 120 cm and 230 cm.");

  const weightKg = num(b.weightKg);
  if (weightKg === null || weightKg < 30 || weightKg > 300)
    errors.push("Weight must be between 30 kg and 300 kg.");

  let targetWeightKg = num(b.targetWeightKg) ?? undefined;
  if (targetWeightKg !== undefined && (targetWeightKg < 30 || targetWeightKg > 300)) {
    errors.push("Target weight must be between 30 kg and 300 kg.");
    targetWeightKg = undefined;
  }

  const sex = pick(b.sex, SEXES);
  if (!sex) errors.push("Please select your sex (this changes the calorie formula).");

  const goal = pick(b.goal, GOALS);
  if (!goal) errors.push("Please choose a goal.");

  const pace = pick(b.pace, PACES) ?? "steady";
  const activity = pick(b.activity, ACTIVITIES);
  if (!activity) errors.push("Please select your activity level.");

  const trainingPlace = pick(b.trainingPlace, PLACES) ?? "none";
  const experience = pick(b.experience, EXPERIENCES) ?? "beginner";
  const dietStyle = pick(b.dietStyle, DIETS) ?? "everything";
  const budget = pick(b.budget, BUDGETS) ?? "low";

  const daysPerWeek = clampInt(num(b.daysPerWeek) ?? 3, 0, 7);
  const mealsRaw = clampInt(num(b.mealsPerDay) ?? 3, 2, 4) as 2 | 3 | 4;

  const allergies = Array.isArray(b.allergies)
    ? b.allergies.map((a) => String(a).slice(0, 40)).slice(0, 12)
    : [];

  const healthFlags = Array.isArray(b.healthFlags)
    ? (b.healthFlags.map(String).filter((f) => FLAGS.includes(f as HealthFlag)) as HealthFlag[])
    : [];

  const wantsFasting = Boolean(b.wantsFasting);

  // Cross-field sanity: a target that points the wrong way is almost always a
  // typo, and silently honouring it would produce a nonsense plan.
  if (goal === "lose" && targetWeightKg && weightKg && targetWeightKg >= weightKg) {
    errors.push("Your target weight should be lower than your current weight.");
  }
  if (goal === "gain" && targetWeightKg && weightKg && targetWeightKg <= weightKg) {
    errors.push("Your target weight should be higher than your current weight.");
  }

  // Refuse to plan someone below a healthy BMI down further. This is the one
  // place where declining the sale is the right call.
  if (goal === "lose" && weightKg && heightCm) {
    const m = heightCm / 100;
    if (weightKg / (m * m) < 18.5) {
      errors.push(
        "Your BMI is already below the healthy range, so we won't build a weight-loss plan for you. Please speak to a doctor or dietitian — we'd rather turn down the sale than put you at risk."
      );
    }
  }

  if (errors.length > 0) return { ok: false, errors };

  return {
    ok: true,
    errors: [],
    intake: {
      name,
      email,
      phone,
      sex: sex!,
      age: age!,
      heightCm: heightCm!,
      weightKg: weightKg!,
      targetWeightKg,
      goal: goal!,
      pace,
      activity: activity!,
      trainingPlace,
      daysPerWeek,
      experience,
      dietStyle,
      allergies,
      budget,
      mealsPerDay: mealsRaw,
      wantsFasting,
      healthFlags: healthFlags.length ? healthFlags : ["none"],
    },
  };
}

function num(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function pick<T extends string>(v: unknown, allowed: T[]): T | undefined {
  const s = String(v ?? "");
  return allowed.includes(s as T) ? (s as T) : undefined;
}

function clampInt(n: number, min: number, max: number) {
  return Math.min(max, Math.max(min, Math.round(n)));
}
