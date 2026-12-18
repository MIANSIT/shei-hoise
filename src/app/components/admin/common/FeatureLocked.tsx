"use client";

import Link from "next/link";
import { Lock } from "lucide-react";
import { useTranslation } from "@/lib/hook/useTranslation";
import { usePermissions } from "@/lib/context/PermissionsContext";

interface FeatureLockedProps {
  title?: React.ReactNode;
}

/** Full-page lock shown when the store's plan doesn't include a given feature (e.g. expense tracking). */
export default function FeatureLocked({ title }: FeatureLockedProps) {
  const t = useTranslation();
  // The owner always can; staff only when the owner gave their role "Plan & billing: edit". Others are told to ask the owner.
  const { can } = usePermissions();
  const canUpgrade = can("billing.edit");

  return (
    <div className="min-h-[70vh] flex items-center justify-center px-4">
      <div className="max-w-md w-full bg-background rounded-2xl shadow-xl p-8 text-center border border-border">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-muted">
          <Lock className="h-6 w-6 text-muted-foreground" />
        </div>

        <h1 className="text-xl font-semibold text-foreground">
          {title ?? t.admin.featureLockedTitle}
        </h1>

        <p className="mt-3 text-sm text-muted-foreground leading-relaxed">
          {canUpgrade ? t.admin.featureLockedHint : t.admin.featureLockedStaffHint}
        </p>

        {canUpgrade && (
        <div className="mt-6">
          <Link
            href="/dashboard/subscription/plans"
            className="inline-flex w-full items-center justify-center rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90 transition"
          >
            {t.admin.featureLockedCta}
          </Link>
        </div>
        )}
      </div>
    </div>
  );
}
