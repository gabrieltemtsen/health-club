# Health Club

A paid, no-login web app that turns nine questions into a personalised meal plan,
workout plan and fasting schedule, delivered as a PDF by email. Built for the
Nigerian market: every meal comes from food you can buy at any local market, and
payment runs through Paystack at ₦1,500 one-time.

The funnel is deliberately shaped: the user gets their **real calorie and protein
numbers free**, then pays for the part that actually changes behaviour — what to
put on the plate tonight.

---

## Getting it running

```bash
npm install
cp .env.example .env.local   # then fill in the values below
npm run dev
```

Open http://localhost:3000.

### 1. Paystack (required to take money)

Get your keys from **Dashboard → Settings → API Keys & Webhooks**. Use the
`sk_test_` / `pk_test_` pair while developing.

```
PAYSTACK_SECRET_KEY=sk_test_xxx
NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY=pk_test_xxx
```

Then add your webhook URL in that same Paystack settings page:

```
https://yourdomain.com/api/paystack/webhook
```

This matters. The webhook is the authoritative fulfilment trigger — it's what
actually builds the plan and sends the email. The success page has a
verify-by-reference fallback for when the customer lands back on the site before
the webhook arrives, but don't rely on it alone.

Paystack can't reach `localhost`, so to test the real payment path locally, use a
tunnel:

```bash
npx localtunnel --port 3000     # or ngrok http 3000
```

…and point the webhook at the tunnel URL.

### 2. Email (required to deliver plans)

```
RESEND_API_KEY=re_xxx
EMAIL_FROM="Health Club <plans@yourdomain.com>"
EMAIL_REPLY_TO=support@yourdomain.com
```

**Read this bit properly — it's where email silently breaks.**

Resend will not send from a domain you haven't verified. If `EMAIL_FROM` points
at a domain that isn't verified in your Resend account, every send fails and the
customer sees "the email didn't go through".

Two valid setups:

| | `EMAIL_FROM` | Sends to |
| --- | --- | --- |
| **Testing** | `Health Club <onboarding@resend.dev>` | Only the address you registered with Resend |
| **Live** | `Health Club <plans@yourdomain.com>` | Anyone — requires verifying the domain at resend.com/domains |

Free tier is 3,000 emails/month.

**Diagnosing a failure:** go to `/admin`. The Email delivery panel shows whether
the API key is present and what address you're sending as, and there's a *Send
test email* button that reports Resend's exact error plus what to do about it.
Failed orders also show their specific error inline in the orders table.

Nothing is lost when email fails — the order still records as paid, the customer
keeps their plan link, and you can hit Resend once the cause is fixed.

### 2b. Your domain

```
NEXT_PUBLIC_APP_URL=https://your-real-domain.com
```

Set this to your deployed URL, **not** `localhost`. Payment redirects no longer
depend on it — the checkout derives the callback from the customer's own request
host, so a wrong value can't strand a paying customer on `localhost:3000` — but
links inside delivery emails still use it. The admin dashboard warns if it's
missing or wrong.

### 3. Storage (required in production)

```
UPSTASH_REDIS_REST_URL=
UPSTASH_REDIS_REST_TOKEN=
```

Leave these blank locally and orders go to a `.data/orders.json` file.

**On Vercel you must set these.** The serverless filesystem is wiped between
invocations, so without Upstash you will take payments and lose the orders. Free
DB at console.upstash.com. The admin dashboard shows which backend is live and
warns you if it's the file one.

### 4. Admin

```
ADMIN_PASSWORD=something-long-and-random
```

Then visit `/admin`.

---

## Testing without spending money

Two promo codes give 100% off and skip Paystack entirely, so you can exercise the
whole pipeline — plan generation, PDF render, email send:

| Code | Effect |
| --- | --- |
| `GABRIEL100` | Free. Your permanent test code. |
| `TESTFREE` | Free. |
| `EARLY30` | 30% off |
| `NAIJA20` | 20% off |

Set `DISABLE_TEST_CODES=true` in production if you want the free ones off.

Codes live in `src/lib/promo.ts` — add a campaign by editing the array and
redeploying. There's no admin CRUD to maintain, on purpose.

To check the plan engine and render a sample PDF without touching the browser:

```bash
npm run test:engine     # 92 assertions, writes sample-plan.pdf
npm run typecheck
npm run build
```

---

## How it fits together

```
src/
├── app/
│   ├── page.tsx                     Landing page + the funnel
│   ├── plan/[id]/page.tsx           Web copy of a paid plan
│   ├── success/                     Post-payment, polls until fulfilled
│   ├── admin/                       Revenue, funnel, orders, resend
│   └── api/
│       ├── preview/                 Free results + captures the lead
│       ├── promo/                   Validates a code
│       ├── checkout/                Free path, or Paystack init
│       ├── paystack/webhook/        Authoritative fulfilment
│       ├── verify/                  Success-page fallback
│       ├── plan/[id]/pdf/           Serves the PDF
│       └── admin/                   Stats + manual resend
├── components/
│   ├── Flow.tsx                     8-step quiz → preview → paywall
│   └── ui.tsx                       Shared primitives
└── lib/
    ├── engine/                      ← the actual product
    │   ├── nutrition.ts             BMR, TDEE, calorie & macro targets
    │   ├── foods.ts                 ~60 Nigerian foods with macros
    │   ├── meals.ts                 7-day plan generator
    │   ├── workouts.ts              4-week progressive plan
    │   ├── fasting.ts               Protocol selection + contraindications
    │   └── index.ts                 buildPlan() / buildPreview()
    ├── pdf.ts                       14-page PDF via pdfkit
    ├── email.ts                     Resend delivery
    ├── paystack.ts                  Init, verify, HMAC signature check
    ├── store.ts                     Upstash Redis or local JSON
    ├── validate.ts                  Trust boundary for all user input
    └── fulfil.ts                    plan → PDF → email (idempotent)
```

### The engine is a pure function

`buildPlan(intake, id)` takes what the user told us and returns the whole plan.
No I/O, no randomness beyond a seed derived from the intake, so the same answers
always produce the same plan. That's what makes it testable — and the numbers here
are ones a real person will eat to, so it's tested hard.

**Where the numbers come from:**

- **BMR** — Mifflin-St Jeor, the most accurate common predictive equation for
  non-athletic adults (Frankenfield et al., 2005).
- **Deficit** — capped at 25% below maintenance, floored at 1,200 kcal (women) /
  1,500 kcal (men). Deeper cuts cost lean mass and nobody adheres to them.
- **Surplus** — capped at 20% over maintenance. Past that you're adding fat.
- **Protein** — 1.6–2.2 g/kg, the range where trained adults stop seeing added
  benefit (Morton et al., 2018). Dosed against a *reference* weight capped near
  the healthy range, because prescribing 2.2 g/kg of raw scale weight badly
  over-prescribes at high body fat.
- **Fat** — 0.8 g/kg, floored at 20% of calories for hormone production.
- **Fasting** — 16:8, 5:2 and alternate-day fasting all produce real weight loss
  and land roughly level with plain calorie restriction; a 2025 head-to-head put
  5:2 and 16:8 about equal. So the plan frames fasting as *a tool for eating less
  without counting*, not a metabolic trick.

### Where it refuses to sell

This is the part worth not breaking:

- BMI already under 18.5 and asking to lose weight → validation rejects the
  order and points them to a doctor.
- Pregnant, breastfeeding, any history of disordered eating, or under 18 →
  fasting is removed entirely and the plan explains why.
- Diabetes, hypertension, ulcer, thyroid → fasting allowed but flagged to clear
  with a doctor first.
- Target weight pointing the wrong way for the stated goal → rejected as a typo.

### The protein gap

Some combinations — vegetarian on a tight budget especially — cannot reach
2 g/kg from whole food available in a Nigerian market. Rather than print a target
the meals don't meet, or quietly lower the target, the plan detects the gap and
adds a "closing your protein gap" section with concrete fixes. See
`proteinGapFor()` in `src/lib/engine/index.ts`.

---

## Deploying to Vercel

1. Push to GitHub, import the repo in Vercel.
2. Add every env var from `.env.example`. **Don't skip Upstash.**
3. Set `NEXT_PUBLIC_APP_URL` to your real domain — the plan links in emails are
   built from it.
4. Add the webhook URL in Paystack.
5. Swap the `sk_test_`/`pk_test_` keys for live ones.
6. Do one real ₦1,500 purchase yourself before advertising.

---

## Scaling from here

Already built in:

- **Free preview as a lead magnet** — every quiz completion is stored as a
  `preview` order with an email, so an abandoned checkout is still a captured
  lead you can follow up.
- **Promo codes** — for influencer campaigns and paid-ad tracking.
- **Attribution** — `?ref=xyz` on any landing URL is stored on the order and
  broken out in the dashboard, so you can tell which channel actually pays.
- **Funnel analytics** — quiz starts → paid → delivered, plus who's buying by
  goal, sex, diet, budget and equipment. That breakdown tells you what to build
  next.
- **Failed-delivery recovery** — if Resend has a bad day the order still records
  as paid and the dashboard gives you a one-click resend.
- **Idempotent fulfilment** — webhook and verify-fallback can both fire without
  double-emailing.
- **Order recovery** — the full intake is stored on the Paystack transaction as
  metadata, so if the datastore ever loses an order it can be rebuilt from the
  payment alone. See `findOrRecoverOrder()` in `src/lib/fulfil.ts`. Money taken
  with nothing delivered is the one failure worth engineering against twice.

Obvious next moves, roughly in order of expected return:

1. **WhatsApp delivery.** Open rates in Nigeria dwarf email. The plan link is
   already a short URL, so this is mostly a Twilio/360dialog integration.
2. **Referral loop.** Give each buyer a code that discounts both sides. The promo
   system already supports the mechanics; you'd need per-code usage tracking.
3. **A 12-week version at a higher price.** The engine already generates
   progression — selling weeks 5–12 as an upsell is mostly copy, not code.
4. **Re-engagement email at day 14.** "How's it going? Time to recalculate."
   Weight changes, so the calorie target should too — and recalculation is a
   natural repeat purchase.
5. **Split-test the price.** ₦1,500 is a guess. The dashboard measures conversion,
   so you can find out rather than assume.

---

## Verification status

- `npm run test:engine` — 92 assertions passing. Covers BMR against hand-worked
  values, deficit/surplus bounds, calorie floors, macro coherence, meal targets,
  protein delivery, diet and allergy filtering, fasting contraindications,
  workout adaptation, input validation, and PDF output across four intake shapes.
- `src/lib` typechecks clean under `strict`.
- The generated PDF was rendered and inspected page by page.

Not yet run: `npm run build` and the browser flow end to end — the sandbox this
was built in couldn't complete a `next` install. **Run `npm run build` first
thing**, and do one real test purchase with `GABRIEL100` before going live.

---

## A note on what this is

General nutrition and exercise information, not medical advice. The plan says so
on the cover, in the email, and on the last page — and it declines to generate in
the cases listed above. Keep that behaviour if you extend it.
