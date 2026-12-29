---
'@getmunin/db': minor
'@getmunin/backend-core': minor
'@getmunin/agent-host': minor
---

The API stays up when it loses its database connection, and reconnects when the database is back. Before, every replica could exit within seconds of a database restart or failover: the background workers left a failed lock query unhandled, and the Postgres driver threw where nothing could catch it when a transaction's connection dropped.

While the database is away, requests that need it fail with a 500 and background workers log a warning and try again on their next tick. Afterwards the realtime listener listens again and agent runners check for curator jobs and unanswered conversations that arrived in between. An agent runner also gives up its replica locks as soon as the connection holding them is lost, so two replicas never both believe they serve the same organization.

The `postgres` driver moves from 3.4 to 4.4. `createDb` keeps version 3's parameter typing with `infer: true`. A project that also depends on `postgres` directly should move to `^4.4.0` so only one copy is installed. `runScheduledTick` is exported next to `withSchedulerLock` for timer callbacks: it logs a failed tick instead of rejecting.
