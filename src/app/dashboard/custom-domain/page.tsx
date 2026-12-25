"use client";

import FeatureGatedPage from "@/app/components/admin/common/FeatureGatedPage";
import { CustomDomainSettings } from "@/app/components/admin/dashboard/customDomain/CustomDomainSettings";
import { CUSTOM_DOMAIN_FEATURE } from "@/lib/customDomain/types";

export default function CustomDomainRoute() {
  return (
    <FeatureGatedPage featureKey={CUSTOM_DOMAIN_FEATURE}>
      <CustomDomainSettings />
    </FeatureGatedPage>
  );
}
