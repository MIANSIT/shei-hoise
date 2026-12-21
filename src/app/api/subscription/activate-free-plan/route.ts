import { createClient } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { z } from "zod";
import { requirePermission, logActivityForCurrentUser } from "@/lib/permissions/server";
import { isFreePlan } from "@/lib/utils/billingCycle";
import { isCustomPriced } from "@/lib/utils/customPricing";

const activateFreePlanSchema = z.object({
  plan_id: z.string().uuid(),
});

/** Moves the caller's store onto a free plan right away: no payment, no invoice, no end date. */
export async function POST(req: Request) {
  try {
    const { plan_id } = activateFreePlanSchema.parse(await req.json());

    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });

    const { data: dbUser } = await supabase
      .from("users")
      .select("store_id, user_type")
      .eq("id", user.id)
      .maybeSingle();

    // The plan is the owner's decision; staff only when the owner gave their role "Plan & billing: edit".
    if (dbUser?.user_type === "store_staff") {
      const allowed = await requirePermission("billing.edit");
      if (!allowed.ok) {
        return Response.json({ error: "Only the store owner, or staff the owner allowed, can change the plan" }, { status: 403 });
      }
    } else if (dbUser?.user_type !== "store_owner") {
      return Response.json({ error: "Only a store owner can change the plan" }, { status: 403 });
    }

    const storeId = dbUser.store_id;
    if (!storeId) {
      return Response.json({ error: "No store found for this account" }, { status: 400 });
    }

    // Public and active only: private ৳0 plans (the trial, special deals) are given out by the super admin.
    const { data: plan, error: planError } = await supabaseAdmin
      .from("subscription_plans")
      .select("id, name, price_monthly, price_half_yearly, price_yearly, features")
      .eq("id", plan_id)
      .eq("is_active", true)
      .eq("is_public", true)
      .eq("is_default_trial_plan", false)
      .maybeSingle();

    if (planError || !plan) {
      return Response.json({ error: "Plan not found" }, { status: 404 });
    }
    // Its price columns are ৳0 because the price is agreed per shop, not because it is free.
    if (isCustomPriced(plan)) {
      return Response.json({ error: "This plan is custom-priced. Contact us to get started." }, { status: 400 });
    }
    if (!isFreePlan(plan)) {
      return Response.json({ error: "This plan needs a payment" }, { status: 400 });
    }

    const { data: existingSub, error: subLookupError } = await supabaseAdmin
      .from("store_subscriptions")
      .select("id")
      .eq("store_id", storeId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (subLookupError) {
      return Response.json({ error: subLookupError.message }, { status: 400 });
    }

    // A payment under review would switch the plan again once approved, so it has to be settled first.
    if (existingSub) {
      const { data: pendingInvoices, error: pendingError } = await supabaseAdmin
        .from("subscription_invoices")
        .select("id, invoice_number")
        .eq("subscription_id", existingSub.id)
        .eq("status", "submitted")
        .limit(1);

      if (pendingError) {
        return Response.json({ error: pendingError.message }, { status: 400 });
      }
      if (pendingInvoices.length > 0) {
        return Response.json(
          { error: `Your payment ${pendingInvoices[0].invoice_number} is being checked. Wait for the review before switching to a free plan.` },
          { status: 409 },
        );
      }
    }

    const now = new Date().toISOString();
    // Every date is cleared: getSubscriptionAccessState treats "no end date" as open, so a free plan never locks.
    const freeSubscription = {
      plan_id: plan.id,
      status: "active",
      billing_cycle: "monthly",
      started_at: now,
      current_period_start: now,
      current_period_end: null,
      expires_at: null,
      trial_ends_at: null,
      canceled_at: null,
      cancels_at_period_end: false,
    };

    const { error: saveError } = existingSub
      ? await supabaseAdmin
          .from("store_subscriptions")
          .update(freeSubscription)
          .eq("id", existingSub.id)
          .eq("store_id", storeId)
      : await supabaseAdmin
          .from("store_subscriptions")
          .insert({ ...freeSubscription, store_id: storeId, user_id: user.id });

    if (saveError) {
      return Response.json({ error: saveError.message }, { status: 400 });
    }

    await logActivityForCurrentUser({
      action: "billing.plan_selected",
      entityType: "subscription",
      entityId: existingSub?.id ?? null,
      summary: `Switched to the ${plan.name} plan`,
    }).catch(() => {});

    return Response.json({ success: true }, { status: 200 });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return Response.json({ error: "Validation failed", details: error.issues }, { status: 400 });
    }
    return Response.json({ error: "Internal server error" }, { status: 500 });
  }
}
