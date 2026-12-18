-- An order with no chosen day was dated with the UTC day, which is yesterday between midnight and 6 AM in Bangladesh.
-- New orders are now dated with today's Bangladesh date. Old orders are not changed by this file.
ALTER TABLE "public"."orders"
    ALTER COLUMN "order_date" SET DEFAULT ((now() AT TIME ZONE 'Asia/Dhaka')::date);

NOTIFY pgrst, 'reload schema';
