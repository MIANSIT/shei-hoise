"use client";

import Link from "next/link";
import { m } from "framer-motion";
import { PlanPoints } from "@/app/components/common/PlanPoints";
import { useTranslation } from "@/lib/hook/useTranslation";
import { useLocalNum } from "@/lib/hook/useLocalNum";
import { parseFeatures, parseLimits, type PublicPlan } from "@/lib/queries/subscription/getPublicPlans";
import { isFreePlan } from "@/lib/utils/billingCycle";
import { getPlanCopy } from "@/lib/utils/planCopy";

interface PricingCardProps {
  plan: PublicPlan;
  yearly: boolean;
  currency: string;
}

/** One plan on the landing page. Every plan starts at sign-up; Pro is then bought from the dashboard. */
export default function PricingCard({ plan, yearly, currency }: PricingCardProps) {
  const t = useTranslation();
  const n = useLocalNum();
  const copy = getPlanCopy(plan.slug, t);
  const isFree = isFreePlan(plan);
  const highlighted = plan.is_featured;
  const showYearly = yearly && plan.price_yearly > 0;
  const price = showYearly ? plan.price_yearly : plan.price_monthly;
  const savePercent = showYearly ? Math.round((1 - plan.price_yearly / (plan.price_monthly * 12)) * 100) : 0;
  const muted = highlighted ? "text-white/85" : "text-muted-foreground";
  const features = copy ? [] : [...parseFeatures(plan.features), ...parseLimits(plan.limits)];

  return (
    <m.div
      initial={{ opacity: 0, y: 40 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      transition={{ duration: 0.6 }}
      className={`relative flex flex-col gap-5 rounded-2xl p-6 sm:p-8 ${
        highlighted ? "bg-emerald-700 text-white shadow-2xl" : "border border-border bg-card shadow-sm"
      }`}
    >
      {highlighted && (
        <span className="absolute -top-3.5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-foreground px-4 py-1 text-xs font-semibold text-background">
          {t.landing.mostPopular}
        </span>
      )}

      <div>
        <h3 className="text-xl font-bold">{plan.name}</h3>
        <p className={`mt-1 text-sm ${muted}`}>{copy?.tagline ?? plan.description}</p>
      </div>

      <div>
        <p className="flex flex-wrap items-baseline gap-x-2">
          <span className="text-3xl font-extrabold tracking-tight sm:text-4xl">
            {currency}{n(price.toLocaleString("en-BD"))}
          </span>
          <span className={`text-sm ${muted}`}>
            {isFree ? t.admin.subFreeForever : showYearly ? t.plans.perYear : t.plans.perMonth}
          </span>
        </p>
        {savePercent > 0 && (
          <p className={`mt-1 text-sm font-medium ${highlighted ? "text-white" : "text-emerald-600"}`}>
            {n(t.plans.saveAmount.replace("{percent}", String(savePercent)))}
          </p>
        )}
      </div>

      <div className="flex-1">
        {copy ? (
          <PlanPoints points={copy.points} inverted={highlighted} />
        ) : (
          <ul className={`space-y-2 text-left text-sm ${muted}`}>
            {features.map((feature) => (
              <li key={feature}>{feature}</li>
            ))}
          </ul>
        )}
      </div>

      <Link
        href="/onboarding"
        className={`inline-flex w-full items-center justify-center rounded-xl py-3 text-sm font-semibold transition-opacity hover:opacity-90 ${
          highlighted ? "bg-white text-emerald-800" : "bg-emerald-700 text-white"
        }`}
      >
        {plan.slug === "pro" ? t.plans.startPro : t.plans.startFree}
      </Link>
    </m.div>
  );
}
