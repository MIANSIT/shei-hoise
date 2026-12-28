"use client";

import { useLanguageStore } from "@/lib/store/languageStore";
import { toLocalDigits } from "@/lib/i18n/numeral";
import type { Lang } from "@/lib/i18n/translations";
import { HOME3_COPY, type Home3Copy } from "./home3Copy";

const GROUPING = new Intl.NumberFormat("en-IN");

interface Home3Helpers {
  lang: Lang;
  copy: Home3Copy;
  /** A whole number, grouped, in the page's digits. */
  num: (value: number) => string;
  /** Taka amount, grouped, in the page's digits. */
  tk: (value: number) => string;
}

/**
 * The /home3 words in the visitor's language, plus number formatters that
 * write Bengali digits in Bangla.
 * @returns copy, lang and the two formatters
 */
export function useHome3(): Home3Helpers {
  const lang = useLanguageStore((s) => s.lang);
  const num = (value: number) => toLocalDigits(GROUPING.format(Math.round(value)), lang);
  return { lang, copy: HOME3_COPY[lang], num, tk: (value: number) => `৳${num(value)}` };
}

/** Puts values into a "{n}" style template. */
export function fill(template: string, values: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (whole, key: string) => values[key] ?? whole);
}
