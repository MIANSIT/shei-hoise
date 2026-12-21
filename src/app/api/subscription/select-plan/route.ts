import { createClient } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { z } from "zod";
import { sendSubscriptionRequestAdminNotice } from "@/lib/email/subscriptionAdminEmail";
import { GRACE_PERIOD_DAYS } from "@/lib/utils/subscriptionAccess";
import { requirePermission, logActivityForCurrentUser } from "@/lib/permissions/server";
import { computePeriodEnd, planPriceForCycle } from "@/lib/utils/billingCycle";
import { isCustomPriced } from "@/lib/utils/customPricing";

const selectPlanSchema = z.object({
  plan_id: z.string().uuid(),
  billing_cycle: z.enum(["monthly", "half_yearly", "yearly"]),
  invoice_number: z.string().min(1),
  payment: z.object({
    method: z.enum(["bkash", "nagad", "bank"]),
    reference: z.string().min(1, "Reference is required"),
    sender_number: z.string().min(1, "Sender number is required"),
    notes: z.string().optional(),
  }),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { plan_id, billing_cycle, invoice_number, payment } = selectPlanSchema.parse(body);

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

    if (dbUser?.user_type === "super_admin") {
      return Response.json({ error: "Admins cannot subscribe to a plan" }, { status: 403 });
    }
    // Staff carry users.store_id too, but the plan is the owner's decision: only a role the owner gave "Plan & billing: edit" may.
    if (dbUser?.user_type === "store_staff") {
      const allowed = await requirePermission("billing.edit");
      if (!allowed.ok) {
        return Response.json({ error: "Only the store owner, or staff the owner allowed, can change the plan" }, { status: 403 });
      }
    }

    const storeId = dbUser?.store_id;
    if (!storeId) {
      return Response.json({ error: "No store found for this account" }, { status: 400 });
    }

    // Existing subscription (if any) — used both to detect a plan switch and to reuse its id
    const { data: existingSub } = await supabaseAdmin
      .from("store_subscriptions")
      .select("id, plan_id, billing_cycle, current_period_end")
      .eq("store_id", storeId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    // Custom-cycle subscriptions are priced and scheduled manually by the
    // super admin — renewing the custom plan itself stays manual. Switching to
    // a different plan is allowed: it only creates a pending invoice, and the
    // subscription moves to the standard cycle once the payment is approved.
    if (existingSub?.billing_cycle === "custom" && existingSub.plan_id === plan_id) {
      return Response.json(
        { error: "Your plan is custom-priced. Contact us to renew or make changes." },
        { status: 400 },
      );
    }

    // Block duplicate pending payments on the same subscription
    if (existingSub) {
      const { data: pendingInvoice } = await supabaseAdmin
        .from("subscription_invoices")
        .select("id, invoice_number")
        .eq("subscription_id", existingSub.id)
        .in("status", ["unpaid", "submitted"])
        .maybeSingle();

      if (pendingInvoice) {
        return Response.json(
          {
            error: `You already have a pending payment (${pendingInvoice.invoice_number}). Complete or wait for review before selecting another plan.`,
            invoiceId: pendingInvoice.id,
          },
          { status: 409 },
        );
      }
    }

    // Load the plan — must be active, and public unless it's the store's current plan
    const { data: plan, error: planError } = await supabaseAdmin
      .from("subscription_plans")
      .select("id, name, price_monthly, price_half_yearly, price_yearly, currency, features, is_public, is_active")
      .eq("id", plan_id)
      .eq("is_active", true)
      .maybeSingle();

    if (planError || !plan) {
      return Response.json({ error: "Plan not found" }, { status: 404 });
    }

    if (!plan.is_public && plan.id !== existingSub?.plan_id) {
      return Response.json({ error: "Plan not found" }, { status: 404 });
    }

    // The super admin bills these with the price agreed for the shop; the owner then pays that invoice.
    if (isCustomPriced(plan)) {
      return Response.json(
        { error: "This plan is custom-priced. Contact us to start, renew or make changes." },
        { status: 400 },
      );
    }

    const amount = planPriceForCycle(plan, billing_cycle);
    // Monthly is always offered; the longer cycles only when the plan has a price for them.
    if (billing_cycle !== "monthly" && !(amount > 0)) {
      return Response.json({ error: "This billing period is not available for this plan" }, { status: 400 });
    }

    const now = new Date();

    // Renewing the same plan continues from where the current period ended, so
    // billing stays continuous: early payers keep the days they already paid
    // for, and a store renewing inside the grace window (the days after expiry
    // it was still allowed to use) pays for those days instead of getting them
    // free. Only a store lapsed past grace — already locked out — starts fresh
    // from today, so it isn't back-billed for time it couldn't use. A plan
    // switch always starts fresh from now, since it's a different price/feature set.
    const isSamePlanRenewal = existingSub?.plan_id === plan_id;
    const existingPeriodEnd = existingSub?.current_period_end ? new Date(existingSub.current_period_end) : null;
    const graceEndMs = existingPeriodEnd
      ? existingPeriodEnd.getTime() + GRACE_PERIOD_DAYS * 24 * 60 * 60 * 1000
      : 0;
    const periodStart =
      isSamePlanRenewal && existingPeriodEnd && now.getTime() <= graceEndMs
        ? existingPeriodEnd
        : now;
    const periodEnd = computePeriodEnd(periodStart, billing_cycle);

    let subscriptionId = existingSub?.id ?? null;

    // No subscription yet — create one now (status stays incomplete until the invoice is paid)
    if (!subscriptionId) {
      const { data: newSub, error: subError } = await supabaseAdmin
        .from("store_subscriptions")
        .insert({
          store_id: storeId,
          user_id: user.id,
          plan_id: plan.id,
          status: "incomplete",
          billing_cycle,
        })
        .select("id")
        .single();

      if (subError || !newSub) {
        return Response.json({ error: subError?.message ?? "Failed to create subscription" }, { status: 400 });
      }
      subscriptionId = newSub.id;
    }

    const { data: invoice, error: invoiceError } = await supabaseAdmin
      .from("subscription_invoices")
      .insert({
        invoice_number,
        subscription_id: subscriptionId,
        store_id: storeId,
        user_id: user.id,
        plan_id: plan.id,
        plan_name: plan.name,
        amount,
        currency: plan.currency,
        billing_cycle,
        status: "submitted",
        period_start: periodStart.toISOString(),
        period_end: periodEnd.toISOString(),
        due_date: now.toISOString(),
        payment_method: payment.method,
        payment_reference: payment.reference,
        sender_number: payment.sender_number,
        notes: payment.notes ?? null,
      })
      .select("id, invoice_number")
      .single();

    if (invoiceError || !invoice) {
      return Response.json({ error: invoiceError?.message ?? "Failed to create invoice" }, { status: 400 });
    }

    // Heads-up to the Shei Hoise team — best-effort, never fails the request.
    try {
      const { data: store } = await supabaseAdmin
        .from("stores")
        .select("store_name")
        .eq("id", storeId)
        .maybeSingle();
      await sendSubscriptionRequestAdminNotice({
        storeName: store?.store_name ?? storeId,
        ownerEmail: user.email ?? "",
        invoiceNumber: invoice.invoice_number,
        planName: plan.name,
        billingCycle: billing_cycle,
        amount,
        currency: plan.currency,
        paymentMethod: payment.method,
        paymentReference: payment.reference,
        senderNumber: payment.sender_number,
        notes: payment.notes,
        requestType: !existingSub ? "new" : isSamePlanRenewal ? "renewal" : "switch",
      });
    } catch (noticeErr) {
      console.error("sendSubscriptionRequestAdminNotice failed (non-fatal):", noticeErr);
    }

    // Plan changes are money: the activity log names who made the request (owner or an allowed staff member).
    await logActivityForCurrentUser({
      action: "billing.plan_selected",
      entityType: "invoice",
      entityId: invoice.id,
      summary: `Requested a plan (invoice ${invoice.invoice_number})`,
    }).catch(() => {});

    return Response.json(
      { invoiceId: invoice.id, invoiceNumber: invoice.invoice_number },
      { status: 201 },
    );
  } catch (error) {
    if (error instanceof z.ZodError) {
      return Response.json({ error: "Validation failed", details: error.issues }, { status: 400 });
    }
    return Response.json({ error: "Internal server error" }, { status: 500 });
  }
}
