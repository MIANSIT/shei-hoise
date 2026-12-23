"use client";

import Link from "next/link";
import { m } from "framer-motion";
import { CheckCircle } from "lucide-react";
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
  // A quiet gold edge so the plan is noticed without competing with the one "Most Popular" card.
  const gold = plan.slug === "gold" && !highlighted;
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
        highlighted
          ? "bg-emerald-700 text-white shadow-2xl"
          : gold
            ? "border-2 border-amber-400/70 bg-linear-to-b from-amber-50/70 to-card shadow-lg shadow-amber-500/10 dark:from-amber-400/10"
            : "border border-border bg-card shadow-sm"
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
          <PlanPoints points={copy.points} inverted={highlighted} summary={copy.includes} />
        ) : (
          <ul className="space-y-2.5 text-left text-sm">
            {features.map((feature) => (
              <li key={feature} className="flex items-start gap-2.5">
                <CheckCircle
                  className={`mt-0.5 h-4 w-4 shrink-0 ${highlighted ? "text-white" : "text-emerald-500"}`}
                  aria-hidden="true"
                />
                <span className={highlighted ? "text-white" : "text-foreground"}>{feature}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="space-y-2">
        <Link
          href={isFree ? "/onboarding" : `/onboarding?plan=${plan.id}&cycle=${showYearly ? "yearly" : "monthly"}`}
          className={`inline-flex w-full items-center justify-center rounded-xl py-3 text-sm font-semibold transition-opacity hover:opacity-90 ${
            highlighted ? "bg-white text-emerald-800" : gold ? "bg-amber-500 text-white" : "bg-emerald-700 text-white"
          }`}
        >
          {isFree ? t.plans.startFree : t.plans.startPaid.replace("{plan}", plan.name)}
        </Link>
        {!isFree && (
          <Link
            href="/onboarding"
            className={`block text-center text-sm font-medium underline underline-offset-4 hover:opacity-80 ${
              highlighted ? "text-white" : "text-emerald-700"
            }`}
          >
            {t.plans.tryFreeFirst}
          </Link>
        )}
      </div>
    </m.div>
  );
}
