-- The products the owner chose for the turning ring at the top of the store
-- home page. A separate small table (not a column on products) so the product
-- form and every product query stay untouched: a store with no rows here keeps
-- the automatic choice (best sellers, then flash sale, then featured).
-- At most 6 are used by the page; the admin screen enforces that.

CREATE TABLE IF NOT EXISTS "public"."store_home_ring" (
    "id" uuid DEFAULT gen_random_uuid() NOT NULL,
    "store_id" uuid NOT NULL,
    "product_id" uuid NOT NULL,
    "sort_order" integer DEFAULT 0 NOT NULL,
    "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

ALTER TABLE "public"."store_home_ring" OWNER TO "postgres";

DO $$ BEGIN
  ALTER TABLE ONLY "public"."store_home_ring"
    ADD CONSTRAINT "store_home_ring_pkey" PRIMARY KEY ("id");
EXCEPTION WHEN duplicate_object OR duplicate_table OR invalid_table_definition THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE ONLY "public"."store_home_ring"
    ADD CONSTRAINT "store_home_ring_store_id_fkey"
    FOREIGN KEY ("store_id") REFERENCES "public"."stores"("id") ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE ONLY "public"."store_home_ring"
    ADD CONSTRAINT "store_home_ring_product_id_fkey"
    FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL; END $$;

-- A product appears once per store.
DO $$ BEGIN
  ALTER TABLE ONLY "public"."store_home_ring"
    ADD CONSTRAINT "store_home_ring_store_product_key" UNIQUE ("store_id", "product_id");
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL; END $$;

CREATE INDEX IF NOT EXISTS "store_home_ring_store_sort_idx"
  ON "public"."store_home_ring" ("store_id", "sort_order");

GRANT ALL ON TABLE "public"."store_home_ring" TO "service_role";
GRANT SELECT ON TABLE "public"."store_home_ring" TO "anon", "authenticated";

ALTER TABLE "public"."store_home_ring" ENABLE ROW LEVEL SECURITY;

-- Storefront visitors only need to know which products are on the ring; the
-- rows hold nothing but ids. Writes go through supabaseAdmin (service role).
DO $$ BEGIN
  CREATE POLICY "store_home_ring_public_read" ON "public"."store_home_ring" FOR SELECT USING (true);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE POLICY "store_home_ring_service_write" ON "public"."store_home_ring" USING (("auth"."role"() = 'service_role'::"text"));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

COMMENT ON TABLE "public"."store_home_ring" IS
  'Products the owner picked for the 3D ring on the store home page, in display order (sort_order). Empty = the page chooses automatically.';
