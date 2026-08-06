import { NextResponse } from "next/server";
import { nanoid } from "nanoid";
import { buildPreview } from "@/lib/engine";
import { clientIp, rateLimit } from "@/lib/ratelimit";
import { newReference } from "@/lib/paystack";
import { basePriceKobo } from "@/lib/promo";
import { saveOrder, trackEvent } from "@/lib/store";
import { validateIntake } from "@/lib/validate";

export const runtime = "nodejs";

/**
 * The free teaser. Computes the user's real numbers, saves a `preview` order
 * (so an abandoned checkout is still a captured lead), and returns enough of
 * the plan to prove it exists without giving it away.
 */
export async function POST(req: Request) {
  const limit = rateLimit(`preview:${clientIp(req)}`, 20, 60_000);
  if (!limit.ok) {
    return NextResponse.json(
      { error: "Too many requests. Give it a minute." },
      { status: 429 }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const result = validateIntake(body);
  if (!result.ok || !result.intake) {
    return NextResponse.json({ errors: result.errors }, { status: 400 });
  }

  const intake = result.intake;
  const preview = buildPreview(intake);

  const id = nanoid(14);
  await saveOrder({
    id,
    reference: newReference(),
    createdAt: new Date().toISOString(),
    status: "preview",
    email: intake.email,
    name: intake.name,
    phone: intake.phone,
    amountKobo: basePriceKobo(),
    intake,
    source: (body as Record<string, unknown>)?.source
      ? String((body as Record<string, unknown>).source).slice(0, 60)
      : undefined,
  });

  await trackEvent("preview_generated");

  return NextResponse.json({ orderId: id, preview });
}
