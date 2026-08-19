import { notFound, redirect } from "next/navigation";
import ResumeClient from "./ResumeClient";
import { buildPreview } from "@/lib/engine";
import { basePriceKobo, formatNaira } from "@/lib/promo";
import { getOrder, trackEvent } from "@/lib/store";

export const metadata = {
  title: "Your results",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

/**
 * Where a reminder email lands.
 *
 * Rebuilds their saved results and drops them straight at the paywall. Sending
 * someone a "you haven't paid" email that then makes them answer nine questions
 * again would lose more customers than the reminder recovers — this page is the
 * reason the reminders are worth sending at all.
 */
export default async function ResumePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const order = await getOrder(id);
  if (!order) notFound();

  // Already bought — send them to the plan rather than asking again.
  if (order.status === "paid" || order.status === "delivered") {
    redirect(`/plan/${order.id}`);
  }

  const preview = buildPreview(order.intake);
  await trackEvent("resume_opened");

  return (
    <ResumeClient
      orderId={order.id}
      firstName={order.name.split(" ")[0] || "there"}
      preview={preview}
      price={formatNaira(basePriceKobo())}
    />
  );
}
