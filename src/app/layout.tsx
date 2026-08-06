import type { Metadata, Viewport } from "next";
import "./globals.css";

const brand = process.env.NEXT_PUBLIC_BRAND_NAME || "Health Club";
const url = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";

export const metadata: Metadata = {
  metadataBase: new URL(url),
  title: {
    default: `${brand} — Your personalised meal, workout & fasting plan`,
    template: `%s · ${brand}`,
  },
  description:
    "Answer 9 questions and get a personalised meal plan, workout plan and fasting schedule built around Nigerian food, your body and your week. Delivered as a PDF for ₦1,500.",
  keywords: [
    "Nigerian meal plan",
    "weight loss Nigeria",
    "intermittent fasting Nigeria",
    "workout plan Nigeria",
    "calorie calculator Nigerian food",
    "gain weight Nigeria",
  ],
  openGraph: {
    type: "website",
    siteName: brand,
    title: `${brand} — Your personalised meal, workout & fasting plan`,
    description:
      "Nine questions. A meal plan built from Nigerian food, a training plan for your equipment, and a fasting schedule that fits your life. ₦1,500, no subscription.",
  },
  twitter: { card: "summary_large_image" },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  themeColor: "#0A4F34",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="antialiased">{children}</body>
    </html>
  );
}
