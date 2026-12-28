import type { Metadata } from "next";
import { Anek_Bangla, Bricolage_Grotesque } from "next/font/google";
import { PlanPricing } from "@/app/components/landing/PlanPricing";
import { FaqSection } from "@/app/components/landing/FaqSection";
import { Hero3 } from "@/app/components/landing3/Hero3";
import { Bills3, Problems3 } from "@/app/components/landing3/Problems3";
import { Journey3 } from "@/app/components/landing3/Journey3";
import { MoneyLeak3 } from "@/app/components/landing3/MoneyLeak3";
import { Playground3 } from "@/app/components/landing3/Playground3";
import { Counter3 } from "@/app/components/landing3/Counter3";
import { Cta3, Finder3, Numbers3 } from "@/app/components/landing3/Closing3";
import styles from "@/app/components/landing3/home3.module.css";
import { getPublishedFaqs } from "@/lib/queries/faqs/getPublishedFaqs";
import { getPublicPlans } from "@/lib/queries/subscription/getPublicPlans";
import { getAllStores } from "@/lib/queries/stores/getallStores";
import { supabaseAdmin } from "@/lib/supabase/admin";
import Header from "@/app/components/common/Header";
import Footer from "@/app/components/common/Footer";

// Fonts for this trial page only, so the rest of the site is unaffected.
const bricolage = Bricolage_Grotesque({ subsets: ["latin"], weight: ["700", "800"], variable: "--font-bricolage", display: "swap" });
const anek = Anek_Bangla({ subsets: ["bengali", "latin"], weight: ["400", "600", "700", "800"], variable: "--font-anek", display: "swap" });

// Trial design for review. Kept out of search results so it never competes with "/".
export const metadata: Metadata = {
  title: "Shei Hoise (preview 3)",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

/** Only the shop count is needed from the store query. */
const STORE_LIMIT = 1;

type CountTable = "orders" | "products";

/** Rows in a table (optionally with one status); 0, and the figure is hidden, if the count fails. */
async function countRows(table: CountTable, status?: string): Promise<number> {
  try {
    let query = supabaseAdmin.from(table).select("id", { count: "exact", head: true });
    if (status) query = query.eq("status", status);
    const { count, error } = await query;
    if (error) return 0;
    return count ?? 0;
  } catch {
    return 0;
  }
}

export default async function LandingPreview3Page() {
  const [faqs, plans, storeResult, orderCount, productCount, deliveredCount] = await Promise.all([
    getPublishedFaqs("home"),
    getPublicPlans(),
    getAllStores(STORE_LIMIT),
    countRows("orders"),
    countRows("products"),
    countRows("orders", "delivered"),
  ]);
  const numbers = { shops: storeResult.total, orders: orderCount, products: productCount, delivered: deliveredCount };

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <Header />
      <main className={`flex-1 ${styles.page} ${bricolage.variable} ${anek.variable}`}>
        {/* Problem → what it costs you → one order's story → try it yourself
            → counter sales → who uses it → which plan → prices. */}
        <Hero3 shops={storeResult.total} orders={orderCount} />
        <Bills3 />
        <Problems3 />
        <MoneyLeak3 />
        <Journey3 />
        <Playground3 />
        <Counter3 />
        <Numbers3 numbers={numbers} />
        <Finder3 plans={plans} />
        <PlanPricing plans={plans} variant="navy" />
        <FaqSection faqs={faqs} />
        <Cta3 />
      </main>
      <Footer />
    </div>
  );
}
