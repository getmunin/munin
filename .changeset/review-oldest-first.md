---
'@getmunin/backend-core': minor
'@getmunin/dashboard-pages': minor
---

The Review list is now sorted by age as its label says. Knowledge proposals used to come last and newest first; they now sit among the other items by how long they have waited. Click "Oldest first" to switch to newest first.

The numbers on Review, in the top bar and on the Waiting and Scheduled tabs, now count everything instead of stopping at 50 items of each kind. The list loads 50 decisions at a time with a "Load more" button, and nothing older is left out between them. A link to an item further down the list opens it.

`GET /v1/inbox` takes `order` (`newest`, the default, or `oldest`) and `limit` (1 to 1000, default 50). `limit` now covers all kinds together, with the translations of one CMS entry counted once, where it used to be a fixed 50 of each kind. The response adds `waitingTotal`, `waitingHasMore`, `scheduledTotal` and `scheduledHasMore`.

The logo and organization switcher in the top bar now line up with the list below it on Conversations, Review, Contacts and Content.

Approved broadcasts are listed by send time, soonest first, in Review and in `outreach_list_broadcasts` with `status: approved`.
