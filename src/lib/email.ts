import { Resend } from "resend";
import type { Plan } from "./engine/types";
import { telegramHandle, telegramUrl } from "./support";
import { publicOrigin } from "./urls";

// ────────────────────────────────────────────────────────────────────────────
// Email delivery via Resend.
//
// The PDF goes out as an attachment AND as a link, because Nigerian mobile
// mail clients are inconsistent about attachments and a plan the customer
// can't open is a refund request.
// ────────────────────────────────────────────────────────────────────────────

function client() {
  const key = process.env.RESEND_API_KEY;
  if (!key) throw new Error("RESEND_API_KEY is not set");
  return new Resend(key);
}

function brand() {
  return process.env.NEXT_PUBLIC_BRAND_NAME || "Health Club";
}

function appUrl() {
  // Refuses a localhost value in production, so a misconfigured env var can't
  // email customers a link to a machine they can't reach.
  return publicOrigin();
}

export async function sendPlanEmail(plan: Plan, pdf: Buffer) {
  const first = plan.intake.name.split(" ")[0] || "there";
  const link = `${appUrl()}/plan/${plan.id}`;
  const goal =
    plan.intake.goal === "lose"
      ? "fat loss"
      : plan.intake.goal === "gain"
        ? "muscle gain"
        : "recomposition";

  const { data, error } = await client().emails.send({
    from: process.env.EMAIL_FROM || `${brand()} <onboarding@resend.dev>`,
    to: plan.intake.email,
    replyTo: process.env.EMAIL_REPLY_TO,
    subject: `${first}, your ${goal} plan is ready`,
    html: html(plan, link),
    text: text(plan, link),
    attachments: [
      {
        filename: `${slug(plan.intake.name)}-plan.pdf`,
        content: pdf.toString("base64"),
      },
    ],
  });

  if (error) throw new Error(`Resend: ${JSON.stringify(error)}`);
  return data;
}

// ── Magic link ──────────────────────────────────────────────────────────────

export async function sendMagicLinkEmail(email: string, name: string, link: string) {
  const first = name.split(" ")[0] || "there";
  const { error } = await client().emails.send({
    from: process.env.EMAIL_FROM || `${brand()} <onboarding@resend.dev>`,
    to: email,
    replyTo: process.env.EMAIL_REPLY_TO,
    subject: `Your ${brand()} sign-in link`,
    html: shell(
      `Sign in, ${escape(first)}`,
      `<p style="margin:0 0 22px;">Tap the button to open your coach. The link works for 20 minutes.</p>
       ${button(link, "Sign me in")}
       <p style="margin:22px 0 0;color:#6B7A72;font-size:13px;">If you didn't ask for this, ignore it — nothing happens until the link is opened.</p>`
    ),
    text: `Sign in to ${brand()}:\n\n${link}\n\nThe link works for 20 minutes.`,
  });
  if (error) throw new Error(`Resend: ${JSON.stringify(error)}`);
}

// ── Subscription welcome ────────────────────────────────────────────────────

export async function sendWelcomeEmail(email: string, name: string) {
  const first = name.split(" ")[0] || "there";
  const link = `${appUrl()}/coach`;

  const { error } = await client().emails.send({
    from: process.env.EMAIL_FROM || `${brand()} <onboarding@resend.dev>`,
    to: email,
    replyTo: process.env.EMAIL_REPLY_TO,
    subject: `You're in, ${first} — your coach is ready`,
    html: shell(
      `Welcome, ${escape(first)}`,
      `<p style="margin:0 0 16px;">Your coaching subscription is active. Here's what happens now:</p>
       <ul style="margin:0 0 22px;padding-left:20px;color:#23342C;line-height:1.75;">
         <li><strong>Ask anything, any time.</strong> Your coach knows your plan, your numbers and your progress.</li>
         <li><strong>Check in weekly.</strong> Log your weight and your targets get recalculated as your body changes.</li>
         <li><strong>An email every Monday</strong> with a fresh 7-day meal rotation and one thing worth knowing.</li>
       </ul>
       ${button(link, "Open my coach")}
       <p style="margin:22px 0 0;color:#6B7A72;font-size:13px;">Cancel any time from your coach page — you keep access to the end of the month you've paid for.</p>`
    ),
    text: `Welcome to ${brand()} coaching, ${first}.\n\nOpen your coach: ${link}\n\nCheck in weekly and your targets get recalculated as your body changes.`,
  });
  if (error) throw new Error(`Resend: ${JSON.stringify(error)}`);
}

// ── Abandoned-checkout reminders ────────────────────────────────────────────

export interface ReminderEmailInput {
  email: string;
  name: string;
  stage: 1 | 2 | 3;
  resumeUrl: string;
  unsubscribeUrl: string;
  price: string;
  kcal: number;
  proteinG: number;
  /** Present when they gave a target weight and a date could be estimated. */
  targetKg?: number;
  weeks?: number;
}

/**
 * The nudge for someone who finished the quiz and didn't pay.
 *
 * Written to be useful rather than pushy: it leads with the numbers they
 * already saw — which are genuinely theirs and genuinely interesting — and asks
 * once. Every stage carries a visible unsubscribe link, because a reminder to
 * buy is marketing, not a transactional receipt, and treating it otherwise is
 * how a sending domain gets blacklisted.
 */
export async function sendReminderEmail(input: ReminderEmailInput) {
  const first = input.name.split(" ")[0] || "there";

  const subjects: Record<1 | 2 | 3, string> = {
    1: `${first}, your plan is ready when you are`,
    2: `Still thinking it over, ${first}?`,
    3: `Last note from us, ${first}`,
  };

  const openers: Record<1 | 2 | 3, string> = {
    1: `You worked out your numbers earlier but didn't finish. They're saved — you don't need to answer anything again.`,
    2: `Your numbers are still saved from the other day. One tap and your full plan is built and emailed to you.`,
    3: `This is the last time we'll bring it up. Your numbers stay saved either way, so there's no rush and no hard feelings.`,
  };

  const html = shell(
    input.stage === 3 ? `One last thing, ${escape(first)}` : `Still here, ${escape(first)}?`,
    `
    <p style="margin:0 0 20px;">${escape(openers[input.stage])}</p>

    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#EFF6F2;border-radius:10px;margin:0 0 22px;">
      <tr>
        <td style="padding:16px 18px;width:50%;">
          <div style="font-size:11px;letter-spacing:.7px;text-transform:uppercase;color:#6B7A72;">Your daily target</div>
          <div style="font-size:22px;font-weight:700;color:#0E7A4F;margin-top:3px;">${input.kcal.toLocaleString()} kcal</div>
        </td>
        <td style="padding:16px 18px;width:50%;">
          <div style="font-size:11px;letter-spacing:.7px;text-transform:uppercase;color:#6B7A72;">Protein</div>
          <div style="font-size:22px;font-weight:700;color:#0E7A4F;margin-top:3px;">${input.proteinG} g</div>
        </td>
      </tr>
      ${
        input.targetKg && input.weeks
          ? `<tr><td colspan="2" style="padding:0 18px 16px;font-size:14px;color:#23342C;">
               On track for <strong>${input.targetKg} kg</strong> in about <strong>${input.weeks} weeks</strong>.
             </td></tr>`
          : ""
      }
    </table>

    <p style="margin:0 0 8px;font-size:14px;color:#23342C;">For ${escape(input.price)} you get:</p>
    <ul style="margin:0 0 22px;padding-left:20px;color:#23342C;font-size:14px;line-height:1.7;">
      <li>A 7-day meal plan with the portions written down</li>
      <li>A 4-week workout plan for your equipment</li>
      <li>Your fasting schedule and a market list</li>
    </ul>

    ${button(input.resumeUrl, "Finish and get my plan")}

    <p style="margin:20px 0 0;color:#6B7A72;font-size:13px;">
      Nothing to fill in again — the link opens your saved results.
    </p>`
  );

  const { error } = await client().emails.send({
    from: process.env.EMAIL_FROM || `${brand()} <onboarding@resend.dev>`,
    to: input.email,
    replyTo: process.env.EMAIL_REPLY_TO,
    subject: subjects[input.stage],
    html: html.replace(
      "</body>",
      `<div style="max-width:560px;margin:0 auto;padding:0 12px 24px;text-align:center;">
         <a href="${input.unsubscribeUrl}" style="color:#8A968F;font-size:11px;">Don't send me these reminders</a>
       </div></body>`
    ),
    text: [
      openers[input.stage],
      ``,
      `Your target: ${input.kcal} kcal and ${input.proteinG} g protein a day.`,
      input.targetKg && input.weeks
        ? `On track for ${input.targetKg} kg in about ${input.weeks} weeks.`
        : ``,
      ``,
      `Finish here (nothing to fill in again): ${input.resumeUrl}`,
      ``,
      `Stop these reminders: ${input.unsubscribeUrl}`,
    ]
      .filter(Boolean)
      .join("\n"),
    headers: {
      // Lets Gmail and Outlook show a native unsubscribe control, which is far
      // better for deliverability than someone hitting "report spam".
      "List-Unsubscribe": `<${input.unsubscribeUrl}>`,
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    },
  });

  if (error) throw new Error(`Resend: ${JSON.stringify(error)}`);
}

// ── Weekly ──────────────────────────────────────────────────────────────────

export interface WeeklyEmailInput {
  email: string;
  name: string;
  verdict: string;
  targetMessage: string;
  targetsChanged: boolean;
  lesson: { title: string; body: string; action: string };
  sampleDay: { slot: string; items: string; kcal: number }[];
  needsCheckIn: boolean;
}

export async function sendWeeklyEmail(input: WeeklyEmailInput) {
  const first = input.name.split(" ")[0] || "there";
  const coach = `${appUrl()}/coach`;

  const html = shell(
    `This week, ${escape(first)}`,
    `
    ${
      input.needsCheckIn
        ? `<div style="background:#FFF8EC;border-left:4px solid #C97A0E;padding:14px 16px;border-radius:8px;margin:0 0 22px;">
             <p style="margin:0;font-weight:600;color:#8A5A0B;">Time to weigh in</p>
             <p style="margin:6px 0 0;font-size:14px;color:#6B5330;">It's been a while. One number takes ten seconds and it's what keeps your targets accurate.</p>
           </div>`
        : ""
    }

    <p style="margin:0 0 8px;font-size:12px;letter-spacing:.8px;text-transform:uppercase;color:#6B7A72;">Where you are</p>
    <p style="margin:0 0 22px;font-size:15px;line-height:1.7;">${escape(input.verdict)}</p>

    <div style="background:${input.targetsChanged ? "#EFF6F2" : "#F6F8F7"};border-radius:10px;padding:16px 18px;margin:0 0 24px;">
      <p style="margin:0 0 4px;font-size:12px;letter-spacing:.8px;text-transform:uppercase;color:#6B7A72;">Your targets</p>
      <p style="margin:0;font-size:15px;line-height:1.7;color:#23342C;">${escape(input.targetMessage)}</p>
    </div>

    <p style="margin:0 0 10px;font-size:12px;letter-spacing:.8px;text-transform:uppercase;color:#6B7A72;">This week's food — day one</p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 24px;border-collapse:collapse;">
      ${input.sampleDay
        .map(
          (m) => `<tr>
            <td style="padding:9px 0;border-bottom:1px solid #E7EEEA;vertical-align:top;">
              <div style="font-weight:600;font-size:14px;color:#101C16;">${escape(m.slot)}</div>
              <div style="font-size:13px;color:#6B7A72;line-height:1.55;">${escape(m.items)}</div>
            </td>
            <td style="padding:9px 0;border-bottom:1px solid #E7EEEA;text-align:right;vertical-align:top;white-space:nowrap;font-size:13px;color:#0E7A4F;font-weight:600;">${m.kcal} kcal</td>
          </tr>`
        )
        .join("")}
    </table>

    <div style="border:1px solid #E7EEEA;border-radius:10px;padding:18px;margin:0 0 24px;">
      <p style="margin:0 0 4px;font-size:12px;letter-spacing:.8px;text-transform:uppercase;color:#0E7A4F;">This week's lesson</p>
      <p style="margin:0 0 10px;font-size:17px;font-weight:700;color:#101C16;">${escape(input.lesson.title)}</p>
      <p style="margin:0 0 12px;font-size:14px;line-height:1.7;color:#23342C;">${escape(input.lesson.body)}</p>
      <p style="margin:0;font-size:14px;line-height:1.6;color:#0A4F34;"><strong>Do this:</strong> ${escape(input.lesson.action)}</p>
    </div>

    ${button(coach, input.needsCheckIn ? "Log my weight" : "Open my coach")}

    <p style="margin:22px 0 0;color:#6B7A72;font-size:13px;">Got a question about any of this? Reply here, or ask your coach — it knows your plan.</p>`
  );

  const { error } = await client().emails.send({
    from: process.env.EMAIL_FROM || `${brand()} <onboarding@resend.dev>`,
    to: input.email,
    replyTo: process.env.EMAIL_REPLY_TO,
    subject: input.targetsChanged
      ? `${first}, your targets have changed`
      : `${first} — this week's plan and one thing worth knowing`,
    html,
    text: [
      `This week, ${first}.`,
      ``,
      input.verdict,
      ``,
      input.targetMessage,
      ``,
      `${input.lesson.title}`,
      input.lesson.body,
      `Do this: ${input.lesson.action}`,
      ``,
      `Open your coach: ${coach}`,
    ].join("\n"),
  });
  if (error) throw new Error(`Resend: ${JSON.stringify(error)}`);
}

// ── Shared chrome ───────────────────────────────────────────────────────────

function button(href: string, label: string) {
  return `<table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="background:#0E7A4F;border-radius:8px;">
    <a href="${href}" style="display:inline-block;padding:14px 32px;color:#ffffff;text-decoration:none;font-weight:600;font-size:15px;">${label}</a>
  </td></tr></table>`;
}

function shell(heading: string, inner: string) {
  return `<!doctype html><html><body style="margin:0;padding:0;background:#F4F8F6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F4F8F6;padding:28px 12px;">
    <tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:14px;overflow:hidden;">
        <tr><td style="background:#0A4F34;padding:30px 32px 26px;">
          <div style="color:#8FD9B6;font-size:11px;letter-spacing:2px;font-weight:700;">${escape(brand().toUpperCase())}</div>
          <div style="color:#ffffff;font-size:24px;font-weight:700;line-height:1.25;margin-top:10px;">${heading}</div>
        </td></tr>
        <tr><td style="padding:28px 32px 32px;color:#23342C;font-size:15px;line-height:1.7;">${inner}</td></tr>
        <tr><td style="background:#F4F8F6;padding:18px 32px;color:#8A968F;font-size:11px;line-height:1.6;">
          <p style="margin:0 0 10px;color:#4C5D55;font-size:12px;">
            Need help? Message <a href="${telegramUrl()}" style="color:#0E7A4F;font-weight:600;">@${escape(telegramHandle())} on Telegram</a> — a real person, usually same day.
          </p>
          General nutrition and exercise information, not medical advice. Speak to a doctor first if you are pregnant or breastfeeding, under 18, or manage a health condition.
        </td></tr>
      </table>
    </td></tr>
  </table></body></html>`;
}

function slug(name: string) {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "health-club"
  );
}

function html(plan: Plan, link: string) {
  const first = plan.intake.name.split(" ")[0] || "there";
  const m = plan.metrics;

  return `<!doctype html>
<html><body style="margin:0;padding:0;background:#F4F8F6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F4F8F6;padding:28px 12px;">
    <tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:14px;overflow:hidden;box-shadow:0 1px 3px rgba(16,28,22,.08);">

        <tr><td style="background:#0A4F34;padding:32px 32px 28px;">
          <div style="color:#8FD9B6;font-size:11px;letter-spacing:2px;font-weight:700;">${escape(brand().toUpperCase())}</div>
          <div style="color:#ffffff;font-size:25px;font-weight:700;line-height:1.25;margin-top:12px;">Your plan is ready, ${escape(first)}.</div>
        </td></tr>

        <tr><td style="padding:30px 32px 8px;color:#23342C;font-size:15px;line-height:1.65;">
          <p style="margin:0 0 16px;">It's attached to this email as a PDF, and you can open it in your browser any time using the button below.</p>
          <p style="margin:0 0 20px;">Here's the short version:</p>
        </td></tr>

        <tr><td style="padding:0 32px;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#EFF6F2;border-radius:10px;">
            <tr>
              ${cell("Daily calories", `${plan.targets.kcal} kcal`)}
              ${cell("Daily protein", `${plan.targets.proteinG} g`)}
            </tr>
            <tr>
              ${cell("Training", `${plan.workout.daysPerWeek} days/week`)}
              ${cell(
                m.estimatedWeeks ? "Estimated timeline" : "Focus",
                m.estimatedWeeks ? `~${m.estimatedWeeks} weeks` : plan.workout.split
              )}
            </tr>
          </table>
        </td></tr>

        <tr><td style="padding:26px 32px 4px;" align="center">
          <a href="${link}" style="display:inline-block;background:#0E7A4F;color:#ffffff;text-decoration:none;font-weight:600;font-size:15px;padding:14px 34px;border-radius:8px;">Open my plan</a>
        </td></tr>
        <tr><td style="padding:0 32px 8px;" align="center">
          <a href="${link}#calendar" style="font-size:13.5px;color:#0A4F34;text-decoration:underline;">or add it to your calendar</a>
        </td></tr>

        <tr><td style="padding:20px 32px 8px;color:#23342C;font-size:14px;line-height:1.65;">
          <p style="margin:0 0 14px;"><strong>Start here:</strong> read section 1, then cook one day of the meal plan. Don't try to change everything on Monday — pick the meal plan first, add the training in week two.</p>
          <p style="margin:0 0 14px;color:#6B7A72;font-size:13px;">Keep this email. The link above is the only copy of your plan online, and it isn't listed anywhere.</p>
          <p style="margin:0;color:#6B7A72;font-size:13px;">Reply to this email if anything doesn't make sense — it goes to a real person.</p>
        </td></tr>

        <!-- Coaching, mentioned once and quietly. They have already paid; this
             is an offer, not a bill, and it should not read like one. -->
        <tr><td style="padding:22px 32px 30px;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#FBF9F4;border-radius:10px;">
            <tr><td style="padding:18px 20px;">
              <div style="font-size:11px;letter-spacing:1px;text-transform:uppercase;color:#0E7A4F;font-weight:700;">Optional</div>
              <div style="margin-top:7px;font-size:15px;font-weight:700;color:#101C16;">Want it to answer back?</div>
              <p style="margin:6px 0 14px;font-size:13.5px;line-height:1.65;color:#6B7A72;">A PDF can't help you at 8pm when you're staring at a menu. Coaching adds an AI that knows this plan, weekly check-ins that recalculate your targets as your body changes, and fresh food every Monday.</p>
              <a href="${appUrl()}/subscribe?order=${encodeURIComponent(plan.id)}" style="display:inline-block;font-size:13.5px;font-weight:600;color:#0A4F34;text-decoration:underline;">See how coaching works &rarr;</a>
            </td></tr>
          </table>
        </td></tr>

        <tr><td style="background:#F4F8F6;padding:20px 32px;color:#8A968F;font-size:11px;line-height:1.6;">
          <p style="margin:0 0 10px;color:#4C5D55;font-size:12px;">
            Need help? Message <a href="${telegramUrl()}" style="color:#0E7A4F;font-weight:600;">@${escape(telegramHandle())} on Telegram</a> — a real person, usually same day.
          </p>
          General nutrition and exercise information, not medical advice. Speak to a doctor first if you are pregnant or breastfeeding, under 18, or manage a health condition. Full note on the last page of the PDF.
        </td></tr>

      </table>
    </td></tr>
  </table>
</body></html>`;
}

function cell(label: string, value: string) {
  return `<td style="padding:16px 18px;width:50%;">
    <div style="color:#6B7A72;font-size:11px;letter-spacing:.7px;text-transform:uppercase;">${escape(label)}</div>
    <div style="color:#0E7A4F;font-size:19px;font-weight:700;margin-top:4px;">${escape(value)}</div>
  </td>`;
}

function text(plan: Plan, link: string) {
  const first = plan.intake.name.split(" ")[0] || "there";
  return [
    `Your plan is ready, ${first}.`,
    ``,
    `It's attached as a PDF. You can also open it here: ${link}`,
    ``,
    `Daily calories: ${plan.targets.kcal} kcal`,
    `Daily protein: ${plan.targets.proteinG} g`,
    `Training: ${plan.workout.split}, ${plan.workout.daysPerWeek} days a week`,
    plan.fasting.recommended ? `Fasting: ${plan.fasting.protocol}` : ``,
    ``,
    `Start with section 1, then cook one day of the meal plan. Add the training in week two.`,
    ``,
    `Optional: coaching adds an AI that knows this plan, weekly check-ins that recalculate your targets, and fresh food every Monday. ${appUrl()}/subscribe?order=${plan.id}`,
    ``,
    `Reply to this email if anything doesn't make sense, or message @${telegramHandle()} on Telegram.`,
    ``,
    `General nutrition and exercise information, not medical advice.`,
  ]
    .filter(Boolean)
    .join("\n");
}

function escape(s: string) {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
