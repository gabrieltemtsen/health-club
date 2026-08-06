// ────────────────────────────────────────────────────────────────────────────
// Support contact.
//
// One source of truth, because the places that most need it are the failure
// states — a sign-in link that never arrived, a payment stuck confirming, an
// email that bounced. "Reply to your plan email" is no help to someone who
// never got one, so every dead end needs a channel that doesn't depend on
// email working.
// ────────────────────────────────────────────────────────────────────────────

export function telegramHandle(): string {
  return (
    process.env.NEXT_PUBLIC_SUPPORT_TELEGRAM?.replace(/^@/, "").trim() ||
    "gabrieltemtsen"
  );
}

export function telegramUrl(): string {
  return `https://t.me/${telegramHandle()}`;
}

export function supportEmail(): string | null {
  const raw = process.env.EMAIL_REPLY_TO?.trim();
  return raw || null;
}

export interface SupportInfo {
  telegramHandle: string;
  telegramUrl: string;
  email: string | null;
}

/** Safe to pass to a client component — nothing here is secret. */
export function supportInfo(): SupportInfo {
  return {
    telegramHandle: telegramHandle(),
    telegramUrl: telegramUrl(),
    email: supportEmail(),
  };
}
