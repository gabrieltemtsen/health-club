import { Suspense } from "react";
import SignInClient from "./SignInClient";

export const metadata = {
  title: "Sign in",
  robots: { index: false, follow: false },
};

/**
 * Pulls the bare address out of `EMAIL_FROM`, which is stored in the
 * "Name <addr@domain>" form. Showing the customer exactly who the email comes
 * from is the single most useful thing when it's sitting in a spam folder.
 */
function senderAddress(): string {
  const raw = process.env.EMAIL_FROM || "";
  const match = raw.match(/<([^>]+)>/);
  return (match?.[1] ?? raw.trim()) || "our email address";
}

export default function SignInPage() {
  return (
    <main className="grid min-h-screen place-items-center bg-[var(--color-wash)]/40 px-5 py-16">
      <Suspense fallback={null}>
        <SignInClient sender={senderAddress()} />
      </Suspense>
    </main>
  );
}
