import { cookies } from "next/headers";
import {
  SESSION_COOKIE,
  SESSION_TTL_MS,
  createSessionToken,
  verifySessionToken,
} from "./tokens";

// ────────────────────────────────────────────────────────────────────────────
// Cookie handling. The token crypto lives in ./tokens so it can be tested
// without a request context.
// ────────────────────────────────────────────────────────────────────────────

export {
  SESSION_COOKIE,
  authConfigured,
  createMagicToken,
  createSessionToken,
  verifyMagicToken,
  verifySessionToken,
} from "./tokens";

export async function setSessionCookie(email: string): Promise<void> {
  const jar = await cookies();
  jar.set(SESSION_COOKIE, createSessionToken(email), {
    httpOnly: true, // not readable by JavaScript, so XSS can't lift the session
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax", // survives the redirect back from Paystack
    path: "/",
    maxAge: SESSION_TTL_MS / 1000,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
}

/** The signed-in email, or null. For server components. */
export async function currentEmail(): Promise<string | null> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  return token ? verifySessionToken(token) : null;
}

/** Reads the session straight off a Request, for route handlers. */
export function emailFromRequest(req: Request): string | null {
  const header = req.headers.get("cookie");
  if (!header) return null;
  const match = header
    .split(";")
    .map((c) => c.trim())
    .find((c) => c.startsWith(`${SESSION_COOKIE}=`));
  if (!match) return null;
  return verifySessionToken(
    decodeURIComponent(match.slice(SESSION_COOKIE.length + 1))
  );
}
