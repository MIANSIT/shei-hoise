-- Storefront WhatsApp chat: an optional dedicated number (falls back to the
-- store's contact phone) and an owner switch for the button and home banner.
ALTER TABLE "public"."stores"
  ADD COLUMN IF NOT EXISTS "whatsapp_number" character varying(20),
  ADD COLUMN IF NOT EXISTS "whatsapp_chat_enabled" boolean DEFAULT true NOT NULL;
