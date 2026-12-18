-- Which "What's new" notes a dashboard owner has already seen, so each one pops up once per owner.
-- New table only; no existing table changes. Safe to run again.

CREATE TABLE IF NOT EXISTS "public"."dashboard_updates_seen" (
    "user_id" uuid NOT NULL,
    "update_id" text NOT NULL,
    "seen_at" timestamp with time zone DEFAULT now() NOT NULL,
    PRIMARY KEY ("user_id", "update_id")
);

-- Read and written only by the server (service role): no policies on purpose.
ALTER TABLE "public"."dashboard_updates_seen" ENABLE ROW LEVEL SECURITY;
GRANT ALL ON "public"."dashboard_updates_seen" TO service_role;

NOTIFY pgrst, 'reload schema';
