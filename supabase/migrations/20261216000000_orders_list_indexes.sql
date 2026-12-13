-- The dashboard orders list (getStoreOrders) asks PostgREST for one page of a
-- store's orders, newest first, with order_items embedded. Neither table had
-- an index for that: without one on (store_id, created_at) Postgres evaluated
-- the order_items embed — and its RLS check — for every order in the store,
-- then sorted, then kept 10. Ek Chimti passed the 8s statement_timeout at
-- ~6.6k orders and the page stopped loading (57014). With these, the newest
-- page is read straight off the index and each embed is an index lookup.
--
-- Plain CREATE INDEX (not CONCURRENTLY) so this runs from Studio's SQL editor,
-- which wraps statements in a transaction. Both tables are small enough that
-- the brief write lock is not noticeable.

CREATE INDEX IF NOT EXISTS "orders_store_id_created_at_idx"
  ON "public"."orders" USING "btree" ("store_id", "created_at" DESC);

CREATE INDEX IF NOT EXISTS "order_items_order_id_idx"
  ON "public"."order_items" USING "btree" ("order_id");
