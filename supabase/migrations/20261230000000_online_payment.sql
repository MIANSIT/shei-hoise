-- Manual online payment on the storefront (bKash number / Bangla QR): the shop's payment details, and one row per
-- order that was placed with online payment. New tables only; no existing table changes. Safe to run again.

CREATE TABLE IF NOT EXISTS "public"."store_online_payment" (
    "store_id" uuid PRIMARY KEY REFERENCES "public"."stores"("id") ON DELETE CASCADE,
    "bkash_enabled" boolean DEFAULT false NOT NULL,
    "bkash_number" text,
    "bkash_type" text DEFAULT 'merchant' NOT NULL CHECK ("bkash_type" IN ('merchant', 'personal')),
    "qr_enabled" boolean DEFAULT false NOT NULL,
    "qr_url" text,
    "qr_name" text,
    "allow_delivery_only" boolean DEFAULT true NOT NULL,
    "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

-- Off = the shop takes no order without online payment (an advance, or the full amount).
ALTER TABLE "public"."store_online_payment"
    ADD COLUMN IF NOT EXISTS "cod_enabled" boolean DEFAULT true NOT NULL;

-- Where Bangla QR money lands: a mobile wallet or a bank account (the register counts it there).
ALTER TABLE "public"."store_online_payment"
    ADD COLUMN IF NOT EXISTS "qr_settles_to" text DEFAULT 'mobile_banking' NOT NULL
    CHECK ("qr_settles_to" IN ('mobile_banking', 'bank'));

CREATE TABLE IF NOT EXISTS "public"."order_online_payments" (
    "order_id" uuid PRIMARY KEY REFERENCES "public"."orders"("id") ON DELETE CASCADE,
    "store_id" uuid NOT NULL REFERENCES "public"."stores"("id") ON DELETE CASCADE,
    -- The private part of the customer's payment page link.
    "token" uuid DEFAULT gen_random_uuid() NOT NULL UNIQUE,
    "method" text NOT NULL CHECK ("method" IN ('bkash', 'bangla_qr')),
    "part" text NOT NULL CHECK ("part" IN ('full', 'delivery')),
    "amount" numeric(10,2) NOT NULL,
    "status" text DEFAULT 'waiting' NOT NULL
        CHECK ("status" IN ('waiting', 'submitted', 'received', 'not_found', 'switched_cod', 'cancelled')),
    "trx_id" text,
    "screenshot_path" text,
    "submitted_at" timestamp with time zone,
    "reviewed_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

-- "advance" = any other amount the shop asks for on an existing order (besides the whole order or the delivery charge).
ALTER TABLE "public"."order_online_payments" DROP CONSTRAINT IF EXISTS "order_online_payments_part_check";
ALTER TABLE "public"."order_online_payments"
    ADD CONSTRAINT "order_online_payments_part_check" CHECK ("part" IN ('full', 'delivery', 'advance'));

-- The amount read from the shopper's screenshot: a hint for the shop when it differs from what the order needs.
ALTER TABLE "public"."order_online_payments"
    ADD COLUMN IF NOT EXISTS "screenshot_amount" numeric(10,2);

CREATE INDEX IF NOT EXISTS "order_online_payments_store_status_idx"
    ON "public"."order_online_payments" ("store_id", "status");

-- One transaction ID pays for one order in a shop.
CREATE UNIQUE INDEX IF NOT EXISTS "order_online_payments_trx_uidx"
    ON "public"."order_online_payments" ("store_id", "trx_id")
    WHERE "trx_id" IS NOT NULL AND "status" IN ('submitted', 'received');

-- Read and written only by the server (service role): no policies on purpose.
ALTER TABLE "public"."store_online_payment" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."order_online_payments" ENABLE ROW LEVEL SECURITY;
GRANT ALL ON "public"."store_online_payment", "public"."order_online_payments" TO service_role;

DO $$
BEGIN
  INSERT INTO storage.buckets (id, name, public)
  VALUES ('payment-qr', 'payment-qr', true), ('payment-screenshots', 'payment-screenshots', false)
  ON CONFLICT (id) DO NOTHING;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'Create the storage buckets payment-qr (public) and payment-screenshots (private) by hand: %', SQLERRM;
END $$;

NOTIFY pgrst, 'reload schema';
