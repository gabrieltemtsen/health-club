import { NextResponse } from "next/server";
import { findOrRecoverOrder, fulfilOrder } from "@/lib/fulfil";
import { verifyTransaction } from "@/lib/paystack";

export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * Fallback for the success page.
 *
 * The webhook is authoritative, but customers often land back on the site
 * before it arrives. This asks Paystack directly and fulfils if the charge
 * succeeded. `fulfilOrder` is idempotent, so a race with the webhook is safe.
 */
export async function GET(req: Request) {
  const reference = new URL(req.url).searchParams.get("ref");
  if (!reference) {
    return NextResponse.json({ error: "Missing reference." }, { status: 400 });
  }

  // Recovers the order from Paystack if our own store has lost it.
  const { order } = await findOrRecoverOrder(reference);
  if (!order) {
    return NextResponse.json({ error: "Order not found." }, { status: 404 });
  }

  if (order.status === "delivered" || order.status === "paid") {
    return NextResponse.json({
      status: order.status,
      orderId: order.id,
      name: order.name,
      email: order.email,
      emailFailed: Boolean(order.emailError),
    });
  }

  const tx = await verifyTransaction(reference);
  if (!tx) {
    return NextResponse.json({ status: "unknown", orderId: order.id }, { status: 202 });
  }

  if (tx.status !== "success") {
    return NextResponse.json({ status: tx.status, orderId: order.id });
  }

  const result = await fulfilOrder(order.id, {
    channel: tx.channel,
    amountKobo: tx.amount,
  });

  return NextResponse.json({
    status: "delivered",
    orderId: order.id,
    name: order.name,
    email: order.email,
    emailFailed: !result.ok,
  });
}
