// app/about/page.tsx
import type { Metadata } from "next";
import React from "react";

export const metadata: Metadata = {
  title: "About Us | Shei Hoise",
  description:
    "Learn about Shei Hoise – the multi-tenant e-commerce platform that empowers store owners to sell online with powerful tools and insights.",
  openGraph: {
    title: "About Us | Shei Hoise",
    description:
      "Learn about Shei Hoise – the multi-tenant e-commerce platform that empowers store owners to sell online.",
    type: "website",
  },
};
import CTASection from "@/app/components/websiteDetialsSection/CTASection";
import { PageHero } from "@/app/components/common/PageHero";
import { SectionEyebrow } from "@/app/components/landing/SectionEyebrow";
import { Feature } from "@/lib/types/content.types";
import Header from "../components/common/Header";
import { BarChart3, Check, ShoppingCart, Package, UserPlus, PackagePlus, Send } from "lucide-react";
import { AboutStats } from "@/app/components/about/AboutStats";
import { FaqSection } from "@/app/components/landing/FaqSection";
import { getPublishedFaqs } from "@/lib/queries/faqs/getPublishedFaqs";
import { translations } from "@/lib/i18n/translations";
import Footer from "../components/common/Footer";

const features: Feature[] = [
  {
    id: "dashboard",
    icon: <BarChart3 className="w-7 h-7" />,
    title: "Advanced Dashboard",
    description:
      "Complete business overview with real-time analytics, order tracking, and performance metrics in one intuitive interface.",
  },
  {
    id: "product-management",
    icon: <ShoppingCart className="w-7 h-7" />,
    title: "Smart Product Management",
    description:
      "Easily manage inventory, bulk operations, and product variations with automated stock tracking and alerts.",
  },
  {
    id: "order-management",
    icon: <Package className="w-7 h-7" />,
    title: "Streamlined Order Processing",
    description:
      "Automated order workflows, status updates, and customer notifications to ensure smooth operations.",
  },
];

// The figures and the three steps come from the landing page's own text, so the two pages never disagree.
const landing = translations.en.landing;

const stats = [
  { value: landing.stat1Value, label: landing.stat1Label, caption: landing.statStoresCaption },
  { value: landing.stat2Value, label: landing.stat2Label, caption: landing.statOrdersCaption },
  { value: landing.statProductsValue, label: landing.statProductsLabel, caption: landing.statProductsCaption },
];

const steps = [
  { icon: <UserPlus className="h-6 w-6" />, title: landing.step1Title, description: landing.step1Desc },
  { icon: <PackagePlus className="h-6 w-6" />, title: landing.step2Title, description: landing.step2Desc },
  { icon: <Send className="h-6 w-6" />, title: landing.step3Title, description: landing.step3Desc },
];

// Re-read the FAQ table on each request, as the landing page does.
export const dynamic = "force-dynamic";

const reasons = [
  "No technical skills required",
  "Free plan with no end date",
  "Enterprise features at startup prices",
];

export default async function AboutPage() {
  const faqs = await getPublishedFaqs("about_us");

  return (
    <div className="bg-background min-h-screen flex flex-col">
      <Header />

      <PageHero
        eyebrow="About Shei Hoise"
        title="Modernizing CashFlow Operations"
        description="We provide enterprise-grade e-commerce tools for Facebook entrepreneurs, making professional online selling accessible to everyone."
      />

      <main className="flex-1">
        {/* Mission */}
        <section className="mx-auto grid max-w-7xl items-center gap-10 px-4 pb-14 md:px-8 md:pb-20 lg:grid-cols-[1.2fr_0.8fr] lg:gap-16">
          <div>
            <h2 className="mb-6 text-3xl font-extrabold tracking-tight text-foreground md:text-5xl">
              Empowering Digital Entrepreneurs
            </h2>
            <p className="mb-6 text-xl font-medium leading-relaxed text-foreground md:text-2xl">
              Shei Hoise was founded on a simple yet powerful insight: brilliant
              entrepreneurs were building successful businesses on Facebook but
              lacked the technical infrastructure to scale their operations
              efficiently.
            </p>
            <div className="space-y-5 text-lg leading-relaxed text-muted-foreground">
              <p>
                We bridge the crucial gap between social media commerce and
                professional e-commerce by delivering enterprise-level tools
                through an intuitive, user-friendly platform.
              </p>
              <p>
                Our platform transforms your Facebook presence into a
                fully-functional online store with inventory management, order
                processing, and customer analytics - all without requiring
                technical expertise.
              </p>
            </div>
          </div>

          <div className="relative overflow-hidden rounded-3xl bg-linear-to-br from-emerald-600 via-emerald-700 to-emerald-900 p-8 text-white shadow-2xl shadow-emerald-900/20 md:p-10">
            <div aria-hidden="true" className="pointer-events-none absolute -top-24 -right-24 h-64 w-64 rounded-full bg-white/10 blur-3xl" />
            <h3 className="relative mb-6 text-2xl font-bold">Why Choose Shei Hoise?</h3>
            <ul className="relative space-y-4">
              {reasons.map((reason) => (
                <li key={reason} className="flex items-center gap-3 rounded-2xl bg-white/10 p-4 ring-1 ring-white/15">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/20">
                    <Check className="h-4 w-4" />
                  </span>
                  <span className="font-medium">{reason}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Numbers */}
        <section className="mx-auto max-w-7xl px-4 pb-14 md:px-8 md:pb-20">
          <AboutStats stats={stats} railLabel={landing.statsRailLabel} asOf={landing.statsAsOf} />
        </section>

        {/* What it does */}
        <section className="relative overflow-hidden bg-zinc-950 py-14 text-white md:py-20">
          <div aria-hidden="true" className="pointer-events-none absolute -top-40 left-1/2 h-96 w-3xl -translate-x-1/2 rounded-full bg-chart-2/20 blur-3xl" />
          <div className="relative mx-auto max-w-7xl px-4 md:px-8">
            <div className="mb-10 text-center md:mb-12">
              <SectionEyebrow dark>What you get</SectionEyebrow>
              <h2 className="mx-auto mb-4 max-w-3xl text-3xl font-bold leading-tight md:text-5xl">
                Everything You Need to Succeed
              </h2>
              <p className="mx-auto max-w-2xl text-lg text-zinc-400 md:text-xl">
                Our comprehensive platform provides all the tools to manage and grow your Facebook business efficiently
              </p>
            </div>

            <div className="grid gap-4 md:grid-cols-3 md:gap-5">
              {features.map((feature) => (
                <div
                  key={feature.id}
                  className="group rounded-3xl border border-white/10 bg-white/4 p-7 backdrop-blur transition-all duration-300 hover:-translate-y-1 hover:border-chart-2/50 hover:bg-white/8"
                >
                  <div className="mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-white/6 text-chart-2 ring-1 ring-white/15">
                    {feature.icon}
                  </div>
                  <h3 className="mb-2 text-xl font-semibold text-white">{feature.title}</h3>
                  <p className="leading-relaxed text-zinc-400">{feature.description}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* How it works */}
        <section className="mx-auto max-w-7xl px-4 py-14 md:px-8 md:py-20">
          <div className="mb-10 text-center md:mb-12">
            <SectionEyebrow>How it works</SectionEyebrow>
            <h2 className="mx-auto mb-4 max-w-3xl text-3xl font-extrabold tracking-tight md:text-5xl">
              {landing.howTitle}
            </h2>
            <p className="mx-auto max-w-2xl text-lg text-muted-foreground md:text-xl">{landing.howSubtitle}</p>
          </div>
          <div className="grid gap-4 md:grid-cols-3 md:gap-5">
            {steps.map((step, index) => (
              <div
                key={step.title}
                className="relative overflow-hidden rounded-3xl border border-border/70 bg-linear-to-b from-card to-muted/30 p-7 transition-all duration-300 hover:-translate-y-1 hover:border-chart-2/50 hover:shadow-xl hover:shadow-chart-2/5"
              >
                <span aria-hidden="true" className="pointer-events-none absolute -top-3 right-5 text-8xl font-black leading-none text-chart-2/10">
                  {index + 1}
                </span>
                <div className="relative mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-chart-2/10 text-chart-2 ring-1 ring-chart-2/20">
                  {step.icon}
                </div>
                <h3 className="relative mb-2 text-xl font-semibold">{step.title}</h3>
                <p className="relative leading-relaxed text-muted-foreground">{step.description}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Questions people ask */}
        <FaqSection faqs={faqs} />

        {/* Closing ask */}
        <section className="mx-auto max-w-7xl px-4 pt-4 md:px-8 md:pt-8">
          <CTASection
            title="Start Your Shei Hoise Journey Today"
            description="Keep orders, products and customers in one place instead of the inbox. The Free plan has no end date."
            buttonText="Open your free store"
            buttonHref="/onboarding"
            secondaryText="Have a question first? Talk to us"
            variant="primary"
          />
        </section>
      </main>

      <Footer />
    </div>
  );
}
