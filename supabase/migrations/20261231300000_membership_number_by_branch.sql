-- Membership numbers by branch.
--   customer_memberships.branch_id        the branch that gave the membership (null = no branch, or given before branches)
--   store_settings.membership_number_prefix  start of every suggested number, e.g. "Paw" -> Paw-226-003
-- The branch code in the number (the "2" of Paw-226-003) is the existing store_branches.code.
-- Additive and safe to run again.

ALTER TABLE "public"."customer_memberships"
    ADD COLUMN IF NOT EXISTS "branch_id" uuid REFERENCES "public"."store_branches"("id") ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS "customer_memberships_branch_idx" ON "public"."customer_memberships" ("branch_id");

ALTER TABLE "public"."store_settings"
    ADD COLUMN IF NOT EXISTS "membership_number_prefix" character varying(20);

NOTIFY pgrst, 'reload schema';
