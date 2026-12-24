"use client";
import { storeBase } from "@/lib/utils/storePath";

import Image from "next/image";
import { HoverPrefetchLink } from "@/app/components/common/HoverPrefetchLink";
import { useTranslation } from "@/lib/hook/useTranslation";
import type { EnterpriseLandingProps } from "@/enterprise/types";

/**
 * Starting point for an enterprise landing page. Copy this folder to
 * src/enterprise/<store-slug>/, change it freely, then register it in
 * src/enterprise/landings.tsx.
 *
 * It renders inside the store layout, so the store header, footer, theme,
 * pixels and WhatsApp button are already there. Link with the slug prefix
 * (`${storeBase(storeSlug)}/shop`): it works on sheihoise.com and on the store's own
 * domain.
 */
export function TemplateLanding({ storeSlug, data }: EnterpriseLandingProps) {
  const t = useTranslation();
  const { store, categories } = data;

  return (
    <div className="pt-24">
      <section className="relative isolate overflow-hidden">
        {store.banner_url && (
          <Image
            src={store.banner_url}
            alt=""
            fill
            priority
            fetchPriority="high"
            sizes="100vw"
            className="-z-10 object-cover opacity-30"
          />
        )}
        <div className="mx-auto max-w-5xl px-6 py-24 text-center">
          <h1 className="text-4xl font-bold tracking-tight sm:text-6xl">{store.store_name}</h1>
          {store.short_description && (
            <p className="mx-auto mt-6 max-w-2xl text-lg text-muted-foreground">
              {store.short_description}
            </p>
          )}
          <HoverPrefetchLink
            href={`${storeBase(storeSlug)}/shop`}
            className="mt-10 inline-flex rounded-full bg-primary px-8 py-3 font-semibold text-primary-foreground"
          >
            {t.home.shopAll}
          </HoverPrefetchLink>
        </div>
      </section>

      {categories.length > 0 && (
        <section className="mx-auto max-w-6xl px-6 py-16">
          <h2 className="mb-8 text-2xl font-semibold">{t.home.shopByCategory}</h2>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {categories.slice(0, 8).map((category) => (
              <HoverPrefetchLink
                key={category.id}
                href={`${storeBase(storeSlug)}/category/${encodeURIComponent(category.slug)}`}
                className="rounded-2xl border p-6 text-center font-medium hover:bg-muted"
              >
                {category.name}
              </HoverPrefetchLink>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
