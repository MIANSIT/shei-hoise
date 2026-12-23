"use client";

import Link from "next/link";
import { ArrowRight, Check, Lock } from "lucide-react";
import { useTranslation } from "@/lib/hook/useTranslation";
import { useLocalNum } from "@/lib/hook/useLocalNum";
import { usePermissions } from "@/lib/context/PermissionsContext";
import { planFeatureFlags, usePublicPlans } from "@/lib/hook/useProPlan";
import type { PublicPlan } from "@/lib/queries/subscription/getPublicPlans";
import { getPlanCopy } from "@/lib/utils/planCopy";
import { isCustomPriced } from "@/lib/utils/customPricing";
import { ESSENTIALS_FEATURE, isEssentialsRoute } from "@/lib/utils/essentialsPlan";
import { findLockedPage, planUnlocks, type LockedPage } from "@/lib/utils/lockedFeatures";
import { usePlanFeatureFlags } from "@/lib/context/EssentialsPlanContext";
import FeatureLocked from "./FeatureLocked";

interface ProFeaturePreviewProps {
  pathname: string;
}

const PLANS_HREF = "/dashboard/subscription/plans";
const BAR_HEIGHTS = ["h-1/3", "h-1/2", "h-2/5", "h-3/4", "h-3/5", "h-5/6", "h-2/3", "h-full"] as const;
const TILE_COLORS = ["bg-blue-500", "bg-emerald-500", "bg-amber-500", "bg-violet-500"] as const;

/** A made-up page to blur. The real page is never loaded, so nothing locked can be read or clicked. */
function BlurredBackdrop() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 select-none overflow-hidden p-4 blur-[6px] sm:p-6">
      <div className="mb-6 flex items-center justify-between">
        <div className="space-y-2">
          <div className="h-6 w-48 rounded bg-foreground/70" />
          <div className="h-3 w-64 rounded bg-foreground/25" />
        </div>
        <div className="h-10 w-32 rounded-lg bg-chart-2" />
      </div>
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        {TILE_COLORS.map((color) => (
          <div key={color} className="rounded-xl border border-border bg-card p-4">
            <div className={`mb-3 h-9 w-9 rounded-lg ${color}`} />
            <div className="mb-2 h-5 w-20 rounded bg-foreground/70" />
            <div className="h-3 w-24 rounded bg-foreground/25" />
          </div>
        ))}
      </div>
      <div className="mb-6 flex h-52 items-end gap-3 rounded-xl border border-border bg-card p-4">
        {BAR_HEIGHTS.map((height) => (
          <div key={height} className={`flex-1 rounded-t bg-chart-2/70 ${height}`} />
        ))}
      </div>
      <div className="space-y-4 rounded-xl border border-border bg-card p-4">
        {BAR_HEIGHTS.map((height) => (
          <div key={height} className="flex items-center gap-4">
            <div className="h-9 w-9 rounded-lg bg-foreground/20" />
            <div className="h-3 flex-1 rounded bg-foreground/30" />
            <div className="h-3 w-16 rounded bg-foreground/50" />
            <div className="h-6 w-20 rounded-full bg-emerald-500/60" />
          </div>
        ))}
      </div>
    </div>
  );
}

/** @returns true when this plan opens the page: a full plan has every page its features allow, a Free-style plan only those it switches on */
function planOpensPage(plan: PublicPlan, page: LockedPage, pathname: string): boolean {
  const flags = planFeatureFlags(plan);
  if (flags[ESSENTIALS_FEATURE] === true) return isEssentialsRoute(pathname, flags);
  return planUnlocks(page.group, flags) && planUnlocks(page.item, flags);
}

/** @returns every paid plan that opens the page, cheapest first; a plan priced per shop (Enterprise) comes last */
function findUnlockingPlans(plans: readonly PublicPlan[], page: LockedPage, pathname: string): PublicPlan[] {
  return plans
    .filter((plan) => plan.is_public && (isCustomPriced(plan) || plan.price_monthly > 0))
    .filter((plan) => planOpensPage(plan, page, pathname))
    .sort((a, b) => {
      const custom = Number(isCustomPriced(a)) - Number(isCustomPriced(b));
      return custom !== 0 ? custom : a.price_monthly - b.price_monthly;
    });
}

const MAX_OTHER_PLANS = 3;
const MAX_BENEFITS = 5;

/** Shown on a Free-style plan in place of a page it does not include: a blurred page with a lock and the offer from the cheapest plan that has it. */
export function ProFeaturePreview({ pathname }: ProFeaturePreviewProps) {
  const t = useTranslation();
  const n = useLocalNum();
  const { can } = usePermissions();
  const { plans, loading } = usePublicPlans(true);
  const page = findLockedPage(pathname, usePlanFeatureFlags());

  // Never promise a page that no plan includes.
  const unlocking = page ? findUnlockingPlans(plans, page, pathname) : [];
  const plan = unlocking[0] ?? null;
  const otherPlans = unlocking.slice(1, 1 + MAX_OTHER_PLANS);
  if (!page || (!loading && !plan)) return <FeatureLocked />;
  const flags = planFeatureFlags(plan);
  const customPriced = isCustomPriced(plan);

  const { item, group } = page;
  const name = item.labelKey ? t.admin[item.labelKey] : item.title;

  const pitches: Record<string, string> = {
    Dashboard: t.admin.proPitchDashboard,
    Orders: t.admin.proPitchOrders,
    Products: t.admin.proPitchProducts,
    Stock: t.admin.proPitchStock,
    Users: t.admin.proPitchCustomers,
    Courier: t.admin.proPitchCourier,
    Financial: t.admin.proPitchMoney,
    Reports: t.admin.proPitchReports,
    Storefront: t.admin.proPitchStorefront,
    Setting: t.admin.proPitchSettings,
  };

  const maxImages = Number((plan?.limits as Record<string, unknown> | null)?.max_images_per_product ?? 0);
  const flagBenefits: string[] = [
    { included: flags.advanced_reports === true && flags.profit_loss === true, text: t.admin.proBenefitReports },
    { included: flags.courier_tracking === true, text: t.admin.proBenefitCourier },
    { included: flags.online_payment === true, text: t.admin.proBenefitOnlinePayment },
    { included: flags.staff_accounts === true, text: t.admin.proBenefitStaff },
    { included: maxImages > 1, text: n(t.admin.proBenefitPhotos.replace("{count}", String(maxImages))) },
    { included: flags.custom_store_design === true, text: t.admin.proBenefitDesign },
  ]
    .filter((benefit) => benefit.included)
    .map((benefit) => benefit.text);
  // The text written for the plans page is the plan's real selling points, so use it when there is some;
  // a private plan without written text falls back to what its switches include.
  const copy = plan ? getPlanCopy(plan.slug, t) : null;
  const benefits = copy ? copy.points.slice(0, MAX_BENEFITS).map((point) => point.solution) : flagBenefits;

  const priceOf = (p: PublicPlan) => `${p.currency === "BDT" ? "৳" : `${p.currency} `}${n(p.price_monthly)}`;
  const price = plan ? priceOf(plan) : "";
  // The owner always can; staff only with "Plan & billing: edit".
  const canUpgrade = can("billing.edit");

  return (
    <section className="relative isolate min-h-[80vh] overflow-hidden rounded-2xl" aria-labelledby="pro-feature-title">
      <BlurredBackdrop />
      <div className="absolute inset-0 bg-background/40" aria-hidden="true" />

      {plan && (
        <div className="relative flex min-h-[80vh] items-center justify-center p-4">
          <div className="w-full max-w-md overflow-hidden rounded-3xl border border-border bg-card shadow-2xl">
            <div className="h-1.5 bg-linear-to-r from-chart-2 via-emerald-400 to-teal-400" aria-hidden="true" />
            <div className="p-6 sm:p-8">
              <div className="mb-5 flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-chart-2/10 px-3 py-1 text-xs font-semibold text-chart-2">
                  <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                  {plan.name}
                </span>
                {!customPriced && (
                  <p className="text-foreground">
                    <span className="text-2xl font-bold tracking-tight">{price}</span>
                    <span className="text-xs text-muted-foreground"> {t.admin.proPerMonth}</span>
                  </p>
                )}
              </div>

              <h1 id="pro-feature-title" className="text-2xl font-bold leading-tight tracking-tight text-foreground">
                {t.admin.proLockedTitle.replace("{feature}", name).replace("{plan}", plan.name)}
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{pitches[group.title]}</p>

              {benefits.length > 0 && (
                <ul className="mt-5 space-y-3 rounded-2xl bg-muted/60 p-4 text-sm text-foreground">
                  {benefits.map((benefit) => (
                    <li key={benefit} className="flex items-start gap-3">
                      <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-500/15">
                        <Check className="h-3 w-3 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                      </span>
                      {benefit}
                    </li>
                  ))}
                </ul>
              )}

              {canUpgrade ? (
                <div className="mt-6 space-y-4">
                  {/* antd resets link colours inside the dashboard, hence the "!" overrides. */}
                  <Link
                    href={customPriced ? PLANS_HREF : `/dashboard/subscription/checkout?plan=${plan.id}&cycle=monthly`}
                    className="group inline-flex w-full items-center justify-center gap-2 rounded-xl bg-chart-2! px-4 py-3.5 text-sm font-semibold text-white! shadow-lg shadow-chart-2/25 transition hover:opacity-90"
                  >
                    {(customPriced ? t.admin.proCtaCustom : t.admin.proCta).replace("{price}", price).replace("{plan}", plan.name)}
                    <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                  </Link>

                  {otherPlans.length > 0 && (
                    <div className="flex flex-wrap items-center justify-center gap-2">
                      <span className="text-xs text-muted-foreground">{t.admin.proAlsoIn}</span>
                      {otherPlans.map((other) => (
                        <Link
                          key={other.id}
                          href={
                            isCustomPriced(other)
                              ? PLANS_HREF
                              : `/dashboard/subscription/checkout?plan=${other.id}&cycle=monthly`
                          }
                          className="rounded-full border border-border px-3 py-1 text-xs font-medium text-foreground! transition hover:bg-muted"
                        >
                          {other.name}
                          {!isCustomPriced(other) && <span className="text-muted-foreground"> · {priceOf(other)}</span>}
                        </Link>
                      ))}
                    </div>
                  )}

                  {!customPriced && (
                    <Link href={PLANS_HREF} className="block text-center text-sm font-medium text-muted-foreground! underline-offset-4 hover:underline">
                      {t.admin.proCompare}
                    </Link>
                  )}
                </div>
              ) : (
                <p className="mt-6 rounded-xl bg-muted p-3 text-sm text-muted-foreground">
                  {t.admin.proAskOwner.replace("{plan}", plan.name)}
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
