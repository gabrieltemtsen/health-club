import { Suspense } from "react";
import SuccessClient from "./SuccessClient";

export const metadata = {
  title: "Payment complete",
  robots: { index: false, follow: false },
};

export default function SuccessPage() {
  return (
    <main className="grid min-h-screen place-items-center bg-[var(--color-wash)]/40 px-5 py-16">
      <Suspense
        fallback={
          <p className="text-[var(--color-muted)]">Checking your payment…</p>
        }
      >
        <SuccessClient />
      </Suspense>
    </main>
  );
}
