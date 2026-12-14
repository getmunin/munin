---
'@getmunin/agent-runtime': minor
'@getmunin/agent-host': minor
'@getmunin/backend-core': minor
'@getmunin/db': minor
---

Background jobs now account for the tokens their failed attempts used. A skill pass that fails partway through reports the tokens it had already spent, the runner sends them with the failure, and `POST /v1/curator/jobs/:id/fail` accepts an optional `totalTokens`. A new `curator_jobs.spent_tokens` column adds up every attempt, failed and successful, while `last_total_tokens` keeps meaning the successful attempt. The migration backfills `spent_tokens` from `last_total_tokens`.

The AI-tokens usage page ranks jobs by `spent_tokens`, so a job that failed before succeeding, or never succeeded, shows its full cost instead of leaving it under "Not attributed".
