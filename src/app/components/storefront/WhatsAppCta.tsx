"use client";

import { useTranslation } from "@/lib/hook/useTranslation";
import { buildWhatsAppUrl } from "@/lib/utils/whatsappLink";

interface WhatsAppCtaProps {
  /** The store's contact phone, as the owner typed it. The banner is hidden when empty. */
  phone: string | null | undefined;
  storeName: string;
}

/** Brand-coloured banner on the home page that opens a WhatsApp chat with the store. */
export function WhatsAppCta({ phone, storeName }: WhatsAppCtaProps) {
  const t = useTranslation();
  if (!phone || phone.replace(/\D/g, "").length < 10) return null;

  const href = buildWhatsAppUrl({
    phone,
    greeting: t.home.whatsappGreeting.replace("{store}", storeName),
  });

  return (
    <section className="pb-8 sm:pb-10">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-4 rounded-2xl bg-linear-to-r from-primary to-primary-hover px-6 py-6 text-primary-foreground sm:flex-row sm:items-center sm:justify-between sm:px-10 sm:py-8">
          <div>
            <h2 className="text-xl font-black tracking-tight sm:text-3xl">{t.home.whatsappCtaTitle}</h2>
            <p className="mt-1 text-sm opacity-90 sm:text-base">{t.home.whatsappCtaBody}</p>
          </div>
          <a
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full bg-white px-6 py-3 text-sm font-bold text-primary shadow-sm transition hover:scale-[1.02] active:scale-95"
          >
            <span className="h-2.5 w-2.5 rounded-full bg-[#25D366]" aria-hidden="true" />
            {t.home.whatsappChat}
          </a>
        </div>
      </div>
    </section>
  );
}
