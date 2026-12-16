-- An end date for an offer: when it passes, the product (used for bundles) is switched to inactive,
-- so the storefront stops showing it. Needs the pg_cron extension, which is installed.
ALTER TABLE "public"."products"
  ADD COLUMN IF NOT EXISTS "available_until" timestamptz;

CREATE INDEX IF NOT EXISTS "products_available_until_idx"
  ON "public"."products" ("available_until")
  WHERE "available_until" IS NOT NULL AND "status" = 'active';

-- Runs every minute. Only touches active products whose end date has passed.
CREATE OR REPLACE FUNCTION "public"."expire_ended_products"() RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE n integer;
BEGIN
  UPDATE products SET status = 'inactive'
   WHERE status = 'active' AND available_until IS NOT NULL AND available_until <= now();
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END $$;

REVOKE ALL ON FUNCTION "public"."expire_ended_products"() FROM PUBLIC, anon, authenticated;

-- Re-running this migration replaces the job instead of adding a second one.
DO $$
BEGIN
  PERFORM cron.unschedule('expire-ended-products');
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

SELECT cron.schedule('expire-ended-products', '* * * * *', 'SELECT public.expire_ended_products()');
