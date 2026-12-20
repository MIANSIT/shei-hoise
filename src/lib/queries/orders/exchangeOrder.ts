"use server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import {
  authorizeForStore,
  BRANCH_SCOPE_ERROR,
  can,
  canUseBranch,
  checkDiscountLimit,
  logActivity,
  permissionDeniedMessage,
} from "@/lib/permissions/server";
import { evaluateAutoMembership } from "@/lib/queries/membership/memberAutoAssign";
import { getEffectivePrice } from "@/lib/utils/getEffectivePrice";
import { getOrCreateCustomerByPhone } from "@/lib/queries/customers/getOrCreateCustomerByPhone";
import {
  EXCHANGE_CREDIT_CASH_METHOD,
  EXCHANGE_CREDIT_METHOD,
  paidUnitPrice,
  roundMoney,
} from "@/lib/utils/exchange";
import { parsePaymentSplit, SPLIT_METHODS, type PaymentSplitPart } from "@/lib/utils/paymentSplit";
import { DeliveryOption, OrderStatus, PaymentMethod, PaymentStatus } from "@/lib/types/enums";
import { branchColumns, moveOrderStock, pickOrderBranch, type StockLine } from "./orderStock";
import { explodeBundleOrderProducts } from "./bundleExplosion";
import { bundleItemKey } from "./bundleItemKey";
import { getOrderDue } from "./orderDue";

const MIGRATION_ERROR =
  "Return / exchange needs a database update (20261221000000_order_exchange.sql and 20261222000000_exchange_delivery.sql).";

/** The replacements go out by courier instead of being handed over in the shop. */
export interface ExchangeDelivery {
  courier: string;
  deliveryOption: DeliveryOption;
  /** Charged to the customer; 0 when the shop pays for delivery. */
  charge: number;
  name: string;
  phone: string;
  address: string;
  /** The courier brings the old items back: they go into stock when the exchange is delivered. */
  oldWithCourier: boolean;
  /** The courier collects what the customer has to pay. */
  cashOnDelivery: boolean;
}

export interface ExchangeSourceLine {
  itemId: string;
  productId: string | null;
  name: string;
  variantName: string | null;
  soldQuantity: number;
  /** Already returned by earlier exchanges. */
  returnedQuantity: number;
  /** What the customer paid for one unit, after the order's discount. */
  unitCredit: number;
  isGift: boolean;
}

export interface ExchangeSource {
  orderId: string;
  orderNumber: string;
  branchId: string | null;
  customerName: string;
  customerPhone: string;
  /** A due can only be recorded against a saved customer. */
  hasCustomer: boolean;
  address: string;
  paymentStatus: string;
  /** What the customer still owes on this order; 0 when it is paid. */
  orderDue: number;
  lines: ExchangeSourceLine[];
}

export interface CreateExchangeInput {
  storeId: string;
  orderId: string;
  returns: { itemId: string; quantity: number; damaged: boolean }[];
  items: { productId: string; variantId: string | null; quantity: number }[];
  /** Cash, mobile banking, bank, or "split" for more than one of them. */
  paymentMethod: string;
  /** With "split": how much of the difference went by each method. */
  paymentSplit?: PaymentSplitPart[];
  /** Taken off the new items. */
  discount?: number;
  orderNumber: string;
  /** When the customer pays the difference: how much was received now. Leave out for all of it. */
  paidNow?: number;
  /** Needed to record a due when the order has no saved customer. */
  customerName?: string;
  customerPhone?: string;
  /** Stores with branches: the counter the exchange happens at. Defaults to the original order's branch. */
  branchId?: string | null;
  delivery?: ExchangeDelivery;
}

export type CreateExchangeResult =
  | {
      success: true;
      orderNumber: string;
      total: number;
      /** Added to the customer's due. */
      due: number;
      /** Taken off what was owed on the original order. */
      offDue: number;
    }
  | { success: false; error: string };

interface ItemRow {
  id: string;
  product_id: string | null;
  variant_id: string | null;
  product_name: string;
  variant_details: Record<string, unknown> | null;
  quantity: number;
  unit_price: number;
  invoice_unit_price?: number | null;
  gift_unit_price?: number | null;
  cost_price: number | null;
  parent_order_item_id?: string | null;
  return_of_item_id?: string | null;
}

interface OrderRow {
  id: string;
  order_number: string;
  status: string;
  payment_status: string;
  branch_id?: string | null;
  customer_id: string | null;
  payment_method: string | null;
  channel?: string | null;
  discount_amount: number | null;
  currency: string | null;
  shipping_address: {
    customer_name?: string;
    phone?: string;
    address_line_1?: string;
    address?: string;
    city?: string;
    country?: string;
  } | null;
  order_items: ItemRow[];
}

/** The order, its returnable lines and how much of each has already come back. Throws with a readable message. */
async function loadSource(storeId: string, where: { id: string } | { order_number: string }) {
  const { data, error } = await supabaseAdmin
    .from("orders")
    .select("*, order_items (*)")
    .eq("store_id", storeId)
    .match(where)
    .maybeSingle();
  if (error) throw new Error(error.message);
  const order = data as OrderRow | null;
  if (!order) throw new Error("Order not found");
  const unpaid = order.payment_status === PaymentStatus.PENDING;
  if (order.status !== OrderStatus.DELIVERED || (!unpaid && order.payment_status !== PaymentStatus.PAID)) {
    throw new Error("Only a delivered order that is paid or due can be returned or exchanged.");
  }
  if (unpaid && order.payment_method === PaymentMethod.COD && order.channel !== "pos") {
    throw new Error("The courier has not handed over the money for this order yet. Mark it Paid first.");
  }
  if (unpaid && !order.customer_id) {
    throw new Error("This unpaid order has no saved customer, so its due can't be tracked. Mark it Paid first.");
  }

  // Bundle parts come back with their bundle; returned and written-off lines can't be returned again.
  const sold = order.order_items.filter(
    (i) => !i.parent_order_item_id && !i.return_of_item_id && i.quantity > 0,
  );
  const returned = new Map<string, number>();
  if (sold.length > 0) {
    const { data: back, error: backError } = await supabaseAdmin
      .from("order_items")
      .select("return_of_item_id, quantity")
      .in("return_of_item_id", sold.map((i) => i.id))
      .lt("quantity", 0);
    if (backError) throw new Error(backError.code === "42703" ? MIGRATION_ERROR : backError.message);
    for (const row of (back ?? []) as { return_of_item_id: string; quantity: number }[]) {
      returned.set(row.return_of_item_id, (returned.get(row.return_of_item_id) ?? 0) - row.quantity);
    }
  }

  const discount = Number(order.discount_amount ?? 0);
  const topLines = order.order_items.filter((i) => !i.parent_order_item_id);
  const credit = new Map(sold.map((i) => [i.id, paidUnitPrice(i, topLines, discount)]));
  const orderDue = unpaid ? await getOrderDue(storeId, order.customer_id as string, order.id) : 0;
  return { order, sold, returned, credit, orderDue };
}

function canReturn(actor: Parameters<typeof can>[0]): boolean {
  return can(actor, "orders.edit") || can(actor, "orders.change_status");
}

const NO_RETURN_PERMISSION = "You need permission to edit orders or change their status to take a return.";

export async function getExchangeSource(
  storeId: string,
  orderNumber: string,
): Promise<{ data: ExchangeSource } | { error: string }> {
  try {
    const auth = await authorizeForStore(storeId, "pos.add");
    if (!auth.ok) return { error: auth.error };
    if (!canReturn(auth.actor)) return { error: NO_RETURN_PERMISSION };

    const { order, sold, returned, credit, orderDue } = await loadSource(storeId, { order_number: orderNumber });
    return {
      data: {
        orderId: order.id,
        orderNumber: order.order_number,
        branchId: order.branch_id ?? null,
        customerName: order.shipping_address?.customer_name ?? "",
        customerPhone: order.shipping_address?.phone ?? "",
        hasCustomer: !!order.customer_id,
        address: [order.shipping_address?.address_line_1 ?? order.shipping_address?.address, order.shipping_address?.city]
          .filter((part) => part && part !== "N/A")
          .join(", "),
        paymentStatus: order.payment_status,
        orderDue,
        lines: sold.map((i) => ({
          itemId: i.id,
          productId: i.product_id,
          name: i.product_name,
          variantName: typeof i.variant_details?.variant_name === "string" ? i.variant_details.variant_name : null,
          soldQuantity: i.quantity,
          returnedQuantity: returned.get(i.id) ?? 0,
          unitCredit: credit.get(i.id) ?? 0,
          isGift: i.gift_unit_price != null,
        })),
      },
    };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Could not load the order" };
  }
}

export interface ExchangeCandidate {
  orderNumber: string;
  customerName: string;
  phone: string;
  total: number;
  date: string;
}

/** Delivered sales a return can start from: the latest ones, or those matching an order number or phone. */
export async function findExchangeOrders(
  storeId: string,
  search: string,
  branchId?: string | null,
): Promise<{ data: ExchangeCandidate[] } | { error: string }> {
  const auth = await authorizeForStore(storeId, "pos.add");
  if (!auth.ok) return { error: auth.error };
  if (!canReturn(auth.actor)) return { error: NO_RETURN_PERMISSION };

  // Only characters an order number or phone can have, so the filter text can't be broken out of.
  const term = search.replace(/[^\p{L}\p{N}+-]/gu, "");
  let query = supabaseAdmin
    .from("orders")
    .select("*")
    .eq("store_id", storeId)
    .eq("status", OrderStatus.DELIVERED)
    .in("payment_status", [PaymentStatus.PAID, PaymentStatus.PENDING])
    .order("created_at", { ascending: false })
    .limit(10);
  if (branchId) query = query.eq("branch_id", branchId);
  if (term) query = query.or(`order_number.ilike.%${term}%,shipping_address->>phone.ilike.%${term}%`);
  const { data, error } = await query;
  if (error) return { error: error.message };

  return {
    data: ((data ?? []) as (OrderRow & { total_amount: number; created_at: string; order_date?: string | null })[])
      .filter((o) => !o.branch_id || canUseBranch(auth.actor, o.branch_id))
      .map((o) => ({
        orderNumber: o.order_number,
        customerName: o.shipping_address?.customer_name ?? "",
        phone: o.shipping_address?.phone ?? "",
        total: Number(o.total_amount),
        date: o.order_date ?? o.created_at.slice(0, 10),
      })),
  };
}

interface NewLine {
  product_id: string;
  variant_id: string | null;
  product_name: string;
  variant_details: Record<string, unknown> | null;
  quantity: number;
  unit_price: number;
  cost_price: number | null;
}

/** Prices and costs come from the database, never from the screen. */
async function priceNewItems(storeId: string, items: CreateExchangeInput["items"]): Promise<NewLine[]> {
  if (items.length === 0) return [];
  const { data: products, error } = await supabaseAdmin
    .from("products")
    .select("id, name, product_type, base_price, discounted_price, sale_starts_at, sale_ends_at, tp_price")
    .eq("store_id", storeId)
    .in("id", items.map((i) => i.productId));
  if (error) throw new Error(error.message);

  const variantIds = items.map((i) => i.variantId).filter((id): id is string => !!id);
  const { data: variants, error: variantError } = variantIds.length
    ? await supabaseAdmin
        .from("product_variants")
        .select("id, product_id, variant_name, color, base_price, discounted_price, sale_starts_at, sale_ends_at, tp_price")
        .in("id", variantIds)
    : { data: [], error: null };
  if (variantError) throw new Error(variantError.message);

  return items.map((item) => {
    const product = products?.find((p) => p.id === item.productId);
    if (!product) throw new Error("A replacement product was not found.");
    const variant = item.variantId
      ? variants?.find((v) => v.id === item.variantId && v.product_id === product.id)
      : undefined;
    if (item.variantId && !variant) throw new Error(`Choose a variant of "${product.name}" again.`);
    if (!Number.isInteger(item.quantity) || item.quantity < 1) throw new Error("Quantities must be whole numbers.");

    const cost = Number(variant ? variant.tp_price : product.tp_price);
    // A bundle takes its cost from its parts.
    if (product.product_type !== "bundle" && !(cost > 0)) {
      throw new Error(`Set the TP of "${product.name}" before selling it.`);
    }
    const price = variant
      ? getEffectivePrice({
          base_price: variant.base_price ?? 0,
          discounted_price: variant.discounted_price,
          sale_starts_at: variant.sale_starts_at,
          sale_ends_at: variant.sale_ends_at,
        }).price
      : getEffectivePrice({
          base_price: product.base_price ?? 0,
          discounted_price: product.discounted_price,
          sale_starts_at: product.sale_starts_at,
          sale_ends_at: product.sale_ends_at,
        }).price;

    return {
      product_id: product.id,
      variant_id: variant?.id ?? null,
      product_name: product.name,
      variant_details: variant
        ? { variant_name: variant.variant_name, color: variant.color, base_price: variant.base_price }
        : null,
      quantity: item.quantity,
      unit_price: price,
      cost_price: cost > 0 ? cost : null,
    };
  });
}

/** Stores without branches: the replacement items must be in stock. Branch stores are checked by pickOrderBranch. */
async function checkStoreStock(lines: (StockLine & { product_name: string })[]): Promise<void> {
  for (const line of lines) {
    const base = supabaseAdmin.from("product_inventory").select("quantity_available");
    const { data } = await (line.variant_id
      ? base.eq("variant_id", line.variant_id)
      : base.eq("product_id", line.product_id).is("variant_id", null)
    ).limit(1);
    const available = data?.[0]?.quantity_available ?? 0;
    const needed = lines
      .filter((l) => l.product_id === line.product_id && l.variant_id === line.variant_id)
      .reduce((sum, l) => sum + l.quantity, 0);
    if (available < needed) {
      throw new Error(`Not enough stock of "${line.product_name}". Available: ${available}.`);
    }
  }
}

/**
 * Takes items back from a delivered order and sells the replacements, as one new order whose total is the difference:
 * positive = the customer pays it (now, or later as a due), negative = it comes off what they still owe on the
 * original order and the rest is given back, zero = even.
 */
export async function createExchange(input: CreateExchangeInput): Promise<CreateExchangeResult> {
  try {
    const { storeId } = input;
    const auth = await authorizeForStore(storeId, "pos.add");
    if (!auth.ok) return { success: false, error: auth.error };
    if (!canReturn(auth.actor)) return { success: false, error: NO_RETURN_PERMISSION };
    const isSplit = input.paymentMethod === PaymentMethod.SPLIT;
    if (!isSplit && !SPLIT_METHODS.includes(input.paymentMethod)) {
      return { success: false, error: "Choose cash, mobile banking or bank." };
    }

    const { order, sold, returned, credit, orderDue } = await loadSource(storeId, { id: input.orderId });

    const picked = input.returns.filter((r) => r.quantity !== 0);
    if (picked.length === 0) return { success: false, error: "Choose at least one item to take back." };
    if (new Set(picked.map((r) => r.itemId)).size !== picked.length) {
      return { success: false, error: "The same item was chosen twice. Reload the page and try again." };
    }
    const returns = picked.map((r) => {
      const line = sold.find((l) => l.id === r.itemId);
      if (!line) throw new Error("A returned item is not on this order. Reload the page and try again.");
      const left = line.quantity - (returned.get(line.id) ?? 0);
      if (!Number.isInteger(r.quantity) || r.quantity < 1 || r.quantity > left) {
        throw new Error(`Only ${left} of "${line.product_name}" can still be returned.`);
      }
      return { line, quantity: r.quantity, damaged: r.damaged, unit: credit.get(line.id) ?? 0 };
    });

    const newLines = await priceNewItems(storeId, input.items);

    const delivery = input.delivery;
    let charge = 0;
    if (delivery) {
      if (newLines.length === 0) return { success: false, error: "There is nothing to send by courier." };
      if (!delivery.courier || delivery.courier === "shop") return { success: false, error: "Choose a courier." };
      const options = Object.values(DeliveryOption) as string[];
      if (!options.includes(delivery.deliveryOption) || delivery.deliveryOption === DeliveryOption.IN_SHOP) {
        return { success: false, error: "Choose a delivery area." };
      }
      if (!delivery.name.trim() || !delivery.phone.trim() || !delivery.address.trim()) {
        return { success: false, error: "Delivery needs a name, phone and address." };
      }
      charge = roundMoney(Number(delivery.charge));
      if (!(charge >= 0)) return { success: false, error: "The delivery charge is not a valid amount." };
    }

    const branchId = input.branchId || order.branch_id || null;
    if (branchId && !canUseBranch(auth.actor, branchId)) return { success: false, error: BRANCH_SCOPE_ERROR };
    // A bundle's stock is its parts'.
    const { stockRelevantItems, componentsByHeaderKey } = await explodeBundleOrderProducts(
      newLines.map((l) => ({
        ...l,
        variant_id: l.variant_id ?? undefined,
        variant_details: l.variant_details ?? undefined,
        total_price: roundMoney(l.unit_price * l.quantity),
      })),
    );
    const placement = await pickOrderBranch(storeId, stockRelevantItems, branchId);
    if (placement.error) return { success: false, error: placement.error };
    if (!placement.branchId) await checkStoreStock(stockRelevantItems);

    const credited = returns.reduce((sum, r) => sum + roundMoney(r.unit * r.quantity), 0);
    const sale = newLines.reduce((sum, l) => sum + roundMoney(l.unit_price * l.quantity), 0);
    const discount = roundMoney(Number(input.discount) || 0);
    if (discount < 0 || discount > sale) {
      return { success: false, error: "The discount can't be more than the new items cost." };
    }
    if (discount > 0) {
      if (!can(auth.actor, "pos.discount")) return { success: false, error: permissionDeniedMessage("pos.discount") };
      const denied = checkDiscountLimit(auth.actor, discount, sale);
      if (denied) return { success: false, error: denied };
    }
    const subtotal = roundMoney(sale - credited);
    const total = roundMoney(subtotal - discount + charge);
    const cashOnDelivery = !!delivery?.cashOnDelivery && total > 0;

    let paidNow = cashOnDelivery ? 0 : Math.max(total, 0);
    if (total > 0 && !cashOnDelivery && input.paidNow != null) {
      paidNow = roundMoney(Number(input.paidNow));
      if (!(paidNow >= 0 && paidNow <= total)) {
        return { success: false, error: "The amount received can't be more than the customer has to pay." };
      }
      // The courier would collect the whole total from an unpaid order, so a delivery is paid now or on delivery.
      if (delivery && paidNow !== total) {
        return { success: false, error: "A courier exchange is paid now or cash on delivery." };
      }
    }
    // Cash on delivery is the courier's to hand over (COD Settlements), not a customer due.
    const due = cashOnDelivery ? 0 : roundMoney(Math.max(total, 0) - paidNow);
    // Money owed to the customer comes off their due on the original order first.
    const offDue = total < 0 ? roundMoney(Math.min(orderDue, -total)) : 0;
    const givenBack = total < 0 ? roundMoney(-total - offDue) : 0;
    // What actually changes hands now.
    const movingNow = total > 0 ? paidNow : givenBack;

    // Split parts are how much moved by each method, whether it was paid in or given back.
    let paymentSplit: PaymentSplitPart[] | null = null;
    if (isSplit && movingNow > 0) {
      paymentSplit = parsePaymentSplit(input.paymentSplit);
      const splitTotal = paymentSplit?.reduce((sum, p) => sum + p.amount, 0) ?? 0;
      if (!paymentSplit || paymentSplit.length < 2 || Math.abs(splitTotal - movingNow) > 0.01) {
        return { success: false, error: "The split amounts must use two methods and add up to the amount." };
      }
    }
    const moneyParts: PaymentSplitPart[] =
      movingNow > 0 ? (paymentSplit ?? [{ method: input.paymentMethod, amount: movingNow }]) : [];

    if (offDue > 0 && order.branch_id && placement.branchId && placement.branchId !== order.branch_id) {
      return {
        success: false,
        error: "This order has a due at another branch. Do the return at the branch that sold it.",
      };
    }

    let customerId = order.customer_id;
    let shippingAddress = order.shipping_address;
    if (due > 0 && !customerId) {
      const name = input.customerName?.trim();
      const phone = input.customerPhone?.trim();
      if (!name || !phone) return { success: false, error: "A due needs the customer's name and phone." };
      const customer = await getOrCreateCustomerByPhone(storeId, name, phone);
      if (!customer.customerId) return { success: false, error: customer.error ?? "Could not save the customer" };
      customerId = customer.customerId;
      shippingAddress = { ...order.shipping_address, customer_name: name, phone };
    }

    // Bangladesh date (UTC+6), like the money pages.
    const today = new Date(Date.now() + 6 * 60 * 60 * 1000).toISOString().slice(0, 10);
    let paymentMethod = isSplit && !paymentSplit ? PaymentMethod.CASH : input.paymentMethod;
    if (offDue > 0) paymentMethod = givenBack > 0 ? EXCHANGE_CREDIT_CASH_METHOD : EXCHANGE_CREDIT_METHOD;
    if (cashOnDelivery) paymentMethod = PaymentMethod.COD;
    if (delivery) {
      shippingAddress = {
        customer_name: delivery.name.trim(),
        phone: delivery.phone.trim(),
        address_line_1: delivery.address.trim(),
        country: shippingAddress?.country ?? "Bangladesh",
      };
    }

    const { data: created, error: orderError } = await supabaseAdmin
      .from("orders")
      .insert({
        order_number: input.orderNumber,
        store_id: storeId,
        customer_id: customerId,
        status: delivery ? OrderStatus.PENDING : OrderStatus.DELIVERED,
        subtotal,
        tax_amount: 0,
        discount_amount: discount,
        additional_charges: 0,
        shipping_fee: charge,
        total_amount: total,
        currency: order.currency ?? "BDT",
        payment_status: due > 0 || cashOnDelivery ? PaymentStatus.PENDING : PaymentStatus.PAID,
        // A split needs money to move; an even exchange is just recorded as cash.
        payment_method: paymentMethod,
        ...(paymentSplit && offDue === 0 ? { payment_split: paymentSplit } : {}),
        shipping_address: shippingAddress,
        billing_address: shippingAddress,
        delivery_option: delivery?.deliveryOption ?? DeliveryOption.IN_SHOP,
        courier: delivery?.courier ?? "shop",
        // "online" is what lets a delivery order be collected through COD Settlements.
        channel: delivery ? "online" : "pos",
        // Only written when needed, so a shop exchange works before 20261222000000 is applied.
        ...(delivery?.oldWithCourier ? { return_restock_pending: true } : {}),
        order_date: today,
        exchange_of_order_id: order.id,
        exchange_of_order_number: order.order_number,
        ...branchColumns(placement),
      })
      .select("id, order_number")
      .single();
    if (orderError || !created) {
      const missing = orderError?.code === "42703" || orderError?.code === "PGRST204";
      return { success: false, error: missing ? MIGRATION_ERROR : (orderError?.message ?? "Could not save the exchange") };
    }

    const restock: StockLine[] = [];
    try {
      const base = { order_id: created.id };
      const rows: Record<string, unknown>[] = [];
      for (const line of newLines) {
        const row = {
          ...base,
          ...line,
          total_price: roundMoney(line.unit_price * line.quantity),
          return_of_item_id: null,
          parent_order_item_id: null,
        };
        const components = componentsByHeaderKey.get(bundleItemKey(line.product_id, line.variant_id ?? undefined));
        if (!components) {
          rows.push(row);
          continue;
        }
        const { data: header, error } = await supabaseAdmin.from("order_items").insert(row).select("id").single();
        if (error || !header) throw new Error(error?.message ?? "Could not save the bundle");
        rows.push(
          ...components.map((c) => ({
            ...base,
            product_id: c.product_id,
            variant_id: c.variant_id || null,
            product_name: c.product_name,
            variant_details: null,
            quantity: c.quantity,
            unit_price: 0,
            total_price: 0,
            cost_price: c.cost_price ?? null,
            return_of_item_id: null,
            parent_order_item_id: header.id,
          })),
        );
      }

      for (const { line, quantity, damaged, unit } of returns) {
        // A returned line, plus a price-0 line that keeps the cost when the item came back damaged.
        const reversal = (source: ItemRow, qty: number, unitPrice: number, parentId: string | null) => {
          const common = {
            ...base,
            product_id: source.product_id,
            variant_id: source.variant_id,
            product_name: source.product_name,
            variant_details: source.variant_details,
            cost_price: source.cost_price,
            return_of_item_id: source.id,
            parent_order_item_id: parentId,
          };
          const back = { ...common, quantity: -qty, unit_price: unitPrice, total_price: -roundMoney(unitPrice * qty) };
          return damaged ? [back, { ...common, quantity: qty, unit_price: 0, total_price: 0 }] : [back];
        };

        const parts = order.order_items.filter((i) => i.parent_order_item_id === line.id);
        if (parts.length === 0) {
          rows.push(...reversal(line, quantity, unit, null));
          if (!damaged && line.product_id) {
            restock.push({ product_id: line.product_id, variant_id: line.variant_id, quantity });
          }
          continue;
        }

        // A bundle: the header carries the money, its parts the stock.
        const [header, ...writeOff] = reversal(line, quantity, unit, null);
        const { data: inserted, error } = await supabaseAdmin.from("order_items").insert(header).select("id").single();
        if (error || !inserted) throw new Error(error?.message ?? "Could not save the returned bundle");
        rows.push(...writeOff);
        for (const part of parts) {
          const partQty = Math.round((part.quantity * quantity) / line.quantity);
          if (partQty < 1) continue;
          rows.push(...reversal(part, partQty, 0, inserted.id));
          if (!damaged && part.product_id) {
            restock.push({ product_id: part.product_id, variant_id: part.variant_id, quantity: partQty });
          }
        }
      }

      if (rows.length > 0) {
        const { error } = await supabaseAdmin.from("order_items").insert(rows);
        if (error) throw new Error(error.message);
      }

      // The ledger is only used when a due is involved. An order with ledger entries has its money counted from
      // them, not from its total.
      if (customerId && (due > 0 || offDue > 0)) {
        const entry = (orderId: string, amount: number, method: string) => ({
          store_id: storeId,
          customer_id: customerId,
          order_id: orderId,
          amount,
          payment_method: method,
          payment_date: today,
          // deleteOrder finds both sides of a due credit by this note.
          notes: `Exchange #${created.order_number}`,
          created_by: auth.actor.userId,
        });
        const sign = total > 0 ? 1 : -1;
        const entries = [
          ...moneyParts.map((part) => entry(created.id, sign * part.amount, part.method)),
          ...(offDue > 0
            ? [
                entry(order.id, offDue, EXCHANGE_CREDIT_METHOD),
                entry(created.id, -offDue, EXCHANGE_CREDIT_METHOD),
              ]
            : []),
        ];
        if (entries.length > 0) {
          const { error } = await supabaseAdmin.from("customer_payments").insert(entries);
          if (error) throw new Error(error.message);
        }
      }
    } catch (error) {
      await supabaseAdmin.from("order_items").delete().eq("order_id", created.id);
      await supabaseAdmin.from("orders").delete().eq("id", created.id);
      throw error;
    }

    // The credit covered everything that was still owed.
    if (offDue > 0 && orderDue - offDue <= 0.01) {
      const { error } = await supabaseAdmin
        .from("orders")
        .update({ payment_status: PaymentStatus.PAID, updated_at: new Date().toISOString() })
        .eq("id", order.id);
      if (error) console.error("Exchange saved but the original order was not marked paid:", error.message);
    }

    // Returned goods go back on the shelf, then the replacements leave it. A delivery only holds them until it
    // is delivered, and old items the courier is bringing are put back then too.
    const stockMoves = [
      await moveOrderStock(created.id, delivery?.oldWithCourier ? [] : restock, "restock"),
      await moveOrderStock(created.id, stockRelevantItems, "reserve"),
      ...(delivery ? [] : [await moveOrderStock(created.id, stockRelevantItems, "finalize")]),
    ];
    for (const move of stockMoves) {
      if (!move.success) console.error("Exchange saved but stock did not update:", move.error);
    }

    await logActivity(auth.actor, {
      action: "pos.add",
      entityType: "order",
      entityId: created.id,
      summary: `Return / exchange #${created.order_number} of #${order.order_number} · ৳${total}`,
    });
    await evaluateAutoMembership(storeId, customerId ?? undefined);

    return { success: true, orderNumber: created.order_number, total, due, offDue };
  } catch (error) {
    console.error("createExchange failed:", error);
    return { success: false, error: error instanceof Error ? error.message : "Could not save the exchange" };
  }
}
