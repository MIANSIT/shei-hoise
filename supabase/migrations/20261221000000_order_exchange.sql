-- Return / exchange of a delivered, paid order.
--
-- An exchange is a new order: returned items are lines with a NEGATIVE quantity, replacement items are normal lines,
-- and the order total is only the difference. Sales, cost, profit and cash reports therefore net out on the day of
-- the exchange, and the original order is never changed.
--
--   orders.exchange_of_order_id / exchange_of_order_number   the order the items came back from
--   order_items.return_of_item_id                            the original line a returned line reverses. A second line
--                                                            with a POSITIVE quantity and price 0 means the item came
--                                                            back damaged: its cost stays as a loss, no stock returns.
--
-- Additive: nothing existing changes. Safe to run again.

ALTER TABLE "public"."orders"
  ADD COLUMN IF NOT EXISTS "exchange_of_order_id" uuid REFERENCES "public"."orders"("id") ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS "exchange_of_order_number" text;

ALTER TABLE "public"."order_items"
  ADD COLUMN IF NOT EXISTS "return_of_item_id" uuid REFERENCES "public"."order_items"("id") ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS "orders_exchange_of_idx"
  ON "public"."orders" ("exchange_of_order_id") WHERE "exchange_of_order_id" IS NOT NULL;
CREATE INDEX IF NOT EXISTS "order_items_return_of_idx"
  ON "public"."order_items" ("return_of_item_id") WHERE "return_of_item_id" IS NOT NULL;
