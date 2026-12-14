---
'@getmunin/backend-core': minor
'@getmunin/db': minor
'@getmunin/dashboard-pages': patch
---

Approval cards in Microsoft Teams. CRM merge proposals, outreach and journey drafts, KB curation candidates, social post drafts and CMS drafts now post as Adaptive Cards with approve and dismiss buttons. The buttons decide the item as the teammate who clicked, through the same executor Slack uses, so the fingerprint, voice/SMS and linked-account rules match. A card updates in place when its item is revised or decided, wherever that happens, and then names who decided it.

`teams_set_routing` and the dashboard Teams card accept a new `approvals` route purpose. Cards go to that channel, then to the escalations channel, then to the default one. Cards are not yet grouped under campaign, post-set or translation parents, and content announcements are still Slack-only.

Migration `0150_teams_approval_cards` adds `teams_deliveries.subject_key`, so approval deliveries queue in order per item the way conversation deliveries queue per conversation. It also adds `teams_notification_links`, which records where each card was posted.

The approval event list (`APPROVAL_EVENT_TYPES`) and `subjectTypeOf` move to `operator-bridge/bridge-approvals.ts`. `slack.constants.ts` still re-exports both.
