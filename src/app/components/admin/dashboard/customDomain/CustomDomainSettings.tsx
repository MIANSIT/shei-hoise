"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { CheckCircle2, AlertTriangle, ExternalLink, Loader2, MessageCircle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useTranslation } from "@/lib/hook/useTranslation";
import { useCurrentUser } from "@/lib/hook/useCurrentUser";
import { CONTACT_INFO } from "@/lib/store/contact";
import { buildWhatsAppUrl } from "@/lib/utils/whatsappLink";
import { getCustomDomainState, removeCustomDomain, saveCustomDomain } from "@/lib/queries/customDomain/actions";
import type { CustomDomainError, CustomDomainState, DomainStatus } from "@/lib/customDomain/types";
import { DnsGuide } from "./DnsGuide";

type Words = ReturnType<typeof useTranslation>["customDomain"];

const ERROR_CODES: readonly CustomDomainError[] = [
  "not_in_plan",
  "invalid_domain",
  "platform_domain",
  "taken",
  "not_set_up",
  "save_failed",
];

function fill(template: string, vars: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) => vars[key] ?? match);
}

function errorText(error: string, w: Words): string {
  return (ERROR_CODES as readonly string[]).includes(error) ? w.errors[error as CustomDomainError] : error;
}

function statusText(status: DomainStatus, state: CustomDomainState, w: Words): string {
  const vars = {
    domain: state.domain ?? "",
    ips: state.apexIps.join(", "),
    serverIp: state.serverIp ?? "",
  };
  const byStatus: Record<DomainStatus, string> = {
    connected: w.status.connected,
    no_records: w.status.noRecords,
    points_elsewhere: w.status.pointsElsewhere,
    has_ipv6: w.status.hasIpv6,
    lookup_failed: w.status.lookupFailed,
  };
  return fill(byStatus[status], vars);
}

/** Settings > Own domain: the owner enters the domain, sees the DNS records to add, and checks the connection. */
export function CustomDomainSettings() {
  const t = useTranslation();
  const w = t.customDomain;
  const { storeSlug } = useCurrentUser();
  const [state, setState] = useState<CustomDomainState | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState<"save" | "check" | "remove" | null>(null);

  useEffect(() => {
    getCustomDomainState().then((res) => {
      if (!res.ok) {
        setLoadError(res.error);
        return;
      }
      setState(res.data);
      setInput(res.data.domain ?? "");
    });
  }, []);

  if (loadError) return <p className="p-6 text-sm text-red-600">{errorText(loadError, w)}</p>;
  if (!state) {
    return (
      <div className="p-6">
        <div className="h-40 animate-pulse rounded-xl bg-muted" />
      </div>
    );
  }

  const save = async () => {
    setBusy("save");
    const res = await saveCustomDomain(input);
    setBusy(null);
    if (!res.ok) {
      toast.error(errorText(res.error, w));
      return;
    }
    setState(res.data);
    setInput(res.data.domain ?? "");
    toast.success(w.saved);
  };

  const check = async () => {
    setBusy("check");
    const res = await getCustomDomainState();
    setBusy(null);
    if (!res.ok) {
      toast.error(errorText(res.error, w));
      return;
    }
    setState(res.data);
  };

  const remove = async () => {
    setBusy("remove");
    const res = await removeCustomDomain();
    setBusy(null);
    if (!res.ok) {
      toast.error(errorText(res.error, w));
      return;
    }
    setState(res.data);
    setInput("");
    toast.success(w.removed);
  };

  const connected = state.status === "connected";
  const changed = input.trim() !== (state.domain ?? "");

  // Support sees the shop, the domain and what DNS says before they reply.
  const statusForHelp = !state.domain
    ? w.help.noDomain
    : state.status
      ? statusText(state.status, state, w)
      : w.status.notSetUp;
  const helpUrl = buildWhatsAppUrl({
    phone: CONTACT_INFO.phone,
    greeting: fill(w.help.greeting, {
      shop: storeSlug ?? "",
      domain: state.domain ?? w.help.noDomain,
      status: statusForHelp,
    }),
  });

  return (
    <div className="mx-auto max-w-3xl space-y-4 p-4 md:p-6">
      <div>
        <h1 className="text-xl font-bold">{w.title}</h1>
        <p className="text-sm text-muted-foreground">{w.description}</p>
      </div>

      <section className="rounded-xl border border-border bg-card p-5 space-y-3">
        <label className="block text-sm font-semibold" htmlFor="custom-domain-input">
          {w.domainLabel}
        </label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            id="custom-domain-input"
            className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
            placeholder={w.domainPlaceholder}
            value={input}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            inputMode="url"
            aria-describedby="custom-domain-help"
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && changed && input.trim()) void save();
            }}
          />
          <Button onClick={save} disabled={busy !== null || !changed || !input.trim()}>
            {busy === "save" && <Loader2 className="mr-1 h-4 w-4 animate-spin" />}
            {w.save}
          </Button>
        </div>
        <p id="custom-domain-help" className="text-xs text-muted-foreground">{w.domainHelp}</p>

        {state.domain && (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <Button variant="outline" size="sm" onClick={check} disabled={busy !== null}>
              {busy === "check" ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-1 h-4 w-4" />}
              {busy === "check" ? w.checking : w.check}
            </Button>
            <Button variant="ghost" size="sm" onClick={remove} disabled={busy !== null}>
              {w.remove}
            </Button>
          </div>
        )}
      </section>

      {state.domain && (
        <section
          role="status"
          className={`rounded-xl border p-4 text-sm ${
            connected ? "border-emerald-200 bg-emerald-50 text-emerald-900" : "border-amber-200 bg-amber-50 text-amber-900"
          }`}
        >
          <p className="mb-1 text-xs font-semibold uppercase tracking-wide">{w.statusLabel}</p>
          <div className="flex items-start gap-2">
            {connected ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> : <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />}
            <div className="space-y-2">
              <p>{state.status ? statusText(state.status, state, w) : w.status.notSetUp}</p>
              {connected && !state.wwwConnected && <p>{fill(w.wwwMissing, { domain: state.domain })}</p>}
              {connected && (
                <a
                  href={`https://${state.domain}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-semibold underline"
                >
                  {fill(w.open, { domain: state.domain })}
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
            </div>
          </div>
        </section>
      )}

      {state.serverIp ? (
        <DnsGuide domain={state.domain} serverIp={state.serverIp} />
      ) : (
        <p className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">{w.status.notSetUp}</p>
      )}

      {connected ? (
        <a
          href={helpUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground underline hover:text-foreground"
        >
          <MessageCircle className="h-4 w-4" aria-hidden="true" />
          {w.help.connectedLink}
        </a>
      ) : (
        <section className="rounded-xl border border-border bg-card p-5 space-y-3" aria-labelledby="domain-help-title">
          <h2 id="domain-help-title" className="text-base font-semibold">{w.help.title}</h2>
          <p className="text-sm text-muted-foreground">{w.help.body}</p>
          <a
            href={helpUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
          >
            <MessageCircle className="h-4 w-4" aria-hidden="true" />
            {w.help.button}
          </a>
          <p className="text-xs text-muted-foreground">{CONTACT_INFO.phone}</p>
        </section>
      )}

      <p className="text-xs text-muted-foreground">{fill(w.afterConnect, { slug: storeSlug ?? "" })}</p>
    </div>
  );
}
