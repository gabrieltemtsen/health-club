// ────────────────────────────────────────────────────────────────────────────
// Pre-filled WhatsApp messages.
//
// These open in WhatsApp with the text already typed, ready to edit before
// sending. Nothing is sent automatically — it's you messaging a person, which
// is exactly why it works in Nigeria and exactly why it must not read like a
// broadcast.
//
// Rules the copy follows:
//   • Short. Three lines. A paragraph on WhatsApp reads as marketing.
//   • Names them and names their real numbers, so it's obviously not a blast.
//   • Says who it is immediately — an unknown number opening with "Hi!" is
//     indistinguishable from a scam, and Nigeria has plenty of those.
//   • Gives an easy way to say no. Pushiness on someone's personal number
//     costs far more goodwill than it ever recovers.
// ────────────────────────────────────────────────────────────────────────────

export type WhatsappTone = "nudge" | "encourage" | "checkin";

export interface WhatsappContext {
  firstName: string;
  goal: "lose" | "maintain" | "gain";
  kcal: number;
  proteinG: number;
  resumeUrl: string;
  /** Have they already had an email nudge? Changes how forward to be. */
  alreadyNudged?: boolean;
  senderName?: string;
  brandName?: string;
}

function goalPhrase(goal: WhatsappContext["goal"]): string {
  if (goal === "lose") return "your fat-loss plan";
  if (goal === "gain") return "your muscle-gain plan";
  return "your plan";
}

/**
 * Normalises a Nigerian number for wa.me: 0803… → 234803…, strips spaces and
 * punctuation, leaves an already-international number alone.
 */
export function waNumber(raw: string): string {
  const digits = String(raw).replace(/\D/g, "");
  if (digits.startsWith("234")) return digits;
  if (digits.startsWith("0")) return `234${digits.slice(1)}`;
  return digits;
}

/** Is this plausibly a dialable Nigerian mobile number? */
export function isUsableNumber(raw: string | undefined): boolean {
  if (!raw) return false;
  const digits = waNumber(raw);
  // 234 + 10 digits. Catches someone typing "yes" or a half-remembered number.
  return /^234[789]\d{9}$/.test(digits);
}

export function buildWhatsappMessage(
  ctx: WhatsappContext,
  tone: WhatsappTone = "nudge"
): string {
  const sender = ctx.senderName || "Gabe";
  const brand = ctx.brandName || "Health Club";
  const name = ctx.firstName.trim().split(" ")[0] || "there";

  if (tone === "checkin") {
    return [
      `Hi ${name}, ${sender} from ${brand}.`,
      ``,
      `Just checking in — how's the plan going? Anything not working, tell me and I'll adjust it.`,
    ].join("\n");
  }

  if (tone === "encourage") {
    const target =
      ctx.goal === "gain"
        ? `${ctx.kcal.toLocaleString()} kcal and ${ctx.proteinG}g protein a day is what puts real size on`
        : `${ctx.kcal.toLocaleString()} kcal and ${ctx.proteinG}g protein a day is your number`;

    return [
      `Hi ${name}, ${sender} here from ${brand}.`,
      ``,
      `Saw you worked out your numbers — ${target}. The full plan builds every meal around that, from normal Nigerian food.`,
      ``,
      `It's here whenever you're ready: ${ctx.resumeUrl}`,
      ``,
      `No pressure at all — just say the word if you'd rather I leave it.`,
    ].join("\n");
  }

  // Default: a plain, friendly reminder.
  return [
    `Hi ${name}, ${sender} from ${brand}.`,
    ``,
    ctx.alreadyNudged
      ? `Following up once on ${goalPhrase(ctx.goal)} — your numbers (${ctx.kcal.toLocaleString()} kcal, ${ctx.proteinG}g protein) are still saved, nothing to fill in again.`
      : `You worked out your numbers with us — ${ctx.kcal.toLocaleString()} kcal and ${ctx.proteinG}g protein a day. ${goalPhrase(ctx.goal)[0].toUpperCase() + goalPhrase(ctx.goal).slice(1)} is ready when you are.`,
    ``,
    ctx.resumeUrl,
    ``,
    `Happy to answer anything first. And just tell me if you'd rather not hear from me.`,
  ].join("\n");
}

/** A wa.me link with the message pre-filled. */
export function waLink(
  phone: string,
  ctx: WhatsappContext,
  tone: WhatsappTone = "nudge"
): string {
  const text = encodeURIComponent(buildWhatsappMessage(ctx, tone));
  return `https://wa.me/${waNumber(phone)}?text=${text}`;
}
