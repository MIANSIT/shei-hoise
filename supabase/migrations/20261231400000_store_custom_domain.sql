-- A shop's own domain (Enterprise plan, feature key: custom_domain).
-- The owner enters it in Settings > Own domain. It is live while the plan has
-- the feature and the domain's A record points at the server; the app checks
-- DNS itself, so no "verified" flag is stored here.
-- Stored lowercase, without protocol, path or "www.".
ALTER TABLE "public"."stores"
    ADD COLUMN IF NOT EXISTS "custom_domain" character varying(253);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'stores_custom_domain_format') THEN
    ALTER TABLE "public"."stores"
      ADD CONSTRAINT "stores_custom_domain_format"
      CHECK ("custom_domain" IS NULL OR "custom_domain" ~ '^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$');
  END IF;
END $$;

-- One domain belongs to one shop.
CREATE UNIQUE INDEX IF NOT EXISTS "stores_custom_domain_key"
    ON "public"."stores" ("custom_domain")
    WHERE "custom_domain" IS NOT NULL;

-- Turn the feature on for Enterprise (the plan whose price is set per store).
UPDATE "public"."subscription_plans"
   SET "features" = "features" || '{"custom_domain": true}'::jsonb
 WHERE "features" ->> 'custom_pricing' = 'true'
   AND COALESCE("features" ->> 'custom_domain', '') <> 'true';

NOTIFY pgrst, 'reload schema';
