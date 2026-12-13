-- Optional end date on a hero slide. While it is in the future the storefront
-- shows a countdown on the banner; once it passes the countdown simply
-- disappears (the slide itself stays until the owner turns it off).
-- NULL = no countdown, which is how every existing slide behaves.
ALTER TABLE "public"."store_hero_slides"
  ADD COLUMN IF NOT EXISTS "ends_at" timestamp with time zone;
