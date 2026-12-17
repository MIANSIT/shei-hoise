/** The last unpaid online order placed on this device, per shop, so the storefront can lead the shopper back to it. */
const key = (storeSlug: string) => `sh-pending-pay:${storeSlug}`;

export function rememberPayment(storeSlug: string, token: string): void {
  try {
    localStorage.setItem(key(storeSlug), token);
  } catch {
    // Storage can be blocked (private mode); the payment page link still works.
  }
}

export function pendingPayment(storeSlug: string): string | null {
  try {
    return localStorage.getItem(key(storeSlug));
  } catch {
    return null;
  }
}

export function forgetPayment(storeSlug: string): void {
  try {
    localStorage.removeItem(key(storeSlug));
  } catch {
    // Nothing to clear.
  }
}
