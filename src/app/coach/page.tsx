import { redirect } from "next/navigation";
import { currentEmail } from "@/lib/auth";
import { buildPlan } from "@/lib/engine";
import { getOrder, getSubscriber } from "@/lib/store";
import { hasCoachAccess, summariseProgress } from "@/lib/subscriber";
import CoachClient from "./CoachClient";

export const metadata = {
  title: "Your coach",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

export default async function CoachPage() {
  const email = await currentEmail();
  if (!email) redirect("/signin");

  const sub = await getSubscriber(email);
  if (!sub) redirect("/signin?error=unknown");

  if (!hasCoachAccess(sub)) {
    redirect(`/subscribe?email=${encodeURIComponent(email)}`);
  }

  const order = sub.planId ? await getOrder(sub.planId) : null;
  const plan = order ? (order.plan ?? buildPlan(order.intake, order.id)) : null;

  return (
    <CoachClient
      name={sub.name}
      status={sub.status}
      periodEnd={sub.periodEnd ?? null}
      planId={sub.planId ?? null}
      targets={plan?.targets ?? null}
      progress={summariseProgress(sub)}
      checkIns={sub.checkIns.slice(-16)}
      history={sub.chat.slice(-24)}
    />
  );
}
