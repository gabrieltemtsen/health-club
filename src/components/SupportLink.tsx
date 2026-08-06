import { telegramHandle, telegramUrl } from "@/lib/support";

/** The Telegram glyph, so the link is recognisable at a glance. */
function TelegramIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden>
      <path d="M21.8 4.2 19 19.4c-.2 1-.8 1.2-1.6.8l-4.4-3.3-2.1 2c-.2.3-.4.4-.9.4l-.3-2.4 8.2-7.4c.3-.3 0-.5-.5-.2L7.2 14l-4.3-1.4c-.9-.3-.9-.9.2-1.3l16.6-6.4c.8-.3 1.5.2 1.2 1.3Z" />
    </svg>
  );
}

/**
 * Support contact, in two shapes.
 *
 * `inline` for a sentence, `card` for the failure states where somebody is
 * genuinely stuck and shouldn't have to hunt for a human.
 */
export default function SupportLink({
  variant = "inline",
  reason,
  onDark = false,
}: {
  variant?: "inline" | "card";
  /** What went wrong, so the card can be specific instead of generic. */
  reason?: string;
  onDark?: boolean;
}) {
  const url = telegramUrl();
  const handle = telegramHandle();

  if (variant === "inline") {
    return (
      <a
        href={url}
        target="_blank"
        rel="noreferrer noopener"
        className={`inline-flex items-center gap-1.5 font-semibold underline underline-offset-2 ${
          onDark ? "text-[var(--color-green-light)]" : "text-[var(--color-green)]"
        }`}
      >
        <TelegramIcon className="h-3.5 w-3.5" />@{handle}
      </a>
    );
  }

  return (
    <div className="rounded-xl border border-[var(--color-rule)] bg-white px-5 py-4 text-left">
      <p className="text-sm font-bold text-[var(--color-ink)]">
        Still stuck? Message a human.
      </p>
      <p className="mt-1.5 text-[13px] leading-relaxed text-[var(--color-muted)]">
        {reason ??
          "Send a message on Telegram and you'll get a reply — usually the same day."}
      </p>
      <a
        href={url}
        target="_blank"
        rel="noreferrer noopener"
        className="mt-3 inline-flex items-center gap-2 rounded-xl bg-[#229ED9] px-5 py-2.5 text-sm font-semibold text-white transition-opacity hover:opacity-90"
      >
        <TelegramIcon />
        Chat on Telegram
      </a>
    </div>
  );
}
