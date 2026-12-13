import { toWhatsAppNumber } from "@/lib/utils/phoneNumber";

interface WhatsAppLinkOptions {
  phone: string;
  /** Opening line, already translated and with the store name filled in. */
  greeting: string;
  /** When set, added under the greeting so the store sees which page the customer was on. */
  pageLine?: string;
  pageUrl?: string;
}

/** wa.me link with a ready-typed message; the customer only has to add their question. */
export function buildWhatsAppUrl({ phone, greeting, pageLine, pageUrl }: WhatsAppLinkOptions): string {
  const text = pageLine && pageUrl ? `${greeting} ${pageLine} ${pageUrl}` : greeting;
  return `https://wa.me/${toWhatsAppNumber(phone)}?text=${encodeURIComponent(text)}`;
}
