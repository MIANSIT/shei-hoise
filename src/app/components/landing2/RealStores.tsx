"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight, Store as StoreIcon } from "lucide-react";
import { useLanguageStore } from "@/lib/store/languageStore";
import { storeHome } from "@/lib/utils/storePath";
import type { Store } from "@/lib/queries/stores/getallStores";
import { SectionEyebrow } from "@/app/components/landing/SectionEyebrow";
import { HOME2_COPY } from "./home2Copy";
import styles from "./home2.module.css";

interface RealStoresProps {
  stores: readonly Store[];
}

/** Live shops on the platform, each linking to its storefront. Hidden when there are none. */
export function RealStores({ stores }: RealStoresProps) {
  const lang = useLanguageStore((s) => s.lang);
  const copy = HOME2_COPY[lang].stores;
  if (stores.length === 0) return null;

  return (
    <section className={`${styles.section} ${styles.storesSection}`}>
      <div className="relative mx-auto max-w-6xl px-4 py-16 md:px-8 md:py-24">
        <div className="mx-auto max-w-2xl text-center">
          <SectionEyebrow>{copy.eyebrow}</SectionEyebrow>
          <h2 className={styles.title}>{copy.title}</h2>
          <p className={styles.sub}>{copy.sub}</p>
        </div>
        <div className="mt-10 flex flex-wrap justify-center gap-4">
          {stores.map((store) => {
            // The plain URL: a time-stamped one differs between server and browser
            // render and never caches.
            const logo = store.logo_url || null;
            return (
              <Link
                key={store.id}
                href={storeHome(store.store_slug)}
                target="_blank"
                rel="noopener"
                className={`${styles.storeCard} w-[calc(50%-0.5rem)] sm:w-[calc(33.333%-0.7rem)] lg:w-[calc(25%-0.75rem)]`}
              >
                <span className={styles.storeLogo}>
                  {logo ? (
                    <Image src={logo} alt="" fill sizes="72px" className="object-contain p-1.5" />
                  ) : (
                    <StoreIcon className="m-auto h-full w-7" style={{ color: "#059669" }} aria-hidden="true" />
                  )}
                </span>
                <span className="line-clamp-1 font-bold">{store.store_name}</span>
                <span className={`inline-flex items-center gap-1 ${styles.storeLink}`}>
                  {copy.visit}
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
              </Link>
            );
          })}
        </div>
      </div>
    </section>
  );
}
