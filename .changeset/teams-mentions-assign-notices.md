---
'@getmunin/backend-core': minor
'@getmunin/db': minor
---

Three Teams bridge features that Slack already had:
- **Escalation mentions.** The escalations route can @mention chosen people on every handover alert. `teams_set_routing` takes `mentionAadObjectIds`, and each id must belong to someone in the channel's team. Migration `0149_teams_route_mentions` adds `teams_channel_routes.mentions`, which holds each person's member id and display name.
- **`!assign` from a thread.** `!assign me` or `!assign @Name` assigns the conversation, as long as the named teammate is linked to a Munin member. A bare `!assign`, or one that only mentions the bot, gets a private usage hint instead of being filed as an internal note.
- **Private notices.** The notices the bot sends a single operator now go out as a Teams targeted message, visible only to that person. If Teams refuses the targeted message, the bot falls back to the earlier @mention in the thread.
