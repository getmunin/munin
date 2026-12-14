---
'@getmunin/backend-core': minor
'@getmunin/dashboard-pages': minor
---

Operator bridges can now remove a single channel route. `teams_remove_route` and `slack_remove_route` (and `DELETE /v1/{teams,slack}/routing/:routeId`) drop one route by id, so a purpose falls back to its default channel or a source-channel override goes away; the org's default route cannot be removed and is repointed instead. The Slack and Teams configure dialogs in the dashboard now set a channel per routing purpose — handover alerts for both, plus approval cards and publish announcements for Slack — and clear one back to its fallback. `PUT /v1/slack/routing` accepts the `approvals` and `content` purposes the MCP tool already took.
