/**
 * Reads the transaction ID from a bKash / Nagad / bank payment screenshot, in the shopper's browser.
 * The reader is large, so it is loaded only when a screenshot is picked.
 * @returns the TrxID, or null when none could be read
 */
export async function readTrxId(file: File): Promise<string | null> {
  const { recognize } = await import("tesseract.js");
  const { data } = await recognize(file, "eng");
  return findTrxId(data.text);
}

/** Picks the TrxID out of the screenshot's text: after its label first, else a lone 10-character code. */
export function findTrxId(text: string): string | null {
  const upper = text.toUpperCase();
  const labelled = upper.match(/(?:TR[XK]\s*ID|TXN\s*ID|TRANSACTION\s*(?:ID|NO|NUMBER))\s*[:#.\-]?\s*([A-Z0-9]{8,20})/);
  if (labelled) return labelled[1];
  const lone = upper.match(/\b(?=[A-Z0-9]*\d)(?=[A-Z0-9]*[A-Z])[A-Z0-9]{10}\b/);
  return lone ? lone[0] : null;
}
