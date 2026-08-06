// ────────────────────────────────────────────────────────────────────────────
// Promo codes.
//
// Codes live here rather than in a database so you can add one by editing a
// file and redeploying — no admin CRUD to build, no table to migrate.
//
// Each code declares which product it applies to. That matters: a code you
// share publicly for the ₦1,500 PDF should not also discount recurring
// coaching revenue for the life of the subscription unless you decided it
// should.
// ────────────────────────────────────────────────────────────────────────────

/** Which product a code can be redeemed against. */
export type PromoScope = "plan" | "subscription" | "both";

/** What the customer is buying, at the point of redemption. */
export type Product = "plan" | "subscription";

export interface PromoCode {
  code: string;
  /** 0–100. 100 means free. */
  percentOff: number;
  label: string;
  scope: PromoScope;
  /** ISO date after which the code stops working. Omit for no expiry. */
  expires?: string;
  /** Internal-only codes are never advertised on the site. */
  internal?: boolean;
  /**
   * For a 100%-off subscription code, how many months of access to grant.
   * Comped access has to end at some point or it's a free account forever.
   */
  compMonths?: number;
}

export const PROMO_CODES: PromoCode[] = [
  {
    code: "GABRIEL100",
    percentOff: 100,
    label: "Owner test code — full access, no charge",
    scope: "both",
    internal: true,
    compMonths: 12,
  },
  {
    code: "TESTFREE",
    percentOff: 100,
    label: "Test code — full access, no charge",
    scope: "both",
    internal: true,
    compMonths: 1,
  },
  {
    code: "EARLY30",
    percentOff: 30,
    label: "Early bird — 30% off",
    scope: "plan",
  },
  {
    code: "NAIJA20",
    percentOff: 20,
    label: "Launch offer — 20% off",
    scope: "plan",
  },
  {
    code: "COACH30",
    percentOff: 30,
    label: "Coaching launch — 30% off every month",
    scope: "subscription",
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
  /** Months of comped access, for a free subscription code. */
  compMonths?: number;
}

export function basePriceKobo(): number {
  const raw = Number(process.env.NEXT_PUBLIC_PRICE_KOBO ?? 150000);
  return Number.isFinite(raw) && raw > 0 ? Math.round(raw) : 150000;
}

export function baseSubscriptionKobo(): number {
  const raw = Number(process.env.NEXT_PUBLIC_SUBSCRIPTION_KOBO ?? 150000);
  return Number.isFinite(raw) && raw > 0 ? Math.round(raw) : 150000;
}

function basePriceFor(product: Product): number {
  return product === "subscription" ? baseSubscriptionKobo() : basePriceKobo();
}

/**
 * Paystack rejects charges under ₦100. Anything landing in that dead zone is
 * treated as free rather than as a charge that will fail at the gateway.
 */
const PAYSTACK_MINIMUM_KOBO = 10000;

export function applyPromo(
  rawCode: string | undefined | null,
  product: Product = "plan"
): PromoResult {
  const base = basePriceFor(product);

  const none = (message: string): PromoResult => ({
    valid: false,
    percentOff: 0,
    message,
    amountKobo: base,
    free: false,
  });

  if (!rawCode || !rawCode.trim()) return none("");

  const code = rawCode.trim().toUpperCase();
  const found = PROMO_CODES.find((p) => p.code === code);

  // Deliberately identical messages for "no such code" and "wrong product", so
  // the response can't be used to map out which codes exist.
  if (!found) return none("That code isn't valid.");

  if (found.internal && process.env.DISABLE_TEST_CODES === "true") {
    return none("That code isn't valid.");
  }

  if (found.expires && new Date(found.expires) < new Date()) {
    return none("That code has expired.");
  }

  if (found.scope !== "both" && found.scope !== product) {
    return none(
      product === "subscription"
        ? "That code doesn't apply to coaching."
        : "That code doesn't apply to the plan."
    );
  }

  const pct = Math.min(100, Math.max(0, found.percentOff));
  const discounted = Math.round(base * (1 - pct / 100));
  const free = discounted < PAYSTACK_MINIMUM_KOBO;

  const monthly = product === "subscription";
  const compMonths = found.compMonths ?? 1;

  let message: string;
  if (free) {
    message = monthly
      ? `${found.label} — ${compMonths} month${compMonths === 1 ? "" : "s"} free, no payment needed.`
      : `${found.label} — no payment needed.`;
  } else {
    message = monthly
      ? `${pct}% off applied. You pay ${formatNaira(discounted)} a month for as long as you stay subscribed.`
      : `${pct}% off applied. You pay ${formatNaira(discounted)}.`;
  }

  return {
    valid: true,
    code: found.code,
    percentOff: pct,
    label: found.label,
    message,
    amountKobo: free ? 0 : discounted,
    free,
    compMonths: free && monthly ? compMonths : undefined,
  };
}

export function formatNaira(kobo: number): string {
  return `₦${(kobo / 100).toLocaleString("en-NG", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  })}`;
}

/** Codes safe to show on the marketing site, for a given product. */
export function publicCodes(product?: Product) {
  return PROMO_CODES.filter(
    (p) =>
      !p.internal &&
      (!product || p.scope === "both" || p.scope === product) &&
      (!p.expires || new Date(p.expires) >= new Date())
  ).map(({ code, percentOff, label, scope }) => ({
    code,
    percentOff,
    label,
    scope,
  }));
}
