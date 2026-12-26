import type { Metadata } from "next";
import HeroSection from "@/app/components/landing/HeroSection";
import FeaturesSection from "@/app/components/landing/FeaturesSection";
import StatsSection from "@/app/components/landing/StatsSection";
import HowItWorksSection from "@/app/components/landing/HowItWorksSection";
import { PlanPricing } from "@/app/components/landing/PlanPricing";
import CTASection from "@/app/components/landing/CTASection";
import { FaqSection } from "@/app/components/landing/FaqSection";
import { getPublishedFaqs } from "@/lib/queries/faqs/getPublishedFaqs";
import { getPublicPlans } from "@/lib/queries/subscription/getPublicPlans";
import Header from "@/app/components/common/Header";
import Footer from "@/app/components/common/Footer";
// import StoresSection from "@/app/components/landing/StoresSection"

const baseUrl =
  process.env.NEXT_PUBLIC_SITE_URL ||
  (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "http://localhost:3000");

const title = "Create a Free Online Store in Bangladesh | Shei Hoise";
const description =
  "Start a free online store in Bangladesh. Take orders from your Facebook page and your own store link, and manage products and customers in one place.";

export const metadata: Metadata = {
  title,
  description,
  metadataBase: new URL(baseUrl),
  alternates: { canonical: baseUrl },
  openGraph: {
    title,
    description,
    url: baseUrl,
    siteName: "Shei Hoise",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title,
    description,
  },
};

// Re-read the FAQ table on each request so edits in the database show up
// immediately; the query is one small indexed read.
export const dynamic = "force-dynamic";

export default async function LandingPage() {
  // Plans are read on the server, so prices are in the first HTML.
  const [faqs, plans] = await Promise.all([getPublishedFaqs("home"), getPublicPlans()]);

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <Header />
      <main className="flex-1">
        <HeroSection />
        <FeaturesSection />
        {/* Proof after the pitch: the reader now knows what it does, so scale
            is the next question they ask. */}
        <StatsSection />
        <HowItWorksSection />
        <PlanPricing plans={plans} />
        {/* <StoresSection /> */}
        <FaqSection faqs={faqs} />
        <CTASection />
      </main>
      <Footer />
    </div>
  );
}
