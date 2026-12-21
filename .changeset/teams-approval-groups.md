---
'@getmunin/backend-core': minor
---

Teams approval cards now thread under a parent post, as Slack's do. Outreach drafts group by campaign, or by journey for journey steps. The parent keeps a running pending count and moves to a fresh post each day or with each new batch, and the old parent points to the new one. The variants of a social post set group under a parent that warns when a sibling of the published variant is still open. The locales of a CMS article group under a parent that lists the pending locales, and a locale card that posted alone is moved into the thread once a sibling arrives. `TeamsApiClient` gains `deleteActivity`, which is used to remove the card that was moved.
