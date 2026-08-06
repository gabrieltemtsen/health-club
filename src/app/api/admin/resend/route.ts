import { NextResponse } from "next/server";
import { sendPlanEmail } from "@/lib/email";
import { buildPlan } from "@/lib/engine";
import { renderPlanPdf } from "@/lib/pdf";
import { getOrder, updateOrder } from "@/lib/store";

export const runtime = "nodejs";
export const maxDuration = 60;

/** Re-sends a plan email. For when Resend has a bad day and you need to retry. */
export async function POST(req: Request) {
  const expected = process.env.ADMIN_PASSWORD;
  if (!expected || req.headers.get("x-admin-password") !== expected) {
    return NextResponse.json({ error: "Unauthorised" }, { status: 401 });
  }

  const { orderId } = (await req.json()) as { orderId?: string };
  const order = await getOrder(String(orderId ?? ""));
  if (!order) return NextResponse.json({ error: "Not found" }, { status: 404 });

  if (order.status !== "paid" && order.status !== "delivered") {
    return NextResponse.json({ error: "Order isn't paid." }, { status: 400 });
  }

  const plan = order.plan ?? buildPlan(order.intake, order.id);

  try {
    const pdf = await renderPlanPdf(plan);
    await sendPlanEmail(plan, pdf);
    await updateOrder(order.id, {
      status: "delivered",
      deliveredAt: new Date().toISOString(),
      emailError: undefined,
      plan,
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await updateOrder(order.id, { emailError: message });
    return NextResponse.json({ ok: false, error: message }, { status: 502 });
  }
}
