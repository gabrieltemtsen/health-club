import { Resend } from "resend";
import type { Plan } from "./engine/types";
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

        <tr><td style="padding:26px 32px 8px;" align="center">
          <a href="${link}" style="display:inline-block;background:#0E7A4F;color:#ffffff;text-decoration:none;font-weight:600;font-size:15px;padding:14px 34px;border-radius:8px;">Open my plan</a>
        </td></tr>

        <tr><td style="padding:20px 32px 30px;color:#23342C;font-size:14px;line-height:1.65;">
          <p style="margin:0 0 14px;"><strong>Start here:</strong> read section 1, then cook one day of the meal plan. Don't try to change everything on Monday — pick the meal plan first, add the training in week two.</p>
          <p style="margin:0 0 14px;color:#6B7A72;font-size:13px;">Keep this email. The link above is the only copy of your plan online, and it isn't listed anywhere.</p>
          <p style="margin:0;color:#6B7A72;font-size:13px;">Reply to this email if anything doesn't make sense — it goes to a real person.</p>
        </td></tr>

        <tr><td style="background:#F4F8F6;padding:20px 32px;color:#8A968F;font-size:11px;line-height:1.6;">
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
    `Reply to this email if anything doesn't make sense.`,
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
