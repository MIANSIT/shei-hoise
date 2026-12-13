-- Courier return / exchange: the old items travel back with the courier, so they go into stock only when the
-- exchange order is marked delivered. This flag remembers that they are still on the way.
ALTER TABLE "public"."orders"
  ADD COLUMN IF NOT EXISTS "return_restock_pending" boolean DEFAULT false NOT NULL;

NOTIFY pgrst, 'reload schema';
