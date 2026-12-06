import { supabase } from "@/lib/supabase";
import { calculateVendorCurrentDue } from "./calculateVendorDue";
import { loadInvoicedOrders, loadReturnedItems } from "./loadVendorDueSources";
import type { VendorListSummary } from "@/lib/types/vendor/type";

// Batched version of getVendorDashboardStats for a page of vendor rows —
// one round trip per source table (regardless of how many vendor ids are
// passed) instead of N*4, so the vendors list can show due/stock at a
// glance without a query storm.
export async function getVendorsSummaryByIds(
  vendorIds: string[],
): Promise<Map<string, VendorListSummary>> {
  const summary = new Map<string, VendorListSummary>();
  if (vendorIds.length === 0) return summary;

  const [stockRes, paymentsRes, orders, returns] = await Promise.all([
    supabase
      .from("vendor_stock")
      .select("vendor_id, quantity_available, last_vendor_tp")
      .in("vendor_id", vendorIds),
    supabase
      .from("vendor_payments")
      .select("vendor_id, amount, payment_date")
      .in("vendor_id", vendorIds)
      .order("payment_date", { ascending: false }),
    loadInvoicedOrders({ vendorIds }).catch((error: unknown) => {
      console.error("Error fetching vendor invoices summary:", error);
      return [];
    }),
    loadReturnedItems({ vendorIds }).catch((error: unknown) => {
      console.error("Error fetching vendor returns summary:", error);
      return [];
    }),
  ]);

  if (stockRes.error) console.error("Error fetching vendor stock summary:", stockRes.error.message);
  if (paymentsRes.error) console.error("Error fetching vendor payments summary:", paymentsRes.error.message);

  const stockQtyByVendor = new Map<string, number>();
  const stockValueByVendor = new Map<string, number>();
  for (const row of stockRes.data ?? []) {
    stockQtyByVendor.set(row.vendor_id, (stockQtyByVendor.get(row.vendor_id) ?? 0) + row.quantity_available);
    stockValueByVendor.set(
      row.vendor_id,
      (stockValueByVendor.get(row.vendor_id) ?? 0) + row.quantity_available * Number(row.last_vendor_tp ?? 0),
    );
  }

  const paidByVendor = new Map<string, number>();
  const lastPaymentByVendor = new Map<string, string>();
  for (const row of paymentsRes.data ?? []) {
    paidByVendor.set(row.vendor_id, (paidByVendor.get(row.vendor_id) ?? 0) + Number(row.amount));
    // Rows arrive newest-first, so the first one seen per vendor is the latest.
    if (!lastPaymentByVendor.has(row.vendor_id)) lastPaymentByVendor.set(row.vendor_id, row.payment_date);
  }

  const invoicedByVendor = new Map<string, number>();
  for (const row of orders) {
    invoicedByVendor.set(row.vendor_id, (invoicedByVendor.get(row.vendor_id) ?? 0) + Number(row.grand_total ?? 0));
  }

  const returnedByVendor = new Map<string, number>();
  for (const row of returns) {
    returnedByVendor.set(
      row.vendor_id,
      (returnedByVendor.get(row.vendor_id) ?? 0) + row.returned_quantity * row.unit_price,
    );
  }

  for (const vendorId of vendorIds) {
    summary.set(vendorId, {
      vendor_id: vendorId,
      stock_quantity: stockQtyByVendor.get(vendorId) ?? 0,
      stock_value: stockValueByVendor.get(vendorId) ?? 0,
      current_due: calculateVendorCurrentDue({
        invoicedTotal: invoicedByVendor.get(vendorId) ?? 0,
        returnedValue: returnedByVendor.get(vendorId) ?? 0,
        totalPaid: paidByVendor.get(vendorId) ?? 0,
      }),
      last_payment_date: lastPaymentByVendor.get(vendorId) ?? null,
    });
  }

  return summary;
}
