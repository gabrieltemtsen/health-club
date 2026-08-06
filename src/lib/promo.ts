// ────────────────────────────────────────────────────────────────────────────
// Promo codes.
//
// Codes live here rather than in a database so you can add one by editing a
// file and redeploying — no admin CRUD to build, no table to migrate. Add
// `PROMO_CODES` entries as you run campaigns.
//
// GABRIEL100 is your permanent test code: it makes the order free and skips
// Paystack entirely, so you can exercise the whole flow (plan → PDF → email)
// without spending a naira. It is disabled automatically when
// DISABLE_TEST_CODES=true, so you can lock it off in production if you want.
// ────────────────────────────────────────────────────────────────────────────

export interface PromoCode {
  code: string;
  /** 0–100. 100 means free. */
  percentOff: number;
  label: string;
  /** ISO date after which the code stops working. Omit for no expiry. */
  expires?: string;
  /** Total number of redemptions allowed. Omit for unlimited. */
  maxUses?: number;
  /** Internal-only codes are never advertised on the site. */
  internal?: boolean;
}

export const PROMO_CODES: PromoCode[] = [
  {
    code: "GABRIEL100",
    percentOff: 100,
    label: "Owner test code — full access, no charge",
    internal: true,
  },
  {
    code: "TESTFREE",
    percentOff: 100,
    label: "Test code — full access, no charge",
    internal: true,
  },
  {
    code: "EARLY30",
    percentOff: 30,
    label: "Early bird — 30% off",
  },
  {
    code: "NAIJA20",
    percentOff: 20,
    label: "Launch offer — 20% off",
  },
];

export interface PromoResult {
  valid: boolean;
  code?: string;
  percentOff: number;
  label?: string;
  message: string;
  /** Amount in kobo after the discount. */
  amountKobo: number;
  free: boolean;
}

export function basePriceKobo(): number {
  const raw = Number(process.env.NEXT_PUBLIC_PRICE_KOBO ?? 150000);
  return Number.isFinite(raw) && raw > 0 ? Math.round(raw) : 150000;
}

export function applyPromo(rawCode: string | undefined | null): PromoResult {
  const base = basePriceKobo();

  if (!rawCode || !rawCode.trim()) {
    return {
      valid: false,
      percentOff: 0,
      message: "",
      amountKobo: base,
      free: false,
    };
  }

  const code = rawCode.trim().toUpperCase();
  const found = PROMO_CODES.find((p) => p.code === code);

  if (!found) {
    return {
      valid: false,
      percentOff: 0,
      message: "That code isn't valid.",
      amountKobo: base,
      free: false,
    };
  }

  if (found.internal && process.env.DISABLE_TEST_CODES === "true") {
    return {
      valid: false,
      percentOff: 0,
      message: "That code isn't valid.",
      amountKobo: base,
      free: false,
    };
  }

  if (found.expires && new Date(found.expires) < new Date()) {
    return {
      valid: false,
      percentOff: 0,
      message: "That code has expired.",
      amountKobo: base,
      free: false,
    };
  }

  const pct = Math.min(100, Math.max(0, found.percentOff));
  const amountKobo = Math.round(base * (1 - pct / 100));

  // Paystack rejects charges under ₦100 (10,000 kobo). Anything that lands in
  // that dead zone is treated as free rather than as a failed charge.
  const free = amountKobo < 10000;

  return {
    valid: true,
    code: found.code,
    percentOff: pct,
    label: found.label,
    message: free
      ? `${found.label} — no payment needed.`
      : `${pct}% off applied. You pay ${formatNaira(amountKobo)}.`,
    amountKobo: free ? 0 : amountKobo,
    free,
  };
}

export function formatNaira(kobo: number): string {
  return `₦${(kobo / 100).toLocaleString("en-NG", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  })}`;
}

/** Codes safe to show on the marketing site. */
export function publicCodes() {
  return PROMO_CODES.filter((p) => !p.internal).map(({ code, percentOff, label }) => ({
    code,
    percentOff,
    label,
  }));
}
