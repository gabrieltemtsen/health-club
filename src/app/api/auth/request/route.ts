import { NextResponse } from "next/server";
import { createMagicToken } from "@/lib/auth";
import { sendMagicLinkEmail } from "@/lib/email";
import { clientIp, rateLimit } from "@/lib/ratelimit";
import { getSubscriber } from "@/lib/store";
import { appOrigin } from "@/lib/urls";

export const runtime = "nodejs";

/**
 * Emails a sign-in link.
 *
 * Always reports success, whether or not the address is known. Telling an
 * anonymous caller "no account with that email" turns this endpoint into a
 * way to enumerate your customer list.
 */
export async function POST(req: Request) {
  const limit = rateLimit(`magic:${clientIp(req)}`, 6, 10 * 60_000);
  if (!limit.ok) {
    return NextResponse.json(
      { error: "Too many sign-in attempts. Try again in a few minutes." },
      { status: 429 }
    );
  }

  let email = "";
  try {
    const body = (await req.json()) as { email?: string };
    email = String(body.email ?? "").trim().toLowerCase();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(email)) {
    return NextResponse.json(
      { error: "Please enter a valid email address." },
      { status: 400 }
    );
  }

  const known = await getSubscriber(email);

  if (!known) {
    // The response stays deliberately vague to avoid leaking who's a customer,
    // but the log must not be — otherwise a legitimate user who mistypes their
    // address hits a dead end nobody can diagnose.
    console.warn(
      `[auth] sign-in requested for unknown email: ${email} — no subscriber record. ` +
        `If they bought a plan, run POST /api/admin/backfill.`
    );
  }

  if (known) {
    const link = `${appOrigin(req)}/api/auth/callback?token=${encodeURIComponent(
      createMagicToken(email)
    )}`;
    try {
      await sendMagicLinkEmail(email, known.name, link);
    } catch (err) {
      console.error("[auth] magic link send failed", err);
      return NextResponse.json(
        { error: "We couldn't send the email just now. Please try again shortly." },
        { status: 502 }
      );
    }
  }

  return NextResponse.json({
    ok: true,
    message: "If that email has a plan with us, a sign-in link is on its way.",
  });
}
