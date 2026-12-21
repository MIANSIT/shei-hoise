


SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;


CREATE SCHEMA IF NOT EXISTS "public";


ALTER SCHEMA "public" OWNER TO "pg_database_owner";


COMMENT ON SCHEMA "public" IS 'standard public schema';



CREATE TYPE "public"."billing_cycle" AS ENUM (
    'monthly',
    'half_yearly',
    'yearly'
);


ALTER TYPE "public"."billing_cycle" OWNER TO "postgres";


CREATE TYPE "public"."invoice_status" AS ENUM (
    'unpaid',
    'submitted',
    'paid',
    'overdue',
    'cancelled',
    'refunded'
);


ALTER TYPE "public"."invoice_status" OWNER TO "postgres";


CREATE TYPE "public"."subscription_status" AS ENUM (
    'trialing',
    'active',
    'past_due',
    'canceled',
    'expired',
    'paused',
    'incomplete'
);


ALTER TYPE "public"."subscription_status" OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."set_updated_at"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."set_updated_at"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."sync_subscription_on_invoice_paid"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    AS $$
begin
  if new.status = 'paid' and old.status is distinct from 'paid' then
    if new.paid_at is null then
      new.paid_at := now();
    end if;

    update store_subscriptions
    set
      status = 'active',
      current_period_start = new.period_start,
      current_period_end = new.period_end,
      expires_at = new.period_end,
      updated_at = now()
    where id = new.subscription_id;
  end if;

  return new;
end;
$$;


ALTER FUNCTION "public"."sync_subscription_on_invoice_paid"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."check_customer_email_exists"("p_email" "text") RETURNS boolean
    LANGUAGE "sql" STABLE
    SET "search_path" TO 'public'
    AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.store_customers WHERE lower(email) = lower(p_email)
  );
$$;


ALTER FUNCTION "public"."check_customer_email_exists"("p_email" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."find_customer_by_email"("p_email" "text") RETURNS SETOF "public"."store_customers"
    LANGUAGE "sql" STABLE
    SET "search_path" TO 'public'
    AS $$
  SELECT * FROM public.store_customers WHERE lower(email) = lower(p_email);
$$;


ALTER FUNCTION "public"."find_customer_by_email"("p_email" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."reorder_products"("p_store_id" "uuid", "p_ordered_ids" "uuid"[]) RETURNS void
    LANGUAGE "sql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  UPDATE public.products p
  SET sort_order = x.ord - 1,
      updated_at = now()
  FROM unnest(p_ordered_ids) WITH ORDINALITY AS x(id, ord)
  WHERE p.id = x.id
    AND p.store_id = p_store_id;
$$;


ALTER FUNCTION "public"."reorder_products"("p_store_id" "uuid", "p_ordered_ids" "uuid"[]) OWNER TO "postgres";

SET default_tablespace = '';

SET default_table_access_method = "heap";


CREATE TABLE IF NOT EXISTS "public"."cart_items" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "cart_id" "uuid",
    "product_id" "uuid",
    "variant_id" "uuid",
    "quantity" integer DEFAULT 1 NOT NULL,
    "price_snapshot" numeric(10,2) NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."cart_items" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."carts" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid",
    "store_id" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."carts" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."categories" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "name" character varying(255) NOT NULL,
    "slug" character varying(255) NOT NULL,
    "description" "text",
    "parent_id" "uuid",
    "image_url" "text",
    "sort_order" integer DEFAULT 0,
    "is_active" boolean DEFAULT true,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"(),
    "store_id" "uuid",
    "show_in_store" boolean DEFAULT true NOT NULL
);


ALTER TABLE "public"."categories" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."brands" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "store_id" "uuid" NOT NULL,
    "name" character varying(255) NOT NULL,
    "slug" character varying(255) NOT NULL,
    "logo_url" "text",
    "is_active" boolean DEFAULT true NOT NULL,
    "sort_order" integer DEFAULT 0 NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."brands" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."checkout_leads" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "store_id" "uuid" NOT NULL,
    "phone" character varying(20) NOT NULL,
    "customer_name" character varying(255),
    "city" character varying(255),
    "items" "jsonb" DEFAULT '[]'::"jsonb" NOT NULL,
    "num_items" integer DEFAULT 0 NOT NULL,
    "cart_value" numeric(12,2) DEFAULT 0 NOT NULL,
    "currency" character varying(10),
    "converted_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."checkout_leads" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."contact_us" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "full_name" "text" NOT NULL,
    "email" "text" NOT NULL,
    "company_name" "text" NOT NULL,
    "message" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "source" "text" NOT NULL,
    "is_solved" boolean DEFAULT false NOT NULL,
    "phone_number" character varying
);


ALTER TABLE "public"."contact_us" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."customer_profiles" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "store_customer_id" "uuid" NOT NULL,
    "avatar_url" "text",
    "date_of_birth" "date",
    "gender" "text",
    "address" "text",
    "city" "text",
    "state" "text",
    "postal_code" "text",
    "country" "text" DEFAULT 'Bangladesh'::"text",
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"(),
    CONSTRAINT "customer_profiles_gender_check" CHECK (("gender" = ANY (ARRAY['male'::"text", 'female'::"text", 'other'::"text"])))
);


ALTER TABLE "public"."customer_profiles" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."expense_categories" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "store_id" "uuid",
    "name" character varying NOT NULL,
    "description" "text",
    "icon" character varying,
    "color" character varying,
    "is_default" boolean DEFAULT false,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"(),
    "is_active" boolean DEFAULT true NOT NULL
);


ALTER TABLE "public"."expense_categories" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."expenses" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "store_id" "uuid" NOT NULL,
    "category_id" "uuid" NOT NULL,
    "amount" numeric NOT NULL,
    "title" character varying NOT NULL,
    "description" "text",
    "expense_date" "date" DEFAULT CURRENT_DATE NOT NULL,
    "vendor_name" character varying,
    "payment_method" character varying,
    "paid_from" text,
    "platform" character varying,
    "notes" "text",
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."expenses" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."order_items" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "order_id" "uuid",
    "product_id" "uuid",
    "variant_id" "uuid",
    "product_name" character varying(255) NOT NULL,
    "variant_details" "jsonb",
    "quantity" integer NOT NULL,
    "unit_price" numeric(10,2) NOT NULL,
    "total_price" numeric(10,2) NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."order_items" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."order_tracking" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "order_id" "uuid",
    "status" character varying(20) NOT NULL,
    "message" "text",
    "location" character varying(255),
    "updated_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"(),
    CONSTRAINT "order_tracking_status_check" CHECK ((("status")::"text" = ANY (ARRAY[('pending'::character varying)::"text", ('confirmed'::character varying)::"text", ('shipped'::character varying)::"text", ('delivered'::character varying)::"text", ('cancelled'::character varying)::"text"])))
);


ALTER TABLE "public"."order_tracking" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."customer_risk_profiles" (
    "phone_number" "text" NOT NULL,
    "total_orders" integer DEFAULT 0 NOT NULL,
    "delivered_orders" integer DEFAULT 0 NOT NULL,
    "cancelled_orders" integer DEFAULT 0 NOT NULL,
    "returned_orders" integer DEFAULT 0 NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."customer_risk_profiles" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."customer_risk_store_touches" (
    "phone_number" "text" NOT NULL,
    "store_id" "uuid" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."customer_risk_store_touches" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."orders" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "order_number" character varying(50) NOT NULL,
    "customer_id" "uuid",
    "store_id" "uuid",
    "status" character varying(20) DEFAULT 'pending'::character varying,
    "subtotal" numeric(10,2) NOT NULL,
    "tax_amount" numeric(10,2) DEFAULT 0.00,
    "shipping_fee" numeric(10,2) DEFAULT 0.00,
    "total_amount" numeric(10,2) NOT NULL,
    "currency" character varying(10) DEFAULT 'BDT'::character varying,
    "payment_status" character varying(20) DEFAULT 'pending'::character varying,
    "payment_method" character varying(50),
    "shipping_address" "jsonb" NOT NULL,
    "billing_address" "jsonb",
    "notes" "text",
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"(),
    "delivery_option" "text",
    "discount_amount" numeric,
    "additional_charges" numeric,
    "fb_purchase_event_status" character varying(20) DEFAULT 'sent'::character varying,
    "courier" character varying(20),
    "whatsapp_notified_at" timestamp with time zone,
    "cash_received" numeric(10,2),
    -- [{method, amount}] when payment_method = 'split' (20261214000000), else NULL.
    "payment_split" jsonb CONSTRAINT "orders_payment_split_array_check" CHECK ("payment_split" IS NULL OR jsonb_typeof("payment_split") = 'array'),
    "order_date" date DEFAULT ((now() AT TIME ZONE 'Asia/Dhaka')::date) NOT NULL,
    "cod_settlement_id" uuid,
    "paid_at" timestamp with time zone,
    "membership_id" uuid REFERENCES "public"."customer_memberships"("id") ON DELETE SET NULL,
    "membership_discount" numeric(12,2) DEFAULT 0 NOT NULL,
    -- A return / exchange order: where the items came back from (20261221000000).
    "exchange_of_order_id" uuid REFERENCES "public"."orders"("id") ON DELETE SET NULL,
    "exchange_of_order_number" text,
    -- A courier exchange whose old items are not back in stock yet (20261222000000).
    "return_restock_pending" boolean DEFAULT false NOT NULL,
    CONSTRAINT "orders_payment_status_check" CHECK ((("payment_status")::"text" = ANY (ARRAY[('pending'::character varying)::"text", ('paid'::character varying)::"text", ('failed'::character varying)::"text", ('refunded'::character varying)::"text"]))),
    CONSTRAINT "orders_status_check" CHECK ((("status")::"text" = ANY (ARRAY[('pending'::character varying)::"text", ('confirmed'::character varying)::"text", ('shipped'::character varying)::"text", ('delivered'::character varying)::"text", ('cancelled'::character varying)::"text", ('returned'::character varying)::"text"]))),
    CONSTRAINT "orders_fb_purchase_event_status_check" CHECK ((("fb_purchase_event_status")::"text" = ANY (ARRAY[('sent'::character varying)::"text", ('held'::character varying)::"text", ('suppressed'::character varying)::"text"])))
);


ALTER TABLE "public"."orders" OWNER TO "postgres";


COMMENT ON COLUMN "public"."orders"."delivery_option" IS 'Delivery Option Like (Pathao, Courier)';


-- One row per courier payout covering several delivered COD orders at once
-- (couriers settle in a batch, not per order). orders.cod_settlement_id
-- links each covered order to the settlement its cash arrived with, so
-- Register Audit counts it exactly once, on the date actually received.
CREATE TABLE IF NOT EXISTS "public"."store_cod_settlements" (
    "id" uuid DEFAULT gen_random_uuid() NOT NULL,
    "store_id" uuid NOT NULL,
    "courier" character varying(20),
    "settlement_date" date NOT NULL,
    "total_amount" numeric(10,2) NOT NULL,
    "order_count" integer DEFAULT 0 NOT NULL,
    "note" text,
    "created_by" uuid,
    "created_at" timestamp with time zone DEFAULT now() NOT NULL
);


ALTER TABLE "public"."store_cod_settlements" OWNER TO "postgres";


COMMENT ON TABLE "public"."store_cod_settlements" IS 'One row per courier payout covering several delivered COD orders at once. orders.cod_settlement_id links each order to the settlement its cash arrived with, so Register Audit counts it exactly once, on the date it was actually received rather than the date the sale happened.';


-- The cash float an admin starts the day with, one row per store per date —
-- Register Audit adds this to the day's own cash collections to get the
-- drawer's true expected cash instead of assuming it started at zero.
CREATE TABLE IF NOT EXISTS "public"."store_register_openings" (
    "id" uuid DEFAULT gen_random_uuid() NOT NULL,
    "store_id" uuid NOT NULL,
    "register_date" date NOT NULL,
    "opening_amount" numeric(10,2) DEFAULT 0 NOT NULL,
    "created_by" uuid,
    "created_at" timestamp with time zone DEFAULT now() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);


ALTER TABLE "public"."store_register_openings" OWNER TO "postgres";


COMMENT ON TABLE "public"."store_register_openings" IS 'The cash float an admin starts the day with, one row per store per calendar date. Register Audit adds this to the day''s own cash collections (and any COD settled) to get the drawer''s true expected cash.';


-- Staff logins and role permissions (plan feature staff_accounts, limit
-- max_staff) — see 20261001000000_add_staff_accounts.sql. All three are
-- service-role only (RLS on, no policies). Permission strings live in
-- src/lib/permissions/catalog.ts; public.has_store_permission() checks them.
CREATE TABLE IF NOT EXISTS "public"."store_roles" (
    "id" uuid DEFAULT gen_random_uuid() NOT NULL PRIMARY KEY,
    "store_id" uuid NOT NULL REFERENCES "public"."stores"("id") ON DELETE CASCADE,
    "name" text NOT NULL,
    "description" text,
    "permissions" text[] DEFAULT '{}'::text[] NOT NULL,
    "limits" jsonb DEFAULT '{}'::jsonb NOT NULL,
    "is_system" boolean DEFAULT false NOT NULL,
    "created_at" timestamp with time zone DEFAULT now() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."store_staff" (
    "id" uuid DEFAULT gen_random_uuid() NOT NULL PRIMARY KEY,
    "store_id" uuid NOT NULL REFERENCES "public"."stores"("id") ON DELETE CASCADE,
    "user_id" uuid NOT NULL UNIQUE REFERENCES "public"."users"("id") ON DELETE CASCADE,
    "username" text NOT NULL UNIQUE,
    "display_name" text NOT NULL,
    "phone" text,
    "role_id" uuid NOT NULL REFERENCES "public"."store_roles"("id") ON DELETE RESTRICT,
    "all_branches" boolean DEFAULT true NOT NULL,
    "branch_ids" uuid[] DEFAULT '{}'::uuid[] NOT NULL,
    "is_active" boolean DEFAULT true NOT NULL,
    "must_change_password" boolean DEFAULT true NOT NULL,
    "failed_login_count" integer DEFAULT 0 NOT NULL,
    "locked_until" timestamp with time zone,
    "last_login_at" timestamp with time zone,
    "deactivated_at" timestamp with time zone,
    "created_by" uuid REFERENCES "public"."users"("id") ON DELETE SET NULL,
    "created_at" timestamp with time zone DEFAULT now() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

-- Branch Hubs (plan feature multi_branch, limit max_branches) — see
-- 20261002000000_add_store_branches.sql. branch_inventory is the per-branch
-- stock; product_inventory stays the store total, kept in sync both ways by
-- triggers. Service-role only (RLS on, no policies).
CREATE TABLE IF NOT EXISTS "public"."store_branches" (
    "id" uuid DEFAULT gen_random_uuid() NOT NULL PRIMARY KEY,
    "store_id" uuid NOT NULL REFERENCES "public"."stores"("id") ON DELETE CASCADE,
    "name" text NOT NULL,
    "code" text,
    "priority" integer NOT NULL,
    "address" text,
    "phone" text,
    "is_active" boolean DEFAULT true NOT NULL,
    "created_at" timestamp with time zone DEFAULT now() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT "store_branches_store_priority_key" UNIQUE ("store_id", "priority") DEFERRABLE INITIALLY DEFERRED
);

CREATE TABLE IF NOT EXISTS "public"."owner_withdrawals" (
    "id" uuid DEFAULT gen_random_uuid() NOT NULL PRIMARY KEY,
    "store_id" uuid NOT NULL REFERENCES "public"."stores"("id") ON DELETE CASCADE,
    "branch_id" uuid REFERENCES "public"."store_branches"("id") ON DELETE SET NULL,
    "amount" numeric(12,2) NOT NULL,
    "payment_method" text DEFAULT 'cash' NOT NULL,
    "withdrawal_date" date NOT NULL,
    "notes" text,
    "kind" text DEFAULT 'withdrawal' NOT NULL,
    "to_method" text,
    "created_by" uuid REFERENCES "public"."users"("id") ON DELETE SET NULL,
    "created_at" timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT "owner_withdrawals_amount_check" CHECK ("amount" > 0)
);

CREATE TABLE IF NOT EXISTS "public"."customer_refunds" (
    "id" uuid DEFAULT gen_random_uuid() NOT NULL PRIMARY KEY,
    "store_id" uuid NOT NULL REFERENCES "public"."stores"("id") ON DELETE CASCADE,
    "branch_id" uuid REFERENCES "public"."store_branches"("id") ON DELETE SET NULL,
    "order_id" uuid REFERENCES "public"."orders"("id") ON DELETE SET NULL,
    "refund_amount" numeric(12,2) NOT NULL,
    "payment_method" text DEFAULT 'cash' NOT NULL,
    "refund_date" date NOT NULL,
    "received_amount" numeric(12,2) DEFAULT 0 NOT NULL,
    "received_date" date,
    "notes" text,
    "created_by" uuid REFERENCES "public"."users"("id") ON DELETE SET NULL,
    "created_at" timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT "customer_refunds_amount_check" CHECK ("refund_amount" > 0),
    CONSTRAINT "customer_refunds_received_check" CHECK ("received_amount" >= 0)
);

CREATE TABLE IF NOT EXISTS "public"."suppliers" (
    "id" uuid DEFAULT gen_random_uuid() NOT NULL PRIMARY KEY,
    "store_id" uuid NOT NULL REFERENCES "public"."stores"("id") ON DELETE CASCADE,
    "name" text NOT NULL,
    "phone" text,
    "email" text,
    "address" text,
    "notes" text,
    "is_active" boolean DEFAULT true NOT NULL,
    "created_at" timestamp with time zone DEFAULT now() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."supplier_ledger" (
    "id" uuid DEFAULT gen_random_uuid() NOT NULL PRIMARY KEY,
    "store_id" uuid NOT NULL REFERENCES "public"."stores"("id") ON DELETE CASCADE,
    "supplier_id" uuid NOT NULL REFERENCES "public"."suppliers"("id") ON DELETE CASCADE,
    "kind" text NOT NULL,
    "amount" numeric(12,2) NOT NULL,
    "entry_date" date NOT NULL,
    "payment_method" text,
    "note" text,
    "paid_from" text,
    "branch_id" uuid REFERENCES "public"."store_branches"("id") ON DELETE SET NULL,
    "created_by" uuid REFERENCES "public"."users"("id") ON DELETE SET NULL,
    "created_at" timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT "supplier_ledger_kind_check" CHECK ("kind" IN ('bill', 'payment')),
    CONSTRAINT "supplier_ledger_amount_check" CHECK ("amount" > 0)
);

-- Customer memberships (see migration 20261107000000). The store makes levels,
-- gives a customer a level by hand and types the membership number itself.
CREATE TABLE IF NOT EXISTS "public"."membership_plans" (
    "id" uuid DEFAULT gen_random_uuid() NOT NULL PRIMARY KEY,
    "store_id" uuid NOT NULL REFERENCES "public"."stores"("id") ON DELETE CASCADE,
    "name" text NOT NULL,
    "is_active" boolean DEFAULT true NOT NULL,
    "sort_order" integer DEFAULT 0 NOT NULL,
    "min_spend" numeric(12,2) CHECK ("min_spend" IS NULL OR "min_spend" > 0),
    "number_prefix" text,
    "created_at" timestamp with time zone DEFAULT now() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."membership_plan_benefits" (
    "id" uuid DEFAULT gen_random_uuid() NOT NULL PRIMARY KEY,
    "store_id" uuid NOT NULL REFERENCES "public"."stores"("id") ON DELETE CASCADE,
    "plan_id" uuid NOT NULL REFERENCES "public"."membership_plans"("id") ON DELETE CASCADE,
    "label" text NOT NULL,
    "discount_percent" numeric(5,2) NOT NULL,
    "category_ids" uuid[] DEFAULT '{}' NOT NULL,
    "sort_order" integer DEFAULT 0 NOT NULL,
    CONSTRAINT "membership_plan_benefits_percent_check" CHECK ("discount_percent" > 0 AND "discount_percent" <= 100)
);

-- Each store's membership card picture, where the name and number go on it, and
-- the welcome email wording (see migration 20261111).
CREATE TABLE IF NOT EXISTS "public"."membership_card_designs" (
    "store_id" uuid NOT NULL PRIMARY KEY REFERENCES "public"."stores"("id") ON DELETE CASCADE,
    "blank_path" text,
    "image_width" integer,
    "image_height" integer,
    "name_slot" jsonb,
    "number_slot" jsonb,
    "email_enabled" boolean DEFAULT true NOT NULL,
    "email_brand" jsonb DEFAULT '{}'::jsonb NOT NULL,
    "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."customer_memberships" (
    "id" uuid DEFAULT gen_random_uuid() NOT NULL PRIMARY KEY,
    "store_id" uuid NOT NULL REFERENCES "public"."stores"("id") ON DELETE CASCADE,
    "customer_id" uuid NOT NULL REFERENCES "public"."store_customers"("id") ON DELETE CASCADE,
    "plan_id" uuid NOT NULL REFERENCES "public"."membership_plans"("id") ON DELETE RESTRICT,
    "membership_number" text NOT NULL,
    "starts_on" date NOT NULL,
    "ends_on" date,
    "notes" text,
    "source" text DEFAULT 'manual' NOT NULL CHECK ("source" IN ('manual', 'auto')),
    "welcome_email_to" text,
    "welcome_email_sent_at" timestamp with time zone,
    "welcome_email_error" text,
    "branch_id" uuid REFERENCES "public"."store_branches"("id") ON DELETE SET NULL,
    "assigned_by" uuid REFERENCES "public"."users"("id") ON DELETE SET NULL,
    "created_at" timestamp with time zone DEFAULT now() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT "customer_memberships_dates_check" CHECK ("ends_on" IS NULL OR "ends_on" >= "starts_on")
);

CREATE TABLE IF NOT EXISTS "public"."branch_inventory" (
    "id" uuid DEFAULT gen_random_uuid() NOT NULL PRIMARY KEY,
    "store_id" uuid NOT NULL REFERENCES "public"."stores"("id") ON DELETE CASCADE,
    "branch_id" uuid NOT NULL REFERENCES "public"."store_branches"("id") ON DELETE CASCADE,
    "product_id" uuid NOT NULL REFERENCES "public"."products"("id") ON DELETE CASCADE,
    "variant_id" uuid REFERENCES "public"."product_variants"("id") ON DELETE CASCADE,
    "quantity_available" integer DEFAULT 0 NOT NULL,
    "quantity_reserved" integer DEFAULT 0 NOT NULL,
    "low_stock_threshold" integer DEFAULT 5 NOT NULL,
    "created_at" timestamp with time zone DEFAULT now() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."branch_stock_transfers" (
    "id" uuid DEFAULT gen_random_uuid() NOT NULL PRIMARY KEY,
    "store_id" uuid NOT NULL REFERENCES "public"."stores"("id") ON DELETE CASCADE,
    "transfer_number" text NOT NULL DEFAULT '',
    "from_branch_id" uuid NOT NULL REFERENCES "public"."store_branches"("id") ON DELETE RESTRICT,
    "to_branch_id" uuid NOT NULL REFERENCES "public"."store_branches"("id") ON DELETE RESTRICT,
    "status" text DEFAULT 'draft' NOT NULL,
    "note" text,
    "created_by" uuid, "sent_by" uuid, "received_by" uuid,
    "sent_at" timestamp with time zone, "received_at" timestamp with time zone, "cancelled_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT now() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."branch_stock_transfer_items" (
    "id" uuid DEFAULT gen_random_uuid() NOT NULL PRIMARY KEY,
    "transfer_id" uuid NOT NULL REFERENCES "public"."branch_stock_transfers"("id") ON DELETE CASCADE,
    "product_id" uuid NOT NULL REFERENCES "public"."products"("id") ON DELETE RESTRICT,
    "variant_id" uuid REFERENCES "public"."product_variants"("id") ON DELETE RESTRICT,
    "quantity" integer NOT NULL CHECK ("quantity" > 0),
    "product_name" text,
    "variant_name" text
);

-- stock_movements also gets "branch_id" uuid (null for stores without branches).

-- Money Book — 20261115000000_add_money_book.sql, owners and investors — 20261116000000_add_money_partners.sql.
--   money_opening_balances (id, store_id, branch_id, line [cash|mobile_banking|card|bank_transfer|online|other|
--     fixed_assets|loans], amount, as_of_date, created_by, updated_at); unique per store, branch and line
--   money_entries (id, store_id, branch_id, kind in|out, entry_type [owner_investment|loan_received|other_income|
--     cash_over | loan_repayment|equipment_purchase|cash_short], amount, payment_method, entry_date, note, meta,
--     partner_id, created_by, created_at)
--   money_partners (id, store_id, name, kind owner|investor); expenses and supplier_ledger gain funder_id and
--     funder_treatment (capital|loan), used when paid_from = 'outside'
--   Owner-only SELECT policies; writes through owner-only server actions.

-- Investor money — 20261201000000_investor_money.sql. Replaces the Money Book (its tables stay but are hidden and not counted).
--   money_start (id, store_id, branch_id, method [cash|mobile_banking|bank_transfer], amount, as_of_date, created_by,
--     updated_at); unique per store, branch and method. The earliest as_of_date is the day the new system started.
--   investor_deals (id, store_id, partner_id -> money_partners, kind [loan|profit_share|payback], profit_share_pct
--     (profit_share only), note, created_by, created_at)
--   investor_entries (id, store_id, deal_id, entry_type [put_in|previous_in|repay|pay_back|profit_share_paid|interest], amount, entry_date,
--     pay_from [business|investor] (null for put_in), payment_method, branch_id, period_month 'YYYY-MM' (profit_share_paid
--     only), note, created_by, created_at)
--   Payments from the Investor account on expenses and supplier bills keep using paid_from = 'outside' + funder_id.
--   investor_deal_rates (id, store_id, deal_id, from_month 'YYYY-MM', profit_share_pct, created_by, created_at) — 20261204000000_investor_share_rates.sql:
--     a change of a profit share percent from a month on; unique per deal and month. branch_money_transfers — 20261203000000; store_cod_settlements.payment_method — 20261202000000.
--   Owner-only SELECT policies; writes through owner-only server actions.

-- Purchases — 20261114000000_add_purchases.sql. One delivery from one supplier.
--   purchases (id, store_id, branch_id, supplier_id, bill_no, purchase_date, due_date,
--     status draft|ordered|received|cancelled, total, note, attachment_url, created_by,
--     created_at, received_at); unique (store_id, supplier_id, lower(bill_no)) unless cancelled
--   purchase_items (id, purchase_id, store_id, product_id, variant_id, product_name,
--     variant_name, quantity_ordered, quantity_received, unit_cost, cost_before, cost_after)
--   suppliers."payment_terms_days" integer; supplier_ledger."purchase_id" uuid;
--   stock_movements."purchase_id" uuid  (all optional; old rows untouched)
--   receive_purchase(...) adds stock, sets weighted-average cost, adds the bill and any
--     "paid now" payment in one transaction. service_role only.

-- Invoice price — 20261209000000_order_item_invoice_price.sql:
--   order_items."invoice_unit_price" numeric(10,2) NULL — the per-unit price printed on the invoice when a
--   Quick Sale line was sold at a changed MRP. unit_price keeps the product's own price; the difference
--   ((invoice_unit_price - unit_price) * quantity) is part of orders.additional_charges.

-- Order line cost — 20261205000000_order_line_cost_snapshot.sql. Triggers only: fill_order_item_cost (BEFORE INSERT on
--   order_items fills a missing cost_price from the variant or product TP), backfill_order_costs_from_product / _variant
--   (AFTER UPDATE OF tp_price: a TP added where there was none fills old lines of that product or variant that have no
--   cost, closed months skipped, never blocks the TP save).

-- Month close — 20261120000000_add_period_closes.sql. One new table:
--   period_closes(id, store_id, branch_id NULL = whole store, period_start, period_end,
--     snapshot jsonb (Profit & Loss + balance + vendor figures + cash at the moment of
--     closing), closed_by, closed_at). One row per store, branch scope and month end.
--     RLS on with no policy: read and written only by server actions (service_role).

-- Locking a closed month — 20261121000000_lock_closed_months.sql. Functions and triggers only:
--   is_period_closed(store, branch, date) -> boolean  (SECURITY DEFINER; reads period_closes)
--   enforce_closed_period('date_column')  BEFORE INSERT/UPDATE/DELETE trigger "trg_closed_period" on
--     expenses, supplier_ledger, purchases, money_entries, customer_payments, customer_refunds,
--     owner_withdrawals, store_cod_settlements, vendor_payments, vendor_settlements, vendor_orders
--   enforce_closed_period_orders() on orders (date, branch, amounts, cancelled/returned are fixed)
--   enforce_closed_period_order_items() on order_items
--   A row dated in a closed month is refused until the month is reopened (period_closes row deleted).

-- Accrual statements — 20261113000000_accrual_statements.sql. Two new read-only
-- functions, no table changes:
--   (20261117 redefines it: cost 0/null falls back to TP; returns missing_cost_lines / missing_cost_sales)
--   get_profit_loss_accrual(store, from, to, branch) -> jsonb  (net revenue on every
--     non-cancelled/returned order, matching COGS, expenses, net delivery cost, trend)
--   get_balance_snapshot(store, branch) -> jsonb  (inventory at cost and selling price,
--     customer due, COD with couriers, supplier payable)

-- Orders by branch — 20261003000000_add_order_branches.sql:
--   orders."branch_id" uuid REFERENCES store_branches(id) ON DELETE SET NULL
--     (the branch whose stock the order holds; null for stores without branches)
--   orders."needs_transfer" boolean DEFAULT false NOT NULL
--     (no single branch had every item; stock must be sent over first)
--   orders."branch_confirmed" boolean DEFAULT true NOT NULL
--     (false while waiting for the owner/staff to confirm the suggested branch)
--   stores."branch_assignment_mode" text DEFAULT 'auto' NOT NULL  -- 'auto' | 'confirm'

-- Money per branch — 20261004000000_add_branch_money.sql. Each of these gets
-- "branch_id" uuid REFERENCES store_branches(id) ON DELETE SET NULL, filled by
-- trg_fill_money_branch (order's branch for a pinned customer payment, else
-- the default branch) so every taka sits in exactly one branch:
--   expenses, customer_payments, store_cod_settlements,
--   store_register_openings (unique per store, branch and day), vendor_payments
-- Branch rollups next to the existing dashboard ones, same columns plus
-- "branch_id", kept current by their own triggers:
--   dashboard_branch_daily_metrics, dashboard_branch_daily_product_summary
-- get_dashboard_summary / get_profit_loss_report take an optional p_branch_id;
-- get_branch_comparison returns every branch side by side.

-- Vendor distribution by branch — 20261005000000_add_vendor_branches.sql:
--   vendor_orders."branch_id", vendor_settlements."branch_id" uuid REFERENCES store_branches(id) ON DELETE SET NULL
-- The vendor RPCs are called through *_at_branch wrappers, which check the
-- branch's stock and set app.inventory_branch so product_inventory changes
-- (and the vendor payments written alongside) land in that one branch.

-- Customers per branch — 20261006000000_add_branch_customers.sql:
-- get_branch_customer_page(store, branch, search, offset, limit) pages the
-- customers with at least one order in that branch.

-- Sales / Received — 20261007000000_sales_received.sql: dashboard_daily_metrics
-- and dashboard_branch_daily_metrics gain "sales_amount" numeric(12,2) and
-- "sales_count" integer (every order not cancelled/returned). Sales and
-- paid_revenue (Received) both use items − discount + extra charges (no
-- delivery charge, no tax). get_sales_summary(store, start, end, prev_start,
-- prev_end, branch) returns sales / sales_count / received / prev_sales.

-- Invoice printed — 20261009000000_invoice_printed.sql:
--   orders."invoice_printed_at" timestamptz (null = not printed yet), set by
--   markInvoicesPrinted() on print / PDF / bulk invoice download.

-- Append-only (an UPDATE trigger raises); written only by server code.
CREATE TABLE IF NOT EXISTS "public"."store_activity_log" (
    "id" uuid DEFAULT gen_random_uuid() NOT NULL PRIMARY KEY,
    "store_id" uuid NOT NULL REFERENCES "public"."stores"("id") ON DELETE CASCADE,
    "user_id" uuid REFERENCES "public"."users"("id") ON DELETE SET NULL,
    "actor_name" text,
    "actor_role" text,
    "branch_id" uuid,
    "action" text NOT NULL,
    "entity_type" text,
    "entity_id" text,
    "summary" text,
    "details" jsonb,
    "ip" text,
    "user_agent" text,
    "created_at" timestamp with time zone DEFAULT now() NOT NULL
);


-- History of what the store actually paid the courier for an order (one row
-- per revision — estimate, correction, final invoice), as opposed to
-- orders.shipping_fee, which is what the customer was charged. The most
-- recent row per order_id is the current actual cost.
CREATE TABLE IF NOT EXISTS "public"."order_delivery_costs" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "order_id" "uuid" NOT NULL,
    "store_id" "uuid" NOT NULL,
    "amount" numeric(10,2) NOT NULL,
    "note" "text",
    "created_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."order_delivery_costs" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."pixel_events" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "store_id" "uuid" NOT NULL,
    "event_name" "text" NOT NULL,
    "metadata" "jsonb" DEFAULT '{}'::"jsonb",
    "created_at" timestamp with time zone DEFAULT "now"(),
    "capi_delivered" boolean DEFAULT false,
    "capi_error" "text"
);


ALTER TABLE "public"."pixel_events" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."product_images" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "product_id" "uuid",
    "variant_id" "uuid",
    "image_url" "text" NOT NULL,
    "alt_text" character varying(255),
    "sort_order" integer DEFAULT 0,
    "is_primary" boolean DEFAULT false,
    "created_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."product_images" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."product_inventory" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "product_id" "uuid",
    "variant_id" "uuid",
    "quantity_available" integer DEFAULT 0 NOT NULL,
    "quantity_reserved" integer DEFAULT 0,
    "low_stock_threshold" integer DEFAULT 5,
    "track_inventory" boolean DEFAULT true,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."product_inventory" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."product_reviews" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "product_id" "uuid",
    "customer_id" "uuid",
    "order_id" "uuid",
    "rating" integer NOT NULL,
    "review_title" character varying(255),
    "review_text" "text",
    "is_verified_purchase" boolean DEFAULT false,
    "is_approved" boolean DEFAULT true,
    "helpful_count" integer DEFAULT 0,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"(),
    CONSTRAINT "product_reviews_rating_check" CHECK ((("rating" >= 1) AND ("rating" <= 5)))
);


ALTER TABLE "public"."product_reviews" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."product_variants" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "product_id" "uuid",
    "variant_name" character varying(255),
    "sku" character varying(100),
    "attributes" "jsonb",
    "weight" numeric(8,2),
    "is_active" boolean DEFAULT true,
    "sort_order" integer DEFAULT 0 NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"(),
    "color" "text",
    "base_price" numeric(10,2) DEFAULT 0.00 NOT NULL,
    "discounted_price" numeric(10,2),
    "discount_amount" numeric(10,2),
    "tp_price" numeric(10,2)
);


ALTER TABLE "public"."product_variants" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."products" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "store_id" "uuid",
    "category_id" "uuid",
    "brand_id" "uuid",
    "supplier_id" "uuid",
    "name" character varying(255) NOT NULL,
    "slug" character varying(255) NOT NULL,
    "description" "text",
    "short_description" "text",
    "base_price" numeric(10,2) NOT NULL,
    "sku" character varying(100),
    "weight" numeric(8,2),
    "dimensions" "jsonb",
    "is_digital" boolean DEFAULT false,
    "status" character varying(20) DEFAULT 'draft'::character varying,
    "featured" boolean DEFAULT false,
    "meta_title" character varying(255),
    "meta_description" "text",
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"(),
    "discounted_price" numeric,
    "discount_amount" numeric,
    "tp_price" numeric,
    "free_delivery" boolean DEFAULT false NOT NULL,
    "sort_order" integer,
    -- Offer end date: expire_ended_products() (pg_cron, every minute) sets an active product inactive once it passes (migration 20261228000000).
    "available_until" timestamptz,
    -- Every category the product sits in, main one first; category_id mirrors
    -- category_ids[1] (see migration 20261210000000).
    "category_ids" uuid[] DEFAULT '{}' NOT NULL,
    CONSTRAINT "products_status_check" CHECK ((("status")::"text" = ANY (ARRAY[('draft'::character varying)::"text", ('active'::character varying)::"text", ('inactive'::character varying)::"text", ('archived'::character varying)::"text"])))
);


ALTER TABLE "public"."products" OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."product_in_stock"("p" "public"."products")
RETURNS boolean
LANGUAGE "sql" STABLE
SECURITY DEFINER
SET "search_path" TO 'public'
AS $$
  SELECT CASE
    WHEN p.product_type = 'bundle' THEN
      EXISTS (SELECT 1 FROM public.bundle_items b WHERE b.bundle_product_id = p.id)
      AND NOT EXISTS (
        SELECT 1
        FROM public.bundle_items bi
        WHERE bi.bundle_product_id = p.id
        GROUP BY COALESCE(bi.option_group_id::text, bi.id::text)
        HAVING NOT bool_or(
          COALESCE((
            SELECT i.quantity_available
            FROM public.product_inventory i
            WHERE i.product_id = bi.component_product_id
              AND i.variant_id IS NOT DISTINCT FROM bi.component_variant_id
            LIMIT 1
          ), 0) >= GREATEST(bi.quantity_needed, 1)
        )
      )
    WHEN EXISTS (
      SELECT 1 FROM public.product_variants v
      WHERE v.product_id = p.id AND v.is_active
    ) THEN
      EXISTS (
        SELECT 1
        FROM public.product_variants v
        JOIN public.product_inventory i ON i.variant_id = v.id
        WHERE v.product_id = p.id AND v.is_active AND i.quantity_available > 0
      )
    ELSE
      EXISTS (
        SELECT 1 FROM public.product_inventory i
        WHERE i.product_id = p.id AND i.variant_id IS NULL AND i.quantity_available > 0
      )
  END
$$;



CREATE TABLE IF NOT EXISTS "public"."store_customer_links" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "customer_id" "uuid" NOT NULL,
    "store_id" "uuid" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."store_customer_links" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."store_customers" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "name" "text",
    "phone" "text",
    "email" "text",
    "auth_user_id" "uuid",
    "profile_id" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"(),
    "is_active" boolean DEFAULT true
);


ALTER TABLE "public"."store_customers" OWNER TO "postgres";


-- Payment reminders sent from Customer Dues (see migration 20261012000000).
CREATE TABLE IF NOT EXISTS "public"."customer_due_reminders" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "store_id" "uuid" NOT NULL,
    "customer_id" "uuid" NOT NULL,
    "branch_id" "uuid",
    "amount" numeric(12,2),
    "channel" "text" DEFAULT 'whatsapp' NOT NULL,
    "reminded_by" "uuid",
    "reminded_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "customer_due_reminders_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "customer_due_reminders_store_id_fkey" FOREIGN KEY ("store_id") REFERENCES "public"."stores"("id") ON DELETE CASCADE,
    CONSTRAINT "customer_due_reminders_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "public"."store_customers"("id") ON DELETE CASCADE,
    CONSTRAINT "customer_due_reminders_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "public"."store_branches"("id") ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS "customer_due_reminders_lookup_idx"
  ON "public"."customer_due_reminders" ("store_id", "customer_id", "reminded_at" DESC);

ALTER TABLE "public"."customer_due_reminders" ENABLE ROW LEVEL SECURITY;

GRANT ALL ON TABLE "public"."customer_due_reminders" TO "service_role";


CREATE TABLE IF NOT EXISTS "public"."store_branding" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "store_id" "uuid" NOT NULL,
    "theme_palette" "jsonb",
    "announcement_text" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."store_branding" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."store_hero_slides" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "store_id" "uuid" NOT NULL,
    "image_url" "text" NOT NULL,
    "headline" "text",
    "subtext" "text",
    "button_text" "text",
    "button_link" "text",
    "button_position" "text",
    "button_position_mobile" "text",
    "mobile_image_url" "text",
    "ends_at" timestamp with time zone,
    "button_new_tab" boolean DEFAULT false NOT NULL,
    "sort_order" integer DEFAULT 0 NOT NULL,
    "is_active" boolean DEFAULT true NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."store_hero_slides" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."store_promo_banners" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "store_id" "uuid" NOT NULL,
    "image_url" "text" NOT NULL,
    "headline" "text",
    "subtext" "text",
    "button_text" "text",
    "button_link" "text",
    "sort_order" integer DEFAULT 0 NOT NULL,
    "is_active" boolean DEFAULT true NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."store_promo_banners" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."store_home_ring" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "store_id" "uuid" NOT NULL,
    "product_id" "uuid" NOT NULL,
    "sort_order" integer DEFAULT 0 NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."store_home_ring" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."store_announcements" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "store_id" "uuid" NOT NULL,
    "text" "text" NOT NULL,
    "sort_order" integer DEFAULT 0 NOT NULL,
    "is_active" boolean DEFAULT true NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."store_announcements" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."store_reviews" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "store_id" "uuid",
    "customer_id" "uuid",
    "order_id" "uuid",
    "rating" integer NOT NULL,
    "review_title" character varying(255),
    "review_text" "text",
    "is_verified_purchase" boolean DEFAULT false,
    "is_approved" boolean DEFAULT true,
    "created_at" timestamp with time zone DEFAULT "now"(),
    CONSTRAINT "store_reviews_rating_check" CHECK ((("rating" >= 1) AND ("rating" <= 5)))
);


ALTER TABLE "public"."store_reviews" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."store_settings" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "store_id" "uuid",
    "membership_number_prefix" character varying(20),
    "currency" character varying(10) DEFAULT 'BDT'::character varying,
    "tax_rate" numeric(5,2) DEFAULT 0.00,
    "free_shipping_threshold" numeric(10,2),
    "min_order_amount" numeric(10,2) DEFAULT 0.00,
    "processing_time_days" integer DEFAULT 1,
    "return_policy_days" integer DEFAULT 7,
    "terms_and_conditions" "text",
    "privacy_policy" "text",
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"(),
    "shipping_fees" "jsonb" DEFAULT '[]'::"jsonb",
    "facebook_pixel_id" character varying,
    "facebook_capi_access_token" "text",
    "facebook_test_event_code" character varying,
    "facebook_ad_account_id" character varying,
    "facebook_ads_access_token" "text",
    "google_analytics_id" character varying(32),
    "google_ads_id" character varying(32),
    "google_ads_purchase_label" character varying(64),
    CONSTRAINT "store_settings_google_analytics_id_format" CHECK ((("google_analytics_id" IS NULL) OR (("google_analytics_id")::"text" ~ '^(G|GT)-[A-Z0-9]{4,20}$'::"text"))),
    CONSTRAINT "store_settings_google_ads_id_format" CHECK ((("google_ads_id" IS NULL) OR (("google_ads_id")::"text" ~ '^AW-[0-9]{6,15}$'::"text"))),
    CONSTRAINT "store_settings_google_ads_purchase_label_format" CHECK ((("google_ads_purchase_label" IS NULL) OR (("google_ads_purchase_label")::"text" ~ '^[A-Za-z0-9_-]{4,64}$'::"text"))),
    "delivery_couriers" "jsonb" DEFAULT '[{"id":"pathao","name":"Pathao","type":"pathao","deletable":false,"created_at":"2026-01-01T00:00:00.000Z"},{"id":"steadfast","name":"Steadfast","type":"steadfast","deletable":false,"created_at":"2026-01-01T00:00:00.000Z"},{"id":"paperfly","name":"Paperfly","type":"paperfly","deletable":false,"created_at":"2026-10-08T00:00:00.000Z"},{"id":"shop","name":"Shop / From Shop","type":"shop","deletable":false,"created_at":"2026-09-01T00:00:00.000Z"}]'::"jsonb"
);


ALTER TABLE "public"."store_settings" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."store_social_media" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "store_id" "uuid" NOT NULL,
    "facebook_link" "text",
    "instagram_link" "text",
    "twitter_link" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "youtube_link" "text",
    "updated_at" timestamp with time zone DEFAULT "now"(),
    "links" "jsonb"
);


ALTER TABLE "public"."store_social_media" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."store_subscriptions" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "store_id" "uuid" NOT NULL,
    "user_id" "uuid" NOT NULL,
    "plan_id" "uuid" NOT NULL,
    "status" "public"."subscription_status" DEFAULT 'incomplete'::"public"."subscription_status" NOT NULL,
    "billing_cycle" "public"."billing_cycle" DEFAULT 'monthly'::"public"."billing_cycle" NOT NULL,
    "started_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "expires_at" timestamp with time zone,
    "trial_ends_at" timestamp with time zone,
    "canceled_at" timestamp with time zone,
    "cancels_at_period_end" boolean DEFAULT false NOT NULL,
    "current_period_start" timestamp with time zone DEFAULT "now"() NOT NULL,
    "current_period_end" timestamp with time zone,
    "payment_provider" character varying(50),
    "payment_provider_customer_id" character varying(255),
    "payment_provider_subscription_id" character varying(255),
    "metadata" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."store_subscriptions" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."stores" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "owner_id" "uuid",
    "store_name" character varying(255) NOT NULL,
    "store_slug" character varying(255) NOT NULL,
    "description" "text",
    "logo_url" "text",
    "banner_url" "text",
    "contact_email" character varying(255),
    "contact_phone" character varying(20),
    "whatsapp_number" character varying(20),
    "whatsapp_chat_enabled" boolean DEFAULT true NOT NULL,
    "invoice_show_previous_due" boolean DEFAULT false NOT NULL,
    "business_address" "text",
    "business_license" character varying(100),
    "tax_id" character varying(50),
    "status" character varying(20) DEFAULT 'pending'::character varying,
    "approved_by" "uuid",
    "approved_at" timestamp with time zone,
    "is_active" boolean DEFAULT true,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"(),
    "short_description" "text",
    "seo_title" character varying(70),
    "seo_description" character varying(200),
    CONSTRAINT "stores_status_check" CHECK ((("status")::"text" = ANY (ARRAY[('pending'::character varying)::"text", ('approved'::character varying)::"text", ('suspended'::character varying)::"text", ('rejected'::character varying)::"text", ('trial'::character varying)::"text"])))
);


ALTER TABLE "public"."stores" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."store_courier_credentials" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "store_id" "uuid" NOT NULL,
    "courier" character varying(20) NOT NULL,
    "label" character varying(100) DEFAULT 'Pathao Account'::character varying NOT NULL,
    "environment" character varying(10) DEFAULT 'sandbox'::character varying NOT NULL,
    "client_id" "text",
    "client_secret" "text",
    "access_token" "text",
    "refresh_token" "text",
    "token_expires_at" timestamp with time zone,
    "pathao_store_id" integer,
    "pathao_store_name" character varying(255),
    "api_key" "text",
    "secret_key" "text",
    "connected_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "store_courier_credentials_courier_check" CHECK ((("courier")::"text" = ANY (ARRAY['pathao'::"text", 'steadfast'::"text", 'paperfly'::"text"]))),
    CONSTRAINT "store_courier_credentials_environment_check" CHECK ((("environment")::"text" = ANY (ARRAY[('sandbox'::character varying)::"text", ('live'::character varying)::"text"])))
);


ALTER TABLE "public"."store_courier_credentials" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."courier_tracking" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "order_id" "uuid" NOT NULL,
    "store_id" "uuid" NOT NULL,
    "courier" character varying(20) NOT NULL,
    "courier_credential_id" "uuid",
    "consignment_id" "text" NOT NULL,
    "status" character varying(100),
    "shipment_details" "jsonb",
    "is_active" boolean DEFAULT true NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."courier_tracking" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."subscription_invoices" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "invoice_number" character varying(50) NOT NULL,
    "subscription_id" "uuid" NOT NULL,
    "store_id" "uuid" NOT NULL,
    "user_id" "uuid" NOT NULL,
    "plan_id" "uuid" NOT NULL,
    "plan_name" character varying(100) NOT NULL,
    "amount" numeric(12,2) NOT NULL,
    "currency" character(3) DEFAULT 'BDT'::"bpchar" NOT NULL,
    "billing_cycle" "public"."billing_cycle" NOT NULL,
    "status" "public"."invoice_status" DEFAULT 'unpaid'::"public"."invoice_status" NOT NULL,
    "period_start" timestamp with time zone NOT NULL,
    "period_end" timestamp with time zone NOT NULL,
    "due_date" timestamp with time zone NOT NULL,
    "paid_at" timestamp with time zone,
    "payment_method" character varying(50),
    "payment_reference" character varying(255),
    "notes" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "sender_number" "text"
);


ALTER TABLE "public"."subscription_invoices" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."subscription_plans" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "name" character varying(100) NOT NULL,
    "slug" character varying(100) NOT NULL,
    "description" "text",
    "price_monthly" numeric(12,2) DEFAULT 0 NOT NULL,
    "price_yearly" numeric(12,2) DEFAULT 0 NOT NULL,
    "price_half_yearly" numeric(12,2) DEFAULT 0 NOT NULL,
    "currency" character(3) DEFAULT 'BDT'::"bpchar" NOT NULL,
    "features" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "limits" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "trial_days" integer DEFAULT 0 NOT NULL,
    "is_active" boolean DEFAULT true NOT NULL,
    "is_featured" boolean DEFAULT false NOT NULL,
    "is_public" boolean DEFAULT true NOT NULL,
    "sort_order" integer DEFAULT 0 NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "is_default_trial_plan" boolean DEFAULT false NOT NULL
);


ALTER TABLE "public"."subscription_plans" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."user_profiles" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid",
    "avatar_url" "text",
    "date_of_birth" "date",
    "gender" character varying(10),
    "address_line_1" "text",
    "address_line_2" "text",
    "city" character varying(100),
    "state" character varying(100),
    "postal_code" character varying(20),
    "country" character varying(100) DEFAULT 'Bangladesh'::character varying,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."user_profiles" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."users" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "email" character varying(255) NOT NULL,
    "password_hash" character varying(255) NOT NULL,
    "first_name" character varying(100) NOT NULL,
    "last_name" character varying(100) NOT NULL,
    "phone" character varying(20),
    "user_type" character varying(20) NOT NULL,
    "email_verified" boolean DEFAULT false,
    "is_active" boolean DEFAULT true,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"(),
    "store_id" "uuid",
    CONSTRAINT "users_user_type_check" CHECK ((("user_type")::"text" = ANY (ARRAY['super_admin'::"text", 'store_owner'::"text", 'customer'::"text", 'store_staff'::"text"])))
);


ALTER TABLE "public"."users" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."wishlists" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid",
    "product_id" "uuid",
    "variant_id" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."wishlists" OWNER TO "postgres";


ALTER TABLE ONLY "public"."cart_items"
    ADD CONSTRAINT "cart_items_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."carts"
    ADD CONSTRAINT "carts_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."carts"
    ADD CONSTRAINT "carts_user_id_store_id_key" UNIQUE ("user_id", "store_id");



ALTER TABLE ONLY "public"."brands"
    ADD CONSTRAINT "brands_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."categories"
    ADD CONSTRAINT "categories_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."customer_profiles"
    ADD CONSTRAINT "customer_profiles_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."contact_us"
    ADD CONSTRAINT "demo_requests_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."expense_categories"
    ADD CONSTRAINT "expense_categories_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."expenses"
    ADD CONSTRAINT "expenses_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."store_subscriptions"
    ADD CONSTRAINT "one_active_per_store" UNIQUE ("store_id");



ALTER TABLE ONLY "public"."order_items"
    ADD CONSTRAINT "order_items_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."order_tracking"
    ADD CONSTRAINT "order_tracking_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."orders"
    ADD CONSTRAINT "orders_order_number_key" UNIQUE ("order_number");



ALTER TABLE ONLY "public"."orders"
    ADD CONSTRAINT "orders_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."customer_risk_profiles"
    ADD CONSTRAINT "customer_risk_profiles_pkey" PRIMARY KEY ("phone_number");



ALTER TABLE ONLY "public"."customer_risk_store_touches"
    ADD CONSTRAINT "customer_risk_store_touches_pkey" PRIMARY KEY ("phone_number", "store_id");



ALTER TABLE ONLY "public"."pixel_events"
    ADD CONSTRAINT "pixel_events_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."product_images"
    ADD CONSTRAINT "product_images_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."product_inventory"
    ADD CONSTRAINT "product_inventory_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."product_inventory"
    ADD CONSTRAINT "product_inventory_product_id_variant_id_key" UNIQUE ("product_id", "variant_id");



ALTER TABLE ONLY "public"."product_reviews"
    ADD CONSTRAINT "product_reviews_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."product_reviews"
    ADD CONSTRAINT "product_reviews_product_id_customer_id_order_id_key" UNIQUE ("product_id", "customer_id", "order_id");



ALTER TABLE ONLY "public"."product_variants"
    ADD CONSTRAINT "product_variants_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."product_variants"
    ADD CONSTRAINT "product_variants_sku_key" UNIQUE ("sku");



ALTER TABLE ONLY "public"."products"
    ADD CONSTRAINT "products_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."products"
    ADD CONSTRAINT "products_store_id_slug_key" UNIQUE ("store_id", "slug");



ALTER TABLE ONLY "public"."store_customer_links"
    ADD CONSTRAINT "store_customer_links_customer_id_store_id_key" UNIQUE ("customer_id", "store_id");



ALTER TABLE ONLY "public"."store_customer_links"
    ADD CONSTRAINT "store_customer_links_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."store_customers"
    ADD CONSTRAINT "store_customers_email_key" UNIQUE ("email");



ALTER TABLE ONLY "public"."store_customers"
    ADD CONSTRAINT "store_customers_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."store_branding"
    ADD CONSTRAINT "store_branding_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."store_branding"
    ADD CONSTRAINT "store_branding_store_id_key" UNIQUE ("store_id");



ALTER TABLE ONLY "public"."store_hero_slides"
    ADD CONSTRAINT "store_hero_slides_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."store_promo_banners"
    ADD CONSTRAINT "store_promo_banners_pkey" PRIMARY KEY ("id");


ALTER TABLE ONLY "public"."store_home_ring"
    ADD CONSTRAINT "store_home_ring_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."store_home_ring"
    ADD CONSTRAINT "store_home_ring_store_product_key" UNIQUE ("store_id", "product_id");



ALTER TABLE ONLY "public"."store_announcements"
    ADD CONSTRAINT "store_announcements_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."store_cod_settlements"
    ADD CONSTRAINT "store_cod_settlements_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."store_register_openings"
    ADD CONSTRAINT "store_register_openings_pkey" PRIMARY KEY ("id");



-- 20261004000000_add_branch_money.sql drops this constraint and adds
-- branch_id with the unique index "store_register_openings_store_branch_date_key"
-- on (store_id, COALESCE(branch_id, zero uuid), register_date) — one opening
-- per store, branch and day.
ALTER TABLE ONLY "public"."store_register_openings"
    ADD CONSTRAINT "store_register_openings_store_date_unique" UNIQUE ("store_id", "register_date");



ALTER TABLE ONLY "public"."store_reviews"
    ADD CONSTRAINT "store_reviews_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."store_reviews"
    ADD CONSTRAINT "store_reviews_store_id_customer_id_order_id_key" UNIQUE ("store_id", "customer_id", "order_id");



ALTER TABLE ONLY "public"."store_settings"
    ADD CONSTRAINT "store_settings_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."store_courier_credentials"
    ADD CONSTRAINT "store_courier_credentials_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."courier_tracking"
    ADD CONSTRAINT "courier_tracking_pkey" PRIMARY KEY ("id");



CREATE UNIQUE INDEX "courier_tracking_one_active_per_order" ON "public"."courier_tracking" USING "btree" ("order_id") WHERE "is_active";



CREATE INDEX "courier_tracking_order_id_idx" ON "public"."courier_tracking" USING "btree" ("order_id");



CREATE INDEX "courier_tracking_store_courier_idx" ON "public"."courier_tracking" USING "btree" ("store_id", "courier");



ALTER TABLE ONLY "public"."store_social_media"
    ADD CONSTRAINT "store_social_media_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."store_social_media"
    ADD CONSTRAINT "store_social_media_unique_store" UNIQUE ("store_id");



ALTER TABLE ONLY "public"."store_subscriptions"
    ADD CONSTRAINT "store_subscriptions_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."stores"
    ADD CONSTRAINT "stores_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."stores"
    ADD CONSTRAINT "stores_store_slug_key" UNIQUE ("store_slug");



ALTER TABLE ONLY "public"."subscription_invoices"
    ADD CONSTRAINT "subscription_invoices_invoice_number_key" UNIQUE ("invoice_number");



ALTER TABLE ONLY "public"."subscription_invoices"
    ADD CONSTRAINT "subscription_invoices_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."subscription_plans"
    ADD CONSTRAINT "subscription_plans_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."subscription_plans"
    ADD CONSTRAINT "subscription_plans_slug_key" UNIQUE ("slug");



ALTER TABLE ONLY "public"."user_profiles"
    ADD CONSTRAINT "user_profiles_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."users"
    ADD CONSTRAINT "users_email_key" UNIQUE ("email");



ALTER TABLE ONLY "public"."users"
    ADD CONSTRAINT "users_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."wishlists"
    ADD CONSTRAINT "wishlists_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."wishlists"
    ADD CONSTRAINT "wishlists_user_id_product_id_variant_id_key" UNIQUE ("user_id", "product_id", "variant_id");



CREATE INDEX "idx_expenses_category_id" ON "public"."expenses" USING "btree" ("category_id");



CREATE INDEX IF NOT EXISTS "order_items_order_id_idx" ON "public"."order_items" USING "btree" ("order_id");



CREATE INDEX IF NOT EXISTS "orders_store_id_created_at_idx" ON "public"."orders" USING "btree" ("store_id", "created_at" DESC);



CREATE INDEX "idx_expenses_date" ON "public"."expenses" USING "btree" ("expense_date");



CREATE INDEX "idx_expenses_user_date" ON "public"."expenses" USING "btree" ("store_id", "expense_date");



CREATE INDEX "idx_expenses_user_id" ON "public"."expenses" USING "btree" ("store_id");



CREATE INDEX "idx_products_store_id_sort_order" ON "public"."products" USING "btree" ("store_id", "sort_order");

CREATE INDEX "products_category_ids_gin_idx" ON "public"."products" USING "gin" ("category_ids");

CREATE OR REPLACE FUNCTION "public"."sync_product_category_ids"()
RETURNS trigger
LANGUAGE plpgsql
SET "search_path" TO 'public'
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF cardinality(NEW.category_ids) = 0 AND NEW.category_id IS NOT NULL THEN
      NEW.category_ids := ARRAY[NEW.category_id];
    END IF;
  ELSIF NEW.category_ids IS DISTINCT FROM OLD.category_ids THEN
    NULL; -- the list was written: it is the source of truth
  ELSIF NEW.category_id IS DISTINCT FROM OLD.category_id THEN
    -- Only the main category was written (older code): swap it in, keep the rest.
    NEW.category_ids :=
      (CASE WHEN NEW.category_id IS NULL THEN '{}'::uuid[] ELSE ARRAY[NEW.category_id] END)
      || array_remove(array_remove(OLD.category_ids, OLD.category_id), NEW.category_id);
  ELSE
    RETURN NEW;
  END IF;

  NEW.category_ids := COALESCE((
    SELECT array_agg(c ORDER BY pos)
      FROM (SELECT c, min(ord) AS pos
              FROM unnest(NEW.category_ids) WITH ORDINALITY AS u(c, ord)
             WHERE c IS NOT NULL
             GROUP BY c) s
  ), '{}'::uuid[]);
  NEW.category_id := NEW.category_ids[1];

  IF EXISTS (
    SELECT 1 FROM unnest(NEW.category_ids) AS c
     WHERE NOT EXISTS (
       SELECT 1 FROM public.categories k WHERE k.id = c AND k.store_id = NEW.store_id
     )
  ) THEN
    RAISE EXCEPTION 'A selected category does not belong to this store. Refresh the page and choose the categories again.'
      USING ERRCODE = '23503';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS "products_sync_category_ids" ON "public"."products";
CREATE TRIGGER "products_sync_category_ids"
  BEFORE INSERT OR UPDATE OF "category_ids", "category_id" ON "public"."products"
  FOR EACH ROW EXECUTE FUNCTION "public"."sync_product_category_ids"();

-- A deleted category drops out of every product that listed it. (A product's
-- main category still can't be deleted — products_category_id_fkey blocks
-- that exactly as before.)
CREATE OR REPLACE FUNCTION "public"."remove_deleted_category_from_products"()
RETURNS trigger
LANGUAGE plpgsql
SET "search_path" TO 'public'
AS $$
BEGIN
  UPDATE public.products
     SET category_ids = array_remove(category_ids, OLD.id)
   WHERE store_id = OLD.store_id
     AND category_ids @> ARRAY[OLD.id];
  RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS "categories_remove_from_products" ON "public"."categories";
CREATE TRIGGER "categories_remove_from_products"
  AFTER DELETE ON "public"."categories"
  FOR EACH ROW EXECUTE FUNCTION "public"."remove_deleted_category_from_products"();



CREATE INDEX "store_announcements_store_sort_idx" ON "public"."store_announcements" USING "btree" ("store_id", "sort_order");



CREATE INDEX "store_cod_settlements_store_date_idx" ON "public"."store_cod_settlements" USING "btree" ("store_id", "settlement_date");



CREATE INDEX "orders_cod_settlement_id_idx" ON "public"."orders" USING "btree" ("cod_settlement_id");

CREATE INDEX "orders_cod_paid_at_idx" ON "public"."orders" USING "btree" ("store_id", "paid_at") WHERE (("payment_method")::"text" = 'cod' AND "cod_settlement_id" IS NULL);

CREATE OR REPLACE FUNCTION "public"."set_orders_paid_at"() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
  IF NEW.payment_status = 'paid' THEN
    IF TG_OP = 'INSERT' OR OLD.payment_status IS DISTINCT FROM 'paid' THEN
      NEW.paid_at := now();
    END IF;
  ELSE
    NEW.paid_at := NULL;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "orders_set_paid_at" BEFORE INSERT OR UPDATE OF "payment_status" ON "public"."orders" FOR EACH ROW EXECUTE FUNCTION "public"."set_orders_paid_at"();



CREATE INDEX "idx_invoices_status" ON "public"."subscription_invoices" USING "btree" ("status");



CREATE INDEX "idx_invoices_store_id" ON "public"."subscription_invoices" USING "btree" ("store_id");



CREATE INDEX "idx_invoices_subscription_id" ON "public"."subscription_invoices" USING "btree" ("subscription_id");



CREATE INDEX "idx_pixel_events_store_created" ON "public"."pixel_events" USING "btree" ("store_id", "created_at" DESC);



CREATE UNIQUE INDEX "one_default_trial_plan" ON "public"."subscription_plans" USING "btree" ("is_default_trial_plan") WHERE ("is_default_trial_plan" = true);



CREATE INDEX "idx_store_subscriptions_expires_at" ON "public"."store_subscriptions" USING "btree" ("expires_at") WHERE ("expires_at" IS NOT NULL);



CREATE INDEX "idx_store_subscriptions_plan_id" ON "public"."store_subscriptions" USING "btree" ("plan_id");



CREATE INDEX "idx_store_subscriptions_status" ON "public"."store_subscriptions" USING "btree" ("status");



CREATE INDEX "idx_store_subscriptions_store_id" ON "public"."store_subscriptions" USING "btree" ("store_id");



CREATE INDEX "idx_store_subscriptions_user_id" ON "public"."store_subscriptions" USING "btree" ("user_id");



CREATE OR REPLACE TRIGGER "trg_invoice_paid" BEFORE UPDATE ON "public"."subscription_invoices" FOR EACH ROW EXECUTE FUNCTION "public"."sync_subscription_on_invoice_paid"();



CREATE OR REPLACE TRIGGER "trg_store_subscriptions_updated_at" BEFORE UPDATE ON "public"."store_subscriptions" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "trg_subscription_invoices_updated_at" BEFORE UPDATE ON "public"."subscription_invoices" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "trg_subscription_plans_updated_at" BEFORE UPDATE ON "public"."subscription_plans" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



ALTER TABLE ONLY "public"."cart_items"
    ADD CONSTRAINT "cart_items_cart_id_fkey" FOREIGN KEY ("cart_id") REFERENCES "public"."carts"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."cart_items"
    ADD CONSTRAINT "cart_items_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."cart_items"
    ADD CONSTRAINT "cart_items_variant_id_fkey" FOREIGN KEY ("variant_id") REFERENCES "public"."product_variants"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."carts"
    ADD CONSTRAINT "carts_store_id_fkey" FOREIGN KEY ("store_id") REFERENCES "public"."stores"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."carts"
    ADD CONSTRAINT "carts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."brands"
    ADD CONSTRAINT "brands_store_id_fkey" FOREIGN KEY ("store_id") REFERENCES "public"."stores"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."categories"
    ADD CONSTRAINT "categories_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "public"."categories"("id");



ALTER TABLE ONLY "public"."categories"
    ADD CONSTRAINT "categories_store_id_fkey" FOREIGN KEY ("store_id") REFERENCES "public"."stores"("id");



ALTER TABLE ONLY "public"."customer_profiles"
    ADD CONSTRAINT "customer_profiles_store_customer_id_fkey" FOREIGN KEY ("store_customer_id") REFERENCES "public"."store_customers"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."expense_categories"
    ADD CONSTRAINT "expense_categories_store_id_fkey" FOREIGN KEY ("store_id") REFERENCES "public"."stores"("id");



ALTER TABLE ONLY "public"."expenses"
    ADD CONSTRAINT "expenses_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "public"."expense_categories"("id");



ALTER TABLE ONLY "public"."expenses"
    ADD CONSTRAINT "expenses_store_id_fkey" FOREIGN KEY ("store_id") REFERENCES "public"."stores"("id");



ALTER TABLE ONLY "public"."order_items"
    ADD CONSTRAINT "order_items_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."order_items"
    ADD CONSTRAINT "order_items_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."order_items"
    ADD CONSTRAINT "order_items_variant_id_fkey" FOREIGN KEY ("variant_id") REFERENCES "public"."product_variants"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."order_tracking"
    ADD CONSTRAINT "order_tracking_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."order_tracking"
    ADD CONSTRAINT "order_tracking_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id");



ALTER TABLE ONLY "public"."orders"
    ADD CONSTRAINT "orders_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "public"."store_customers"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."orders"
    ADD CONSTRAINT "orders_store_id_fkey" FOREIGN KEY ("store_id") REFERENCES "public"."stores"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."orders"
    ADD CONSTRAINT "orders_cod_settlement_id_fkey" FOREIGN KEY ("cod_settlement_id") REFERENCES "public"."store_cod_settlements"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."store_cod_settlements"
    ADD CONSTRAINT "store_cod_settlements_store_id_fkey" FOREIGN KEY ("store_id") REFERENCES "public"."stores"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."store_register_openings"
    ADD CONSTRAINT "store_register_openings_store_id_fkey" FOREIGN KEY ("store_id") REFERENCES "public"."stores"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."customer_risk_store_touches"
    ADD CONSTRAINT "customer_risk_store_touches_store_id_fkey" FOREIGN KEY ("store_id") REFERENCES "public"."stores"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."pixel_events"
    ADD CONSTRAINT "pixel_events_store_id_fkey" FOREIGN KEY ("store_id") REFERENCES "public"."stores"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."product_images"
    ADD CONSTRAINT "product_images_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."product_images"
    ADD CONSTRAINT "product_images_variant_id_fkey" FOREIGN KEY ("variant_id") REFERENCES "public"."product_variants"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."product_inventory"
    ADD CONSTRAINT "product_inventory_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."product_inventory"
    ADD CONSTRAINT "product_inventory_variant_id_fkey" FOREIGN KEY ("variant_id") REFERENCES "public"."product_variants"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."product_reviews"
    ADD CONSTRAINT "product_reviews_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "public"."store_customers"("id") ON UPDATE CASCADE ON DELETE CASCADE;



ALTER TABLE ONLY "public"."product_reviews"
    ADD CONSTRAINT "product_reviews_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."product_reviews"
    ADD CONSTRAINT "product_reviews_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."product_variants"
    ADD CONSTRAINT "product_variants_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."products"
    ADD CONSTRAINT "products_brand_id_fkey" FOREIGN KEY ("brand_id") REFERENCES "public"."brands"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."products"
    ADD CONSTRAINT "products_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id");



ALTER TABLE ONLY "public"."products"
    ADD CONSTRAINT "products_store_id_fkey" FOREIGN KEY ("store_id") REFERENCES "public"."stores"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."store_customer_links"
    ADD CONSTRAINT "store_customer_links_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "public"."store_customers"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."store_customer_links"
    ADD CONSTRAINT "store_customer_links_store_id_fkey" FOREIGN KEY ("store_id") REFERENCES "public"."stores"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."store_customers"
    ADD CONSTRAINT "store_customers_auth_user_id_fkey1" FOREIGN KEY ("auth_user_id") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."store_reviews"
    ADD CONSTRAINT "store_reviews_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "public"."store_customers"("id") ON UPDATE CASCADE ON DELETE CASCADE;



ALTER TABLE ONLY "public"."store_reviews"
    ADD CONSTRAINT "store_reviews_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."store_branding"
    ADD CONSTRAINT "store_branding_store_id_fkey" FOREIGN KEY ("store_id") REFERENCES "public"."stores"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."store_hero_slides"
    ADD CONSTRAINT "store_hero_slides_store_id_fkey" FOREIGN KEY ("store_id") REFERENCES "public"."stores"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."store_promo_banners"
    ADD CONSTRAINT "store_promo_banners_store_id_fkey" FOREIGN KEY ("store_id") REFERENCES "public"."stores"("id") ON DELETE CASCADE;


ALTER TABLE ONLY "public"."store_home_ring"
    ADD CONSTRAINT "store_home_ring_store_id_fkey" FOREIGN KEY ("store_id") REFERENCES "public"."stores"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."store_home_ring"
    ADD CONSTRAINT "store_home_ring_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."store_announcements"
    ADD CONSTRAINT "store_announcements_store_id_fkey" FOREIGN KEY ("store_id") REFERENCES "public"."stores"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."store_reviews"
    ADD CONSTRAINT "store_reviews_store_id_fkey" FOREIGN KEY ("store_id") REFERENCES "public"."stores"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."store_courier_credentials"
    ADD CONSTRAINT "store_courier_credentials_store_id_fkey" FOREIGN KEY ("store_id") REFERENCES "public"."stores"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."courier_tracking"
    ADD CONSTRAINT "courier_tracking_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."courier_tracking"
    ADD CONSTRAINT "courier_tracking_store_id_fkey" FOREIGN KEY ("store_id") REFERENCES "public"."stores"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."courier_tracking"
    ADD CONSTRAINT "courier_tracking_credential_id_fkey" FOREIGN KEY ("courier_credential_id") REFERENCES "public"."store_courier_credentials"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."store_settings"
    ADD CONSTRAINT "store_settings_store_id_fkey" FOREIGN KEY ("store_id") REFERENCES "public"."stores"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."store_social_media"
    ADD CONSTRAINT "store_social_media_store_id_fkey" FOREIGN KEY ("store_id") REFERENCES "public"."stores"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."store_subscriptions"
    ADD CONSTRAINT "store_subscriptions_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "public"."subscription_plans"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."store_subscriptions"
    ADD CONSTRAINT "store_subscriptions_store_id_fkey" FOREIGN KEY ("store_id") REFERENCES "public"."stores"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."store_subscriptions"
    ADD CONSTRAINT "store_subscriptions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."stores"
    ADD CONSTRAINT "stores_approved_by_fkey" FOREIGN KEY ("approved_by") REFERENCES "public"."users"("id");



ALTER TABLE ONLY "public"."stores"
    ADD CONSTRAINT "stores_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."subscription_invoices"
    ADD CONSTRAINT "subscription_invoices_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "public"."subscription_plans"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."subscription_invoices"
    ADD CONSTRAINT "subscription_invoices_store_id_fkey" FOREIGN KEY ("store_id") REFERENCES "public"."stores"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."subscription_invoices"
    ADD CONSTRAINT "subscription_invoices_subscription_id_fkey" FOREIGN KEY ("subscription_id") REFERENCES "public"."store_subscriptions"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."subscription_invoices"
    ADD CONSTRAINT "subscription_invoices_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."user_profiles"
    ADD CONSTRAINT "user_profiles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."users"
    ADD CONSTRAINT "users_store_id_fkey" FOREIGN KEY ("store_id") REFERENCES "public"."stores"("id");



ALTER TABLE ONLY "public"."wishlists"
    ADD CONSTRAINT "wishlists_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."wishlists"
    ADD CONSTRAINT "wishlists_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."wishlists"
    ADD CONSTRAINT "wishlists_variant_id_fkey" FOREIGN KEY ("variant_id") REFERENCES "public"."product_variants"("id") ON DELETE SET NULL;



CREATE POLICY "invoices_owner_read" ON "public"."subscription_invoices" FOR SELECT USING (("user_id" = "auth"."uid"()));



CREATE POLICY "invoices_service_write" ON "public"."subscription_invoices" USING (("auth"."role"() = 'service_role'::"text")) WITH CHECK (("auth"."role"() = 'service_role'::"text"));



CREATE POLICY "owner_read" ON "public"."pixel_events" FOR SELECT USING (("store_id" IN ( SELECT "users"."store_id"
   FROM "public"."users"
  WHERE ("users"."id" = "auth"."uid"()))));



CREATE POLICY "plans_public_read" ON "public"."subscription_plans" FOR SELECT USING ((("is_public" = true) AND ("is_active" = true)));



CREATE POLICY "plans_service_write" ON "public"."subscription_plans" USING (("auth"."role"() = 'service_role'::"text"));



CREATE POLICY "store_announcements_public_read" ON "public"."store_announcements" FOR SELECT USING (("is_active" = true));



CREATE POLICY "store_announcements_service_write" ON "public"."store_announcements" USING (("auth"."role"() = 'service_role'::"text"));



CREATE POLICY "store_branding_public_read" ON "public"."store_branding" FOR SELECT USING (true);



CREATE POLICY "store_branding_service_write" ON "public"."store_branding" USING (("auth"."role"() = 'service_role'::"text"));



CREATE POLICY "store_hero_slides_public_read" ON "public"."store_hero_slides" FOR SELECT USING (("is_active" = true));



CREATE POLICY "store_hero_slides_service_write" ON "public"."store_hero_slides" USING (("auth"."role"() = 'service_role'::"text"));



CREATE POLICY "store_promo_banners_public_read" ON "public"."store_promo_banners" FOR SELECT USING (("is_active" = true));



CREATE POLICY "store_promo_banners_service_write" ON "public"."store_promo_banners" USING (("auth"."role"() = 'service_role'::"text"));



CREATE POLICY "store_home_ring_public_read" ON "public"."store_home_ring" FOR SELECT USING (true);



CREATE POLICY "store_home_ring_service_write" ON "public"."store_home_ring" USING (("auth"."role"() = 'service_role'::"text"));



CREATE POLICY "stores_select_own" ON "public"."stores" FOR SELECT TO "authenticated" USING (("auth"."uid"() = "owner_id"));



CREATE POLICY "subscriptions_owner_read" ON "public"."store_subscriptions" FOR SELECT USING (("auth"."uid"() = "user_id"));



CREATE POLICY "subscriptions_service_write" ON "public"."store_subscriptions" USING (("auth"."role"() = 'service_role'::"text"));



CREATE POLICY "users_select_own" ON "public"."users" FOR SELECT TO "authenticated" USING (("auth"."uid"() = "id"));



GRANT USAGE ON SCHEMA "public" TO "postgres";
GRANT USAGE ON SCHEMA "public" TO "anon";
GRANT USAGE ON SCHEMA "public" TO "authenticated";
GRANT USAGE ON SCHEMA "public" TO "service_role";



GRANT ALL ON FUNCTION "public"."set_updated_at"() TO "anon";
GRANT ALL ON FUNCTION "public"."set_updated_at"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."set_updated_at"() TO "service_role";



GRANT ALL ON FUNCTION "public"."sync_subscription_on_invoice_paid"() TO "anon";
GRANT ALL ON FUNCTION "public"."sync_subscription_on_invoice_paid"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."sync_subscription_on_invoice_paid"() TO "service_role";



GRANT ALL ON FUNCTION "public"."check_customer_email_exists"("p_email" "text") TO "anon";
GRANT ALL ON FUNCTION "public"."check_customer_email_exists"("p_email" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."check_customer_email_exists"("p_email" "text") TO "service_role";



GRANT ALL ON FUNCTION "public"."find_customer_by_email"("p_email" "text") TO "anon";
GRANT ALL ON FUNCTION "public"."find_customer_by_email"("p_email" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."find_customer_by_email"("p_email" "text") TO "service_role";



GRANT ALL ON TABLE "public"."cart_items" TO "anon";
GRANT ALL ON TABLE "public"."cart_items" TO "authenticated";
GRANT ALL ON TABLE "public"."cart_items" TO "service_role";



GRANT ALL ON TABLE "public"."carts" TO "anon";
GRANT ALL ON TABLE "public"."carts" TO "authenticated";
GRANT ALL ON TABLE "public"."carts" TO "service_role";



CREATE UNIQUE INDEX "brands_store_slug_key" ON "public"."brands" USING "btree" ("store_id", "slug");



CREATE UNIQUE INDEX "brands_store_name_key" ON "public"."brands" USING "btree" ("store_id", "lower"(("name")::"text"));



CREATE INDEX "products_brand_id_idx" ON "public"."products" USING "btree" ("brand_id") WHERE ("brand_id" IS NOT NULL);



ALTER TABLE "public"."brands" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "brands_service_write" ON "public"."brands" USING (("auth"."role"() = 'service_role'::"text"));



GRANT ALL ON TABLE "public"."brands" TO "service_role";



GRANT ALL ON TABLE "public"."categories" TO "anon";
GRANT ALL ON TABLE "public"."categories" TO "authenticated";
GRANT ALL ON TABLE "public"."categories" TO "service_role";



GRANT ALL ON TABLE "public"."contact_us" TO "anon";
GRANT ALL ON TABLE "public"."contact_us" TO "authenticated";
GRANT ALL ON TABLE "public"."contact_us" TO "service_role";



GRANT ALL ON TABLE "public"."customer_profiles" TO "anon";
GRANT ALL ON TABLE "public"."customer_profiles" TO "authenticated";
GRANT ALL ON TABLE "public"."customer_profiles" TO "service_role";



GRANT ALL ON TABLE "public"."expense_categories" TO "anon";
GRANT ALL ON TABLE "public"."expense_categories" TO "authenticated";
GRANT ALL ON TABLE "public"."expense_categories" TO "service_role";



GRANT ALL ON TABLE "public"."expenses" TO "anon";
GRANT ALL ON TABLE "public"."expenses" TO "authenticated";
GRANT ALL ON TABLE "public"."expenses" TO "service_role";



GRANT ALL ON TABLE "public"."order_items" TO "anon";
GRANT ALL ON TABLE "public"."order_items" TO "authenticated";
GRANT ALL ON TABLE "public"."order_items" TO "service_role";



GRANT ALL ON TABLE "public"."order_tracking" TO "anon";
GRANT ALL ON TABLE "public"."order_tracking" TO "authenticated";
GRANT ALL ON TABLE "public"."order_tracking" TO "service_role";



GRANT ALL ON TABLE "public"."orders" TO "anon";
GRANT ALL ON TABLE "public"."orders" TO "authenticated";
GRANT ALL ON TABLE "public"."orders" TO "service_role";



GRANT ALL ON TABLE "public"."store_cod_settlements" TO "anon";
GRANT ALL ON TABLE "public"."store_cod_settlements" TO "authenticated";
GRANT ALL ON TABLE "public"."store_cod_settlements" TO "service_role";



GRANT ALL ON TABLE "public"."store_register_openings" TO "anon";
GRANT ALL ON TABLE "public"."store_register_openings" TO "authenticated";
GRANT ALL ON TABLE "public"."store_register_openings" TO "service_role";



GRANT ALL ON TABLE "public"."pixel_events" TO "anon";
GRANT ALL ON TABLE "public"."pixel_events" TO "authenticated";
GRANT ALL ON TABLE "public"."pixel_events" TO "service_role";



-- Deliberately service_role only — no anon/authenticated grant at all,
-- unlike pixel_events above. Store owners never query these directly.
GRANT ALL ON TABLE "public"."customer_risk_profiles" TO "service_role";
GRANT ALL ON TABLE "public"."customer_risk_store_touches" TO "service_role";

-- Holds encrypted OAuth secrets — service_role only, same treatment as above.
GRANT ALL ON TABLE "public"."store_courier_credentials" TO "service_role";



GRANT ALL ON TABLE "public"."courier_tracking" TO "service_role";



GRANT ALL ON TABLE "public"."product_images" TO "anon";
GRANT ALL ON TABLE "public"."product_images" TO "authenticated";
GRANT ALL ON TABLE "public"."product_images" TO "service_role";



GRANT ALL ON TABLE "public"."product_inventory" TO "anon";
GRANT ALL ON TABLE "public"."product_inventory" TO "authenticated";
GRANT ALL ON TABLE "public"."product_inventory" TO "service_role";



GRANT ALL ON TABLE "public"."product_reviews" TO "service_role";



GRANT ALL ON TABLE "public"."product_variants" TO "anon";
GRANT ALL ON TABLE "public"."product_variants" TO "authenticated";
GRANT ALL ON TABLE "public"."product_variants" TO "service_role";



GRANT ALL ON TABLE "public"."products" TO "anon";
GRANT ALL ON TABLE "public"."products" TO "authenticated";
GRANT ALL ON TABLE "public"."products" TO "service_role";



GRANT ALL ON TABLE "public"."store_customer_links" TO "anon";
GRANT ALL ON TABLE "public"."store_customer_links" TO "authenticated";
GRANT ALL ON TABLE "public"."store_customer_links" TO "service_role";



GRANT ALL ON TABLE "public"."store_customers" TO "anon";
GRANT ALL ON TABLE "public"."store_customers" TO "authenticated";
GRANT ALL ON TABLE "public"."store_customers" TO "service_role";



GRANT ALL ON TABLE "public"."store_reviews" TO "service_role";



GRANT ALL ON TABLE "public"."store_settings" TO "anon";
GRANT ALL ON TABLE "public"."store_settings" TO "authenticated";
GRANT ALL ON TABLE "public"."store_settings" TO "service_role";



GRANT ALL ON TABLE "public"."store_social_media" TO "anon";
GRANT ALL ON TABLE "public"."store_social_media" TO "authenticated";
GRANT ALL ON TABLE "public"."store_social_media" TO "service_role";



GRANT ALL ON TABLE "public"."store_subscriptions" TO "anon";
GRANT ALL ON TABLE "public"."store_subscriptions" TO "authenticated";
GRANT ALL ON TABLE "public"."store_subscriptions" TO "service_role";



GRANT ALL ON TABLE "public"."stores" TO "anon";
GRANT ALL ON TABLE "public"."stores" TO "authenticated";
GRANT ALL ON TABLE "public"."stores" TO "service_role";



GRANT ALL ON TABLE "public"."subscription_invoices" TO "anon";
GRANT ALL ON TABLE "public"."subscription_invoices" TO "authenticated";
GRANT ALL ON TABLE "public"."subscription_invoices" TO "service_role";



GRANT ALL ON TABLE "public"."subscription_plans" TO "anon";
GRANT ALL ON TABLE "public"."subscription_plans" TO "authenticated";
GRANT ALL ON TABLE "public"."subscription_plans" TO "service_role";



GRANT ALL ON TABLE "public"."user_profiles" TO "anon";
GRANT ALL ON TABLE "public"."user_profiles" TO "authenticated";
GRANT ALL ON TABLE "public"."user_profiles" TO "service_role";



GRANT ALL ON TABLE "public"."users" TO "anon";
GRANT ALL ON TABLE "public"."users" TO "authenticated";
GRANT ALL ON TABLE "public"."users" TO "service_role";



GRANT ALL ON TABLE "public"."wishlists" TO "anon";
GRANT ALL ON TABLE "public"."wishlists" TO "authenticated";
GRANT ALL ON TABLE "public"."wishlists" TO "service_role";



ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "service_role";






ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "service_role";






ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "service_role";









-- One customer per phone number (see migration 20261022000000).
CREATE OR REPLACE FUNCTION "public"."normalize_phone"("p" "text") RETURNS "text"
    LANGUAGE "sql" IMMUTABLE
    AS $$
  SELECT CASE
    WHEN d = '' THEN NULL
    WHEN d ~ '^8801[0-9]{9}$' THEN '0' || substr(d, 4)
    WHEN d ~ '^1[0-9]{9}$' THEN '0' || d
    ELSE d
  END
  FROM (SELECT regexp_replace(coalesce("p", ''), '\D', '', 'g') AS d) s;
$$;

CREATE UNIQUE INDEX IF NOT EXISTS "store_customers_phone_key"
  ON "public"."store_customers" ("phone")
  WHERE "phone" IS NOT NULL;

CREATE OR REPLACE FUNCTION "public"."store_customers_normalize_phone"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
BEGIN
  NEW.phone := public.normalize_phone(NEW.phone);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS "store_customers_normalize_phone" ON "public"."store_customers";
CREATE TRIGGER "store_customers_normalize_phone"
  BEFORE INSERT OR UPDATE OF "phone" ON "public"."store_customers"
  FOR EACH ROW EXECUTE FUNCTION "public"."store_customers_normalize_phone"();

-- Returns to suppliers (see migration 20261218000000):
--   supplier_returns (id, store_id, branch_id, supplier_id, return_no per store, return_date, total, note)
--   supplier_return_items (return_id, product_id, variant_id, product_name, variant_name, quantity, unit_credit)
--   supplier_ledger."supplier_return_id" links the 'credit' entry to its return
--   save_supplier_return(...) writes the return, its lines and the credit in one transaction. service_role only.

-- Stock transfers (see migration 20261219000000):
--   branch_stock_transfer_items."sent_quantity" set when fewer arrived than were sent ("quantity" = what arrived)
--   update_branch_transfer_draft(...) edits a draft; set_branch_transfer_received_quantity(...) returns the
--     missing units to the sending branch. Both service_role only.

-- Gift order lines (see migration 20261220000000):
--   order_items."gift_unit_price" numeric(10,2): set = a free gift (unit_price 0); holds the usual price.

-- Bundle cost (see migration 20261229000000): get_profit_loss_accrual / get_profit_loss_report ignore the cost and
-- the "no TP" flag on a bundle line that has items under it; the items carry the cost.


-- Online payment (20261230000000)
CREATE TABLE IF NOT EXISTS "public"."store_online_payment" (
    "store_id" uuid PRIMARY KEY REFERENCES "public"."stores"("id") ON DELETE CASCADE,
    "bkash_enabled" boolean DEFAULT false NOT NULL,
    "bkash_number" text,
    "bkash_type" text DEFAULT 'merchant' NOT NULL CHECK ("bkash_type" IN ('merchant', 'personal')),
    "qr_enabled" boolean DEFAULT false NOT NULL,
    "qr_url" text,
    "qr_name" text,
    "allow_delivery_only" boolean DEFAULT true NOT NULL,
    "cod_enabled" boolean DEFAULT true NOT NULL,
    "qr_settles_to" text DEFAULT 'mobile_banking' NOT NULL CHECK ("qr_settles_to" IN ('mobile_banking', 'bank')),
    "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."order_online_payments" (
    "order_id" uuid PRIMARY KEY REFERENCES "public"."orders"("id") ON DELETE CASCADE,
    "store_id" uuid NOT NULL REFERENCES "public"."stores"("id") ON DELETE CASCADE,
    -- The private part of the customer's payment page link.
    "token" uuid DEFAULT gen_random_uuid() NOT NULL UNIQUE,
    "method" text NOT NULL CHECK ("method" IN ('bkash', 'bangla_qr')),
    "part" text NOT NULL CHECK ("part" IN ('full', 'delivery', 'advance')),
    "amount" numeric(10,2) NOT NULL,
    "status" text DEFAULT 'waiting' NOT NULL
        CHECK ("status" IN ('waiting', 'submitted', 'received', 'not_found', 'switched_cod', 'cancelled')),
    "trx_id" text,
    "screenshot_path" text,
    "screenshot_amount" numeric(10,2),
    "submitted_at" timestamp with time zone,
    "reviewed_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "order_online_payments_store_status_idx"
    ON "public"."order_online_payments" ("store_id", "status");

-- One transaction ID pays for one order in a shop.
CREATE UNIQUE INDEX IF NOT EXISTS "order_online_payments_trx_uidx"
    ON "public"."order_online_payments" ("store_id", "trx_id")
    WHERE "trx_id" IS NOT NULL AND "status" IN ('submitted', 'received');

-- Read and written only by the server (service role): no policies on purpose.
ALTER TABLE "public"."store_online_payment" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."order_online_payments" ENABLE ROW LEVEL SECURITY;
GRANT ALL ON "public"."store_online_payment", "public"."order_online_payments" TO service_role;

-- Which "What's new" notes an owner has already seen (shown once per owner).
CREATE TABLE IF NOT EXISTS "public"."dashboard_updates_seen" (
    "user_id" uuid NOT NULL,
    "update_id" text NOT NULL,
    "seen_at" timestamp with time zone DEFAULT now() NOT NULL,
    PRIMARY KEY ("user_id", "update_id")
);
ALTER TABLE "public"."dashboard_updates_seen" ENABLE ROW LEVEL SECURITY;
GRANT ALL ON "public"."dashboard_updates_seen" TO service_role;
