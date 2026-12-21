"use server";

import { supabaseAdmin } from "@/lib/supabase/admin";
import { getAuthorizedStoreId } from "@/lib/permissions/server";
import { checkLimit } from "@/lib/utils/planFeatures";
import { getStoreFeatureSubscription } from "@/lib/utils/getStoreFeatureSubscription";
import { togetherSetSchema, type TogetherSetInput } from "@/lib/schema/togetherSet.schema";
import type { HomeRingProduct } from "@/lib/types/homeRing";
import { TOGETHER_MAX_SETS, type TogetherSet, type TogetherSetAdminRow } from "@/lib/types/togetherSet";

type Result = { success: true } | { success: false; error: string };

interface SetRow {
  id: string;
  store_id: string;
  name: string;
  product_ids: string[] | null;
  discount_type: "percentage" | "fixed_amount";
  discount_value: number | string;
  min_items: number;
  coupon_id: string | null;
  is_active: boolean;
  sort_order: number;
}

interface ProductRow {
  id: string;
  name: string;
  base_price: number | string;
  discounted_price: number | string | null;
  product_images: { image_url: string; is_primary: boolean }[] | null;
}

function toSet(row: SetRow): TogetherSet {
  return {
    id: row.id,
    store_id: row.store_id,
    name: row.name,
    product_ids: row.product_ids ?? [],
    discount_type: row.discount_type,
    discount_value: Number(row.discount_value),
    min_items: row.min_items,
    coupon_id: row.coupon_id,
    is_active: row.is_active,
    sort_order: row.sort_order,
  };
}

function toProduct(row: ProductRow): HomeRingProduct {
  const images = row.product_images ?? [];
  const image = images.find((img) => img.is_primary) ?? images[0] ?? null;
  const discounted = row.discounted_price ? Number(row.discounted_price) : 0;
  return { id: row.id, name: row.name, image_url: image?.image_url ?? null, price: discounted > 0 ? discounted : Number(row.base_price) };
}

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function randomCode(): string {
  let out = "TOGETHER-";
  for (let i = 0; i < 6; i++) out += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
  return out;
}

/** The caller's sets with their products, for the admin list. A missing table reads as "no sets yet". */
export async function getTogetherSetsForAdmin(): Promise<TogetherSetAdminRow[]> {
  const storeResult = await getAuthorizedStoreId("coupons.view");
  if (!storeResult.ok) return [];

  const { data, error } = await supabaseAdmin
    .from("store_together_sets")
    .select("*")
    .eq("store_id", storeResult.storeId)
    .order("sort_order", { ascending: true });
  if (error || !data) return [];

  const sets = (data as SetRow[]).map(toSet);
  const allIds = [...new Set(sets.flatMap((s) => s.product_ids))];
  const byId = new Map<string, HomeRingProduct>();
  if (allIds.length > 0) {
    const { data: products } = await supabaseAdmin
      .from("products")
      .select("id, name, base_price, discounted_price, product_images(image_url, is_primary)")
      .eq("store_id", storeResult.storeId)
      .in("id", allIds);
    for (const row of (products ?? []) as unknown as ProductRow[]) byId.set(row.id, toProduct(row));
  }
  return sets.map((set) => ({
    ...set,
    products: set.product_ids.flatMap((id) => {
      const product = byId.get(id);
      return product ? [product] : [];
    }),
  }));
}

/** Keeps the set's coupon in step with the set, creating it the first time. Returns the coupon id. */
async function syncCoupon(
  storeId: string,
  existingCouponId: string | null,
  fields: { name: string; product_ids: string[]; discount_type: string; discount_value: number; min_items: number; is_active: boolean },
): Promise<{ ok: true; couponId: string } | { ok: false; error: string }> {
  const couponFields = {
    discount_type: fields.discount_type,
    discount_value: fields.discount_value,
    min_items: fields.min_items,
    product_ids: fields.product_ids,
    is_active: fields.is_active,
    title: fields.name,
    auto_apply: true,
    show_on_storefront: false,
    is_featured: false,
    updated_at: new Date().toISOString(),
  };

  if (existingCouponId) {
    const { data, error } = await supabaseAdmin
      .from("coupons")
      .update(couponFields)
      .eq("id", existingCouponId)
      .eq("store_id", storeId)
      .select("id")
      .maybeSingle();
    if (error) return { ok: false, error: error.message };
    if (data) return { ok: true, couponId: data.id as string };
    // The coupon was deleted by hand: fall through and make a new one.
  }

  for (let attempt = 0; attempt < 5; attempt++) {
    const { data, error } = await supabaseAdmin
      .from("coupons")
      .insert({ ...couponFields, store_id: storeId, code: randomCode() })
      .select("id")
      .single();
    if (!error && data) return { ok: true, couponId: data.id as string };
    // 23505 = the random code already exists for this store; try another.
    if (error && error.code !== "23505") return { ok: false, error: error.message };
  }
  return { ok: false, error: "Could not create the discount. Please try again." };
}

/** Whether turning one more coupon on would pass the plan's active-coupon limit. */
async function couponLimitError(storeId: string): Promise<string | null> {
  const { count } = await supabaseAdmin
    .from("coupons")
    .select("id", { count: "exact", head: true })
    .eq("store_id", storeId)
    .eq("is_active", true);
  const subscription = await getStoreFeatureSubscription(storeId);
  const check = checkLimit(subscription, "max_coupons", count ?? 0);
  return check.allowed
    ? null
    : `You've reached your plan's limit of ${check.limit} active coupons. A Better together set uses one. Upgrade your plan to add more.`;
}

/** Creates a set (no id) or changes one (id), and keeps its discount coupon in step. */
export async function saveTogetherSet(input: TogetherSetInput, id?: string): Promise<Result> {
  const storeResult = await getAuthorizedStoreId(id ? "coupons.edit" : "coupons.add");
  if (!storeResult.ok) return { success: false, error: storeResult.error };
  const storeId = storeResult.storeId;

  const parsed = togetherSetSchema.safeParse(input);
  if (!parsed.success) return { success: false, error: parsed.error.issues[0]?.message ?? "Please check the form." };
  const values = parsed.data;

  // Only this store's own, non-bundle products are accepted.
  const { data: owned, error: ownedError } = await supabaseAdmin
    .from("products")
    .select("id, product_type")
    .eq("store_id", storeId)
    .in("id", values.product_ids);
  if (ownedError) return { success: false, error: ownedError.message };
  const usable = new Set(((owned ?? []) as { id: string; product_type: string | null }[]).filter((p) => p.product_type !== "bundle").map((p) => p.id));
  const productIds = values.product_ids.filter((pid) => usable.has(pid));
  if (productIds.length !== values.product_ids.length) {
    return { success: false, error: "Some products are not available. Remove them and try again." };
  }

  let existing: SetRow | null = null;
  if (id) {
    const { data, error } = await supabaseAdmin.from("store_together_sets").select("*").eq("id", id).eq("store_id", storeId).maybeSingle();
    if (error) return { success: false, error: error.message };
    if (!data) return { success: false, error: "That set was not found." };
    existing = data as SetRow;
  } else {
    const { count } = await supabaseAdmin.from("store_together_sets").select("id", { count: "exact", head: true }).eq("store_id", storeId);
    if ((count ?? 0) >= TOGETHER_MAX_SETS) {
      return { success: false, error: `You can have up to ${TOGETHER_MAX_SETS} sets.` };
    }
  }

  // A new set, or one being switched on, takes a coupon slot of the plan.
  const takesASlot = !existing || (!existing.is_active && values.is_active) || !existing.coupon_id;
  if (values.is_active && takesASlot) {
    const limitError = await couponLimitError(storeId);
    if (limitError) return { success: false, error: limitError };
  }

  const coupon = await syncCoupon(storeId, existing?.coupon_id ?? null, {
    name: values.name,
    product_ids: productIds,
    discount_type: values.discount_type,
    discount_value: values.discount_value,
    min_items: values.min_items,
    is_active: values.is_active,
  });
  if (!coupon.ok) return { success: false, error: coupon.error };

  const row = {
    name: values.name,
    product_ids: productIds,
    discount_type: values.discount_type,
    discount_value: values.discount_value,
    min_items: values.min_items,
    is_active: values.is_active,
    coupon_id: coupon.couponId,
    updated_at: new Date().toISOString(),
  };

  if (existing) {
    const { error } = await supabaseAdmin.from("store_together_sets").update(row).eq("id", existing.id).eq("store_id", storeId);
    if (error) return { success: false, error: error.message };
    return { success: true };
  }

  const { data: last } = await supabaseAdmin
    .from("store_together_sets")
    .select("sort_order")
    .eq("store_id", storeId)
    .order("sort_order", { ascending: false })
    .limit(1)
    .maybeSingle();
  const { error } = await supabaseAdmin
    .from("store_together_sets")
    .insert({ ...row, store_id: storeId, sort_order: ((last?.sort_order as number | undefined) ?? -1) + 1 });
  if (error) return { success: false, error: error.message };
  return { success: true };
}

/** Switches a set on or off; its coupon follows. */
export async function setTogetherSetActive(id: string, active: boolean): Promise<Result> {
  const storeResult = await getAuthorizedStoreId("coupons.edit");
  if (!storeResult.ok) return { success: false, error: storeResult.error };
  const storeId = storeResult.storeId;

  const { data, error } = await supabaseAdmin.from("store_together_sets").select("*").eq("id", id).eq("store_id", storeId).maybeSingle();
  if (error) return { success: false, error: error.message };
  if (!data) return { success: false, error: "That set was not found." };
  const set = toSet(data as SetRow);

  if (active && !set.is_active) {
    const limitError = await couponLimitError(storeId);
    if (limitError) return { success: false, error: limitError };
  }

  const coupon = await syncCoupon(storeId, set.coupon_id, { ...set, is_active: active });
  if (!coupon.ok) return { success: false, error: coupon.error };

  const { error: updateError } = await supabaseAdmin
    .from("store_together_sets")
    .update({ is_active: active, coupon_id: coupon.couponId, updated_at: new Date().toISOString() })
    .eq("id", id)
    .eq("store_id", storeId);
  if (updateError) return { success: false, error: updateError.message };
  return { success: true };
}

/** Deletes a set. Its coupon is switched off, not deleted: orders that used it keep pointing at it. */
export async function deleteTogetherSet(id: string): Promise<Result> {
  const storeResult = await getAuthorizedStoreId("coupons.delete");
  if (!storeResult.ok) return { success: false, error: storeResult.error };
  const storeId = storeResult.storeId;

  const { data, error } = await supabaseAdmin.from("store_together_sets").select("coupon_id").eq("id", id).eq("store_id", storeId).maybeSingle();
  if (error) return { success: false, error: error.message };
  if (!data) return { success: true };

  if (data.coupon_id) {
    const { error: couponError } = await supabaseAdmin
      .from("coupons")
      .update({ is_active: false, updated_at: new Date().toISOString() })
      .eq("id", data.coupon_id as string)
      .eq("store_id", storeId);
    if (couponError) return { success: false, error: couponError.message };
  }

  const { error: deleteError } = await supabaseAdmin.from("store_together_sets").delete().eq("id", id).eq("store_id", storeId);
  if (deleteError) return { success: false, error: deleteError.message };
  return { success: true };
}

/** Active, non-bundle products of the caller's store matching `query`, for the set form's picker. Only ones with a picture. */
export async function searchTogetherProducts(query: string): Promise<HomeRingProduct[]> {
  const storeResult = await getAuthorizedStoreId("coupons.view");
  if (!storeResult.ok) return [];

  // `%` and `_` are LIKE wildcards; the owner typed a name, not a pattern.
  const term = query.trim().replace(/[%_\\]/g, (c) => `\\${c}`);
  let request = supabaseAdmin
    .from("products")
    .select("id, name, base_price, discounted_price, product_images(image_url, is_primary)")
    .eq("store_id", storeResult.storeId)
    .eq("status", "active")
    .neq("product_type", "bundle")
    .order("created_at", { ascending: false })
    .limit(30);
  if (term) request = request.ilike("name", `%${term}%`);

  const { data, error } = await request;
  if (error || !data) return [];
  return (data as unknown as ProductRow[]).map(toProduct).filter((p) => p.image_url !== null);
}
