"use client";

import { useEffect, useState } from "react";
import { BarChart3, Check, ChevronDown, Copy, ExternalLink, ShieldAlert } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useTranslation } from "@/lib/hook/useTranslation";
import { useLocalNum } from "@/lib/hook/useLocalNum";
import { useSheiNotification } from "@/lib/hook/useSheiNotification";
import { getGoogleTagSettings, saveGoogleTagSettings } from "@/lib/queries/stores/storeGoogleTagSettings";
import { parseAdsId, parseAdsLabel, parseAnalyticsId } from "@/lib/utils/googleTagIds";

interface GoogleTagCardProps {
  storeSlug: string;
}

type FieldErrors = Partial<Record<"analytics" | "ads" | "label", string>>;

const INPUT_CLASS =
  "mt-1 w-full rounded-lg border bg-background px-3 py-2 font-mono text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/10 disabled:opacity-60";

/** Owner panel to connect the shop's own Google Analytics 4 and Google Ads tags, with a setup guide. */
export function GoogleTagCard({ storeSlug }: GoogleTagCardProps) {
  const t = useTranslation();
  const g = t.googleTag;
  const n = useLocalNum();
  const notify = useSheiNotification();

  const [analyticsId, setAnalyticsId] = useState("");
  const [adsId, setAdsId] = useState("");
  const [adsLabel, setAdsLabel] = useState("");
  const [savedConnected, setSavedConnected] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [shopUrl, setShopUrl] = useState(`/${storeSlug}`);
  const [copied, setCopied] = useState(false);
  const [open, setOpen] = useState(true);
  const [adsOpen, setAdsOpen] = useState(false);

  useEffect(() => {
    setShopUrl(`${window.location.origin}/${storeSlug}`);
  }, [storeSlug]);

  useEffect(() => {
    let cancelled = false;
    getGoogleTagSettings()
      .then((res) => {
        if (cancelled || !res.ok) return;
        setAnalyticsId(res.data.analyticsId);
        setAdsId(res.data.adsId);
        setAdsLabel(res.data.adsPurchaseLabel);
        setSavedConnected(Boolean(res.data.analyticsId || res.data.adsId));
        setAdsOpen(Boolean(res.data.adsId || res.data.adsPurchaseLabel));
      })
      .finally(() => {
        if (!cancelled) setLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const validate = (): FieldErrors => {
    const next: FieldErrors = {};
    const analytics = parseAnalyticsId(analyticsId);
    if (!analytics.ok) next.analytics = analytics.reason === "gtm" ? g.errorGtm : g.errorAnalytics;
    const ads = parseAdsId(adsId);
    if (!ads.ok) next.ads = ads.reason === "gtm" ? g.errorGtm : g.errorAds;
    const label = parseAdsLabel(adsLabel);
    if (!label.ok) next.label = g.errorAdsLabel;
    else if (label.id && ads.ok && !ads.id) next.label = g.adsLabelNeedsId;
    return next;
  };

  const handleSave = async () => {
    const found = validate();
    setErrors(found);
    if (found.ads || found.label) setAdsOpen(true);
    if (Object.keys(found).length > 0) return;

    setSaving(true);
    try {
      const res = await saveGoogleTagSettings({ analyticsId, adsId, adsPurchaseLabel: adsLabel });
      if (!res.ok) {
        notify.error(res.error);
        return;
      }
      // Show exactly what was kept (a pasted snippet becomes just its ID).
      setAnalyticsId(res.data.analyticsId);
      setAdsId(res.data.adsId);
      setAdsLabel(res.data.adsPurchaseLabel);
      const connected = Boolean(res.data.analyticsId || res.data.adsId);
      setSavedConnected(connected);
      notify.success(connected ? g.saved : g.removed);
    } catch {
      notify.error(g.saveFailed);
    } finally {
      setSaving(false);
    }
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shopUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard blocked: the link stays visible to copy by hand.
    }
  };

  const disabled = !loaded || saving;
  const pastedTagManager = /\bGTM-/i.test(`${analyticsId} ${adsId}`);
  const guideSteps = [g.guideStep1, g.guideStep2, g.guideStep3, g.guideStep4];
  const adsSteps = [g.adsGuideStep1, g.adsGuideStep2, g.adsGuideStep3, g.adsGuideStep4];

  return (
    <Card className="gap-0 border-0 py-0 shadow-sm bg-card ring-1 ring-border/60 overflow-hidden">
      <CardHeader className="px-5 py-4 pb-4! border-b border-border bg-muted/20">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-500/15 text-amber-600">
            <BarChart3 className="h-4 w-4" aria-hidden="true" />
          </div>
          <div className="min-w-0 flex-1">
            <CardTitle className="text-base font-semibold text-foreground">{g.title}</CardTitle>
            <p className="text-sm text-muted-foreground mt-0.5">{g.desc}</p>
          </div>
          {loaded && (
            <span
              className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${
                savedConnected ? "bg-emerald-500/15 text-emerald-700" : "bg-muted text-muted-foreground"
              }`}
            >
              {savedConnected ? g.connected : g.notConnected}
            </span>
          )}
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            aria-label={g.title}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted"
          >
            <ChevronDown className={`h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden="true" />
          </button>
        </div>
      </CardHeader>

      <CardContent className="space-y-4 p-5" hidden={!open}>
        <div>
          <label htmlFor="google-analytics-id" className="text-xs font-semibold text-muted-foreground">
            {g.analyticsLabel}
          </label>
          <input
            id="google-analytics-id"
            type="text"
            autoComplete="off"
            spellCheck={false}
            value={analyticsId}
            disabled={disabled}
            onChange={(e) => setAnalyticsId(e.target.value)}
            placeholder="G-XXXXXXXXXX"
            aria-invalid={Boolean(errors.analytics)}
            aria-describedby="google-analytics-id-help"
            className={`${INPUT_CLASS} ${errors.analytics ? "border-destructive" : "border-border"}`}
          />
          <p id="google-analytics-id-help" className={`mt-1 text-xs ${errors.analytics ? "text-destructive" : "text-muted-foreground"}`}>
            {errors.analytics ?? g.analyticsHint}
          </p>
        </div>

        {pastedTagManager && (
          <div role="alert" className="flex gap-2 rounded-lg bg-amber-500/10 px-3 py-2.5 text-xs text-amber-800 dark:text-amber-300">
            <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <p>{g.gtmNote}</p>
          </div>
        )}

        <details
          className="group rounded-xl border border-border bg-muted/20"
          open={adsOpen}
          onToggle={(e) => setAdsOpen(e.currentTarget.open)}
        >
          <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-4 py-3 text-sm font-semibold text-foreground [&::-webkit-details-marker]:hidden">
            {g.adsSection}
            <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden="true" />
          </summary>
          <div className="grid gap-4 border-t border-border px-4 py-3 sm:grid-cols-2">
          <div>
            <label htmlFor="google-ads-id" className="text-xs font-semibold text-muted-foreground">
              {g.adsLabel}
            </label>
            <input
              id="google-ads-id"
              type="text"
              autoComplete="off"
              spellCheck={false}
              value={adsId}
              disabled={disabled}
              onChange={(e) => setAdsId(e.target.value)}
              placeholder="AW-123456789"
              aria-invalid={Boolean(errors.ads)}
              aria-describedby="google-ads-id-help"
              className={`${INPUT_CLASS} ${errors.ads ? "border-destructive" : "border-border"}`}
            />
            <p id="google-ads-id-help" className={`mt-1 text-xs ${errors.ads ? "text-destructive" : "text-muted-foreground"}`}>
              {errors.ads ?? g.adsHint}
            </p>
          </div>
          <div>
            <label htmlFor="google-ads-label" className="text-xs font-semibold text-muted-foreground">
              {g.adsLabelLabel}
            </label>
            <input
              id="google-ads-label"
              type="text"
              autoComplete="off"
              spellCheck={false}
              value={adsLabel}
              disabled={disabled}
              onChange={(e) => setAdsLabel(e.target.value)}
              placeholder="AbC-D_efG12"
              aria-invalid={Boolean(errors.label)}
              aria-describedby="google-ads-label-help"
              className={`${INPUT_CLASS} ${errors.label ? "border-destructive" : "border-border"}`}
            />
            <p id="google-ads-label-help" className={`mt-1 text-xs ${errors.label ? "text-destructive" : "text-muted-foreground"}`}>
              {errors.label ?? g.adsLabelHint}
            </p>
          </div>
          </div>
        </details>

        <div className="flex justify-end">
          <Button size="sm" onClick={handleSave} disabled={disabled}>
            {saving ? g.saving : g.save}
          </Button>
        </div>

        <details className="group rounded-xl border border-border bg-muted/20" open={loaded && !savedConnected}>
          <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-4 py-3 text-sm font-semibold text-foreground [&::-webkit-details-marker]:hidden">
            {g.guideTitle}
            <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden="true" />
          </summary>
          <div className="space-y-3 border-t border-border px-4 py-3">
            <ol className="space-y-2">
              {guideSteps.map((step, i) => (
                <li key={i} className="flex gap-2.5 text-sm text-foreground">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
                    {n(i + 1)}
                  </span>
                  <span>{step}</span>
                </li>
              ))}
            </ol>

            <div>
              <p className="text-xs font-semibold text-muted-foreground">{g.shopLinkLabel}</p>
              <div className="mt-1 flex">
                <input
                  type="text"
                  readOnly
                  value={shopUrl}
                  aria-label={g.shopLinkLabel}
                  className="min-w-0 flex-1 truncate rounded-l-lg border border-border bg-background px-3 py-2 text-sm text-foreground"
                />
                <button
                  type="button"
                  onClick={handleCopy}
                  className="flex items-center gap-1.5 rounded-r-lg bg-primary px-3 text-xs font-semibold text-primary-foreground transition-opacity hover:opacity-90"
                >
                  {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied ? t.admin.storeMgmtCatalogCopied : t.admin.storeMgmtCatalogCopy}
                </button>
              </div>
            </div>

            <a
              href="https://analytics.google.com/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
            >
              analytics.google.com
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </a>
            <p className="text-xs text-muted-foreground">{g.guideCheck}</p>
          </div>
        </details>

        <details className="group rounded-xl border border-border bg-muted/20">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-4 py-3 text-sm font-semibold text-foreground [&::-webkit-details-marker]:hidden">
            {g.adsGuideTitle}
            <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden="true" />
          </summary>
          <div className="space-y-3 border-t border-border px-4 py-3">
            <ol className="space-y-2">
              {adsSteps.map((step, i) => (
                <li key={i} className="flex gap-2.5 text-sm text-foreground">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
                    {n(i + 1)}
                  </span>
                  <span>{step}</span>
                </li>
              ))}
            </ol>
            <a
              href="https://ads.google.com/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
            >
              ads.google.com
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </a>
          </div>
        </details>

        <p className="text-xs text-muted-foreground">{g.eventsNote}</p>
      </CardContent>
    </Card>
  );
}
