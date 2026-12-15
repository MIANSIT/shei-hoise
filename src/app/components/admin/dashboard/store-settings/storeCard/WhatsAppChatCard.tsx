"use client";

import { useEffect, useState } from "react";
import { MessageCircle } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useTranslation } from "@/lib/hook/useTranslation";
import { useSheiNotification } from "@/lib/hook/useSheiNotification";
import {
  getWhatsAppSettings,
  saveWhatsAppSettings,
} from "@/lib/queries/stores/storeWhatsAppSettings";

/** Owner controls for the storefront WhatsApp chat button and home banner. */
export function WhatsAppChatCard() {
  const t = useTranslation();
  const notify = useSheiNotification();
  const [number, setNumber] = useState("");
  const [enabled, setEnabled] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    getWhatsAppSettings()
      .then((res) => {
        if (cancelled || !res.ok) return;
        setNumber(res.data.number);
        setEnabled(res.data.enabled);
      })
      .finally(() => {
        if (!cancelled) setLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await saveWhatsAppSettings({ number, enabled });
      if (res.ok) notify.success(t.admin.whatsappChatSaved);
      else notify.error(res.error);
    } catch {
      notify.error(t.admin.whatsappChatSaveFailed);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card className="gap-0 border-0 py-0 shadow-sm bg-card ring-1 ring-border/60 overflow-hidden">
      <CardHeader className="px-5 py-4 pb-4! border-b border-border bg-muted/20">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#25D366]/15 text-[#128C7E]">
            <MessageCircle className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <CardTitle className="text-base font-semibold text-foreground">
              {t.admin.whatsappChatTitle}
            </CardTitle>
            <p className="text-sm text-muted-foreground mt-0.5">{t.admin.whatsappChatDesc}</p>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4 p-5">
        <label className="flex items-center justify-between gap-3 text-sm font-medium text-foreground">
          {t.admin.whatsappChatToggle}
          <input
            type="checkbox"
            checked={enabled}
            disabled={!loaded || saving}
            onChange={(e) => setEnabled(e.target.checked)}
            className="h-5 w-5 accent-primary"
          />
        </label>

        <div>
          <label htmlFor="whatsapp-number" className="text-xs font-semibold text-muted-foreground">
            {t.admin.whatsappChatNumber}
          </label>
          <input
            id="whatsapp-number"
            type="tel"
            inputMode="tel"
            value={number}
            disabled={!loaded || saving || !enabled}
            onChange={(e) => setNumber(e.target.value)}
            placeholder="01XXXXXXXXX"
            className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/10 disabled:opacity-60"
          />
          <p className="mt-1 text-xs text-muted-foreground">{t.admin.whatsappChatNumberHint}</p>
        </div>

        <div className="flex justify-end">
          <Button size="sm" onClick={handleSave} disabled={!loaded || saving}>
            {saving ? t.admin.storeMgmtSaving : t.admin.storeMgmtSave}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
