import type { ShippingFee } from "@/lib/types/store/store";

/** Stores sell within Bangladesh; Google needs a country on both policies. */
const COUNTRY = "BD";

/**
 * The shop's return window as Google reads it. 0 days means the shop takes no returns;
 * with nothing set, no claim is made.
 * @returns MerchantReturnPolicy data, or null
 */
export function returnPolicyJsonLd(days: number | null) {
  if (days === null || days < 0) return null;
  return {
    "@type": "MerchantReturnPolicy",
    applicableCountry: COUNTRY,
    ...(days > 0
      ? { returnPolicyCategory: "https://schema.org/MerchantReturnFiniteReturnWindow", merchantReturnDays: days }
      : { returnPolicyCategory: "https://schema.org/MerchantReturnNotPermitted" }),
  };
}

interface ShippingDetailsInput {
  fees: readonly ShippingFee[] | null;
  currency: string;
  /** Days the shop takes before handing the parcel over; null when not set. */
  processingDays: number | null;
  freeDelivery: boolean;
}

const days = (minValue: number, maxValue: number) => ({ "@type": "QuantitativeValue", minValue, maxValue, unitCode: "DAY" });

/**
 * Delivery charge and time for Google. Delivery methods are named freely (Inside Dhaka, Outside Dhaka),
 * so they cannot be matched to regions: the highest charge and the widest day range are stated, which
 * never promises less than a customer pays.
 * @returns OfferShippingDetails data, or null when the shop shows customers no delivery method
 */
export function shippingDetailsJsonLd({ fees, currency, processingDays, freeDelivery }: ShippingDetailsInput) {
  const shown = (fees ?? []).filter((fee) => fee.customer_view !== false && Number(fee.price) >= 0);
  if (shown.length === 0) return null;

  const prices = freeDelivery ? [0] : shown.map((fee) => Number(fee.price));
  const highest = Math.max(...prices);
  const rate = highest === Math.min(...prices) ? { value: highest } : { maxValue: highest };

  // "2-3" or 3, as typed in the shipping settings.
  const transit = shown.flatMap((fee) => String(fee.estimated_days ?? "").match(/\d+/g)?.map(Number) ?? []);
  const deliveryTime = {
    "@type": "ShippingDeliveryTime",
    ...(processingDays !== null && processingDays >= 0 ? { handlingTime: days(0, processingDays) } : {}),
    ...(transit.length > 0 ? { transitTime: days(Math.min(...transit), Math.max(...transit)) } : {}),
  };

  return {
    "@type": "OfferShippingDetails",
    shippingRate: { "@type": "MonetaryAmount", currency, ...rate },
    shippingDestination: { "@type": "DefinedRegion", addressCountry: COUNTRY },
    ...(Object.keys(deliveryTime).length > 1 ? { deliveryTime } : {}),
  };
}
