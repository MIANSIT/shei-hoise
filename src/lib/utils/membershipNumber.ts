/**
 * Membership numbers look like  Paw-226-003 :  prefix - branch code + 2-digit year - running count.
 * Pure helpers, shared by the server (which reads the numbers already used) and the form.
 */

const COUNT_WIDTH = 3;

/** The part of the number that stays the same for one branch in one year, e.g. "Paw-226-". */
export function numberBase(prefix: string, branchCode: string, yearTwoDigits: string): string {
  const middle = `${branchCode.trim()}${yearTwoDigits}`;
  return `${[prefix.trim(), middle].filter(Boolean).join("-")}-`;
}

export interface NumberSuggestion {
  /** The number to offer next, e.g. Paw-226-003. */
  next: string;
  /** The highest number already used under the same base, or null when there is none. */
  last: string | null;
}

/** The next number under `base`, counting on from the highest all-digit ending among `used`. */
export function suggestNumber(base: string, used: readonly string[]): NumberSuggestion {
  const lowerBase = base.toLowerCase();
  let highest = 0;
  let last: string | null = null;
  let width = COUNT_WIDTH;

  for (const number of used) {
    if (!number.toLowerCase().startsWith(lowerBase)) continue;
    const ending = number.slice(base.length);
    if (!/^\d+$/.test(ending)) continue;
    const count = Number(ending);
    if (count >= highest) {
      highest = count;
      last = number;
      width = Math.max(COUNT_WIDTH, ending.length);
    }
  }
  return { next: `${base}${String(highest + 1).padStart(width, "0")}`, last };
}
