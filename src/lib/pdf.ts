import PDFDocument from "pdfkit";
import type { Plan } from "./engine/types";

// ────────────────────────────────────────────────────────────────────────────
// PDF generation.
//
// pdfkit with the built-in Helvetica family — no font files to ship, which is
// what keeps this working on a serverless host. The trade-off is the WinAnsi
// character set, so everything gets sanitised on the way in (see `t()`).
// ────────────────────────────────────────────────────────────────────────────

const INK = "#101C16";
const GREEN = "#0E7A4F";
const GREEN_DARK = "#0A4F34";
const AMBER = "#C97A0E";
const MUTED = "#6B7A72";
const RULE = "#DCE7E0";
const WASH = "#EFF6F2";

const PAGE = { size: "A4" as const, margin: 52 };
const W = 595.28; // A4 width in points
const H = 841.89;
const CONTENT_W = W - PAGE.margin * 2;

type Doc = InstanceType<typeof PDFDocument>;

/**
 * Helvetica's built-in AFM metrics use WinAnsi (CP1252) encoding. That covers
 * more than Latin-1 — em dashes, en dashes, bullets and curly quotes all
 * render correctly — but a few characters our copy uses do not exist in it and
 * come out as visual garbage. Those get substituted; anything else outside the
 * encoding is dropped.
 *
 * Verified by rendering each character and reading the text back out: the
 * naira sign renders as a broken bar, and arrows and ticks render as random
 * punctuation, so all three must be replaced rather than passed through.
 */
const CP1252_EXTRAS =
  "€‚ƒ„…†‡ˆ‰Š‹Œ" +
  "Ž‘’“”•–—˜™š›" +
  "œžŸ";

const OUTSIDE_ENCODING = new RegExp(
  `[^\\x20-\\x7E\\xA0-\\xFF${CP1252_EXTRAS}\\n]`,
  "g"
);

function t(input: string): string {
  return String(input)
    .replace(/₦/g, "NGN ")
    .replace(/[→➜⇒]/g, "->")
    .replace(/[←]/g, "<-")
    .replace(/[✓✔]/g, "")
    .replace(/[✗✕✖]/g, "")
    .replace(/≈/g, "~")
    .replace(/[‛]/g, "'")
    .replace(/−/g, "-")
    .replace(/⁄/g, "/")
    .replace(OUTSIDE_ENCODING, "")
    .replace(/[ \t]{2,}/g, " ");
}

export async function renderPlanPdf(plan: Plan): Promise<Buffer> {
  const doc = new PDFDocument({
    ...PAGE,
    bufferPages: true,
    info: {
      Title: `${plan.intake.name} — Personalised Plan`,
      Author: process.env.NEXT_PUBLIC_BRAND_NAME || "Health Club",
      Subject: "Personalised meal, training and fasting plan",
    },
  });

  const chunks: Buffer[] = [];
  doc.on("data", (c: Buffer) => chunks.push(c));
  const done = new Promise<Buffer>((resolve) =>
    doc.on("end", () => resolve(Buffer.concat(chunks)))
  );

  buildCover(doc, plan);
  buildNumbers(doc, plan);
  buildStrategy(doc, plan);
  buildFasting(doc, plan);
  buildMeals(doc, plan);
  buildGrocery(doc, plan);
  buildWorkout(doc, plan);
  buildHabits(doc, plan);
  buildFaq(doc, plan);
  buildDisclaimer(doc, plan);
  paginate(doc, plan);

  doc.end();
  return done;
}

// ── Layout helpers ──────────────────────────────────────────────────────────

function brand() {
  return process.env.NEXT_PUBLIC_BRAND_NAME || "Health Club";
}

function newPage(doc: Doc) {
  doc.addPage();
  doc.y = PAGE.margin;
}

/** Adds a page if less than `needed` points remain. */
function ensure(doc: Doc, needed: number) {
  if (doc.y + needed > H - PAGE.margin - 24) newPage(doc);
}

function sectionTitle(doc: Doc, kicker: string, title: string) {
  ensure(doc, 90);
  doc
    .font("Helvetica-Bold")
    .fontSize(9)
    .fillColor(GREEN)
    .text(t(kicker.toUpperCase()), PAGE.margin, doc.y, { characterSpacing: 1.4 });
  doc.moveDown(0.25);
  doc
    .font("Helvetica-Bold")
    .fontSize(21)
    .fillColor(INK)
    .text(t(title), PAGE.margin, doc.y, { width: CONTENT_W });
  doc.moveDown(0.4);
  const y = doc.y;
  doc
    .moveTo(PAGE.margin, y)
    .lineTo(PAGE.margin + 46, y)
    .lineWidth(2.5)
    .strokeColor(GREEN)
    .stroke();
  doc.y = y + 14;
}

function h3(doc: Doc, text: string, color = INK) {
  ensure(doc, 46);
  doc
    .font("Helvetica-Bold")
    .fontSize(12.5)
    .fillColor(color)
    .text(t(text), PAGE.margin, doc.y, { width: CONTENT_W });
  doc.moveDown(0.32);
}

function para(doc: Doc, text: string, opts: { size?: number; color?: string } = {}) {
  const size = opts.size ?? 10.2;
  ensure(doc, 40);
  doc
    .font("Helvetica")
    .fontSize(size)
    .fillColor(opts.color ?? "#2A3B33")
    .text(t(text), PAGE.margin, doc.y, {
      width: CONTENT_W,
      align: "left",
      lineGap: 2.4,
    });
  doc.moveDown(0.55);
}

function bullets(doc: Doc, items: string[], marker = "•") {
  items.forEach((item) => {
    ensure(doc, 34);
    const startY = doc.y;
    doc
      .font("Helvetica-Bold")
      .fontSize(10)
      .fillColor(GREEN)
      .text(t(marker), PAGE.margin, startY, { width: 14 });
    doc
      .font("Helvetica")
      .fontSize(10.2)
      .fillColor("#2A3B33")
      .text(t(item), PAGE.margin + 16, startY, {
        width: CONTENT_W - 16,
        lineGap: 2.2,
      });
    doc.moveDown(0.42);
  });
  doc.moveDown(0.2);
}

function calloutBox(doc: Doc, title: string, body: string, tone: "green" | "amber" = "green") {
  const accent = tone === "green" ? GREEN : AMBER;
  const pad = 13;
  doc.font("Helvetica").fontSize(9.8);
  const bodyH = doc.heightOfString(t(body), { width: CONTENT_W - pad * 2 - 6, lineGap: 2 });
  const boxH = bodyH + pad * 2 + 17;
  ensure(doc, boxH + 12);

  const y = doc.y;
  doc.roundedRect(PAGE.margin, y, CONTENT_W, boxH, 6).fillColor(WASH).fill();
  doc.rect(PAGE.margin, y, 3.5, boxH).fillColor(accent).fill();

  doc
    .font("Helvetica-Bold")
    .fontSize(9.5)
    .fillColor(accent)
    .text(t(title.toUpperCase()), PAGE.margin + pad + 4, y + pad, {
      width: CONTENT_W - pad * 2,
      characterSpacing: 0.9,
    });
  doc
    .font("Helvetica")
    .fontSize(9.8)
    .fillColor("#2A3B33")
    .text(t(body), PAGE.margin + pad + 4, y + pad + 15, {
      width: CONTENT_W - pad * 2 - 6,
      lineGap: 2,
    });

  doc.y = y + boxH + 14;
}

// ── Pages ───────────────────────────────────────────────────────────────────

function buildCover(doc: Doc, plan: Plan) {
  doc.rect(0, 0, W, H).fillColor("#FFFFFF").fill();
  doc.rect(0, 0, W, 300).fillColor(GREEN_DARK).fill();
  doc.rect(0, 300, W, 8).fillColor(AMBER).fill();

  doc
    .font("Helvetica-Bold")
    .fontSize(10)
    .fillColor("#8FD9B6")
    .text(t(brand().toUpperCase()), PAGE.margin, 66, { characterSpacing: 2.4 });

  const goalWord =
    plan.intake.goal === "lose"
      ? "Fat loss"
      : plan.intake.goal === "gain"
        ? "Muscle gain"
        : "Recomposition";

  doc
    .font("Helvetica-Bold")
    .fontSize(38)
    .fillColor("#FFFFFF")
    .text(t("Your personalised"), PAGE.margin, 108, { width: CONTENT_W });
  doc
    .font("Helvetica-Bold")
    .fontSize(38)
    .fillColor("#8FD9B6")
    .text(t(`${goalWord.toLowerCase()} plan`), PAGE.margin, doc.y - 6, {
      width: CONTENT_W,
    });

  doc
    .font("Helvetica")
    .fontSize(12)
    .fillColor("#C9E9D8")
    .text(
      t("Meals, training and fasting — built around your numbers, your kitchen and your week."),
      PAGE.margin,
      doc.y + 12,
      { width: CONTENT_W - 60, lineGap: 3 }
    );

  // Name plate
  const plateY = 348;
  doc.roundedRect(PAGE.margin, plateY, CONTENT_W, 84, 8).fillColor(WASH).fill();
  doc
    .font("Helvetica")
    .fontSize(9)
    .fillColor(MUTED)
    .text(t("PREPARED FOR"), PAGE.margin + 22, plateY + 20, { characterSpacing: 1.2 });
  doc
    .font("Helvetica-Bold")
    .fontSize(22)
    .fillColor(INK)
    .text(t(plan.intake.name), PAGE.margin + 22, plateY + 36);
  doc
    .font("Helvetica")
    .fontSize(9)
    .fillColor(MUTED)
    .text(
      t(
        new Date(plan.createdAt).toLocaleDateString("en-GB", {
          day: "numeric",
          month: "long",
          year: "numeric",
        })
      ),
      PAGE.margin + 22,
      plateY + 63
    );

  // Headline numbers
  const stats: [string, string][] = [
    ["Daily calories", `${plan.targets.kcal} kcal`],
    ["Daily protein", `${plan.targets.proteinG} g`],
    ["Training", `${plan.workout.daysPerWeek} days / week`],
    [
      "Target",
      plan.metrics.estimatedWeeks
        ? `${Math.abs(plan.metrics.weightToChangeKg)} kg in ~${plan.metrics.estimatedWeeks} wks`
        : `Hold ${plan.intake.weightKg} kg`,
    ],
  ];

  let sy = 468;
  stats.forEach(([label, value], i) => {
    const x = PAGE.margin + (i % 2) * (CONTENT_W / 2);
    const y = sy + Math.floor(i / 2) * 76;
    doc
      .font("Helvetica")
      .fontSize(9)
      .fillColor(MUTED)
      .text(t(label.toUpperCase()), x, y, { characterSpacing: 1 });
    doc
      .font("Helvetica-Bold")
      .fontSize(19)
      .fillColor(GREEN)
      .text(t(value), x, y + 15, { width: CONTENT_W / 2 - 16 });
  });
  sy += 152;

  doc
    .moveTo(PAGE.margin, sy + 10)
    .lineTo(W - PAGE.margin, sy + 10)
    .lineWidth(1)
    .strokeColor(RULE)
    .stroke();

  doc
    .font("Helvetica")
    .fontSize(9)
    .fillColor(MUTED)
    .text(
      t(
        "This plan is general nutrition and exercise information, not medical advice. Read the full note on the last page before you start."
      ),
      PAGE.margin,
      sy + 26,
      { width: CONTENT_W, lineGap: 2 }
    );

  doc
    .font("Helvetica")
    .fontSize(8.5)
    .fillColor(MUTED)
    .text(t(`Plan reference ${plan.id}`), PAGE.margin, H - 78, { width: CONTENT_W });
}

function buildNumbers(doc: Doc, plan: Plan) {
  newPage(doc);
  sectionTitle(doc, "Section 1", "Your numbers");

  const m = plan.metrics;
  const tg = plan.targets;

  // Metric grid
  const rows: [string, string, string][] = [
    ["BMI", `${m.bmi}`, m.bmiCategory],
    ["Resting metabolic rate", `${m.bmr} kcal`, "What you burn doing nothing at all"],
    ["Daily energy burn", `${m.tdee} kcal`, "Including your activity level"],
    [
      "Healthy weight range",
      `${m.healthyWeightRange[0]} - ${m.healthyWeightRange[1]} kg`,
      "For your height",
    ],
    ["Water", `${m.waterLitres} litres/day`, "More on training days and hot days"],
  ];

  rows.forEach(([label, value, note]) => {
    ensure(doc, 34);
    const y = doc.y;
    doc.font("Helvetica").fontSize(10.2).fillColor("#2A3B33").text(t(label), PAGE.margin, y, { width: 190 });
    doc.font("Helvetica-Bold").fontSize(10.6).fillColor(GREEN).text(t(value), PAGE.margin + 195, y, { width: 110 });
    doc.font("Helvetica").fontSize(9.2).fillColor(MUTED).text(t(note), PAGE.margin + 310, y + 1, { width: CONTENT_W - 310 });
    const nextY = Math.max(doc.y, y + 16);
    doc.moveTo(PAGE.margin, nextY + 5).lineTo(W - PAGE.margin, nextY + 5).lineWidth(0.6).strokeColor(RULE).stroke();
    doc.y = nextY + 13;
  });

  doc.moveDown(0.6);
  h3(doc, "Your daily targets");

  const macros: [string, string, string][] = [
    ["Calories", `${tg.kcal}`, "kcal"],
    ["Protein", `${tg.proteinG}`, "g"],
    ["Carbohydrate", `${tg.carbsG}`, "g"],
    ["Fat", `${tg.fatG}`, "g"],
  ];

  ensure(doc, 96);
  const boxY = doc.y;
  const boxW = CONTENT_W / 4;
  macros.forEach(([label, value, unit], i) => {
    const x = PAGE.margin + i * boxW;
    doc.roundedRect(x + 3, boxY, boxW - 6, 74, 6).fillColor(WASH).fill();
    doc.font("Helvetica").fontSize(8.5).fillColor(MUTED)
      .text(t(label.toUpperCase()), x + 3, boxY + 15, { width: boxW - 6, align: "center", characterSpacing: 0.8 });
    doc.font("Helvetica-Bold").fontSize(22).fillColor(GREEN)
      .text(t(value), x + 3, boxY + 30, { width: boxW - 6, align: "center" });
    doc.font("Helvetica").fontSize(8.5).fillColor(MUTED)
      .text(t(unit), x + 3, boxY + 56, { width: boxW - 6, align: "center" });
  });
  doc.y = boxY + 90;

  if (m.estimatedWeeks && m.targetDate) {
    calloutBox(
      doc,
      "Your timeline",
      `At this rate you reach your target around ${m.targetDate} — about ${m.estimatedWeeks} weeks from today. That assumes you hit the plan roughly 80% of the time, which is the realistic bar. Nobody hits 100%, and the plan is built expecting you won't.`
    );
  }

  calloutBox(
    doc,
    "How to read the meal plans",
    "Portions are given in cups, wraps and grams. You do not need a kitchen scale, but weighing your staples for the first week will recalibrate your eye faster than anything else. Most people are out by 40-60% on rice and swallow.",
    "amber"
  );
}

function buildStrategy(doc: Doc, plan: Plan) {
  newPage(doc);
  sectionTitle(doc, "Section 2", "The strategy");
  para(doc, plan.strategy, { size: 10.6 });

  doc.moveDown(0.4);
  h3(doc, "The six habits that carry the plan");
  para(
    doc,
    "If you only take six things from this document, take these. They do more work than any specific meal on the list.",
    { color: MUTED, size: 9.8 }
  );
  bullets(doc, plan.habits);
}

function buildFasting(doc: Doc, plan: Plan) {
  newPage(doc);
  const f = plan.fasting;
  sectionTitle(doc, "Section 3", f.recommended ? "Your fasting protocol" : "Meal timing");

  h3(doc, f.protocol, f.recommended ? GREEN : INK);
  para(doc, f.window, { color: MUTED });

  if (f.rampUp.length > 0) {
    h3(doc, "How to ease into it");
    bullets(doc, f.rampUp, "•");
  }

  h3(doc, f.recommended ? "Your schedule" : "Your eating pattern");
  bullets(doc, f.schedule);

  if (f.rules.length > 0) {
    h3(doc, "The rules");
    bullets(doc, f.rules);
  }

  if (f.recommended && f.breakFastWith !== "n/a") {
    calloutBox(doc, "Breaking the fast", f.breakFastWith);
  }

  f.warnings.forEach((w) => calloutBox(doc, "Important", w, "amber"));
}

function buildMeals(doc: Doc, plan: Plan) {
  newPage(doc);
  sectionTitle(doc, "Section 4", "Your 7-day meal plan");
  para(
    doc,
    `Every day below lands within about 100 kcal of your ${plan.targets.kcal} kcal target. Days are interchangeable — if Thursday's food is easier to cook on Monday, swap them. The week is a menu, not a sentence.`,
    { color: MUTED }
  );
  doc.moveDown(0.3);

  if (plan.proteinGap) {
    calloutBox(
      doc,
      "Closing your protein gap",
      plan.proteinGap.advice.join(" "),
      "amber"
    );
  }

  plan.week.forEach((day, idx) => {
    ensure(doc, 190);
    if (idx > 0) doc.moveDown(0.4);

    // Day header bar
    const y = doc.y;
    doc.roundedRect(PAGE.margin, y, CONTENT_W, 26, 4).fillColor(GREEN_DARK).fill();
    doc.font("Helvetica-Bold").fontSize(11).fillColor("#FFFFFF")
      .text(t(day.day), PAGE.margin + 12, y + 8, { width: CONTENT_W - 200 });
    doc.font("Helvetica").fontSize(9.2).fillColor("#8FD9B6")
      .text(t(`${day.totals.kcal} kcal  ·  ${day.totals.proteinG} g protein`), PAGE.margin, y + 9, {
        width: CONTENT_W - 12,
        align: "right",
      });
    doc.y = y + 34;

    day.meals.forEach((meal) => {
      ensure(doc, 62);
      const my = doc.y;
      doc.font("Helvetica-Bold").fontSize(10).fillColor(INK)
        .text(t(meal.slot), PAGE.margin + 4, my, { width: 200 });
      doc.font("Helvetica").fontSize(8.8).fillColor(MUTED)
        .text(t(`${meal.time}   ·   ${meal.kcal} kcal   ·   ${meal.proteinG} g protein`), PAGE.margin + 4, my, {
          width: CONTENT_W - 8,
          align: "right",
        });
      doc.y = my + 14;

      meal.items.forEach((item) => {
        ensure(doc, 22);
        const iy = doc.y;
        doc.font("Helvetica").fontSize(9.8).fillColor("#2A3B33")
          .text(t(item.food), PAGE.margin + 16, iy, { width: 260 });
        const afterName = doc.y;
        doc.font("Helvetica").fontSize(9.4).fillColor(GREEN)
          .text(t(item.portion), PAGE.margin + 286, iy, { width: 132 });
        doc.font("Helvetica").fontSize(9.4).fillColor(MUTED)
          .text(t(`${item.kcal} kcal`), PAGE.margin + 4, iy, {
            width: CONTENT_W - 8,
            align: "right",
          });
        doc.y = Math.max(afterName, iy + 12) + 2;
      });

      if (meal.note) {
        ensure(doc, 26);
        doc.font("Helvetica-Oblique").fontSize(8.8).fillColor(AMBER)
          .text(t(`Tip: ${meal.note}`), PAGE.margin + 16, doc.y + 2, {
            width: CONTENT_W - 24,
            lineGap: 1.5,
          });
        doc.moveDown(0.3);
      }
      doc.moveDown(0.35);
    });
  });
}

function buildGrocery(doc: Doc, plan: Plan) {
  newPage(doc);
  sectionTitle(doc, "Section 5", "Your market list");
  para(
    doc,
    "One trip, one week. Buy protein in bulk and portion it at home — it is consistently the cheapest way to eat this way in Nigeria.",
    { color: MUTED }
  );
  doc.moveDown(0.3);

  plan.groceryList.forEach((group) => {
    ensure(doc, 70);
    h3(doc, group.category, GREEN);
    group.items.forEach((item) => {
      ensure(doc, 20);
      const y = doc.y;
      doc.roundedRect(PAGE.margin + 2, y + 1, 10, 10, 2).lineWidth(1).strokeColor(GREEN).stroke();
      doc.font("Helvetica").fontSize(9.8).fillColor("#2A3B33")
        .text(t(item), PAGE.margin + 20, y, { width: CONTENT_W - 22 });
      doc.y = Math.max(doc.y, y + 14) + 3;
    });
    doc.moveDown(0.5);
  });
}

function buildWorkout(doc: Doc, plan: Plan) {
  newPage(doc);
  const w = plan.workout;
  sectionTitle(doc, "Section 6", "Your training plan");

  const placeLabel =
    w.place === "gym" ? "Gym" : w.place === "home" ? "Home with dumbbells or bands" : "Bodyweight, no equipment";

  para(doc, `${w.split} split  ·  ${w.daysPerWeek} sessions a week  ·  ${placeLabel}`, {
    color: GREEN,
    size: 11,
  });
  calloutBox(doc, "Progression — the part that matters", w.progression);

  w.days.forEach((day) => {
    ensure(doc, 210);
    doc.moveDown(0.2);
    const y = doc.y;
    doc.roundedRect(PAGE.margin, y, CONTENT_W, 26, 4).fillColor(GREEN_DARK).fill();
    doc.font("Helvetica-Bold").fontSize(11).fillColor("#FFFFFF")
      .text(t(`${day.day} — ${day.focus}`), PAGE.margin + 12, y + 8, { width: CONTENT_W - 90 });
    doc.font("Helvetica").fontSize(9).fillColor("#8FD9B6")
      .text(t(`~${day.durationMin} min`), PAGE.margin, y + 9, { width: CONTENT_W - 12, align: "right" });
    doc.y = y + 34;

    doc.font("Helvetica-Oblique").fontSize(9).fillColor(MUTED)
      .text(t(`Warm-up: ${day.warmup}`), PAGE.margin + 4, doc.y, { width: CONTENT_W - 8, lineGap: 1.5 });
    doc.moveDown(0.5);

    day.exercises.forEach((ex, i) => {
      ensure(doc, 40);
      const ey = doc.y;
      doc.font("Helvetica-Bold").fontSize(9.5).fillColor(GREEN)
        .text(t(`${i + 1}.`), PAGE.margin + 4, ey, { width: 16 });
      doc.font("Helvetica-Bold").fontSize(10).fillColor(INK)
        .text(t(ex.name), PAGE.margin + 22, ey, { width: 300 });
      const afterName = doc.y;
      doc.font("Helvetica-Bold").fontSize(9.6).fillColor(GREEN)
        .text(t(ex.sets), PAGE.margin + 330, ey, { width: 90 });
      doc.font("Helvetica").fontSize(9).fillColor(MUTED)
        .text(t(`rest ${ex.rest}`), PAGE.margin + 4, ey, { width: CONTENT_W - 8, align: "right" });
      doc.y = Math.max(afterName, ey + 12);
      doc.font("Helvetica").fontSize(8.8).fillColor(MUTED)
        .text(t(ex.cue), PAGE.margin + 22, doc.y + 1, { width: CONTENT_W - 30, lineGap: 1.4 });
      doc.moveDown(0.45);
    });

    if (day.finisher) {
      ensure(doc, 30);
      doc.font("Helvetica-Bold").fontSize(9).fillColor(AMBER)
        .text(t(`Finisher: ${day.finisher}`), PAGE.margin + 4, doc.y, {
          width: CONTENT_W - 8,
          lineGap: 1.5,
        });
      doc.moveDown(0.4);
    }
  });

  ensure(doc, 200);
  doc.moveDown(0.5);
  h3(doc, "Four weeks of progression");
  bullets(doc, w.weeklyProgression, "•");
  calloutBox(doc, "Rest days", w.restDayGuidance);
}

function buildHabits(doc: Doc, plan: Plan) {
  newPage(doc);
  sectionTitle(doc, "Section 7", "Tracking progress");
  para(
    doc,
    "Measuring the wrong thing is why most people quit in week three. The scale alone will lie to you for weeks at a time. Track these five instead.",
    { color: MUTED }
  );
  bullets(doc, plan.tracking);

  doc.moveDown(0.4);
  h3(doc, "Your 4-week log");
  para(doc, "Print this page or copy it into your notes. Fill it in every Sunday morning.", {
    color: MUTED,
    size: 9.5,
  });

  ensure(doc, 170);
  const cols = ["Week", "Weight (kg)", "Waist (cm)", "Sessions done", "Energy /5"];
  const colW = CONTENT_W / cols.length;
  let ty = doc.y + 4;

  doc.rect(PAGE.margin, ty, CONTENT_W, 24).fillColor(GREEN_DARK).fill();
  cols.forEach((c, i) => {
    doc.font("Helvetica-Bold").fontSize(9).fillColor("#FFFFFF")
      .text(t(c), PAGE.margin + i * colW, ty + 8, { width: colW, align: "center" });
  });
  ty += 24;

  for (let r = 0; r < 5; r++) {
    const label = r === 0 ? "Start" : `Week ${r}`;
    doc.rect(PAGE.margin, ty, CONTENT_W, 26)
      .fillColor(r % 2 === 0 ? "#FFFFFF" : WASH)
      .fill();
    doc.font("Helvetica").fontSize(9.5).fillColor(INK)
      .text(t(label), PAGE.margin, ty + 9, { width: colW, align: "center" });
    for (let c = 1; c < cols.length; c++) {
      doc.moveTo(PAGE.margin + c * colW, ty).lineTo(PAGE.margin + c * colW, ty + 26)
        .lineWidth(0.5).strokeColor(RULE).stroke();
    }
    doc.moveTo(PAGE.margin, ty + 26).lineTo(W - PAGE.margin, ty + 26)
      .lineWidth(0.5).strokeColor(RULE).stroke();
    ty += 26;
  }
  doc.rect(PAGE.margin, doc.y + 4, CONTENT_W, ty - doc.y - 4)
    .lineWidth(0.8).strokeColor(RULE).stroke();
  doc.y = ty + 16;
}

function buildFaq(doc: Doc, plan: Plan) {
  newPage(doc);
  sectionTitle(doc, "Section 8", "Questions you're about to have");

  plan.faq.forEach((item) => {
    ensure(doc, 78);
    doc.font("Helvetica-Bold").fontSize(11).fillColor(GREEN)
      .text(t(item.q), PAGE.margin, doc.y, { width: CONTENT_W });
    doc.moveDown(0.28);
    doc.font("Helvetica").fontSize(10).fillColor("#2A3B33")
      .text(t(item.a), PAGE.margin, doc.y, { width: CONTENT_W, lineGap: 2.4 });
    doc.moveDown(0.85);
  });
}

function buildDisclaimer(doc: Doc, plan: Plan) {
  ensure(doc, 300);
  doc.moveDown(0.6);
  sectionTitle(doc, "Please read", "Before you start");
  bullets(doc, plan.disclaimers);

  doc.moveDown(0.6);
  const y = doc.y;
  ensure(doc, 90);
  doc.roundedRect(PAGE.margin, y, CONTENT_W, 72, 6).fillColor(GREEN_DARK).fill();
  doc.font("Helvetica-Bold").fontSize(13).fillColor("#FFFFFF")
    .text(t("One last thing"), PAGE.margin + 20, y + 17, { width: CONTENT_W - 40 });
  doc.font("Helvetica").fontSize(9.6).fillColor("#C9E9D8")
    .text(
      t(
        "The best plan is the one you're still following in March. Aim for 80%, forgive the other 20%, and give it twelve weeks before you judge it."
      ),
      PAGE.margin + 20,
      y + 36,
      { width: CONTENT_W - 40, lineGap: 2 }
    );
  doc.y = y + 86;
}

function paginate(doc: Doc, plan: Plan) {
  const range = doc.bufferedPageRange();
  for (let i = range.start; i < range.start + range.count; i++) {
    doc.switchToPage(i);
    if (i === range.start) continue; // no footer on the cover

    // Writing into the bottom margin requires temporarily removing it,
    // otherwise pdfkit helpfully adds another page.
    const saved = doc.page.margins.bottom;
    doc.page.margins.bottom = 0;

    doc.moveTo(PAGE.margin, H - 46).lineTo(W - PAGE.margin, H - 46)
      .lineWidth(0.5).strokeColor(RULE).stroke();

    doc.font("Helvetica").fontSize(8).fillColor(MUTED)
      .text(t(`${brand()}  ·  Plan for ${plan.intake.name}`), PAGE.margin, H - 38, {
        width: CONTENT_W / 2,
        lineBreak: false,
      });
    doc.font("Helvetica").fontSize(8).fillColor(MUTED)
      .text(t(`${i - range.start + 1} / ${range.count - 1}`), PAGE.margin, H - 38, {
        width: CONTENT_W,
        align: "right",
        lineBreak: false,
      });

    doc.page.margins.bottom = saved;
  }
}
