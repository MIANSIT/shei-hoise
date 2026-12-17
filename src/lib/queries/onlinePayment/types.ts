export type OnlineMethod = "bkash" | "bangla_qr";
export type PayPart = "full" | "delivery";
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
}

/** What a storefront shopper can choose from. */
export interface CheckoutPaymentOptions {
  bkash: { number: string; type: "merchant" | "personal" } | null;
  qr: { url: string; name: string } | null;
  allowDeliveryOnly: boolean;
  codEnabled: boolean;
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
  createdAt: string;
}

export type ReviewAction = "received" | "not_found" | "cod" | "cancel";
