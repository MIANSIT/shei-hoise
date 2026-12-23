"use server";

import { supabaseAdmin } from "@/lib/supabase/admin";
import { requireOwner, logActivity, type OwnerActor } from "@/lib/permissions/server";
import { getStoreFeatureSubscription } from "@/lib/utils/getStoreFeatureSubscription";
import { hasFeature } from "@/lib/utils/planFeatures";
import { domainStatus, getServerPublicIp, inspectDomainDns, wwwConnected } from "@/lib/customDomain/dns";
import { invalidateDomainIndex } from "@/lib/customDomain/domainIndex";
import { normalizeDomain } from "@/lib/customDomain/normalize";
import { CUSTOM_DOMAIN_FEATURE, type CustomDomainError, type CustomDomainState } from "@/lib/customDomain/types";

type Result<T> = { ok: true; data: T } | { ok: false; error: CustomDomainError | string };

/** Hosts of the platform itself, which no shop may claim (nor any name under them). */
function platformHosts(): string[] {
  const hosts: string[] = [];
  for (const url of [process.env.NEXT_PUBLIC_SITE_URL, process.env.NEXT_PUBLIC_SUPABASE_URL]) {
    try {
      if (url) hosts.push(new URL(url).hostname.replace(/^www\./, ""));
    } catch {
      // A malformed env value just adds nothing.
    }
  }
  return hosts;
}

async function ownerWithFeature(): Promise<{ ok: true; storeId: string; actor: OwnerActor } | { ok: false; error: string }> {
  const result = await requireOwner();
  if (!result.ok) return result;
  const allowed = hasFeature(await getStoreFeatureSubscription(result.actor.storeId), CUSTOM_DOMAIN_FEATURE);
  if (!allowed) return { ok: false, error: "not_in_plan" satisfies CustomDomainError };
  return { ok: true, storeId: result.actor.storeId, actor: result.actor };
}

async function stateFor(domain: string | null): Promise<CustomDomainState> {
  const serverIp = getServerPublicIp();
  if (!domain || !serverIp) {
    return { domain, serverIp, status: null, apexIps: [], wwwConnected: false };
  }
  const report = await inspectDomainDns(domain);
  return {
    domain,
    serverIp,
    status: domainStatus(report, serverIp),
    apexIps: report.apexIps,
    wwwConnected: wwwConnected(report, serverIp),
  };
}

/** The shop's domain and what its DNS says right now. Owner only, plan with custom_domain only. */
export async function getCustomDomainState(): Promise<Result<CustomDomainState>> {
  const owner = await ownerWithFeature();
  if (!owner.ok) return owner;

  const { data, error } = await supabaseAdmin
    .from("stores")
    .select("custom_domain")
    .eq("id", owner.storeId)
    .maybeSingle();
  if (error) return { ok: false, error: "save_failed" satisfies CustomDomainError };

  // Checking DNS is also the moment this process notices a change.
  invalidateDomainIndex();
  return { ok: true, data: await stateFor((data?.custom_domain as string | null) ?? null) };
}

/** Saves (or, with an empty string, removes) the shop's own domain. */
export async function saveCustomDomain(input: string): Promise<Result<CustomDomainState>> {
  const owner = await ownerWithFeature();
  if (!owner.ok) return owner;

  let domain: string | null = null;
  if (input.trim() !== "") {
    const normalized = normalizeDomain(input);
    if (!normalized.ok) return { ok: false, error: "invalid_domain" satisfies CustomDomainError };
    const hosts = platformHosts();
    if (hosts.some((host) => normalized.domain === host || normalized.domain.endsWith(`.${host}`))) {
      return { ok: false, error: "platform_domain" satisfies CustomDomainError };
    }
    domain = normalized.domain;
  }

  const { error } = await supabaseAdmin
    .from("stores")
    .update({ custom_domain: domain, updated_at: new Date().toISOString() })
    .eq("id", owner.storeId);
  if (error) {
    // 23505: unique_violation on stores_custom_domain_key.
    const code = error.code === "23505" ? "taken" : "save_failed";
    return { ok: false, error: code satisfies CustomDomainError };
  }

  invalidateDomainIndex();
  await logActivity(owner.actor, {
    action: "store.custom_domain_updated",
    summary: domain ? `Set own domain to ${domain}` : "Removed own domain",
  });
  return { ok: true, data: await stateFor(domain) };
}

/** Removes the shop's own domain. The shop goes back to sheihoise.com/<slug>. */
export async function removeCustomDomain(): Promise<Result<CustomDomainState>> {
  return saveCustomDomain("");
}
