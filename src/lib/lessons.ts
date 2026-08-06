// ────────────────────────────────────────────────────────────────────────────
// The weekly lesson.
//
// Written rather than generated. These go out to everyone, they're the main
// thing keeping the subscription feeling alive, and a model improvising
// nutrition advice unsupervised into thousands of inboxes is a worse idea than
// twenty-six pieces of copy someone actually read first.
//
// Ordered roughly by when the problem tends to bite.
// ────────────────────────────────────────────────────────────────────────────

export interface Lesson {
  title: string;
  body: string;
  action: string;
}

export const LESSONS: Lesson[] = [
  {
    title: "Weigh your rice once. Just once.",
    body: "Almost everyone underestimates starch portions, and not by a little — being 50% out on rice, eba or yam is completely normal. That single error is enough to erase an entire day's deficit without you eating anything you'd call a mistake. You don't need to weigh food forever. Weigh your staples for one week and your eye recalibrates permanently.",
    action: "This week, weigh your rice or swallow at one meal a day. Compare it to what you'd have served yourself.",
  },
  {
    title: "The oil is the hidden meal",
    body: "One tablespoon of groundnut oil is about 120 kcal. Most Nigerian stews get poured, not measured, and three extra tablespoons across a day is 360 kcal — roughly two-thirds of a typical deficit, invisible, in food you didn't taste separately. The fix isn't cooking without oil. It's measuring it into the pot with a spoon rather than pouring from the bottle.",
    action: "Measure oil with a tablespoon for every meal you cook this week.",
  },
  {
    title: "Protein first, starch last",
    body: "The order you eat in changes how much you eat. Starting with vegetables and protein means you arrive at the swallow already partly full, and you naturally take less. It's not willpower, it's sequencing — and it works even when you're not paying attention, which is exactly when you need it to.",
    action: "At every meal this week: vegetables first, protein second, rice or swallow last.",
  },
  {
    title: "The scale lies for weeks at a time",
    body: "Body water swings 1–2 kg from salt, sleep, stress, training and your cycle. That is more than a good week of fat loss, which means the scale can hide real progress completely for a fortnight. This is the single most common reason people quit something that was working. Judge the four-week trend line; treat any individual weigh-in as noise.",
    action: "Look at your last four check-ins as a line, not as four separate verdicts.",
  },
  {
    title: "Sunday decides your Wednesday",
    body: "Plans don't fail at the moment of temptation. They fail at 8pm on a Wednesday when nothing is cooked, you're tired, and buka is three minutes away. The decision that failed was made on Sunday, when nothing was prepped. Cooking protein in bulk once a week does more for adherence than any amount of discipline on the night.",
    action: "Cook or boil your protein for three days in one session this week.",
  },
  {
    title: "Walking beats the gym for fat loss",
    body: "A hard hour of training might burn 400 kcal. Getting from 3,000 to 9,000 steps a day burns roughly 250 kcal — every day, including rest days, without needing recovery. Over a week that's more total energy, and it costs you almost nothing. Train for your muscle and your health; walk for your waistline.",
    action: "Add one 20-minute walk a day. After dinner is the easiest slot to keep.",
  },
  {
    title: "You cannot out-train a bad week of eating",
    body: "It takes about 45 minutes of hard running to burn what's in one large plate of jollof with chicken. Exercise is exceptional for your heart, your mood, your bones and keeping muscle while you diet. It is a slow and unreliable way to create a calorie deficit. The deficit comes from the kitchen; the gym is what makes sure the weight you lose is fat.",
    action: "Stop treating training as permission to eat more. Keep the two separate.",
  },
  {
    title: "Sleep is a weight-loss intervention",
    body: "People sleeping under six hours eat roughly 300 kcal more the next day and report notably stronger cravings — without noticing either. Under-sleeping also increases the share of weight lost that comes from muscle rather than fat. If you're doing everything right and it's not working, look at your sleep before you cut your calories again.",
    action: "Pick a fixed bedtime this week and hold it, even on Saturday.",
  },
  {
    title: "What to do about owambe",
    body: "One large celebration meal is maybe 1,000 kcal over — about a third of a week's deficit. Annoying, absorbable, forgotten by Wednesday. What actually derails people isn't the party; it's writing off the following four days because the week is 'already ruined'. Eat, enjoy it properly, and go back to the plan at the very next meal. Not tomorrow. The next meal.",
    action: "Next time you eat out, return to plan at the following meal rather than the following Monday.",
  },
  {
    title: "Hunger comes in waves",
    body: "Hunger is not a rising line that gets worse until you eat — it comes in waves that peak and pass, usually inside twenty minutes. Knowing this changes what you do with it. Drink water, get busy, and wait it out; the wave breaks. Most people have never tested this because they've never once waited.",
    action: "Next time hunger hits between meals, drink water and wait twenty minutes before deciding.",
  },
  {
    title: "Liquid calories don't fill you up",
    body: "A bottle of soft drink is about 150 kcal, a large malt drink closer to 250, and neither leaves you any fuller than water would. Your body barely registers calories that arrive as liquid. This is the easiest large cut available to most people, and it costs you nothing in satisfaction because you weren't getting any.",
    action: "Swap one sugary drink a day for water or unsweetened zobo.",
  },
  {
    title: "When the scale stalls, check the tape",
    body: "Weight and fat are different things. It's completely normal for the scale to hold flat for two or three weeks while your waist keeps shrinking — particularly if you've started training, because muscle gain and fat loss can offset each other on the scale while your body visibly changes. Waist measurement is also the better health marker of the two.",
    action: "Measure your waist at the belly button this week and log it with your weight.",
  },
  {
    title: "Fat burners don't work",
    body: "None of the slimming teas, detox drinks, or fat-burning pills sold in Nigerian markets and on Instagram produce meaningful fat loss. Some are simply laxatives, which cost you water weight and nothing else. A few contain undeclared stimulants and have caused real harm. The money is better spent on protein, which does work and which you have to buy anyway.",
    action: "If you're spending money on supplements, redirect it to eggs, fish or beans.",
  },
  {
    title: "Muscle is built slowly. Accept it.",
    body: "A beginner training and eating well might add 0.25–0.5 kg of muscle a month. After the first year, less. Eating more than a modest surplus doesn't speed muscle up — the ceiling is biological, and the extra just becomes fat you'll diet off later. If the scale is climbing faster than half a kilo a month, you're gaining more than muscle.",
    action: "If you're gaining faster than 0.5 kg a month, reduce by 150 kcal.",
  },
  {
    title: "Add reps before you add weight",
    body: "Progressive overload is the entire mechanism behind getting stronger, but it doesn't have to mean heavier every session. Adding a rep, adding a set, slowing the lowering, or resting less all count. Chasing weight on the bar before you own the rep range is how form breaks down and shoulders get injured.",
    action: "Beat last week's log by one rep per set before touching heavier weight.",
  },
  {
    title: "Two weeks flat is not a plateau",
    body: "A real plateau is four or more weeks with no change in weight, waist or lifts, while genuinely following the plan. Anything shorter is normal variance. The instinct to slash calories after a flat fortnight is what turns a working plan into an unsustainable one, and it's why people end up eating 1,200 kcal and still stuck.",
    action: "Before changing anything, confirm it's been four weeks and that you've actually been consistent.",
  },
  {
    title: "Diet breaks are a tool, not a failure",
    body: "Eating at maintenance for one or two weeks after a long stretch of dieting restores training performance, eases the psychological load, and makes the following block more productive. Planned maintenance is not the same thing as falling off — the difference is that you chose it, and you know when it ends.",
    action: "If you've been in a deficit for more than twelve weeks, plan a maintenance week.",
  },
  {
    title: "Fibre is why beans beat bread",
    body: "Two meals can carry identical calories and leave you feeling completely different four hours later. Fibre is most of that difference. Beans, vegetables, unripe plantain and whole grains keep you full for far longer than the same calories from white bread or refined rice — which makes the deficit easier without any extra discipline.",
    action: "Add one high-fibre food to a meal you already eat daily.",
    },
  {
    title: "Alcohol, honestly",
    body: "A bottle of beer is around 150 kcal, a shot of spirit around 100, and neither fills you at all. Alcohol also blunts fat oxidation for several hours and reliably weakens food decisions later that evening. It fits if you budget for it — but budget honestly, including what you'll eat at 1am.",
    action: "If you drink this week, decide how many before you go out.",
  },
  {
    title: "Eating out without guessing",
    body: "You can estimate most Nigerian restaurant plates well enough: a standard portion of rice is roughly 300–400 kcal, grilled protein 200–300, and anything fried or swimming in stew is meaningfully more than it looks. Ordering grilled instead of fried and asking for the stew on the side handles most of it without any awkwardness.",
    action: "Order grilled rather than fried once this week.",
  },
  {
    title: "The last two kilos are different",
    body: "Fat loss slows as you get leaner. Your maintenance falls as you shrink, so the same food that produced a deficit in month one produces less in month four — that's why your target gets recalculated. The final stretch genuinely is harder, and it takes longer than the same amount did at the start. That's physiology, not failure.",
    action: "Expect the last stretch to take roughly twice as long as the first. Plan for it.",
  },
  {
    title: "Maintenance is a skill you have to practise",
    body: "Most regain happens because people treat the end of a diet as the end of paying attention. Maintaining requires the same habits at slightly higher calories — weekly weigh-ins, protein at every meal, measured oil. The people who keep it off are the ones who kept weighing themselves, because they caught a 2 kg drift instead of discovering a 10 kg one.",
    action: "Whatever happens with your goal, keep weighing weekly afterwards.",
  },
  {
    title: "Your appetite adapts. Give it three weeks.",
    body: "Portion sizes feel wrong for about two to three weeks and then stop feeling wrong. Appetite calibrates to what you habitually eat, not to what your body needs — which is why the same plate that felt insufficient in week one feels normal in week four. If you're in the early weeks and it feels hard, that is the expected experience, not a sign the plan is wrong for you.",
    action: "If you're under three weeks in, change nothing. Let it settle.",
  },
  {
    title: "Consistency beats optimisation",
    body: "The difference between a good plan and a perfect one is a few percent. The difference between following a plan and abandoning it is everything. People spend enormous energy on meal timing, supplement stacks and exercise selection while missing the target three days a week. Hit 80% of the plan for six months and you will beat anyone chasing perfection in bursts.",
    action: "Pick the one part of the plan you most often skip. Do only that, reliably, this week.",
  },
];

export function lessonFor(weekIndex: number): Lesson {
  return LESSONS[weekIndex % LESSONS.length];
}
