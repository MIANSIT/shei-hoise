-- A product given free with an order.
--
-- A gift line sells at 0 (unit_price and total_price are 0), so totals, dues and sales need no change, and its
-- cost_price still counts, so profit shows what the gift really cost. gift_unit_price keeps the usual price:
-- NOT NULL means "this line is a gift".
--
-- Additive: one nullable column. Apply BEFORE deploying, or saving an order with a gift fails.
ALTER TABLE "public"."order_items"
  ADD COLUMN IF NOT EXISTS "gift_unit_price" numeric(10,2);
