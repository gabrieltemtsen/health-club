import { NextResponse } from "next/server";
import { ensureSubscriberForOrder } from "@/lib/fulfil";
import { listOrders, listSubscribers } from "@/lib/store";

export const runtime = "nodejs";
export const maxDuration = 120;

/**
 * Creates sign-in identities for anyone who bought a plan before subscriber
 * records existed. Safe to run repeatedly — `ensureSubscriberForOrder` never
 * downgrades an existing paying subscriber.
 */
export async function POST(req: Request) {
  const expected = process.env.ADMIN_PASSWORD;
  if (!expected || req.headers.get("x-admin-password") !== expected) {
    return NextResponse.json({ error: "Unauthorised" }, { status: 401 });
  }

  const orders = await listOrders(1000);
  const paid = orders.filter(
    (o) => o.status === "paid" || o.status === "delivered"
  );

  const before = (await listSubscribers()).length;
  let processed = 0;

  for (const order of paid) {
    await ensureSubscriberForOrder(order);
    processed++;
  }

  const after = (await listSubscribers()).length;

  return NextResponse.json({
    ok: true,
    paidOrders: paid.length,
    processed,
    subscribersBefore: before,
    subscribersAfter: after,
    created: after - before,
  });
}
