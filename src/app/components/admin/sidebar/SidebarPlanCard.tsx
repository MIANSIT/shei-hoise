"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { BadgeCheck } from "lucide-react";
import { useCurrentUser } from "@/lib/hook/useCurrentUser";
import { useTranslation } from "@/lib/hook/useTranslation";
import { useLocalNum } from "@/lib/hook/useLocalNum";
import { usePermissions } from "@/lib/context/PermissionsContext";
import { useIsEssentialsPlan } from "@/lib/context/EssentialsPlanContext";
import {
  getStoreSubscription,
  type StoreSubscription,
} from "@/lib/queries/subscription/getStoreSubscription";

const DAY_MS = 24 * 60 * 60 * 1000;

interface SidebarPlanCardProps {
  collapsed?: boolean;
  onNavigate?: () => void;
}

/**
 * Plan name, days left and a progress bar, shown at the bottom of the sidebar
 * (owner, or staff with "Plan & billing: view"). Renders nothing when the store has no subscription record.
 */
export function SidebarPlanCard({ collapsed = false, onNavigate }: SidebarPlanCardProps) {
  const { storeId } = useCurrentUser();
  const { can } = usePermissions();
  const canSee = can("billing.view");
  const isEssentials = useIsEssentialsPlan();
  const t = useTranslation();
  const n = useLocalNum();
  const [sub, setSub] = useState<StoreSubscription | null>(null);
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    if (!storeId || !canSee) return;
    let cancelled = false;
    getStoreSubscription(storeId)
      .then((s) => {
        if (!cancelled) setSub(s);
      })
      .catch(() => {
        if (!cancelled) setSub(null);
      });
    setNow(Date.now());
    return () => {
      cancelled = true;
    };
  }, [storeId, canSee]);

  if (!canSee || !sub || now === null) return null;

  const isTrial = sub.status === "trialing";
  const endIso = sub.trial_ends_at ?? sub.current_period_end ?? sub.expires_at;
  const planName = isTrial
    ? t.admin.sidebarPlanTrial
    : (sub.plan?.name ?? t.admin.menuSubscription);

  const endMs = endIso ? new Date(endIso).getTime() : null;
  const daysLeft = endMs === null ? null : Math.max(0, Math.ceil((endMs - now) / DAY_MS));
  const expired = endMs !== null && endMs < now;

  const startIso = isTrial ? sub.started_at ?? sub.created_at : sub.current_period_start;
  const totalDays =
    endMs !== null && startIso
      ? Math.max(1, Math.round((endMs - new Date(startIso).getTime()) / DAY_MS))
      : sub.billing_cycle === "yearly"
        ? 365
        : isTrial
          ? 7
          : 30;
  const percent =
    daysLeft === null ? 100 : Math.min(100, Math.max(4, Math.round((daysLeft / totalDays) * 100)));
  const urgent = expired || (daysLeft !== null && daysLeft <= 5);

  const cta = expired || isTrial || isEssentials ? t.admin.sidebarPlanUpgrade : t.admin.sidebarPlanRenew;

  if (collapsed) {
    return (
      <Link
        href="/dashboard/subscription"
        onClick={onNavigate}
        title={`${planName}${daysLeft !== null ? ` · ${n(daysLeft)} ${t.admin.sidebarPlanDaysLeft}` : ""}`}
        className={`mx-2 mb-2 flex h-10 items-center justify-center rounded-xl border ${
          urgent ? "border-orange-200 bg-orange-50 text-orange-700" : "border-primary/20 bg-primary/5 text-primary"
        }`}
      >
        <BadgeCheck className="h-4 w-4" />
      </Link>
    );
  }

  return (
    <Link
      href="/dashboard/subscription"
      onClick={onNavigate}
      className={`mx-2 mb-2 grid gap-1 rounded-xl border p-3 transition hover:shadow-sm ${
        urgent
          ? "border-orange-200 bg-orange-50 text-orange-900"
          : "border-primary/20 bg-primary/5 text-foreground"
      }`}
    >
      <b className="text-sm font-bold leading-tight">{planName}</b>
      <small className={urgent ? "text-orange-700" : "text-muted-foreground"}>
        {expired
          ? t.admin.sidebarPlanExpired
          : daysLeft === null
            ? t.admin.sidebarPlanActive
            : `${n(daysLeft)} ${t.admin.sidebarPlanDaysLeft}`}
      </small>
      <i className="block h-1.5 overflow-hidden rounded-full bg-black/10">
        <u
          className={`block h-full rounded-full ${urgent ? "bg-orange-500" : "bg-primary"}`}
          style={{ width: `${percent}%` }}
        />
      </i>
      <span className={`text-xs font-bold ${urgent ? "text-orange-700" : "text-primary"}`}>{cta} →</span>
    </Link>
  );
}
