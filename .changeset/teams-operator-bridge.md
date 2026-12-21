---
'@getmunin/backend-core': minor
'@getmunin/db': minor
'@getmunin/types': minor
'@getmunin/dashboard-pages': minor
---

Microsoft Teams operator bridge. Conversations mirror into a Teams channel as threads, the way the Slack bridge works. Each conversation gets a root card with a live status line and *Take over* / *Release* / *Close* / *Reopen* buttons. Customer messages, AI replies, teammate replies and internal notes post as thread replies. Status and assignment changes post as thread notes. Handover requests also raise an alert in an optional escalations channel. A thread reply goes to the customer over the conversation's original channel, sent as the teammate whose Teams account matches an org member. A reply starting with `!` stays an internal note. The thread a reply belongs to is read from `channelData.replyChain.id`, which Teams sends on every thread reply; parsing the `;messageid=` suffix of the conversation id is only a fallback, since Microsoft discourages relying on that format. Card buttons act as that same teammate.

Every org brings its own bot. Azure has not allowed new multi-tenant bots since 31 July 2025, so one shared Munin bot cannot post into every customer's tenant. Instead an org registers a single-tenant bot and connects it with `teams_create_connection`; the Teams Developer Portal works without an Azure subscription. The client secret is entered through the existing credential handoff and checked against Microsoft before it is stored. Munin generates the Teams app package (manifest v1.25 plus icons) with the bot id filled in. The manifest declares `supportsChannelFeatures: "tier1"`, without which Teams refuses to upload a v1.25 app; the bot qualifies because nothing it delivers depends on channel membership. The package requests the `ChannelMessage.Read.Group` resource-specific permission, which lets plain thread replies reach Munin without @mentioning the bot.

- **MCP tools** (`teams:read` / `teams:write` scopes): `teams_get_status`, `teams_create_connection`, `teams_request_credentials`, `teams_list_channels`, `teams_set_routing`, `teams_send_test_message`, `teams_list_user_links`, `teams_link_user`, `teams_unlink_user`, `teams_disconnect`.
- **Skill**: `skill://teams/connect-teams` walks through bot registration, installing the app package, and routing.
- **Control plane** under `/v1/teams`, including `GET /v1/teams/app-package`. The public Bot Framework messaging endpoint is `POST /v1/teams/messages`.
- **Dashboard**: a Microsoft Teams card on the Integrations page, next to Slack. Each card shows its own loading error, so a Teams failure no longer hides the Slack card. Connecting uses the same two-step dialog as Facebook and LinkedIn:
  - numbered steps for registering the bot in the Developer Portal, with the messaging endpoint to copy;
  - then the bot ID, tenant ID and client secret in one form.

  A wrong secret leaves no half-connected bot behind. A second dialog walks through downloading the app package, adding it to a team, and picking the default channel. The step, eyebrow and copy-field pieces of the Facebook/LinkedIn dialog moved into a shared `setup-dialog-kit.tsx`.

Security:
- Inbound activities are authenticated by the Bot Connector JWT, not a shared secret:
  - the signature is checked against Microsoft's published keys, and the key must be endorsed for `msteams`;
  - the issuer is checked;
  - the audience must be a connected bot, which is also how the org is resolved;
  - the token's `serviceurl` claim must match the activity.
- An activity whose tenant is missing or differs from the bot's tenant is dropped.
- A bot id only routes traffic once its secret has been verified. The unique index on `teams_integrations.app_id` is partial, covering only rows with a stored secret, so another org cannot squat on a bot id it doesn't own.
- A sender is linked to an org member by email or UPN only when Teams reports the bot's own tenant, a non-guest role and the same Entra object id. Everyone else gets a notice with their object id, which an admin can pass to `teams_link_user`.

Delivery:
- Outbound calls only go to allow-listed Bot Connector hosts.
- Sends are paced per channel to stay inside Teams' rate limits, including the 8-per-2-seconds window. A throttled delivery is rescheduled without spending one of its retries.
- A blocked or removed bot fails its delivery immediately. So does a message Teams rejects as too large; messages are cut by escaped byte length to stay well under the 100 KB limit.
- Widget conversations nobody has engaged with yet are held back until someone does, as on Slack. A voice message still being transcribed shows as pending.
- Card clicks are answered within Teams' invoke deadline even when the action is slow.
- A team the bot never saw installed is recorded from the first activity that names it.

Not in this release: approval cards, CMS content announcements, attachments, and private or shared channels.

Migration `0149_teams_operator_bridge` adds the `teams_*` tables, with RLS policies in `teams.sql`.
