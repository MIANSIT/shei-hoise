"use client";

import { Building2, CheckCircle2, MessageCircle } from "lucide-react";
import { PlanPoints } from "@/app/components/common/PlanPoints";
import { useTranslation } from "@/lib/hook/useTranslation";
import { CONTACT_INFO } from "@/lib/store/contact";
import { buildWhatsAppUrl } from "@/lib/utils/whatsappLink";

/**
 * A plan whose price we agree with each shop (Enterprise): no price and no checkout, only a way
 * to message us. Drawn for plans where `isCustomPriced` is true, so making the plan public or
 * private in the admin panel shows or hides it.
 */
export function EnterprisePlanCard({ isCurrent = false }: { isCurrent?: boolean }) {
  const t = useTranslation();
  const whatsAppUrl = buildWhatsAppUrl({ phone: CONTACT_INFO.phone, greeting: t.plans.enterpriseGreeting });

  return (
    <div
      className={`relative flex flex-col gap-5 rounded-2xl border bg-card p-6 sm:p-8 ${
        isCurrent ? "border-violet-400 shadow-lg ring-2 ring-violet-300" : "border-border shadow-sm"
      }`}
    >
      {isCurrent && (
        <span className="absolute -top-3.5 left-1/2 flex -translate-x-1/2 items-center gap-1 whitespace-nowrap rounded-full bg-violet-600 px-3.5 py-1 text-xs font-semibold text-white shadow-sm">
          <CheckCircle2 className="h-3 w-3" aria-hidden="true" /> {t.admin.subCurrentPlan}
        </span>
      )}
      <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-muted">
        <Building2 className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
      </div>
      <div>
        <h3 className="text-lg font-bold text-foreground">{t.plans.enterpriseName}</h3>
        <p className="mt-1 text-sm text-muted-foreground">{t.plans.enterpriseTagline}</p>
      </div>
      <div>
        <p className="text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">{t.plans.enterprisePrice}</p>
        <p className="mt-1 text-sm text-muted-foreground">{t.plans.enterprisePriceNote}</p>
      </div>
      <div className="flex-1">
        <PlanPoints points={t.plans.enterprisePoints} summary={t.plans.enterpriseIncludes} />
      </div>
      {/* antd resets link colours inside the dashboard, hence the "!" overrides. */}
      <a
        href={whatsAppUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-foreground! py-3 text-sm font-semibold text-background! transition-opacity hover:opacity-90"
      >
        <MessageCircle className="h-4 w-4" aria-hidden="true" />
        {t.plans.enterpriseCta}
      </a>
    </div>
  );
}
