import type { useTranslation } from "@/lib/hook/useTranslation";

type Translations = ReturnType<typeof useTranslation>;

/** One selling point: a problem the shop owner has, then how the plan solves it. */
export interface PlanPoint {
  readonly problem: string;
  readonly solution: string;
}

export interface PlanCopy {
  tagline: string;
  points: readonly PlanPoint[];
}

/**
 * The written text for the plans we sell. Update it together with the plan's features in the admin panel.
 * @returns null for any other plan (such as a private deal), which lists its features and limits instead
 */
export function getPlanCopy(slug: string, t: Translations): PlanCopy | null {
  if (slug === "free") return { tagline: t.plans.freeTagline, points: t.plans.freePoints };
  if (slug === "pro") return { tagline: t.plans.proTagline, points: t.plans.proPoints };
  return null;
}
