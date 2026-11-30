import type { Metadata } from "next";
import type { ReactNode } from "react";

const baseUrl =
  process.env.NEXT_PUBLIC_SITE_URL ||
  (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "http://localhost:3000");

// The page itself is a client component, so its metadata lives here.
export const metadata: Metadata = {
  title: "Help Center | Shei Hoise",
  description:
    "Answers to common questions about running your online store on Shei Hoise: orders, products, delivery and payments.",
  alternates: { canonical: `${baseUrl}/help-center` },
  openGraph: {
    title: "Help Center | Shei Hoise",
    description:
      "Answers to common questions about running your online store on Shei Hoise: orders, products, delivery and payments.",
    type: "website",
  },
};

export default function Layout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
