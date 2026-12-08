"use server";

import { supabaseAdmin } from "@/lib/supabase/admin";
import { authorizeForStore, BRANCH_SCOPE_ERROR, canUseBranch } from "@/lib/permissions/server";
import type { SupplierReturnMemo, SupplierReturnSummary } from "./supplierReturnTypes";

/** A return shows what the supplier is credited, so it is the same permission as the supplier ledger. */
const PERMISSION = "stock.supplier_money";

interface ReturnRow {
  id: string;
  branch_id: string | null;
  supplier_id: string;
  return_no: number;
  return_date: string;
  total: number;
  note: string | null;
  supplier_return_items: { product_name: string; variant_name: string | null; quantity: number; unit_credit: number; position: number }[];
}

/**
 * The latest returns to suppliers, newest first.
 * @param branchId stores with branches: only that branch's returns; null = every branch the caller may use
 * @returns the returns, or an empty list when not allowed or when they cannot be read
 */
export async function getSupplierReturns(storeId: string, branchId?: string | null): Promise<SupplierReturnSummary[]> {
  try {
    const auth = await authorizeForStore(storeId, PERMISSION);
    if (!auth.ok) return [];

    let query = supabaseAdmin
      .from("supplier_returns")
      .select("id, branch_id, supplier_id, return_no, return_date, total, supplier_return_items(quantity)")
      .eq("store_id", storeId)
      .order("return_no", { ascending: false })
      .limit(100);
    if (branchId) query = query.eq("branch_id", branchId);
    const { data, error } = await query;
    if (error) throw new Error(error.message);

    const rows = ((data ?? []) as unknown as ReturnRow[]).filter((r) => !r.branch_id || canUseBranch(auth.actor, r.branch_id));
    if (rows.length === 0) return [];

    const [{ data: suppliers }, { data: credits, error: creditError }] = await Promise.all([
      supabaseAdmin.from("suppliers").select("id, name").eq("store_id", storeId),
      supabaseAdmin
        .from("supplier_ledger")
        .select("supplier_return_id")
        .eq("store_id", storeId)
        .in("supplier_return_id", rows.map((r) => r.id)),
    ]);
    if (creditError) throw new Error(creditError.message);
    const names = new Map(((suppliers ?? []) as { id: string; name: string }[]).map((s) => [s.id, s.name]));
    const credited = new Set(((credits ?? []) as { supplier_return_id: string }[]).map((c) => c.supplier_return_id));

    return rows.map((r) => ({
      id: r.id,
      returnNo: r.return_no,
      date: r.return_date,
      supplierName: names.get(r.supplier_id) ?? "—",
      units: r.supplier_return_items.reduce((sum, i) => sum + i.quantity, 0),
      total: Number(r.total),
      creditRemoved: !credited.has(r.id),
    }));
  } catch (error) {
    console.error("getSupplierReturns failed:", error);
    return [];
  }
}

/**
 * Everything the printed Return Memo shows: shop, branch, supplier and the products.
 * @returns the memo, or why it could not be read
 */
export async function getSupplierReturnMemo(
  storeId: string,
  returnId: string,
): Promise<{ success: true; memo: SupplierReturnMemo } | { success: false; error: string }> {
  try {
    const auth = await authorizeForStore(storeId, PERMISSION);
    if (!auth.ok) return { success: false, error: auth.error };

    const { data, error } = await supabaseAdmin
      .from("supplier_returns")
      .select("id, branch_id, supplier_id, return_no, return_date, total, note, supplier_return_items(product_name, variant_name, quantity, unit_credit, position)")
      .eq("id", returnId)
      .eq("store_id", storeId)
      .maybeSingle();
    if (error) return { success: false, error: error.message };
    const row = data as unknown as ReturnRow | null;
    if (!row) return { success: false, error: "Return not found" };
    if (row.branch_id && !canUseBranch(auth.actor, row.branch_id)) return { success: false, error: BRANCH_SCOPE_ERROR };

    const [{ data: store }, { data: supplier }, { data: branch }] = await Promise.all([
      supabaseAdmin.from("stores").select("store_name, business_address, contact_phone").eq("id", storeId).maybeSingle(),
      supabaseAdmin.from("suppliers").select("name, phone, address").eq("id", row.supplier_id).eq("store_id", storeId).maybeSingle(),
      row.branch_id
        ? supabaseAdmin.from("store_branches").select("name, address, phone").eq("id", row.branch_id).eq("store_id", storeId).maybeSingle()
        : Promise.resolve({ data: null }),
    ]);
    const s = store as { store_name: string; business_address: string | null; contact_phone: string | null } | null;
    const sup = supplier as { name: string; phone: string | null; address: string | null } | null;

    return {
      success: true,
      memo: {
        returnNo: row.return_no,
        date: row.return_date,
        note: row.note,
        total: Number(row.total),
        store: { name: s?.store_name ?? "Store", address: s?.business_address ?? null, phone: s?.contact_phone ?? null },
        branch: (branch as { name: string; address: string | null; phone: string | null } | null) ?? null,
        supplier: { name: sup?.name ?? "—", phone: sup?.phone ?? null, address: sup?.address ?? null },
        items: [...row.supplier_return_items]
          .sort((a, b) => a.position - b.position)
          .map((i) => ({
            name: i.variant_name ? `${i.product_name} · ${i.variant_name}` : i.product_name,
            quantity: i.quantity,
            unitCredit: Number(i.unit_credit),
          })),
      },
    };
  } catch (error) {
    console.error("getSupplierReturnMemo failed:", error);
    return { success: false, error: error instanceof Error ? error.message : "Failed to load the return" };
  }
}
