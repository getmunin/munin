---
'@getmunin/backend-core': patch
'@getmunin/dashboard-pages': patch
---

Review no longer flashes its first-run screen before showing the queue. The setup snapshot's `reviewQueue.lastDecisionAt` now comes from the latest decision of any kind (the same feed as the Decided tab) instead of only knowledge-base curation decisions, and the dashboard waits for the lists whenever any decision exists, because the Decided tab lists decisions of every age. The Decided tab's empty state no longer promises that decisions stay for 30 days.
