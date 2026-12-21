"use client";

import Link from "next/link";
import { Check, Lock } from "lucide-react";
import { useTranslation } from "@/lib/hook/useTranslation";
import { useLocalNum } from "@/lib/hook/useLocalNum";
import { usePermissions } from "@/lib/context/PermissionsContext";
import { planFeatureFlags, useProPlan } from "@/lib/hook/useProPlan";
import { findLockedPage, planUnlocks } from "@/lib/utils/lockedFeatures";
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

/** Shown on the Free plan in place of a page that Pro unlocks: a blurred page with a lock and the Pro offer. */
export function ProFeaturePreview({ pathname }: ProFeaturePreviewProps) {
  const t = useTranslation();
  const n = useLocalNum();
  const { can } = usePermissions();
  const { plan, loading } = useProPlan(true);
  const page = findLockedPage(pathname);

  // Never promise a page that Pro does not include, such as Branches or Vendors.
  const flags = planFeatureFlags(plan);
  const inPro = !!page && !!plan && planUnlocks(page.group, flags) && planUnlocks(page.item, flags);
  if (!page || (!loading && !inPro)) return <FeatureLocked />;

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
  const benefits: string[] = [
    { included: flags.advanced_reports === true && flags.profit_loss === true, text: t.admin.proBenefitReports },
    { included: flags.courier_tracking === true, text: t.admin.proBenefitCourier },
    { included: flags.online_payment === true, text: t.admin.proBenefitOnlinePayment },
    { included: flags.staff_accounts === true, text: t.admin.proBenefitStaff },
    { included: maxImages > 1, text: n(t.admin.proBenefitPhotos.replace("{count}", String(maxImages))) },
    { included: flags.custom_store_design === true, text: t.admin.proBenefitDesign },
  ]
    .filter((benefit) => benefit.included)
    .map((benefit) => benefit.text);

  const price = plan ? `${plan.currency === "BDT" ? "৳" : `${plan.currency} `}${n(plan.price_monthly)}` : "";
  // The owner always can; staff only with "Plan & billing: edit".
  const canUpgrade = can("billing.edit");

  return (
    <section className="relative isolate min-h-[80vh] overflow-hidden rounded-2xl" aria-labelledby="pro-feature-title">
      <BlurredBackdrop />
      <div className="absolute inset-0 bg-background/40" aria-hidden="true" />

      {plan && (
        <div className="relative flex min-h-[80vh] items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 text-center shadow-2xl sm:p-8">
            <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-chart-2/10 ring-8 ring-chart-2/5">
              <Lock className="h-7 w-7 text-chart-2" aria-hidden="true" />
            </div>
            <h1 id="pro-feature-title" className="text-xl font-semibold text-foreground">
              {t.admin.proLockedTitle.replace("{feature}", name)}
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{pitches[group.title]}</p>

            <p className="mt-5 text-foreground">
              <span className="text-3xl font-bold">{price}</span>
              <span className="text-sm text-muted-foreground"> {t.admin.proPerMonth}</span>
            </p>

            <ul className="mt-4 space-y-2 text-left text-sm text-foreground">
              {benefits.map((benefit) => (
                <li key={benefit} className="flex items-start gap-2">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                  {benefit}
                </li>
              ))}
            </ul>

            {canUpgrade ? (
              <div className="mt-6 space-y-3">
                {/* antd resets link colours inside the dashboard, hence the "!" overrides. */}
                <Link
                  href={`/dashboard/subscription/checkout?plan=${plan.id}&cycle=monthly`}
                  className="inline-flex w-full items-center justify-center rounded-lg bg-chart-2! px-4 py-3 text-sm font-semibold text-white! transition hover:opacity-90"
                >
                  {t.admin.proCta.replace("{price}", price)}
                </Link>
                <Link href={PLANS_HREF} className="block text-sm font-medium text-muted-foreground! underline-offset-4 hover:underline">
                  {t.admin.proCompare}
                </Link>
              </div>
            ) : (
              <p className="mt-6 rounded-lg bg-muted p-3 text-sm text-muted-foreground">{t.admin.proAskOwner}</p>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
