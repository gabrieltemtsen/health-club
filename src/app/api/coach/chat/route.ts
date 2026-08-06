import { emailFromRequest } from "@/lib/auth";
import {
  MAX_MESSAGE_LENGTH,
  coachConfigured,
  screenMessage,
  streamCoachReply,
} from "@/lib/coach";
import { buildPlan } from "@/lib/engine";
import { rateLimit } from "@/lib/ratelimit";
import { getOrder, getSubscriber, saveSubscriber, trackEvent } from "@/lib/store";
import { appendChat, hasCoachAccess } from "@/lib/subscriber";
import type { Plan } from "@/lib/engine/types";

export const runtime = "nodejs";
export const maxDuration = 60;

function textError(message: string, status: number) {
  return new Response(JSON.stringify({ error: message }), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

/** Streams the coach's reply back as plain text. */
export async function POST(req: Request) {
  const email = emailFromRequest(req);
  if (!email) return textError("Please sign in.", 401);

  const sub = await getSubscriber(email);
  if (!hasCoachAccess(sub) || !sub) {
    return textError("Your subscription isn't active.", 402);
  }

  // Generous enough for real conversation, tight enough that a runaway script
  // can't run up a Gemini bill overnight.
  const limit = rateLimit(`coach:${email}`, 40, 60 * 60_000);
  if (!limit.ok) {
    return textError(
      "You've hit the hourly message limit. It resets shortly.",
      429
    );
  }

  let message = "";
  try {
    const body = (await req.json()) as { message?: string };
    message = String(body.message ?? "").trim().slice(0, MAX_MESSAGE_LENGTH);
  } catch {
    return textError("Invalid request.", 400);
  }
  if (!message) return textError("Type a message first.", 400);

  if (!coachConfigured()) {
    return textError("The coach isn't configured yet. GEMINI_API_KEY is missing.", 503);
  }

  // Deterministic screen before the model is involved at all.
  const screened = screenMessage(message);
  if (screened.blocked && screened.reply) {
    sub.chat = appendChat(sub, "user", message);
    sub.chat = appendChat(sub, "model", screened.reply);
    await saveSubscriber(sub);
    await trackEvent("coach_message_screened");
    return new Response(screened.reply, {
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }

  let plan: Plan | null = null;
  if (sub.planId) {
    const order = await getOrder(sub.planId);
    if (order) plan = order.plan ?? buildPlan(order.intake, order.id);
  }

  const encoder = new TextEncoder();
  let full = "";

  const stream = new ReadableStream({
    async start(controller) {
      try {
        for await (const chunk of streamCoachReply(sub, plan, message)) {
          full += chunk;
          controller.enqueue(encoder.encode(chunk));
        }
      } catch (err) {
        console.error("[coach] stream failed", err);
        if (!full) {
          controller.enqueue(
            encoder.encode(
              "Sorry — I couldn't reach the coach just then. Try again in a moment."
            )
          );
        }
      } finally {
        controller.close();
        // Persist after the stream closes so a dropped connection still keeps
        // whatever was actually generated.
        try {
          sub.chat = appendChat(sub, "user", message);
          if (full) sub.chat = appendChat(sub, "model", full);
          await saveSubscriber(sub);
          await trackEvent("coach_message");
        } catch (err) {
          console.error("[coach] failed to persist chat", err);
        }
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Accel-Buffering": "no",
    },
  });
}
