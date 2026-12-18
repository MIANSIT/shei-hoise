"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { getOnlinePaymentSettings, saveOnlinePaymentSettings, uploadPaymentQr } from "@/lib/queries/onlinePayment/settings";
import type { OnlinePaymentSettings } from "@/lib/queries/onlinePayment/types";
import { useTranslation } from "@/lib/hook/useTranslation";
import FeatureGatedPage from "@/app/components/admin/common/FeatureGatedPage";

const card = "rounded-xl border border-border bg-card p-5 space-y-3";
const field = "mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm";

export default function OnlinePaymentSetupRoute() {
  return (
    <FeatureGatedPage featureKey="online_payment">
      <OnlinePaymentSetupPage />
    </FeatureGatedPage>
  );
}

function OnlinePaymentSetupPage() {
  const t = useTranslation();
  const [settings, setSettings] = useState<OnlinePaymentSettings | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    getOnlinePaymentSettings().then((res) => {
      if (!res.ok) setLoadError(res.error);
      else if (res.data) setSettings(res.data);
    });
  }, []);

  if (loadError) return <p className="p-6 text-sm text-red-600">{loadError}</p>;
  if (!settings) {
    return (
      <div className="p-6">
        <div className="h-40 animate-pulse rounded-xl bg-muted" />
      </div>
    );
  }

  const set = (patch: Partial<OnlinePaymentSettings>) => setSettings({ ...settings, ...patch });

  const upload = async (file: File | undefined) => {
    if (!file) return;
    setUploading(true);
    const form = new FormData();
    form.set("file", file);
    const res = await uploadPaymentQr(form);
    setUploading(false);
    if (!res.ok) toast.error(res.error);
    else if (res.data) set({ qrUrl: res.data });
  };

  const save = async () => {
    setSaving(true);
    const res = await saveOnlinePaymentSettings(settings);
    setSaving(false);
    if (res.ok) toast.success(t.onlinePay.saved);
    else toast.error(res.error);
  };

  const toggle = (label: string, checked: boolean, onChange: (v: boolean) => void) => (
    <label className="flex items-center justify-between gap-3 text-sm font-semibold">
      {label}
      <input type="checkbox" className="h-5 w-5 accent-primary" checked={checked} onChange={(e) => onChange(e.target.checked)} />
    </label>
  );

  return (
    <div className="mx-auto max-w-3xl space-y-4 p-4 md:p-6">
      <div>
        <h1 className="text-xl font-bold">{t.onlinePay.setupTitle}</h1>
        <p className="text-sm text-muted-foreground">{t.onlinePay.setupDesc}</p>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <div className={card}>
          {toggle(t.onlinePay.enableBkash, settings.bkashEnabled, (bkashEnabled) => set({ bkashEnabled }))}
          <label className="block text-xs font-semibold">
            {t.onlinePay.numberType}
            <select
              className={field}
              value={settings.bkashType}
              onChange={(e) => set({ bkashType: e.target.value === "personal" ? "personal" : "merchant" })}
            >
              <option value="merchant">{t.onlinePay.typeMerchant}</option>
              <option value="personal">{t.onlinePay.typePersonal}</option>
            </select>
          </label>
          <label className="block text-xs font-semibold">
            {t.onlinePay.personalNumber}
            <input
              className={field}
              inputMode="tel"
              placeholder="01XXXXXXXXX"
              value={settings.bkashNumber}
              onChange={(e) => set({ bkashNumber: e.target.value })}
            />
          </label>
        </div>

        <div className={card}>
          {toggle(t.onlinePay.enableQr, settings.qrEnabled, (qrEnabled) => set({ qrEnabled }))}
          <label className="block text-xs font-semibold">
            {t.onlinePay.qrPicture}
            <input type="file" accept="image/*" className="mt-1 block w-full text-xs" onChange={(e) => upload(e.target.files?.[0])} />
          </label>
          {uploading && <p className="text-xs text-muted-foreground">{t.onlinePay.uploading}</p>}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {settings.qrUrl && <img src={settings.qrUrl} alt="Bangla QR" className="h-40 object-contain" />}
          <label className="block text-xs font-semibold">
            {t.onlinePay.qrSettles}
            <select
              className={field}
              value={settings.qrSettlesTo}
              onChange={(e) => set({ qrSettlesTo: e.target.value === "bank" ? "bank" : "mobile_banking" })}
            >
              <option value="mobile_banking">{t.onlinePay.qrToMobile}</option>
              <option value="bank">{t.onlinePay.qrToBank}</option>
            </select>
          </label>
          <label className="block text-xs font-semibold">
            {t.onlinePay.qrNameLabel}
            <input className={field} maxLength={80} value={settings.qrName} onChange={(e) => set({ qrName: e.target.value })} />
          </label>
        </div>
      </div>
      <div className={card}>
        {toggle(t.onlinePay.codSwitch, settings.codEnabled, (codEnabled) => set({ codEnabled }))}
        <p className="text-xs text-muted-foreground">{t.onlinePay.codSwitchHint}</p>
        {toggle(t.onlinePay.allowDelivery, settings.allowDeliveryOnly, (allowDeliveryOnly) => set({ allowDeliveryOnly }))}
      </div>
      <Button onClick={save} disabled={saving || uploading}>
        {t.onlinePay.save}
      </Button>
    </div>
  );
}
