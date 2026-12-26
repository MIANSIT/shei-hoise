import type { Metadata } from "next";
import HeroSection from "@/app/components/landing/HeroSection";
import FeaturesSection from "@/app/components/landing/FeaturesSection";
import StatsSection from "@/app/components/landing/StatsSection";
import HowItWorksSection from "@/app/components/landing/HowItWorksSection";
import { PlanPricing } from "@/app/components/landing/PlanPricing";
import CTASection from "@/app/components/landing/CTASection";
import { FaqSection } from "@/app/components/landing/FaqSection";
import { MoneyLeakSection } from "@/app/components/landing2/MoneyLeakSection";
import { getPublishedFaqs } from "@/lib/queries/faqs/getPublishedFaqs";
import { getPublicPlans } from "@/lib/queries/subscription/getPublicPlans";
import Header from "@/app/components/common/Header";
import Footer from "@/app/components/common/Footer";

// Trial copy of the home page for review. Kept out of search results so it
// never competes with "/".
export const metadata: Metadata = {
  title: "Shei Hoise (preview)",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default async function LandingPreviewPage() {
  const [faqs, plans] = await Promise.all([getPublishedFaqs("home"), getPublicPlans()]);

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <Header />
      <main className="flex-1">
        <HeroSection />
        {/* Lead with the money they lose, before any feature list. */}
        <MoneyLeakSection />
        <FeaturesSection />
        <StatsSection />
        <HowItWorksSection />
        <PlanPricing plans={plans} />
        <FaqSection faqs={faqs} />
        <CTASection />
      </main>
      <Footer />
    </div>
  );
}
