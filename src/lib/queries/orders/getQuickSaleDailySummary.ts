import { supabase } from "@/lib/supabase";
import { EXCHANGE_CREDIT_METHOD } from "@/lib/utils/exchange";
import { OrderStatus, PaymentMethod, PaymentStatus } from "@/lib/types/enums";
import { computeOrderBalances } from "@/lib/queries/customers/customerDueMath";
import { getCodCashSettledForDate, getCodMarkedPaidCashForDate, getCodOtherSettledForDate } from "@/lib/queries/orders/codSettlements";
import { loadPaymentSplits } from "@/lib/queries/orders/loadPaymentSplits";
import { shareByMethod } from "@/lib/utils/paymentSplit";

/** One product line of a sale, with what it cost (TP) so the register can show profit per line. */
export interface RegisterLine {
  /** The order line's id. */
  id: string;
  productName: string;
  variantLabel: string | null;
  quantity: number;
  /** Selling rate per unit before any order-level discount. */
  unitPrice: number;
  /** Cost (TP) per unit; null when the product has no TP, so it is flagged rather than counted as 0. */
  unitCost: number | null;
}

export interface QuickSaleDailyOrderRow {
  id: string;
  order_number: string;
  created_at: string;
  customer_name: string;
  customer_phone: string;
  payment_method: string | null;
  /** A split-payment sale's parts (raw orders.payment_split); null for every other order. */
  payment_split: unknown;
  payment_status: PaymentStatus;
  status: OrderStatus;
  total_amount: number;
  due_remaining: number;
  /** Product lines; null when they could not be loaded. */
  lines: RegisterLine[] | null;
}

export interface QuickSaleDailySummary {
  transactionCount: number;
  /** SUM(subtotal - discount_amount + additional_charges) for the day's orders — what went out the door, whether or not it's all been collected yet. Same "net product revenue" definition as the Sales Report (excludes shipping_fee and tax_amount, both pass-through, not earned revenue) — previously this summed the raw total_amount instead, so Gross Sales here and Total Sales on the Sales Report could show two different numbers for the identical day. */
  grossSales: number;
  /** What actually came in today, by payment method — see the function doc for how due sales fold in without double-counting. */
  collectedByMethod: Record<string, number>;
  /** Still owed from today's own due sales, right now (a same-day partial collection is already netted out). */
  dueOutstanding: number;
  /** Money taken today for earlier sales (old dues), any method. Money paid on today's own sales is not included. */
  dueCollectedToday: number;
  /** COD cash a courier actually handed over today, from settlements recorded against this date — see codSettlements.ts. Independent of when the covered orders were originally sold. */
  codCashSettled: number;
  /** COD a courier paid out today into mobile banking or the bank (by method): shown with what was collected, but not drawer cash. */
  codOtherSettled: Record<string, number>;
  /** What the items sold today cost (cost price at sale, else variant/product TP) — only lines that have a TP. Null when it couldn't be loaded, so profit isn't shown as if cost were 0. */
  costOfGoods: number | null;
  /** Σ unit price × quantity before discounts, for the whole day. */
  listSales: number;
  /** Σ order discounts for the day. */
  discountTotal: number;
  /** Σ additional charges for the day. */
  additionalTotal: number;
  /** Lines sold with no TP anywhere; their sales are left out of profit, not counted as free. */
  missingTpLines: number;
  /** Selling value (before discount) of those lines. */
  missingTpSales: number;
  orders: QuickSaleDailyOrderRow[];
}

const EMPTY: QuickSaleDailySummary = {
  transactionCount: 0,
  grossSales: 0,
  collectedByMethod: {},
  dueOutstanding: 0,
  dueCollectedToday: 0,
  codCashSettled: 0,
  codOtherSettled: {},
  costOfGoods: 0,
  listSales: 0,
  discountTotal: 0,
  additionalTotal: 0,
  missingTpLines: 0,
  missingTpSales: 0,
  orders: [],
};

/**
 * One day's cash-register summary — gross sales, what actually came in by
 * payment method, and what's still owed from today's due sales. Cancelled
 * sales are excluded (no goods left, no money should have moved).
 *
 * Covers every channel, not just Quick Sale/POS: an online order can also
 * be paid in cash and physically land in the same drawer (e.g. picked up
 * in-store), and there's no reliable way to tell that apart from a courier
 * order whose cash the courier holds instead — so this counts every order
 * regardless of channel, same as the store's own reconciliation process
 * does. The "collected by payment method" breakdown below is what actually
 * answers "how much cash should be in the drawer," not the channel.
 *
 * "Collected by method" folds customer_payments in too, not just
 * payment_status='paid' orders — a due sale's "amount received now" only
 * ever lives in customer_payments (see recordCustomerPayment.ts), and a
 * due order from *any* day that gets paid down today puts real cash in
 * today's drawer regardless of when the original sale happened. The one
 * case that would double-count — a due sale toggled on but paid in full
 * immediately, which both counts its total_amount directly (payment_status
 * ends up 'paid') and gets a customer_payments row — is excluded from the
 * fold-in via `paidOrderIds`.
 */
export async function getQuickSaleDailySummary(
  storeId: string,
  dateStr: string, // YYYY-MM-DD, Asia/Dhaka
  /** Stores with branches: one branch's drawer — its orders, the payments it took and its COD payouts. */
  branchId?: string | null,
): Promise<QuickSaleDailySummary> {
  if (!storeId) return EMPTY;

  let ordersQuery = supabase
    .from("orders")
    .select(
      "id, order_number, created_at, total_amount, subtotal, discount_amount, additional_charges, payment_method, payment_status, status, shipping_address, cod_settlement_id",
    )
    .eq("store_id", storeId)
    .neq("status", OrderStatus.CANCELLED)
    .neq("status", OrderStatus.RETURNED)
    .eq("order_date", dateStr);
  let paymentsQuery = supabase
    .from("customer_payments")
    .select("order_id, amount, payment_method")
    .eq("store_id", storeId)
    .eq("payment_date", dateStr);
  if (branchId) {
    ordersQuery = ordersQuery.eq("branch_id", branchId);
    paymentsQuery = paymentsQuery.eq("branch_id", branchId);
  }

  // Filters on order_date (when the sale actually happened — a plain date,
  // independently settable from created_at, see getCustomerOrderHistory.ts),
  // not created_at (when the row was written). A Quick Sale entered for an
  // earlier transaction, or an order edited after the fact, keeps its own
  // order_date — filtering by created_at would silently drop it from (or
  // wrongly add it to) the day it actually belongs to for cash reconciliation.
  // Still sorted by created_at for a sensible within-day sequence, since
  // order_date alone has no time-of-day to order by.
  const [ordersRes, paymentsRes, settledCash, markedPaidCash, codOtherSettled] = await Promise.all([
    ordersQuery.order("created_at", { ascending: true }),
    paymentsQuery,
    // A settlement can land on a day with no Quick Sale/order activity of
    // its own (e.g. a courier payout day with nothing newly sold), so this
    // is fetched unconditionally rather than folded into the early-return
    // guard below.
    getCodCashSettledForDate(storeId, dateStr, branchId),
    // A COD order marked Paid directly (no settlement) has its cash arrive
    // the day it was marked, so it lands in the same COD figure.
    getCodMarkedPaidCashForDate(storeId, dateStr, branchId),
    getCodOtherSettledForDate(storeId, dateStr, branchId),
  ]);
  const codCashSettled = settledCash + markedPaidCash;

  const orders = ordersRes.data ?? [];
  const payments = paymentsRes.data ?? [];
  if (
    orders.length === 0 &&
    payments.length === 0 &&
    codCashSettled === 0 &&
    Object.keys(codOtherSettled).length === 0
  ) {
    return EMPTY;
  }

  // COD orders are left out of the per-order "collected" fold-in below (and
  // out of paidOrderIds): their cash reaches the store on the courier's
  // settlement date and is shown as its own COD figure (codCashSettled), not
  // on the order's date under a "cod" method — otherwise a settled order
  // would appear as collected twice, on two different days.
  // An order a settlement has paid keeps counting as COD here even though its method now says how the
  // courier paid: its money is the settlement's, on the settlement's date.
  const isCod = (o: { payment_method: string | null; cod_settlement_id?: string | null }) =>
    o.payment_method === PaymentMethod.COD || !!o.cod_settlement_id;

  // Orders a due credit touched: their money is what their ledger entries say, not their total.
  const creditedOrderIds = new Set(
    payments.filter((p) => p.payment_method === EXCHANGE_CREDIT_METHOD && p.order_id).map((p) => p.order_id),
  );
  const paidOrderIds = new Set(
    orders
      .filter((o) => o.payment_status === PaymentStatus.PAID && !isCod(o) && !creditedOrderIds.has(o.id))
      .map((o) => o.id),
  );

  // A split sale's money is shared out over the methods it was paid by.
  const splits = await loadPaymentSplits(storeId, orders);

  const collectedByMethod: Record<string, number> = {};
  const addCollected = (method: string | null, amount: number) => {
    // Card is part of Bank: one balance.
    const key = method === PaymentMethod.CARD ? PaymentMethod.BANK_TRANSFER : method || "unknown";
    collectedByMethod[key] = (collectedByMethod[key] ?? 0) + amount;
  };

  let grossSales = 0;
  let discountTotal = 0;
  let additionalTotal = 0;
  for (const order of orders) {
    const total = Number(order.total_amount) || 0;
    // Same net-revenue definition as getSalesReport.ts — excludes
    // shipping_fee and tax_amount, both pass-through rather than earned
    // sales. "Collected by method" below still uses the real total (`total`,
    // not `netRevenue`) since that has to reconcile against actual cash
    // changing hands, shipping fee included.
    const netRevenue =
      (Number(order.subtotal) || 0) -
      (Number(order.discount_amount) || 0) +
      (Number(order.additional_charges) || 0);
    grossSales += netRevenue;
    discountTotal += Number(order.discount_amount) || 0;
    additionalTotal += Number(order.additional_charges) || 0;
    if (paidOrderIds.has(order.id)) {
      for (const share of shareByMethod(order.payment_method, splits.get(order.id), total)) {
        addCollected(share.method, share.amount);
      }
    }
  }

  const linesByOrder = await getOrderLines(orders.map((o) => o.id));
  let listSales = 0;
  let costOfGoods: number | null = linesByOrder ? 0 : null;
  let missingTpLines = 0;
  let missingTpSales = 0;
  if (linesByOrder) {
    for (const lines of linesByOrder.values()) {
      for (const line of lines) {
        const value = line.unitPrice * line.quantity;
        listSales += value;
        if (line.unitCost == null) {
          missingTpLines += 1;
          missingTpSales += value;
        } else {
          costOfGoods = (costOfGoods ?? 0) + line.unitCost * line.quantity;
        }
      }
    }
  }

  // "Due collected" is money for earlier sales only. What a customer pays against today's own sale (a part
  // payment at the counter, an online advance) belongs to that sale, not to old dues.
  const todaysOrderIds = new Set(orders.map((o) => o.id));
  let dueCollectedToday = 0;
  for (const payment of payments) {
    // Not money: a returned item's value moved onto an old due.
    if (payment.payment_method === EXCHANGE_CREDIT_METHOD) continue;
    const amount = Number(payment.amount) || 0;
    if (!payment.order_id || !todaysOrderIds.has(payment.order_id)) dueCollectedToday += amount;
    // Already folded in above via total_amount — see the function doc.
    if (payment.order_id && paidOrderIds.has(payment.order_id)) continue;
    addCollected(payment.payment_method, amount);
  }

  // due_remaining for today's own not-yet-fully-paid sales, via the same
  // waterfall every other due balance in the app uses (customerDueMath.ts)
  // — `orders` is already oldest-first from the query above, as that math
  // requires.
  const dueOrders = orders.filter((o) => o.payment_status !== PaymentStatus.PAID);
  const dueOrderIds = new Set(dueOrders.map((o) => o.id));
  const balances = computeOrderBalances(
    dueOrders.map((o) => ({ id: o.id, total_amount: Number(o.total_amount) })),
    payments
      .filter((p) => p.order_id && dueOrderIds.has(p.order_id))
      .map((p) => ({ order_id: p.order_id, amount: Number(p.amount) })),
  );
  const dueRemainingByOrderId = new Map(balances.map((b) => [b.order_id, b.due_remaining]));
  const dueOutstanding = balances.reduce((sum, b) => sum + Math.max(0, b.due_remaining), 0);

  const rows: QuickSaleDailyOrderRow[] = orders.map((order) => ({
    id: order.id,
    order_number: order.order_number,
    created_at: order.created_at,
    customer_name: order.shipping_address?.customer_name || "Walk-in Customer",
    customer_phone: order.shipping_address?.phone || "",
    payment_method: order.payment_method,
    payment_split: splits.get(order.id) ?? null,
    payment_status: order.payment_status as PaymentStatus,
    status: order.status as OrderStatus,
    total_amount: Number(order.total_amount) || 0,
    due_remaining: Math.max(0, dueRemainingByOrderId.get(order.id) ?? 0),
    lines: linesByOrder ? (linesByOrder.get(order.id) ?? []) : null,
  }));

  return {
    transactionCount: orders.length,
    grossSales,
    collectedByMethod,
    dueOutstanding,
    dueCollectedToday,
    codCashSettled,
    codOtherSettled,
    costOfGoods,
    listSales,
    discountTotal,
    additionalTotal,
    missingTpLines,
    missingTpSales,
    orders: rows,
  };
}

/** Readable "Size: L, Colour: Red" from an order line's variant_details. */
function variantLabel(details: unknown): string | null {
  if (!details || typeof details !== "object" || Array.isArray(details)) return null;
  const parts = Object.entries(details as Record<string, unknown>)
    .filter(([, v]) => typeof v === "string" || typeof v === "number")
    .map(([k, v]) => `${k}: ${v}`);
  return parts.length > 0 ? parts.join(", ") : null;
}

/**
 * Every line of these orders with its cost: the cost saved on the order line,
 * else the variant's, else the product's trade price. A line with no TP at all
 * gets unitCost null so it is flagged instead of being counted as zero cost.
 * Null when the lines couldn't be loaded.
 */
async function getOrderLines(orderIds: string[]): Promise<Map<string, RegisterLine[]> | null> {
  const byOrder = new Map<string, RegisterLine[]>();
  if (orderIds.length === 0) return byOrder;

  type LineRow = {
    id: string;
    /** Set on the items inside a bundle; they point at the bundle's own line. */
    parent_order_item_id: string | null;
    order_id: string | null;
    product_name: string;
    variant_details: unknown;
    quantity: number | null;
    unit_price: number | null;
    cost_price: number | null;
    product_variants: { tp_price: number | null } | { tp_price: number | null }[] | null;
    products: { tp_price: number | null } | { tp_price: number | null }[] | null;
  };
  const tp = (rel: LineRow["products"]) =>
    Number((Array.isArray(rel) ? rel[0]?.tp_price : rel?.tp_price) ?? 0) || 0;

  const chunk = 200;
  for (let i = 0; i < orderIds.length; i += chunk) {
    const { data, error } = await supabase
      .from("order_items")
      .select(
        "id, parent_order_item_id, order_id, product_name, variant_details, quantity, unit_price, cost_price, product_variants(tp_price), products(tp_price)",
      )
      .in("order_id", orderIds.slice(i, i + chunk));
    if (error) {
      console.error("Failed to load order lines:", error.message);
      return null;
    }
    const rows = (data ?? []) as unknown as LineRow[];
    const costOf = (row: LineRow) => {
      const saved = Number(row.cost_price) || 0;
      const cost = saved > 0 ? saved : tp(row.product_variants) || tp(row.products);
      return cost > 0 ? cost : null;
    };
    const partsByHeader = new Map<string, LineRow[]>();
    for (const row of rows) {
      if (!row.parent_order_item_id) continue;
      const parts = partsByHeader.get(row.parent_order_item_id);
      if (parts) parts.push(row);
      else partsByHeader.set(row.parent_order_item_id, [row]);
    }
    for (const row of rows) {
      // A bundle's items are shown inside the bundle's line, which carries the price.
      if (!row.order_id || row.parent_order_item_id) continue;
      const quantity = Number(row.quantity) || 0;
      const parts = partsByHeader.get(row.id);
      let unitCost = costOf(row);
      let label = variantLabel(row.variant_details);
      if (parts) {
        // A bundle costs what its items cost. If any item has no TP the whole line is flagged.
        const complete = quantity > 0 && parts.every((p) => costOf(p) !== null);
        unitCost = complete ? parts.reduce((sum, p) => sum + (costOf(p) ?? 0) * (Number(p.quantity) || 0), 0) / quantity : null;
        label = parts
          .map((p) => `${p.product_name} ×${Number(p.quantity) || 0}${costOf(p) === null ? " (no TP)" : ""}`)
          .join(" + ");
      }
      const line: RegisterLine = {
        id: row.id,
        productName: row.product_name,
        variantLabel: label,
        quantity,
        unitPrice: Number(row.unit_price) || 0,
        unitCost,
      };
      const list = byOrder.get(row.order_id);
      if (list) list.push(line);
      else byOrder.set(row.order_id, [line]);
    }
  }
  return byOrder;
}
