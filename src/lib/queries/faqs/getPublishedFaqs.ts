import { supabaseAdmin } from "@/lib/supabase/admin";
import type { Faq, FaqPage } from "@/lib/types/faq";
import { sanitizeHtml } from "@/lib/utils/sanitizeHtml";

// Rows still carrying a "[[PLACEHOLDER: …]]" note are drafts waiting on facts
// from the owner — never show them publicly, even if they get published early.
const PLACEHOLDER_MARKER = "[[PLACEHOLDER";

/**
 * Published FAQs for the public landing page, in display order. Read with the
 * service role on the server so the page works regardless of RLS on `faqs`;
 * only published rows are ever selected.
 * @param page only the FAQs the admin put on this page
 * @returns the FAQs with their answers as safe HTML, or an empty list if the query fails (the section then hides)
 */
export async function getPublishedFaqs(page: FaqPage): Promise<Faq[]> {
  const { data, error } = await supabaseAdmin
    .from("faqs")
    .select("id, question_en, answer_en, question_bn, answer_bn, sort_order, is_published")
    .eq("is_published", true)
    .eq("page", page)
    .order("sort_order", { ascending: true });

  if (error) {
    console.error("[getPublishedFaqs]", error.message);
    return [];
  }

  // Answers are rich text from the admin panel; only the editor's own tags reach the page.
  return ((data ?? []) as Faq[])
    .filter(
      (faq) =>
        !faq.answer_en.includes(PLACEHOLDER_MARKER) && !faq.answer_bn.includes(PLACEHOLDER_MARKER),
    )
    .map((faq) => ({ ...faq, answer_en: sanitizeHtml(faq.answer_en), answer_bn: sanitizeHtml(faq.answer_bn) }));
}
