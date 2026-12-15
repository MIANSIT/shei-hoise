// lib/types/order.ts
/* eslint-disable @typescript-eslint/no-explicit-any */

import { OrderStatus, PaymentStatus, DeliveryOption } from "./enums";
import type { PaymentSplitPart } from "../utils/paymentSplit";

// ===== CORE ORDER TYPES =====
export interface OrderProduct {
  product_id: string;
  variant_id?: string;
  product_name: string;
  variant_details?: Record<string, any>;
  quantity: number;
  unit_price: number;
  total_price: number;
  variant_name?: string | null;
  /** The product/variant's tp_price at the moment it was added to the order — snapshot, not looked up live at report time. */
  cost_price?: number | null;
  /** Quick Sale: the per-unit price printed on the invoice when it differs from unit_price; the difference is booked as an additional charge. */
  invoice_unit_price?: number | null;
  /** Set on a gift line: the usual price of one unit. unit_price and total_price are then 0 — see giftLine.ts. */
  gift_unit_price?: number | null;
  /** Edit Order: a part of a bundle already on the order, which cannot be changed or gifted on its own. */
  is_bundle_part?: boolean;
  /** Bundle lines only: option_group_id -> chosen bundle_item id, resolved during bundle explosion. */
  bundle_selections?: Record<string, string> | null;
}

export interface AddressJSON {
  customer_name: string;
  phone: string;
  email?: string;
  address_line_1?: string;
  address?: string;
  city: string;
  postal_code?: string;
  country?: string;
}

export interface OrderCustomer {
  id: string;
  first_name: string;
  last_name?: string;
  email: string;
  phone: string | null;
}

export interface ProductImage {
  id: string;
  image_url: string;
  is_primary: boolean;
}

export interface OrderItemProduct {
  id: string;
  name: string;
  product_images?: ProductImage[];
}

export interface OrderItemVariant {
  id: string;
  product_images?: ProductImage[];
}

export interface OrderItem {
  discounted_amount?: number;
  id: string;
  product_id: string;
  variant_id: string | null;
  quantity: number;
  unit_price: number;
  total_price: number;
  product_name: string;
  variant_details: any;
  /** Cost at the moment of sale — null for orders placed before this was tracked. */
  cost_price?: number | null;
  /** Quick Sale: the per-unit price printed on the invoice — see OrderProduct.invoice_unit_price. */
  invoice_unit_price?: number | null;
  /** Set on a gift line: the usual price of one unit — see OrderProduct.gift_unit_price. */
  gift_unit_price?: number | null;
  /** The original line a returned (negative) or written-off line belongs to — see exchange.ts. */
  return_of_item_id?: string | null;
  products?: OrderItemProduct | null;
  product_variants?: OrderItemVariant | null;
  discounted_price?: number;
  product_sku?: string;
  variant_sku?: string;
  /** Per-unit weight in kg (variant's own weight if set, else the product's) — null if neither has one recorded. */
  weight?: number | null;
}

// ===== SUPABASE DATABASE TYPES =====
export interface StoreOrder {
  stores: any;
  id: string;
  order_number: string;
  customer_id: string | null;
  store_id: string;
  /** Set on a return / exchange order: the order the items came back from. */
  exchange_of_order_id?: string | null;
  exchange_of_order_number?: string | null;
  /** Stores with branches: the branch fulfilling this order. */
  branch_id?: string | null;
  /** No branch had every item when the order came in. */
  needs_transfer?: boolean;
  /** false = branch picked automatically, waiting for a person to confirm. */
  branch_confirmed?: boolean;
  /** When the invoice was last printed or downloaded; null = not printed yet. */
  invoice_printed_at?: string | null;
  status: OrderStatus;
  subtotal: number;
  tax_amount: number;
  discount_amount?: number;
  coupon_id?: string | null;
  coupon_code?: string | null;
  /** The membership that gave part of this order's discount, and how much of discount_amount that was. */
  membership_id?: string | null;
  membership_discount?: number;
  additional_charges?: number;
  shipping_fee: number;
  total_amount: number;
  currency: string;
  payment_status: PaymentStatus;
  payment_method: string | null;
  shipping_address: {
    customer_name: string;
    phone: string;
    email?: string;
    address_line_1?: string;
    address?: string;
    city: string;
    country: string;
  };
  billing_address: {
    customer_name: string;
    phone: string;
    email?: string;
    address_line_1?: string;
    address?: string;
    city: string;
    country: string;
  } | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
  order_date: string;
  order_items: OrderItem[];
  customers: OrderCustomer | null;
  delivery_option?: DeliveryOption;
  cancel_note?: string;
  fb_purchase_event_status?: "sent" | "held" | "suppressed" | null;
  // Sourced from courier_tracking's active row for this order, not native
  // columns on `orders` — see attachActiveCourierTracking.ts. The field
  // names stay flattened here so every UI reading a StoreOrder is unaffected
  // by where the data actually comes from.
  courier?: string | null;
  courier_consignment_id?: string | null;
  courier_order_status?: string | null;
  courier_credential_id?: string | null;
  whatsapp_notified_at?: string | null;
  /** 'pos' for a walk-in Quick Sale order, 'online' for everything else. */
  channel?: "online" | "pos";
  /** The COD settlement that paid this order; once set, payment_method is how the courier paid. */
  cod_settlement_id?: string | null;
  /** Cash actually tendered at checkout for a fully-paid POS cash sale — null for due sales, non-cash payments, and online orders. Lets the receipt's "Cash received"/"Change due" lines be reprinted later instead of only ever existing in the checkout page's transient state. */
  cash_received?: number | null;
  /** How a split-payment sale (payment_method 'split') was paid: [{ method, amount }]. Null for every other order — see paymentSplit.ts. */
  payment_split?: PaymentSplitPart[] | null;
}

// ===== FORM DATA TYPES =====
export interface CustomerInfo {
  name: string;
  phone: string;
  address: string;
  deliveryMethod?: string; // Made optional
  deliveryOption: string;
  city: string;
  email: string;
  notes?: string;
  customer_id?: string;
  country?: string;
  postal_code: string;
}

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
  currency?: string;
  deliveryOption: string;
  courier?: string;
  /** Defaults to "online" server-side when omitted. */
  channel?: "online" | "pos";
  /** Cash tendered at checkout for a fully-paid POS cash sale — see StoreOrder.cash_received. */
  cashReceived?: number | null;
  /** Quick Sale paid by more than one method (paymentMethod 'split'): what came in by each. */
  paymentSplit?: PaymentSplitPart[] | null;
  /** "YYYY-MM-DD" — when the sale actually happened. Omit to let the DB default order_date to today. */
  orderDate?: string;
  /** Stores with branches: the branch that fulfils the order. Omitted/null = picked automatically. */
  branchId?: string | null;
  /** The part of `discount` that comes from the customer's membership; the server checks it against the membership. */
  membershipDiscount?: number;
}

// ===== CUSTOMER ORDER TYPES =====
export interface CustomerOrderData {
  storeId: string;
  orderNumber: string;
  customerInfo: {
    name: string;
    email: string;
    phone: string;
    address: string;
    city: string;
    country?: string;
    customer_id?: string;
  };
  orderProducts: OrderProduct[];
  subtotal: number;
  taxAmount: number;
  discount: number;
  couponCode?: string;
  /** A membership number the shopper typed at checkout; only counts when the phone number matches (see memberStorefrontCore). */
  membershipNumber?: string;
  additionalCharges: number;
  deliveryCost: number;
  totalAmount: number;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  paymentMethod: string;
  currency?: string;
  deliveryOption: string;
}
