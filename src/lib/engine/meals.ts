import { availableFoods, type Food } from "./foods";
import { mealSplit, slotNames } from "./nutrition";
import type { DayPlan, FoodPortion, Intake, Macros, MealSlot } from "./types";

// ────────────────────────────────────────────────────────────────────────────
// Meal plan generator.
//
// Strategy per meal: anchor a protein and a vegetable at fixed sensible
// portions, then scale the starch to land on the slot's calorie target. That
// mirrors how a dietitian actually writes a Nigerian plate — the swallow is
// the dial, the protein and the vegetables are not.
// ────────────────────────────────────────────────────────────────────────────

/** Small deterministic PRNG so the same intake always yields the same plan. */
function makeRng(seed: string) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return () => {
    h ^= h << 13;
    h ^= h >>> 17;
    h ^= h << 5;
    return ((h >>> 0) % 100000) / 100000;
  };
}

/** Rotates through a list without repeating until the list is exhausted. */
function makeRotator<T>(items: T[], rng: () => number) {
  const shuffled = [...items];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  let i = 0;
  return () => {
    if (shuffled.length === 0) return undefined;
    const item = shuffled[i % shuffled.length];
    i++;
    return item;
  };
}

function roundNice(n: number) {
  if (n < 10) return Math.round(n * 2) / 2;
  return Math.round(n / 5) * 5;
}

/** Scales the numbers inside a portion string, e.g. "1 cup, 160 g" × 1.5. */
export function formatPortion(unit: string, multiplier: number) {
  if (Math.abs(multiplier - 1) < 0.06) return unit;
  return unit.replace(/(\d+(?:\.\d+)?)/g, (m) =>
    String(roundNice(parseFloat(m) * multiplier))
  );
}

function portion(food: Food, multiplier: number): FoodPortion {
  return {
    food: food.name,
    portion: formatPortion(food.unit, multiplier),
    kcal: Math.round(food.kcal * multiplier),
    proteinG: Math.round(food.proteinG * multiplier),
  };
}

const DAY_NAMES = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];

export function generateWeek(intake: Intake, targets: Macros): DayPlan[] {
  const pool = availableFoods(intake.dietStyle, intake.allergies, intake.budget);
  const rng = makeRng(
    `${intake.email}|${intake.goal}|${intake.dietStyle}|${targets.kcal}`
  );

  const slots = slotNames(intake.mealsPerDay);
  const split = mealSplit(intake.mealsPerDay);

  const by = (
    role: Food["role"],
    meal: "breakfast" | "lunch" | "dinner" | "snack"
  ) => pool.filter((f) => f.role === role && f.meals.includes(meal));

  // One rotator per (role, meal) pair keeps variety high across the week
  // without ever serving egusi twice in a day.
  const rotators = {
    bProtein: makeRotator(by("protein", "breakfast"), rng),
    bStaple: makeRotator(by("staple", "breakfast"), rng),
    bFruit: makeRotator(by("fruit", "breakfast"), rng),
    lProtein: makeRotator(by("protein", "lunch"), rng),
    lStaple: makeRotator(by("staple", "lunch"), rng),
    lVeg: makeRotator(by("veg", "lunch"), rng),
    dProtein: makeRotator(by("protein", "dinner"), rng),
    dStaple: makeRotator(by("staple", "dinner"), rng),
    dVeg: makeRotator(by("veg", "dinner"), rng),
    snack: makeRotator([...by("snack", "snack"), ...by("fruit", "snack")], rng),
  };

  /**
   * Pulls from a rotator, skipping anything already eaten today. Serving egusi
   * at both lunch and dinner is technically on-target but reads as a lazy
   * plan, so it's worth a few extra draws to avoid.
   */
  function drawUnique(
    rotator: () => Food | undefined,
    usedToday: Set<string>
  ): Food | undefined {
    let fallback: Food | undefined;
    for (let i = 0; i < 6; i++) {
      const candidate = rotator();
      if (!candidate) break;
      fallback ??= candidate;
      if (!usedToday.has(candidate.id)) {
        usedToday.add(candidate.id);
        return candidate;
      }
    }
    // Every option is already used today (a very restricted pool) — repeat
    // rather than leave the plate empty.
    return fallback;
  }

  const days: DayPlan[] = [];

  for (let d = 0; d < 7; d++) {
    const meals: MealSlot[] = [];
    const usedToday = new Set<string>();

    slots.forEach((slotDef, idx) => {
      const slotTarget = Math.round(targets.kcal * split[idx]);
      // Protein gets its own per-slot target. Sizing the protein to hit it —
      // rather than sizing everything to calories and hoping — is the
      // difference between a plan that says 200 g and a plan that delivers it.
      const slotProteinTarget = targets.proteinG * split[idx];
      const isSnack = slotDef.slot === "Snack";
      const isBreakfast = slotDef.slot.startsWith("Breakfast");
      const kind = isSnack
        ? "snack"
        : isBreakfast
          ? "breakfast"
          : idx === slots.length - 1 || slotDef.slot.includes("Dinner")
            ? "dinner"
            : "lunch";

      const items: FoodPortion[] = [];
      let note: string | undefined;

      if (kind === "snack") {
        const a = drawUnique(rotators.snack, usedToday);
        const b = drawUnique(rotators.snack, usedToday);
        let remaining = slotTarget;
        if (a) {
          const m = Math.min(2, Math.max(0.5, remaining / a.kcal));
          items.push(portion(a, m));
          remaining -= a.kcal * m;
        }
        if (b && remaining > 70) {
          items.push(portion(b, 1));
        }
        note = a?.tip;
      } else if (kind === "breakfast") {
        const protein = drawUnique(rotators.bProtein, usedToday);
        const staple = drawUnique(rotators.bStaple, usedToday);
        const fruit = drawUnique(rotators.bFruit, usedToday);

        let remaining = slotTarget;
        if (protein) {
          const m = proteinMultiplier(protein, slotProteinTarget, slotTarget);
          items.push(portion(protein, m));
          remaining -= protein.kcal * m;
        }
        if (fruit && remaining > 260) {
          items.push(portion(fruit, 1));
          remaining -= fruit.kcal;
        }
        // If the protein and vegetables have already filled the slot, drop the
        // starch rather than forcing a minimum portion and blowing the target.
        if (staple && remaining > 70) {
          items.push(portion(staple, clamp(remaining / staple.kcal, 0.25, 3)));
        }
        note = protein?.tip ?? staple?.tip;
      } else {
        const proteinRot = kind === "lunch" ? rotators.lProtein : rotators.dProtein;
        const stapleRot = kind === "lunch" ? rotators.lStaple : rotators.dStaple;
        const vegRot = kind === "lunch" ? rotators.lVeg : rotators.dVeg;

        const protein = drawUnique(proteinRot, usedToday);
        const veg = drawUnique(vegRot, usedToday);
        const staple = drawUnique(stapleRot, usedToday);

        let remaining = slotTarget;
        if (protein) {
          const m = proteinMultiplier(protein, slotProteinTarget, slotTarget);
          items.push(portion(protein, m));
          remaining -= protein.kcal * m;
        }
        if (veg) {
          // In a deficit, soups get trimmed before the protein does.
          const vegMult = intake.goal === "lose" ? 0.75 : 1;
          items.push(portion(veg, vegMult));
          remaining -= veg.kcal * vegMult;
        }
        // If the protein and vegetables have already filled the slot, drop the
        // starch rather than forcing a minimum portion and blowing the target.
        if (staple && remaining > 70) {
          items.push(portion(staple, clamp(remaining / staple.kcal, 0.25, 3)));
        }
        note = veg?.tip ?? staple?.tip ?? protein?.tip;
      }

      meals.push({
        slot: slotDef.slot,
        time: slotDef.time,
        items,
        kcal: items.reduce((s, i) => s + i.kcal, 0),
        proteinG: items.reduce((s, i) => s + i.proteinG, 0),
        note,
      });
    });

    const kcal = meals.reduce((s, m) => s + m.kcal, 0);
    const proteinG = meals.reduce((s, m) => s + m.proteinG, 0);

    days.push({
      day: `Day ${d + 1} — ${DAY_NAMES[d]}`,
      meals,
      totals: {
        kcal,
        proteinG,
        // Back-solve the remaining macros from the day's calories so the
        // printed totals stay internally consistent.
        fatG: Math.round((kcal * 0.28) / 9),
        carbsG: Math.round((kcal - proteinG * 4 - (kcal * 0.28)) / 4),
      },
    });
  }

  return days;
}

function clamp(n: number, min: number, max: number) {
  return Math.min(max, Math.max(min, n));
}

/**
 * Sizes a protein portion to hit the slot's protein target.
 *
 * Bounded at 2.2x because portions have to stay believable — nobody is eating
 * five chicken breasts in one sitting, and a plan that asks them to gets
 * ignored. Where the ceiling binds, the shortfall is real and the plan's FAQ
 * covers topping up with a shake.
 */
function proteinMultiplier(
  food: Food,
  slotProteinTarget: number,
  slotKcalTarget: number
) {
  if (food.proteinG <= 0) return 1;
  const byProtein = slotProteinTarget / food.proteinG;
  // Never let the protein dish eat more than 60% of the slot's calories. Without
  // this, scaling a low-density "protein" like akara up to the cap produces
  // things like "8.75 balls" as an entire breakfast. Lean proteins get large
  // multipliers naturally here; calorie-dense ones stay sane.
  const byKcal = food.kcal > 0 ? (slotKcalTarget * 0.65) / food.kcal : 2.2;
  return clamp(Math.min(byProtein, byKcal), 0.8, 2.2);
}

/** Rolls the week's foods up into a shopping list grouped by market section. */
export function buildGroceryList(week: DayPlan[]) {
  const names = new Set<string>();
  week.forEach((d) =>
    d.meals.forEach((m) => m.items.forEach((i) => names.add(i.food)))
  );

  const CATEGORIES: { category: string; match: RegExp }[] = [
    {
      category: "Protein — meat, fish & eggs",
      match: /chicken|fish|titus|tilapia|croaker|beef|goat|turkey|egg|prawn|sardine|stockfish|pepper soup/i,
    },
    {
      category: "Protein — beans & plant",
      match: /bean|moi moi|akara|soya|yoghurt/i,
    },
    {
      category: "Staples & grains",
      match: /rice|yam|eba|amala|wheat|oat|potato|plantain|bread|pap|couscous|spaghetti|garri/i,
    },
    {
      category: "Soups & vegetables",
      match: /soup|efo|okra|ogbono|egusi|salad|steamed|coleslaw|vegetable/i,
    },
    { category: "Fruit", match: /banana|pawpaw|watermelon|orange|apple|avocado/i },
    { category: "Snacks & drinks", match: /groundnut|cashew|corn|tiger|kunu|zobo|garden egg/i },
  ];

  // First match wins. Without this, "Moi moi (steamed bean pudding)" matches
  // both the bean-protein rule and the /steamed/ vegetable rule and gets
  // bought twice.
  const claimed = new Set<string>();
  const list = CATEGORIES.map((c) => {
    const items = [...names]
      .filter((n) => !claimed.has(n) && c.match.test(n))
      .sort();
    items.forEach((n) => claimed.add(n));
    return { category: c.category, items };
  }).filter((c) => c.items.length > 0);

  // Anything the rules missed still needs buying.
  const leftover = [...names].filter((n) => !claimed.has(n)).sort();
  if (leftover.length > 0) {
    list.push({ category: "Everything else", items: leftover });
  }

  list.push({
    category: "Always keep in the house",
    items: [
      "Fresh tomatoes, onions, tatashe & scotch bonnet",
      "Garlic, ginger, curry, thyme, bay leaf",
      "Groundnut or olive oil (measure with a tablespoon, never pour)",
      "Crayfish, locust beans (iru), stock cubes — low sodium if you can find them",
      "Lemons or limes",
      "A 1-litre water bottle you actually carry around",
    ],
  });

  return list;
}
