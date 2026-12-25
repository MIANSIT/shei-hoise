"use client";

import { ChevronDown } from "lucide-react";
import { useTranslation } from "@/lib/hook/useTranslation";
import { useLanguageStore } from "@/lib/store/languageStore";
import type { Faq } from "@/lib/types/faq";
import { safeJsonLd } from "@/lib/utils/safeJsonLd";
import { SectionEyebrow } from "./SectionEyebrow";

interface FaqSectionProps {
  faqs: readonly Faq[];
}

/** Lists, links and headings from the admin's editor, which Tailwind would otherwise show unstyled. */
const ANSWER_CLASS =
  "mt-2 space-y-2 text-sm md:text-base text-muted-foreground leading-relaxed [&_a]:text-chart-2 [&_a]:underline [&_h2]:font-semibold [&_h2]:text-foreground [&_h3]:font-semibold [&_h3]:text-foreground [&_ol]:list-decimal [&_ol]:pl-5 [&_strong]:text-foreground [&_ul]:list-disc [&_ul]:pl-5";

const ENTITIES: Readonly<Record<string, string>> = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'", "&nbsp;": " " };

/** @returns the answer without tags, for the search engine data */
function toPlainText(html: string): string {
  return html
    .replace(/<\/(p|li|h2|h3)>|<br\s*\/?>/g, " ")
    .replace(/<[^>]+>/g, "")
    .replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (entity) => ENTITIES[entity])
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Landing-page FAQ. Every answer is real text in the server-rendered HTML
 * (native <details>, collapsed visually only), so crawlers read all of it.
 * The FAQPage JSON-LD is emitted from the same rows, always in English, to
 * match the language the page is first served in.
 */
export function FaqSection({ faqs }: FaqSectionProps) {
  const t = useTranslation();
  const lang = useLanguageStore((s) => s.lang);

  if (faqs.length === 0) return null;

  // Reading order runs down the left column, then the right.
  const half = Math.ceil(faqs.length / 2);
  const firstColumn = faqs.slice(0, half);
  const secondColumn = faqs.slice(half);

  const faqJsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((faq) => ({
      "@type": "Question",
      name: faq.question_en,
      acceptedAnswer: { "@type": "Answer", text: toPlainText(faq.answer_en) },
    })),
  };

  return (
    <section className="py-14 md:py-20 px-4 md:px-8">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd(faqJsonLd) }}
      />
      <div className="container mx-auto text-center mb-8 md:mb-10">
        <SectionEyebrow>{t.landing.faqEyebrow}</SectionEyebrow>
        <h2 className="text-3xl md:text-5xl font-extrabold tracking-tight mb-3">{t.landing.faqTitle}</h2>
        <p className="text-base md:text-lg text-muted-foreground max-w-2xl mx-auto">
          {t.landing.faqSubtitle}
        </p>
      </div>

      {/* Two independent stacks (not one grid), so opening an answer only
          moves the boxes below it in its own column. On a phone they stack. */}
      <div className="mx-auto grid max-w-[76rem] grid-cols-1 items-start gap-x-4 gap-y-3 md:grid-cols-2">
        {[firstColumn, secondColumn].map((column, index) => (
          <div key={index} className="space-y-3">
            {column.map((faq) => (
              <details
                key={faq.id}
                className="group rounded-2xl border border-border/70 bg-card px-5 py-4 transition-colors hover:border-chart-2/40 open:border-chart-2/40 open:shadow-md open:shadow-chart-2/5"
              >
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-left [&::-webkit-details-marker]:hidden">
                  <h3 className="text-sm md:text-base font-semibold">
                    {lang === "bn" ? faq.question_bn : faq.question_en}
                  </h3>
                  <ChevronDown
                    aria-hidden="true"
                    className="h-5 w-5 shrink-0 text-muted-foreground transition-transform group-open:rotate-180"
                  />
                </summary>
                {/* Sanitized in getPublishedFaqs. An old plain-text answer keeps its line breaks. */}
                <div
                  className={`${ANSWER_CLASS} ${(lang === "bn" ? faq.answer_bn : faq.answer_en).includes("<") ? "" : "whitespace-pre-line"}`}
                  dangerouslySetInnerHTML={{ __html: lang === "bn" ? faq.answer_bn : faq.answer_en }}
                />
              </details>
            ))}
          </div>
        ))}
      </div>
    </section>
  );
}
