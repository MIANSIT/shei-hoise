-- A coupon can leave some categories out.
--
-- coupons.excluded_category_ids empty = nothing is left out (as before). A product that sits in ANY of these
-- categories never gets the coupon, even when it also sits in a category the coupon is limited to. Example: a
-- coupon for Accessories that skips Local — a handmade collar tagged Accessories + Local gets no discount.
--
-- Additive and safe to apply before the code ships: every existing coupon keeps an empty list, and the code only
-- sends this column when categories were picked to leave out.

ALTER TABLE "public"."coupons"
  ADD COLUMN IF NOT EXISTS "excluded_category_ids" uuid[] DEFAULT '{}' NOT NULL;

NOTIFY pgrst, 'reload schema';
