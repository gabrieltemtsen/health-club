import { NextResponse } from "next/server";
import { Resend } from "resend";

export const runtime = "nodejs";

/**
 * Sends a trivial email and reports exactly what Resend said.
 *
 * Email failures are otherwise invisible — the customer sees "didn't go
 * through" and you're left reading function logs. This turns a guessing game
 * into one button and a specific error message.
 */
export async function POST(req: Request) {
  const expected = process.env.ADMIN_PASSWORD;
  if (!expected || req.headers.get("x-admin-password") !== expected) {
    return NextResponse.json({ error: "Unauthorised" }, { status: 401 });
  }

  const { to } = (await req.json()) as { to?: string };
  const recipient = String(to ?? "").trim();
  if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(recipient)) {
    return NextResponse.json(
      { ok: false, error: "Enter a valid email address." },
      { status: 400 }
    );
  }

  if (!process.env.RESEND_API_KEY) {
    return NextResponse.json({
      ok: false,
      error:
        "RESEND_API_KEY is not set in this environment. Add it in Vercel → Settings → Environment Variables, then redeploy.",
    });
  }

  const from = process.env.EMAIL_FROM || "onboarding@resend.dev";

  try {
    const { data, error } = await new Resend(process.env.RESEND_API_KEY).emails.send({
      from,
      to: recipient,
      subject: "Health Club — test email",
      text: "If you're reading this, email delivery is working.",
    });

    if (error) {
      return NextResponse.json({
        ok: false,
        from,
        error: typeof error === "string" ? error : JSON.stringify(error),
        hint: hintFor(JSON.stringify(error)),
      });
    }
    return NextResponse.json({ ok: true, from, id: data?.id });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ ok: false, from, error: message, hint: hintFor(message) });
  }
}

/** Translates Resend's errors into the thing you actually have to go and do. */
function hintFor(error: string): string | undefined {
  const e = error.toLowerCase();

  if (e.includes("domain") && (e.includes("verif") || e.includes("not found"))) {
    return "The sending domain in EMAIL_FROM isn't verified with Resend. Either verify it at resend.com/domains (add the DNS records), or set EMAIL_FROM to \"Health Club <onboarding@resend.dev>\" for now.";
  }
  if (e.includes("testing emails") || e.includes("own email address")) {
    return "Resend restricts unverified accounts to sending only to the address you signed up with. Verify a domain at resend.com/domains to send to customers.";
  }
  if (e.includes("api key") || e.includes("unauthorized") || e.includes("401")) {
    return "The Resend API key is wrong or was revoked. Generate a fresh one at resend.com/api-keys.";
  }
  if (e.includes("from") || e.includes("invalid")) {
    return 'EMAIL_FROM must look like "Health Club <plans@yourdomain.com>" — a display name plus an address in angle brackets.';
  }
  return undefined;
}
