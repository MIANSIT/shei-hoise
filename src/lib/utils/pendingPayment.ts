/**
 * The unpaid online orders placed on this device, per shop, so the storefront can lead the shopper back to each one.
 * A shopper may have several waiting at once, so this is a short list of pay-page codes, newest first.
 */
const LIST_KEY = (storeSlug: string) => `sh-pending-pays:${storeSlug}`;
// The first version kept only one code here. It is still read, so nobody loses a waiting order after an update.
const OLD_KEY = (storeSlug: string) => `sh-pending-pay:${storeSlug}`;
const MAX_KEPT = 10;

function read(storeSlug: string): string[] {
  try {
    const raw = localStorage.getItem(LIST_KEY(storeSlug));
    const list: unknown = raw ? JSON.parse(raw) : [];
    const tokens = Array.isArray(list) ? list.filter((item): item is string => typeof item === "string") : [];
    const old = localStorage.getItem(OLD_KEY(storeSlug));
    return old && !tokens.includes(old) ? [...tokens, old] : tokens;
  } catch {
    return [];
  }
}

function write(storeSlug: string, tokens: string[]): void {
  try {
    localStorage.setItem(LIST_KEY(storeSlug), JSON.stringify(tokens.slice(0, MAX_KEPT)));
    localStorage.removeItem(OLD_KEY(storeSlug));
  } catch {
    // Storage can be blocked (private mode); the payment page link still works.
  }
}

/** Adds an unpaid order's code to the front of the list (or moves it there). */
export function rememberPayment(storeSlug: string, token: string): void {
  write(storeSlug, [token, ...read(storeSlug).filter((existing) => existing !== token)]);
}

/** Every unpaid order's code kept on this device for the shop, newest first. */
export function pendingPayments(storeSlug: string): string[] {
  return read(storeSlug);
}

/** Drops one order's code once it is paid, cancelled or gone. The other waiting orders stay. */
export function forgetPayment(storeSlug: string, token: string): void {
  write(storeSlug, read(storeSlug).filter((existing) => existing !== token));
}
