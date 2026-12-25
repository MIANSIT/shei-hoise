"use client";

import { Lock } from "lucide-react";
import { usePlanFeatureFlags } from "@/lib/context/EssentialsPlanContext";
import LockedSection from "@/app/components/admin/common/LockedSection";

interface PlanSwitchSectionProps {
  /** Plan feature switch that unlocks this section (set per plan in the super admin). */
  featureKey: string;
  /** Section name, shown on the locked card. */
  title: string;
  children: React.ReactNode;
}

/** Shows a settings section only when the plan's switch is on; otherwise a small locked card with an upgrade link. A missing switch counts as off. */
export function PlanSwitchSection({ featureKey, title, children }: PlanSwitchSectionProps) {
  const features = usePlanFeatureFlags();
  if (features[featureKey] === true) return <>{children}</>;

  return (
    <div className="rounded-2xl border border-border bg-card">
      <div className="flex items-center gap-2 border-b border-border px-5 py-4">
        <Lock className="h-4 w-4 text-muted-foreground" />
        <h3 className="text-base font-semibold text-foreground">{title}</h3>
      </div>
      <LockedSection />
    </div>
  );
}
