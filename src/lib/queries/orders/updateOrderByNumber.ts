"use server";
/* eslint-disable @typescript-eslint/no-explicit-any */
import { supabaseAdmin } from "@/lib/supabase/admin";
import { OrderStatus, PaymentStatus } from "@/lib/types/enums"; // ✅ ADDED: Import enums
import { recordOrderOutcome } from "@/lib/utils/riskScoring";
import { handleOrderReturned } from "@/lib/queries/orders/handleOrderReturned";
import {
  authorizeForStore,
  checkOrderChange,
  logOrderChange,
  type OrderChange,
} from "@/lib/permissions/server";
import { adjustOrderLineStock, moveOrderStock, stockOpsForStatusChange } from "./orderStock";
import { exchangeLockMessage, getExchangeLocks } from "./exchangeLock";
import { computeMemberDiscount } from "@/lib/queries/membership/memberDiscountCore";
import { evaluateAutoMembership } from "@/lib/queries/membership/memberAutoAssign";
import { asFreeLine, giftValue, isGiftLine } from "@/lib/utils/giftLine";

export interface UpdateOrderByNumberData {
  orderId: string;
  storeId: string;
  orderNumber?: string;
  customerInfo: {
    name: string;
    phone: string;
    address: string;
    deliveryMethod: string;
    deliveryOption: string;
    city: string;
    email: string;
    notes: string;
    postal_code: string;
    customer_id?: string;
    country?: string;
  };
  orderProducts: any[];
  subtotal: number;
  taxAmount: number;
  discount: number;
  /** The part of `discount` that comes from the customer's membership; checked against the membership here. */
  membershipDiscount?: number;
  additionalCharges: number;
  deliveryCost: number;
  totalAmount: number;
  status: OrderStatus; // ✅ Using enum
  paymentStatus: PaymentStatus; // ✅ Using enum
  paymentMethod: string;
  deliveryOption: string;
  courier?: string;
  currency?: string;
  /** "YYYY-MM-DD" — when the sale actually happened. Omit to leave the existing order_date unchanged. */
  orderDate?: string;
  shippingAddress?: {
    customer_name: string;
    phone: string;
    email?: string;
    address_line_1: string;
    address?: string;
    city: string;
    postal_code?: string;
    country: string;
    deliveryOption?: string;
    deliveryMethod?: string;
  };
}

export interface UpdateOrderByNumberResult {
  success: boolean;
  error?: string;
  updatedOrder?: any;
}

export async function updateOrderByNumber(
  updateData: UpdateOrderByNumberData
): Promise<UpdateOrderByNumberResult> {
  try {

    const {
      orderId,
      storeId,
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
      deliveryOption,
      courier,
      currency = "BDT",
      shippingAddress,
      orderDate,
    } = updateData;
    const orderProducts: any[] = updateData.orderProducts.map(asFreeLine);

    // storeId comes from the client — the caller must belong to it and be
    // allowed to edit orders.
    const auth = await authorizeForStore(storeId, "orders.edit");
    if (!auth.ok) return { success: false, error: auth.error };

    // Validate order exists and belongs to store
    const { data: existingOrder, error: fetchError } = await supabaseAdmin
      .from("orders")
      .select("*")
      .eq("id", orderId)
      .eq("store_id", storeId)
      .single();

    if (fetchError) {
      console.error("Error fetching order:", fetchError);
      return {
        success: false,
        error: `Order not found: ${fetchError.message}`,
      };
    }

    const lock = (await getExchangeLocks([orderId])).get(orderId);
    if (lock) return { success: false, error: exchangeLockMessage(lock) };

    // A member discount is re-worked out from the customer's membership and the
    // order's items as saved here: what the screen sent can be at most what it is worth.
    let memberDiscount = 0;
    let membershipId: string | null = null;
    if ((updateData.membershipDiscount ?? 0) > 0) {
      const member = await computeMemberDiscount(
        storeId,
        customerInfo.customer_id,
        orderProducts.map((p: any) => ({
          productId: p.product_id,
          quantity: Number(p.quantity),
          unitPrice: Number(p.unit_price),
        })),
      );
      // An order that already carries a member discount keeps it, as long as its items
      // are unchanged, even if the membership has expired since the order was placed.
      const keepsSavedDiscount =
        !!existingOrder.membership_id &&
        Math.abs(Number(subtotal) - Number(existingOrder.subtotal)) < 0.01 &&
        (updateData.membershipDiscount ?? 0) <= Number(existingOrder.membership_discount ?? 0) + 0.01;
      if (keepsSavedDiscount) {
        memberDiscount = Math.min(updateData.membershipDiscount ?? 0, Number(discount) || 0);
        membershipId = existingOrder.membership_id;
      } else {
        if (!member.membership || (updateData.membershipDiscount ?? 0) > member.discount + 0.01) {
          return {
            success: false,
            error: "The member discount no longer matches this customer's membership. Reload the page and try again.",
          };
        }
        memberDiscount = Math.min(updateData.membershipDiscount ?? 0, Number(discount) || 0);
        membershipId = member.membership.id;
      }
    }

    // Gifts count like a discount, but only when this edit gives away more than the order already did —
    // so staff can still edit an order the owner put a gift on.
    const { data: savedLines } = await supabaseAdmin.from("order_items").select("*").eq("order_id", orderId);
    const gifted = giftValue(orderProducts);
    const newGifts = gifted > giftValue(savedLines ?? []) + 0.01 ? gifted : 0;

    const change: OrderChange = {
      fromStatus: existingOrder.status,
      branchId: existingOrder.branch_id ?? null,
      toStatus: status,
      paymentStatusChanged: paymentStatus !== existingOrder.payment_status,
      toPaymentStatus: paymentStatus,
      otherFieldsChanged: true,
      // Only the part the person chose to give is held to their discount limit.
      discount: Math.max(0, (Number(discount) || 0) - memberDiscount) + newGifts,
      subtotal: (Number(subtotal) || 0) + newGifts,
    };
    const denied = checkOrderChange(auth.actor, change);
    if (denied) return { success: false, error: denied };

    // Get existing order items to compare
    const { data: existingOrderItemsRaw, error: itemsFetchError } =
      await supabaseAdmin
        .from("order_items")
        .select("*, products(product_type)")
        .eq("order_id", orderId);

    if (itemsFetchError) {
      console.error("Error fetching existing order items:", itemsFetchError);
      return {
        success: false,
        error: `Failed to fetch order items: ${itemsFetchError.message}`,
      };
    }

    // Bundle header rows aren't editable through this generic line-item
    // diff (see plan: bundle recipes can't be changed after order creation)
    // — hide them from both sides of the comparison so they're never
    // duplicated, deleted, or mistaken for a plain product needing
    // inventory. Their component rows (ordinary products) are untouched
    // and keep flowing through normally.
    const existingOrderItems = (existingOrderItemsRaw ?? []).filter(
      (item: any) => item.products?.product_type !== "bundle"
    );

    const { data: newItemProducts } = orderProducts.length
      ? await supabaseAdmin
          .from("products")
          .select("id, product_type")
          .in(
            "id",
            [...new Set(orderProducts.map((item: any) => item.product_id))]
          )
      : { data: [] as { id: string; product_type: string }[] };
    const bundleProductIds = new Set(
      (newItemProducts ?? [])
        .filter((p) => p.product_type === "bundle")
        .map((p) => p.id)
    );
    const nonBundleOrderProducts = orderProducts.filter(
      (item: any) => !bundleProductIds.has(item.product_id)
    );

    // ✅ FIXED: Create complete shipping address object
    const shippingAddressUpdate = shippingAddress || {
      customer_name: customerInfo.name || "",
      phone: customerInfo.phone || "",
      email: customerInfo.email || "",
      address_line_1: customerInfo.address || "",
      address: customerInfo.address || "", // For backward compatibility
      city: customerInfo.city || "",
      postal_code: customerInfo.postal_code || "",
      country: customerInfo.country || "Bangladesh",
      deliveryOption: customerInfo.deliveryOption || "",
      deliveryMethod: customerInfo.deliveryMethod || "",
    };


    // Switching the Delivery Courier deactivates (never deletes) the
    // previous courier's courier_tracking row — see updateOrder.ts for the
    // same logic on the inline-editor save path. Cancelling (or returning)
    // the order does the same thing even if the courier field itself isn't
    // touched — otherwise the shipment sits "active" forever once
    // cancelled/delivered/returned locks the courier picker and there's no
    // other way to trigger this.
    const courierChanged = courier !== undefined && (courier || null) !== (existingOrder.courier || null);
    const becomingReturned = status !== existingOrder.status && status === OrderStatus.RETURNED;
    const justCancelledOrReturned =
      status !== existingOrder.status &&
      (status === OrderStatus.CANCELLED || status === OrderStatus.RETURNED);

    // A paid order becoming returned auto-flips to refunded, regardless of
    // whatever the form's Payment Status field happened to submit — this is
    // what makes the dashboard's payment_status-keyed revenue math correctly
    // exclude it, with no other dashboard change needed.
    const wasPaid = existingOrder.payment_status === PaymentStatus.PAID;
    const effectivePaymentStatus =
      becomingReturned && wasPaid ? PaymentStatus.REFUNDED : paymentStatus;

    // Update the order with COMPLETE shipping address
    const updateOrderData = {
      status,
      subtotal,
      tax_amount: taxAmount,
      discount_amount: discount,
      // Written for a member order, and to clear it when an order that had one no
      // longer qualifies; left out otherwise so other orders never touch the columns.
      ...(membershipId || existingOrder.membership_id
        ? { membership_id: membershipId, membership_discount: memberDiscount }
        : {}),
      additional_charges: additionalCharges,
      shipping_fee: deliveryCost,
      total_amount: totalAmount,
      payment_status: effectivePaymentStatus,
      payment_method: paymentMethod,
      // A Quick Sale order edited to Cash on Delivery is now a courier order: the COD
      // settlements list skips channel "pos" (its cash is in the drawer), so move it online.
      ...(paymentMethod === "cod" && existingOrder.channel === "pos" ? { channel: "online" } : {}),
      delivery_option: deliveryOption,
      courier: courier || null,
      customer_id: customerInfo.customer_id || null,
      shipping_address: shippingAddressUpdate,
      billing_address: shippingAddressUpdate,
      notes: customerInfo.notes,
      updated_at: new Date().toISOString(),
      ...(orderDate ? { order_date: orderDate } : {}),
    };

    

    // Update order with customer link
    const { data: updatedOrder, error: updateError } = await supabaseAdmin
      .from("orders")
      .update(updateOrderData)
      .eq("id", orderId)
      .eq("store_id", storeId)
      .select(
        `
        *,
        store_customers:customer_id (
          id,
          name,
          email,
          phone
        )
      `
      )
      .single();

    if (updateError) {
      console.error("Error updating order:", updateError);
      return {
        success: false,
        error: `Failed to update order: ${updateError.message}`,
      };
    }

    // Keep the customer's own record in sync with whatever name/phone/email
    // was just saved on this order — otherwise a corrected typo only ever
    // shows up on this one order while the customer list, their other
    // orders, etc. keep showing the old (wrong) value forever. Address/city
    // deliberately stay order-only: a single delivery can legitimately go
    // somewhere other than the customer's saved default address, and that
    // shouldn't overwrite their profile. Never fails the order update itself.
    if (customerInfo.customer_id) {
      const { error: customerSyncError } = await supabaseAdmin
        .from("store_customers")
        .update({
          name: customerInfo.name || undefined,
          phone: customerInfo.phone || undefined,
          email: customerInfo.email || null,
          updated_at: new Date().toISOString(),
        })
        .eq("id", customerInfo.customer_id);

      if (customerSyncError) {
        console.error("Error syncing customer record:", customerSyncError);
      }
    }

    if (courierChanged || justCancelledOrReturned) {
      await supabaseAdmin
        .from("courier_tracking")
        .update({ is_active: false, updated_at: new Date().toISOString() })
        .eq("order_id", orderId)
        .eq("is_active", true);
    }

    // Update order items intelligently
    await updateOrderItems(orderId, existingOrderItems, nonBundleOrderProducts);

    // Handle inventory updates based on status and quantity changes
    await handleInventoryUpdates(
      existingOrder,
      updateData,
      existingOrderItems,
      nonBundleOrderProducts
    );

    if (becomingReturned) {
      // Not wired into risk scoring at all today for this update path (only
      // updateOrder.ts's inline editor calls recordOrderOutcome) — this adds
      // just the 'returned' case, since Edit Order is a realistic place
      // admins process returns from. Recorded as its own distinct outcome
      // (separate returned_orders counter, see riskScoring.ts), not folded
      // into cancelled_orders.
      const phone = existingOrder.shipping_address?.phone ?? null;
      await recordOrderOutcome(phone, storeId, "returned");

      // Reverse any tracked due-sale payments for this order in the
      // customer dues ledger — no-op if never paid or no ledger trail.
      await handleOrderReturned({
        storeId,
        orderId,
        customerId: existingOrder.customer_id ?? null,
        wasPaid,
      });
    }


    // Fetch updated order with items
    const { data: finalOrder } = await supabaseAdmin
      .from("orders")
      .select(
        `
        *,
        order_items (*),
        store_customers:customer_id (
          id,
          name,
          email,
          phone
        )
      `
      )
      .eq("id", orderId)
      .single();

    await logOrderChange(auth.actor, existingOrder, {
      ...change,
      fields: ["order details"],
    });

    // The edit may have raised the customer's total shopping to a level's spend target.
    await evaluateAutoMembership(storeId, customerInfo.customer_id);

    return {
      success: true,
      updatedOrder: finalOrder,
    };
  } catch (error: any) {
    console.error("Error in updateOrderByNumber:", error);
    return {
      success: false,
      error: error.message || "Unknown error occurred while updating order",
    };
  }
}

const productKey = (item: any) => `${item.product_id}-${item.variant_id || "no-variant"}`;

/**
 * Matches the order's saved lines to the edited ones. One product can have two lines (paid and free), so an
 * exact match (same kind, same price) is taken first, then the same kind, then the same product.
 */
function pairLines(existingItems: any[], newItems: any[]) {
  const unmatched = [...existingItems];
  const matches = new Map<any, any>();
  const rules: ((old: any, next: any) => boolean)[] = [
    (old, next) => isGiftLine(old) === isGiftLine(next) && Number(old.unit_price) === Number(next.unit_price),
    (old, next) => isGiftLine(old) === isGiftLine(next),
    () => true,
  ];
  for (const rule of rules) {
    for (const next of newItems) {
      if (matches.has(next)) continue;
      const index = unmatched.findIndex((old) => productKey(old) === productKey(next) && rule(old, next));
      if (index !== -1) matches.set(next, unmatched.splice(index, 1)[0]);
    }
  }
  return { matches, removed: unmatched };
}

// Update order items intelligently (update existing, add new, remove deleted)
async function updateOrderItems(
  orderId: string,
  existingItems: any[],
  newItems: any[]
): Promise<void> {
  try {
    const { matches, removed } = pairLines(existingItems, newItems);

    // Update existing items or insert new ones
    for (const newItem of newItems) {
      const existingItem = matches.get(newItem);

      if (existingItem) {
        // Update existing item
        const { error: updateError } = await supabaseAdmin
          .from("order_items")
          .update({
            quantity: newItem.quantity,
            unit_price: newItem.unit_price,
            total_price: newItem.total_price,
            product_name: newItem.product_name,
            variant_details: newItem.variant_details || null,
            // Only sent for a line that is or was a gift, so other edits work before migration 20261220.
            ...(isGiftLine(newItem) || isGiftLine(existingItem)
              ? { gift_unit_price: newItem.gift_unit_price ?? null }
              : {}),
            ...(isGiftLine(newItem) && existingItem.invoice_unit_price != null ? { invoice_unit_price: null } : {}),
          })
          .eq("id", existingItem.id);

        if (updateError) {
          console.error(
            `Error updating order item ${existingItem.id}:`,
            updateError
          );
        }
      } else {
        // Insert new item. The edit form already carries cost_price from the
        // product/variant's tp_price at the moment it was added to the
        // order — fall back to a fresh lookup only if that's missing.
        // A line split off one already on the order (some units made free) keeps that line's cost.
        let costPrice =
          newItem.cost_price ??
          existingItems.find((old) => productKey(old) === productKey(newItem))?.cost_price ??
          null;
        if (costPrice == null) {
          costPrice = newItem.variant_id
            ? (
                await supabaseAdmin
                  .from("product_variants")
                  .select("tp_price")
                  .eq("id", newItem.variant_id)
                  .maybeSingle()
              ).data?.tp_price ?? null
            : (
                await supabaseAdmin
                  .from("products")
                  .select("tp_price")
                  .eq("id", newItem.product_id)
                  .maybeSingle()
              ).data?.tp_price ?? null;
        }

        const { error: insertError } = await supabaseAdmin
          .from("order_items")
          .insert({
            order_id: orderId,
            product_id: newItem.product_id,
            variant_id: newItem.variant_id || null,
            product_name: newItem.product_name,
            variant_details: newItem.variant_details || null,
            quantity: newItem.quantity,
            unit_price: newItem.unit_price,
            total_price: newItem.total_price,
            cost_price: costPrice,
            ...(newItem.gift_unit_price != null ? { gift_unit_price: newItem.gift_unit_price } : {}),
            created_at: new Date().toISOString(),
          });

        if (insertError) {
          console.error(`Error inserting new order item:`, insertError);
        }
      }
    }

    // Remove items that are no longer in the order
    for (const existingItem of removed) {
      const { error: deleteError } = await supabaseAdmin
        .from("order_items")
        .delete()
        .eq("id", existingItem.id);

      if (deleteError) {
        console.error(
          `Error deleting order item ${existingItem.id}:`,
          deleteError
        );
      }
    }
  } catch (error) {
    console.error("Error in updateOrderItems:", error);
    throw error;
  }
}

// Which inventory bucket a quantity-diff edit on this order's line items
// should move: an order still short of "delivered" holds its stock in
// quantity_reserved, so a diff there shifts stock between reserved and
// available. A delivered order already had that reservation finalized to
// zero — editing its quantities afterward is really correcting how much
// was actually sold, so the diff must move quantity_available directly
// instead. Getting this wrong is exactly how quantity_reserved gets
// permanently stuck non-zero: bumping a delivered order's quantity used to
// add phantom reserved stock that no future status transition would ever
// clear again (delivered → delivered is a no-op for
// handleStatusChangeInventory below, so nothing was ever left to release
// it). Cancelled/returned orders already had their stock fully settled
// outside either bucket, so their line items are skipped entirely rather
// than guessing which bucket to move.
type InventoryAdjustMode = "reserved" | "available" | "skip";

function getInventoryAdjustMode(orderStatus: string): InventoryAdjustMode {
  if (orderStatus === OrderStatus.CANCELLED || orderStatus === OrderStatus.RETURNED) {
    return "skip";
  }
  if (orderStatus === OrderStatus.DELIVERED) {
    return "available";
  }
  return "reserved";
}

// Handle inventory updates based on status and quantity changes
async function handleInventoryUpdates(
  existingOrder: any,
  updateData: UpdateOrderByNumberData,
  existingItems: any[],
  newItems: any[]
): Promise<void> {
  try {
    const inventoryMode = getInventoryAdjustMode(existingOrder.status);

    if (inventoryMode !== "skip") {
      // Stock moves by how many units of each product the order now holds, across its paid and free lines.
      const totals = new Map<string, { item: any; diff: number }>();
      const count = (item: any, units: number) => {
        const entry = totals.get(productKey(item)) ?? { item, diff: 0 };
        entry.diff += units;
        totals.set(productKey(item), entry);
      };
      existingItems.forEach((item) => count(item, -Number(item.quantity)));
      newItems.forEach((item) => count(item, Number(item.quantity)));

      for (const { item, diff } of totals.values()) {
        if (diff !== 0) await adjustInventory(existingOrder.id, item, diff, inventoryMode);
      }
    }

    // Handle status changes
    if (updateData.status !== existingOrder.status) {

      await handleStatusChangeInventory(
        existingOrder.id,
        existingOrder.status,
        updateData.status,
        newItems
      );
    }

  } catch (error) {
    console.error("❌ Error in handleInventoryUpdates:", error);
    // Don't throw error here as order update was successful
  }
}

// Adjust inventory based on quantity changes
async function adjustInventory(
  orderId: string,
  item: any,
  quantityDiff: number,
  mode: InventoryAdjustMode = "reserved"
): Promise<void> {
  if (quantityDiff === 0 || mode === "skip") return;
  // Delivered order: no reservation left to shift, so the change moves
  // available stock directly. Row-locked on the order's branch — see orderStock.ts.
  await adjustOrderLineStock(orderId, item, quantityDiff, mode);
}

// Handle inventory updates based on status changes
async function handleStatusChangeInventory(
  orderId: string,
  oldStatus: string,
  newStatus: OrderStatus, // ✅ Using enum
  orderItems: any[]
): Promise<void> {
  try {

    // One rule for every status change (see stockOpsForStatusChange): each move happens once, in order.
    for (const op of stockOpsForStatusChange(oldStatus, newStatus)) {
      await moveOrderStock(orderId, orderItems, op);
    }

  } catch (error) {
    console.error("❌ Error in handleStatusChangeInventory:", error);
  }
}

