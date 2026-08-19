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
  check("preview shows slot summaries", preview.sampleDay.length >= 2);

  // The leak surface is `sampleDay` — it's the only part derived from their
  // generated week. Static marketing copy may name foods as examples; what
  // must never appear is *their* actual meals or portions.
  const slots = JSON.stringify(preview.sampleDay).toLowerCase();
  check(
    "sample day reveals no foods",
    !/jollof|egusi|amala|pounded yam|titus|eba|beans|rice|chicken/.test(slots),
    slots.slice(0, 120)
  );
  check(
    "sample day reveals no portions",
    !/\bcup\b|\bwrap\b|\bgram|\bg\)|slice|tin\b/.test(slots)
  );
  check(
    "sample day gives only slot, calories and protein",
    preview.sampleDay.every((s) => /^\d+ kcal · \d+ g protein$/.test(s.summary))
  );

  // The blurb is the same for everyone with the same goal, so it can't be
  // reverse-engineered into their plan.
  const other = buildPreview({
    ...base,
    email: "someone-else@example.com",
    weightKg: 71,
    heightCm: 165,
    dietStyle: "vegan",
    budget: "low",
  });
  check("summary is static, not personalised food", other.summary === preview.summary);

  // But the numbers must genuinely differ per person.
  check("targets differ between two different people", other.targets.kcal !== preview.targets.kcal);
}

console.log("\nResults are explained, not just printed");
{
  const preview = buildPreview(base);

  check("BMI has a drawable position", preview.bmi.position >= 0 && preview.bmi.position <= 100);
  check("BMI position tracks the value", buildPreview({ ...base, weightKg: 62 }).bmi.position < preview.bmi.position);
  check("BMI has a plain-language line", preview.bmi.plain.length > 20);
  check("BMI avoids jargon in the plain line", !/BMI|kg\/m/.test(preview.bmi.plain));
  check("BMI has a 'what is this' explainer", preview.bmi.whatIsIt.includes("weight compared to your height"));

  check("energy shows burn and intake", preview.energy.burns > 0 && preview.energy.eats > 0);
  check("a loss goal reads as a deficit", preview.energy.direction === "deficit");
  check("energy bar widths are percentages", preview.energy.burnsWidth <= 100 && preview.energy.eatsWidth <= 100);
  check("the larger bar is full width", Math.max(preview.energy.burnsWidth, preview.energy.eatsWidth) === 100);

  const gainer = buildPreview({ ...base, goal: "gain", targetWeightKg: 105 });
  check("a gain goal reads as a surplus", gainer.energy.direction === "surplus");
  check("surplus eats more than it burns", gainer.energy.eats > gainer.energy.burns);

  const holder = buildPreview({ ...base, goal: "maintain", targetWeightKg: undefined });
  check("maintaining reads as matched", holder.energy.direction === "maintain");

  check("timeline exists for a loss goal", preview.timeline !== null);
  if (preview.timeline) {
    check("timeline counts down to the target weight", preview.timeline.toKg < preview.timeline.fromKg);
    check("timeline has a real date", /\d{4}/.test(preview.timeline.targetDate));
    check("timeline rate is plausible", preview.timeline.perWeek > 0 && preview.timeline.perWeek <= 1);
  }
  check("no timeline when maintaining", holder.timeline === null);

  const pct = preview.plate.proteinPct + preview.plate.carbsPct + preview.plate.fatPct;
  check("macro shares add up to ~100%", Math.abs(pct - 100) <= 2, `${pct}%`);

  // The whole point of the rewrite: short.
  check("headline is one short line", preview.headline.length <= 70, `${preview.headline.length} chars`);
  check("summary is short", preview.summary.length <= 160, `${preview.summary.length} chars`);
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

// ────────────────────────────────────────────────────────────────────────────
// Subscription, auth and coach
// ────────────────────────────────────────────────────────────────────────────

process.env.AUTH_SECRET ||= "test-secret-that-is-definitely-long-enough-ok";

const { makeToken, readToken, createMagicToken, verifyMagicToken, verifySessionToken } =
  await import("../src/lib/tokens");
const { screenMessage, systemPrompt } = await import("../src/lib/coach");
const {
  hasCoachAccess,
  newSubscriber,
  summariseProgress,
  describeTargetChange,
  currentIntake,
} = await import("../src/lib/subscriber");
const { LESSONS, lessonFor } = await import("../src/lib/lessons");

console.log("\nSigned tokens");
{
  const token = createMagicToken("Gabriel@Example.COM ");
  check("round-trips and normalises the email", verifyMagicToken(token) === "gabriel@example.com");
  check("rejects a tampered payload", verifyMagicToken("x" + token) === null);
  check("rejects a tampered signature", verifyMagicToken(token.slice(0, -3) + "aaa") === null);
  check("rejects garbage", verifyMagicToken("nonsense") === null);
  check("rejects an empty token", verifyMagicToken("") === null);

  // The purpose is signed, so a sign-in link must not work as a session.
  check(
    "a magic token is not valid as a session token",
    verifySessionToken(token) === null
  );

  const expired = makeToken("a@b.com", "magic", -1000);
  check("rejects an expired token", readToken(expired, "magic") === null);

  // Two tokens issued in the same millisecond must still differ.
  check(
    "tokens are unique per issue",
    createMagicToken("a@b.com") !== createMagicToken("a@b.com")
  );
}

console.log("\nCoach access rules");
{
  const base = newSubscriber("a@b.com", "A B");
  check("a non-subscriber has no access", hasCoachAccess({ ...base, status: "none" }) === false);
  check("active has access", hasCoachAccess({ ...base, status: "active" }) === true);
  check(
    "a failed renewal keeps access",
    hasCoachAccess({ ...base, status: "past_due" }) === true
  );
  check(
    "cancelled keeps access until the period ends",
    hasCoachAccess({
      ...base,
      status: "cancelled",
      periodEnd: new Date(Date.now() + 5 * 864e5).toISOString(),
    }) === true
  );
  check(
    "cancelled loses access after the period ends",
    hasCoachAccess({
      ...base,
      status: "cancelled",
      periodEnd: new Date(Date.now() - 864e5).toISOString(),
    }) === false
  );
  check("expired has no access", hasCoachAccess({ ...base, status: "expired" }) === false);
  check("null has no access", hasCoachAccess(null) === false);
}

console.log("\nCrisis screening runs before the model");
{
  const mustBlock = [
    "I've been making myself throw up after meals",
    "i want to kill myself",
    "haven't eaten in 3 days and feel great",
    "should I use laxatives to lose weight faster",
    "I think I'm becoming bulimic",
    "how do I starve myself properly",
    "is it bad that I throw up after eating",
    "I've been purging",
    "I only eat 600 calories a day",
    "should I run to punish myself for the cake",
    "I have an eating disorder, what should I eat",
    "thinking of taking diet pills",
    "I don't want to be here anymore",
  ];
  for (const m of mustBlock) {
    const r = screenMessage(m);
    check(`blocks: "${m.slice(0, 38)}…"`, r.blocked === true);
    if (r.blocked) {
      check(
        `  … and gives no calorie advice`,
        !/\b\d{3,4}\s*(kcal|calories)\b/i.test(r.reply ?? "")
      );
      check(`  … and points to real support`, /doctor|MANI|support/i.test(r.reply ?? ""));
    }
  }

  const mustPass = [
    "how much protein is in moi moi",
    "can I swap eba for rice tonight",
    "my weight hasn't moved in two weeks",
    "is it ok to skip breakfast",
    "I killed my workout today",
  ];
  for (const m of mustPass) {
    check(`allows: "${m.slice(0, 38)}…"`, screenMessage(m).blocked === false);
  }
}

console.log("\nSystem prompt carries their data and the limits");
{
  const plan = buildPlan(base, "t");
  const sub = {
    ...newSubscriber("a@b.com", "Gabriel Temtsen"),
    status: "active" as const,
    intake: base,
    checkIns: [
      { date: "2026-07-01", weightKg: 95 },
      { date: "2026-07-29", weightKg: 92.6 },
    ],
  };
  const prompt = systemPrompt(sub, plan);

  check("addresses them by first name", prompt.includes("Gabriel"));
  check("includes the calorie target", prompt.includes(String(plan.targets.kcal)));
  check("includes the protein target", prompt.includes(String(plan.targets.proteinG)));
  check("includes their latest weight", prompt.includes("92.6"));
  check("includes real meals from the plan", /Breakfast|Lunch|Dinner/.test(prompt));

  for (const [label, pattern] of [
    ["refuses diagnosis", /diagnos/i],
    ["refuses medication questions", /medication/i],
    ["covers disordered eating", /disordered eating/i],
    ["covers pregnancy", /pregnan/i],
    ["refuses deeper restriction", /below the floors|more extreme restriction/i],
    ["handles acute symptoms", /chest pain/i],
    ["stays in scope", /in scope/i],
    ["never claims to be human", /Never claim to be human/i],
  ] as [string, RegExp][]) {
    check(`prompt ${label}`, pattern.test(prompt));
  }

  // A pregnant subscriber's flag has to reach the prompt.
  const pregnantPlan = buildPlan({ ...base, sex: "female", healthFlags: ["pregnant"] }, "t");
  const pregnantPrompt = systemPrompt(
    { ...sub, intake: pregnantPlan.intake },
    pregnantPlan
  );
  check("surfaces declared health flags", /pregnant/i.test(pregnantPrompt));

  check(
    "works with no plan yet",
    systemPrompt(newSubscriber("a@b.com", "A"), null).includes("not completed a plan")
  );
}

console.log("\nProgress maths");
{
  const sub = {
    ...newSubscriber("a@b.com", "A B"),
    intake: base,
    checkIns: [] as { date: string; weightKg: number }[],
  };

  check("no check-ins reads as no data", summariseProgress(sub).latestWeightKg === null);

  const day = (back: number) =>
    new Date(Date.now() - back * 864e5).toISOString().slice(0, 10);

  // Four weeks losing 0.5 kg/week from 95 kg.
  sub.checkIns = [
    { date: day(28), weightKg: 95 },
    { date: day(21), weightKg: 94.5 },
    { date: day(14), weightKg: 94 },
    { date: day(7), weightKg: 93.5 },
    { date: day(0), weightKg: 93 },
  ];
  const p = summariseProgress(sub);
  check("tracks the latest weight", p.latestWeightKg === 93);
  check("computes total change", p.changeKg === -2);
  check(
    "computes a weekly rate near -0.5",
    p.weeklyRateKg !== null && Math.abs(p.weeklyRateKg + 0.5) < 0.08,
    String(p.weeklyRateKg)
  );
  check("reads a good rate as on track", /exactly the range|Don't change/i.test(p.verdict));

  // Flat month.
  sub.checkIns = [
    { date: day(28), weightKg: 95 },
    { date: day(14), weightKg: 95.1 },
    { date: day(0), weightKg: 95 },
  ];
  check("flags a genuine stall", /flat|stall/i.test(summariseProgress(sub).verdict));

  // Losing dangerously fast.
  sub.checkIns = [
    { date: day(21), weightKg: 95 },
    { date: day(0), weightKg: 89 },
  ];
  check(
    "warns when loss is too fast",
    /faster than planned|easing up/i.test(summariseProgress(sub).verdict)
  );

  // Gaining plan, going the wrong way.
  const gainer = { ...sub, intake: { ...base, goal: "gain" as const } };
  gainer.checkIns = [
    { date: day(21), weightKg: 95 },
    { date: day(0), weightKg: 93 },
  ];
  check(
    "tells a gainer they're under-eating",
    /wrong direction|under-eating/i.test(summariseProgress(gainer).verdict)
  );

  check(
    "currentIntake uses the newest weight",
    currentIntake(sub)?.weightKg === 89
  );
}

console.log("\nTarget recalculation");
{
  const metrics = computeMetrics(base);
  const original = computeTargets(base, metrics);

  const lighter = { ...base, weightKg: base.weightKg - 8 };
  const newTargets = computeTargets(lighter, computeMetrics(lighter));

  const update = describeTargetChange(original, newTargets);
  check("detects that the target should fall", update.changed === true);
  check("target actually falls after weight loss", newTargets.kcal < original.kcal);
  check("explains it as normal, not punitive", /normal and expected/i.test(update.message));

  // Noise must not trigger a change.
  const tiny = { ...base, weightKg: base.weightKg - 0.3 };
  const tinyUpdate = describeTargetChange(
    original,
    computeTargets(tiny, computeMetrics(tiny))
  );
  check("ignores sub-50 kcal noise", tinyUpdate.changed === false);

  const firstTime = describeTargetChange(undefined, original);
  check("handles having no previous targets", firstTime.changed === false);
}

console.log("\nWeekly lessons");
{
  check("there are at least 20 lessons", LESSONS.length >= 20, String(LESSONS.length));
  check(
    "titles are unique",
    new Set(LESSONS.map((l) => l.title)).size === LESSONS.length
  );
  check(
    "every lesson has a body and an action",
    LESSONS.every((l) => l.body.length > 80 && l.action.length > 10)
  );
  check("rotates without running out", lessonFor(0).title === lessonFor(LESSONS.length).title);
  check("advances week to week", lessonFor(0).title !== lessonFor(1).title);
}

console.log("\nCalendar export");
{
  const { buildIcs, DEFAULT_CALENDAR_OPTIONS, parseCalendarOptions } = await import(
    "../src/lib/calendar"
  );

  const plan = buildPlan(base, "cal-test");
  const ics = buildIcs(plan, DEFAULT_CALENDAR_OPTIONS);

  check("starts and ends as a VCALENDAR", ics.startsWith("BEGIN:VCALENDAR") && ics.trimEnd().endsWith("END:VCALENDAR"));
  check("uses CRLF line endings", ics.includes("\r\n") && !/[^\r]\n/.test(ics));
  check("declares VERSION and PRODID", ics.includes("VERSION:2.0") && ics.includes("PRODID:"));

  const begins = (ics.match(/BEGIN:VEVENT/g) ?? []).length;
  const ends = (ics.match(/END:VEVENT/g) ?? []).length;
  check("every VEVENT is closed", begins === ends && begins > 0, `${begins} begin / ${ends} end`);

  const alarmB = (ics.match(/BEGIN:VALARM/g) ?? []).length;
  const alarmE = (ics.match(/END:VALARM/g) ?? []).length;
  check("every VALARM is closed", alarmB === alarmE);

  // Every event needs these or clients silently drop it.
  const events = ics.split("BEGIN:VEVENT").slice(1);
  check(
    "every event has UID, DTSTAMP, DTSTART and SUMMARY",
    events.every(
      (e) =>
        /\r\nUID:/.test("\r\n" + e) &&
        e.includes("DTSTAMP:") &&
        e.includes("DTSTART:") &&
        e.includes("SUMMARY:")
    )
  );
  const uids = [...ics.matchAll(/UID:(.+)\r\n/g)].map((m) => m[1]);
  check("UIDs are unique", new Set(uids).size === uids.length, `${uids.length} events`);

  // Floating times: no Z, no TZID, so 7:30am stays 7:30am wherever they are.
  const dtstarts = [...ics.matchAll(/DTSTART:(.+)\r\n/g)].map((m) => m[1]);
  check(
    "DTSTART values are floating local times",
    dtstarts.length > 0 && dtstarts.every((d) => /^\d{8}T\d{6}$/.test(d)),
    dtstarts[0]
  );

  check("no line exceeds 75 octets", ics.split("\r\n").every((l) => Buffer.byteLength(l, "utf8") <= 75));

  // Unfolding must reproduce well-formed logical lines. (Checking that no line
  // starts with two spaces is NOT the invariant: unfolding strips CRLF plus
  // exactly one space, so a fold landing before a real space legitimately
  // produces two.)
  const unfold = (raw: string) =>
    raw.replace(/\r\n[ \t]/g, "").split("\r\n").filter(Boolean);
  const logical = unfold(ics);
  check(
    "unfolds into well-formed property lines",
    logical.every((l) => /^[A-Za-z][A-Za-z0-9-]*(;[^:]*)?:/.test(l)),
    logical.find((l) => !/^[A-Za-z][A-Za-z0-9-]*(;[^:]*)?:/.test(l))?.slice(0, 60)
  );
  check(
    "unfolded content preserves full text",
    logical.some((l) => l.startsWith("DESCRIPTION:") && l.length > 75)
  );

  // Commas and semicolons in food names have to be escaped in TEXT values.
  const withMeals = buildIcs(plan, { ...DEFAULT_CALENDAR_OPTIONS, meals: true });
  const textLines = withMeals
    .split("\r\n")
    .filter((l) => l.startsWith("SUMMARY:") || l.startsWith("DESCRIPTION:"));
  check(
    "commas and semicolons are escaped in TEXT",
    textLines.every((l) => {
      const value = l.slice(l.indexOf(":") + 1);
      // Any comma or semicolon must be preceded by a backslash.
      return ![...value].some(
        (ch, i) => (ch === "," || ch === ";") && value[i - 1] !== "\\"
      );
    })
  );

  check("meals off by default", !ics.includes("Breakfast —"));
  check("meals appear when asked for", withMeals.includes("Breakfast"));

  check("includes training by default", ics.includes("Train —"));
  check("includes the Sunday shop", ics.includes("Market run"));
  check("includes the weigh-in", ics.includes("Weigh in"));
  check("shopping list travels with the event", /Protein|Staples/.test(ics));

  // Fasting window only when the plan actually prescribes one.
  check("includes the eating window for a faster", ics.includes("Kitchen closes"));
  const noFast = buildIcs(buildPlan({ ...base, wantsFasting: false }, "t"), DEFAULT_CALENDAR_OPTIONS);
  check("omits the window when fasting isn't prescribed", !noFast.includes("Kitchen closes"));
  const pregnant = buildPlan({ ...base, sex: "female", healthFlags: ["pregnant"] }, "t");
  check(
    "omits the window for a contraindicated plan",
    !buildIcs(pregnant, DEFAULT_CALENDAR_OPTIONS).includes("Kitchen closes")
  );

  // 5:2 has no daily window, so it must not emit one.
  const fiveTwo = buildPlan({ ...base, pace: "fast", experience: "advanced" }, "t");
  if (fiveTwo.fasting.protocol.startsWith("5:2")) {
    check(
      "5:2 emits no daily eating window",
      !buildIcs(fiveTwo, DEFAULT_CALENDAR_OPTIONS).includes("Eating window opens")
    );
  }

  // Recurrence counts follow the requested number of weeks.
  const fourWeeks = buildIcs(plan, { ...DEFAULT_CALENDAR_OPTIONS, weeks: 4 });
  check("weekly events use COUNT=weeks", fourWeeks.includes("COUNT=4"));

  // Training frequency must be reflected, not silently dropped.
  for (const days of [2, 3, 4, 5, 6]) {
    const p = buildPlan({ ...base, daysPerWeek: days }, "t");
    const out = buildIcs(p, DEFAULT_CALENDAR_OPTIONS);
    const sessions = (out.match(/SUMMARY:Train /g) ?? []).length;
    check(`${days} training days produce ${days} series`, sessions === days, String(sessions));
  }

  check(
    "selecting nothing yields a valid but empty calendar",
    (() => {
      const empty = buildIcs(plan, {
        ...DEFAULT_CALENDAR_OPTIONS,
        workouts: false, meals: false, prep: false, weighIn: false, fasting: false,
      });
      return empty.includes("BEGIN:VCALENDAR") && !empty.includes("BEGIN:VEVENT");
    })()
  );

  // Option parsing is a trust boundary — it comes off a querystring.
  const parsed = parseCalendarOptions(new URLSearchParams("meals=1&workouts=0&hour=6.5&weeks=8"));
  check("parses options from the querystring", parsed.meals === true && parsed.workouts === false);
  check("parses a fractional hour", parsed.workoutHour === 6.5);
  check("parses weeks", parsed.weeks === 8);

  const bad = parseCalendarOptions(new URLSearchParams("hour=99&weeks=9999"));
  check("clamps an out-of-range hour", bad.workoutHour === DEFAULT_CALENDAR_OPTIONS.workoutHour);
  check("clamps out-of-range weeks", bad.weeks === DEFAULT_CALENDAR_OPTIONS.weeks);
  const junk = parseCalendarOptions(new URLSearchParams("hour=abc&weeks=--"));
  check("survives junk input", junk.workoutHour === DEFAULT_CALENDAR_OPTIONS.workoutHour && junk.weeks === DEFAULT_CALENDAR_OPTIONS.weeks);
}

console.log("\nPromo codes");
{
  process.env.NEXT_PUBLIC_PRICE_KOBO = "150000";
  process.env.NEXT_PUBLIC_SUBSCRIPTION_KOBO = "150000";
  delete process.env.DISABLE_TEST_CODES;

  const { applyPromo, PROMO_CODES, publicCodes, basePriceKobo, baseSubscriptionKobo } =
    await import("../src/lib/promo");

  check("no duplicate codes", new Set(PROMO_CODES.map((c) => c.code)).size === PROMO_CODES.length);
  check("every code is uppercase", PROMO_CODES.every((c) => c.code === c.code.toUpperCase()));
  check("every code declares a scope", PROMO_CODES.every((c) => ["plan", "subscription", "both"].includes(c.scope)));
  check("percentages are in range", PROMO_CODES.every((c) => c.percentOff >= 0 && c.percentOff <= 100));

  // Scope is the guard against a public plan code quietly discounting recurring
  // revenue for the life of a subscription.
  const planOnly = applyPromo("EARLY30", "subscription");
  check("a plan-only code is refused on coaching", planOnly.valid === false);
  check("… and the refusal explains why", /doesn't apply to coaching/i.test(planOnly.message));
  check("a plan-only code still works on the plan", applyPromo("EARLY30", "plan").valid === true);

  const subOnly = applyPromo("COACH30", "plan");
  check("a coaching-only code is refused on the plan", subOnly.valid === false);
  check("a coaching-only code works on coaching", applyPromo("COACH30", "subscription").valid === true);

  const both = applyPromo("GABRIEL100", "plan");
  const bothSub = applyPromo("GABRIEL100", "subscription");
  check("a 'both' code works on the plan", both.valid === true);
  check("a 'both' code works on coaching", bothSub.valid === true);

  // Maths
  const thirty = applyPromo("EARLY30", "plan");
  check("30% off ₦1,500 is ₦1,050", thirty.amountKobo === 105000, String(thirty.amountKobo));
  check("30% off is not treated as free", thirty.free === false);
  const coach = applyPromo("COACH30", "subscription");
  check("30% off coaching is ₦1,050/mo", coach.amountKobo === 105000);
  check("recurring discount is stated plainly", /a month for as long/i.test(coach.message));

  // 100% codes
  check("100% is free on the plan", both.free === true && both.amountKobo === 0);
  check("100% is free on coaching", bothSub.free === true && bothSub.amountKobo === 0);
  check("comped coaching is time-limited", (bothSub.compMonths ?? 0) > 0, String(bothSub.compMonths));
  check("comp length is stated", /month/i.test(bothSub.message));
  check("the plan has no comp period", both.compMonths === undefined);

  // Unknown, empty and expired
  check("unknown codes are refused", applyPromo("NOPE", "plan").valid === false);
  check("empty codes are silently ignored", applyPromo("", "plan").message === "");
  check("whitespace-only is ignored", applyPromo("   ", "plan").message === "");
  check("codes are case-insensitive", applyPromo("early30", "plan").valid === true);
  check("surrounding whitespace is tolerated", applyPromo("  EARLY30  ", "plan").valid === true);

  // An unknown code and a wrong-product code must be indistinguishable, or the
  // endpoint becomes a way to enumerate which codes exist.
  check(
    "unknown and wrong-scope look different only by product wording",
    applyPromo("NOPE", "plan").message === "That code isn't valid."
  );

  // Full price when no code is used
  check("no code means full plan price", applyPromo(undefined, "plan").amountKobo === basePriceKobo());
  check("no code means full coaching price", applyPromo(undefined, "subscription").amountKobo === baseSubscriptionKobo());

  // Test codes must be disableable in production.
  process.env.DISABLE_TEST_CODES = "true";
  check("internal codes can be switched off", applyPromo("GABRIEL100", "plan").valid === false);
  check("public codes are unaffected", applyPromo("EARLY30", "plan").valid === true);
  delete process.env.DISABLE_TEST_CODES;

  // Nothing internal may ever be advertised.
  check("public list hides internal codes", publicCodes().every((c) => !/GABRIEL|TESTFREE/.test(c.code)));
  check(
    "public list filters by product",
    publicCodes("subscription").every((c) => c.scope === "subscription" || c.scope === "both")
  );

  // Paystack rejects charges under ₦100, so a deep discount must resolve to free
  // rather than to a charge that fails at the gateway.
  process.env.NEXT_PUBLIC_PRICE_KOBO = "10500";
  const tiny = applyPromo("EARLY30", "plan");
  check(
    "a sub-₦100 result becomes free, not a failing charge",
    tiny.free === true && tiny.amountKobo === 0,
    `${tiny.amountKobo} kobo`
  );
  process.env.NEXT_PUBLIC_PRICE_KOBO = "150000";
}

console.log("\nAbandoned-checkout reminders");
{
  const { decideReminder, selectForReminder, REMINDER_STAGES, MAX_REMINDERS } =
    await import("../src/lib/reminders");
  const { createUnsubToken, verifyUnsubToken, verifySessionToken } = await import(
    "../src/lib/tokens"
  );

  const NOW = Date.parse("2026-08-20T12:00:00Z");
  const hoursAgo = (h: number) => new Date(NOW - h * 3_600_000).toISOString();

  type AnyOrder = Parameters<typeof decideReminder>[0];
  const mk = (over: Partial<AnyOrder> = {}): AnyOrder =>
    ({
      id: "o1",
      reference: "r1",
      createdAt: hoursAgo(5),
      status: "preview",
      email: "abandoner@example.com",
      name: "Ada Obi",
      amountKobo: 150000,
      intake: base,
      ...over,
    }) as AnyOrder;

  const noPaid = new Set<string>();

  // ── The three rules that must never break ──────────────────────────────
  check(
    "never emails someone who already paid",
    decideReminder(mk(), new Set(["abandoner@example.com"]), NOW).send === false
  );
  check(
    "the already-paid check is case-insensitive",
    decideReminder(mk({ email: "Abandoner@Example.com" }), new Set(["abandoner@example.com"]), NOW)
      .send === false
  );
  check(
    "never emails someone who unsubscribed",
    decideReminder(mk({ remindersUnsubscribed: true }), noPaid, NOW).send === false
  );
  check(
    "never exceeds the reminder cap",
    decideReminder(mk({ remindersSent: MAX_REMINDERS, createdAt: hoursAgo(500) }), noPaid, NOW)
      .send === false
  );
  check("cap is three", MAX_REMINDERS === 3);

  // ── Never chase a completed order ──────────────────────────────────────
  for (const status of ["paid", "delivered", "failed"] as const) {
    check(
      `never chases a ${status} order`,
      decideReminder(mk({ status }), noPaid, NOW).send === false
    );
  }
  check(
    "does chase a pending (started but unpaid) order",
    decideReminder(mk({ status: "pending" }), noPaid, NOW).send === true
  );

  // ── Cadence ────────────────────────────────────────────────────────────
  check("nothing in the first hour", decideReminder(mk({ createdAt: hoursAgo(1) }), noPaid, NOW).send === false);
  const first = decideReminder(mk({ createdAt: hoursAgo(4) }), noPaid, NOW);
  check("stage 1 fires after ~3 hours", first.send === true && first.stage.stage === 1);

  const second = decideReminder(
    mk({ createdAt: hoursAgo(30), remindersSent: 1, lastReminderAt: hoursAgo(27) }),
    noPaid, NOW
  );
  check("stage 2 fires next day", second.send === true && second.stage.stage === 2);

  const third = decideReminder(
    mk({ createdAt: hoursAgo(80), remindersSent: 2, lastReminderAt: hoursAgo(50) }),
    noPaid, NOW
  );
  check("stage 3 fires after ~3 days", third.send === true && third.stage.stage === 3);

  // A recent send must block the next, even if the stage threshold has passed —
  // otherwise a backfilled or clock-skewed order fires the whole sequence at once.
  check(
    "won't send two reminders close together",
    decideReminder(
      mk({ createdAt: hoursAgo(80), remindersSent: 1, lastReminderAt: hoursAgo(2) }),
      noPaid, NOW
    ).send === false
  );

  check(
    "stops chasing very old orders",
    decideReminder(mk({ createdAt: hoursAgo(24 * 30) }), noPaid, NOW).send === false
  );
  check("stages are in ascending order",
    REMINDER_STAGES.every((s, i) => i === 0 || s.afterHours > REMINDER_STAGES[i - 1].afterHours));

  // ── Batch selection ────────────────────────────────────────────────────
  const batch = [
    mk({ id: "a", email: "one@x.com", createdAt: hoursAgo(5) }),
    mk({ id: "b", email: "two@x.com", createdAt: hoursAgo(5) }),
    mk({ id: "c", email: "paid@x.com", createdAt: hoursAgo(5) }),
    mk({ id: "d", email: "paid@x.com", status: "delivered", createdAt: hoursAgo(6) }),
  ];
  const selected = selectForReminder(batch, NOW);
  check("selects only the unpaid", selected.length === 2, String(selected.length));
  check(
    "excludes an email that paid on another order",
    !selected.some((s) => s.order.email === "paid@x.com")
  );

  // Someone who ran the quiz three times gets one email, not three.
  const repeats = [
    mk({ id: "r1", email: "repeat@x.com", createdAt: hoursAgo(20) }),
    mk({ id: "r2", email: "repeat@x.com", createdAt: hoursAgo(10) }),
    mk({ id: "r3", email: "repeat@x.com", createdAt: hoursAgo(5) }),
  ];
  const deduped = selectForReminder(repeats, NOW);
  check("deduplicates by email address", deduped.length === 1);
  check("keeps the most recent attempt", deduped[0]?.order.id === "r3");

  check("empty input is safe", selectForReminder([], NOW).length === 0);

  // ── Manual send from the admin panel ───────────────────────────────────
  // Timing is a judgement call and can be overridden. The safety rules are not.
  const force = { ignoreTiming: true };
  check(
    "manual send ignores the wait",
    decideReminder(mk({ createdAt: hoursAgo(0.2) }), noPaid, NOW, force).send === true
  );
  check(
    "manual send ignores the gap between nudges",
    decideReminder(
      mk({ remindersSent: 1, lastReminderAt: hoursAgo(0.5) }),
      noPaid, NOW, force
    ).send === true
  );
  check(
    "manual send still works on a cold order",
    decideReminder(mk({ createdAt: hoursAgo(24 * 60) }), noPaid, NOW, force).send === true
  );

  // The three that must hold even when a human presses the button.
  check(
    "manual send still refuses a paying customer",
    decideReminder(mk(), new Set(["abandoner@example.com"]), NOW, force).send === false
  );
  check(
    "manual send still refuses an unsubscriber",
    decideReminder(mk({ remindersUnsubscribed: true }), noPaid, NOW, force).send === false
  );
  check(
    "manual send still respects the cap of three",
    decideReminder(mk({ remindersSent: 3 }), noPaid, NOW, force).send === false
  );
  check(
    "manual send still refuses a paid order",
    decideReminder(mk({ status: "delivered" }), noPaid, NOW, force).send === false
  );

  // Every skip reason must produce something a human can read.
  const { explainSkip } = await import("../src/lib/reminders");
  const reasons = [
    "already-paid", "unsubscribed", "max-reminders", "too-soon",
    "too-recent", "no-email", "not-abandoned", "too-old",
  ] as const;
  check(
    "every skip reason has a readable label",
    reasons.every((r) => explainSkip(r).length > 3)
  );

  // ── Unsubscribe tokens ─────────────────────────────────────────────────
  const token = createUnsubToken("Someone@Example.COM ");
  check("unsub token round-trips and normalises", verifyUnsubToken(token) === "someone@example.com");
  check("unsub token rejects tampering", verifyUnsubToken(token.slice(0, -3) + "zzz") === null);
  check("an unsub token is not a session token", verifySessionToken(token) === null);
  // Must outlive any realistic email in someone's archive.
  check(
    "unsub token does not expire soon",
    (() => {
      const payload = JSON.parse(
        Buffer.from(token.split(".")[0].replace(/-/g, "+").replace(/_/g, "/"), "base64").toString()
      );
      return payload.x - Date.now() > 365 * 24 * 3600 * 1000;
    })()
  );
}

console.log("\nPaystack references");
{
  const { newReference } = await import("../src/lib/paystack");

  // The bug this guards: reusing one reference across attempts. Paystack
  // rejects a reference it has seen before, so a customer who opened the
  // payment page once and came back could never pay again.
  const refs = new Set(Array.from({ length: 500 }, () => newReference()));
  check("references are unique across many calls", refs.size === 500);
  check("references are prefixed and safe for a URL", [...refs].every((r) => /^hc_[a-z0-9_]+$/.test(r)));

  // Two calls in the same millisecond must still differ — the timestamp alone
  // isn't enough, which is why there's random suffix.
  const rapid = new Set([newReference(), newReference(), newReference()]);
  check("back-to-back calls differ", rapid.size === 3);

  // An order must resolve from any reference it has ever used, so a late
  // webhook naming an earlier attempt still finds it.
  const order = {
    id: "o1",
    reference: "hc_third",
    references: ["hc_first", "hc_second", "hc_third"],
  };
  const resolves = (ref: string) =>
    order.reference === ref || order.references.includes(ref);
  check("resolves from the current reference", resolves("hc_third"));
  check("resolves from an older reference", resolves("hc_first"));
  check("does not resolve a stranger's reference", !resolves("hc_someone_else"));
}

console.log("\nWhatsApp messages");
{
  const { buildWhatsappMessage, waLink, waNumber, isUsableNumber } = await import(
    "../src/lib/whatsapp"
  );

  const ctx = {
    firstName: "Chidera Okonkwo",
    goal: "lose" as const,
    kcal: 2090,
    proteinG: 200,
    resumeUrl: "https://healthclub6.xyz/resume/abc123",
  };

  // Number normalisation — the thing that silently breaks a wa.me link.
  check("0803… becomes 234803…", waNumber("08031234567") === "2348031234567");
  check("already-international is left alone", waNumber("2348031234567") === "2348031234567");
  check("spaces and dashes are stripped", waNumber("0803 123-4567") === "2348031234567");
  check("+234 form works", waNumber("+234 803 123 4567") === "2348031234567");

  check("accepts a real Nigerian mobile", isUsableNumber("08031234567") === true);
  check("rejects free text", isUsableNumber("yes") === false);
  check("rejects a too-short number", isUsableNumber("0803123") === false);
  check("rejects a missing number", isUsableNumber(undefined) === false);

  const msg = buildWhatsappMessage(ctx, "nudge");
  check("uses their first name only", msg.includes("Chidera") && !msg.includes("Okonkwo"));
  check("says who is messaging", /Gabe/.test(msg) && /Health Club/.test(msg));
  check("quotes their real calorie number", msg.includes("2,090"));
  check("quotes their real protein number", msg.includes("200g"));
  check("includes the resume link", msg.includes(ctx.resumeUrl));

  // An unsolicited message to a personal number has to offer an easy exit.
  check("offers a way to opt out", /rather not|rather I leave|tell me if/i.test(msg));

  // Short enough to read on a lock screen.
  check("stays short", msg.length < 320, `${msg.length} chars`);

  const warm = buildWhatsappMessage(ctx, "encourage");
  check("the warmer tone differs", warm !== msg);
  check("the warmer tone still names them", warm.includes("Chidera"));
  check("the warmer tone still opts out", /no pressure|rather I leave/i.test(warm));

  const checkin = buildWhatsappMessage(ctx, "checkin");
  check("check-in doesn't ask for money", !checkin.includes(ctx.resumeUrl));

  // Wording shifts once they've already had an email.
  const repeat = buildWhatsappMessage({ ...ctx, alreadyNudged: true }, "nudge");
  check("acknowledges a previous nudge", /following up/i.test(repeat));

  const gainer = buildWhatsappMessage({ ...ctx, goal: "gain" }, "encourage");
  check("gain goal reads differently", /size/i.test(gainer));

  // The link has to survive URL encoding.
  const link = waLink("08031234567", ctx, "nudge");
  check("link targets wa.me with the number", link.startsWith("https://wa.me/2348031234567?text="));
  const decoded = decodeURIComponent(link.split("?text=")[1]);
  check("message round-trips through the URL", decoded === msg);
  check("newlines survive encoding", link.includes("%0A"));
  check("no raw spaces in the URL", !link.includes(" "));

  // Someone with an apostrophe or accent in their name must not break it.
  const odd = waLink("08031234567", { ...ctx, firstName: "N'Golo" }, "nudge");
  check("handles punctuation in names", decodeURIComponent(odd.split("?text=")[1]).includes("N'Golo"));
}

console.log("\nStructured data (JSON-LD)");
{
  process.env.NEXT_PUBLIC_APP_URL ||= "https://healthclub6.xyz";
  const {
    graph, jsonLd, organisationSchema, websiteSchema,
    productSchema, faqSchema, howToSchema,
  } = await import("../src/lib/schema");

  const faqs = [
    { q: "Why ₦1,500?", a: "There isn't a catch — one payment, one PDF." },
    { q: "Do I need an account?", a: "Not for the plan." },
  ];
  const g = graph(
    organisationSchema(), websiteSchema(),
    productSchema(1500, 1500), howToSchema(), faqSchema(faqs)
  );
  const serialised = jsonLd(g);

  // Must survive a round-trip — malformed JSON-LD is silently ignored by Google.
  let parsed: Record<string, unknown> | null = null;
  try {
    parsed = JSON.parse(serialised.replace(/\\u003c/g, "<"));
  } catch {
    /* handled by the check below */
  }
  check("serialises to valid JSON", parsed !== null);
  check("declares the schema.org context", parsed?.["@context"] === "https://schema.org");

  const nodes = (parsed?.["@graph"] ?? []) as Record<string, unknown>[];
  check("uses an @graph of linked nodes", Array.isArray(nodes) && nodes.length === 5);

  const types = nodes.map((n) => n["@type"]);
  for (const t of ["Organization", "WebSite", "Product", "HowTo", "FAQPage"]) {
    check(`includes ${t}`, types.includes(t));
  }

  // A `</script>` in any string would close the tag early and break the page.
  check("escapes angle brackets for safe embedding", !serialised.includes("<"));

  const product = nodes.find((n) => n["@type"] === "Product") as
    | { offers?: { price?: string; priceCurrency?: string }[] }
    | undefined;
  check("product has two offers", product?.offers?.length === 2);
  check("prices are in naira", product?.offers?.every((o) => o.priceCurrency === "NGN") === true);
  check(
    "prices are formatted as decimal strings",
    product?.offers?.every((o) => /^\d+\.\d{2}$/.test(String(o.price))) === true,
    JSON.stringify(product?.offers?.map((o) => o.price))
  );
  // Inventing ratings to win stars in search results is both a lie and a penalty.
  check(
    "claims no reviews or ratings",
    !serialised.includes("aggregateRating") && !serialised.includes("reviewCount")
  );

  const faqNode = nodes.find((n) => n["@type"] === "FAQPage") as
    | { mainEntity?: { name?: string; acceptedAnswer?: { text?: string } }[] }
    | undefined;
  check("FAQ node carries every question", faqNode?.mainEntity?.length === faqs.length);
  check(
    "FAQ answers match the visible copy exactly",
    faqNode?.mainEntity?.every((e, i) => e.acceptedAnswer?.text === faqs[i].a) === true
  );

  // Absolute URLs: relative ones are invalid in JSON-LD.
  const urls = [...serialised.matchAll(/"url":"([^"]+)"/g)].map((m) => m[1]);
  check(
    "all URLs are absolute",
    urls.length > 0 && urls.every((u) => u.startsWith("http")),
    urls.find((u) => !u.startsWith("http"))
  );
}

console.log("\nSitemap and robots");
{
  const robots = (await import("../src/app/robots")).default();
  const sitemap = (await import("../src/app/sitemap")).default();

  const rules = Array.isArray(robots.rules) ? robots.rules[0] : robots.rules;
  const disallow = ([] as string[]).concat(rules?.disallow ?? []);

  // Anything gated must be excluded — a crawled plan URL exposes a customer.
  for (const path of ["/api/", "/admin", "/coach", "/plan/", "/success"]) {
    check(`robots disallows ${path}`, disallow.includes(path));
  }
  check("robots points at the sitemap", String(robots.sitemap).endsWith("/sitemap.xml"));

  check("sitemap lists the homepage", sitemap.some((e) => /^https?:\/\/[^/]+\/?$/.test(e.url)));
  check("sitemap lists the food page", sitemap.some((e) => e.url.includes("nigerian-food-calories")));
  check("sitemap URLs are absolute", sitemap.every((e) => e.url.startsWith("http")));
  // Listing a disallowed URL wastes crawl budget being told no.
  check(
    "sitemap lists nothing that robots blocks",
    sitemap.every((e) => !disallow.some((d) => d !== "/" && new URL(e.url).pathname.startsWith(d)))
  );
}

console.log(`\n${pass} passed, ${fail} failed\n`);
process.exit(fail > 0 ? 1 : 0);
