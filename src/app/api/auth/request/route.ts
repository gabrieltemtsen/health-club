import { NextResponse } from "next/server";
import { createMagicToken } from "@/lib/auth";
import { sendMagicLinkEmail } from "@/lib/email";
import { clientIp, rateLimit } from "@/lib/ratelimit";
import { getSubscriber, listOrders, trackEvent } from "@/lib/store";
import { appOrigin } from "@/lib/urls";

export const runtime = "nodejs";

/**
 * Emails a sign-in link.
 *
 * This used to always report success, even for an address we'd never seen, on
 * the standard reasoning that "no account with that email" lets a stranger
 * enumerate your customer list. In practice that produced real customers
 * staring at "check your email" forever with no way to work out why, and the
 * thing it protected — whether some address buys nutrition plans — is close to
 * worthless to an attacker. Being useful wins.
 *
 * `found: false` now comes back explicitly so the UI can say what to do next.
 * Set STRICT_AUTH_PRIVACY=true to restore the vague behaviour.
 */
export async function POST(req: Request) {
  const limit = rateLimit(`magic:${clientIp(req)}`, 8, 10 * 60_000);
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

  const strict = process.env.STRICT_AUTH_PRIVACY === "true";
  const known = await getSubscriber(email);

  if (!known) {
    // Distinguish "bought a plan but has no sign-in record" from "we've never
    // seen you". The first is our bug and is self-healing; the second is a
    // person who simply hasn't bought anything yet.
    let hasPaidOrder = false;
    try {
      const orders = await listOrders(1000);
      hasPaidOrder = orders.some(
        (o) =>
          o.email.toLowerCase() === email &&
          (o.status === "paid" || o.status === "delivered")
      );
    } catch (err) {
      console.error("[auth] order lookup failed", err);
    }

    console.warn(
      `[auth] sign-in requested for ${email} — no subscriber record` +
        (hasPaidOrder
          ? " BUT a paid order exists. Run POST /api/admin/backfill."
          : " and no paid order.")
    );
    await trackEvent(hasPaidOrder ? "signin_needs_backfill" : "signin_unknown_email");

    if (strict) {
      return NextResponse.json({
        ok: true,
        found: null,
        message: "If that email has a plan with us, a sign-in link is on its way.",
      });
    }

    return NextResponse.json({
      ok: true,
      found: false,
      hasPaidOrder,
      message: hasPaidOrder
        ? "You do have a plan with us, but your sign-in isn't set up yet. Reply to your plan email and we'll fix it in minutes."
        : "We couldn't find a plan for that email.",
    });
  }

  const link = `${appOrigin(req)}/api/auth/callback?token=${encodeURIComponent(
    createMagicToken(email)
  )}`;

  try {
    await sendMagicLinkEmail(email, known.name, link);
  } catch (err) {
    console.error("[auth] magic link send failed", err);
    return NextResponse.json(
      {
        error:
          "We couldn't send the email just now. Please try again in a minute — " +
          "if it keeps failing, reply to your plan email and we'll sort it out.",
      },
      { status: 502 }
    );
  }

  await trackEvent("signin_link_sent");

  return NextResponse.json({
    ok: true,
    found: true,
    message: "Sign-in link sent. It works for 20 minutes.",
  });
}
