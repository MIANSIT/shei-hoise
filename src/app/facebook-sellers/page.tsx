import type { Metadata } from "next";
import Header from "@/app/components/common/Header";
import Footer from "@/app/components/common/Footer";
import { FacebookSellersContent } from "@/app/components/facebookSellers/FacebookSellersContent";
import { FaqSection } from "@/app/components/landing/FaqSection";
import { getPublishedFaqs } from "@/lib/queries/faqs/getPublishedFaqs";

const baseUrl =
  process.env.NEXT_PUBLIC_SITE_URL ||
  (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "http://localhost:3000");

const url = `${baseUrl}/facebook-sellers`;
const title = "Free Online Store for Facebook Sellers in Bangladesh | Shei Hoise";
const description =
  "Sell on Facebook? Get a free online store link, let customers order by themselves, and keep every inbox order in one place. Start free in Bangladesh.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: url },
  openGraph: { title, description, url, siteName: "Shei Hoise", type: "website" },
  twitter: { card: "summary_large_image", title, description },
};

// Re-read the FAQ table on each request, as the landing page does.
export const dynamic = "force-dynamic";

export default async function FacebookSellersPage() {
  const faqs = await getPublishedFaqs("facebook_seller");

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <Header />
      <main className="flex-1">
        <FacebookSellersContent />
        <FaqSection faqs={faqs} />
      </main>
      <Footer />
    </div>
  );
}
