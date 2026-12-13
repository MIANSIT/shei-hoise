"use server";

import { supabaseAdmin } from "@/lib/supabase/admin";
import { BRANCH_SCOPE_ERROR, canUseBranch, getAuthorizedStoreId } from "@/lib/permissions/server";
import type { BranchActionResult, TransferMemo, TransferMemoBranch, TransferStatus } from "./types";

interface MemoRow {
  transfer_number: string;
  from_branch_id: string;
  to_branch_id: string;
  status: TransferStatus;
  note: string | null;
  created_at: string;
  sent_at: string | null;
  branch_stock_transfer_items: { product_name: string | null; variant_name: string | null; quantity: number; received_at: string | null; sent_quantity?: number | null }[];
}

/**
 * Everything the printed transfer memo shows: the shop, both branches and the products.
 * Needs the transfers view permission and one of the two branches.
 * @returns the memo, or why it could not be read (a cancelled transfer has none)
 */
export async function getTransferMemo(transferId: string): Promise<BranchActionResult<TransferMemo>> {
  try {
    const auth = await getAuthorizedStoreId("transfers.view");
    if (!auth.ok) return auth;

    const { data, error } = await supabaseAdmin
      .from("branch_stock_transfers")
      .select("transfer_number, from_branch_id, to_branch_id, status, note, created_at, sent_at, branch_stock_transfer_items (*)")
      .eq("id", transferId)
      .eq("store_id", auth.storeId)
      .maybeSingle();
    if (error) {
      console.error("getTransferMemo failed:", error.message);
      return { ok: false, error: "Could not load the transfer." };
    }
    const row = data as unknown as MemoRow | null;
    if (!row) return { ok: false, error: "Transfer not found" };
    if (!canUseBranch(auth.actor, row.from_branch_id) && !canUseBranch(auth.actor, row.to_branch_id)) {
      return { ok: false, error: BRANCH_SCOPE_ERROR };
    }
    if (row.status === "cancelled") return { ok: false, error: "A cancelled transfer has no memo." };

    const [{ data: store }, { data: branches }] = await Promise.all([
      supabaseAdmin.from("stores").select("store_name, business_address, contact_phone").eq("id", auth.storeId).maybeSingle(),
      supabaseAdmin.from("store_branches").select("id, name, address, phone").eq("store_id", auth.storeId).in("id", [row.from_branch_id, row.to_branch_id]),
    ]);
    const s = store as { store_name: string; business_address: string | null; contact_phone: string | null } | null;
    const branch = (id: string): TransferMemoBranch => {
      const found = ((branches ?? []) as (TransferMemoBranch & { id: string })[]).find((b) => b.id === id);
      return { name: found?.name ?? "—", address: found?.address ?? null, phone: found?.phone ?? null };
    };

    return {
      ok: true,
      data: {
        number: row.transfer_number,
        status: row.status,
        createdAt: row.created_at,
        sentAt: row.sent_at,
        note: row.note,
        store: { name: s?.store_name ?? "Store", address: s?.business_address ?? null, phone: s?.contact_phone ?? null },
        from: branch(row.from_branch_id),
        to: branch(row.to_branch_id),
        items: row.branch_stock_transfer_items
          .map((i) => ({
            name: i.variant_name ? `${i.product_name ?? ""} · ${i.variant_name}` : (i.product_name ?? ""),
            quantity: i.sent_quantity ?? i.quantity,
            receivedQuantity: i.received_at ? i.quantity : null,
            receivedAt: i.received_at,
          }))
          .sort((a, b) => a.name.localeCompare(b.name)),
      },
    };
  } catch (err) {
    console.error("getTransferMemo failed:", err);
    return { ok: false, error: "Could not load the transfer." };
  }
}
