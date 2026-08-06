import type { Metadata, Viewport } from "next";
import { publicOrigin } from "@/lib/urls";
import "./globals.css";

const brand = process.env.NEXT_PUBLIC_BRAND_NAME || "Health Club";
const origin = publicOrigin();

// Kept under ~155 characters so Google shows it whole rather than truncating
// mid-sentence, and leads with the terms people actually search.
const description =
  "Free calorie calculator for Nigerian food. Get a personalised meal plan, " +
  "workout plan and fasting schedule as a PDF — ₦1,500, no subscription.";

export const metadata: Metadata = {
  metadataBase: new URL(origin),
  title: {
    default: `${brand} — Nigerian meal plans, workouts & fasting schedules`,
    template: `%s · ${brand}`,
  },
  description,
  applicationName: brand,
  authors: [{ name: brand }],
  creator: brand,
  publisher: brand,
  category: "health",
  keywords: [
    "Nigerian meal plan",
    "calories in Nigerian food",
    "weight loss Nigeria",
    "how to lose weight in Nigeria",
    "intermittent fasting Nigeria",
    "Nigerian diet plan to lose weight",
    "calorie calculator Nigeria",
    "workout plan Nigeria",
    "how to gain weight in Nigeria",
    "meal plan Lagos",
  ],
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    // en_NG tells Facebook and LinkedIn who this is for.
    locale: "en_NG",
    url: origin,
    siteName: brand,
    title: `${brand} — Nigerian meal plans, workouts & fasting schedules`,
    description,
  },
  twitter: {
    card: "summary_large_image",
    title: `${brand} — Nigerian meal plans, workouts & fasting schedules`,
    description,
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      // Lets Google show a longer snippet and a large image thumbnail.
      "max-snippet": -1,
      "max-image-preview": "large",
      "max-video-preview": -1,
    },
  },
  // iOS otherwise turns calorie figures and portion weights into phone links.
  formatDetection: { telephone: false, address: false, email: false },
  appleWebApp: { capable: true, title: brand, statusBarStyle: "default" },
  // Set GOOGLE_SITE_VERIFICATION once you add the domain in Search Console.
  verification: process.env.GOOGLE_SITE_VERIFICATION
    ? { google: process.env.GOOGLE_SITE_VERIFICATION }
    : undefined,
};

export const viewport: Viewport = {
  themeColor: "#073B28",
  width: "device-width",
  initialScale: 1,
  maximumScale: 5, // never below 5 — capping zoom breaks accessibility
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en-NG">
      <body className="antialiased">{children}</body>
    </html>
  );
}
