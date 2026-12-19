-- Each shop can connect its own Google Analytics 4 property and Google Ads account.
-- Only the IDs are stored, never a pasted script: the storefront builds the tag itself,
-- so one shop cannot run code on pages that every shop shares.
--   google_analytics_id    GA4 Measurement ID (G-XXXXXXX) or Google tag ID (GT-XXXXXXX)
--   google_ads_id          Google Ads tag ID (AW-123456789)
--   google_ads_purchase_label  Conversion label of the Ads "Purchase" action (the part after the "/")
ALTER TABLE "public"."store_settings"
    ADD COLUMN IF NOT EXISTS "google_analytics_id" character varying(32),
    ADD COLUMN IF NOT EXISTS "google_ads_id" character varying(32),
    ADD COLUMN IF NOT EXISTS "google_ads_purchase_label" character varying(64);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'store_settings_google_analytics_id_format') THEN
    ALTER TABLE "public"."store_settings"
      ADD CONSTRAINT "store_settings_google_analytics_id_format"
      CHECK ("google_analytics_id" IS NULL OR "google_analytics_id" ~ '^(G|GT)-[A-Z0-9]{4,20}$');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'store_settings_google_ads_id_format') THEN
    ALTER TABLE "public"."store_settings"
      ADD CONSTRAINT "store_settings_google_ads_id_format"
      CHECK ("google_ads_id" IS NULL OR "google_ads_id" ~ '^AW-[0-9]{6,15}$');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'store_settings_google_ads_purchase_label_format') THEN
    ALTER TABLE "public"."store_settings"
      ADD CONSTRAINT "store_settings_google_ads_purchase_label_format"
      CHECK ("google_ads_purchase_label" IS NULL OR "google_ads_purchase_label" ~ '^[A-Za-z0-9_-]{4,64}$');
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';
