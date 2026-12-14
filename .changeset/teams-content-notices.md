---
'@getmunin/backend-core': minor
'@getmunin/dashboard-pages': patch
---

Teams now gets the announcements Slack already posts: a first publish of a CMS entry (with *Read it live* when the collection has a live URL), a journey or step paused by its guardrails, and a journey approval request with a *Decide in Munin* link. They go to a new `content` route purpose, or to the default channel if there isn't one. `teams_set_routing`, the REST controller and the dashboard Teams card all accept `content`. Later locales of an article published the same day reply under the first announcement. When the entry's draft card is in the same channel, the card shows *Published* and no separate announcement is posted.

`ANNOUNCEMENT_EVENT_TYPES`, `ANNOUNCEMENT_SUBJECT_TYPES` and `announcementSubjectRef` move to `operator-bridge/bridge-approvals.ts`. Slack re-exports them unchanged.
