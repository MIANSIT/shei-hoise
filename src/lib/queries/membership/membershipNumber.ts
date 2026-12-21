"use server";

import { supabaseAdmin } from "@/lib/supabase/admin";
import { authorizeForStore, logActivity } from "@/lib/permissions/server";
import { membershipFeatureEnabled } from "./membershipFeature";
import { todayInDhaka } from "./membershipTypes";
import { numberBase, suggestNumber } from "@/lib/utils/membershipNumber";

export interface MembershipNumberSuggestion {
  /** Start of every number, set once for the store. */
  prefix: string;
  /** The number to offer next for this branch. */
  next: string;
  /** The highest number already given in this branch this year. */
  last: string | null;
  /** The chosen branch has no code yet, so the number has no branch part. */
  branchMissingCode: boolean;
}

const PREFIX_PATTERN = /^[A-Za-z0-9]{0,20}$/;

/** The store's number prefix; empty when none is set (or the database predates the column). */
async function readPrefix(storeId: string): Promise<string> {
  const { data, error } = await supabaseAdmin
    .from("store_settings")
    .select("membership_number_prefix")
    .eq("store_id", storeId)
    .maybeSingle();
  if (error) return "";
  return (data?.membership_number_prefix as string | null)?.trim() ?? "";
}

/** Escapes % and _ so a number is matched literally by ilike. */
const likeEscape = (text: string) => text.replace(/[\\%_]/g, (c) => `\\${c}`);

/**
 * The membership number to offer for the next member of a branch (or of the whole store when it has no branches):
 * prefix + branch code + year + the next count. The owner may type any other number instead.
 * @returns the suggestion, or null when not allowed or on failure
 */
export async function getMembershipNumberSuggestion(
  storeId: string,
  branchId: string | null,
): Promise<MembershipNumberSuggestion | null> {
  try {
    const auth = await authorizeForStore(storeId, "memberships.add");
    if (!auth.ok) return null;

    const prefix = await readPrefix(storeId);

    let branchCode = "";
    if (branchId) {
      const { data: branch } = await supabaseAdmin
        .from("store_branches")
        .select("code")
        .eq("id", branchId)
        .eq("store_id", storeId)
        .maybeSingle();
      if (!branch) return null;
      branchCode = (branch.code as string | null)?.replace(/\s+/g, "") ?? "";
    }

    const base = numberBase(prefix, branchCode, todayInDhaka().slice(2, 4));
    const { data, error } = await supabaseAdmin
      .from("customer_memberships")
      .select("membership_number")
      .eq("store_id", storeId)
      .ilike("membership_number", `${likeEscape(base)}%`)
      .limit(5000);
    if (error) throw new Error(error.message);

    const { next, last } = suggestNumber(
      base,
      (data ?? []).map((row) => row.membership_number as string),
    );
    return { prefix, next, last, branchMissingCode: Boolean(branchId) && branchCode === "" };
  } catch (error) {
    console.error("getMembershipNumberSuggestion failed:", error);
    return null;
  }
}

/** The store's number prefix, for the settings box. */
export async function getMembershipNumberPrefix(storeId: string): Promise<string> {
  const auth = await authorizeForStore(storeId, "memberships.view");
  if (!auth.ok) return "";
  return readPrefix(storeId);
}

/**
 * Saves the start of every suggested membership number (letters and digits only, e.g. "Paw").
 * @returns success, or why it failed
 */
export async function saveMembershipNumberPrefix(
  storeId: string,
  prefix: string,
): Promise<{ success: boolean; error?: string }> {
  try {
    const auth = await authorizeForStore(storeId, "memberships.edit");
    if (!auth.ok) return { success: false, error: auth.error };
    if (!(await membershipFeatureEnabled(storeId))) return { success: false, error: "Memberships are not in your plan." };

    const clean = prefix.trim();
    if (!PREFIX_PATTERN.test(clean)) return { success: false, error: "Use letters and numbers only, up to 20." };

    const { data, error } = await supabaseAdmin
      .from("store_settings")
      .update({ membership_number_prefix: clean || null })
      .eq("store_id", storeId)
      .select("id");
    if (error) return { success: false, error: error.message };
    if (!data || data.length === 0) return { success: false, error: "Store settings not found." };

    await logActivity(auth.actor, {
      action: "memberships.edit",
      entityType: "membership_number_prefix",
      summary: `Set the membership number prefix to ${clean || "none"}`,
    });
    return { success: true };
  } catch (error) {
    return { success: false, error: error instanceof Error ? error.message : "Failed to save the prefix." };
  }
}
