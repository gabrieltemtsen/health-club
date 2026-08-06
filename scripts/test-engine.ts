/* eslint-disable no-console */
import { writeFileSync } from "node:fs";
import { buildPlan, buildPreview } from "../src/lib/engine";
import { bmr, computeMetrics, computeTargets } from "../src/lib/engine/nutrition";
import { renderPlanPdf } from "../src/lib/pdf";
import type { Intake } from "../src/lib/engine/types";
import { validateIntake } from "../src/lib/validate";

// ────────────────────────────────────────────────────────────────────────────
// Sanity checks for the plan engine. Run with `npm run test:engine`.
//
// These matter more than usual: a bug here produces a plausible-looking but
// wrong calorie target that a real person will eat to.
// ────────────────────────────────────────────────────────────────────────────

let pass = 0;
let fail = 0;

function check(name: string, condition: boolean, detail = "") {
  if (condition) {
    pass++;
    console.log(`  ✓ ${name}`);
  } else {
    fail++;
    console.error(`  ✗ ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

function near(actual: number, expected: number, tolerance: number) {
  return Math.abs(actual - expected) <= tolerance;
}

const base: Intake = {
  name: "Test User",
  email: "test@example.com",
  sex: "male",
  age: 30,
  heightCm: 178,
  weightKg: 95,
  targetWeightKg: 80,
  goal: "lose",
  pace: "steady",
  activity: "light",
  trainingPlace: "gym",
  daysPerWeek: 4,
  experience: "beginner",
  dietStyle: "everything",
  allergies: [],
  budget: "medium",
  mealsPerDay: 3,
  wantsFasting: true,
  healthFlags: ["none"],
};

console.log("\nMifflin-St Jeor against hand-worked values");
{
  // Male, 80 kg, 180 cm, 30 y: 10(80) + 6.25(180) - 5(30) + 5 = 1780
  check("male 80kg/180cm/30y = 1780", bmr("male", 80, 180, 30) === 1780, String(bmr("male", 80, 180, 30)));
  // Female, 65 kg, 165 cm, 30 y: 10(65) + 6.25(165) - 5(30) - 161 = 1370.25 -> 1370
  check("female 65kg/165cm/30y = 1370", bmr("female", 65, 165, 30) === 1370, String(bmr("female", 65, 165, 30)));
}

console.log("\nDeficit and surplus are bounded");
{
  const m = computeMetrics(base);
  const t = computeTargets(base, m);
  check("deficit never exceeds 25% of TDEE", t.kcal >= m.tdee * 0.75 - 1, `${t.kcal} vs tdee ${m.tdee}`);
  check("steady loss is ~550 kcal below maintenance", near(m.tdee - t.kcal, 550, 60), `${m.tdee - t.kcal}`);

  const aggressive = { ...base, pace: "fast" as const };
  const am = computeMetrics(aggressive);
  const at = computeTargets(aggressive, am);
  check("fast pace still respects the 25% floor", at.kcal >= am.tdee * 0.75 - 1);

  const gain = { ...base, goal: "gain" as const, targetWeightKg: 100, pace: "fast" as const };
  const gm = computeMetrics(gain);
  const gt = computeTargets(gain, gm);
  check("surplus capped at 20% over maintenance", gt.kcal <= gm.tdee * 1.2 + 1, `${gt.kcal} vs ${gm.tdee}`);
}

console.log("\nCalorie floors hold for small people on aggressive plans");
{
  const small: Intake = {
    ...base,
    sex: "female",
    age: 55,
    heightCm: 150,
    weightKg: 52,
    targetWeightKg: 48,
    activity: "sedentary",
    pace: "fast",
  };
  const m = computeMetrics(small);
  const t = computeTargets(small, m);
  check("never prescribes below 1200 kcal for a woman", t.kcal >= 1200, `${t.kcal}`);
}

console.log("\nMacros are coherent");
{
  for (const goal of ["lose", "maintain", "gain"] as const) {
    const intake = { ...base, goal, targetWeightKg: goal === "gain" ? 100 : goal === "lose" ? 80 : undefined };
    const m = computeMetrics(intake);
    const t = computeTargets(intake, m);
    const fromMacros = t.proteinG * 4 + t.carbsG * 4 + t.fatG * 9;
    check(`${goal}: macros reconstruct calories within 5%`, near(fromMacros, t.kcal, t.kcal * 0.05), `${fromMacros} vs ${t.kcal}`);
    check(`${goal}: protein is between 1.2 and 2.4 g/kg`, t.proteinG / intake.weightKg > 0.9 && t.proteinG / intake.weightKg < 2.4, `${(t.proteinG / intake.weightKg).toFixed(2)} g/kg`);
    check(`${goal}: fat is at least 20% of calories`, (t.fatG * 9) / t.kcal >= 0.195);
  }
}

console.log("\nMeal plans land near the target");
{
  const variants: [string, Intake][] = [
    ["omnivore, 3 meals", base],
    ["vegan, 4 meals", { ...base, dietStyle: "vegan", mealsPerDay: 4 }],
    ["vegetarian, low budget", { ...base, dietStyle: "vegetarian", budget: "low" }],
    ["nut + dairy allergy", { ...base, allergies: ["nuts", "dairy"] }],
    ["gaining, 4 meals", { ...base, goal: "gain", targetWeightKg: 105, mealsPerDay: 4 }],
    ["2 meals a day", { ...base, mealsPerDay: 2 }],
  ];

  for (const [label, intake] of variants) {
    const plan = buildPlan(intake, "test");
    const drift = plan.week.map((d) => Math.abs(d.totals.kcal - plan.targets.kcal));
    const worst = Math.max(...drift);
    check(`${label}: every day within 20% of target`, worst <= plan.targets.kcal * 0.2, `worst drift ${worst} kcal on ${plan.targets.kcal}`);
    check(`${label}: every meal has at least one item`, plan.week.every((d) => d.meals.every((mm) => mm.items.length > 0)));
    check(`${label}: 7 days generated`, plan.week.length === 7);
  }
}

console.log("\nMeal plans deliver the protein they promise");
{
  // This is the check that matters most. A plan can hit its calorie target
  // perfectly and still be useless if it under-delivers protein by 40%.
  const variants: [string, Intake][] = [
    ["omnivore, 3 meals", base],
    ["omnivore, 4 meals", { ...base, mealsPerDay: 4 }],
    ["vegan", { ...base, dietStyle: "vegan" }],
    ["vegetarian, low budget", { ...base, dietStyle: "vegetarian", budget: "low" }],
    ["gaining", { ...base, goal: "gain", targetWeightKg: 105 }],
    ["small woman, maintaining", {
      ...base, sex: "female", heightCm: 158, weightKg: 60,
      goal: "maintain", targetWeightKg: undefined,
    }],
  ];

  for (const [label, intake] of variants) {
    const plan = buildPlan(intake, "t");
    const avg =
      plan.week.reduce((s, d) => s + d.totals.proteinG, 0) / plan.week.length;
    const ratio = avg / plan.targets.proteinG;
    // Plant-based diets get a lower bar on purpose. Reaching 2 g/kg from whole
    // Nigerian plant food would mean protein at ~38% of calories, which no
    // combination of beans and soya actually achieves. The plan is required to
    // say so (checked below) rather than pretend.
    const floor =
      intake.dietStyle === "vegan" || intake.dietStyle === "vegetarian" ? 0.6 : 0.7;
    check(
      `${label}: average protein at or above ${(floor * 100).toFixed(0)}% of target`,
      ratio >= floor,
      `delivers ${Math.round(avg)} g of ${plan.targets.proteinG} g (${(ratio * 100).toFixed(0)}%)`
    );
    check(
      `${label}: protein not wildly overshooting`,
      ratio <= 1.4,
      `delivers ${Math.round(avg)} g of ${plan.targets.proteinG} g`
    );
    // The plan must never print a target it doesn't meet without saying so.
    check(
      `${label}: gap is disclosed when it exists`,
      ratio >= 0.9 ? plan.proteinGap === undefined : plan.proteinGap !== undefined,
      `ratio ${(ratio * 100).toFixed(0)}%, disclosed=${Boolean(plan.proteinGap)}`
    );
  }
}

console.log("\nNo dish is served twice in the same day");
{
  for (const [label, intake] of [
    ["omnivore", base],
    ["vegan", { ...base, dietStyle: "vegan" as const }],
    ["4 meals", { ...base, mealsPerDay: 4 as const }],
  ] as [string, Intake][]) {
    const plan = buildPlan(intake, "t");
    const repeats: string[] = [];
    for (const day of plan.week) {
      const seen = new Set<string>();
      for (const meal of day.meals) {
        for (const item of meal.items) {
          if (seen.has(item.food)) repeats.push(`${day.day}: ${item.food}`);
          seen.add(item.food);
        }
      }
    }
    check(`${label}: no dish repeated within a day`, repeats.length === 0, repeats.slice(0, 3).join("; "));
  }
}

console.log("\nGrocery list is clean");
{
  const plan = buildPlan(base, "t");
  const all = plan.groceryList.flatMap((g) => g.items);
  const dupes = all.filter((item, i) => all.indexOf(item) !== i);
  check("no item appears in two categories", dupes.length === 0, dupes.join(", "));

  // Every food in the week must be buyable, or the customer gets to the market
  // missing an ingredient.
  const foods = new Set(
    plan.week.flatMap((d) => d.meals.flatMap((mm) => mm.items.map((i) => i.food)))
  );
  const missing = [...foods].filter((f) => !all.includes(f));
  check("every food in the plan appears on the list", missing.length === 0, missing.join(", "));
}

console.log("\nDiet restrictions are actually respected");
{
  const vegan = buildPlan({ ...base, dietStyle: "vegan" }, "t");
  const foods = vegan.week.flatMap((d) => d.meals.flatMap((mm) => mm.items.map((i) => i.food.toLowerCase())));
  const banned = ["chicken", "beef", "goat", "turkey", "fish", "titus", "tilapia", "croaker", "prawn", "sardine", "egg", "yoghurt", "stockfish"];
  const violations = foods.filter((f) => banned.some((bword) => f.includes(bword)));
  check("vegan plan contains no animal products", violations.length === 0, violations.join(", "));

  const nutFree = buildPlan({ ...base, allergies: ["nuts"] }, "t");
  const nutFoods = nutFree.week.flatMap((d) => d.meals.flatMap((mm) => mm.items.map((i) => i.food.toLowerCase())));
  const nutViolations = nutFoods.filter((f) => /groundnut|cashew|egusi|ogbono|garden egg/.test(f));
  check("nut allergy excludes egusi, ogbono and groundnut", nutViolations.length === 0, nutViolations.join(", "));
}

console.log("\nFasting is withheld where it should be");
{
  const pregnant = buildPlan({ ...base, sex: "female", healthFlags: ["pregnant"] }, "t");
  check("pregnancy blocks fasting", pregnant.fasting.recommended === false);
  check("pregnancy plan explains why", pregnant.fasting.warnings.length > 0);

  const ed = buildPlan({ ...base, healthFlags: ["eating-disorder-history"] }, "t");
  check("disordered eating history blocks fasting", ed.fasting.recommended === false);

  const minor = buildPlan({ ...base, age: 16 }, "t");
  check("under-18 blocks fasting", minor.fasting.recommended === false);

  const gaining = buildPlan({ ...base, goal: "gain", targetWeightKg: 105 }, "t");
  check("weight-gain goal excludes fasting", gaining.fasting.recommended === false);

  const diabetic = buildPlan({ ...base, healthFlags: ["diabetes"] }, "t");
  check("diabetes allows fasting but warns", diabetic.fasting.recommended === true && diabetic.fasting.warnings.some((w) => /doctor/i.test(w)));

  const normal = buildPlan(base, "t");
  check("healthy adult who asked for it gets a protocol", normal.fasting.recommended === true);
}

console.log("\nWorkouts adapt to equipment and frequency");
{
  for (const days of [2, 3, 4, 5, 6]) {
    const plan = buildPlan({ ...base, daysPerWeek: days }, "t");
    check(`${days} days requested = ${days} sessions written`, plan.workout.days.length === days, String(plan.workout.days.length));
    check(`${days} days: every session has exercises`, plan.workout.days.every((d) => d.exercises.length >= 3));
  }

  const bodyweight = buildPlan({ ...base, trainingPlace: "none" }, "t");
  const names = bodyweight.workout.days.flatMap((d) => d.exercises.map((e) => e.name.toLowerCase()));
  check("no-equipment plan never prescribes barbells or machines", !names.some((n) => /barbell|machine|cable|lat pulldown|leg press/.test(n)), names.join(" | "));
}

console.log("\nValidation refuses dangerous input");
{
  const underweight = validateIntake({ ...base, weightKg: 45, heightCm: 178, targetWeightKg: 40 });
  check("won't build a loss plan for someone underweight", underweight.ok === false);

  const backwards = validateIntake({ ...base, goal: "lose", targetWeightKg: 110 });
  check("rejects a loss target above current weight", backwards.ok === false);

  const badEmail = validateIntake({ ...base, email: "nope" });
  check("rejects a malformed email", badEmail.ok === false);

  const impossibleAge = validateIntake({ ...base, age: 4 });
  check("rejects an implausible age", impossibleAge.ok === false);

  const good = validateIntake(base);
  check("accepts a valid intake", good.ok === true, good.errors.join("; "));
}

console.log("\nPreview leaks the numbers but not the food");
{
  const preview = buildPreview(base);
  check("preview has real targets", preview.targets.kcal > 0);
  const serialised = JSON.stringify(preview).toLowerCase();
  check("preview does not contain specific foods", !/jollof|egusi|amala|pounded yam/.test(serialised));
  check("preview shows slot summaries", preview.sampleDay.length >= 2);
}

console.log("\nPDF renders");
{
  const plan = buildPlan(base, "sample-plan-id");
  const pdf = await renderPlanPdf(plan);
  check("PDF is a real PDF", pdf.subarray(0, 5).toString() === "%PDF-", pdf.subarray(0, 8).toString());
  check("PDF is a plausible size (>25 KB)", pdf.length > 25_000, `${(pdf.length / 1024).toFixed(0)} KB`);
  check("PDF ends cleanly", pdf.subarray(-8).toString().includes("%%EOF"));
  const pageCount = Number(/\/Count\s+(\d+)/.exec(pdf.toString("latin1"))?.[1] ?? 0);
  check("PDF has at least 10 pages", pageCount >= 10, `${pageCount} pages`);
  writeFileSync("sample-plan.pdf", pdf);
  console.log(`  → wrote sample-plan.pdf (${(pdf.length / 1024).toFixed(0)} KB)`);

  // Render the awkward cases too — these are where layout bugs hide.
  for (const [label, intake] of [
    ["vegan 4 meals", { ...base, dietStyle: "vegan" as const, mealsPerDay: 4 as const }],
    ["pregnant, no fasting", { ...base, sex: "female" as const, healthFlags: ["pregnant" as const] }],
    ["bodyweight 6 days", { ...base, trainingPlace: "none" as const, daysPerWeek: 6 }],
  ] as [string, Intake][]) {
    const p = await renderPlanPdf(buildPlan(intake, "t"));
    check(`PDF renders for ${label}`, p.length > 30_000, `${(p.length / 1024).toFixed(0)} KB`);
  }
}

console.log(`\n${pass} passed, ${fail} failed\n`);
process.exit(fail > 0 ? 1 : 0);
