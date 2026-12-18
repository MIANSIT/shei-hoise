"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Check, ImagePlus, Loader2 } from "lucide-react";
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
  const [savedQrUrl, setSavedQrUrl] = useState("");
  const [dragging, setDragging] = useState(false);
  // A chosen picture waits here, on this page only. It is uploaded when Save is pressed, so leaving without Save keeps nothing.
  const [pendingQr, setPendingQr] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const previewRef = useRef<string | null>(null);

  useEffect(() => {
    previewRef.current = previewUrl;
  }, [previewUrl]);
  useEffect(() => () => {
    if (previewRef.current) URL.revokeObjectURL(previewRef.current);
  }, []);

  // Closing or reloading the tab with a chosen but unsaved picture asks first.
  useEffect(() => {
    if (!pendingQr) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [pendingQr]);

  useEffect(() => {
    getOnlinePaymentSettings().then((res) => {
      if (!res.ok) setLoadError(res.error);
      else if (res.data) {
        setSettings(res.data);
        setSavedQrUrl(res.data.qrUrl);
      }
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

  const choose = (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error(t.onlinePay.qrNeedImage);
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      toast.error(t.onlinePay.qrTooBig);
      return;
    }
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(URL.createObjectURL(file));
    setPendingQr(file);
  };

  const removeQr = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(null);
    setPendingQr(null);
    set({ qrUrl: "" });
  };

  const save = async () => {
    setSaving(true);
    let qrUrl = settings.qrUrl;
    if (pendingQr) {
      setUploading(true);
      const form = new FormData();
      form.set("file", pendingQr);
      const uploaded = await uploadPaymentQr(form);
      setUploading(false);
      if (!uploaded.ok || !uploaded.data) {
        setSaving(false);
        toast.error(uploaded.ok ? t.onlinePay.qrNeedImage : uploaded.error);
        return;
      }
      qrUrl = uploaded.data;
    }
    const next = { ...settings, qrUrl };
    const res = await saveOnlinePaymentSettings(next);
    setSaving(false);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success(t.onlinePay.saved);
    setSettings(next);
    setSavedQrUrl(qrUrl);
    setPendingQr(null);
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(null);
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
          {settings.bkashEnabled && (
            <>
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
            </>
          )}
        </div>

        <div className={card}>
          {toggle(t.onlinePay.enableQr, settings.qrEnabled, (qrEnabled) => set({ qrEnabled }))}
          {settings.qrEnabled && (
            <>
          <div className="space-y-2">
            <div>
              <p className="text-xs font-semibold">{t.onlinePay.qrPicture}</p>
              <p className="text-xs text-muted-foreground">{t.onlinePay.qrPictureHelp}</p>
            </div>

            {previewUrl ?? settings.qrUrl ? (
              <div className="space-y-2 rounded-xl border border-border bg-background p-3">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                  <Check className="h-4 w-4" />
                  {t.onlinePay.qrAdded}
                </div>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={previewUrl ?? settings.qrUrl} alt="Bangla QR" className="mx-auto h-44 w-auto rounded-lg bg-white object-contain p-1" />
                <div className="flex gap-2">
                  <label className={`inline-flex h-8 flex-1 cursor-pointer items-center justify-center rounded-md border border-border text-xs font-semibold ${uploading ? "pointer-events-none opacity-60" : ""}`}>
                    {uploading ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : null}
                    {uploading ? t.onlinePay.uploading : t.onlinePay.qrChange}
                    <input type="file" accept="image/*" className="sr-only" onChange={(e) => choose(e.target.files?.[0])} />
                  </label>
                  <Button type="button" variant="ghost" size="sm" disabled={uploading} onClick={removeQr}>
                    {t.onlinePay.qrRemove}
                  </Button>
                </div>
              </div>
            ) : (
              <label
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragging(false);
                  choose(e.dataTransfer.files?.[0]);
                }}
                className={`flex cursor-pointer flex-col items-center gap-1 rounded-xl border-2 border-dashed px-4 py-6 text-center transition-colors ${
                  dragging ? "border-primary bg-primary/5" : "border-border hover:border-foreground/30"
                } ${uploading ? "pointer-events-none opacity-60" : ""}`}
              >
                <span className="flex h-11 w-11 items-center justify-center rounded-full bg-primary/10 text-primary">
                  {uploading ? <Loader2 className="h-5 w-5 animate-spin" /> : <ImagePlus className="h-5 w-5" />}
                </span>
                <span className="text-sm font-semibold">{uploading ? t.onlinePay.uploading : t.onlinePay.qrChoose}</span>
                <span className="text-xs text-muted-foreground">{t.onlinePay.qrFormats}</span>
                <input type="file" accept="image/*" className="sr-only" onChange={(e) => choose(e.target.files?.[0])} />
              </label>
            )}

            {(pendingQr !== null || settings.qrUrl !== savedQrUrl) && (
              <p role="status" className="rounded-md bg-amber-50 px-2 py-1 text-xs font-medium text-amber-900">
                {t.onlinePay.qrSaveNote}
              </p>
            )}
          </div>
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
            </>
          )}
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
