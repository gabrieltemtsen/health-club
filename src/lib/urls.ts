// ────────────────────────────────────────────────────────────────────────────
// Working out where "here" is.
//
// Relying on NEXT_PUBLIC_APP_URL alone is fragile: set it wrong (or forget it,
// so it defaults to localhost) and Paystack cheerfully redirects paying
// customers to a machine that isn't yours. That is a bug that costs money and
// gives no warning, so the request's own host wins over configuration —
// the customer is demonstrably on that host, so sending them back to it is
// always correct.
// ────────────────────────────────────────────────────────────────────────────

function fromEnv(): string | null {
  const raw = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (!raw) return null;
  try {
    const url = new URL(raw);
    // A localhost value in a deployed environment is a misconfiguration, not
    // an instruction. Ignore it rather than redirect real customers there.
    if (
      process.env.NODE_ENV === "production" &&
      /^(localhost|127\.0\.0\.1|0\.0\.0\.0)$/.test(url.hostname)
    ) {
      return null;
    }
    return url.origin;
  } catch {
    return null;
  }
}

function fromVercel(): string | null {
  const host =
    process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL;
  return host ? `https://${host}` : null;
}

/** Origin of the incoming request, honouring Vercel's proxy headers. */
export function originFromRequest(req: Request): string | null {
  const h = req.headers;
  const host = h.get("x-forwarded-host") || h.get("host");
  if (!host) return null;
  const proto =
    h.get("x-forwarded-proto") ||
    (host.startsWith("localhost") || host.startsWith("127.0.0.1")
      ? "http"
      : "https");
  return `${proto}://${host}`;
}

/**
 * Where to send a customer back to. Prefers the host they are actually on.
 * Use this for anything the browser will follow — Paystack callbacks above all.
 */
export function appOrigin(req?: Request): string {
  return (
    (req ? originFromRequest(req) : null) ??
    fromEnv() ??
    fromVercel() ??
    "http://localhost:3000"
  );
}

/**
 * Where to point links in emails. There is no request to lean on inside a
 * background send, so this is configuration-first — but it still refuses a
 * localhost value in production.
 */
export function publicOrigin(): string {
  return fromEnv() ?? fromVercel() ?? "http://localhost:3000";
}

/** Surfaced on the admin dashboard so misconfiguration is visible, not silent. */
export function urlDiagnostics() {
  return {
    configured: process.env.NEXT_PUBLIC_APP_URL || null,
    resolved: publicOrigin(),
    usingFallback: fromEnv() === null,
  };
}
