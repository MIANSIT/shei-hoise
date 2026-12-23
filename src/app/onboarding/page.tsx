"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  createUserSchema,
  CreateUserType,
} from "@/lib/schema/onboarding/user.schema";
import StoreCreateForm from "@/app/components/onboarding/form/StoreCreateForm";
import StoreCreatedOverlay from "@/app/components/onboarding/StoreCreatedOverlay";
import { createUser } from "@/lib/queries/onboarding/createUser";
import { useSheiNotification } from "@/lib/hook/useSheiNotification";
import Header from "@/app/components/common/Header";
import Footer from "@/app/components/common/Footer";
import { DomainErrorCode } from "@/lib/errors/domainErrors";
import { useTranslation } from "@/lib/hook/useTranslation";
import { supabase } from "@/lib/supabase";
import { isPlanBillingCycle } from "@/lib/utils/billingCycle";

const PLAN_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Where a new owner goes first: the checkout for the paid plan they clicked on the landing page
 * (`?plan=<id>&cycle=<cycle>`), or the shop setup when they chose Free. Read at submit time from the address bar.
 * The shop is already on Free, so skipping the checkout loses nothing.
 */
function getFirstDestination(): string {
  const params = new URLSearchParams(window.location.search);
  const planId = params.get("plan");
  if (!planId || !PLAN_ID_PATTERN.test(planId)) return "/dashboard/complete-setup";
  const cycleParam = params.get("cycle");
  const cycle = isPlanBillingCycle(cycleParam) ? cycleParam : "monthly";
  return `/dashboard/subscription/checkout?plan=${planId}&cycle=${cycle}&welcome=1`;
}

export default function StoreCreatePage() {
  const [loading, setLoading] = useState(false);
  // Held until the success sequence finishes, so the merchant sees their store
  // confirmed before the dashboard replaces the screen.
  const [createdStore, setCreatedStore] = useState<{
    name: string;
    destination: string;
  } | null>(null);
  const notify = useSheiNotification();
  const router = useRouter();
  const t = useTranslation();

  const handleCreateStore = async (values: CreateUserType) => {
    setLoading(true);
    try {
      const payload = createUserSchema.parse(values);
      await createUser(payload);
      notify.success(t.onboarding.createdSuccess);
      notify.info(t.onboarding.welcomeEmailSpamNote, { duration: 7000 });

      // Deliberately not calling resetForm() here — we redirect away right
      // after this, and resetting mid-flight cleared the form's password
      // field while the separate confirm-password field (local state, not
      // form-managed) still held the typed value, flashing a false
      // "passwords do not match" error for the instant before navigation.

      // Sign the merchant straight in instead of bouncing them to a
      // separate login page they'd have to re-enter credentials on.
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: payload.email,
        password: payload.password,
      });

      setCreatedStore({
        name: payload.store.store_name ?? "",
        destination: signInError ? "/admin-login" : getFirstDestination(),
      });
    } catch (err: unknown) {
      console.error(err);

      if (
        err instanceof Error &&
        err.message === DomainErrorCode.EMAIL_EXISTS
      ) {
        notify.error(t.onboarding.emailExists);
      } else if (
        err instanceof Error &&
        err.message === DomainErrorCode.EMAIL_NOT_VERIFIED
      ) {
        notify.error(t.onboarding.verifyRequired);
      } else {
        notify.error(t.onboarding.createFailed);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex flex-col min-h-screen">
      <Header />

      <main className="relative flex-1 overflow-y-auto bg-linear-to-b from-chart-2/4 via-background to-background">
        {/* Decorative fintech gradient wash */}
        <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
          <div className="absolute -top-40 left-1/2 h-96 w-3xl -translate-x-1/2 rounded-full bg-chart-2/15 blur-3xl" />
          <div className="absolute inset-0 bg-[linear-gradient(to_right,var(--border)_1px,transparent_1px),linear-gradient(to_bottom,var(--border)_1px,transparent_1px)] bg-size-[48px_48px] opacity-30 mask-[radial-gradient(ellipse_at_top,black,transparent_65%)]" />
          <div className="absolute -bottom-24 -right-24 h-72 w-72 rounded-full bg-badge/10 blur-3xl" />
        </div>

        <div className="relative flex justify-center px-4 py-8 sm:py-12">
          <StoreCreateForm onSubmit={handleCreateStore} loading={loading} />
        </div>
      </main>

      <Footer />

      {createdStore && (
        <StoreCreatedOverlay
          storeName={createdStore.name}
          onDone={() => router.push(createdStore.destination)}
        />
      )}
    </div>
  );
}
