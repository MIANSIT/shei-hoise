"use client";

import { StoreSocialMediaCard } from "@/app/components/admin/dashboard/store-settings/storeCard/StoreSocialMediaCard";
import { MenuLabel } from "@/app/components/admin/common/MenuLabel";
import { useTranslation } from "@/lib/hook/useTranslation";

export default function SocialMediaPage() {
  const t = useTranslation();

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground"><MenuLabel labelKey="menuSocialPlatform" /></h1>
        <p className="text-sm text-muted-foreground mt-1">{t.admin.socialPageDesc}</p>
      </div>

      <StoreSocialMediaCard />
    </div>
  );
}
