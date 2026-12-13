-- Store social links as a list the owner builds (Facebook, TikTok, Telegram, ...),
-- instead of four fixed columns. The old four columns stay and are kept in step
-- on every save, so nothing that still reads them breaks; a store whose "links"
-- is NULL simply shows what its old columns hold.
ALTER TABLE "public"."store_social_media"
  ADD COLUMN IF NOT EXISTS "links" jsonb;
