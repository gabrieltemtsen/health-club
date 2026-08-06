"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { Preview } from "@/lib/engine";
import {
  Field,
  GhostButton,
  OptionCard,
  PrimaryButton,
  Spinner,
  inputClass,
} from "./ui";

// ────────────────────────────────────────────────────────────────────────────
// The whole funnel: 8 question steps → free preview → paywall.
//
// Design rules this follows:
//   • One decision per screen. Nothing that needs scrolling on a phone.
//   • Tapping an option advances automatically. No "Next" hunting.
//   • Answers survive a refresh (sessionStorage), because people do refresh.
//   • The email is asked for last, once they're invested.
// ────────────────────────────────────────────────────────────────────────────

type Answers = Record<string, string | number | boolean | string[] | undefined>;

const STORAGE_KEY = "hc-answers-v1";

const TOTAL_STEPS = 8;

export default function Flow({ price }: { price: string }) {
  const [step, setStep] = useState(0);
  const [a, setA] = useState<Answers>({
    pace: "steady",
    mealsPerDay: 3,
    daysPerWeek: 3,
    experience: "beginner",
    dietStyle: "everything",
    budget: "low",
    trainingPlace: "none",
    healthFlags: [],
    wantsFasting: true,
  });
  const [errors, setErrors] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [orderId, setOrderId] = useState<string | null>(null);
  const topRef = useRef<HTMLDivElement>(null);

  // Restore in-progress answers.
  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(STORAGE_KEY);
      if (saved) setA((prev) => ({ ...prev, ...JSON.parse(saved) }));
    } catch {
      /* private browsing, no storage — not worth handling */
    }
  }, []);

  useEffect(() => {
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(a));
    } catch {
      /* ignore */
    }
  }, [a]);

  useEffect(() => {
    topRef.current?.scrollIntoView({ block: "start", behavior: "smooth" });
  }, [step, preview]);

  const set = (key: string, value: Answers[string]) =>
    setA((prev) => ({ ...prev, [key]: value }));

  /** Sets a value and advances — used by single-choice cards. */
  const setNext = (key: string, value: Answers[string]) => {
    setA((prev) => ({ ...prev, [key]: value }));
    setErrors([]);
    setTimeout(() => setStep((s) => Math.min(TOTAL_STEPS - 1, s + 1)), 160);
  };

  const back = () => {
    setErrors([]);
    setStep((s) => Math.max(0, s - 1));
  };

  const next = () => {
    const problems = validateStep(step, a);
    if (problems.length) return setErrors(problems);
    setErrors([]);
    setStep((s) => Math.min(TOTAL_STEPS - 1, s + 1));
  };

  async function submit() {
    const problems = validateStep(step, a);
    if (problems.length) return setErrors(problems);

    setLoading(true);
    setErrors([]);
    try {
      const res = await fetch("/api/preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...a,
          source: new URLSearchParams(window.location.search).get("ref") ?? undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setErrors(json.errors ?? [json.error ?? "Something went wrong."]);
        return;
      }
      setPreview(json.preview);
      setOrderId(json.orderId);
    } catch {
      setErrors(["We couldn't reach the server. Check your connection and try again."]);
    } finally {
      setLoading(false);
    }
  }

  if (preview && orderId) {
    return (
      <div ref={topRef} className="scroll-mt-6">
        <PreviewPanel
          preview={preview}
          orderId={orderId}
          price={price}
          onRestart={() => {
            setPreview(null);
            setOrderId(null);
            setStep(0);
          }}
        />
      </div>
    );
  }

  const goal = a.goal as string | undefined;

  return (
    <div ref={topRef} className="scroll-mt-6">
      <div className="rounded-2xl border border-[var(--color-rule)] bg-white p-5 shadow-sm sm:p-8">
        {/* Progress */}
        <div className="mb-7">
          <div className="mb-2 flex items-baseline justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-[var(--color-green)]">
              Step {step + 1} of {TOTAL_STEPS}
            </span>
            <span className="text-xs text-[var(--color-muted)]">
              About {Math.max(1, TOTAL_STEPS - step - 1)} min left
            </span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-[var(--color-rule)]">
            <div
              className="h-full rounded-full bg-[var(--color-green)] transition-all duration-500"
              style={{ width: `${((step + 1) / TOTAL_STEPS) * 100}%` }}
            />
          </div>
        </div>

        <div key={step} className="animate-fade-up">
          {step === 0 && <StepGoal value={goal} onPick={(v) => setNext("goal", v)} />}
          {step === 1 && <StepBody a={a} set={set} />}
          {step === 2 && <StepTarget a={a} set={set} setNext={setNext} />}
          {step === 3 && (
            <StepActivity value={a.activity as string} onPick={(v) => setNext("activity", v)} />
          )}
          {step === 4 && <StepTraining a={a} set={set} setNext={setNext} />}
          {step === 5 && <StepFood a={a} set={set} />}
          {step === 6 && <StepHealth a={a} set={set} />}
          {step === 7 && <StepContact a={a} set={set} />}
        </div>

        {errors.length > 0 && (
          <div
            role="alert"
            className="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
          >
            <ul className="space-y-1">
              {errors.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          </div>
        )}

        <div className="mt-7 flex items-center justify-between gap-3 border-t border-[var(--color-rule)] pt-5">
          {step > 0 ? (
            <GhostButton onClick={back}>← Back</GhostButton>
          ) : (
            <span className="text-sm text-[var(--color-muted)]">
              Free. No account needed.
            </span>
          )}

          {step === TOTAL_STEPS - 1 ? (
            <PrimaryButton onClick={submit} disabled={loading}>
              {loading ? (
                <>
                  <Spinner /> Building your plan…
                </>
              ) : (
                <>See my free results →</>
              )}
            </PrimaryButton>
          ) : step === 0 ? null : (
            <PrimaryButton onClick={next}>Continue →</PrimaryButton>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Steps ───────────────────────────────────────────────────────────────────

function StepHead({ title, sub }: { title: string; sub?: string }) {
  return (
    <div className="mb-6">
      <h2 className="text-2xl font-bold leading-tight text-[var(--color-ink)] sm:text-[28px]">
        {title}
      </h2>
      {sub ? (
        <p className="mt-2 text-[15px] leading-relaxed text-[var(--color-muted)]">{sub}</p>
      ) : null}
    </div>
  );
}

function StepGoal({
  value,
  onPick,
}: {
  value?: string;
  onPick: (v: string) => void;
}) {
  return (
    <>
      <StepHead
        title="What are you trying to do?"
        sub="Everything else in your plan follows from this one answer."
      />
      <div className="space-y-3">
        <OptionCard
          selected={value === "lose"}
          onClick={() => onPick("lose")}
          icon="↓"
          title="Lose weight"
          subtitle="Drop fat while keeping the muscle you already have"
        />
        <OptionCard
          selected={value === "gain"}
          onClick={() => onPick("gain")}
          icon="↑"
          title="Gain weight"
          subtitle="Add size and strength without just getting fat"
        />
        <OptionCard
          selected={value === "maintain"}
          onClick={() => onPick("maintain")}
          icon="↔"
          title="Stay the same weight, look better"
          subtitle="Trade fat for muscle at the weight you're at"
        />
      </div>
    </>
  );
}

function StepBody({ a, set }: { a: Answers; set: (k: string, v: Answers[string]) => void }) {
  return (
    <>
      <StepHead
        title="Tell us about your body"
        sub="These four numbers decide your calorie target. Be honest — a flattering weight just gives you the wrong plan."
      />
      <div className="space-y-5">
        <div>
          <span className="mb-2 block text-sm font-semibold">Sex</span>
          <div className="grid grid-cols-2 gap-3">
            <OptionCard compact selected={a.sex === "female"} onClick={() => set("sex", "female")} title="Female" />
            <OptionCard compact selected={a.sex === "male"} onClick={() => set("sex", "male")} title="Male" />
          </div>
          <p className="mt-2 text-sm text-[var(--color-muted)]">
            Male and female bodies burn energy at measurably different rates, so this
            changes the formula. It&apos;s the only reason we ask.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Age" suffix="yrs">
            <input
              className={inputClass}
              type="number"
              inputMode="numeric"
              min={13}
              max={90}
              placeholder="28"
              value={(a.age as string) ?? ""}
              onChange={(e) => set("age", e.target.value)}
            />
          </Field>
          <Field label="Height" suffix="cm">
            <input
              className={inputClass}
              type="number"
              inputMode="numeric"
              min={120}
              max={230}
              placeholder="170"
              value={(a.heightCm as string) ?? ""}
              onChange={(e) => set("heightCm", e.target.value)}
            />
          </Field>
          <Field label="Weight" suffix="kg">
            <input
              className={inputClass}
              type="number"
              inputMode="decimal"
              min={30}
              max={300}
              placeholder="78"
              value={(a.weightKg as string) ?? ""}
              onChange={(e) => set("weightKg", e.target.value)}
            />
          </Field>
        </div>
      </div>
    </>
  );
}

function StepTarget({
  a,
  set,
  setNext,
}: {
  a: Answers;
  set: (k: string, v: Answers[string]) => void;
  setNext: (k: string, v: Answers[string]) => void;
}) {
  const goal = a.goal as string;
  const maintaining = goal === "maintain";

  return (
    <>
      <StepHead
        title={maintaining ? "How hard do you want to push?" : "Where are you heading?"}
        sub={
          maintaining
            ? "You're staying at your current weight, so this just sets how aggressive the training side is."
            : "Leave the target blank if you're not sure — we'll pick a healthy one for your height."
        }
      />

      <div className="space-y-5">
        {!maintaining && (
          <Field
            label="Target weight (optional)"
            suffix="kg"
            hint="A number you'd be genuinely happy at, not a number from a magazine."
          >
            <input
              className={inputClass}
              type="number"
              inputMode="decimal"
              min={30}
              max={300}
              placeholder="—"
              value={(a.targetWeightKg as string) ?? ""}
              onChange={(e) => set("targetWeightKg", e.target.value)}
            />
          </Field>
        )}

        <div>
          <span className="mb-2 block text-sm font-semibold">How fast?</span>
          <div className="space-y-3">
            <OptionCard
              selected={a.pace === "gentle"}
              onClick={() => setNext("pace", "gentle")}
              title="Gently"
              subtitle={
                goal === "gain"
                  ? "Slow and lean. Barely any fat gain, but it takes patience."
                  : "Barely notice you're dieting. Slowest, and by far the easiest to stick to."
              }
            />
            <OptionCard
              selected={a.pace === "steady"}
              onClick={() => setNext("pace", "steady")}
              title="Steadily — recommended"
              subtitle={
                goal === "gain"
                  ? "About 0.25 kg a week. The rate muscle actually gets built at."
                  : "About 0.5 kg a week. The rate most people can hold for months."
              }
            />
            <OptionCard
              selected={a.pace === "fast"}
              onClick={() => setNext("pace", "fast")}
              title="As fast as is safe"
              subtitle="Noticeably harder. We still won't take you past what's healthy — there's a floor built into the maths."
            />
          </div>
        </div>
      </div>
    </>
  );
}

function StepActivity({
  value,
  onPick,
}: {
  value?: string;
  onPick: (v: string) => void;
}) {
  return (
    <>
      <StepHead
        title="How much do you move in a normal week?"
        sub="Not counting the training you're about to start. Just your life as it is now — and most people overestimate this."
      />
      <div className="space-y-3">
        <OptionCard
          selected={value === "sedentary"}
          onClick={() => onPick("sedentary")}
          title="Mostly sitting"
          subtitle="Desk job or working from home, car everywhere, little walking"
        />
        <OptionCard
          selected={value === "light"}
          onClick={() => onPick("light")}
          title="Lightly active"
          subtitle="Some walking most days, or exercise 1–3 times a week"
        />
        <OptionCard
          selected={value === "moderate"}
          onClick={() => onPick("moderate")}
          title="Moderately active"
          subtitle="On your feet a fair bit, or exercise 3–5 times a week"
        />
        <OptionCard
          selected={value === "very"}
          onClick={() => onPick("very")}
          title="Very active"
          subtitle="Hard exercise 6–7 days a week"
        />
        <OptionCard
          selected={value === "athlete"}
          onClick={() => onPick("athlete")}
          title="Physically demanding job"
          subtitle="Manual labour, or training twice a day"
        />
      </div>
    </>
  );
}

function StepTraining({
  a,
  set,
  setNext,
}: {
  a: Answers;
  set: (k: string, v: Answers[string]) => void;
  setNext: (k: string, v: Answers[string]) => void;
}) {
  return (
    <>
      <StepHead
        title="Where will you train?"
        sub="Your workout plan is written for the equipment you actually have."
      />
      <div className="space-y-3">
        <OptionCard
          selected={a.trainingPlace === "none"}
          onClick={() => set("trainingPlace", "none")}
          title="At home, no equipment"
          subtitle="Bodyweight only. Perfectly capable of getting you results."
        />
        <OptionCard
          selected={a.trainingPlace === "home"}
          onClick={() => set("trainingPlace", "home")}
          title="At home, some equipment"
          subtitle="Dumbbells, resistance bands, a bench — anything like that"
        />
        <OptionCard
          selected={a.trainingPlace === "gym"}
          onClick={() => set("trainingPlace", "gym")}
          title="A gym"
          subtitle="Full range of machines and free weights"
        />
      </div>

      <div className="mt-6">
        <span className="mb-2 block text-sm font-semibold">
          How many days a week can you realistically train?
        </span>
        <div className="grid grid-cols-6 gap-2">
          {[2, 3, 4, 5, 6].map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => set("daysPerWeek", d)}
              className={`rounded-xl border-2 py-3 font-semibold transition-colors ${
                a.daysPerWeek === d
                  ? "border-[var(--color-green)] bg-[var(--color-wash)] text-[var(--color-green-dark)]"
                  : "border-[var(--color-rule)] bg-white hover:border-[var(--color-green-light)]"
              }`}
            >
              {d}
            </button>
          ))}
        </div>
        <p className="mt-2 text-sm text-[var(--color-muted)]">
          Pick the number you&apos;ll still hit in week six, not the number you want
          to be true. Three consistent days beats five you abandon.
        </p>
      </div>

      <div className="mt-6">
        <span className="mb-2 block text-sm font-semibold">How much lifting experience?</span>
        <div className="grid gap-3 sm:grid-cols-3">
          <OptionCard compact selected={a.experience === "beginner"} onClick={() => set("experience", "beginner")} title="New to it" />
          <OptionCard compact selected={a.experience === "intermediate"} onClick={() => set("experience", "intermediate")} title="Some" />
          <OptionCard
            compact
            selected={a.experience === "advanced"}
            onClick={() => setNext("experience", "advanced")}
            title="Experienced"
          />
        </div>
      </div>
    </>
  );
}

function StepFood({ a, set }: { a: Answers; set: (k: string, v: Answers[string]) => void }) {
  const allergies = (a.allergies as string[]) ?? [];
  const toggle = (tag: string) =>
    set(
      "allergies",
      allergies.includes(tag) ? allergies.filter((t) => t !== tag) : [...allergies, tag]
    );

  return (
    <>
      <StepHead
        title="How do you eat?"
        sub="Your meals are built from food you can buy at any Nigerian market."
      />

      <div className="space-y-6">
        <div>
          <span className="mb-2 block text-sm font-semibold">Anything you don&apos;t eat?</span>
          <div className="space-y-3">
            <OptionCard compact selected={a.dietStyle === "everything"} onClick={() => set("dietStyle", "everything")} title="I eat everything" />
            <OptionCard compact selected={a.dietStyle === "no-pork"} onClick={() => set("dietStyle", "no-pork")} title="No pork" />
            <OptionCard compact selected={a.dietStyle === "pescatarian"} onClick={() => set("dietStyle", "pescatarian")} title="Fish, but no meat" />
            <OptionCard compact selected={a.dietStyle === "vegetarian"} onClick={() => set("dietStyle", "vegetarian")} title="Vegetarian" />
            <OptionCard compact selected={a.dietStyle === "vegan"} onClick={() => set("dietStyle", "vegan")} title="Vegan" />
          </div>
        </div>

        <div>
          <span className="mb-2 block text-sm font-semibold">
            Any allergies? <span className="font-normal text-[var(--color-muted)]">(tap any that apply)</span>
          </span>
          <div className="flex flex-wrap gap-2">
            {["nuts", "dairy", "egg", "fish", "shellfish", "soy", "gluten"].map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => toggle(tag)}
                className={`rounded-full border-2 px-4 py-2 text-sm font-medium capitalize transition-colors ${
                  allergies.includes(tag)
                    ? "border-[var(--color-green)] bg-[var(--color-wash)] text-[var(--color-green-dark)]"
                    : "border-[var(--color-rule)] bg-white text-[var(--color-muted)] hover:border-[var(--color-green-light)]"
                }`}
              >
                {tag}
              </button>
            ))}
          </div>
        </div>

        <div>
          <span className="mb-2 block text-sm font-semibold">Food budget</span>
          <div className="grid gap-3 sm:grid-cols-3">
            <OptionCard compact selected={a.budget === "low"} onClick={() => set("budget", "low")} title="Tight" subtitle="Beans, eggs, titus" />
            <OptionCard compact selected={a.budget === "medium"} onClick={() => set("budget", "medium")} title="Moderate" subtitle="Chicken, tilapia" />
            <OptionCard compact selected={a.budget === "high"} onClick={() => set("budget", "high")} title="Comfortable" subtitle="Anything" />
          </div>
        </div>

        <div>
          <span className="mb-2 block text-sm font-semibold">Meals a day you prefer</span>
          <div className="grid grid-cols-3 gap-3">
            {[2, 3, 4].map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => set("mealsPerDay", n)}
                className={`rounded-xl border-2 py-3 font-semibold transition-colors ${
                  a.mealsPerDay === n
                    ? "border-[var(--color-green)] bg-[var(--color-wash)] text-[var(--color-green-dark)]"
                    : "border-[var(--color-rule)] bg-white hover:border-[var(--color-green-light)]"
                }`}
              >
                {n} {n === 4 ? "+ snack" : ""}
              </button>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}

const HEALTH_OPTIONS: { id: string; label: string }[] = [
  { id: "pregnant", label: "Pregnant" },
  { id: "breastfeeding", label: "Breastfeeding" },
  { id: "diabetes", label: "Diabetes" },
  { id: "hypertension", label: "High blood pressure" },
  { id: "ulcer", label: "Ulcer" },
  { id: "thyroid", label: "Thyroid condition" },
  { id: "eating-disorder-history", label: "History of disordered eating" },
];

function StepHealth({ a, set }: { a: Answers; set: (k: string, v: Answers[string]) => void }) {
  const flags = (a.healthFlags as string[]) ?? [];
  const toggle = (id: string) =>
    set("healthFlags", flags.includes(id) ? flags.filter((f) => f !== id) : [...flags, id]);

  return (
    <>
      <StepHead
        title="Two last things"
        sub="This is where we decide whether fasting belongs in your plan at all."
      />

      <div className="space-y-6">
        <div>
          <span className="mb-2 block text-sm font-semibold">
            Do you want a fasting schedule included?
          </span>
          <div className="space-y-3">
            <OptionCard
              selected={a.wantsFasting === true}
              onClick={() => set("wantsFasting", true)}
              title="Yes, include fasting"
              subtitle="A structured eating window, built up gradually"
            />
            <OptionCard
              selected={a.wantsFasting === false}
              onClick={() => set("wantsFasting", false)}
              title="No, regular meals"
              subtitle="Normal meal timing across the day"
            />
          </div>
        </div>

        <div>
          <span className="mb-2 block text-sm font-semibold">
            Does any of this apply to you?{" "}
            <span className="font-normal text-[var(--color-muted)]">
              (tap any — or none)
            </span>
          </span>
          <div className="flex flex-wrap gap-2">
            {HEALTH_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => toggle(opt.id)}
                className={`rounded-full border-2 px-4 py-2 text-sm font-medium transition-colors ${
                  flags.includes(opt.id)
                    ? "border-[var(--color-amber)] bg-amber-50 text-[var(--color-amber)]"
                    : "border-[var(--color-rule)] bg-white text-[var(--color-muted)] hover:border-[var(--color-green-light)]"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <p className="mt-3 rounded-xl bg-[var(--color-wash)] px-4 py-3 text-sm leading-relaxed text-[var(--color-ink-soft)]">
            We ask because some of these make fasting or an aggressive deficit a bad
            idea. If you tick one, your plan is adjusted accordingly — and in a few
            cases we&apos;ll tell you to see a doctor instead of selling you a plan.
          </p>
        </div>
      </div>
    </>
  );
}

function StepContact({ a, set }: { a: Answers; set: (k: string, v: Answers[string]) => void }) {
  return (
    <>
      <StepHead
        title="Where should we send it?"
        sub="Your results are free. We'll show them on the next screen."
      />
      <div className="space-y-4">
        <Field label="Your name">
          <input
            className={inputClass}
            type="text"
            autoComplete="name"
            placeholder="Chidera Okonkwo"
            value={(a.name as string) ?? ""}
            onChange={(e) => set("name", e.target.value)}
          />
        </Field>
        <Field label="Email address" hint="Your plan PDF gets sent here. Check it's right.">
          <input
            className={inputClass}
            type="email"
            autoComplete="email"
            inputMode="email"
            placeholder="you@example.com"
            value={(a.email as string) ?? ""}
            onChange={(e) => set("email", e.target.value)}
          />
        </Field>
        <Field label="Phone number (optional)" hint="Only used if there's a problem with your order.">
          <input
            className={inputClass}
            type="tel"
            autoComplete="tel"
            inputMode="tel"
            placeholder="0803 000 0000"
            value={(a.phone as string) ?? ""}
            onChange={(e) => set("phone", e.target.value)}
          />
        </Field>
      </div>
      <p className="mt-4 text-sm text-[var(--color-muted)]">
        We don&apos;t sell your data and we won&apos;t spam you. You&apos;ll get your
        plan, and that&apos;s it.
      </p>
    </>
  );
}

// ── Preview + paywall ───────────────────────────────────────────────────────

function PreviewPanel({
  preview,
  orderId,
  price,
  onRestart,
}: {
  preview: Preview;
  orderId: string;
  price: string;
  onRestart: () => void;
}) {
  const [code, setCode] = useState("");
  const [promo, setPromo] = useState<{
    valid: boolean;
    message: string;
    amountKobo: number;
    free: boolean;
  } | null>(null);
  const [checking, setChecking] = useState(false);
  const [paying, setPaying] = useState(false);
  const [error, setError] = useState("");
  const [freeDone, setFreeDone] = useState<{ orderId: string; emailSent: boolean } | null>(null);

  const m = preview.metrics;
  const t = preview.targets;

  const displayPrice = useMemo(() => {
    if (promo?.valid) {
      return promo.free ? "Free" : `₦${(promo.amountKobo / 100).toLocaleString()}`;
    }
    return price;
  }, [promo, price]);

  async function checkCode() {
    if (!code.trim()) return;
    setChecking(true);
    setError("");
    try {
      const res = await fetch("/api/promo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      });
      setPromo(await res.json());
    } catch {
      setError("Couldn't check that code. Try again.");
    } finally {
      setChecking(false);
    }
  }

  async function pay() {
    setPaying(true);
    setError("");
    try {
      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId, promoCode: promo?.valid ? code : undefined }),
      });
      const json = await res.json();

      if (!res.ok) {
        setError(json.error ?? "Something went wrong. Please try again.");
        return;
      }
      if (json.free) {
        setFreeDone({ orderId: json.orderId, emailSent: json.emailSent ?? true });
        return;
      }
      window.location.href = json.authorizationUrl;
    } catch {
      setError("We couldn't reach the payment page. Check your connection.");
    } finally {
      setPaying(false);
    }
  }

  if (freeDone) {
    return (
      <div className="animate-fade-up rounded-2xl border-2 border-[var(--color-green)] bg-white p-6 text-center shadow-sm sm:p-10">
        <div className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-full bg-[var(--color-wash)] text-3xl">
          ✓
        </div>
        <h2 className="text-2xl font-bold">Your plan is ready.</h2>
        <p className="mx-auto mt-3 max-w-md text-[var(--color-muted)]">
          {freeDone.emailSent
            ? "It's on its way to your inbox."
            : "The email didn't go through, but your plan is safe. Open it below."}
        </p>

        {freeDone.emailSent && (
          <div className="mt-5 rounded-xl border-l-4 border-[var(--color-amber)] bg-[var(--color-amber-soft)] px-4 py-3.5 text-left">
            <p className="text-sm font-bold text-[#7a4d05]">
              Not there in a couple of minutes? Check your spam folder.
            </p>
            <p className="mt-1.5 text-[13px] leading-relaxed text-[#7a4d05]/90">
              On Gmail, also check <strong>Promotions</strong>. Marking it{" "}
              <em>Not spam</em> means your weekly emails arrive properly too.
            </p>
          </div>
        )}
        <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row">
          <a
            href={`/plan/${freeDone.orderId}`}
            className="inline-flex items-center justify-center rounded-xl bg-[var(--color-green)] px-6 py-3.5 font-semibold text-white transition-colors hover:bg-[var(--color-green-dark)]"
          >
            Open my plan
          </a>
          <a
            href={`/api/plan/${freeDone.orderId}/pdf`}
            className="inline-flex items-center justify-center rounded-xl border-2 border-[var(--color-rule)] px-6 py-3.5 font-semibold transition-colors hover:border-[var(--color-green-light)]"
          >
            Download PDF
          </a>
        </div>

        <div className="rule-fade my-7" />

        <div className="rounded-2xl bg-[var(--color-cream)] p-5 text-left">
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--color-green)]">
            Optional
          </p>
          <p className="mt-2 font-bold">Want it to answer back?</p>
          <p className="mt-1.5 text-sm leading-relaxed text-[var(--color-muted)]">
            Add coaching for an AI that knows this plan, weekly check-ins that
            recalculate your targets, and fresh food every Monday.
          </p>
          <a
            href={`/subscribe?order=${encodeURIComponent(freeDone.orderId)}`}
            className="mt-4 inline-flex rounded-xl border-2 border-[var(--color-green)] px-5 py-2.5 text-sm font-semibold text-[var(--color-green-dark)] transition-colors hover:bg-[var(--color-green)] hover:text-white"
          >
            See how coaching works
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Free results */}
      <div className="animate-fade-up overflow-hidden rounded-2xl border border-[var(--color-rule)] bg-white shadow-sm">
        <div className="bg-[var(--color-green-dark)] px-6 py-5 sm:px-8">
          <p className="text-xs font-semibold uppercase tracking-widest text-[var(--color-green-light)]">
            Your free results
          </p>
          <h2 className="mt-2 text-xl font-bold leading-snug text-white sm:text-2xl">
            {preview.headline}
          </h2>
        </div>

        <div className="grid grid-cols-2 gap-px bg-[var(--color-rule)] sm:grid-cols-4">
          {[
            ["Daily calories", `${t.kcal}`, "kcal"],
            ["Protein", `${t.proteinG}`, "g"],
            ["Your BMI", `${m.bmi}`, m.bmiCategory],
            [
              "Burns per day",
              `${m.tdee}`,
              "kcal at rest + activity",
            ],
          ].map(([label, value, unit]) => (
            <div key={label} className="bg-white px-4 py-5 text-center">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--color-muted)]">
                {label}
              </p>
              <p className="mt-1.5 text-2xl font-bold text-[var(--color-green)]">{value}</p>
              <p className="mt-0.5 text-[11px] leading-tight text-[var(--color-muted)]">{unit}</p>
            </div>
          ))}
        </div>

        <div className="px-6 py-6 sm:px-8">
          <p className="leading-relaxed text-[var(--color-ink-soft)]">{preview.strategy}</p>

          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl bg-[var(--color-wash)] px-4 py-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-[var(--color-muted)]">
                Your training split
              </p>
              <p className="mt-1 font-semibold text-[var(--color-green-dark)]">
                {preview.workoutSplit}
              </p>
            </div>
            <div className="rounded-xl bg-[var(--color-wash)] px-4 py-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-[var(--color-muted)]">
                Your fasting protocol
              </p>
              <p className="mt-1 font-semibold text-[var(--color-green-dark)]">
                {preview.fastingProtocol}
              </p>
            </div>
          </div>

          {m.estimatedWeeks && m.targetDate ? (
            <p className="mt-5 rounded-xl border-l-4 border-[var(--color-amber)] bg-amber-50/60 px-4 py-3 text-sm leading-relaxed text-[var(--color-ink-soft)]">
              At this pace you&apos;d hit your target around{" "}
              <strong>{m.targetDate}</strong> — roughly {m.estimatedWeeks} weeks,
              assuming you follow the plan about 80% of the time.
            </p>
          ) : null}
        </div>
      </div>

      {/* Paywall */}
      <div className="animate-fade-up overflow-hidden rounded-2xl border-2 border-[var(--color-green)] bg-white shadow-sm">
        <div className="border-b border-[var(--color-rule)] px-6 py-5 sm:px-8">
          <h3 className="text-lg font-bold sm:text-xl">
            Now the part that actually changes anything
          </h3>
          <p className="mt-1.5 text-[15px] text-[var(--color-muted)]">
            Knowing your number is easy. Knowing what to put on the plate tonight is
            the hard part — that&apos;s what the full plan is.
          </p>
        </div>

        {/* Locked sample day */}
        <div className="relative px-6 py-5 sm:px-8">
          <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-[var(--color-muted)]">
            Day 1 of your meal plan
          </p>
          <div className="space-y-2.5">
            {preview.sampleDay.map((slot) => (
              <div
                key={slot.slot}
                className="flex items-center justify-between gap-4 rounded-xl border border-[var(--color-rule)] px-4 py-3"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">{slot.slot}</p>
                  <p className="blur-lock mt-0.5 truncate text-sm text-[var(--color-muted)]">
                    Jollof rice, grilled chicken breast, efo riro
                  </p>
                </div>
                <p className="shrink-0 text-xs font-medium text-[var(--color-green)]">
                  {slot.summary}
                </p>
              </div>
            ))}
          </div>
        </div>

        <div className="border-t border-[var(--color-rule)] bg-[var(--color-wash)] px-6 py-6 sm:px-8">
          <ul className="grid gap-2.5 sm:grid-cols-2">
            {[
              "Full 7-day meal plan with exact portions",
              "Every meal from Nigerian market food",
              "4-week workout plan for your equipment",
              "Your fasting schedule, ramped up week by week",
              "A market list you can shop from",
              "Progress tracker and troubleshooting",
            ].map((f) => (
              <li key={f} className="flex items-start gap-2.5 text-sm">
                <span className="mt-0.5 text-[var(--color-green)]">✓</span>
                <span className="text-[var(--color-ink-soft)]">{f}</span>
              </li>
            ))}
          </ul>

          {/* Promo */}
          <div className="mt-6">
            <div className="flex gap-2">
              <input
                className={`${inputClass} py-2.5`}
                placeholder="Promo code (optional)"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                onKeyDown={(e) => e.key === "Enter" && checkCode()}
                aria-label="Promo code"
              />
              <button
                type="button"
                onClick={checkCode}
                disabled={checking || !code.trim()}
                className="shrink-0 rounded-xl border-2 border-[var(--color-rule)] bg-white px-5 font-semibold transition-colors hover:border-[var(--color-green)] disabled:opacity-40"
              >
                {checking ? <Spinner /> : "Apply"}
              </button>
            </div>
            {promo?.message ? (
              <p
                className={`mt-2 text-sm ${
                  promo.valid ? "text-[var(--color-green)]" : "text-red-600"
                }`}
              >
                {promo.valid ? "✓ " : ""}
                {promo.message}
              </p>
            ) : null}
          </div>

          <div className="mt-6 flex flex-col items-center gap-3">
            <div className="flex items-baseline gap-2">
              {promo?.valid && promo.amountKobo !== undefined && !promo.free ? (
                <span className="text-lg text-[var(--color-muted)] line-through">{price}</span>
              ) : null}
              <span className="text-3xl font-bold text-[var(--color-green-dark)]">
                {displayPrice}
              </span>
              <span className="text-sm text-[var(--color-muted)]">one-time</span>
            </div>

            <PrimaryButton onClick={pay} disabled={paying} full>
              {paying ? (
                <>
                  <Spinner /> Taking you to payment…
                </>
              ) : promo?.free ? (
                <>Get my plan — free →</>
              ) : (
                <>Get my full plan — {displayPrice} →</>
              )}
            </PrimaryButton>

            <p className="text-center text-xs leading-relaxed text-[var(--color-muted)]">
              Secure payment by Paystack · Card, transfer, USSD · No subscription,
              no stored card
            </p>
          </div>

          {error ? (
            <p role="alert" className="mt-3 text-center text-sm text-red-600">
              {error}
            </p>
          ) : null}
        </div>
      </div>

      <div className="text-center">
        <button
          type="button"
          onClick={onRestart}
          className="text-sm text-[var(--color-muted)] underline underline-offset-4 hover:text-[var(--color-ink)]"
        >
          Start over with different answers
        </button>
      </div>
    </div>
  );
}

// ── Per-step validation ─────────────────────────────────────────────────────

function validateStep(step: number, a: Answers): string[] {
  const e: string[] = [];
  const n = (v: unknown) => (v === "" || v === undefined ? NaN : Number(v));

  if (step === 1) {
    if (!a.sex) e.push("Please select male or female.");
    const age = n(a.age);
    if (!Number.isFinite(age) || age < 13 || age > 90)
      e.push("Enter an age between 13 and 90.");
    const h = n(a.heightCm);
    if (!Number.isFinite(h) || h < 120 || h > 230)
      e.push("Enter a height between 120 cm and 230 cm.");
    const w = n(a.weightKg);
    if (!Number.isFinite(w) || w < 30 || w > 300)
      e.push("Enter a weight between 30 kg and 300 kg.");
  }

  if (step === 2) {
    const tw = n(a.targetWeightKg);
    const w = n(a.weightKg);
    if (Number.isFinite(tw)) {
      if (tw < 30 || tw > 300) e.push("Target weight looks wrong — check the number.");
      else if (a.goal === "lose" && tw >= w)
        e.push("Your target should be lower than your current weight.");
      else if (a.goal === "gain" && tw <= w)
        e.push("Your target should be higher than your current weight.");
    }
  }

  if (step === 3 && !a.activity) e.push("Please choose an activity level.");

  if (step === 7) {
    if (!String(a.name ?? "").trim()) e.push("Please enter your name.");
    if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(String(a.email ?? "")))
      e.push("Please enter a valid email address.");
  }

  return e;
}
