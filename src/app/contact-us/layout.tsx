import type { Metadata } from "next";
import type { ReactNode } from "react";

const baseUrl =
  process.env.NEXT_PUBLIC_SITE_URL ||
  (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "http://localhost:3000");

// The page itself is a client component, so its metadata lives here.
export const metadata: Metadata = {
  title: "Contact Us | Shei Hoise",
  description:
    "Get in touch with the Shei Hoise team for help setting up your online store, billing or anything else.",
  alternates: { canonical: `${baseUrl}/contact-us` },
  openGraph: {
    title: "Contact Us | Shei Hoise",
    description:
      "Get in touch with the Shei Hoise team for help setting up your online store, billing or anything else.",
    type: "website",
  },
};

export default function Layout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
