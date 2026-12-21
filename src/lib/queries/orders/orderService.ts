"use server";
/* eslint-disable @typescript-eslint/no-explicit-any */
import { supabaseAdmin } from "@/lib/supabase/admin";
import { OrderProduct, CustomerInfo } from "../../types/order";
import { OrderStatus, PaymentMethod, PaymentStatus } from "@/lib/types/enums";
import { parsePaymentSplit, type PaymentSplitPart } from "@/lib/utils/paymentSplit";
import { getPhoneRiskLevel } from "@/lib/utils/riskScoring";
import { explodeBundleOrderProducts } from "./bundleExplosion";
import { bundleItemKey } from "./bundleItemKey";
import { validateCoupon } from "@/lib/queries/coupons/validateCoupon";
import { redeemCoupon } from "@/lib/queries/coupons/redeemCoupon";
import { computeMemberDiscount } from "@/lib/queries/membership/memberDiscountCore";
import { evaluateAutoMembership } from "@/lib/queries/membership/memberAutoAssign";
import { resolveStorefrontMemberId } from "@/lib/queries/membership/memberStorefrontCore";
import { getEffectivePrice } from "@/lib/utils/getEffectivePrice";
import { invoicePriceMarkup } from "@/lib/utils/invoicePrice";
import { asFreeLine, giftValue } from "@/lib/utils/giftLine";
import { checkoutOptionsFor, onlineMoneyMethod } from "@/lib/queries/onlinePayment/core";
import { branchColumns, moveOrderStock, pickOrderBranch } from "./orderStock";
import {
  authorizeForStore,
  BRANCH_SCOPE_ERROR,
  can,
  canUseBranch,
  checkDiscountLimit,
  logActivity,
  permissionDeniedMessage,
} from "@/lib/permissions/server";

/** Today's date in Bangladesh as YYYY-MM-DD. */
const dhakaToday = (): string => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Dhaka" });

export interface CreateOrderData {
  storeId: string;
  orderNumber: string;
  customerInfo: CustomerInfo;
  orderProducts: OrderProduct[];
  subtotal: number;
  taxAmount: number;
  discount: number;
  couponCode?: string;
  additionalCharges: number;
  deliveryCost: number;
  totalAmount: number;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  paymentMethod: string;
  courier?: string;
  currency?: string;
  deliveryOption: string;
  /** 'pos' for a walk-in Quick Sale order. Defaults to 'online' when omitted. */
  channel?: "online" | "pos";
  /** Cash tendered at checkout for a fully-paid POS cash sale — see StoreOrder.cash_received in lib/types/order.ts. */
  cashReceived?: number | null;
  /** Quick Sale paid by more than one method (paymentMethod 'split'): what came in by each — see paymentSplit.ts. */
  paymentSplit?: PaymentSplitPart[] | null;
  /** "YYYY-MM-DD" — when the sale actually happened, for backfilling manual orders. Defaults to today (DB default) when omitted, e.g. from the storefront checkout. */
  orderDate?: string;
  /**
   * Stores with branches: the branch selected in the dashboard (always set
   * for Quick Sale). Omitted = pick the best branch automatically.
   */
  branchId?: string | null;
  /**
   * The part of `discount` that comes from the customer's membership. Checked
   * here against the customer's own membership (see computeMemberDiscount), so
   * a caller can't claim more than it is worth, and kept out of the role's
   * discount limit since it is not the cashier's own to give.
   */
  membershipDiscount?: number;
}

export interface CreateOrderResult {
  success: boolean;
  orderId?: string;
  error?: string;
  fbPurchaseEventStatus?: "sent" | "held";
  /** Set when the shopper chose to pay online: the key to their payment page. */
  payToken?: string;
}

// Helper function to validate stock availability. Fetches all items'
// inventory in two batched queries (variant-scoped / base-product-scoped)
// instead of one sequential round trip per line item — with several items
// on an order, the old per-item loop was the single biggest contributor to
// slow order submission.
async function validateStockAvailability(
  orderProducts: OrderProduct[]
): Promise<{ success: boolean; error?: string }> {
  try {
    const variantIds = [
      ...new Set(
        orderProducts
          .map((item) => item.variant_id)
          .filter((id): id is string => !!id)
      ),
    ];
    const baseProductIds = [
      ...new Set(
        orderProducts.filter((item) => !item.variant_id).map((item) => item.product_id)
      ),
    ];

    const [
      { data: variantInventory, error: variantError },
      { data: baseInventory, error: baseError },
    ] = await Promise.all([
      variantIds.length
        ? supabaseAdmin
            .from("product_inventory")
            .select("variant_id, quantity_available, quantity_reserved")
            .in("variant_id", variantIds)
        : Promise.resolve({ data: [] as { variant_id: string | null; quantity_available: number | null; quantity_reserved: number | null }[], error: null }),
      baseProductIds.length
        ? supabaseAdmin
            .from("product_inventory")
            .select("product_id, quantity_available, quantity_reserved")
            .in("product_id", baseProductIds)
            .is("variant_id", null)
        : Promise.resolve({ data: [] as { product_id: string | null; quantity_available: number | null; quantity_reserved: number | null }[], error: null }),
    ]);

    if (variantError) {
      return {
        success: false,
        error: `Failed to check variant inventory: ${variantError.message}`,
      };
    }
    if (baseError) {
      return {
        success: false,
        error: `Failed to check product inventory: ${baseError.message}`,
      };
    }

    // First matching row wins per id — mirrors the previous behavior for
    // products with more than one inventory row (no variant_id).
    const variantMap = new Map<string, { quantity_available: number | null }>();
    for (const row of variantInventory ?? []) {
      if (row.variant_id && !variantMap.has(row.variant_id)) variantMap.set(row.variant_id, row);
    }
    const productMap = new Map<string, { quantity_available: number | null }>();
    for (const row of baseInventory ?? []) {
      if (row.product_id && !productMap.has(row.product_id)) productMap.set(row.product_id, row);
    }

    // The same product can be on two lines (paid and free), so they are checked together.
    const needed = new Map<string, number>();
    for (const item of orderProducts) {
      const key = bundleItemKey(item.product_id, item.variant_id);
      needed.set(key, (needed.get(key) ?? 0) + item.quantity);
    }

    for (const item of orderProducts) {
      const requested = needed.get(bundleItemKey(item.product_id, item.variant_id)) ?? item.quantity;
      const inventory = item.variant_id
        ? variantMap.get(item.variant_id)
        : productMap.get(item.product_id);

      if (!inventory) {
        return {
          success: false,
          error: `No inventory record found for "${item.product_name}"`,
        };
      }

      const availableStock = inventory.quantity_available || 0;

      if (availableStock < requested) {
        const inventoryType = item.variant_id ? "variant" : "product";
        return {
          success: false,
          error: `Insufficient stock for "${item.product_name}" ${inventoryType}. Available: ${availableStock}, Requested: ${requested}`,
        };
      }
    }

    return { success: true };
  } catch (error: any) {
    console.error('❌ Unexpected error in validateStockAvailability:', error);
    return { success: false, error: error.message };
  }
}

// Helper function to update inventory (reserve, release, or finalize stock)
// - "reserve": order placed - move stock from available into reserved
// - "release": order cancelled - move stock from reserved back into available
// - "finalize": order delivered - the stock has actually left the building,
//   so just clear the reservation hold (reserved only, available untouched,
//   since it was already decremented when the stock was reserved)
async function updateInventoryForOrder(
  orderId: string,
  orderProducts: OrderProduct[],
  action: "reserve" | "release" | "finalize"
): Promise<{ success: boolean; error?: string }> {
  // Row-locked per line in the database (order_stock_move), on the order's
  // branch when it has one — see orderStock.ts.
  return moveOrderStock(orderId, orderProducts, action);
}

export async function createOrder(
  orderData: CreateOrderData
): Promise<CreateOrderResult> {
  try {
    const {
      storeId,
      orderNumber,
      customerInfo,
      subtotal,
      taxAmount,
      discount,
      additionalCharges,
      deliveryCost,
      totalAmount,
      status,
      paymentStatus,
      paymentMethod,
      currency = "BDT",
      channel = "online",
      cashReceived,
      orderDate,
    } = orderData;
    const orderProducts = orderData.orderProducts.map(asFreeLine);

    // Validate required fields
    if (!storeId) {
      throw new Error("Store ID is required");
    }

    if (!orderNumber) {
      throw new Error("Order number is required");
    }

    if (!customerInfo.name || !customerInfo.phone) {
      throw new Error("Customer name and phone are required");
    }

    if (orderProducts.length === 0) {
      throw new Error("At least one product is required");
    }

    // Dashboard-only path (the storefront uses createCustomerOrder): the
    // caller must belong to storeId and may add orders / Quick Sale orders,
    // within their role's discount limit.
    const auth = await authorizeForStore(storeId, channel === "pos" ? "pos.add" : "orders.add");
    if (!auth.ok) throw new Error(auth.error);
    // A member discount is re-worked out from the customer's membership: the
    // amount the screen sent can be at most what it is really worth.
    let memberDiscount = 0;
    let membershipId: string | null = null;
    if ((orderData.membershipDiscount ?? 0) > 0) {
      const member = await computeMemberDiscount(
        storeId,
        customerInfo.customer_id,
        orderProducts.map((p) => ({ productId: p.product_id, quantity: p.quantity, unitPrice: p.unit_price })),
      );
      if (!member.membership || (orderData.membershipDiscount ?? 0) > member.discount + 0.01) {
        throw new Error("The member discount no longer matches this customer's membership. Reload the page and try again.");
      }
      memberDiscount = Math.min(orderData.membershipDiscount ?? 0, discount);
      membershipId = member.membership.id;
    }

    // A split payment (Quick Sale only) needs at least two methods. Paid in full, its parts are the
    // whole total; on a due sale they are what was taken at the counter, so at most the total.
    let paymentSplit: PaymentSplitPart[] | null = null;
    if (paymentMethod === PaymentMethod.SPLIT) {
      if (channel !== "pos") throw new Error("A split payment is only allowed on a Quick Sale.");
      paymentSplit = parsePaymentSplit(orderData.paymentSplit);
      if (!paymentSplit || paymentSplit.length < 2) {
        throw new Error("A split payment needs an amount for at least two payment methods.");
      }
      const splitTotal = paymentSplit.reduce((sum, p) => sum + p.amount, 0);
      const overTotal = splitTotal > totalAmount + 0.01;
      const shortOfTotal = paymentStatus === PaymentStatus.PAID && splitTotal < totalAmount - 0.01;
      if (overTotal || shortOfTotal) {
        throw new Error("The split payment amounts don't add up to the sale total. Check the amounts and try again.");
      }
    }

    // Only the part the cashier chose to give is held to their discount permission and limit.
    const manualDiscount = Math.max(0, discount - memberDiscount);
    // A gift is money given away too, so it needs the same permission and counts towards the same limit.
    const gifted = giftValue(orderProducts);
    if (manualDiscount + gifted > 0) {
      if (channel === "pos" && !can(auth.actor, "pos.discount")) {
        throw new Error(permissionDeniedMessage("pos.discount"));
      }
      const discountDenied = checkDiscountLimit(auth.actor, manualDiscount + gifted, subtotal + gifted);
      if (discountDenied) throw new Error(discountDenied);
    }

    // A changed invoice price (Quick Sale only) can only add to the product's
    // price, and the extra has to be booked in additional_charges.
    if (orderProducts.some((p) => p.invoice_unit_price != null)) {
      if (channel !== "pos") throw new Error("A changed invoice price is only allowed on a Quick Sale.");
      if (orderProducts.some((p) => p.invoice_unit_price != null && p.invoice_unit_price < p.unit_price)) {
        throw new Error("A changed price cannot be lower than the product's price. Use a discount instead.");
      }
      if (invoicePriceMarkup(orderProducts) > additionalCharges + 0.01) {
        throw new Error("The changed prices don't match the order's extra charges. Reload the page and try again.");
      }
    }

    // Step 0: Resolve any bundle lines into their component purchases, then
    // validate stock against the resolved (bundle-header-free) list — a
    // bundle header has no product_inventory row of its own.
    const { stockRelevantItems, componentsByHeaderKey } =
      await explodeBundleOrderProducts(orderProducts);

    const stockValidation = await validateStockAvailability(stockRelevantItems);
    if (!stockValidation.success) {
      throw new Error(`Insufficient stock: ${stockValidation.error}`);
    }

    // Stores with branches: the order belongs to the dashboard's selected
    // branch (staff only their own), or the best one if none is selected.
    if (orderData.branchId && !canUseBranch(auth.actor, orderData.branchId)) {
      throw new Error(BRANCH_SCOPE_ERROR);
    }
    // Staff limited to some branches never get an order auto-placed elsewhere.
    const explicitBranchId =
      orderData.branchId ||
      (auth.actor.kind === "staff" && !auth.actor.allBranches ? auth.actor.branchIds[0] : null);
    const placement = await pickOrderBranch(storeId, stockRelevantItems, explicitBranchId);
    if (placement.error) throw new Error(placement.error);


    // Prepare shipping address JSON
    const shippingAddress = {
      customer_name: customerInfo.name,
      phone: customerInfo.phone,
      address_line_1: customerInfo.address,
      city: customerInfo.city,
      country: "Bangladesh",
    };

    

    // Step 1: Create the order - INCLUDING additional_charges
    const orderInsertData = {
      order_number: orderNumber,
      store_id: storeId,
      customer_id: customerInfo.customer_id || null,
      status: status,
      subtotal: subtotal,
      tax_amount: taxAmount,
      discount_amount: discount,
      additional_charges: additionalCharges,
      shipping_fee: deliveryCost,
      total_amount: totalAmount,
      currency: currency,
      payment_status: paymentStatus,
      payment_method: paymentMethod,
      shipping_address: shippingAddress,
      billing_address: shippingAddress,
      notes: customerInfo.notes,
      delivery_option: orderData.deliveryOption,
      courier: orderData.courier || null,
      channel,
      cash_received: cashReceived ?? null,
      // Only written for a split sale, so every other order is untouched
      // even before the 20261214 migration has been applied.
      ...(paymentSplit ? { payment_split: paymentSplit } : {}),
      // Without a chosen day the order is dated today in Bangladesh. The database's own default is the UTC day, which is
      // yesterday between midnight and 6 AM here.
      order_date: orderDate || dhakaToday(),
      // Only written for a member order, so every other order is untouched
      // even before the 20261108 migration has been applied.
      ...(membershipId ? { membership_id: membershipId, membership_discount: memberDiscount } : {}),
      ...branchColumns(placement),
    };


    let { data: order, error: orderError } = await supabaseAdmin
      .from("orders")
      .insert([orderInsertData])
      .select("id, order_number, customer_id")
      .single();

    // `cash_received` (see the 20260909000000 migration) may not have been
    // applied to this environment yet — retry without it rather than
    // failing every Quick Sale checkout until someone runs that migration.
    // Same for the branch columns (20261003000000).
    if (orderError?.code === "42703") {
      const optional = new Set(["cash_received", "branch_id", "needs_transfer", "branch_confirmed"]);
      const withoutOptional = Object.fromEntries(
        Object.entries(orderInsertData).filter(([key]) => !optional.has(key)),
      );
      ({ data: order, error: orderError } = await supabaseAdmin
        .from("orders")
        .insert([withoutOptional])
        .select("id, order_number, customer_id")
        .single());
    }

    if (orderError || !order) {
      console.error("❌ Order insertion error:", orderError);
      throw new Error(`Failed to create order: ${orderError?.message ?? "no order returned"}`);
    }


    // Step 2: Insert order items — headers + simple lines first, so bundle
    // component rows can be linked back via parent_order_item_id once the
    // header's real id comes back from the insert.
    const orderItemsData = orderProducts.map((item) => ({
      order_id: order.id,
      product_id: item.product_id,
      variant_id: item.variant_id || null,
      quantity: item.quantity,
      unit_price: item.unit_price,
      total_price: item.total_price,
      product_name: item.product_name,
      variant_details: item.variant_details || null,
      cost_price: item.cost_price ?? null,
      // Only sent for a changed-price line, so other orders are untouched
      // even before the 20261209 migration has been applied.
      ...(item.invoice_unit_price != null ? { invoice_unit_price: item.invoice_unit_price } : {}),
      // Same for a gift line and the 20261220 migration.
      ...(item.gift_unit_price != null ? { gift_unit_price: item.gift_unit_price } : {}),
    }));


    const { data: insertedItems, error: itemsError } = await supabaseAdmin
      .from("order_items")
      .insert(orderItemsData)
      .select("id, product_id, variant_id");

    if (itemsError) {
      console.error("❌ Order items insertion error:", itemsError);

      // If order items fail, delete the order to maintain consistency
      await supabaseAdmin.from("orders").delete().eq("id", order.id);

      throw new Error(`Failed to create order items: ${itemsError.message}`);
    }

    if (componentsByHeaderKey.size > 0) {
      const componentRowsToInsert = (insertedItems ?? []).flatMap((header) => {
        const key = bundleItemKey(header.product_id, header.variant_id);
        const components = componentsByHeaderKey.get(key);
        if (!components) return [];
        componentsByHeaderKey.delete(key);
        return components.map((c) => ({
          order_id: order.id,
          product_id: c.product_id,
          variant_id: c.variant_id || null,
          quantity: c.quantity,
          unit_price: c.unit_price,
          total_price: c.total_price,
          product_name: c.product_name,
          variant_details: null,
          cost_price: c.cost_price ?? null,
          parent_order_item_id: header.id,
        }));
      });

      if (componentRowsToInsert.length > 0) {
        const { error: componentsError } = await supabaseAdmin
          .from("order_items")
          .insert(componentRowsToInsert);
        if (componentsError) {
          console.error(
            "❌ Bundle component items insertion error:",
            componentsError
          );
          await supabaseAdmin.from("orders").delete().eq("id", order.id);
          throw new Error(
            `Failed to create bundle component items: ${componentsError.message}`
          );
        }
      }
    }


    // Step 3: Update inventory quantities - RESERVE STOCK
    const inventoryUpdateResult = await updateInventoryForOrder(
      order.id,
      stockRelevantItems,
      "reserve"
    );

    if (!inventoryUpdateResult.success) {
      console.error(
        "❌ Failed to update inventory:",
        inventoryUpdateResult.error
      );
      console.warn(
        "⚠️ Order created but inventory reservation failed. Manual intervention may be required."
      );
    }

    // Step 4: If the order is created already marked as delivered (direct
    // delivery, skipping pending/confirmed/shipped), there is no later
    // status-change update to trigger the usual "finalize" deduction - so
    // clear the reservation hold right away or it would stay stuck forever.
    if (status === OrderStatus.DELIVERED) {
      const finalizeResult = await updateInventoryForOrder(
        order.id,
        stockRelevantItems,
        "finalize"
      );
      if (!finalizeResult.success) {
        console.error(
          "❌ Failed to finalize inventory for directly-delivered order:",
          finalizeResult.error
        );
      }
    }

    await logActivity(auth.actor, {
      action: channel === "pos" ? "pos.add" : "orders.add",
      entityType: "order",
      entityId: order.id,
      summary: `${channel === "pos" ? "Quick Sale" : "Order"} #${order.order_number} · ৳${totalAmount}${
        discount > 0 ? ` · discount ৳${discount}` : ""
      }`,
    });

    // A customer whose total shopping has now reached a level's spend target gets that membership.
    await evaluateAutoMembership(storeId, customerInfo.customer_id);

    return {
      success: true,
      orderId: order.id,
    };
  } catch (error: any) {
    console.error("❌ Error creating order:", error);
    return {
      success: false,
      error: error.message || "Unknown error occurred",
    };
  }
}

export async function createCustomerOrder(
  orderData: any
): Promise<CreateOrderResult> {
  try {
    const {
      storeId,
      orderNumber,
      customerInfo,
      orderProducts,
      // subtotal is caller-supplied and never trusted — recomputed below
      // from each item's server-verified price instead (see the price
      // re-validation block right after the stores.is_active check).
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      subtotal: _clientSubtotal,
      taxAmount,
      couponCode,
      membershipNumber,
      additionalCharges,
      deliveryCost,
      status = "pending",
      paymentStatus = "pending",
      paymentMethod: chosenMethod,
      onlinePayment,
      currency = "BDT",
      deliveryOption,
    } = orderData;
    // Note: the client may also send `discount`/`totalAmount`, but both are
    // ignored here — discount_amount and total_amount are always
    // (re)computed server-side below (see coupon re-check), never trusted
    // from the client.

    // Validate required fields
    if (!storeId) throw new Error("Store ID is required");
    if (!customerInfo.name || !customerInfo.phone) {
      throw new Error("Customer name and phone are required");
    }
    if (orderProducts.length === 0) {
      throw new Error("At least one product is required");
    }

    // Storefront may have been taken offline (stores.is_active) after the
    // checkout page was already loaded in the customer's browser — re-check
    // here so an in-flight submission can't slip an order through.
    const { data: storeRow } = await supabaseAdmin
      .from("stores")
      .select("is_active")
      .eq("id", storeId)
      .single();
    if (storeRow && storeRow.is_active === false) {
      throw new Error("This store is currently unavailable.");
    }

    // Paying online is only possible by a method the shop has switched on.
    if (onlinePayment) {
      const options = await checkoutOptionsFor(storeId);
      const method = onlinePayment.method === "bangla_qr" ? options.qr : options.bkash;
      if (!method) throw new Error("This payment method is not available now. Choose another one.");
      if (onlinePayment.part === "delivery" && !options.allowDeliveryOnly) {
        throw new Error("This shop needs the full amount when paying online.");
      }
    }
    if (!onlinePayment && !(await checkoutOptionsFor(storeId)).codEnabled) {
      // A link the shop itself sent stays cash on delivery; the link is checked here, not trusted.
      const { data: link } = await supabaseAdmin
        .from("order_link_tokens")
        .select("expires_at")
        .eq("token", orderData.orderLinkToken ?? "")
        .eq("store_id", storeId)
        .maybeSingle();
      if (!link || new Date(link.expires_at) < new Date()) {
        throw new Error("This shop needs online payment. Choose bKash or Bangla QR.");
      }
    }
    const deliveryAdvance = onlinePayment?.part === "delivery" && deliveryCost > 0;
    // An advance on the delivery charge leaves the rest as cash on delivery.
    const paymentMethod = !onlinePayment
      ? chosenMethod
      : deliveryAdvance
        ? "cod"
        : onlineMoneyMethod(onlinePayment.method === "bangla_qr" ? "bangla_qr" : "bkash", (await checkoutOptionsFor(storeId)).qrSettlesTo);
    let payToken: string | undefined;

    // Per-item pricing is never trusted from the client either — the same
    // rule as the coupon re-check just below, extended to cover the actual
    // sale price. Without this, a cart built while a flash sale was live
    // (or a tampered request) could still check out at that price after
    // sale_ends_at has passed: getEffectivePrice() is what makes a flash
    // sale stop *displaying* everywhere else in the app, but nothing here
    // previously re-ran it before charging for the order. A bundle's own
    // header line is a normal products row too (product_type = 'bundle'),
    // so this recomputes its price the same way — its components carry 0
    // price and are unaffected (see explodeBundleOrderProducts).
    const priceProductIds = [...new Set((orderProducts as OrderProduct[]).map((i) => i.product_id))];
    const priceVariantIds = [
      ...new Set((orderProducts as OrderProduct[]).filter((i) => i.variant_id).map((i) => i.variant_id as string)),
    ];
    const [{ data: priceProducts, error: priceProductsError }, { data: priceVariants, error: priceVariantsError }] =
      await Promise.all([
        supabaseAdmin
          .from("products")
          .select("id, base_price, discounted_price, sale_starts_at, sale_ends_at")
          .in("id", priceProductIds),
        priceVariantIds.length > 0
          ? supabaseAdmin
              .from("product_variants")
              .select("id, base_price, discounted_price, sale_starts_at, sale_ends_at")
              .in("id", priceVariantIds)
          : Promise.resolve({
              data: [] as {
                id: string;
                base_price: number;
                discounted_price: number | null;
                sale_starts_at: string | null;
                sale_ends_at: string | null;
              }[],
              error: null,
            }),
      ]);
    if (priceProductsError) throw new Error(priceProductsError.message);
    if (priceVariantsError) throw new Error(priceVariantsError.message);

    const priceProductMap = new Map((priceProducts ?? []).map((p) => [p.id, p]));
    const priceVariantMap = new Map((priceVariants ?? []).map((v) => [v.id, v]));

    let subtotal = 0;
    for (const item of orderProducts as OrderProduct[]) {
      const productRow = priceProductMap.get(item.product_id);
      if (!productRow) throw new Error(`Product not found: ${item.product_id}`);

      // Variants carry their own flash sale window, so it is checked here the same way as a product's.
      const variantRow = item.variant_id ? priceVariantMap.get(item.variant_id) : undefined;
      const effective = variantRow
        ? getEffectivePrice({
            base_price: variantRow.base_price ?? 0,
            discounted_price: variantRow.discounted_price,
            sale_starts_at: variantRow.sale_starts_at,
            sale_ends_at: variantRow.sale_ends_at,
          })
        : getEffectivePrice({
            base_price: productRow.base_price ?? 0,
            discounted_price: productRow.discounted_price,
            sale_starts_at: productRow.sale_starts_at,
            sale_ends_at: productRow.sale_ends_at,
          });

      item.unit_price = effective.price;
      item.total_price = effective.price * item.quantity;
      subtotal += item.total_price;
    }

    // Coupon discount is never trusted from the client — re-validate here,
    // right before commit, and use the server-computed amount for both
    // discount_amount and total_amount below. This is the same "re-check
    // right before insert" treatment as the stores.is_active check above.
    // Uses the just-recomputed subtotal too, so a coupon's min_order_amount
    // can't be satisfied by an inflated client-submitted subtotal.
    let finalDiscount = 0;
    let redeemedCoupon: { id: string; code: string } | null = null;

    // A verified member's own discount comes first: it REPLACES any coupon (the two
    // never combine). The shopper counts as a member only when signed in, or when
    // the membership number they typed matches the phone number they gave — a
    // phone number on its own proves nothing. Worked out here from the server-side
    // prices above, never taken from the client.
    let memberDiscount = 0;
    let membershipId: string | null = null;
    const memberCustomerId = await resolveStorefrontMemberId(storeId, {
      membershipNumber,
      phone: customerInfo.phone,
    });
    if (memberCustomerId) {
      const member = await computeMemberDiscount(
        storeId,
        memberCustomerId,
        (orderProducts as OrderProduct[]).map((p) => ({
          productId: p.product_id,
          quantity: p.quantity,
          unitPrice: p.unit_price,
        })),
      );
      if (member.membership && member.discount > 0) {
        memberDiscount = Math.min(member.discount, subtotal);
        membershipId = member.membership.id;
        finalDiscount = memberDiscount;
      }
    }

    if (couponCode && !membershipId) {
      const validation = await validateCoupon(
        couponCode,
        storeId,
        subtotal,
        customerInfo.customer_id || null,
        (orderProducts as OrderProduct[]).map((p) => ({ productId: p.product_id, amount: p.total_price, quantity: p.quantity })),
      );
      if (validation.valid && validation.coupon) {
        finalDiscount = validation.discountAmount;
        redeemedCoupon = { id: validation.coupon.id, code: validation.coupon.code };
      } else {
        // An auto-applied coupon the customer never typed (e.g. they already
        // used its per-customer limit — the checkout preview can't know that
        // before the customer is resolved) is dropped rather than blocking
        // the order. A coupon the customer entered themselves still errors.
        const { data: autoCoupon } = await supabaseAdmin
          .from("coupons")
          .select("auto_apply")
          .eq("store_id", storeId)
          .eq("code", couponCode.trim().toUpperCase())
          .maybeSingle();
        if (!autoCoupon?.auto_apply) {
          throw new Error(validation.error || "Invalid coupon code");
        }
      }
    }

    // ✅ INVENTORY VALIDATION — resolve bundle lines into their component
    // purchases first (see createOrder above for why).
    const { stockRelevantItems, componentsByHeaderKey } =
      await explodeBundleOrderProducts(orderProducts);

    const stockValidation = await validateStockAvailability(stockRelevantItems);
    if (!stockValidation.success) {
      throw new Error(`Insufficient stock: ${stockValidation.error}`);
    }

    // Stores with branches: the first branch (by priority) that has every
    // item; the customer never sees which.
    const placement = await pickOrderBranch(storeId, stockRelevantItems);


    // Prepare shipping address
    const shippingAddress = {
      customer_name: customerInfo.name,
      phone: customerInfo.phone,
      email: customerInfo.email,
      address_line_1: customerInfo.address,
      city: customerInfo.city,
      country: customerInfo.country || "Bangladesh",
    };


    // ✅ FIX: Use store_customer_id instead of auth user ID
    const storeCustomerId = customerInfo.customer_id || null;

    // COD fake-order protection: high-risk phone numbers get their Facebook
    // Purchase event held until the order is actually delivered, instead of
    // firing immediately, so a fake/cancelled order never trains Facebook's
    // ad algorithm to find more fake orders. Only relevant for COD — an
    // already-paid order carries no such risk.
    // An online order that has not been paid yet may never be, so its event waits for delivery too.
    let fbPurchaseEventStatus: "sent" | "held" = onlinePayment ? "held" : "sent";
    if (paymentMethod === "cod") {
      const risk = await getPhoneRiskLevel(customerInfo.phone);
      if (risk.level === "high") fbPurchaseEventStatus = "held";
    }

    // Create order - INCLUDING additional_charges
    const orderInsertData = {
      order_number: orderNumber,
      store_id: storeId,
      customer_id: storeCustomerId,
      status: status,
      subtotal: subtotal,
      tax_amount: taxAmount,
      discount_amount: finalDiscount,
      coupon_id: redeemedCoupon?.id ?? null,
      coupon_code: redeemedCoupon?.code ?? null,
      // Only written for a member order, so every other order is untouched even
      // before the 20261108 migration has been applied.
      ...(membershipId ? { membership_id: membershipId, membership_discount: memberDiscount } : {}),
      additional_charges: additionalCharges,
      order_date: dhakaToday(),
      shipping_fee: deliveryCost,
      // Discount is never client-trusted (see coupon re-check above), so the
      // total is recomputed from it here rather than trusting the client's
      // totalAmount for that portion.
      // Rounded to the nearest whole taka (x.5 and above rounds up).
      total_amount: Math.round(
        subtotal - finalDiscount + taxAmount + deliveryCost + (additionalCharges || 0),
      ),
      currency: currency,
      payment_status: paymentStatus,
      payment_method: paymentMethod,
      shipping_address: shippingAddress,
      billing_address: shippingAddress,
      delivery_option: deliveryOption,
      fb_purchase_event_status: fbPurchaseEventStatus,
      ...branchColumns(placement),
    };

    

    const { data: order, error: orderError } = await supabaseAdmin
      .from("orders")
      .insert([orderInsertData])
      .select("id, order_number, customer_id")
      .single();

    if (orderError) {
      console.error("❌ Customer order creation error:", orderError);
      throw new Error(`Failed to create order: ${orderError.message}`);
    }

    // Commit the coupon redemption now that the order exists — redeem_coupon
    // locks the coupon row and re-checks it one more time, since two
    // concurrent checkouts could both have passed the validateCoupon preview
    // above for the last use of the same coupon. If it loses that race, the
    // order is rolled back exactly like a failed order_items insert below.
    if (redeemedCoupon) {
      try {
        await redeemCoupon({
          couponId: redeemedCoupon.id,
          orderId: order.id,
          discountAmount: finalDiscount,
          storeId,
          customerId: storeCustomerId,
        });
      } catch (redeemError: any) {
        console.error("❌ Coupon redemption error:", redeemError);
        await supabaseAdmin.from("orders").delete().eq("id", order.id);
        throw new Error(redeemError.message || "Failed to redeem coupon");
      }
    }

    // Create order items. Storefront cart data never carries tp_price (it's
    // not fetched for the customer-facing product query), so the sale cost
    // is looked up here — server-side only — right before insert. This is
    // still "cost at time of sale," just resolved on the server instead of
    // carried from the client like the admin-created-order path does.
    const productIds = [...new Set(orderProducts.map((item: any) => item.product_id))];
    const variantIds = [
      ...new Set(
        orderProducts
          .map((item: any) => item.variant_id)
          .filter((id: string | null | undefined): id is string => !!id)
      ),
    ];

    const [{ data: costProducts }, { data: costVariants }] = await Promise.all([
      productIds.length
        ? supabaseAdmin.from("products").select("id, tp_price").in("id", productIds)
        : Promise.resolve({ data: [] as { id: string; tp_price: number | null }[] }),
      variantIds.length
        ? supabaseAdmin.from("product_variants").select("id, tp_price").in("id", variantIds)
        : Promise.resolve({ data: [] as { id: string; tp_price: number | null }[] }),
    ]);

    const productCostMap = new Map((costProducts || []).map((p) => [p.id, p.tp_price]));
    const variantCostMap = new Map((costVariants || []).map((v) => [v.id, v.tp_price]));

    const orderItemsData = orderProducts.map((item: any) => ({
      order_id: order.id,
      product_id: item.product_id,
      variant_id: item.variant_id || null,
      quantity: item.quantity,
      unit_price: item.unit_price,
      total_price: item.total_price,
      product_name: item.product_name,
      variant_details: item.variant_details || null,
      cost_price: item.variant_id
        ? (variantCostMap.get(item.variant_id) ?? null)
        : (productCostMap.get(item.product_id) ?? null),
    }));

    const { data: insertedItems, error: itemsError } = await supabaseAdmin
      .from("order_items")
      .insert(orderItemsData)
      .select("id, product_id, variant_id");

    if (itemsError) {
      console.error("❌ Customer order items error:", itemsError);
      await supabaseAdmin.from("orders").delete().eq("id", order.id);
      throw new Error(`Failed to create order items: ${itemsError.message}`);
    }

    if (componentsByHeaderKey.size > 0) {
      const componentRowsToInsert = (insertedItems ?? []).flatMap((header) => {
        const key = bundleItemKey(header.product_id, header.variant_id);
        const components = componentsByHeaderKey.get(key);
        if (!components) return [];
        componentsByHeaderKey.delete(key);
        return components.map((c) => ({
          order_id: order.id,
          product_id: c.product_id,
          variant_id: c.variant_id || null,
          quantity: c.quantity,
          unit_price: c.unit_price,
          total_price: c.total_price,
          product_name: c.product_name,
          variant_details: null,
          cost_price: c.cost_price ?? null,
          parent_order_item_id: header.id,
        }));
      });

      if (componentRowsToInsert.length > 0) {
        const { error: componentsError } = await supabaseAdmin
          .from("order_items")
          .insert(componentRowsToInsert);
        if (componentsError) {
          console.error(
            "❌ Bundle component items insertion error:",
            componentsError
          );
          await supabaseAdmin.from("orders").delete().eq("id", order.id);
          throw new Error(
            `Failed to create bundle component items: ${componentsError.message}`
          );
        }
      }
    }

    if (onlinePayment) {
      const { data: payment, error: paymentError } = await supabaseAdmin
        .from("order_online_payments")
        .insert({
          order_id: order.id,
          store_id: storeId,
          method: onlinePayment.method === "bangla_qr" ? "bangla_qr" : "bkash",
          part: deliveryAdvance ? "delivery" : "full",
          amount: deliveryAdvance ? deliveryCost : orderInsertData.total_amount,
        })
        .select("token")
        .single();
      if (paymentError || !payment) {
        await supabaseAdmin.from("orders").delete().eq("id", order.id);
        throw new Error("Online payment could not be started. Try again or choose cash on delivery.");
      }
      payToken = payment.token;
    }

    // ✅ INVENTORY UPDATE
    const inventoryUpdateResult = await updateInventoryForOrder(
      order.id,
      stockRelevantItems,
      "reserve"
    );

    if (!inventoryUpdateResult.success) {
      console.error(
        "❌ Failed to update inventory:",
        inventoryUpdateResult.error
      );
      console.warn(
        "⚠️ Customer order created but inventory reservation failed. Manual intervention may be required."
      );
    }

    // Same direct-delivery safeguard as createOrder() above.
    if (status === OrderStatus.DELIVERED) {
      const finalizeResult = await updateInventoryForOrder(
        order.id,
        stockRelevantItems,
        "finalize"
      );
      if (!finalizeResult.success) {
        console.error(
          "❌ Failed to finalize inventory for directly-delivered order:",
          finalizeResult.error
        );
      }
    }

    // A customer whose total shopping has now reached a level's spend target gets that membership.
    await evaluateAutoMembership(storeId, customerInfo.customer_id);

    return {
      success: true,
      orderId: order.id,
      fbPurchaseEventStatus,
      payToken,
    };
  } catch (error: any) {
    console.error("❌ Error creating customer order:", error);
    return {
      success: false,
      error: error.message || "Unknown error occurred",
    };
  }
}

// Other functions remain the same...
export async function getOrderById(orderId: string) {
  try {
    const { data: order, error } = await supabaseAdmin
      .from("orders")
      .select(
        `
        *,
        order_items (*),
        customers:customer_id (
          id,
          first_name,
          email,
          phone
        )
      `
      )
      .eq("id", orderId)
      .single();

    if (error) throw error;
    return order;
  } catch (error) {
    console.error("Error fetching order:", error);
    throw error;
  }
}

export async function getOrdersByStore(storeId: string, limit = 50) {
  try {
    const { data: orders, error } = await supabaseAdmin
      .from("orders")
      .select(
        `
        *,
        order_items (*),
        customers:customer_id (
          first_name,
          email,
          phone
        )
      `
      )
      .eq("store_id", storeId)
      .order("created_at", { ascending: false })
      .limit(limit);

    if (error) throw error;
    return orders || [];
  } catch (error) {
    console.error("Error fetching orders:", error);
    throw error;
  }
}
