import { Suspense } from "react";
import { formatNaira } from "@/lib/promo";
import SubscribeClient from "./SubscribeClient";

export const metadata = {
  title: "Coaching",
  robots: { index: false, follow: false },
};

export default function SubscribePage() {
  const price = formatNaira(
    Number(process.env.NEXT_PUBLIC_SUBSCRIPTION_KOBO ?? 150000)
  );
  return (
    <main className="grid min-h-screen place-items-center bg-[var(--color-wash)]/40 px-5 py-14">
      <Suspense fallback={null}>
        <SubscribeClient price={price} />
      </Suspense>
    </main>
  );
}
