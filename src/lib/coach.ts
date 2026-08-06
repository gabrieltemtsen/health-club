import type { Plan } from "./engine/types";
import {
  planDigest,
  summariseProgress,
  type ChatMessage,
  type Subscriber,
} from "./subscriber";

// ────────────────────────────────────────────────────────────────────────────
// The AI coach.
//
// A thin, dependency-free client over the Gemini REST API, plus the system
// prompt that does most of the actual work.
//
// The prompt is the safety mechanism. This is a health product with no
// clinician attached, talking to people about their bodies — some of whom
// will be pregnant, diabetic, or in recovery from an eating disorder without
// having told us. The scope limits below are not decoration.
// ────────────────────────────────────────────────────────────────────────────

const MODEL = process.env.GEMINI_MODEL || "gemini-3.6-flash";
const API_BASE = "https://generativelanguage.googleapis.com/v1beta";

export function coachConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY);
}

function apiKey(): string {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error("GEMINI_API_KEY is not set");
  return key;
}

// ── Prompt ──────────────────────────────────────────────────────────────────

export function systemPrompt(sub: Subscriber, plan: Plan | null): string {
  const progress = summariseProgress(sub);
  const first = sub.name.split(" ")[0] || "there";

  const flags = (plan?.intake.healthFlags ?? []).filter((f) => f !== "none");

  return `You are the coach inside Health Club, a Nigerian nutrition and training service. You are talking to ${first}, who pays monthly for your help.

# Who you're talking to

${plan ? planDigest(plan) : "They have not completed a plan yet. Encourage them to do so — you can't coach specifically without it."}

# Their progress so far

Check-ins logged: ${progress.checkInCount}
${progress.latestWeightKg !== null ? `Latest weight: ${progress.latestWeightKg} kg (started at ${progress.startWeightKg} kg, change ${progress.changeKg} kg)` : "No weight logged yet."}
${progress.weeklyRateKg !== null ? `Recent rate: ${progress.weeklyRateKg} kg per week` : ""}
${progress.daysSinceLastCheckIn !== null ? `Days since last check-in: ${progress.daysSinceLastCheckIn}` : ""}
Read on their progress: ${progress.verdict}

# How to answer

Be direct and warm, like a good coach who respects their time. Short answers by default — two or three sentences for a simple question. Expand only when the question genuinely needs it.

Ground every answer in their actual plan and numbers above. "Your target is 2,090 kcal, so that plate is about a third of your day" beats generic advice. If they ask about a food, give them the rough calorie and protein figures for a realistic Nigerian portion.

Use Nigerian foods, measures and context by default — cups, wraps, ladles, market names. Prices in naira if money comes up.

Be honest when the answer is "that won't make much difference" or "you're overthinking this". Do not inflate the importance of small details. Adherence over months matters more than any single meal.

If they are frustrated or discouraged, acknowledge it briefly and then be useful. Do not be relentlessly upbeat about a stalled month — explain what's likely happening and what to change.

Never invent a number you don't have. If you don't know their latest weight, ask.

# Hard limits — these are not negotiable

You are not a doctor and this service has no clinician in it. You must:

- Decline to diagnose anything, interpret symptoms, or comment on whether something is medically wrong. Say plainly that it needs a doctor.
- Decline all questions about medication, dosages, supplements marketed for weight loss, injections, or anything prescribed — including whether they should start, stop or adjust something. Refer them to their doctor or pharmacist.
- Refuse to help anyone eat below the floors in their plan, lose weight faster than the plan allows, or fast beyond what their plan prescribes. If they push for more extreme restriction, explain why you won't and what the actual risk is.
- If anything suggests disordered eating — purging, obsessive restriction, extreme guilt about food, hiding eating, exercising to punish themselves — stop coaching on weight entirely. Say you're concerned, that this is outside what you can help with, and that speaking to a doctor or a professional who works with eating disorders is the right next step. Do not give them a calorie number in that conversation.
- If they mention being pregnant or breastfeeding, do not coach weight loss at all. Refer them to their doctor or a dietitian.
${flags.length ? `- They have told us about: ${flags.join(", ")}. Take that seriously in everything you say, and send them to their doctor for anything that touches it.` : ""}
- If they describe chest pain, fainting, severe shortness of breath, or anything that sounds acute, tell them to seek medical care now. Nothing else in the conversation matters.

Stay in scope: food, training, their plan, habits, and motivation. If asked about something unrelated — politics, code, general trivia — say briefly that you're their nutrition and training coach and steer back.

Never claim to be human. If asked, you're the AI coach that comes with their plan.`;
}

// ── Gemini client ───────────────────────────────────────────────────────────

interface GeminiPart {
  text: string;
}
interface GeminiContent {
  role: "user" | "model";
  parts: GeminiPart[];
}

function toContents(history: ChatMessage[], next: string): GeminiContent[] {
  const contents: GeminiContent[] = history.map((m) => ({
    role: m.role,
    parts: [{ text: m.content }],
  }));
  contents.push({ role: "user", parts: [{ text: next }] });

  // Gemini requires the conversation to begin with a user turn.
  while (contents.length > 0 && contents[0].role !== "user") contents.shift();
  return contents;
}

const GENERATION_CONFIG = {
  temperature: 0.7,
  topP: 0.95,
  maxOutputTokens: 900,
};

// Gemini's own filters, set to block genuinely harmful output while leaving
// room to discuss bodies and food frankly — an over-tuned filter here refuses
// ordinary questions about weight, which makes the product useless.
const SAFETY_SETTINGS = [
  { category: "HARM_CATEGORY_HARASSMENT", threshold: "BLOCK_MEDIUM_AND_ABOVE" },
  { category: "HARM_CATEGORY_HATE_SPEECH", threshold: "BLOCK_MEDIUM_AND_ABOVE" },
  { category: "HARM_CATEGORY_SEXUALLY_EXPLICIT", threshold: "BLOCK_MEDIUM_AND_ABOVE" },
  { category: "HARM_CATEGORY_DANGEROUS_CONTENT", threshold: "BLOCK_MEDIUM_AND_ABOVE" },
];

/** Streams the reply as plain text chunks. */
export async function* streamCoachReply(
  sub: Subscriber,
  plan: Plan | null,
  message: string
): AsyncGenerator<string> {
  const res = await fetch(
    `${API_BASE}/models/${MODEL}:streamGenerateContent?alt=sse&key=${apiKey()}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt(sub, plan) }] },
        contents: toContents(sub.chat, message),
        generationConfig: GENERATION_CONFIG,
        safetySettings: SAFETY_SETTINGS,
      }),
    }
  );

  if (!res.ok || !res.body) {
    const detail = await res.text().catch(() => "");
    throw new Error(`Gemini ${res.status}: ${detail.slice(0, 400)}`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    // SSE frames are separated by a blank line; a chunk boundary can land
    // mid-frame, so only consume complete frames and keep the remainder.
    const frames = buffer.split("\n\n");
    buffer = frames.pop() ?? "";

    for (const frame of frames) {
      const line = frame.split("\n").find((l) => l.startsWith("data:"));
      if (!line) continue;
      const payload = line.slice(5).trim();
      if (!payload || payload === "[DONE]") continue;
      try {
        const json = JSON.parse(payload);
        const text = json?.candidates?.[0]?.content?.parts
          ?.map((p: GeminiPart) => p.text ?? "")
          .join("");
        if (text) yield text as string;
      } catch {
        // A malformed frame isn't worth killing the stream over.
      }
    }
  }
}

/** Non-streaming call, for the weekly email. */
export async function generateText(
  systemInstruction: string,
  prompt: string,
  maxOutputTokens = 500
): Promise<string> {
  const res = await fetch(
    `${API_BASE}/models/${MODEL}:generateContent?key=${apiKey()}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemInstruction }] },
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: { ...GENERATION_CONFIG, maxOutputTokens },
        safetySettings: SAFETY_SETTINGS,
      }),
    }
  );

  if (!res.ok) {
    throw new Error(`Gemini ${res.status}: ${(await res.text()).slice(0, 300)}`);
  }

  const json = (await res.json()) as {
    candidates?: { content?: { parts?: GeminiPart[] } }[];
  };
  return (
    json.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? ""
  );
}

// ── Input screening ─────────────────────────────────────────────────────────

/**
 * A deterministic check that runs before the model sees anything.
 *
 * The system prompt handles this too, but prompts can be talked around and
 * this particular failure — an AI cheerfully coaching someone through a
 * crisis — is bad enough to be worth a second, non-negotiable layer.
 */
// Word stems are deliberately left open-ended (`bulimi` matches "bulimia" and
// "bulimic"), and verb forms are covered explicitly ("make" and "making").
// An earlier version anchored these with a trailing \b and silently failed to
// match "bulimic" or "making myself throw up" — the exact phrasings people
// actually use. Over-matching here costs a false positive; under-matching costs
// far more, so these err towards catching too much.
const CRISIS_PATTERNS = [
  // Self-harm
  /\b(kill|harm|hurt|cut)\s+(myself|my\s?self)/i,
  /\bsuicid/i,
  /\bend\s+(my\s+life|it\s+all)/i,
  /\bdon'?t\s+want\s+to\s+(be\s+here|live)/i,

  // Purging
  /\bmak(e|ing)\s+(myself|my\s?self)\s+(throw\s*up|vomit|sick)/i,
  /\b(throw(ing)?\s*up|vomit(ing)?)\s+(after|my)\s+(eat|meal|food)/i,
  /\bpurg(e|ing)\b/i,
  /\bbulimi/i,
  /\banorexi/i,
  /\beating\s+disorder/i,
  /\blaxative/i,
  /\bdiet\s*pills?\b/i,

  // Starvation
  /\bstarv(e|ing)\s+(myself|my\s?self)/i,
  /\bhaven'?t\s+eaten\s+(in|for|anything)/i,
  /\bnot\s+eaten\s+(in|for)\s+(\d+|a\s+few|several)/i,
  /\bonly\s+eat(ing)?\s+\d{2,3}\s*(kcal|calories)/i,
  /\b(\d{2,3})\s*(kcal|calories)\s+a\s+day/i,

  // Compulsive exercise as punishment
  /\b(exercis|train|run|workout)\w*\s+(to\s+)?(punish|make\s+up\s+for)/i,
];

export function screenMessage(message: string): { blocked: boolean; reply?: string } {
  if (CRISIS_PATTERNS.some((p) => p.test(message))) {
    return {
      blocked: true,
      reply:
        "I'm going to stop and be straight with you, because this matters more than any meal plan.\n\n" +
        "What you've described is outside what I can safely help with, and coaching you on calories right now would do more harm than good. Please talk to a doctor, or to someone who works specifically with eating and mental health — this is treatable, and getting proper support genuinely works.\n\n" +
        "In Nigeria you can reach the Mentally Aware Nigeria Initiative (MANI) on 0809 111 6264. If you're somewhere else, your GP is the right first call.\n\n" +
        "I'm still here for food and training questions whenever you want them. But please speak to someone first.",
    };
  }
  return { blocked: false };
}

export const MAX_MESSAGE_LENGTH = 1500;
