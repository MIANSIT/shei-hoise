import type { ComponentType } from "react";
import type { EnterpriseLandingProps } from "@/enterprise/types";
import { PawfectLanding } from "@/enterprise/pawfectbd/Landing";

/**
 * Custom landing page per enterprise store, keyed by `store_slug`.
 *
 * A store listed here gets this component instead of the standard store home
 * page, both on its own domain ("/") and at sheihoise.com/<slug>. Stores not
 * listed keep the standard home page.
 *
 * To add one: copy src/enterprise/_template/ to src/enterprise/<slug>/,
 * edit it, and add a line below, e.g.
 *   import { AcmeLanding } from "@/enterprise/acme/Landing";
 *   acme: AcmeLanding,
 */
export const ENTERPRISE_LANDINGS: Readonly<Record<string, ComponentType<EnterpriseLandingProps>>> = {
  pawfectbd: PawfectLanding,
};
