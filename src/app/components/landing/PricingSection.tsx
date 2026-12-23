"use client";

import { useEffect, useState } from "react";
import PricingCard from "@/app/components/landing/PriceTag/PricingCard";
import { EnterprisePlanCard } from "@/app/components/common/EnterprisePlanCard";
import { useTranslation } from "@/lib/hook/useTranslation";
import { getPublicPlans, type PublicPlan } from "@/lib/queries/subscription/getPublicPlans";
import { CURRENCY_ICONS, Currency } from "@/lib/types/enums";
import { isCustomPriced } from "@/lib/utils/customPricing";
import { SectionEyebrow } from "./SectionEyebrow";

function getCurrencySymbol(code: string): string {
  return CURRENCY_ICONS[code.trim() as Currency] ?? code;
}

export default function PricingSection() {
  const t = useTranslation();
  const [plans, setPlans] = useState<PublicPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [yearly, setYearly] = useState(false);

  useEffect(() => {
    getPublicPlans()
      .then(setPlans)
      .catch(() => setPlans([]))
      .finally(() => setLoading(false));
  }, []);

  const hasYearly = plans.some((plan) => plan.price_yearly > 0);
  const cycles = [
    { label: t.plans.monthly, value: false },
    { label: t.plans.yearly, value: true },
  ];

  return (
    <section id="pricing" className="bg-linear-to-b from-muted/40 via-muted/20 to-transparent px-4 py-14 md:px-8 md:py-20">
      <div className="container mx-auto mb-12 text-center">
        <SectionEyebrow>{t.landing.pricingEyebrow}</SectionEyebrow>
        <h2 className="mb-4 text-3xl font-extrabold tracking-tight md:text-5xl">{t.landing.pricingTitle}</h2>
        <p className="mx-auto max-w-2xl text-lg text-muted-foreground">{t.landing.pricingSubtitle}</p>

        {hasYearly && (
          <div className="mt-8 inline-flex items-center gap-1 rounded-full border border-border bg-background p-1 shadow-sm">
            {cycles.map((cycle) => (
              <button
                key={cycle.label}
                type="button"
                aria-pressed={yearly === cycle.value}
                onClick={() => setYearly(cycle.value)}
                className={`rounded-full px-5 py-2 text-sm font-medium transition-colors ${
                  yearly === cycle.value ? "bg-emerald-700 text-white" : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {cycle.label}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="mx-auto grid max-w-7xl gap-6 md:grid-cols-2 lg:grid-cols-3">
        {loading
          ? [0, 1, 2].map((i) => <div key={i} className="h-[32rem] animate-pulse rounded-2xl border border-border bg-card" />)
          : plans.map((plan) =>
              isCustomPriced(plan) ? (
                <EnterprisePlanCard key={plan.id} />
              ) : (
                <PricingCard key={plan.id} plan={plan} yearly={yearly} currency={getCurrencySymbol(plan.currency)} />
              ),
            )}
        {!loading && plans.length === 0 && (
          <p className="self-center text-center text-muted-foreground md:col-span-2 lg:col-span-3">{t.plans.noPlans}</p>
        )}
      </div>
    </section>
  );
}
