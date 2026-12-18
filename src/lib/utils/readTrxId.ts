/**
 * Reads a bKash / Nagad / bank payment screenshot in the shopper's browser: the transaction ID and any amounts shown.
 * The reader is large, so it is loaded only when a screenshot is picked, and it runs once for both.
 */
export interface ScreenshotReading {
  /** The TrxID, or null when none could be read. */
  trxId: string | null;
  /** Money amounts printed with two decimals (for example 3,000.00). Empty when none could be read. */
  amounts: number[];
}

export async function readScreenshot(file: File): Promise<ScreenshotReading> {
  const { recognize } = await import("tesseract.js");
  const { data } = await recognize(file, "eng");
  return { trxId: findTrxId(data.text), amounts: findAmounts(data.text) };
}

/** Picks the TrxID out of the screenshot's text: after its label first, else a lone 10-character code. */
export function findTrxId(text: string): string | null {
  const upper = text.toUpperCase();
  const labelled = upper.match(/(?:TR[XK]\s*ID|TXN\s*ID|TRANSACTION\s*(?:ID|NO|NUMBER))\s*[:#.\-]?\s*([A-Z0-9]{8,20})/);
  if (labelled) return labelled[1];
  const lone = upper.match(/\b(?=[A-Z0-9]*\d)(?=[A-Z0-9]*[A-Z])[A-Z0-9]{10}\b/);
  return lone ? lone[0] : null;
}

/**
 * Money amounts in the text. Only numbers with exactly two decimals count (3,000.00), because phone numbers,
 * dates and merchant IDs have none, so they are never taken for an amount. Zero is left out (a free charge line).
 */
export function findAmounts(text: string): number[] {
  const found: number[] = [];
  for (const match of text.matchAll(/(?<![\d.,])(\d{1,3}(?:,\d{3})+|\d{1,7})\.(\d{2})(?!\d)/g)) {
    const value = Number(`${match[1].replace(/,/g, "")}.${match[2]}`);
    if (Number.isFinite(value) && value > 0) found.push(value);
  }
  return found;
}

/**
 * The amount to warn about, or null. Null when nothing was read, when any amount in the screenshot equals what
 * the order needs, or when it is unclear. A warning is a hint for the shopper and the shop, never a block.
 */
export function mismatchedAmount(expected: number, amounts: number[]): number | null {
  if (amounts.length === 0) return null;
  if (amounts.some((value) => Math.abs(value - expected) < 0.5)) return null;
  return Math.max(...amounts);
}
