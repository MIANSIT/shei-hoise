"use client";

import { Spin } from "antd";
import { useCurrentUser } from "@/lib/hook/useCurrentUser";
import { useFeatureGate } from "@/lib/hook/useFeatureGate";
import FeatureLocked from "./FeatureLocked";

interface FeatureGatedPageProps {
  /** Plan feature flag the page needs (see src/lib/utils/planFeatures.ts). */
  featureKey: string;
  children: React.ReactNode;
}

/** Shows the page only when the store's plan has the feature; otherwise a "not in your plan" screen with a button to the plans page. */
export default function FeatureGatedPage({ featureKey, children }: FeatureGatedPageProps) {
  const { storeId, loading: userLoading } = useCurrentUser();
  const { loading: featureLoading, allowed } = useFeatureGate(storeId, featureKey);

  if (userLoading || featureLoading) {
    return (
      <div className="min-h-[70vh] flex items-center justify-center">
        <Spin size="large" />
      </div>
    );
  }

  if (!allowed) return <FeatureLocked />;

  return <>{children}</>;
}
