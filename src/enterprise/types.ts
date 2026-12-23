import type { StoreHomeData } from "@/lib/queries/storefront/getStoreHomeData";

/**
 * Props every enterprise landing page receives. `data` is the same data the
 * standard store home page gets, so a landing page can reuse any of it.
 */
export interface EnterpriseLandingProps {
  storeSlug: string;
  data: StoreHomeData;
}
