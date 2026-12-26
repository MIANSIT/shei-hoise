import type { Metadata } from "next";
import { PlanPricing } from "@/app/components/landing/PlanPricing";
import CTASection from "@/app/components/landing/CTASection";
import { FaqSection } from "@/app/components/landing/FaqSection";
import { Hero2 } from "@/app/components/landing2/Hero2";
import { MoneyLeakSection } from "@/app/components/landing2/MoneyLeakSection";
import { StorePreview } from "@/app/components/landing2/StorePreview";
import { OrderJourney } from "@/app/components/landing2/OrderJourney";
import { MiniDashboard } from "@/app/components/landing2/MiniDashboard";
import { RealStores } from "@/app/components/landing2/RealStores";
import { PlanFinder } from "@/app/components/landing2/PlanFinder";
import { getPublishedFaqs } from "@/lib/queries/faqs/getPublishedFaqs";
import { getPublicPlans } from "@/lib/queries/subscription/getPublicPlans";
import { getAllStores } from "@/lib/queries/stores/getallStores";
import Header from "@/app/components/common/Header";
import Footer from "@/app/components/common/Footer";

// Trial version of the home page for review. Kept out of search results so
// it never competes with "/".
export const metadata: Metadata = {
  title: "Shei Hoise (preview)",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

/** How many live shops the "real shops" section shows. */
const STORE_LIMIT = 8;

export default async function LandingPreviewPage() {
  const [faqs, plans, storeResult] = await Promise.all([
    getPublishedFaqs("home"),
    getPublicPlans(),
    getAllStores(STORE_LIMIT),
  ]);

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <Header />
      <main className="flex-1">
        {/* The story, in order: you lose money you cannot see → what it costs
            → your shop → how an order runs → try it → who uses it → which
            plan → prices. */}
        <Hero2 />
        <MoneyLeakSection />
        <StorePreview />
        <OrderJourney />
        <MiniDashboard />
        <RealStores stores={storeResult.stores} />
        <PlanFinder plans={plans} />
        <PlanPricing plans={plans} />
        <FaqSection faqs={faqs} />
        <CTASection />
      </main>
      <Footer />
    </div>
  );
}
