// File: app/components/admin/dashboard/store-settings/storeCard/StoreSocialMediaCard.tsx
"use client";

import { useEffect, useState } from "react";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Pencil, Check, X, Copy, ExternalLink, Link2, Plus, ArrowUp, ArrowDown, Trash2 } from "lucide-react";
import { SocialIcon } from "@/app/components/common/SocialIcon";
import { useSheiNotification } from "@/lib/hook/useSheiNotification";
import { useTranslation } from "@/lib/hook/useTranslation";
import { getOwnerSocialLinks, saveOwnerSocialLinks } from "@/lib/queries/stores/storeSocialLinks";
import {
  MAX_SOCIAL_LINKS,
  SOCIAL_PLATFORMS,
  getPlatform,
  normalizeSocialUrl,
  socialLinkName,
  type SocialLink,
  type SocialPlatformKey,
} from "@/lib/social/socialPlatforms";

/** A row being edited. The id only keeps React's list stable while rows move or are removed. */
interface DraftLink {
  id: string;
  platform: SocialPlatformKey;
  url: string;
  label: string;
}

const newId = () => crypto.randomUUID();

const toDrafts = (links: SocialLink[]): DraftLink[] =>
  links.map((l) => ({ id: newId(), platform: l.platform, url: l.url, label: l.label ?? "" }));

/** Owner page card: build the list of social links shown in the store footer and About page. */
export function StoreSocialMediaCard() {
  const notify = useSheiNotification();
  const t = useTranslation();
  const [links, setLinks] = useState<SocialLink[]>([]);
  const [drafts, setDrafts] = useState<DraftLink[]>([]);
  const [editing, setEditing] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    getOwnerSocialLinks()
      .then((res) => {
        if (!cancelled && res.ok) setLinks(res.data);
      })
      .finally(() => {
        if (!cancelled) setLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const startEdit = () => {
    setDrafts(toDrafts(links));
    setEditing(true);
  };

  const updateDraft = (id: string, patch: Partial<DraftLink>) =>
    setDrafts((rows) => rows.map((r) => (r.id === id ? { ...r, ...patch } : r)));

  const moveDraft = (index: number, by: -1 | 1) =>
    setDrafts((rows) => {
      const target = index + by;
      if (target < 0 || target >= rows.length) return rows;
      const next = [...rows];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });

  const addDraft = () => {
    if (drafts.length >= MAX_SOCIAL_LINKS) {
      notify.error(t.admin.socialLimit);
      return;
    }
    setDrafts((rows) => [...rows, { id: newId(), platform: "facebook", url: "", label: "" }]);
  };

  const handleSave = async () => {
    // Rows left empty are simply dropped, so an owner can clear a link by emptying it.
    const filled = drafts.filter((d) => d.url.trim());
    if (filled.some((d) => !normalizeSocialUrl(d.url))) {
      notify.error(t.admin.socialLinkInvalid);
      return;
    }
    const payload: SocialLink[] = filled.map((d) => ({
      platform: d.platform,
      url: d.url.trim(),
      ...(d.platform === "other" && d.label.trim() ? { label: d.label.trim() } : {}),
    }));

    setSaving(true);
    try {
      const res = await saveOwnerSocialLinks(payload);
      if (!res.ok) {
        notify.error(res.error);
        return;
      }
      const fresh = await getOwnerSocialLinks();
      setLinks(fresh.ok ? fresh.data : payload);
      setEditing(false);
      notify.success(t.admin.storeMgmtSocialOk);
    } catch {
      notify.error(t.admin.storeMgmtSocialFail);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card className="border-0 shadow-sm bg-card ring-1 ring-border/60 overflow-hidden">
      <CardHeader className="px-5 py-4 border-b border-border bg-muted/20">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="h-8 w-8 rounded-xl bg-muted/60 flex items-center justify-center">
              <Link2 className="h-4 w-4 text-muted-foreground" />
            </div>
            <div>
              <CardTitle className="text-base font-semibold text-foreground">
                {t.admin.storeMgmtSocial}
              </CardTitle>
              <p className="text-sm text-muted-foreground mt-0.5">
                {links.length > 0
                  ? `${links.length} ${t.admin.storeMgmtSocialConnected}`
                  : t.admin.storeMgmtSocialNone}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {editing ? (
              <>
                <Button size="sm" className="h-8 px-3 text-xs font-semibold gap-1.5" onClick={handleSave} disabled={saving}>
                  <Check className="h-3.5 w-3.5" />
                  {saving ? t.admin.storeMgmtSaving : t.admin.storeMgmtSave}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-8 px-3 text-xs font-medium gap-1.5"
                  onClick={() => setEditing(false)}
                  disabled={saving}
                >
                  <X className="h-3.5 w-3.5" />
                  {t.admin.storeMgmtCancel}
                </Button>
              </>
            ) : (
              <Button
                size="sm"
                variant="outline"
                className="h-8 px-3 text-xs font-medium gap-1.5 hover:bg-muted/50"
                onClick={startEdit}
                disabled={!loaded}
              >
                <Pencil className="h-3 w-3" />
                {t.admin.storeMgmtEdit}
              </Button>
            )}
          </div>
        </div>
      </CardHeader>

      <CardContent className="p-4">
        {editing ? (
          <div className="space-y-3">
            {drafts.length === 0 && (
              <p className="py-4 text-center text-sm text-muted-foreground">{t.admin.socialEmptyHelp}</p>
            )}
            {drafts.map((row, index) => {
              const platform = getPlatform(row.platform);
              return (
                <div key={row.id} className="rounded-xl border border-border/60 bg-muted/5 p-3">
                  <div className="flex items-center gap-2">
                    <span
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg"
                      style={{ backgroundColor: `${platform.color}1A`, color: platform.color }}
                    >
                      <SocialIcon platform={row.platform} size={16} />
                    </span>
                    <select
                      value={row.platform}
                      onChange={(e) => updateDraft(row.id, { platform: e.target.value as SocialPlatformKey })}
                      aria-label={t.admin.socialPlatform}
                      className="h-9 min-w-0 flex-1 rounded-lg border border-border bg-background px-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/10 sm:flex-none sm:w-44"
                    >
                      {SOCIAL_PLATFORMS.map((p) => (
                        <option key={p.key} value={p.key}>
                          {p.label}
                        </option>
                      ))}
                    </select>
                    <div className="ml-auto flex shrink-0 items-center gap-0.5">
                      <button
                        type="button"
                        onClick={() => moveDraft(index, -1)}
                        disabled={index === 0}
                        title={t.admin.socialMoveUp}
                        aria-label={t.admin.socialMoveUp}
                        className="flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-30"
                      >
                        <ArrowUp className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveDraft(index, 1)}
                        disabled={index === drafts.length - 1}
                        title={t.admin.socialMoveDown}
                        aria-label={t.admin.socialMoveDown}
                        className="flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-30"
                      >
                        <ArrowDown className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDrafts((rows) => rows.filter((r) => r.id !== row.id))}
                        title={t.admin.socialRemove}
                        aria-label={t.admin.socialRemove}
                        className="flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground hover:bg-red-50 hover:text-red-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                  {row.platform === "other" && (
                    <input
                      type="text"
                      value={row.label}
                      maxLength={30}
                      onChange={(e) => updateDraft(row.id, { label: e.target.value })}
                      placeholder={t.admin.socialLabelPlaceholder}
                      className="mt-2 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/10"
                    />
                  )}
                  <input
                    type="url"
                    value={row.url}
                    onChange={(e) => updateDraft(row.id, { url: e.target.value })}
                    placeholder={platform.placeholder}
                    className="mt-2 w-full rounded-lg border border-border bg-background px-3 py-2 text-xs outline-none focus:border-primary focus:ring-2 focus:ring-primary/10"
                  />
                </div>
              );
            })}
            <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={addDraft}>
              <Plus className="h-4 w-4" />
              {t.admin.socialAddLink}
            </Button>
            <p className="text-xs text-muted-foreground">{t.admin.storeMgmtSocialDisconnect}</p>
          </div>
        ) : links.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">
            {loaded ? t.admin.socialEmptyHelp : ""}
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {links.map((link) => {
              const platform = getPlatform(link.platform);
              return (
                <div
                  key={`${link.platform}-${link.url}`}
                  className="overflow-hidden rounded-xl border border-border/40 bg-muted/10 ring-1 p-3.5"
                  style={{ ["--tw-ring-color" as string]: `${platform.color}33` } as React.CSSProperties}
                >
                  <div className="mb-3 flex items-center gap-2.5">
                    <span
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
                      style={{ backgroundColor: `${platform.color}1A`, color: platform.color }}
                    >
                      <SocialIcon platform={link.platform} size={15} />
                    </span>
                    <span className="flex-1 truncate text-sm font-semibold text-foreground">
                      {socialLinkName(link)}
                    </span>
                    <span className="flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                      {t.admin.storeMgmtSocialLive}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <p className="flex-1 truncate font-mono text-xs text-muted-foreground">{link.url}</p>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard.writeText(link.url);
                          notify.success("Copied!");
                        }}
                        className="flex h-6 w-6 items-center justify-center rounded-md text-muted-foreground transition-all hover:bg-muted hover:text-foreground"
                        title="Copy"
                      >
                        <Copy className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => window.open(link.url, "_blank", "noopener,noreferrer")}
                        className="flex h-6 w-6 items-center justify-center rounded-md text-muted-foreground transition-all hover:bg-muted hover:text-foreground"
                        title="Open"
                      >
                        <ExternalLink className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
