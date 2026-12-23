-- Counts transient AI-provider failures per job separately from "attempts", so
-- an outage can be retried on a timer without spending the job's own attempts.
ALTER TABLE "curator_jobs"
  ADD COLUMN IF NOT EXISTS "provider_failures" integer DEFAULT 0 NOT NULL;
