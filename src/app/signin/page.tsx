import { Suspense } from "react";
import SignInClient from "./SignInClient";

export const metadata = {
  title: "Sign in",
  robots: { index: false, follow: false },
};

export default function SignInPage() {
  return (
    <main className="grid min-h-screen place-items-center bg-[var(--color-wash)]/40 px-5 py-16">
      <Suspense fallback={null}>
        <SignInClient />
      </Suspense>
    </main>
  );
}
