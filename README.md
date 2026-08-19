# Health Club

Personalised nutrition and training for the Nigerian market, at
[healthclub6.xyz](https://healthclub6.xyz).

Two products:

| | Price | What it is |
| --- | --- | --- |
| **The plan** | ₦1,500 one-time | Nine questions → a 14-page PDF: 7-day meal plan, 4-week training plan, fasting schedule, market list. No account needed. |
| **Coaching** | ₦1,500/month | An AI coach that knows your plan, weekly check-ins that recalculate your targets, and a fresh meal rotation every Monday. |

The funnel is deliberately shaped: the user gets their **real calorie and protein
numbers free**, then pays for the part that actually changes behaviour — what to
put on the plate tonight. Coaching is only ever offered *after* they have a plan,
because a coach with no plan to coach on isn't the product.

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

### 5. Coaching (only needed for the subscription)

```
AUTH_SECRET=            # openssl rand -base64 32
GEMINI_API_KEY=         # aistudio.google.com/apikey
GEMINI_MODEL=gemini-3.6-flash
CRON_SECRET=            # any long random string
NEXT_PUBLIC_SUBSCRIPTION_KOBO=150000
```

`AUTH_SECRET` signs the sign-in links and session cookies. Changing it signs
everyone out; losing it is harmless beyond that, since no passwords are stored.

The Paystack subscription plan is **created automatically** the first time
someone subscribes — there's no dashboard step to forget. If you'd rather manage
it by hand, create it in Paystack and set `PAYSTACK_PLAN_CODE`.

The weekly email runs from `vercel.json` (Mondays, 06:00 UTC) and is protected by
`CRON_SECRET`. To trigger it manually:

```bash
curl -H "Authorization: Bearer $CRON_SECRET" https://healthclub6.xyz/api/cron/weekly
```

**Add these Paystack webhook events** (same webhook URL): `charge.success`,
`subscription.create`, `subscription.disable`, `subscription.not_renew`,
`invoice.update`. Without them, renewals and cancellations won't register.

---

## Testing without spending money

Codes live in `src/lib/promo.ts` — add a campaign by editing the array and
redeploying. No admin CRUD to maintain, on purpose.

| Code | Effect | Applies to |
| --- | --- | --- |
| `GABRIEL100` | Free (12 months of coaching) | Both |
| `TESTFREE` | Free (1 month of coaching) | Both |
| `EARLY30` | 30% off | Plan only |
| `NAIJA20` | 20% off | Plan only |
| `COACH30` | 30% off every month | Coaching only |

**Adding one:**

```ts
{
  code: "MYCODE",              // uppercase; matching is case-insensitive
  percentOff: 25,
  label: "Instagram — 25% off",
  scope: "both",               // "plan" | "subscription" | "both"
  expires: "2026-12-31",       // optional
  compMonths: 3,               // only used when percentOff is 100
}
```

**`scope` is the important field.** A code you post publicly for the ₦1,500 PDF
should usually be `"plan"`. Give it `"both"` and it also discounts coaching —
recurring revenue, for the life of every subscription that used it.

**How discounts behave on each product:**

- **The plan** — straightforward percentage off the one-time charge.
- **Coaching, percentage code** — a Paystack subscription is bound to a plan with
  a fixed amount, so there's no way to knock a percentage off a recurring charge.
  Instead `ensureSubscriptionPlan()` creates (and then reuses) a Paystack plan at
  the discounted price. **The discount therefore applies to every renewal, not
  just the first month.** If you want first-month-only pricing instead, that
  needs a discounted one-off charge plus a delayed full-price subscription — more
  moving parts, and more that can fail unattended.
- **Coaching, 100% code** — skips Paystack entirely and grants `compMonths` of
  access directly. Nothing auto-renews, so comped access simply lapses. This is
  what makes the whole coaching pipeline testable without a card.

Set `DISABLE_TEST_CODES=true` in production to switch off the internal codes
without deleting them.

To check the plan engine and render a sample PDF without touching the browser:

```bash
npm run test:engine     # 336 assertions, writes sample-plan.pdf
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

### The coaching side

```
src/
├── app/
│   ├── signin/                      Magic-link sign-in (no passwords)
│   ├── subscribe/                   The coaching offer
│   ├── coach/                       Chat + progress tabs
│   └── api/
│       ├── auth/{request,callback,signout}/
│       ├── subscribe/               Start billing · cancel/
│       ├── coach/chat/              Streaming Gemini replies
│       ├── coach/checkin/           Weigh-in + recalculation
│       └── cron/weekly/             The Monday email
└── lib/
    ├── tokens.ts                    HMAC-signed magic-link + session tokens
    ├── auth.ts                      Cookie handling on top of tokens.ts
    ├── subscriber.ts                Subscriber record, access rules, progress maths
    ├── coach.ts                     Gemini client + the system prompt + screening
    └── lessons.ts                   24 hand-written weekly lessons
```

**Who can sign in.** Every plan buyer gets a subscriber record at fulfilment
time with `status: "none"` — they can sign in and see their plan, but
`hasCoachAccess()` is false so `/coach` redirects them to `/subscribe`. This
matters: without it, a plan buyer requests a sign-in link, is told to check
their email, and waits forever. If you have paid orders from before this
existed, `/admin` detects it and offers a one-click backfill (or
`POST /api/admin/backfill`). Safe to run repeatedly; it never downgrades a
paying subscriber.

**Unknown emails are told plainly.** `/signin` used to always say "if that email
has a plan, a link is on its way", on the standard reasoning that confirming an
account lets a stranger enumerate your customer list. In practice that left real
people staring at "check your email" forever with no way to work out why, and
what it protected — whether some address buys nutrition plans — is close to
worthless to an attacker. The endpoint now returns `found: false` and the page
explains the two likely causes (bought under a different address; hasn't bought
yet) with a link into the funnel.

It also distinguishes "has a paid order but no sign-in record" — our bug, fixable
with the backfill — from "we've never seen you", and logs which, so the same
class of failure is diagnosable next time. Set `STRICT_AUTH_PRIVACY=true` to
restore the vague behaviour.

**Auth** is two HMAC-SHA256 tokens — a 20-minute magic link and a 30-day session
cookie — with the purpose included in the signed material, so a sign-in link can
never be replayed as a session. No passwords are stored, and
`/api/auth/request` reports success whether or not the address is known, because
telling an anonymous caller "no account with that email" turns it into a way to
enumerate your customer list.

**The coach** is grounded rather than generic: the system prompt carries their
calorie target, macros, diet restrictions, training split, fasting protocol, day
one of their actual meal plan, and their weight trend. Answers are about them.

**Safety is two layers, deliberately.** The system prompt sets hard limits — no
diagnosis, no medication, no helping anyone eat below their plan's floors, stop
coaching entirely on any sign of disordered eating. But prompts can be talked
around, so `screenMessage()` runs a deterministic regex check *before the model
sees anything* and hands back a fixed referral response for self-harm, purging,
starvation and compulsive-exercise language. An AI cheerfully coaching someone
through a crisis is bad enough to be worth two independent layers.

That screening is tested with 30+ phrasings. An early version anchored its
patterns with a trailing `\b` and silently failed to match "bulimic" or "making
myself throw up" — the exact phrasings people actually use. The tests exist
because that bug shipped once.

**Recalculation** is why the subscription is worth paying for. As someone loses
weight their maintenance falls, so a target set in January stops producing a
deficit by March. Each check-in recalculates against today's bodyweight; changes
under 50 kcal are treated as noise from a single weigh-in rather than a real
shift.

### Abandoned-checkout reminders

Everyone who finishes the quiz has their numbers calculated and stored, even if
they never pay — the warmest leads the business has.

**Sending is manual for now.** `/admin` → *Abandoned checkouts* lists everyone
who stopped at the price, with a **Send nudge** button per person. At low volume
that's better than automation: you see who converts before trusting a schedule,
and the list itself is the dry run — it always shows who would be emailed, at
which stage, and why anyone is blocked.

The automatic version is built and tested but **switched off** — the cron entry
is removed from `vercel.json`. To turn it on later, add:

```json
{ "path": "/api/cron/reminders", "schedule": "0 * * * *" }
```

It nudges three times, then stops: **+3 hours, +26 hours, +74 hours**. Preview a
run without sending with `?dry=1`.

The email leads with their own calorie and protein targets and links to
`/resume/[id]`, which reloads their saved results and drops them straight at the
paywall. That page is the reason the sequence is worth sending — a reminder that
made someone answer nine questions again would lose more customers than it
recovers.

`lib/reminders.ts` holds the eligibility logic, pure and tested, because every
failure mode here is reputational. The manual button skips the *timing* rules —
you've decided the moment is right — but never the three safety rules, because
when to nudge someone is a judgement call and whether to email a paying customer
isn't:

1. **Never email anyone with a paid order under that address** — including a
   different order, since people retry. Emailing a paying customer "you haven't
   paid" is the worst outcome available.
2. **Never exceed three reminders.** There's also a 20-hour floor between sends,
   so a backfilled or clock-skewed order can't fire the whole sequence at once.
3. **Never email anyone who unsubscribed.**

It also deduplicates by email — three quiz attempts get one message, not three —
and stops chasing anything older than 14 days.

Every reminder carries a visible unsubscribe link plus `List-Unsubscribe` and
`List-Unsubscribe-Post` headers, so Gmail and Outlook show their native
unsubscribe button. That's deliberate: a reminder to buy is marketing, not a
receipt, and someone hitting "report spam" instead of unsubscribing would damage
deliverability for the plan emails paying customers depend on.

**Check the cadence against real data before trusting it:**

```bash
curl -H "Authorization: Bearer $CRON_SECRET" \
  "https://healthclub6.xyz/api/cron/reminders?dry=1"
```

That reports exactly who would be emailed and at which stage, without sending
anything. `/admin` shows the recovery rate and the revenue attributed to it.

### Support

`NEXT_PUBLIC_SUPPORT_TELEGRAM` (handle only, no `@`) drives every support link.
`src/lib/support.ts` is the single source; `src/components/SupportLink.tsx` renders
it inline or as a card.

It's deliberately Telegram rather than email. Every support route that depends on
email is useless in the exact situation where support is most needed — a sign-in
link that never arrived, a plan that didn't send. So the contact appears on all
the failure states: the "no plan for that email" screen, both payment failure
states, and the coach page for billing questions the AI can't answer. Plus the
footer, the plan page, and the footer of every email.

The failure-state copy is specific rather than generic — the payment one says
"if your bank says you were charged, don't pay again, message me with the time" —
because a stuck customer needs to know what will happen, not just that a channel
exists.

### SEO

- **Metadata** — `src/app/layout.tsx`. Canonical URLs, `en-NG` locale, OG and
  Twitter cards, `max-image-preview:large`. Per-page overrides where useful;
  everything gated (`/coach`, `/plan/*`, `/success`, `/signin`, `/subscribe`) is
  `noindex, nofollow`.
- **Icons** — `src/app/icon.svg` is the source of truth. `apple-icon.png` and
  the 1200×630 OG images are generated from it by
  `python3 scripts/generate-assets.py` and committed. Re-run that script if you
  change the mark or the headline.
- **`robots.txt` and `sitemap.xml`** — generated by `src/app/robots.ts` and
  `src/app/sitemap.ts`. Plan URLs are capability tokens, so they're disallowed
  explicitly as well as noindexed.
- **Structured data** — `src/lib/schema.ts` builds one `@graph` with
  Organization, WebSite, Product (two offers), HowTo and FAQPage. The FAQ is
  defined once and used for both the visible page and the schema; structured
  data that contradicts the page is treated as spam, and the penalty is worse
  than having none. No `aggregateRating` — inventing review counts to win stars
  is both a lie and a violation.
- **`/nigerian-food-calories`** — a real content page built from the existing
  food database. Targets high-volume long-tail queries ("calories in jollof
  rice", "calories in eba") with a searchable, sortable table, genuinely useful
  commentary, and a funnel into the quiz. This is the page most likely to bring
  in traffic that isn't paid for.

**After deploying:** add the domain in Google Search Console, submit
`https://healthclub6.xyz/sitemap.xml`, and set `GOOGLE_SITE_VERIFICATION` if you
use the meta-tag verification method. Check the rich results render with
[Google's test tool](https://search.google.com/test/rich-results).

### Calendar export

`GET /api/plan/[id]/calendar` returns an RFC 5545 `.ics` file. The picker lives
on the plan page (`src/components/CalendarExport.tsx`), and the generator in
`src/lib/calendar.ts`.

By default it emits nine recurring events: one series per training session,
the eating-window open/close pair, the Sunday market run and cook-up (your
shopping list rides along in the event notes), and the Saturday weigh-in.

**Meals are off by default and that's deliberate.** Three to four daily
reminders buries someone's real calendar and gets the whole thing deleted inside
a week, so the noisy option has to be chosen and the UI says what it costs.

Two implementation notes worth not undoing:

- **Times are floating** — no `Z`, no `TZID`. A 7:30am breakfast should be 7:30am
  wherever the person is, and floating times mean no VTIMEZONE block and no DST
  guessing.
- **Fasting windows come from `windowStartHour`/`windowEndHour` on the plan**,
  not from parsing the `window` prose. A regex over human copy is exactly what
  breaks silently the next time someone rewords a sentence. 5:2 has no daily
  window, so it correctly emits none.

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

Known trade-offs worth knowing about before you scale:

- `getSubscriberBySubscriptionCode()` scans all subscribers. Fine into the low
  thousands; add a `subcode:` → email index in Redis past that.
- The weekly cron runs subscribers serially in one function. Vercel caps at 300s,
  so past roughly 400 subscribers this needs batching or a queue.
- Chat history is capped at 60 messages per subscriber and sent whole to Gemini
  each turn. That's the right shape now; at higher volume you'd summarise older
  turns instead of resending them.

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

- `npm run test:engine` — **336 assertions passing.** BMR against hand-worked
  values, deficit/surplus bounds, calorie floors, macro coherence, meal targets,
  protein delivery, diet and allergy filtering, fasting contraindications,
  workout adaptation, input validation, PDF output across four intake shapes,
  token signing and tampering, subscription access rules, crisis screening
  (30+ phrasings), system-prompt grounding, progress maths and recalculation,
  and `.ics` structure — folding, escaping, unfold round-trip, recurrence counts
  and floating times.
- The whole of `src` typechecks clean under `strict`.
- The generated PDF was rendered and inspected page by page.

Not run in the sandbox: `npm run build`, and the browser flow end to end. **Run
`npm run build` before deploying.**

### Test the coaching flow

1. Buy a plan with promo code `GABRIEL100` (free).
2. On the success page, click *See how coaching works*.
3. Subscribe with a Paystack **test card**: `4084 0840 8408 4081`, any future
   expiry, CVV `408`.
4. You land on `/coach`. Ask it something, then log a weight on the Progress tab.
5. Trigger the weekly email with the `curl` command above.

---

## A note on what this is

General nutrition and exercise information, not medical advice. The plan says so
on the cover, in the email, and on the last page — and it declines to generate in
the cases listed above. Keep that behaviour if you extend it.
