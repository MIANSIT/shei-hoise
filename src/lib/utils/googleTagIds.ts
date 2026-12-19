/**
 * Reading Google tag IDs out of whatever a shop owner pastes.
 * Shared by the settings form, the save action and the storefront, so all three accept the same thing.
 * Only the ID is ever kept: the storefront builds the tag itself.
 */

export const GA_ID_PATTERN = /^(G|GT)-[A-Z0-9]{4,20}$/;
export const ADS_ID_PATTERN = /^AW-[0-9]{6,15}$/;
export const ADS_LABEL_PATTERN = /^[A-Za-z0-9_-]{4,64}$/;

export type GoogleIdResult =
  | { ok: true; id: string | null }
  | { ok: false; reason: "gtm" | "invalid" };

/**
 * The GA4 Measurement ID (G-…) or Google tag ID (GT-…) in `input`, which may be the bare ID or a pasted
 * snippet. Empty input means "remove". A Tag Manager ID (GTM-…) is refused on purpose: a container can
 * run any script on the storefront, which every shop shares.
 */
export function parseAnalyticsId(input: string): GoogleIdResult {
  const text = input.trim();
  if (!text) return { ok: true, id: null };
  const match = text.toUpperCase().match(/\b(?:G|GT)-[A-Z0-9]{4,20}\b/);
  if (match && GA_ID_PATTERN.test(match[0])) return { ok: true, id: match[0] };
  if (/\bGTM-[A-Z0-9]+/i.test(text)) return { ok: false, reason: "gtm" };
  return { ok: false, reason: "invalid" };
}

/** The Google Ads tag ID (AW-…) in `input`, bare or inside a pasted snippet. Empty means "remove". */
export function parseAdsId(input: string): GoogleIdResult {
  const text = input.trim();
  if (!text) return { ok: true, id: null };
  const match = text.toUpperCase().match(/\bAW-[0-9]{6,15}\b/);
  if (match) return { ok: true, id: match[0] };
  if (/\bGTM-[A-Z0-9]+/i.test(text)) return { ok: false, reason: "gtm" };
  return { ok: false, reason: "invalid" };
}

/**
 * The conversion label of the Ads purchase action. Google shows it as `AW-123456789/AbC-dEfGh`; the
 * label is the part after the "/", so a pasted full `send_to` value is accepted too. Labels are
 * case-sensitive, so the case is kept.
 */
export function parseAdsLabel(input: string): GoogleIdResult {
  const text = input.trim();
  if (!text) return { ok: true, id: null };
  const sendTo = text.match(/AW-[0-9]{6,15}\/([A-Za-z0-9_-]{4,64})/i);
  const label = sendTo ? sendTo[1] : text;
  if (ADS_LABEL_PATTERN.test(label)) return { ok: true, id: label };
  return { ok: false, reason: "invalid" };
}
