import type {
  Intake,
  TrainingPlace,
  WorkoutDay,
  WorkoutExercise,
  WorkoutPlan,
} from "./types";

// ────────────────────────────────────────────────────────────────────────────
// Workout generator.
//
// Split is chosen by training frequency, exercise selection by equipment, and
// rep ranges by goal. Everything is progressive over four weeks, because a
// plan that never gets harder stops working after about three.
// ────────────────────────────────────────────────────────────────────────────

type Ex = Omit<WorkoutExercise, "sets" | "rest"> & { pattern: string };

const LIBRARY: Record<TrainingPlace, Record<string, Ex[]>> = {
  none: {
    push: [
      { name: "Push-ups (elevate hands to make easier)", pattern: "push", cue: "Body in one straight line, elbows at ~45°, chest to the floor." },
      { name: "Pike push-ups", pattern: "push", cue: "Hips high, head travels between the hands. This is your shoulder press." },
      { name: "Bench dips off a chair", pattern: "push", cue: "Elbows point straight back, not out to the sides." },
      { name: "Wall walks or plank shoulder taps", pattern: "push", cue: "Squeeze your glutes so the hips don't rock." },
    ],
    pull: [
      { name: "Doorway or towel rows", pattern: "pull", cue: "Loop a towel round a door handle, lean back, pull chest to hands." },
      { name: "Superman holds", pattern: "pull", cue: "Lift chest and thighs off the floor, hold 2 seconds at the top." },
      { name: "Reverse snow angels (face down)", pattern: "pull", cue: "Slow. This is for the mid-back, not for speed." },
      { name: "Backpack bent-over rows (load with books/water)", pattern: "pull", cue: "Flat back, pull to the belly button." },
    ],
    legs: [
      { name: "Bodyweight squats", pattern: "squat", cue: "Sit back, knees track over toes, thighs to parallel." },
      { name: "Reverse lunges", pattern: "lunge", cue: "Step back, front shin vertical, back knee kisses the floor." },
      { name: "Glute bridges (single-leg when easy)", pattern: "hinge", cue: "Drive through the heel, squeeze at the top for 2 seconds." },
      { name: "Calf raises off a step", pattern: "calf", cue: "Full stretch at the bottom, full squeeze at the top." },
      { name: "Wall sit", pattern: "squat", cue: "Thighs parallel, hold for the prescribed time." },
    ],
    core: [
      { name: "Plank", pattern: "core", cue: "Ribs down, glutes tight. Quality over duration." },
      { name: "Dead bug", pattern: "core", cue: "Lower back stays glued to the floor throughout." },
      { name: "Bicycle crunches", pattern: "core", cue: "Slow and controlled — this is not a race." },
      { name: "Side plank", pattern: "core", cue: "Stack the hips, push the floor away." },
    ],
    cardio: [
      { name: "Brisk walking", pattern: "cardio", cue: "Fast enough that talking takes effort." },
      { name: "Skipping / rope-less skipping", pattern: "cardio", cue: "Land soft, stay on the balls of the feet." },
      { name: "Stair climbs", pattern: "cardio", cue: "Any staircase in the compound works." },
      { name: "Mountain climbers", pattern: "cardio", cue: "Hips stay low, drive the knees fast." },
    ],
  },
  home: {
    push: [
      { name: "Dumbbell floor press", pattern: "push", cue: "Elbows to the floor, pause, press." },
      { name: "Dumbbell shoulder press", pattern: "push", cue: "Don't arch the lower back to finish the rep." },
      { name: "Push-ups (weighted with a backpack when easy)", pattern: "push", cue: "Full range — chest to floor." },
      { name: "Dumbbell lateral raise", pattern: "push", cue: "Lead with the elbows, stop at shoulder height." },
    ],
    pull: [
      { name: "Single-arm dumbbell row", pattern: "pull", cue: "Brace on a chair, pull the elbow past the ribs." },
      { name: "Resistance band lat pulldown", pattern: "pull", cue: "Anchor high, drive the elbows down and back." },
      { name: "Dumbbell bent-over row", pattern: "pull", cue: "Hinge to 45°, flat back throughout." },
      { name: "Band face pulls", pattern: "pull", cue: "Pull to the forehead, thumbs back. Fixes desk posture." },
    ],
    legs: [
      { name: "Dumbbell goblet squat", pattern: "squat", cue: "Weight at the chest, elbows inside the knees at the bottom." },
      { name: "Dumbbell Romanian deadlift", pattern: "hinge", cue: "Push the hips back, feel the hamstrings, soft knees." },
      { name: "Walking or split lunges", pattern: "lunge", cue: "Long step for glutes, short step for quads." },
      { name: "Bulgarian split squat (back foot on a chair)", pattern: "lunge", cue: "Brutal but the best single leg builder you own." },
      { name: "Dumbbell calf raise", pattern: "calf", cue: "Pause one second at the top." },
    ],
    core: [
      { name: "Weighted plank", pattern: "core", cue: "Add the backpack once you can hold 60 s clean." },
      { name: "Hanging or lying leg raises", pattern: "core", cue: "Lower slowly — the lowering is the exercise." },
      { name: "Pallof press with band", pattern: "core", cue: "Resist the rotation. Don't let the band twist you." },
      { name: "Russian twists", pattern: "core", cue: "Rotate from the ribs, not the arms." },
    ],
    cardio: [
      { name: "Skipping rope intervals", pattern: "cardio", cue: "30 s hard / 30 s easy." },
      { name: "Dumbbell thrusters", pattern: "cardio", cue: "Squat then press in one motion." },
      { name: "Burpees (step back version is fine)", pattern: "cardio", cue: "Pace it. Consistent beats heroic." },
      { name: "Brisk 30-minute walk", pattern: "cardio", cue: "Non-negotiable on rest days too." },
    ],
  },
  gym: {
    push: [
      { name: "Barbell or dumbbell bench press", pattern: "push", cue: "Shoulder blades pinned back, bar to the sternum." },
      { name: "Incline dumbbell press", pattern: "push", cue: "30–45° bench. Builds the upper chest." },
      { name: "Seated shoulder press", pattern: "push", cue: "Press slightly back, not straight up in front of the face." },
      { name: "Cable triceps pushdown", pattern: "push", cue: "Elbows pinned to the ribs." },
      { name: "Cable or machine chest fly", pattern: "push", cue: "Slight bend in the elbows, squeeze at the middle." },
    ],
    pull: [
      { name: "Lat pulldown (or assisted pull-up)", pattern: "pull", cue: "Chest up, drive the elbows to the back pockets." },
      { name: "Seated cable row", pattern: "pull", cue: "No leaning back and forth — the back does the work." },
      { name: "Barbell or dumbbell row", pattern: "pull", cue: "Hinge to 45°, pull to the belly button." },
      { name: "Face pulls", pattern: "pull", cue: "High reps. Keeps the shoulders healthy under pressing volume." },
      { name: "Dumbbell or cable biceps curl", pattern: "pull", cue: "No swinging. Control the lowering." },
    ],
    legs: [
      { name: "Barbell back squat (or leg press)", pattern: "squat", cue: "Brace hard, break at the hips and knees together." },
      { name: "Romanian deadlift", pattern: "hinge", cue: "Bar stays close to the legs. Stretch, don't round." },
      { name: "Leg press", pattern: "squat", cue: "Feet shoulder-width, don't let the lower back round at the bottom." },
      { name: "Walking lunges", pattern: "lunge", cue: "Torso tall, controlled descent." },
      { name: "Leg curl", pattern: "hinge", cue: "Hamstrings need direct work — squats alone won't do it." },
      { name: "Standing calf raise", pattern: "calf", cue: "Full range, pause at the top." },
    ],
    core: [
      { name: "Cable crunch", pattern: "core", cue: "Round the spine, curl the ribs to the hips." },
      { name: "Hanging leg raise", pattern: "core", cue: "No swinging. Posterior tilt at the top." },
      { name: "Ab wheel or plank", pattern: "core", cue: "Ribs down, no lower-back sag." },
      { name: "Cable woodchop", pattern: "core", cue: "Rotate through the mid-back." },
    ],
    cardio: [
      { name: "Incline treadmill walk (12% / 5 km/h)", pattern: "cardio", cue: "The most joint-friendly fat-loss cardio there is." },
      { name: "Rowing machine intervals", pattern: "cardio", cue: "Legs, then back, then arms. Reverse on the way in." },
      { name: "Stationary bike intervals", pattern: "cardio", cue: "40 s hard / 80 s easy." },
      { name: "Stair climber", pattern: "cardio", cue: "Don't lean on the handles — it halves the work." },
    ],
  },
};

interface Prescription {
  sets: string;
  rest: string;
  cardio: string;
}

function prescription(intake: Intake): Prescription {
  if (intake.goal === "gain") {
    return {
      sets: intake.experience === "beginner" ? "3 × 8–10" : "4 × 6–10",
      rest: "90–120 s",
      cardio: "10 minutes easy — enough for the heart, not enough to eat into recovery",
    };
  }
  if (intake.goal === "lose") {
    return {
      sets: intake.experience === "beginner" ? "3 × 10–12" : "3–4 × 8–12",
      rest: "45–75 s",
      cardio: "12–20 minutes, finish every session",
    };
  }
  return { sets: "3 × 8–12", rest: "60–90 s", cardio: "10–15 minutes" };
}

function pick(list: Ex[], n: number, offset: number): Ex[] {
  if (list.length === 0) return [];
  const out: Ex[] = [];
  for (let i = 0; i < n; i++) out.push(list[(offset + i) % list.length]);
  return out;
}

export function generateWorkout(intake: Intake): WorkoutPlan {
  const place = intake.trainingPlace;
  const lib = LIBRARY[place];
  const rx = prescription(intake);
  const days = Math.min(6, Math.max(2, intake.daysPerWeek || 3));

  // Split selection: full-body maximises frequency at low volume, splits let
  // you add volume once you can recover from it.
  let split: string;
  let template: { focus: string; blocks: string[] }[];

  if (days <= 3) {
    split = "Full body";
    template = [
      { focus: "Full body A — squat & push emphasis", blocks: ["legs", "push", "pull", "core"] },
      { focus: "Full body B — hinge & pull emphasis", blocks: ["legs", "pull", "push", "core"] },
      { focus: "Full body C — mixed", blocks: ["legs", "push", "pull", "core"] },
    ].slice(0, days);
  } else if (days === 4) {
    split = "Upper / Lower";
    template = [
      { focus: "Upper body A", blocks: ["push", "pull", "push", "pull"] },
      { focus: "Lower body A", blocks: ["legs", "legs", "legs", "core"] },
      { focus: "Upper body B", blocks: ["pull", "push", "pull", "core"] },
      { focus: "Lower body B", blocks: ["legs", "legs", "legs", "core"] },
    ];
  } else {
    split = "Push / Pull / Legs";
    template = [
      { focus: "Push — chest, shoulders, triceps", blocks: ["push", "push", "push", "core"] },
      { focus: "Pull — back and biceps", blocks: ["pull", "pull", "pull", "core"] },
      { focus: "Legs", blocks: ["legs", "legs", "legs", "core"] },
      { focus: "Push (variation)", blocks: ["push", "push", "push", "core"] },
      { focus: "Pull (variation)", blocks: ["pull", "pull", "pull", "core"] },
      { focus: "Legs (variation)", blocks: ["legs", "legs", "legs", "cardio"] },
    ].slice(0, days);
  }

  const workoutDays: WorkoutDay[] = template.map((t, dayIdx) => {
    const seen = new Set<string>();
    const exercises: WorkoutExercise[] = [];

    t.blocks.forEach((block, i) => {
      const candidates = lib[block] ?? [];
      const chosen = pick(candidates, 3, dayIdx * 2 + i);
      const next = chosen.find((c) => !seen.has(c.name));
      if (!next) return;
      seen.add(next.name);
      exercises.push({
        name: next.name,
        sets: next.pattern === "core" ? "3 × 30–45 s" : rx.sets,
        rest: rx.rest,
        cue: next.cue,
      });
    });

    const finisherPool = lib.cardio ?? [];
    const finisher = finisherPool[dayIdx % Math.max(1, finisherPool.length)];

    return {
      day: `Session ${dayIdx + 1}`,
      focus: t.focus,
      warmup:
        "5 minutes easy cardio, then 10 arm circles, 10 leg swings each side, 10 bodyweight squats, 10 hip hinges.",
      exercises,
      finisher:
        intake.goal === "lose" && finisher
          ? `${finisher.name} — ${rx.cardio}. ${finisher.cue}`
          : finisher
            ? `${finisher.name} — ${rx.cardio}.`
            : undefined,
      durationMin: intake.goal === "lose" ? 50 : 45,
    };
  });

  return {
    split,
    daysPerWeek: days,
    place,
    progression:
      "Add reps before you add weight. When you hit the top of the rep range on every set with clean form, add the smallest load you can next session and drop back to the bottom of the range.",
    days: workoutDays,
    weeklyProgression: [
      "Week 1 — Learn the movements. Leave 3–4 reps in reserve on every set. Write down what you lifted; this is your baseline and the whole plan depends on it.",
      "Week 2 — Same exercises, add 1–2 reps per set or a small amount of weight. Leave 2–3 reps in reserve.",
      "Week 3 — Push it. Add a set to your first exercise of each session. Leave 1–2 reps in reserve on the last set.",
      "Week 4 — Deload if you feel beaten up: same exercises, two-thirds of the sets. Otherwise repeat week 3 and beat it. Then restart the cycle with your new numbers.",
    ],
    restDayGuidance:
      intake.goal === "lose"
        ? "On rest days walk 7,000–10,000 steps. Non-exercise movement burns more over a week than your training sessions do — this is the single most underrated fat-loss lever."
        : "On rest days keep moving lightly and prioritise sleep and food. Muscle is built between sessions, not during them.",
  };
}
