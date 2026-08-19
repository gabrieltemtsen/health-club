import { NextResponse } from "next/server";
import { listOrders, saveOrder, trackEvent } from "@/lib/store";
import { readToken } from "@/lib/tokens";
import { appOrigin } from "@/lib/urls";

export const runtime = "nodejs";

/**
 * One-click unsubscribe from reminder emails.
 *
 * Handles both GET (someone clicking the link) and POST (Gmail's and Outlook's
 * native one-click unsubscribe, per RFC 8058). Both must work: if the native
 * control fails, mail clients treat the message as spam instead.
 *
 * The token is signed, so nobody can unsubscribe someone else by guessing IDs,
 * and it doesn't expire — an unsubscribe link in a months-old email must still
 * work.
 */
async function unsubscribe(token: string | null): Promise<boolean> {
  const email = token ? readToken(token, "unsub") : null;
  if (!email) return false;

  // Flag every open order for that address, so a second abandoned attempt
  // doesn't start the sequence again.
  const orders = await listOrders(1000);
  const mine = orders.filter((o) => o.email.toLowerCase().trim() === email);

  for (const order of mine) {
    if (!order.remindersUnsubscribed) {
      await saveOrder({ ...order, remindersUnsubscribed: true });
    }
  }

  await trackEvent("reminder_unsubscribed");
  return true;
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const ok = await unsubscribe(url.searchParams.get("t"));
  const origin = appOrigin(req);

  const page = (title: string, body: string) => `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex">
<title>${title}</title></head>
<body style="margin:0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;background:#F4F8F6;display:grid;place-items:center;min-height:100vh;padding:20px;">
  <div style="max-width:420px;background:#fff;border-radius:14px;padding:32px;text-align:center;">
    <h1 style="margin:0 0 10px;font-size:20px;color:#101C16;">${title}</h1>
    <p style="margin:0 0 22px;font-size:15px;line-height:1.6;color:#67766E;">${body}</p>
    <a href="${origin}" style="display:inline-block;background:#0E7A4F;color:#fff;text-decoration:none;font-weight:600;font-size:15px;padding:12px 26px;border-radius:8px;">Back to ${escapeHtml(process.env.NEXT_PUBLIC_BRAND_NAME || "Health Club")}</a>
  </div>
</body></html>`;

  const html = ok
    ? page(
        "Done — no more reminders",
        "We won't email you about finishing your plan again. If you ever want it, your results are still saved."
      )
    : page(
        "That link didn't work",
        "It may have been altered in transit. Reply to any of our emails and we'll take you off the list by hand."
      );

  return new NextResponse(html, {
    status: ok ? 200 : 400,
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });
}

/** RFC 8058 one-click, used by Gmail and Outlook's built-in unsubscribe button. */
export async function POST(req: Request) {
  const url = new URL(req.url);
  let token = url.searchParams.get("t");

  // Some clients POST the token in the body instead of the query string.
  if (!token) {
    try {
      const body = await req.text();
      token = new URLSearchParams(body).get("t");
    } catch {
      /* no body */
    }
  }

  const ok = await unsubscribe(token);
  return NextResponse.json({ ok }, { status: ok ? 200 : 400 });
}

function escapeHtml(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
