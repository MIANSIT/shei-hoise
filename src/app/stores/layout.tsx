import type { Metadata } from "next";
import React from "react";

const baseUrl =
  process.env.NEXT_PUBLIC_SITE_URL ||
  (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "http://localhost:3000");

export const metadata: Metadata = {
  title: "All Stores | Shei Hoise",
  alternates: { canonical: `${baseUrl}/stores` },
  description:
    "Browse all active stores on Shei Hoise. Discover unique products from verified sellers across Bangladesh.",
  openGraph: {
    title: "All Stores | Shei Hoise",
    description: "Browse all active stores on Shei Hoise.",
    type: "website",
  },
};

export default function StoresLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
