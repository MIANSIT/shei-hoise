export type OnlineMethod = "bkash" | "bangla_qr";
export type QrSettlesTo = "mobile_banking" | "bank";
/** full = the whole order, delivery = the delivery charge, advance = any other amount the shop asked for. */
export type PayPart = "full" | "delivery" | "advance";
export type OnlinePayStatus = "waiting" | "submitted" | "received" | "not_found" | "switched_cod" | "cancelled";

export interface OnlinePaymentSettings {
  bkashEnabled: boolean;
  bkashNumber: string;
  bkashType: "merchant" | "personal";
  qrEnabled: boolean;
  qrUrl: string;
  qrName: string;
  allowDeliveryOnly: boolean;
  codEnabled: boolean;
  /** Where Bangla QR money lands, so the register counts it under the right card. */
  qrSettlesTo: QrSettlesTo;
}

/** What a storefront shopper can choose from. */
export interface CheckoutPaymentOptions {
  bkash: { number: string; type: "merchant" | "personal" } | null;
  qr: { url: string; name: string } | null;
  allowDeliveryOnly: boolean;
  codEnabled: boolean;
  qrSettlesTo?: QrSettlesTo;
}

export interface PayPageData {
  orderNumber: string;
  total: number;
  amount: number;
  part: PayPart;
  method: OnlineMethod;
  status: OnlinePayStatus;
  trxId: string | null;
  options: CheckoutPaymentOptions;
}

export interface OnlinePaymentRow {
  orderId: string;
  orderNumber: string;
  customerName: string;
  customerPhone: string;
  method: OnlineMethod;
  amount: number;
  status: OnlinePayStatus;
  trxId: string | null;
  token: string;
  hasScreenshot: boolean;
  /** The amount read from the screenshot, when it could be read. */
  screenshotAmount: number | null;
  createdAt: string;
  part: PayPart;
  /** When the shop last confirmed, cancelled or moved it to cash on delivery. */
  reviewedAt: string | null;
}

/** Where a shopper pays for one unpaid online order, and how much is due now. */
export interface PayLink {
  href: string;
  amount: number;
}

export type ReviewAction = "received" | "not_found" | "cod" | "cancel";
