import { NextResponse } from "next/server";
import { buildIcs, parseCalendarOptions } from "@/lib/calendar";
import { buildPlan } from "@/lib/engine";
import { getOrder, trackEvent, updateOrder } from "@/lib/store";

export const runtime = "nodejs";

/**
 * Serves the plan as an .ics file.
 *
 * Same capability-token model as the PDF: the 14-character plan id is the
 * credential, and it isn't listed anywhere public.
 */
export async function GET(
  req: Request,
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

  const plan = order.plan ?? buildPlan(order.intake, order.id);
  if (!order.plan) await updateOrder(order.id, { plan });

  const options = parseCalendarOptions(new URL(req.url).searchParams);
  const ics = buildIcs(plan, options);

  await trackEvent("calendar_downloaded");

  const filename = `${
    order.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") ||
    "health-club"
  }-plan.ics`;

  return new NextResponse(ics, {
    headers: {
      // text/calendar is what makes phones offer "Add to Calendar" rather than
      // downloading an unopenable file.
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
