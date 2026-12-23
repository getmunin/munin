---
'@getmunin/agent-runtime': patch
'@getmunin/agent-host': patch
'@getmunin/backend-core': patch
'@getmunin/db': patch
---

Stop brief AI-provider and mail-server hiccups from emailing org owners, and retry background AI jobs that hit one.

**Background jobs.** A job whose AI call failed was parked until some other AI call for the same org succeeded, which could take days in a quiet org.

- An outage (HTTP 408, 500, 502, 503, 504, 529) or a rate limit now retries on a timer: after 2–4 minutes at first, doubling up to 30–60 minutes, eight times. After that the job waits for the provider to recover, as before, and is given up after twelve such failures in total. None of this spends the job's own attempts. Migration `0152_curator_provider_failures` adds the counter.
- A retry that came due while the runner was restarting is picked up within about 30 seconds.
- Recovery no longer fails when parked jobs share a dedupe key. Putting two back in the queue broke the unique index and rolled the recovery back, which also left the alert open. The newest copy now runs and the others are marked `dead`.

**AI calls.** A 502, 503 or 504 is retried up to twice within the call, but only during the call's first minute, so a slow timeout cannot outlast the job's lease.

**Alerts.**

- Those HTTP statuses have their own error code, `provider_unavailable` (previously `provider_other`).
- An outage or rate limit opens an `llm_provider` alert only when calls are still failing five minutes after the first failure, with no success in between. A rejected key, a wrong model or a blocked region still alerts on the first failure.
- A rejected mailbox login opens a `channel_inbound` alert on the third in a row, about three minutes in, instead of the first. Five in a row still deactivate the channel.
