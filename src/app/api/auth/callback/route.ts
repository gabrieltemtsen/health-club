import { NextResponse } from "next/server";
import { setSessionCookie, verifyMagicToken } from "@/lib/auth";
import { appOrigin } from "@/lib/urls";

export const runtime = "nodejs";

/** Exchanges a magic-link token for a session cookie. */
export async function GET(req: Request) {
  const token = new URL(req.url).searchParams.get("token");
  const origin = appOrigin(req);

  const email = token ? verifyMagicToken(token) : null;
  if (!email) {
    return NextResponse.redirect(`${origin}/signin?error=expired`);
  }

  await setSessionCookie(email);
  return NextResponse.redirect(`${origin}/coach`);
}
