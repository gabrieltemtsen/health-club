import crypto from "node:crypto";

// ────────────────────────────────────────────────────────────────────────────
// Signed tokens.
//
// Kept free of any framework imports so the crypto can be unit-tested on its
// own — this is the code standing between a stranger and someone's account, so
// it needs to be testable without spinning up a request.
//
// Two purposes, both HMAC-SHA256 over a compact payload:
//   • "magic"   — single-use-ish sign-in link, short TTL
//   • "session" — cookie value, long TTL
//
// The purpose is part of the signed material, so a magic-link token can never
// be replayed as a session token.
// ────────────────────────────────────────────────────────────────────────────

export const MAGIC_TTL_MS = 20 * 60 * 1000;
export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;

function secret(): string {
  const s = process.env.AUTH_SECRET;
  if (!s || s.length < 24) {
    throw new Error(
      "AUTH_SECRET is missing or too short. Generate one with: openssl rand -base64 32"
    );
  }
  return s;
}

function b64url(input: Buffer | string): string {
  return Buffer.from(input)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

function fromB64url(input: string): Buffer {
  return Buffer.from(input.replace(/-/g, "+").replace(/_/g, "/"), "base64");
}

function sign(payload: string, purpose: string): string {
  return b64url(
    crypto.createHmac("sha256", secret()).update(`${purpose}.${payload}`).digest()
  );
}

export function makeToken(email: string, purpose: string, ttlMs: number): string {
  const body = JSON.stringify({
    e: email.toLowerCase().trim(),
    x: Date.now() + ttlMs,
    n: crypto.randomBytes(8).toString("hex"),
  });
  const payload = b64url(body);
  return `${payload}.${sign(payload, purpose)}`;
}

export function readToken(token: string, purpose: string): string | null {
  const parts = String(token).split(".");
  if (parts.length !== 2) return null;
  const [payload, signature] = parts;
  if (!payload || !signature) return null;

  const expected = sign(payload, purpose);
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  // Length check first: timingSafeEqual throws on a mismatch rather than
  // returning false.
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

  try {
    const { e, x } = JSON.parse(fromB64url(payload).toString("utf8"));
    if (typeof e !== "string" || typeof x !== "number") return null;
    if (Date.now() > x) return null;
    return e;
  } catch {
    return null;
  }
}

export const createMagicToken = (email: string) =>
  makeToken(email, "magic", MAGIC_TTL_MS);
export const verifyMagicToken = (token: string) => readToken(token, "magic");

export const createSessionToken = (email: string) =>
  makeToken(email, "session", SESSION_TTL_MS);
export const verifySessionToken = (token: string) => readToken(token, "session");

/**
 * Unsubscribe links must keep working indefinitely — someone finding a
 * months-old email and clicking "stop these" has to succeed, or they hit
 * "report spam" instead and the sending domain pays for it.
 */
const UNSUB_TTL_MS = 10 * 365 * 24 * 60 * 60 * 1000;

export const createUnsubToken = (email: string) =>
  makeToken(email, "unsub", UNSUB_TTL_MS);
export const verifyUnsubToken = (token: string) => readToken(token, "unsub");

export const SESSION_COOKIE = "hc_session";

export function authConfigured(): boolean {
  return Boolean(process.env.AUTH_SECRET && process.env.AUTH_SECRET.length >= 24);
}
