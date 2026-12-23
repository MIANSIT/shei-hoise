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
import { PlanSwitchSection } from "@/app/components/admin/common/PlanSwitchSection";
import { SheiSkeleton } from "@/app/components/ui/shei-skeleton";
import { Store, Megaphone, Truck } from "lucide-react";

import type {
  StoreData,
  StoreSettings,
  UpdatedStoreData,
  UpdatedStoreSettings,
} from "@/lib/types/store/store";
import { useTranslation } from "@/lib/hook/useTranslation";

type TabId = "store" | "marketing" | "delivery";

/** Which tab holds each section id, so links such as #google-analytics open the right tab. */
const TAB_OF_SECTION: Readonly<Record<string, TabId>> = {
  "store-info": "store",
  "store-settings": "store",
  "whatsapp-chat": "store",
  "invoice-options": "store",
  "google-analytics": "marketing",
  tracking: "marketing",
  "facebook-catalog": "marketing",
  shipping: "delivery",
  policies: "delivery",
};

const FIRST_SECTION: Readonly<Record<TabId, string>> = {
  store: "store-info",
  marketing: "google-analytics",
  delivery: "shipping",
};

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

  const [tab, setTab] = useState<TabId>("store");
  const ready = Boolean(store && localSettings);

  useEffect(() => {
    if (!ready) return;
    const openFromHash = () => {
      const section = window.location.hash.slice(1);
      const target = TAB_OF_SECTION[section];
      if (!target) return;
      setTab(target);
      requestAnimationFrame(() => document.getElementById(section)?.scrollIntoView());
    };
    openFromHash();
    window.addEventListener("hashchange", openFromHash);
    return () => window.removeEventListener("hashchange", openFromHash);
  }, [ready]);

  const selectTab = (next: TabId) => {
    setTab(next);
    // Keeps the same tab after a reload.
    window.history.replaceState(null, "", `#${FIRST_SECTION[next]}`);
  };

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

    // A rejected settings save comes back as null: fail loudly, so the card never says "saved".
    if (settingsData && !updated.settings) throw new Error("Failed to update store settings");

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

  const tabs: { id: TabId; label: string; icon: React.ReactNode }[] = [
    { id: "store", label: t.admin.storeMgmtTabStore, icon: <Store className="h-4 w-4" aria-hidden="true" /> },
    { id: "marketing", label: t.admin.storeMgmtTabMarketing, icon: <Megaphone className="h-4 w-4" aria-hidden="true" /> },
    { id: "delivery", label: t.admin.storeMgmtTabDelivery, icon: <Truck className="h-4 w-4" aria-hidden="true" /> },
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

      <div className="sticky top-0 z-20 bg-background/90 backdrop-blur-md py-2">
        <div role="tablist" className="flex gap-1.5 overflow-x-auto scrollbar-none">
          {tabs.map(({ id, label, icon }) => (
            <button
              key={id}
              type="button"
              role="tab"
              id={`tab-${id}`}
              aria-selected={tab === id}
              aria-controls={`panel-${id}`}
              onClick={() => selectTab(id)}
              className={`flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full px-4 py-2 text-sm font-semibold transition-colors ${
                tab === id ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground"
              }`}
            >
              {icon}
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Panels stay mounted so half-typed forms survive a tab change. */}
      <div role="tabpanel" id="panel-store" aria-labelledby="tab-store" hidden={tab !== "store"}>
        <div className="grid items-start gap-5 lg:grid-cols-2">
          <div className="space-y-5">
            <div id="store-info" className="scroll-mt-20">
              <StoreInfoCard
                store={store}
                onUpdate={async (data) => {
                  await handleUpdateStore(data);
                }}
              />
            </div>
            <div id="invoice-options" className="scroll-mt-20">
              <PlanSwitchSection featureKey="section_invoice_options" title={t.admin.invoiceOptionsTitle}>
                <InvoiceOptionsCard />
              </PlanSwitchSection>
            </div>
          </div>
          <div className="space-y-5">
            {localSettings && (
              <div id="store-settings" className="scroll-mt-20">
                <StoreSettingsCard
                  section="orders"
                  settings={localSettings}
                  onUpdate={async (updatedSettings) => {
                    await handleUpdateStore({}, updatedSettings);
                  }}
                />
              </div>
            )}
            <div id="whatsapp-chat" className="scroll-mt-20">
              <PlanSwitchSection featureKey="section_whatsapp_chat" title={t.admin.whatsappChatTitle}>
                <WhatsAppChatCard />
              </PlanSwitchSection>
            </div>
          </div>
        </div>
      </div>

      <div role="tabpanel" id="panel-marketing" aria-labelledby="tab-marketing" hidden={tab !== "marketing"}>
        <div className="grid items-start gap-5 lg:grid-cols-2">
          <div id="google-analytics" className="scroll-mt-20">
            <PlanSwitchSection featureKey="section_google_analytics" title={t.googleTag.title}>
              <GoogleTagCard storeSlug={store.store_slug} />
            </PlanSwitchSection>
          </div>
          <div className="space-y-5">
            {localSettings && (
              <div id="tracking" className="scroll-mt-20">
                <StoreSettingsCard
                  section="tracking"
                  settings={localSettings}
                  onUpdate={async (updatedSettings) => {
                    await handleUpdateStore({}, updatedSettings);
                  }}
                />
              </div>
            )}
            <div id="facebook-catalog" className="scroll-mt-20">
              <PlanSwitchSection featureKey="section_facebook_catalog" title={t.admin.storeMgmtCatalogTitle}>
                <FacebookCatalogCard storeSlug={store.store_slug} />
              </PlanSwitchSection>
            </div>
          </div>
        </div>
      </div>

      <div role="tabpanel" id="panel-delivery" aria-labelledby="tab-delivery" hidden={tab !== "delivery"}>
        {settings && localSettings && (
          <div className="space-y-5">
            <div id="shipping" className="scroll-mt-20">
              <ShippingFeesCard fees={settings.shipping_fees} settings={settings} />
            </div>
            <div id="policies" className="scroll-mt-20">
              <PoliciesCard
                settings={localSettings}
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
          </div>
        )}
      </div>
    </div>
  );
}
