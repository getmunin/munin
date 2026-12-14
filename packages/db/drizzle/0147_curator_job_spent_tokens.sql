-- last_total_tokens holds only the successful attempt's usage, and failed
-- attempts reported none, so tokens burnt by a job that failed before it
-- succeeded (or never succeeded) showed up nowhere but the org-wide meter.
-- spent_tokens adds up every attempt, failed ones included. Existing rows
-- start from the usage we already know about.
ALTER TABLE "curator_jobs" ADD COLUMN IF NOT EXISTS "spent_tokens" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
DO $$
BEGIN
  PERFORM set_config('app.bypass_rls', 'on', true);

  UPDATE "curator_jobs"
     SET "spent_tokens" = "last_total_tokens"
   WHERE "spent_tokens" = 0
     AND "last_total_tokens" > 0;
END $$;
