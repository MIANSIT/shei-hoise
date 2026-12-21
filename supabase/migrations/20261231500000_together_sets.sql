-- "Better together" sets: the owner picks 2-6 products that go well together and
-- a discount that applies when the shopper takes enough of them. The discount is
-- carried by an ordinary auto-apply coupon (created and kept in step by the app),
-- so checkout, order totals, invoices and coupon usage all work as they already do.
--
-- 1. coupons learn two optional limits: only these products, and at least N items.
--    Both are NULL for every existing coupon, which behaves exactly as before.
-- 2. store_together_sets holds the sets themselves.

ALTER TABLE "public"."coupons"
  ADD COLUMN IF NOT EXISTS "product_ids" uuid[],
  ADD COLUMN IF NOT EXISTS "min_items" integer;

COMMENT ON COLUMN "public"."coupons"."product_ids" IS
  'When not empty the coupon counts only cart lines of these products (a Better together set). NULL or empty = every product.';
COMMENT ON COLUMN "public"."coupons"."min_items" IS
  'When set, the matching lines must add up to at least this many units before the coupon applies.';

CREATE TABLE IF NOT EXISTS "public"."store_together_sets" (
    "id" uuid DEFAULT gen_random_uuid() NOT NULL,
    "store_id" uuid NOT NULL,
    "name" text NOT NULL,
    "product_ids" uuid[] DEFAULT '{}'::uuid[] NOT NULL,
    "discount_type" text DEFAULT 'percentage' NOT NULL,
    "discount_value" numeric NOT NULL,
    "min_items" integer DEFAULT 2 NOT NULL,
    "coupon_id" uuid,
    "is_active" boolean DEFAULT true NOT NULL,
    "sort_order" integer DEFAULT 0 NOT NULL,
    "created_at" timestamp with time zone DEFAULT now() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

ALTER TABLE "public"."store_together_sets" OWNER TO "postgres";

DO $$ BEGIN
  ALTER TABLE ONLY "public"."store_together_sets"
    ADD CONSTRAINT "store_together_sets_pkey" PRIMARY KEY ("id");
EXCEPTION WHEN duplicate_object OR duplicate_table OR invalid_table_definition THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE ONLY "public"."store_together_sets"
    ADD CONSTRAINT "store_together_sets_store_id_fkey"
    FOREIGN KEY ("store_id") REFERENCES "public"."stores"("id") ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL; END $$;

-- Deleting the coupon by hand only unlinks it; the set then shows no discount and the app re-creates the coupon on its next save.
DO $$ BEGIN
  ALTER TABLE ONLY "public"."store_together_sets"
    ADD CONSTRAINT "store_together_sets_coupon_id_fkey"
    FOREIGN KEY ("coupon_id") REFERENCES "public"."coupons"("id") ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE ONLY "public"."store_together_sets"
    ADD CONSTRAINT "store_together_sets_discount_type_check"
    CHECK ("discount_type" IN ('percentage', 'fixed_amount'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE ONLY "public"."store_together_sets"
    ADD CONSTRAINT "store_together_sets_values_check"
    CHECK ("discount_value" > 0 AND "min_items" >= 2);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE INDEX IF NOT EXISTS "store_together_sets_store_sort_idx"
  ON "public"."store_together_sets" ("store_id", "sort_order");

GRANT ALL ON TABLE "public"."store_together_sets" TO "service_role";
GRANT SELECT ON TABLE "public"."store_together_sets" TO "anon", "authenticated";

ALTER TABLE "public"."store_together_sets" ENABLE ROW LEVEL SECURITY;

-- Visitors see only live sets; the owner's full list goes through supabaseAdmin.
DO $$ BEGIN
  CREATE POLICY "store_together_sets_public_read" ON "public"."store_together_sets" FOR SELECT USING (("is_active" = true));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE POLICY "store_together_sets_service_write" ON "public"."store_together_sets" USING (("auth"."role"() = 'service_role'::"text"));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

COMMENT ON TABLE "public"."store_together_sets" IS
  'Better together sets shown on the store home page. coupon_id is the auto-apply coupon that carries the discount; the app keeps it in step with this row.';
