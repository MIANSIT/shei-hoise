-- Keep every return to a supplier, with its products, so a Return Memo can be printed and reprinted.
--
-- Before this, a return saved only one "credit" row in supplier_ledger: no number and no product list.
-- Now a return is a row in supplier_returns (numbered per store: 1, 2, 3 ... shown as SR-0001) with its
-- lines in supplier_return_items, and the ledger credit links back to it. save_supplier_return() writes
-- all three in ONE transaction. Stock is still taken out by the server action before it calls this.
--
-- Returns made before this migration stay as plain ledger credits and have no memo.
--
-- Additive: two new tables, one new nullable column, one new function.
-- Apply this BEFORE deploying the code that uses it, or saving a return will fail.
-- Requires 20261101000000_add_suppliers.sql, 20261103000000_add_supplier_ledger.sql,
-- 20261105000000_money_paid_from.sql, 20261125000000_supplier_return_credit.sql and
-- 20261002000000_add_store_branches.sql.
--
-- Only server code (service role, after its own permission checks) reads or writes these tables, so
-- row-level security is on with no policy.

CREATE TABLE IF NOT EXISTS "public"."supplier_returns" (
    "id" uuid DEFAULT gen_random_uuid() NOT NULL PRIMARY KEY,
    "store_id" uuid NOT NULL REFERENCES "public"."stores"("id") ON DELETE CASCADE,
    "branch_id" uuid REFERENCES "public"."store_branches"("id") ON DELETE SET NULL,
    "supplier_id" uuid NOT NULL REFERENCES "public"."suppliers"("id") ON DELETE CASCADE,
    "return_no" integer NOT NULL,
    "return_date" date NOT NULL,
    "total" numeric(12,2) NOT NULL,
    "note" text,
    "created_by" uuid REFERENCES "public"."users"("id") ON DELETE SET NULL,
    "created_at" timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT "supplier_returns_total_check" CHECK ("total" > 0)
);
ALTER TABLE "public"."supplier_returns" OWNER TO "postgres";
CREATE UNIQUE INDEX IF NOT EXISTS "supplier_returns_store_no_uidx" ON "public"."supplier_returns" ("store_id", "return_no");

CREATE TABLE IF NOT EXISTS "public"."supplier_return_items" (
    "id" uuid DEFAULT gen_random_uuid() NOT NULL PRIMARY KEY,
    "return_id" uuid NOT NULL REFERENCES "public"."supplier_returns"("id") ON DELETE CASCADE,
    "store_id" uuid NOT NULL REFERENCES "public"."stores"("id") ON DELETE CASCADE,
    -- The names are copied, so an old memo still prints after a product is renamed or deleted.
    "product_id" uuid REFERENCES "public"."products"("id") ON DELETE SET NULL,
    "variant_id" uuid REFERENCES "public"."product_variants"("id") ON DELETE SET NULL,
    "product_name" text NOT NULL,
    "variant_name" text,
    "quantity" integer NOT NULL,
    "unit_credit" numeric(12,2) NOT NULL,
    "position" integer NOT NULL,
    CONSTRAINT "supplier_return_items_qty_check" CHECK ("quantity" > 0),
    CONSTRAINT "supplier_return_items_credit_check" CHECK ("unit_credit" >= 0)
);
ALTER TABLE "public"."supplier_return_items" OWNER TO "postgres";
CREATE INDEX IF NOT EXISTS "supplier_return_items_return_idx" ON "public"."supplier_return_items" ("return_id");

GRANT ALL ON TABLE "public"."supplier_returns" TO "service_role";
GRANT ALL ON TABLE "public"."supplier_return_items" TO "service_role";
ALTER TABLE "public"."supplier_returns" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."supplier_return_items" ENABLE ROW LEVEL SECURITY;

ALTER TABLE "public"."supplier_ledger"
  ADD COLUMN IF NOT EXISTS "supplier_return_id" uuid REFERENCES "public"."supplier_returns"("id") ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS "supplier_ledger_return_idx"
  ON "public"."supplier_ledger" ("supplier_return_id") WHERE "supplier_return_id" IS NOT NULL;

-- p_items: [{"product_id": uuid, "variant_id": uuid|null, "quantity": int > 0, "unit_credit": number >= 0}]
-- Returns {"return_id", "return_no", "total"}.
CREATE OR REPLACE FUNCTION "public"."save_supplier_return"(
    "p_store_id" "uuid",
    "p_supplier_id" "uuid",
    "p_branch_id" "uuid",
    "p_date" "date",
    "p_note" "text",
    "p_items" "jsonb",
    "p_created_by" "uuid"
) RETURNS "jsonb"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public'
    AS $$
DECLARE
  v_return_id uuid := gen_random_uuid();
  v_no integer;
  v_total numeric;
  v_note text := NULLIF(btrim(COALESCE(p_note, '')), '');
  v_product_name text;
  v_variant_name text;
  it record;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.suppliers WHERE id = p_supplier_id AND store_id = p_store_id) THEN
    RAISE EXCEPTION 'Supplier not found';
  END IF;
  IF p_branch_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.store_branches WHERE id = p_branch_id AND store_id = p_store_id
  ) THEN
    RAISE EXCEPTION 'Branch not found';
  END IF;
  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Add at least one product';
  END IF;

  SELECT round(SUM(round((x ->> 'quantity')::integer * (x ->> 'unit_credit')::numeric, 2)), 2)
    INTO v_total FROM jsonb_array_elements(p_items) AS x;
  IF v_total IS NULL OR v_total <= 0 THEN
    RAISE EXCEPTION 'Enter what the supplier credits for the goods';
  END IF;

  -- One return at a time per store, so two people never get the same number.
  PERFORM pg_advisory_xact_lock(hashtext('supplier_return:' || p_store_id::text));
  SELECT COALESCE(MAX(return_no), 0) + 1 INTO v_no FROM public.supplier_returns WHERE store_id = p_store_id;

  INSERT INTO public.supplier_returns
    (id, store_id, branch_id, supplier_id, return_no, return_date, total, note, created_by)
  VALUES
    (v_return_id, p_store_id, p_branch_id, p_supplier_id, v_no, p_date, v_total, v_note, p_created_by);

  FOR it IN
    SELECT (x ->> 'product_id')::uuid AS product_id,
           NULLIF(x ->> 'variant_id', '')::uuid AS variant_id,
           (x ->> 'quantity')::integer AS quantity,
           (x ->> 'unit_credit')::numeric AS unit_credit,
           n::integer AS position
    FROM jsonb_array_elements(p_items) WITH ORDINALITY AS t(x, n)
  LOOP
    SELECT p.name INTO v_product_name FROM public.products p WHERE p.id = it.product_id AND p.store_id = p_store_id;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Product does not belong to this store';
    END IF;
    v_variant_name := NULL;
    IF it.variant_id IS NOT NULL THEN
      SELECT v.variant_name INTO v_variant_name
      FROM public.product_variants v WHERE v.id = it.variant_id AND v.product_id = it.product_id;
      IF NOT FOUND THEN
        RAISE EXCEPTION 'Variant does not belong to this product';
      END IF;
    END IF;

    INSERT INTO public.supplier_return_items
      (return_id, store_id, product_id, variant_id, product_name, variant_name, quantity, unit_credit, position)
    VALUES
      (v_return_id, p_store_id, it.product_id, it.variant_id, v_product_name, v_variant_name,
       it.quantity, round(it.unit_credit, 2), it.position);
  END LOOP;

  INSERT INTO public.supplier_ledger
    (store_id, supplier_id, kind, amount, entry_date, note, branch_id, created_by, supplier_return_id)
  VALUES
    (p_store_id, p_supplier_id, 'credit', v_total, p_date,
     'Goods returned, SR-' || lpad(v_no::text, 4, '0') || COALESCE(': ' || v_note, ''),
     p_branch_id, p_created_by, v_return_id);

  RETURN jsonb_build_object('return_id', v_return_id, 'return_no', v_no, 'total', v_total);
END;
$$;
ALTER FUNCTION "public"."save_supplier_return"("uuid", "uuid", "uuid", "date", "text", "jsonb", "uuid") OWNER TO "postgres";
REVOKE ALL ON FUNCTION "public"."save_supplier_return"("uuid", "uuid", "uuid", "date", "text", "jsonb", "uuid") FROM PUBLIC, "anon", "authenticated";
GRANT EXECUTE ON FUNCTION "public"."save_supplier_return"("uuid", "uuid", "uuid", "date", "text", "jsonb", "uuid") TO "service_role";
