/**
 * Sends storefront events to the shop's own Google tags (GA4 and Google Ads).
 * The tag itself is loaded by GoogleTagScript, which also puts the shop's IDs on `window.shGoogleTag`.
 * Called from fbq() after it has yielded, so none of this runs before a tap's response paints.
 */

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
    /** Set by GoogleTagScript on storefront pages of a shop that has Google tags. */
    shGoogleTag?: {
      /** Every configured tag (G-, GT-, AW-); events are sent only to these. */
      sendTo: string[];
      /** "AW-123/label" for the Ads purchase conversion, when the shop set a label. */
      adsPurchase: string | null;
    };
  }
}

type Params = Record<string, unknown>;

interface GaItem {
  item_id: string;
  item_name?: string;
  item_category?: string;
  item_brand?: string;
  price?: number;
  quantity?: number;
}

/** Meta event name → GA4 recommended event name. Events not listed are not sent to Google. */
const GA_EVENT: Readonly<Record<string, string>> = {
  ViewContent: "view_item",
  AddToCart: "add_to_cart",
  InitiateCheckout: "begin_checkout",
  AddPaymentInfo: "add_payment_info",
  Purchase: "purchase",
  Search: "search",
  Lead: "generate_lead",
  ViewCategory: "view_item_list",
  Contact: "contact",
};

function num(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

function str(value: unknown): string | undefined {
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

/** Builds GA4 `items` from the Meta-shaped params the storefront already sends. */
function toItems(params: Params): GaItem[] | undefined {
  if (Array.isArray(params.contents)) {
    const items = params.contents
      .map((c: unknown): GaItem | null => {
        if (!c || typeof c !== "object") return null;
        const row = c as Params;
        const id = str(row.id);
        if (!id) return null;
        return { item_id: id, item_name: str(row.name), price: num(row.item_price), quantity: num(row.quantity) };
      })
      .filter((i): i is GaItem => i !== null);
    if (items.length > 0) return items;
  }

  const ids = Array.isArray(params.content_ids) ? params.content_ids.filter((id): id is string => typeof id === "string") : [];
  if (ids.length === 0) return undefined;

  // One product (product page): name, category and unit price are known.
  if (ids.length === 1) {
    const quantity = num(params.num_items) ?? 1;
    const value = num(params.value);
    return [
      {
        item_id: ids[0],
        item_name: str(params.content_name),
        item_category: str(params.content_category),
        item_brand: str(params.brand),
        price: value !== undefined ? value / quantity : undefined,
        quantity,
      },
    ];
  }
  return ids.map((id) => ({ item_id: id }));
}

/** Mirrors one storefront event to the shop's Google tags, if the page has any. Never throws. */
export function sendGoogleTagEvent(event: string, params: Params = {}): void {
  try {
    const config = window.shGoogleTag;
    if (!config || config.sendTo.length === 0 || typeof window.gtag !== "function") return;
    const name = GA_EVENT[event];
    if (!name) return;

    const payload: Params = { send_to: config.sendTo };
    const value = num(params.value);
    const currency = str(params.currency);
    if (value !== undefined) payload.value = value;
    if (currency) payload.currency = currency;
    const items = toItems(params);
    if (items) payload.items = items;

    if (name === "purchase") {
      const orderId = str(params.order_id);
      if (orderId) payload.transaction_id = orderId;
    } else if (name === "search") {
      payload.search_term = str(params.search_string);
    } else if (name === "view_item_list") {
      payload.item_list_name = str(params.content_category);
    } else if (name === "contact") {
      payload.method = str(params.contact_method);
    }

    window.gtag("event", name, payload);

    // Google Ads counts a purchase only through its own conversion action.
    if (name === "purchase" && config.adsPurchase) {
      window.gtag("event", "conversion", {
        send_to: config.adsPurchase,
        value: payload.value,
        currency: payload.currency,
        transaction_id: payload.transaction_id,
      });
    }
  } catch {
    // Analytics must never break the shop.
  }
}
