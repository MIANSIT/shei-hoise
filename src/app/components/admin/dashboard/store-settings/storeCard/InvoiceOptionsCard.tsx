"use client";

import { useEffect, useState } from "react";
import { FileText } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useTranslation } from "@/lib/hook/useTranslation";
import { useSheiNotification } from "@/lib/hook/useSheiNotification";
import {
  getInvoicePreviousDueSetting,
  saveInvoicePreviousDueSetting,
} from "@/lib/queries/customers/invoicePreviousDue";

/** Owner controls for what prints on customer invoices. */
export function InvoiceOptionsCard() {
  const t = useTranslation();
  const notify = useSheiNotification();
  const [showPreviousDue, setShowPreviousDue] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    getInvoicePreviousDueSetting()
      .then((res) => {
        if (!cancelled && res.ok) setShowPreviousDue(res.data.enabled);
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
      const res = await saveInvoicePreviousDueSetting(showPreviousDue);
      if (res.ok) notify.success(t.admin.invoiceOptionsSaved);
      else notify.error(res.error);
    } catch {
      notify.error(t.admin.invoiceOptionsSaveFailed);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card className="gap-0 border-0 py-0 shadow-sm bg-card ring-1 ring-border/60 overflow-hidden">
      <CardHeader className="px-5 py-4 pb-4! border-b border-border bg-muted/20">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <FileText className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <CardTitle className="text-base font-semibold text-foreground">{t.admin.invoiceOptionsTitle}</CardTitle>
            <p className="text-sm text-muted-foreground mt-0.5">{t.admin.invoiceOptionsDesc}</p>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-3 p-4">
        <div>
          <label className="flex items-center justify-between gap-3 text-sm font-medium text-foreground">
            {t.admin.invoicePreviousDueToggle}
            <input
              type="checkbox"
              checked={showPreviousDue}
              disabled={!loaded || saving}
              onChange={(e) => setShowPreviousDue(e.target.checked)}
              className="h-5 w-5 accent-primary"
            />
          </label>
          <p className="mt-1 text-xs text-muted-foreground">{t.admin.invoicePreviousDueHint}</p>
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
