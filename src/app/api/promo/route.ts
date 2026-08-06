import { NextResponse } from "next/server";
import { applyPromo } from "@/lib/promo";
import { clientIp, rateLimit } from "@/lib/ratelimit";

export const runtime = "nodejs";

/** Validates a promo code and returns the price after discount. */
export async function POST(req: Request) {
  // Tight limit: this endpoint is the obvious target for brute-forcing codes.
  const limit = rateLimit(`promo:${clientIp(req)}`, 12, 60_000);
  if (!limit.ok) {
    return NextResponse.json(
      { valid: false, message: "Too many attempts. Try again shortly." },
      { status: 429 }
    );
  }

  let code = "";
  try {
    const body = (await req.json()) as { code?: string };
    code = String(body.code ?? "").slice(0, 40);
  } catch {
    return NextResponse.json({ valid: false, message: "Invalid request." }, { status: 400 });
  }

  return NextResponse.json(applyPromo(code));
}
