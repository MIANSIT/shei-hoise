"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Skeleton, Empty, App } from "antd";
import { ArrowLeft, Package, CheckCircle, CheckCircle2, Sparkles, ChevronDown, ChevronUp, Phone, Mail } from "lucide-react";
import { useCurrentUser } from "@/lib/hook/useCurrentUser";
import { useTranslation } from "@/lib/hook/useTranslation";
import { getStoreSubscription } from "@/lib/queries/subscription/getStoreSubscription";
import { getPlansForStore } from "@/lib/queries/subscription/getPlansForStore";
import { parseFeatures, parseLimits, type PublicPlan } from "@/lib/queries/subscription/getPublicPlans";
import { getPlanCopy } from "@/lib/utils/planCopy";
import { PlanPoints } from "@/app/components/common/PlanPoints";
import { EnterprisePlanCard } from "@/app/components/common/EnterprisePlanCard";
import { CONTACT_INFO } from "@/lib/store/contact";
import { CYCLE_MONTHS, isFreePlan, isPlanBillingCycle, planPriceForCycle, type PlanBillingCycle } from "@/lib/utils/billingCycle";
import { isCustomPriced } from "@/lib/utils/customPricing";

type Translations = ReturnType<typeof useTranslation>;

function perCycleLabel(t: Translations, cycle: PlanBillingCycle): string {
  return cycle === "yearly" ? t.admin.subPerYear : cycle === "half_yearly" ? t.admin.subPerHalfYear : t.admin.subPerMonth;
}

function billedLabel(t: Translations, cycle: PlanBillingCycle): string {
  return cycle === "half_yearly" ? t.admin.subBilledHalfYearly : t.admin.subBilledYearly;
}

function cycleName(t: Translations, cycle: PlanBillingCycle): string {
  return cycle === "yearly" ? t.admin.subCycleYearly : cycle === "half_yearly" ? t.admin.subCycleHalfYearly : t.admin.subCycleMonthly;
}

// ── Plan card ─────────────────────────────────────────────────────────────────

function PlanCard({
  plan,
  isCurrent,
  billingCycle,
  hasSubscription,
  showAction,
  isCustomCycle,
  onSelect,
}: {
  plan: PublicPlan;
  isCurrent: boolean;
  billingCycle: PlanBillingCycle;
  hasSubscription: boolean;
  showAction: boolean;
  isCustomCycle: boolean;
  onSelect: (plan: PublicPlan) => void;
}) {
  const t = useTranslation();
  const copy = getPlanCopy(plan.slug, t);
  const tagline = copy?.tagline ?? plan.description;
  const features = copy ? [] : [...parseFeatures(plan.features), ...parseLimits(plan.limits)];
  const price = planPriceForCycle(plan, billingCycle);
  const perMonth = price / CYCLE_MONTHS[billingCycle];
  const isFree = isFreePlan(plan);
  const isLongCycle = billingCycle !== "monthly" && !isFree;
  const currency = plan.currency.trim();

  const VISIBLE_LIMIT = 5;
  const [expanded, setExpanded] = useState(false);
  const hasMore = features.length > VISIBLE_LIMIT;
  const visibleFeatures = expanded ? features : features.slice(0, VISIBLE_LIMIT);

  return (
    <div
      className={`relative rounded-2xl border p-6 sm:p-8 flex flex-col gap-4 sm:gap-5 transition-all bg-card ${
        isCurrent
          ? "border-violet-400 shadow-lg ring-2 ring-violet-300"
          : plan.is_featured
          ? "border-blue-300 shadow-xl lg:-translate-y-2"
          : "border-border shadow-sm"
      }`}
    >
      {isCurrent && (
        <div className="absolute -top-3.5 left-1/2 -translate-x-1/2">
          <span className="bg-violet-600 text-white text-xs font-semibold px-3.5 py-1 rounded-full flex items-center gap-1 shadow-sm whitespace-nowrap">
            <CheckCircle2 className="w-3 h-3" /> {t.admin.subCurrentPlan}
          </span>
        </div>
      )}
      {plan.is_featured && !isCurrent && (
        <div className="absolute -top-3.5 left-1/2 -translate-x-1/2">
          <span className="bg-blue-500 text-white text-xs font-semibold px-3.5 py-1 rounded-full flex items-center gap-1 shadow-sm whitespace-nowrap">
            <Sparkles className="w-3 h-3" /> {t.admin.subMostPopular}
          </span>
        </div>
      )}

      <div
        className={`w-11 h-11 rounded-xl flex items-center justify-center ${
          isCurrent
            ? "bg-violet-100 dark:bg-violet-900/40"
            : plan.is_featured
            ? "bg-blue-100 dark:bg-blue-900/40"
            : "bg-muted"
        }`}
      >
        <Package
          className={`w-5 h-5 ${
            isCurrent
              ? "text-violet-600 dark:text-violet-400"
              : plan.is_featured
              ? "text-blue-600 dark:text-blue-400"
              : "text-muted-foreground"
          }`}
        />
      </div>

      <div>
        <h3 className="text-lg font-bold text-foreground">{plan.name}</h3>
        {tagline && <p className="text-sm text-muted-foreground mt-1">{tagline}</p>}
      </div>

      {isCustomCycle && isCurrent ? (
        <div className="rounded-xl bg-muted/60 border border-border px-4 py-3">
          <p className="text-sm font-semibold text-foreground mb-2">{t.admin.subCustomPlanTitle}</p>
          <p className="text-xs text-muted-foreground mb-3">{t.admin.subCustomPlanDesc}</p>
          <div className="space-y-1.5">
            <a href={CONTACT_INFO.phoneHref} className="flex items-center gap-2 text-sm font-medium text-foreground hover:underline">
              <Phone className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
              {CONTACT_INFO.phone}
            </a>
            <a href={CONTACT_INFO.emailHref} className="flex items-center gap-2 text-sm font-medium text-foreground hover:underline">
              <Mail className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
              {CONTACT_INFO.email}
            </a>
          </div>
        </div>
      ) : (
        <div>
          <div className="flex items-baseline gap-1.5">
            <span className="text-3xl sm:text-4xl font-extrabold text-foreground tracking-tight">
              {isFree ? t.admin.subFreePrice : `${currency}${price.toLocaleString("en-BD")}`}
            </span>
            <span className="text-sm text-muted-foreground">
              {isFree ? t.admin.subFreeForever : perCycleLabel(t, billingCycle)}
            </span>
          </div>
          {isLongCycle && (
            <p className="text-xs text-emerald-600 dark:text-emerald-400 mt-1 font-medium">
              {t.admin.subApproxPrefix} {currency}{Math.round(perMonth).toLocaleString("en-BD")}{t.admin.subPerMonth} {billedLabel(t, billingCycle)}
            </p>
          )}
          {plan.trial_days > 0 && (
            <p className="text-xs text-violet-600 dark:text-violet-400 mt-1 font-medium">
              {plan.trial_days} {t.admin.subFreeTrialDays}
            </p>
          )}
        </div>
      )}

      {copy && (
        <div className="flex-1">
          <PlanPoints points={copy.points} summary={copy.includes} />
        </div>
      )}

      {features.length > 0 && (
        <div className="flex-1">
          <ul className="space-y-2 sm:space-y-2.5">
            {visibleFeatures.map((f) => (
              <li key={f} className="flex items-start gap-2.5 text-sm text-foreground">
                <CheckCircle className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                {f}
              </li>
            ))}
          </ul>
          {hasMore && (
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              className="flex items-center gap-1 text-xs font-semibold text-violet-600 dark:text-violet-400 hover:text-violet-700 dark:hover:text-violet-300 mt-2.5"
            >
              {expanded ? (
                <>
                  {t.admin.subShowLess} <ChevronUp className="w-3.5 h-3.5" />
                </>
              ) : (
                <>
                  +{features.length - VISIBLE_LIMIT} {t.admin.subMoreFeatures} <ChevronDown className="w-3.5 h-3.5" />
                </>
              )}
            </button>
          )}
        </div>
      )}

      {showAction && !(isCurrent && (isCustomCycle || isFree)) && (
        <button
          type="button"
          onClick={() => onSelect(plan)}
          className={`w-full text-sm font-semibold py-3 rounded-xl transition-colors ${
            isCurrent
              ? "bg-violet-50 dark:bg-violet-950/40 text-violet-700 dark:text-violet-300 hover:bg-violet-100 dark:hover:bg-violet-950/70"
              : "bg-violet-600 hover:bg-violet-700 text-white shadow-sm"
          }`}
        >
          {!hasSubscription ? t.admin.subGetStarted : isCurrent ? t.admin.subRenew : t.admin.subSwitchPlan}
        </button>
      )}
    </div>
  );
}

// ── Page ──────────────────────────────────────────────────────────────────────

export default function SubscriptionPlansPage() {
  const router = useRouter();
  const t = useTranslation();
  const { modal, message } = App.useApp();
  const { storeId, loading: userLoading, role } = useCurrentUser();

  const [currentPlanId, setCurrentPlanId] = useState<string | null>(null);
  const [hasSubscription, setHasSubscription] = useState(false);
  const [isCustomCycle, setIsCustomCycle] = useState(false);
  const [plans, setPlans] = useState<PublicPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [billingCycle, setBillingCycle] = useState<PlanBillingCycle>("monthly");

  const isSuperAdmin = role === "super_admin";
  const canPay = !isSuperAdmin;

  useEffect(() => {
    if (userLoading) return;
    if (!storeId && !isSuperAdmin) return;

    setLoading(true);

    async function load() {
      const sub = storeId ? await getStoreSubscription(storeId) : null;
      setCurrentPlanId(sub?.plan_id ?? null);
      setHasSubscription(!!sub);
      setIsCustomCycle(sub?.billing_cycle === "custom");
      if (isPlanBillingCycle(sub?.billing_cycle)) {
        setBillingCycle(sub.billing_cycle);
      }

      const fetchedPlans = await getPlansForStore(role ?? "store_owner", sub?.plan_id ?? null);
      setPlans(fetchedPlans);
    }

    load().finally(() => setLoading(false));
  }, [storeId, userLoading, role, isSuperAdmin]);

  async function activateFreePlan(plan: PublicPlan) {
    try {
      const res = await fetch("/api/subscription/activate-free-plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan_id: plan.id }),
      });
      if (!res.ok) {
        const data: { error?: string } = await res.json();
        throw new Error(data.error);
      }
      // Full load: the menu, guards and cached subscription all have to pick up the new plan.
      window.location.assign("/dashboard");
    } catch (err) {
      message.error((err instanceof Error && err.message) || t.admin.subErrGeneric);
    }
  }

  function handleSelectPlan(plan: PublicPlan) {
    if (isFreePlan(plan)) {
      modal.confirm({
        title: `${t.admin.subFreeConfirmTitle} ${plan.name}`,
        content: hasSubscription ? t.admin.subFreeConfirmSwitch : t.admin.subFreeConfirmNew,
        okText: t.admin.subContinue,
        cancelText: t.admin.subBtnCancel,
        okButtonProps: { style: { backgroundColor: "#7c3aed", borderColor: "#7c3aed" } },
        onOk: () => activateFreePlan(plan),
      });
      return;
    }

    const price = planPriceForCycle(plan, billingCycle);
    const currency = plan.currency.trim();

    const cycleLabel = cycleName(t, billingCycle).toLowerCase();
    const perLabel = perCycleLabel(t, billingCycle);

    modal.confirm({
      title: `${t.admin.subSubscribeTo} ${plan.name}`,
      content: `${t.admin.subConfirmContentStart} ${cycleLabel} ${t.admin.subConfirmContentFor} ${currency}${price.toLocaleString("en-BD")}${perLabel}. ${isCustomCycle ? `${t.admin.subCustomSwitchWarning} ` : ""}${t.admin.subConfirmContentEnd}`,
      okText: t.admin.subContinue,
      cancelText: t.admin.subBtnCancel,
      okButtonProps: { style: { backgroundColor: "#7c3aed", borderColor: "#7c3aed" } },
      onOk: () => {
        router.push(`/dashboard/subscription/checkout?plan=${plan.id}&cycle=${billingCycle}`);
      },
    });
  }

  const hasHalfYearly = plans.some((p) => planPriceForCycle(p, "half_yearly") > 0);
  const hasYearly = plans.some((p) => planPriceForCycle(p, "yearly") > 0);
  // Monthly is always offered; a longer cycle only lists plans that price it, plus the free and the
  // custom-priced ones (both have ৳0 in every price column).
  const visiblePlans =
    billingCycle === "monthly" ? plans : plans.filter((p) => isFreePlan(p) || planPriceForCycle(p, billingCycle) > 0);

  if (userLoading || loading) {
    return (
      <div className="max-w-5xl mx-auto space-y-6 py-8 px-4">
        <Skeleton active paragraph={{ rows: 2 }} />
        <Skeleton active paragraph={{ rows: 10 }} />
      </div>
    );
  }

  if (!storeId && !isSuperAdmin) {
    return (
      <div className="flex items-center justify-center min-h-[40vh]">
        <Empty description={t.admin.subStoreNotFound} />
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 pb-16">
      {/* Back link */}
      <button
        type="button"
        onClick={() => router.push("/dashboard/subscription")}
        className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors mb-6 sm:mb-8"
      >
        <ArrowLeft className="w-4 h-4" />
        {t.admin.subBackToSubscription}
      </button>

      {/* Header */}
      <div className="text-center mb-8 sm:mb-10">
        <h1 className="text-2xl sm:text-3xl font-bold text-foreground">
          {t.admin.subChooseYourPlan}
        </h1>
        <p className="text-sm sm:text-base text-muted-foreground mt-2 max-w-md mx-auto">
          {t.admin.subPlansTagline}
        </p>

        {(hasYearly || hasHalfYearly) && (
          <div className="inline-flex items-center mt-6 rounded-full border border-border bg-background p-1 gap-1">
            <button
              type="button"
              onClick={() => setBillingCycle("monthly")}
              className={`px-5 py-2 rounded-full text-sm font-semibold transition-all ${
                billingCycle === "monthly"
                  ? "bg-violet-600 text-white shadow"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {t.admin.subCycleMonthly}
            </button>
            {hasHalfYearly && (
              <button
                type="button"
                onClick={() => setBillingCycle("half_yearly")}
                className={`px-5 py-2 rounded-full text-sm font-semibold transition-all flex items-center gap-2 ${
                  billingCycle === "half_yearly"
                    ? "bg-violet-600 text-white shadow"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {t.admin.subCycleHalfYearly}
                <span
                  className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${
                    billingCycle === "half_yearly"
                      ? "bg-white/20 text-white"
                      : "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-400"
                  }`}
                >
                  {t.admin.subSave}
                </span>
              </button>
            )}
            {hasYearly && (
            <button
              type="button"
              onClick={() => setBillingCycle("yearly")}
              className={`px-5 py-2 rounded-full text-sm font-semibold transition-all flex items-center gap-2 ${
                billingCycle === "yearly"
                  ? "bg-violet-600 text-white shadow"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {t.admin.subCycleYearly}
              <span
                className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${
                  billingCycle === "yearly"
                    ? "bg-white/20 text-white"
                    : "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-400"
                }`}
              >
                {t.admin.subSave}
              </span>
            </button>
            )}
          </div>
        )}
      </div>

      {/* Plans grid */}
      {visiblePlans.length === 0 ? (
        <Empty
          description={
            billingCycle === "yearly"
              ? t.admin.subNoPlansYearly
              : billingCycle === "half_yearly"
                ? t.admin.subNoPlansHalfYearly
                : t.admin.subNoPlansGeneric
          }
        />
      ) : (
        <div
          className={`grid grid-cols-1 gap-5 md:gap-8 mx-auto sm:grid-cols-2 ${
            visiblePlans.length === 1 ? "max-w-3xl" : "lg:grid-cols-3 max-w-6xl"
          }`}
        >
          {visiblePlans.map((plan) =>
            isCustomPriced(plan) ? (
              <EnterprisePlanCard key={plan.id} isCurrent={plan.id === currentPlanId} />
            ) : (
              <PlanCard
                key={plan.id}
                plan={plan}
                isCurrent={plan.id === currentPlanId}
                billingCycle={billingCycle}
                hasSubscription={hasSubscription}
                showAction={canPay}
                isCustomCycle={isCustomCycle}
                onSelect={handleSelectPlan}
              />
            ),
          )}
        </div>
      )}
    </div>
  );
}
