-- Owner switch: print the customer's previous due (their other unpaid orders) on invoices.
-- Off by default, so every existing store keeps printing invoices exactly as before.
ALTER TABLE "public"."stores"
  ADD COLUMN IF NOT EXISTS "invoice_show_previous_due" boolean DEFAULT false NOT NULL;

NOTIFY pgrst, 'reload schema';
