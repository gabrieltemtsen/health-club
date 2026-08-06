import { NextResponse } from "next/server";
import { buildPlan } from "@/lib/engine";
import { renderPlanPdf } from "@/lib/pdf";
import { getOrder, updateOrder } from "@/lib/store";

export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * Serves the plan PDF.
 *
 * The plan ID is a 14-character nanoid and acts as the capability token — if
 * you have the link you have the plan. That's a deliberate trade: it keeps the
 * product loginless, which is what makes the funnel convert. IDs are never
 * enumerable and never listed anywhere public.
 */
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const order = await getOrder(id);

  if (!order) {
    return NextResponse.json({ error: "Plan not found." }, { status: 404 });
  }

  if (order.status !== "paid" && order.status !== "delivered") {
    return NextResponse.json(
      { error: "This plan hasn't been paid for yet." },
      { status: 402 }
    );
  }

  // Regenerate if the stored order predates plan persistence.
  const plan = order.plan ?? buildPlan(order.intake, order.id);
  if (!order.plan) await updateOrder(order.id, { plan });

  const pdf = await renderPlanPdf(plan);
  const filename = `${order.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "health-club"}-plan.pdf`;

  return new NextResponse(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
