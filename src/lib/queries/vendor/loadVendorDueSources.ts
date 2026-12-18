import { supabase } from "@/lib/supabase";
import { fetchAllPaged } from "@/lib/queries/utils/fetchAllPaged";

/** Which vendors' figures to load: a list of vendors, or every vendor of a store. */
export type VendorDueScope = { vendorIds: string[] } | { storeId: string };

export interface InvoicedOrderRow {
  vendor_id: string;
  /** Null for stores without branches (or before the branches migration). */
  branch_id: string | null;
  grand_total: number;
}

export interface ReturnedItemRow {
  vendor_id: string;
  branch_id: string | null;
  returned_quantity: number;
  unit_price: number;
}

/** Sum of confirmed invoice totals (goods − discount + delivery) as plain numbers. */
export function sumInvoiced(rows: readonly InvoicedOrderRow[]): number {
  return rows.reduce((sum, r) => sum + Number(r.grand_total ?? 0), 0);
}

/** Value of goods handed back, each line at the price recorded on the return. */
export function sumReturned(rows: readonly ReturnedItemRow[]): number {
  return rows.reduce((sum, r) => sum + Number(r.returned_quantity ?? 0) * Number(r.unit_price ?? 0), 0);
}

/**
 * Every confirmed vendor invoice in scope. Paged: one request stops at 1,000 rows
 * and would silently under-count a busy store's dues.
 */
export async function loadInvoicedOrders(scope: VendorDueScope): Promise<InvoicedOrderRow[]> {
  const build = (columns: string) => (from: number, to: number) => {
    const query = supabase.from("vendor_orders").select(columns).eq("status", "confirmed");
    const scoped = "vendorIds" in scope ? query.in("vendor_id", scope.vendorIds) : query.eq("store_id", scope.storeId);
    return scoped.order("id").range(from, to) as unknown as PromiseLike<{
      data: InvoicedOrderRow[] | null;
      error: { message: string } | null;
    }>;
  };

  try {
    return await fetchAllPaged<InvoicedOrderRow>(build("vendor_id, branch_id, grand_total"));
  } catch {
    // Before the branches migration there is no branch_id column.
    const rows = await fetchAllPaged<InvoicedOrderRow>(build("vendor_id, grand_total"));
    return rows.map((r) => ({ ...r, branch_id: null }));
  }
}

/** Every returned line (unsold returns and returns after sale) in scope. Paged for the same reason. */
export async function loadReturnedItems(scope: VendorDueScope): Promise<ReturnedItemRow[]> {
  type Raw = {
    returned_quantity: number;
    unit_price: number;
    settlement: { vendor_id: string; branch_id?: string | null } | { vendor_id: string; branch_id?: string | null }[] | null;
  };

  const build = (settlementColumns: string) => (from: number, to: number) => {
    const query = supabase
      .from("vendor_settlement_items")
      .select(`returned_quantity, unit_price, settlement:vendor_settlements!inner(${settlementColumns})`);
    const scoped =
      "vendorIds" in scope
        ? query.in("settlement.vendor_id", scope.vendorIds)
        : query.eq("settlement.store_id", scope.storeId);
    return scoped.order("id").range(from, to) as unknown as PromiseLike<{
      data: Raw[] | null;
      error: { message: string } | null;
    }>;
  };

  let rows: Raw[];
  try {
    rows = await fetchAllPaged<Raw>(build("vendor_id, store_id, branch_id"));
  } catch {
    rows = await fetchAllPaged<Raw>(build("vendor_id, store_id"));
  }

  return rows.flatMap((r) => {
    const settlement = Array.isArray(r.settlement) ? r.settlement[0] : r.settlement;
    if (!settlement) return [];
    return [
      {
        vendor_id: settlement.vendor_id,
        branch_id: settlement.branch_id ?? null,
        returned_quantity: Number(r.returned_quantity),
        unit_price: Number(r.unit_price),
      },
    ];
  });
}
