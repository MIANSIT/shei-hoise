"use client";

import { useEffect, useState } from "react";
import { useCurrentUser } from "@/lib/hook/useCurrentUser";
import { useStore } from "@/lib/hook/stores/useStore";
import { useStoreSettings } from "@/lib/hook/stores/useStoreSettings";
import { useUpdateStore } from "@/lib/hook/stores/update/useUpdateStore";
import { StoreHeader } from "@/app/components/admin/dashboard/store-settings/storeCard/StoreHeader";
import { StoreInfoCard } from "@/app/components/admin/dashboard/store-settings/storeCard/StoreInfoCard";
import { StoreSettingsCard } from "@/app/components/admin/dashboard/store-settings/storeCard/StoreSettingsCard";
import { WhatsAppChatCard } from "@/app/components/admin/dashboard/store-settings/storeCard/WhatsAppChatCard";
import { InvoiceOptionsCard } from "@/app/components/admin/dashboard/store-settings/storeCard/InvoiceOptionsCard";
import { FacebookCatalogCard } from "@/app/components/admin/dashboard/store-settings/storeCard/FacebookCatalogCard";
import { GoogleTagCard } from "@/app/components/admin/dashboard/store-settings/storeCard/GoogleTagCard";
import { ShippingFeesCard } from "@/app/components/admin/dashboard/store-settings/storeCard/ShippingFeesCard";
import { PoliciesCard } from "@/app/components/admin/dashboard/store-settings/storeCard/PoliciesCard";
import { SheiSkeleton } from "@/app/components/ui/shei-skeleton";
import { Store, Info, Settings, Truck, Shield, Facebook, Activity, MessageCircle, BarChart3 } from "lucide-react";

import type {
  StoreData,
  StoreSettings,
  UpdatedStoreData,
  UpdatedStoreSettings,
} from "@/lib/types/store/store";
import { useTranslation } from "@/lib/hook/useTranslation";

export default function StorePage() {
  const { storeId, loading: userLoading } = useCurrentUser();
  const t = useTranslation();
  const safeStoreId = storeId ?? "";

  const { store: fetchedStore, loading: storeLoading } = useStore(safeStoreId);

  const { settings, loading: settingsLoading } = useStoreSettings(safeStoreId);
  const { update } = useUpdateStore(safeStoreId);

  const [store, setStore] = useState<StoreData | null>(null);
  const [localSettings, setLocalSettings] = useState<StoreSettings | null>(
    null,
  );

  useEffect(() => {
    if (fetchedStore) setStore(fetchedStore);
  }, [fetchedStore]);

  useEffect(() => {
    if (settings) setLocalSettings(settings);
  }, [settings]);

  const handleUpdateStore = async (
    storeData: UpdatedStoreData = {},
    settingsData?: UpdatedStoreSettings,
    logoFile?: File | null,
    bannerFile?: File | null,
    clearLogo?: boolean,
    clearBanner?: boolean,
  ): Promise<StoreData> => {
    const updated = await update({
      storeData,
      settingsData,
      logoFile,
      bannerFile,
      clearLogo,
      clearBanner,
    });

    // Only throw if a store update was attempted but failed
    const storeUpdateAttempted =
      Object.keys(storeData).length > 0 ||
      logoFile ||
      bannerFile ||
      clearLogo ||
      clearBanner;

    if (storeUpdateAttempted && !updated.store) {
      throw new Error("Failed to update store");
    }

    // Use updated store if returned, otherwise keep current store state
    const resultStore = updated.store ?? store!;
    setStore(resultStore);

    if (updated.settings) setLocalSettings(updated.settings);

    return resultStore;
  };

  if (userLoading) return <SheiSkeleton />;

  if (!storeId) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-5">
        <div className="h-16 w-16 rounded-2xl bg-muted/60 flex items-center justify-center">
          <Store className="h-7 w-7 text-muted-foreground" />
        </div>
        <div className="text-center space-y-1.5">
          <h3 className="text-base font-semibold text-foreground">
            {t.admin.storeNotFoundTitle}
          </h3>
          <p className="text-sm text-muted-foreground max-w-xs">
            {t.admin.storeNotAssigned}
          </p>
        </div>
      </div>
    );
  }

  if (storeLoading || settingsLoading) {
    return (
      <div className="space-y-5">
        <SheiSkeleton className="h-52" />
        <div className="grid gap-5 lg:grid-cols-2">
          <SheiSkeleton className="h-72" />
          <SheiSkeleton className="h-72" />
        </div>
        <SheiSkeleton className="h-48" />
        <SheiSkeleton className="h-48" />
        <SheiSkeleton className="h-64" />
      </div>
    );
  }

  if (!store) return <div>{t.admin.storeNotFoundDB}</div>;

  const navItems = [
    { id: "store-info", label: t.admin.storeMgmtNavInfo, icon: <Info className="h-3.5 w-3.5" /> },
    { id: "store-settings", label: t.admin.storeMgmtNavSettings, icon: <Settings className="h-3.5 w-3.5" /> },
    { id: "tracking", label: t.admin.storeMgmtNavTracking, icon: <Activity className="h-3.5 w-3.5" /> },
    { id: "whatsapp-chat", label: t.admin.storeMgmtNavWhatsapp, icon: <MessageCircle className="h-3.5 w-3.5" /> },
    { id: "facebook-catalog", label: t.admin.storeMgmtNavFacebook, icon: <Facebook className="h-3.5 w-3.5" /> },
    { id: "google-analytics", label: t.googleTag.navLabel, icon: <BarChart3 className="h-3.5 w-3.5" /> },
    { id: "shipping", label: t.admin.storeMgmtNavShipping, icon: <Truck className="h-3.5 w-3.5" /> },
    { id: "policies", label: t.admin.storeMgmtNavPolicies, icon: <Shield className="h-3.5 w-3.5" /> },
  ];

  return (
    <div className="space-y-5 pb-10 max-w-7xl mx-auto">
      <StoreHeader
        store={store}
        onUpdate={setStore}
        updateStore={({
          store_name,
          store_slug,
          logoFile,
          bannerFile,
          clearLogo,
          clearBanner,
        }) =>
          handleUpdateStore(
            { store_name, store_slug },
            undefined,
            logoFile,
            bannerFile,
            clearLogo,
            clearBanner,
          )
        }
      />

      {/* Sticky section navigation */}
      <div className="sticky top-0 z-20 bg-background/80 backdrop-blur-md border border-border/60 rounded-xl shadow-sm">
        <nav className="flex items-center gap-1.5 px-3 py-2.5 overflow-x-auto scrollbar-none">
          <span className="text-[10px] font-bold uppercase tracking-widest text-chart-2 shrink-0 pr-3 mr-0.5">
            {t.admin.storeMgmtNavHeader}
          </span>
          {navItems.map(({ id, label, icon }) => (
            <a
              key={id}
              href={`#${id}`}
              className="flex items-center gap-1.5 rounded-full border border-transparent px-3 py-1.5 text-xs font-medium text-muted-foreground hover:border-chart-2/30 hover:bg-chart-2/10 hover:text-chart-2 transition-all whitespace-nowrap shrink-0"
            >
              {icon}
              {label}
            </a>
          ))}
        </nav>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <div id="store-info" className="space-y-5">
          <StoreInfoCard
            store={store}
            onUpdate={async (data) => {
              await handleUpdateStore(data);
            }}
          />
          <div id="whatsapp-chat" className="scroll-mt-20">
            <WhatsAppChatCard />
          </div>
          <div id="invoice-options" className="scroll-mt-20">
            <InvoiceOptionsCard />
          </div>
        </div>
        {settings && (
          <div id="store-settings" className="space-y-5">
            <StoreSettingsCard
              settings={settings}
              onUpdate={async (updatedSettings) => {
                await handleUpdateStore({}, updatedSettings);
              }}
            />
            <div id="facebook-catalog" className="scroll-mt-20">
              <FacebookCatalogCard storeSlug={store.store_slug} />
            </div>
            <div id="google-analytics" className="scroll-mt-20">
              <GoogleTagCard storeSlug={store.store_slug} />
            </div>
          </div>
        )}
      </div>

      {settings && (
        <div id="shipping">
          <ShippingFeesCard fees={settings.shipping_fees} settings={settings} />
        </div>
      )}

      {settings && (
        <div id="policies">
          <PoliciesCard
            settings={localSettings!}
            onUpdatePolicy={async (type, content) => {
              const payload: UpdatedStoreSettings =
                type === "terms"
                  ? { terms_and_conditions: content }
                  : { privacy_policy: content };
              await handleUpdateStore({}, payload);
              setLocalSettings((prev) => (prev ? { ...prev, ...payload } : prev));
            }}
            onRemovePolicy={async (type) => {
              const payload: UpdatedStoreSettings =
                type === "terms"
                  ? { terms_and_conditions: null }
                  : { privacy_policy: null };
              await handleUpdateStore({}, payload);
              setLocalSettings((prev) => (prev ? { ...prev, ...payload } : prev));
            }}
          />
        </div>
      )}
    </div>
  );
}
