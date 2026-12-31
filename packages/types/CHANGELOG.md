# @getmunin/types

## 5.68.0

No changes in this release.

## 5.67.0

No changes in this release.

## 5.66.0

### Minor Changes

- 83bda9c: Background agent jobs use far fewer model tokens.

  - The weekly knowledge-base, contact clean-up and first-touch passes are only queued for organizations that have something new to process. The knowledge-base pass now names the conversations to review: ones where a person answered in the last 7 days and no earlier pass, pending candidate or decision covers that answer. A handover that was closed without a human answer, or answered with an unedited draft, is no longer reviewed. One pass covers at most 10 conversations; the server logs how many it left out.
  - Setting a topic and title, and extracting a contact when a conversation closes, start with the conversation already loaded and stop as soon as their writes succeed, so they usually need one model call instead of several.
  - Background jobs read a compact version of a conversation, without delivery state, repeated ids and empty fields. `conv_get_conversation` returns the same result as before to every other caller.

## 5.65.0

### Minor Changes

- 2c9317e: Threll is set up in one place, with one API key. The new Threll card under Settings → Integrations connects phone, chat and email together: pick a threll, choose whether it takes calls, and tick which of its tools customers may use in chat and email. Lookup tools are ticked from the start. Tools that can change data are not. When a tool needs the customer to verify with Vipps, the dialog lists what is left to set up, with the return address to paste into the Vipps portal.

  The Channels page opens the same dialog, so Threll voice channels no longer have their own form. Existing Threll voice channels show up on the card as phone only and can add chat and email without a new key. The channel's knowledge settings moved to its More actions menu.

  Removing a Threll voice channel now also removes the webhook in Threll.

  New endpoints under `/v1/threll`: list, save and remove setups, and read the thrells, tools and Vipps status behind a key.

- ba1d85a: A custom MCP server can now ask the customer to verify who they are. When a tool result says `verification_required` and carries a link, Munin shows it as a button under the agent's reply in the chat widget and in email, and as a plain link in SMS and in the text part of an email. The label is written in the customer's language.

  The link is only used when it is `https` on the same host as the connection, and it is kept out of what the model reads. A reply that waits for approval keeps its button. The inbox shows that the draft has one, and a draft whose link has expired can no longer be sent.

- 1e1c9e1: A custom MCP server can tell Munin that the customer has finished verifying, and the agent answers the original question without waiting for a new message. The identity assertion carries a `verification_callback` token for the conversation, valid for 48 hours. The server sends it to `POST /v1/public/connectors/verification-finished` once the customer is verified.

  Munin adds a note to the conversation, reopens it if it was closed, and lets the agent look the question up again. The server's tool still decides whether the customer is verified. A repeated callback does nothing. Drafts, handover and conversations a person has taken over work as before. New event: `conversation.verification_finished`.

## 5.64.0

No changes in this release.

## 5.63.0

### Minor Changes

- c47ee86: Microsoft Teams operator bridge. Conversations mirror into a Teams channel as threads, the way the Slack bridge works. Each conversation gets a root card with a live status line and _Take over_ / _Release_ / _Close_ / _Reopen_ buttons. Customer messages, AI replies, teammate replies and internal notes post as thread replies. Status and assignment changes post as thread notes. Handover requests also raise an alert in an optional escalations channel. A thread reply goes to the customer over the conversation's original channel, sent as the teammate whose Teams account matches an org member. A reply starting with `!` stays an internal note. The thread a reply belongs to is read from `channelData.replyChain.id`, which Teams sends on every thread reply; parsing the `;messageid=` suffix of the conversation id is only a fallback, since Microsoft discourages relying on that format. Card buttons act as that same teammate.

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

## 5.62.0

No changes in this release.

## 5.61.1

No changes in this release.

## 5.61.0

No changes in this release.

## 5.60.0

No changes in this release.

## 5.59.0

No changes in this release.

## 5.58.0

No changes in this release.

## 5.57.0

No changes in this release.

## 5.56.1

No changes in this release.

## 5.56.0

### Patch Changes

- e954c5e: Bump dependencies to their latest minor and patch releases, including better-auth 1.7.28, NestJS 12.6, React 19.3, nodemailer 10.6 and mailparser 3.15. No major versions change. `@nestjs/common` is held at exactly 12.6.0 because 12.6.1 types `applyDecorators` with a return value that TypeScript rejects as a method or class decorator. Norwegian mobile numbers now display as `+47 999 99 999` instead of in pairs, following libphonenumber's updated metadata.

## 5.55.0

## 5.54.2

## 5.54.1

## 5.54.0

## 5.53.0

### Minor Changes

- cf2d407: New CRM company tools: `crm_get_company` (the company plus its live contact count and open deal count), `crm_search_companies` (name or domain fragment, or an exact registration number), `crm_lookup_companies` (check up to 200 registrations and 200 domains in one call and get back only the ones that already exist, plus any registration that is not a valid number for its country) and `crm_update_company` (partial patch with `fill-null` mode, matching `crm_update_contact`). `crm_create_company` accepts a `registration` and an `ownerUserId`, and `crm_list_companies` filters by tag, owner and `unowned`. Owner fields on company tools accept `"me"` for the signed-in person; a caller with no user, such as an API key, gets `crm_invalid`. Company updates emit the new `crm.company.updated` webhook event with the changed field names. Company events now carry `registrationCountry` and `registrationNumber` (`crm.company.created` also `name`), and `crm.deal.created` and `crm.deal.stage_changed` carry `companyId`, so a receiver outside the org can key companies on their registration. The webhooks skill's deal-stage example now describes the payload as it is (`stageId` and `winLoss`; there are no `fromStage`/`toStage` fields).

## 5.52.1

## 5.52.0

## 5.51.0

### Minor Changes

- 965df22: `conv_update_widget_channel` now takes a `name`, matching `analytics_update_tracker`'s existing shape: renaming a chat-widget channel no longer requires creating a new one (and rotating its widget key and identity secret) just to drop a temporary suffix like the `(new)` used while running two deployments side by side during a migration.

  The dashboard's widget channel edit dialog gained the matching "Internal name" field. The analytics tracker card also gained an edit dialog — previously the only way to rename a tracker or change its origin allowlist was through MCP — and its "Edit" button now sits beside the embed/install action, which moved to a secondary (ghost) style to match the chat widget card.

## 5.50.0

## 5.49.0

### Minor Changes

- 1ea7795: Journeys no longer need an outreach campaign to send through.

  - `journeys_create` with `senderChannelId` stores the journey's own email channel (`senderChannelId` on the journey) instead of creating a hidden campaign, and `journeys_update_sender` changes it, moving open emails along. A journey converted from a campaign keeps that link, and the campaign still stops proposing while the journey runs.
  - Journey proposals carry `journeyId` and no `campaignId`, and send from the journey's channel. The review inbox, decided feed and Slack approvals name the journey (`journey` on the proposal DTO).
  - Unsubscribe links in journey emails name the journey; `crm.contact.unsubscribed` carries `journeyId`, and the unsubscribe guardrail counts it against that journey. A stop decision is counted the same way.
  - Call outcomes from journey calls are extracted without a campaign.
  - A reply the journey hands to the team is answered in Conversations; outreach reply proposals stay for campaign threads.
  - Migration `0143_journey_proposals_without_campaign` adds `journeys.sender_channel_id` (filled from each journey's campaign) and `outreach_proposals.journey_id` (filled for existing journey proposals). It makes both campaign references nullable and adds a check that a proposal belongs to a campaign or, for journeys, to a journey. Proposals filed before this keep their campaign.

- ffdfdf2: Journey agent analytics and conversion: `journeys_get_agent_stats` (and `GET /v1/journeys/:id/agent-stats`) reports each agent step's runs, fallback rate, tokens, daily edge distribution and, for agent-drafted emails, edit and rejection rates; the report tab shows it. `journeys_simulate` now estimates agent runs, tokens and list-price cost. `entry.reentry: "concurrent"` starts one run per triggering event for event-triggered journeys without message steps. `journeys_create_from_campaign` converts an outreach campaign's first touch and sequence steps into a draft journey of agent-drafted emails.
- e9e172b: Journeys gain agent decide steps. An `agent` node with `mode: "decide"` asks a model one question about a person — "is this trial user likely to buy?" — and continues on exactly one of its declared edges. The model sees only the inputs the node lists (contact, company, latest reply, thread, recent product events, journey context), with national ID numbers masked and contact email reduced to its domain. The decision runs as a fast-tier curator job (`skill://journeys/decide-step`) that can only call `journeys_submit_decision` for its own step; the reason, confidence, job status and token use appear in the step trace.

  Every agent node declares a fallback edge, taken when no valid decision arrives within its timeout (ten minutes by default) — including when no model is configured — so nobody is left waiting. Simulations follow the fallback and say so in the publish dialog.

- 0510ace: Journey emails can be written by an agent for each person. A message step with `draftBy: "agent"`, a `brief` and the knowledge-base spaces to ground it in files a curator job (`skill://journeys/draft-step`) that rewrites the author's reference email from the facts the step may see, cites the documents its claims rest on, and submits it with `journeys_submit_draft`. The draft always goes to the review inbox with its sources; if the agent does not answer in time, the reference version is filed instead. Agent-drafted steps cannot be set to send without review yet.

  Agent steps gain an `enrich` mode: the agent fills declared fields (string, number, boolean, date or enum) through `journeys_submit_fields`, written to the contact's custom fields and to the journey context so later branches can route on them. Off-schema keys and values are refused.

- 0dad486: Journey steps with fixed text now run on their own once a person has read them at publish, and a changed email template holds sends instead of flooding the review inbox.

  - **Approval defaults.** The built-in journey templates and new email and chat steps added in the dashboard start on `approval: "auto"`: the publish review is the read, and after that the message sends to each person without a review, still under consent, unsubscribe, quiet hours and the weekly cap. Agent-drafted steps stay `draft_only` until they earn `auto`, and a step without `approval` is still `draft_only`. The trial onboarding playbook and `skill://journeys/build-journey` explain when to pick which.
  - **Template changes hold sends.** When an email template used by an `auto` step changes after publish, its emails stay approved and wait (re-checked hourly) instead of going back to review one by one, and one system alert per journey says it is holding emails. `journeys_get_template_changes` and `GET /v1/journeys/:id/template-changes` list the changed steps and how many emails are held; a signed-in person re-approves from the journey page, which shows the new template rendered with the step's text, re-pins the template and releases the held emails (`POST /v1/journeys/:id/template-changes/reapprove`, with the fingerprint from the list so a second change in between is refused). Emits `journey.templates.reapproved`.
  - **Transactional SMS can run on `auto`.** A `class: "transactional"` SMS step — a booking confirmation, a reminder the contact asked for — may use `auto`. Marketing SMS and every call still need a person. The journey editor gains a message type select and offers `auto` only where it is allowed (`canSendWithoutReview` in `@getmunin/types`).
  - **Consent shows up before publish.** `journeys_simulate` and the publish review warn (`no_lawful_basis`) when people in the sample would reach a marketing step without a recorded lawful basis, with how many. The trial onboarding playbook explains that product events never record consent, so the sign-up sync or an agent has to.
  - The publish dialog lists the steps that send without review first.

- ea4a2c8: Journey messages reach the right person on SMS, chat and calls, and events that can't be trusted no longer start journeys.

  - **SMS and chat threads follow the recipient.** A journey text or chat message reuses the last thread only when it still goes to the contact's current phone number or signed-in visitor; otherwise it opens a new one.
  - **Typed addresses don't count as verified.** A booking an anonymous chat guest makes, and a Shopify order whose customer email Shopify has not verified, is recorded as an event on nobody (`identityVerified: false` on `analytics.product_event.recorded`) instead of being tied to whoever owns that address, so it enters no journey and creates no trusted identity. A signed-in guest whose sign-in vouches for the email, and bookings made by staff, are tied to the contact as before.
  - **Shopify replays are duplicates.** Order events are keyed on the signed body rather than the unsigned webhook id, and an order last changed more than three days before it arrives is ignored.
  - **Phone quiet hours by default.** SMS and call steps, transactional ones included, wait out `settings.quietHours` or 21:00–08:00 in the person's timezone when the journey sets none (`00:00-00:00` for no window); the validator warns with `phone_quiet_hours` (`DEFAULT_PHONE_QUIET_HOURS`, `journeyQuietHours` in `@getmunin/types`).
  - **Agent steps read the thread that was replied on**, so a decide or draft step after an SMS or chat reply sees the reply. `thread` returns the latest ten messages, and `reply` and `thread` have email addresses and phone numbers masked like `events` and `context`.
  - **A `stop` decision unsubscribes from marketing.** Besides ending the person's other journeys, it sets `unsubscribedAt`, logs a note on the contact and emits `crm.contact.unsubscribed` (counted by the unsubscribe guardrail).
  - **Agent budget.** `settings.agentStepsPerDay` (default 1000) caps agent decisions, drafts and enrichments per journey per UTC day; past it, steps take their fallback and one system alert is raised.
  - Decide edges are looked up with `Object.hasOwn`, so `toString` or `constructor` is not an edge. Enrich steps cannot fill keys Munin sets itself (`timezone`, consent fields, `mergedInto`, `outreachOutcome*`), checked on submit as well as in the validator (`isReservedEnrichKey`).
  - `/v1/events` refuses `occurredAt` more than five minutes in the future and accepts at most 3000 events a minute per organization (`429` with `retryAfterSeconds` beyond that).

- 7fcea45: Journeys can write to people in the chat widget. A `message` step with `channel: "chat"` posts in the widget channel set in `settings.chatChannelId`, but only to a contact whose end user signed in with a verified widget identity; anyone else is skipped with `no_chat_identity`. A chat step carries markdown up to 2000 characters, can run `auto` when a person sets that while publishing, and keeps all of a person's journey chat messages on one channel in one server-started thread that the widget shows in any session. Consent, the weekly cap and quiet-while-talking apply; quiet hours do not.

  After sending, the step waits for `conversation.message.read` on that message. `seenTimeout` (default three days) bounds the wait and `onUnseen` routes an unseen message elsewhere, so a journey can fall back to email when the visitor never comes back. The simulator assumes the message is seen, and the graph labels chat steps. Agent-drafted chat messages are not available yet.

- 109a97f: Company journeys can send messages. A message step in a journey with `entry.subject: "company"` declares `recipients`, chosen by `tag`, `titleContains` or both, with a `max` (default 3, at most 10). The step files one proposal per chosen person, ordered by who was contacted most recently. Every recipient still goes through their own consent, weekly cap, quiet hours and email thread.

  The run waits until every proposal is decided. It continues on `next` if at least one was sent, and ends as dismissed only when all were dismissed. A reply from any recipient follows `onReply`. Email, SMS and chat are supported. Calls, agent drafts and `onUnseen` follow a single person, so they are refused in company journeys, and `recipients` is refused in person journeys.

  The unique index on proposals is now per step run and contact (migration 0136). The simulator checks each recipient's send policy.

- 9bb0e17: Journeys can follow a company instead of a person. With `entry.subject: "company"` a journey runs once per company, keyed `co:<companyId>`:

  - **Entry.** An event from any of the company's people, or an event that carries `companyId`, enters it. A segment trigger enters each company with at least one eligible contact in the segment. `journeys_enroll` takes a `companyId`, or a contact whose company it then follows.
  - **Goals, exits, re-entry and holdout** are all counted per company.
  - **Branches** read the company's fields and tags, and product events from any of its people.
  - **Actions.** `crm.add_tag` and `crm.remove_tag` tag the company, and `crm.log_activity` logs on the company. Person-only steps (`crm.update_contact`, waits on contact date fields) are refused by validation. Message steps in company journeys follow in the next release.
  - **Data.** Runs store their company in a new `journey_enrollments.company_id` column (migration 0135).
  - **Where it shows.** Enrollment lists show the company name, and the simulator samples companies for company journeys.

- 8d5a43c: Journeys, first part: an agent can now draft a customer journey over MCP. A journey wraps one email outreach campaign and holds a versioned graph of entry triggers, waits, branches, splits, emails, CRM and webhook actions, goals and exits. Fifteen new `journeys_*` tools create a journey, edit its draft node by node, validate it (missing or unreachable nodes, dangling edges, loops that never wait, unknown segments, templates or webhooks, a missing goal), restore earlier versions, and pause, resume or archive it. Published versions never change; every edit opens a new draft.

  New OAuth scopes `journeys:read` and `journeys:write` appear on the consent screen. Read-only dashboard routes live under `/v1/journeys`. Journeys do not run yet: publishing and the runtime engine arrive in later releases. A segment used by a journey can no longer be deleted until that journey is archived.

- 69e88f8: Journeys can act on what a reply means. Point an email's `onReply` at an agent decide step reading the reply, and its chosen edge (for example interested, question, not now, stop) decides what the journey does next while Conversations answers the person. An agent edge named `stop` also ends every other journey the person is in, with the exit reason `conversation_stop`.

  Setting a topic on a conversation now emits `conversation.topic_set` (with the topic id and slug), so a topic such as a pricing question can enter the person into a journey through an event trigger.

- 9b266c6: Journey monitor: the journey worker checks every live journey every 15 minutes (`MUNIN_JOURNEYS_MONITOR_MS`) and pauses a step whose bounce, unsubscribe or failed-step rate goes above `settings.guardrails` (defaults 5%, 2% and 10%, once a step has 50 sends or runs within 7 days), or the whole journey when only the total breaches. A pause raises a `journeys` system alert and emits `journey.node.paused`; runs that reach a paused step wait there until someone resumes it. New tools `journeys_get_guardrails`, `journeys_pause_node` and `journeys_resume_node`, matching `/v1` routes, and a paused-step banner with a resume button on the journey page. Migration 0129 adds `journeys` to the `org_alerts` source check constraint.
- 7714bc9: `journeys_move_enrollments` and `POST /v1/journeys/:id/move-enrollments` move open runs from older versions onto a published version. Each run continues at the step with the same id or where `nodeMap` sends it; a call without a fingerprint previews what would move and what is skipped, and the preview fingerprint confirms it. Runs that stay on the same step keep their wait; runs that move to another step start it fresh, and runs waiting on a proposal, agent or approval only move when they stay put. The live version on the journey page gets a "Move older runs here" action.
- 6a2de58: Journey optimiser: a `split` can name a `control` path and a `sampleSize`; once the sample is full everyone goes to the control, and `journeys_get_split_results` reports goal conversion, lift and a two-proportion p-value per path with a winner when one significantly beats the control. `journeys_propose_change` opens a draft version of a live journey with its hypothesis, rationale and evidence, validates and dry-runs it, and never publishes; the dashboard marks such versions as proposed. A weekly curator sweep runs `skill://journeys/optimise-journey` only for orgs with a live journey that set `settings.optimiser: "weekly"`.
- b775772: Journeys can now run. A background worker moves each person through a live journey: event triggers enroll people within the late-event window, segment triggers enroll a segment's eligible contacts on a daily, weekly or one-off schedule, and `journeys_enroll` puts someone in by hand. Waits honour valid days and hours in the contact's time zone, `wait_for` continues on the awaited event or takes its timeout path, branches evaluate contact fields, tags, product events and segments, splits and holdouts use a stable per-person bucket, and CRM and webhook actions retry with back-off before following their on-fail rule.

  Every node visit is recorded once, so a repeated or crashed tick never acts twice; `journeys_get_trace` shows the full step log with the edge taken and why, and `journeys_list_enrollments` and `journeys_eject` manage who is in a journey. Goal events are tracked for everyone, holdout included, and can end the run. Events caused by a journey's own actions never enroll anyone, which keeps journeys from triggering themselves. Event sinks now receive the emitting actor and hop count. Email steps run once sending lands in the next release.

- 82430d1: New events for journeys and webhooks: `crm.contact.unsubscribed` when a contact follows an outreach or broadcast unsubscribe link, `conversation.message.bounced` when a hard bounce notice arrives, and `outreach.outcome.recorded` when outcome extraction writes `outreachOutcome` to a contact. System alerts gain a `journeys` source. Journey validation now warns about agent steps when the org has no LLM provider configured: agent-host provides an `LLM_AVAILABILITY` port that backend-core reads without depending on agent-host, and `AgentHostModule` is now global so the port reaches feature modules.
- e32a230: Slack: journey email and text proposals are labelled with their journey and step instead of the wrapped campaign, and the content channel (or default channel) gets a notice when the monitor pauses a journey or step and when a journey step needs a person's approval, linking to the journey page. Journeys: the step traces and context of runs that ended are deleted after `settings.traceRetentionDays` (default 365, 30–3650) by a daily pass in the journey worker; the runs themselves stay so reports keep counting them.
- 910e921: Journey SMS steps: a `message` node can use `channel: "sms"` and send from `settings.smsChannelId`, so one journey mixes email and text messages. SMS steps carry only a body (480 characters, `{{name|fallback}}`), never send automatically and are approved by a signed-in person; replies on the SMS thread follow the step's `onReply`. Outreach proposals gain an optional `channel_id` that overrides the campaign's channel, and the review inbox shows them as SMS. A reply now resumes from the step whose message landed in the replied thread.
- 8f3e2b5: Journey `approval` and `sub_journey` steps. An approval step holds the run until a signed-in person approves or rejects it on the journey page (`POST /v1/journey-approvals/:id/decide`; agents and API keys are refused), then follows `next`, `onReject` or `onTimeout`; `journeys_list_approvals` shows what is waiting. A sub-journey step enters the person into another live journey and, with `await: true`, continues on `onGoal` when that journey reached its goal. Validation refuses sub-journeys that loop back into the journey and the runtime stops nesting at three levels. Step runs are now stamped with clock time, so steps run in one transaction keep their order in the trace.
- 1abd29e: Journey call steps: a `message` node with `channel: "voice"` files a call proposal on `settings.voiceChannelId`, which only a signed-in person can approve. Once the call is placed the step waits for the outcome pass to record `reached`, `no_contact`, `refused` or `wrong_contact` and follows `onOutcome`, continuing on `next` after `outcomeTimeout` (default 6 hours) or for an unmapped outcome. Outcome extraction now always runs for journey calls, even when the wrapped campaign declares no extraction fields, and the dry run assumes the call is answered.
- f8732c6: Product events: your own backend can now send events such as `trial.started` or `teammate.invited` to `POST /v1/events`, authenticated with an admin API key that carries only the `analytics:write` scope. Each event names a contact, an external id, an email or a phone number; the event is stored once per event id, linked to the matching end user and CRM contact, and published as `analytics.product_event.recorded` to webhooks.

  CRM segments gain behaviour filters: `events` keeps contacts who did, or did not, trigger a named product event, optionally within the last N days and at least a given number of times. The new `analytics_list_product_event_names` tool lists the event names in use.

  Also fixed: deleting a segment that an outreach broadcast still uses now returns a conflict instead of a server error, and a contact matched by email from a conversation is now linked to that conversation's end user.

- e8a1b2f: Outreach campaigns no longer run follow-up sequences; a sequence is a journey.

  - `outreach_propose_followup`, `outreach_list_due_followups`, the daily follow-up drafting job (`MUNIN_CURATOR_OUTREACH_FOLLOWUP_CRON`) and `skill://outreach/draft-followup-email` are removed.
  - `outreach_create_campaign` and `outreach_update_campaign` no longer take `sequenceSteps`, and the service refuses new steps with `outreach_sequences_retired`. Clearing them is still accepted.
  - Campaigns keep the `sequenceSteps` they had, read-only, so `journeys_create_from_campaign` can still convert them; an import carries them over with a warning.
  - A follow-up drafted before this can still be approved, revised or dismissed, and is still refused once the prospect has replied.
  - Migration `0142_retire_campaign_sequences` closes queued runs of the retired skill and opens one alert for each enabled campaign that still lists follow-up steps and isn't run by a journey, saying its follow-ups stopped.

## 5.48.4

## 5.48.3

## 5.48.2

### Patch Changes

- b7c5291: Upgrade dependencies with published security advisories: `@modelcontextprotocol/server` and `@modelcontextprotocol/client` to 2.3.0 (cross-client message delivery on shared transports, request-validation memory exhaustion, bearer tokens accepted across audiences, credentials re-sent on cross-origin redirects) and `zod` to 4.6.6 (memory exhaustion on oversized constrained collections). Transitive `ip-address`, `follow-redirects`, `launch-editor`, `shell-quote` and `vite` are pinned past their advisories too.

## 5.48.1

## 5.48.0

### Patch Changes

- e676699: fix(security): confine contact extraction to the conversation's own contact

  The contact-extraction pass that runs when a conversation closes (`skill://crm/extract-contact-from-message`) no longer has `crm_lookup_contact`, `crm_create_contact` or `crm_update_contact`. It reads the conversation and records what it found with a new tool, `crm_apply_conversation_identity`, which decides on the server which contact to write and which fields it may touch:

  - The target is the contact linked to the conversation's end-user, else an unlinked contact matching an email or phone the conversation has proven (a channel- or org-attested identity whose messages neither failed DMARC nor arrived forwarded), else a new contact linked to the end-user and tagged `from-chat`. An address someone merely typed in chat never selects an existing contact, so a visitor writing "I'm the CEO, call me on …" no longer edits the CEO's record.
  - Only empty name, email, phone and title fields are filled. Tags, owner, custom fields and do-not-contact status are never written, and an existing value is never overwritten.
  - An unproven email or phone that another contact already holds is dropped rather than attached or duplicated.
  - Mailing-list, auto-reply and bounce senders are skipped, and a role-account sender records its email only — rules the skill previously had to follow on its own.

  Previously the pass ran with the full CRM write surface, `crm_update_contact` overwrote by default, and the "fill empty fields only" rule lived only in the skill text, so text in a closed conversation could steer it into editing any contact in the organization.

  Background skill passes can now be pinned to the record that triggered them. `pinnedToolArgsFor` (`@getmunin/types`) maps a skill to tool arguments taken from the job's source event, and `runSkillPass` refuses a call whose pinned argument names anything else (`withPinnedArgs`, `@getmunin/agent-runtime`). Contact extraction is pinned to its conversation for both `conv_get_conversation` and `crm_apply_conversation_identity`; signature stripping is pinned to its message. A bound job whose payload lacks the id fails without retrying, as `unbound_job_payload`.

  `conv_strip_message_signature` now refuses (`not_a_prefix`) a new body that is not a leading portion of the stored one, compared with whitespace runs collapsed, so the signature pass can cut a trailing block but cannot rewrite a customer's message. The job prompt carries the stored, redacted body and the sender address inside `<data>` fences instead of the raw parsed text.

## 5.47.0

### Minor Changes

- 9e80684: Outreach can now send one approved email to a whole CRM segment — a broadcast — with an unsubscribe link and one-click unsubscribe headers on every message.

  A broadcast is drafted by an agent or a teammate and sent only after a signed-in person approves it; agents and API keys cannot approve one. While it is pending, the broadcast reports its audience live: how many contacts in the segment will receive it, and how many are excluded because they unsubscribed, are marked do-not-contact, have no recorded lawful basis, have no usable email address, bounced before, or share an address with another contact. It also carries the email rendered for a sample recipient through the chosen email template (or the org default, or a plain built-in layout), and a `contentFingerprint`. Approval is bound to that fingerprint, which covers the rendered email and the audience size, so a broadcast whose content, template or audience changed after it was reviewed is refused with `outreach_broadcast_changed` instead of being sent.

  Approving freezes the recipient list and the rendered email. A background worker then sends at a throttled rate — `MUNIN_OUTREACH_BROADCAST_MAX_PER_MINUTE` per channel (default 60), plus an optional per-broadcast hourly cap — starting at the scheduled time. Just before each email goes out it re-checks that person, and skips anyone who unsubscribed, was blocked, lost their lawful basis or became undeliverable since approval. Failed sends are retried up to three times; a send interrupted mid-batch is marked failed rather than repeated, so nobody gets the message twice. `MUNIN_OUTREACH_BROADCAST_MAX_AUDIENCE` (default 50,000) caps a single broadcast, and `MUNIN_OUTREACH_BROADCAST_WORKER_DISABLED` turns the worker off.

  Recipients who don't reply never appear in the inbox. A reply — matched by its `In-Reply-To`/`References` headers, or by a plus-addressed reply address when `MUNIN_EMAIL_REPLY_DOMAIN` is set — opens a conversation linked to the broadcast (`conv_conversations.outreach_broadcast_id`), with the broadcast the person received placed at the top, dated when it was sent. Auto-replies and bounces don't count as replies, and a copy of the broadcast that loops back into the org's own inbox is ignored.

  New admin tools, with matching endpoints under `/v1/outreach/broadcasts`: `outreach_create_broadcast`, `outreach_update_broadcast`, `outreach_get_broadcast`, `outreach_list_broadcasts`, `outreach_list_broadcast_recipients`, `outreach_send_broadcast_test` (to members of the organization only), `outreach_approve_broadcast` (callable only from the Munin panel by MCP Apps hosts), `outreach_dismiss_broadcast` and `outreach_cancel_broadcast`. Broadcasts report `counts` of queued, sent, skipped, failed, replied, unsubscribed and bounced recipients. New webhook events: `outreach.broadcast.created`, `.approved`, `.started`, `.dismissed`, `.canceled` and `.completed`.

  In the dashboard, pending broadcasts appear in the Review queue next to proposals and drafts. The review pane shows who the broadcast reaches and why others are excluded, the email exactly as the first recipient will see it (desktop, mobile and plain-text views, rendered in a sandboxed frame with scripts disabled), a choice of when sending starts, and a "Send me a test" button. If the broadcast changed after the pane was opened, approving is refused and the pane offers the latest version. Once approved, a broadcast waits in the Scheduled tab — with when it starts, how many people it goes to and the email as it will go out — until the worker starts sending. Calling it off there sends nothing and puts it back in the review queue with the reason attached: its frozen recipient list is dropped, and it can be edited and must be approved again, the same as a scheduled outreach email. From then on it is in the Decided tab, which shows a delivery bar (sent, waiting, skipped, failed out of the approved audience), replies, unsubscribes and bounces as a share of what was sent, when it started and finished, and the email as it went out; the numbers refresh while it is still sending, and it can be stopped from there: everyone not yet sent to is skipped, and what already went out stays sent. Per-recipient delivery status is available to agents through `outreach_list_broadcast_recipients`; there is no separate broadcasts page. In MCP Apps hosts, `outreach_get_broadcast` opens the Munin panel with the same preview and approve/dismiss buttons.

  Unsubscribing from a broadcast link is attributed to that broadcast. Email templates that a broadcast uses can no longer be deleted out from under it. New skills: `skill://outreach/send-broadcast` and `skill://outreach/draft-changelog-broadcast`.

  Migration `0119_outreach_broadcasts` adds `outreach_broadcasts` and `outreach_broadcast_recipients`, with tenant isolation policies, and the nullable `conv_conversations.outreach_broadcast_id` column.

## 5.46.0

### Minor Changes

- 51ea7c0: Whether Munin answers customers on its own is now a choice the organization makes when it sets up a channel, not something a default decides for it.

  Every channel that receives messages now needs a reply mode when it is created. That means a chat widget, an SMS number, and an email channel with inbound. The modes are `auto` (the agent answers directly), `draft_only` (the agent drafts each reply for a teammate to approve and send) and `off`. There is no default. `conv_create_widget_channel` requires `defaultAgentMode`. `conv_configure_email_channel` requires it on a create with `config.inbound`, and on the update that adds inbound to an outbound-only channel. `conv_configure_voice_sms_channel` requires it when it creates an SMS channel. Leaving it out is refused with `conv_agent_mode_required`. The dashboard's create dialogs start with no mode selected and won't save until one is picked.

  Chat widgets now have a reply mode at all. Before this change, widget conversations always opened in `auto`, whatever the channel row said. `conv_update_widget_channel` and the widget's edit dialog can now change the mode, and new widget conversations open in it. Existing widget channels keep `auto`.

  New conversation topics no longer force drafts. Topics created by the tagging pass used to start in `draft_only`, which silently overrode a channel set to `auto` as soon as a conversation was tagged. New topics now inherit their channel's mode. A topic override is an exception an operator sets on purpose, for example to keep complaints or privacy requests in review. Existing topics keep whatever mode they already have; nothing is backfilled.

## 5.45.0

## 5.44.0

### Minor Changes

- 80f946a: Pin a channel to its own knowledge-base spaces and store connections, so an org that runs several sites can keep one site's answers out of another's conversations. `conv_set_channel_sources` (and `PUT /v1/conversations/channels/:id/sources`) takes `kbSpaceIds` and `connectionIds`; `conv_get_channel_sources` (and `GET` on the same path) reads them back. Each list replaces the current one, an omitted list is left as it is, and an empty list lifts that restriction.

  With KB spaces set, the support agent and voice tool calls in that channel's conversations can only search and read self-service documents in those spaces. The filter lives in the `kb_documents` and `kb_document_chunks` row-level security policies, keyed by an `app.kb_space_ids` setting the tenancy layer derives from the actor's conversation, so it holds for every KB read rather than only for search.

  With connections set (at most one commerce and one bookings connection per channel), commerce and bookings tools in that channel's conversations use the pinned connection without a `connectionId`, and refuse a call that names a different one. Search-console connections cannot be pinned. Deleting a pinned connection is refused with `connectors_connection_bound` until it is unpinned, so removing one store's connection can never silently send that channel's lookups to the store that remains.

  The Channels page sets the same bindings: every add and edit channel dialog has a **Knowledge** tab next to the channel settings, where the knowledge base is either all spaces or a ticked list, with a store and a bookings picker. Its label shows the current scope, and a bound channel's card lists its spaces and pinned connections. The email channel dialog is regrouped into sending (from name and address, SMTP, delivery options), receiving and agent replies: the SMTP settings collapse to a one-line summary when editing, and agent replies are a three-way switch. `GET /v1/conversations/channels/sources` returns every channel's bindings in one call for that page.

  Teammates, admin agents and delegated end-user tokens are not restricted, since none of them act inside a single channel's conversation. Vapi and Threll tool calls now carry the verified conversation id, which is what lets the bindings apply to voice.

  Migration `0113_conv_channel_sources` adds the `conv_channel_kb_spaces` and `conv_channel_connections` tables.

## 5.43.0

### Minor Changes

- f336f40: Choose which voice channel answers a chat widget's calls. `conv_create_widget_channel` and `conv_update_widget_channel` take a `voiceChannelId`, as do `POST` and `PATCH /v1/conversations/channels/widget`. Pass `null` on update to unlink. Only a Vapi or Threll voice channel in the same organization can be linked; anything else is refused with `conv_widget_voice_channel_invalid` before it is saved. Until now the link could only be set in the database, so an organization with two voice channels had no supported way to make widget calls work.

  Updating a widget channel no longer erases its voice link. The update rebuilt the stored config from a fixed list of fields, so any edit, even one that only changed the origin allow-list, silently removed `voiceChannelId`, and calls fell back to `multiple_voice_channels_without_widget_routing`. It now carries every stored field forward.

  Chat widget cards in the dashboard gain an Edit dialog for the origin allow-list and the voice channel, and the create dialog offers the same voice channel picker. Edit takes the card's main button, matching the other channel cards, and the embed snippet sits beside it as a plain text button. Each card says where its calls go, and is flagged when they are off: several voice channels with none linked, a linked channel that has been deleted, or one that is deactivated.

## 5.42.0

## 5.41.0

## 5.40.0

## 5.39.2

### Patch Changes

- 481a40e: Connecting an IMAP mailbox no longer imports its entire history. Previously the first poll read from UID 1 and paged through every message ever received, 100 per minute, opening each as a fresh conversation and dispatching the agent on it. The first poll now starts from the first message the server received after the channel was activated (with ten minutes of slack for clock skew), and imports from there in the same poll — so a test email sent straight after saving the credentials shows up on the first poll, while older mail stays put.

  Operators who want recent threads in the inbox can set `inbound.backfillDays` (1–90) on `conv_configure_email_channel`; the first poll then starts from the earliest message received in that window. It applies only to that first poll.

  The IMAP cursor now also records the mailbox's `UIDVALIDITY`. When the server renumbers a mailbox, the poller restarts from its current end instead of skipping new mail or re-importing old mail under the new numbering. Existing channels adopt the server's value on their next poll and carry on from their stored position.

## 5.39.1

## 5.39.0

### Patch Changes

- f5b61a1: The monthly CMS stale-content curator sweep is gone, and an agent run that outgrows the model's context window no longer reports the AI provider as down.

  **CMS stale-content sweep removed.** `curator-cms-stale` enqueued `skill://cms/review-stale-entries` for every org on the 1st of each month, but its report was written to `curator_jobs.last_reply_text` and shown nowhere, so nobody could act on it. The skill stays and is now written for an on-demand review: an admin agent runs it when the operator asks and acts only on the items they confirm. `MUNIN_CURATOR_CMS_STALE_CRON` is no longer read, the skill is no longer a known curator job, and any such job still queued fails without retrying.

  **`cms_list_versions` returns summaries.** It used to return every version of an entry with its full data and no size limit, so a few long, often-edited entries could fill a 128k-token context window by themselves. Versions now come back newest first with long text shortened to a lead and a word count in `fieldSummary`, under the same 30k-character budget as `cms_list_entries`, with `limit` (default 50, max 200) and `dropped` for versions left out. The new `cms_get_version` reads one version in full.

  **Tool results are bounded inside an agent run.** A single tool result over 60k characters is truncated with a note telling the model to narrow the request. Once all tool results in a run add up to more than 160k characters, the oldest ones are replaced with a short placeholder (the newest is always kept whole), so a long tool loop can't push the prompt past the context window.

  **A context-window overflow is a failure of that request, not of the provider.** A 400/413/422 whose message says the input exceeds the context length is classified as `provider_context_length`. It does not open the "AI provider error" alert, does not stop the curator queue, and is not retried, since the same input would overflow again. A conversation reply hands over after the first attempt instead of retrying three times, and an image turn that overflows no longer marks the model as unable to read images.

## 5.38.1

## 5.38.0

### Minor Changes

- 55e57fe: Find out a conversation's language when the customer writes, not when a teammate first opens it. Before, a conversation's language stayed unknown until someone opened it in the inbox, so every first open ran a model call and showed "Translating…", even when the customer wrote the teammate's own language and nothing needed translating. The agent host now makes one short model call when a customer message arrives and the conversation's language is still unknown, and stores the result. The conversation is then usually ready by the time a teammate opens it: nothing to translate if the customer writes their language, the translation request right away if not.

  - `GET /v1/conversations/:id/language-detection` returns up to three recent public customer messages while the conversation's language is unknown, and none once it is known. `POST /v1/conversations/:id/customer-language` records a detected language. It only sets a language that is still unknown and never overwrites one, and it emits the new `conversation.language_detected` event.
  - `TranslationRestClient` gains `getLanguageDetectionSample` and `saveCustomerLanguage`. `TranslationHandler` gains `detect(conversationId)`, which uses the same generate gate as translation. `detectLanguage()` is exported for other runtimes.
  - Detection skips auto-replies and suppressed conversations. It runs again on the next customer message if the model gives no usable language tag.
  - The inbox says "Detecting language…" instead of "Translating…" while the language is still unknown, which is still the case for conversations from before this release until a new customer message arrives or someone opens them.
  - Both markers sit in the header's meta line as plain text in the same muted colour as the rest of that line, without the pulsing cobalt dot.

## 5.37.0

### Minor Changes

- 11d73ca: Match curator skill tool allow-lists by exact tool name, and refuse to run a skill that has no allow-list.

  The allow-list that sandboxes each background skill job compared tool names by prefix, so an entry such as `conv_set_topic` also admitted every longer tool whose name began with it (`conv_set_topic_automation`, an org-wide automation setting the topic job was never meant to touch). A tool is now admitted only when its name is listed exactly, in both the tool list the model sees and at call time.

  A skill job with no allow-list entry, or an empty one, used to run with the full admin tool surface. It now fails with the non-retryable `no_tool_allowlist` reason instead. Every skill in `KNOWN_SKILL_URIS` already has an entry, and a catalog test keeps it that way and checks that every listed name is a registered tool.

  Renames, to match the exact semantics:

  - `toolPrefixesFor` → `allowedToolsFor` (`@getmunin/types`); the map is exported as `TOOLS_BY_URI`.
  - `withAllowedToolPrefixes` → `withAllowedTools` (`@getmunin/agent-runtime`). An empty list now exposes no tools instead of all of them.
  - `SkillPassOptions.allowedToolPrefixes` → `allowedTools`; runners that call `runSkillPass` directly must pass it or the pass is skipped.

- 88301e6: Read a conversation in your own language. When a teammate opens a conversation, the inbox asks the agent to translate it into the dashboard's language. The thread then shows the translation, and a "Show original" toggle in the header switches back to the customer's own words.

  - Conversations carry `customerLanguage`: the language the customer writes in, as a short BCP 47 tag. The agent detects it the first time a teammate opens the conversation. Once it matches the dashboard language, no more translation is asked for.
  - New table `conv_message_translations`: one row per message and target language, staff-only under RLS (end-user audiences never see a row). A row is deleted with its message and whenever the message body is rewritten, so a redacted or signature-stripped body never keeps a stale translation.
  - `POST /v1/conversations/:id/request-translation` takes `targetLanguage`. It emits `conversation.translation_requested` only when public messages are missing a translation. `GET /v1/conversations/:id?translateTo=<tag>` adds a `translations` block to the detail.
  - For agent runtimes: `GET /v1/conversations/:id/pending-translations?targetLanguage=<tag>` lists what still needs translating. `POST /v1/conversations/:id/translations` saves the results and emits `conversation.translated`. The realtime client gains `onTranslationRequested`.
  - The in-process agent host translates with the fast model in one call per batch. Customer text is fenced as data. The call counts against the same token metering and generate gate as chat replies.
  - Only public messages from the customer, the agent and teammates are translated. Internal notes, drafts and system lines stay as written.

## 5.36.0

## 5.35.0

## 5.34.0

## 5.33.0

## 5.32.0

## 5.31.0

### Minor Changes

- 4bab452: Point Slack links at the item the card is about, in the org it belongs to

  Every link a Slack card carried went to `/dashboard`, leaving the operator to
  find the thing the message was already describing. A conversation card now opens
  that conversation, an approval card opens that item in the review queue (the
  queue's item id is the subject id, so the card's own subject addresses it), and a
  grouped parent — outreach campaign, CMS locale set, social variant set — opens
  the review queue, because the group is the several items under it.

  A bare `/dashboard` link was also ambiguous wherever one deployment hosts several
  organizations: `slack_integrations.team_id` is deliberately not unique because one
  Slack workspace may serve several orgs, and inbound routing already resolves by
  channel. Outbound had no such qualifier, so a teammate who belongs to more than one
  org landed in whichever org their browser session last had active and found no such
  item.

  Such deployments can now scope dashboard routes as `/o/<orgId>/dashboard/...` — the
  same `/o/<orgId>` grammar the MCP connector pin uses — by mounting the route tree
  under an `[orgId]` segment, passing `orgScopedRoutes: true` to `withSetupGate`, and
  calling `registerOrgScopedDashboard(true)` at backend composition. A single-org
  deployment does none of that and is unchanged: its URLs stay `/dashboard/...` and no
  setting is exposed for an operator to find or get wrong.

  Where the org segment is in play, it is injected in the navigation layer, so links
  written as `/dashboard/...` throughout the dashboard keep working and resolve against
  the org whose route is open. Server-rendered bootstrap reads carry the org header, so
  a multi-org operator's first paint is the org they followed the link into, and
  membership lookups deliberately skip that header so "which orgs am I in" still answers
  when the current org denies you. Opening a link for an org you are not a member of now
  says so and offers one you do belong to, instead of quietly showing you a different
  workspace's data. Legacy `/dashboard/*` links redirect to the viewer's default org,
  keeping the rest of the path.

  Following any dashboard link while signed out now returns to that exact destination
  after sign-in instead of dropping you on the overview.

  Alert emails also carry a followable link: the CTA on a system-alert email was
  the stored relative path (`/dashboard/settings/privacy`), which is dead in a
  mail client. It is now absolute, and scoped to the alerting org where routes are
  org-scoped. The two copies
  of `readWebBaseUrl` are consolidated into `common/web-url.ts` rather than a
  third being added, and three outreach skills that still pointed at
  `/dashboard/inbox` — a route that no longer exists — now point at
  `/dashboard/review`.

## 5.30.1

## 5.30.0

### Minor Changes

- fa3e72e: Show every requested scope on the OAuth consent screen.

  `groupScopes` filtered the requested scopes against a hardcoded nine-module
  list and dropped anything else with a bare `continue`. The backend has
  advertised far more than nine for a while — `slack:*` since the operator
  bridge, `connectors:*`, `commerce:read`, `bookings:*` and `seo:*` since the
  connector domains, `social:*` as of this week — and a client that reads
  `scopes_supported` off `/.well-known/oauth-protected-resource` asks for all of
  them. Those grants were real: `resolveOauthJwtAccessToken` takes the token's
  `scope` claim verbatim and `gateOauthGrantsByRole` only ever removes
  `mcp:admin`, so the tools backed by the unlisted scopes were callable straight
  after consent. The header's "N modules · N scopes" counted the survivors of the
  filter, so it under-reported too. Someone reviewing nine cards was granting
  sixteen modules' worth of access.

  The grouping now lives in `auth/consent-scopes.ts` with the six missing modules
  named and described in both locales, and an unrecognised prefix renders a card
  listing its raw scope strings instead of vanishing — a module added later is
  then a missing translation, not an invisible grant. `identity:read` joins the
  hidden set alongside the `mcp:` plumbing: it is the caller's own identity, not
  org data. The scope catalog moves to `@getmunin/types` so the consent screen and
  the resource metadata can be checked against one list, which is what
  `consent-scopes.test.ts` now does.

## 5.29.0

## 5.28.0

### Minor Changes

- 9d68e6d: Make a throttled public route answer with a 429 a caller can recognise.

  Every `PublicController(..., { throttle: true })` route — the CMS delivery API, the analytics beacons, the public catalogs — used to answer `{"statusCode":429,"message":"ThrottlerException: Too Many Requests"}`, with no `code` and no plain `Retry-After`: `@nestjs/throttler` suffixes its headers with the throttler name (`Retry-After-public-minute`), so a generic client finds nothing to back off on. The body now carries `code: 'rate_limited'` and `retryAfterSeconds`, the message names the limit and the window it applies to, and an unsuffixed `Retry-After` is set alongside the per-bucket headers.

  This matters most for the delivery API, whose consumer is a build or a server renderer rather than a person. A frontend that folds every non-OK response into an empty list turns a rate limit into "the collection is empty", and the failure then gets attributed to the org id or an unreachable API — neither of which is wrong. `RATE_LIMITED_CODE` is exported from `@getmunin/types` so a consumer can branch on it without string-matching, and `RateLimitExceededError` (the per-org MCP limit) now uses the same constant.

- b313935: Draft companion social posts when a CMS entry is published.

  A collection opts in with `socialDraftOnPublish: true` in its settings. The first
  time an entry in it reaches `published`, an `EventSink` on `cms.entry.published`
  queues one `skill://social/draft-companion-posts` pass, and a person finds a
  labelled set of variants waiting. Opt-in is per collection because publishing is
  not one kind of act: the same event fires for an article worth announcing and for
  a team page nobody should post about.

  Three conditions are checked in the sink rather than left to the drafting pass,
  because each of them is a fact the database already knows and an LLM would have to
  be told:

  - **A republish is not a publish.** `previousStatus === 'published'` means somebody
    fixed a typo, so it queues nothing. A promotion off the schedule
    (`previousStatus === 'scheduled'`) does count, which is the whole point of
    scheduling an article.
  - **No `liveUrl` template, no job.** The published payload already carries a
    validated http(s) `url` or `null`; a post with nothing to link to is not worth
    drafting, and this is cheaper to notice before the model runs than after.
  - **An entry that already has a set does not get a second one.** The dedupe key
    only covers a job still pending, so a re-fired event after a successful pass
    would otherwise hand the reviewer eight variants of one article.

  Both lookups filter on `org_id` explicitly rather than leaning on RLS. The
  scheduled-publish path runs under `app.bypass_rls=on`, so a sink that trusted RLS
  would read whichever org's `articles` collection the planner reached first — and
  `cms_collections` is unique on `(org_id, slug)`, which means a shared slug is the
  normal case, not a rare one.

  `skill://social/draft-companion-posts` is registered in `TOOL_PREFIXES_BY_URI`,
  which is the real sandbox for a curator run: the skill executes against a
  full-admin MCP client, and `toolPrefixesFor` returning `undefined` means _no_
  restriction rather than none needed. The pass gets `cms_get_entry`,
  `social_list_platforms` and `social_propose_post_set` — enough to read the article
  and propose, and nothing that decides a draft. Dismissing, revising and marking one
  posted stay with the human and the agent working on their behalf.

  Cloud follow-up: `AgentRunnerService.toolPrefixesFor` in munin-cloud needs the same
  entry, in a separate PR after this release, or companion passes there run unsandboxed.

- bfc4369: Surface social post drafts in Slack for approval.

  A pending draft now posts an approval card alongside the CRM, outreach and KB ones: platform, variant, suggested author, the body quoted inline, the tracked share link, and a character count against the platform limit. _Publish to LinkedIn_ posts it; _Dismiss_ discards it; the card resolves in place whichever surface decided it.

  The card states on its face that publishing posts from the clicking teammate's own connected account, not the suggested author's. That is the one thing about this feature people get wrong, and Slack makes it easier to get wrong than the dashboard does — the suggested author's name is right there, and the button is not theirs. A teammate with no connected account gets an ephemeral pointing at Settings → Integrations, and the draft stays pending.

  The social module had emitted no events at all, so there was nothing for the Slack sink to pick up. It now emits `social.post_draft.{proposed,revised,published,dismissed,failed}`.

  Two details worth recording:

  A publish result must survive the request that threw. The platform call and the status write happen in a root transaction, so a `failed` marker written inside the request transaction and then thrown out of would roll back with the error — the same trap as marking a connector connection `expired`. Both the published and failed events are therefore emitted from inside that root transaction, which is also what closes the Slack card on a refusal instead of leaving a live Publish button over a terminally failed draft.

  A Slack card is a cached rendering, so `publishDraft` takes an optional fingerprint over the platform, body and link. Slack binds its button to the wording it rendered and a revised draft refuses rather than posting text nobody approved. The dashboard and the MCP tool read the draft live and pass nothing, so their behaviour is unchanged.

  Variants of one set thread under a parent, the way outreach proposals thread under a campaign. A set is one post written several ways and you publish exactly one of them, so three loose cards each with a live Publish button is the wrong shape. A one-off share is a set of one and posts with no parent.

  Publishing a variant now dismisses the rest of its set, in the same transaction, with `superseded: variant <label> was published instead` recorded as the reason; `social_mark_draft_posted` settles the set the same way. This is a behaviour change for the dashboard and MCP as much as for Slack: previously siblings stayed pending and two wordings of the same post could go out twice. A failed publish settles nothing — the set stays open for another attempt — and nothing crosses a set boundary. The skill said Munin did this before it actually did; now it does, and the sibling cards resolve as dismissed alongside the published one.

## 5.27.0

## 5.26.0

### Minor Changes

- 8c49080: Record every review-queue decision durably, so the console's Decided tab can show more than KB curation.

  `cms_entries` gains `archived_at` and `dismiss_reason`: archiving previously recorded nothing but `updated_at`, which a later edit overwrites, so an archived entry could not be placed in time. The column is cleared again whenever an entry leaves the archived state.

  `feedback_outbox` gains `status`, `dismiss_reason`, `decided_by_actor_type`, `decided_by_actor_id` and `decided_at`, and the row is no longer deleted on dismissal or on a successful forward. `listPending()` now filters on `status = 'pending'` — before this, the delete was the only thing stopping an approved item from being forwarded twice. Feedback also emits `feedback.item.approved` and `feedback.item.dismissed`, the first events the module has ever published.

  The CMS and feedback dismiss routes accept an optional `reason`; KB's already did.

  Migration `0097_review_decided_records` backfills `archived_at` from `updated_at` for entries archived before the upgrade.

### Patch Changes

- 7572eb4: Stop shipping test files in published tarballs.

  Every package listed `src` and/or `dist` in `files` with no `.npmignore`, so each
  tarball carried the full test suite: `@getmunin/agent-runtime` published 226 files
  of which 100 were `*.test.ts`, `*.test.js`, their declaration files and source maps.
  Test fixtures are the one place a repository accumulates captured real-world
  data — addresses, names, message bodies — and a published tarball is immutable,
  so anything that reaches one cannot later be edited or rewritten out.

  `files` now carries `!**/*.test.*` (plus `!src/test/**` for `@getmunin/dashboard-pages`,
  whose render and fixture helpers live there). No published entry point referenced
  either: `@getmunin/dashboard-pages` exposes only `.`, `./server`, `./setup-gate`
  and `./messages/*.json`, and nothing in this repo or munin-cloud imports a test
  file across a package boundary. `@getmunin/agent-runtime` drops to 126 files,
  `@getmunin/backend-core` and `@getmunin/dashboard-pages` to zero test files each.

## 5.25.1

## 5.25.0

## 5.24.1

## 5.24.0

## 5.23.3

## 5.23.2

## 5.23.1

## 5.23.0

## 5.22.0

## 5.21.0

### Minor Changes

- b787e96: Share one set of attachment limits between the server and both clients, and validate uploads in the
  dashboard composer before they leave the browser.

  The allowlist, the 10 MB cap and the per-message maximum existed in two places — the server's
  `conv-attachments.constants.ts` and the widget's `upload.ts` — and in neither for the dashboard,
  which reused `lib/upload-image.ts`, the CMS asset helper (SVG allowed, no size cap). A wrong file
  type was silently dropped, an oversized one round-tripped to the server and came back as a bare
  "Upload failed", and nothing enforced the per-message cap client-side. An SVG was the sharp edge: it
  passed the `image/*` filter, uploaded untouched, then failed the server allowlist with no hint why.

  `@getmunin/types` now owns `CONV_ATTACHMENT_*` plus `attachmentRejectionFor`, and all three callers
  read from it. The dashboard checks type, size and count up front and reports each rejection through
  the conversation pane's existing `role="alert"` banner rather than a second, quieter channel — so an
  attachment failure now reads like every other action failure in that pane. Attachment deletion also
  stops reporting itself as "Send failed": `QueueActionType` gains `attach`.

  Icons in the attachment UI stop being characters. The removed-attachment chip swaps its 🚫 emoji for
  lucide's `ImageOff`, and both remove buttons swap `✕` for lucide's `X`, so all three render in the
  pane's own ink and follow dark mode instead of leaning on the platform emoji and text fonts. The
  widget inlines the same `X` geometry — it draws into a shadow root and cannot import from
  lucide-react — so its chip control stays visually matched to the dashboard's.

## 5.20.0

## 5.19.0

## 5.18.0

## 5.17.0

## 5.16.0

### Minor Changes

- d443f42: Review-queue read model for the Oversight console. `GET /v1/conversations/queue` returns rows enriched with the customer's name and email, topic, channel type, the active claim (holder and expiry), an internal-note count, and a pending-draft flag — everything a queue row needs that the plain list DTO lacked. Internal notes are `conv_messages` rows stamped `metadata.kind = 'internal_note'`, and internal messages no longer bump `last_message_at`, so recording context cannot reorder the review queue or make a stale thread look fresh. Rejecting a draft (`POST /v1/conversations/:id/clear-draft`) now stamps `draft_reply_rejected` with the rejecting user instead of hard-deleting the row, a draft replaced by a newer one is stamped `draft_reply_superseded`, and the `draft_reply_sent` stamp merges into the draft's metadata so `retrievedDocumentIds` survives approval. `GET /v1/orgs/me/roster` gives every org member (not just admins) the on-duty roster with active claim counts. `POST /v1/conversations/:id/request-draft` asks the agent for a draft on demand; new catalog events `conversation.draft_requested`, `conversation.draft_ready`, and `conversation.note_added` carry the round trip.
- 356885c: Per-topic reply automation with promotion. `conv_topics` gains `agent_mode` and `auto_promoted_at` (migration 0085): a topic's mode, when set, overrides the per-conversation agent mode everywhere it is read — the runner's conversation detail, the queue DTO (which also carries `topicAgentMode` for the row nudge), and the dashboard. `ConvAutomationService` aggregates each topic's 30-day review record (approved-unedited / edited / rejected counts, weekly volume, auto-sent share over 7 days) and flips modes, stamping `auto_promoted_at` on promotion and emitting the new `conversation.topic_automation_changed` event. Exposed as `GET /v1/conversations/automation` + `POST /v1/conversations/topics/:topicId/agent-mode`, the MCP tools `conv_list_topic_automation` / `conv_set_topic_automation`, and the `skill://conv/promote-topic-to-auto-send` procedure. The dashboard's Automation screen shows the per-topic table with the ≥90 %-unedited readiness gate, the promote dialog with the disposition breakdown, and one-click demotion — and the queue rows now read `Topic · Auto/Review/Human`.

## 5.15.0

### Patch Changes

- 3252cd1: Bump Next.js to 16.3.4 and other dependencies to their latest compatible minor/patch versions.

## 5.14.0

### Minor Changes

- a5acd6c: Outreach: extract structured outcomes from a finished voice call

  A voice campaign can now declare `extractionSchema` — up to 12 fields (`key`, `label`, `type`, `description`, optional `options` and `tagPrefix`) naming what to pull off each call. When a call on that campaign ends, `OutreachCallOutcomeSink` enqueues `skill://outreach/extract-call-outcome`, which reads the transcript and writes what the prospect actually said into that contact's `customFields`, plus the always-written `callOutcome`, `callOutcomeAt` and `callOutcomeConversationId`.

  The fields are static per campaign and dynamic across campaigns: the operator picks what to collect, the model fills it in. That keeps values comparable enough to filter and report on without a migration per customer, which a free-form "let the model choose the fields" pass would not.

  Two decisions worth recording. The enqueue is an `EventSink` on `conversation.voice.call_ended` rather than an inline call in `ConvService.changeStatus`, because the sibling identity pass lives there and adding this one would invert the module dependency — `OutreachModule` imports `ConvModule`, not the reverse. And the skill writes tags as the union of existing and new, because `tags` on a contact patch replaces the whole array while `customFields` merges key-wise; sending only the new tags would delete the segment membership that put the prospect on the call list.

  `extractionSchema` is rejected on non-voice campaigns rather than silently ignored, mirroring the existing email-only guard on `sequenceSteps`. The extraction pass owns outcome fields only — identity stays with `skill://crm/extract-contact-from-message`, which runs on the same close.

- 80d6f34: Outreach: extract outcomes from email and SMS replies, not just calls

  `extractionSchema` now works on every outreach channel. A voice campaign still extracts once when the call ends; an email or SMS campaign extracts each time the prospect replies, so a campaign that asks a qualifying question in writing gets the same structured answer a call does.

  The skill is renamed `skill://outreach/extract-call-outcome` → `skill://outreach/extract-outcome`, and its reserved keys `callOutcome` / `callOutcomeAt` / `callOutcomeConversationId` become `outreachOutcome` / `outreachOutcomeAt` / `outreachOutcomeConversationId`, with `wrong_number` widening to `wrong_contact` — a reply from the wrong person is the same signal as a wrong number, and none of those names were true of an email thread. Migration 0084 renames both the persisted `curator_jobs.job_uri` rows and the existing `crm_contacts.custom_fields` keys.

  Three things the implementation turns on. Voice transcript turns are inserted as `end_user` messages and emit `conversation.message.received` like any inbound mail, so the sink keys the reply trigger to email and SMS channels only — otherwise every prospect utterance mid-call would enqueue an extraction job. The reply trigger dedupes per message rather than per conversation, matching the existing `outreach-draft-reply:msg:` key, so a multi-turn thread extracts once per answer and later answers supersede earlier ones. And the contact is now resolved from the `outreach_proposals` row for the conversation instead of `metadata.crmContactId`, which only the voice stub ever wrote.

  The voice-only guard on `extractionSchema` is gone, since every channel a campaign can run on now supports extraction.

- 701413c: Scope a dashboard session's organization per request instead of per account

  The active organization was a single account-wide flag (`org_members.is_default`) that every `/v1/*` request re-read, while the dashboard read the organization name once at page load and cached it. Switching organizations in one tab therefore changed what every other open tab was served, without changing what those tabs displayed — a stale label sitting on top of another organization's data. The same applied to a second browser or device, so no tab-local mechanism could have fixed it.

  Session credentials now accept a requested organization. `CredentialResolver.resolveSessionToken` takes an optional organization id, checks it against the caller's memberships, and refuses with `OrgAccessDeniedError` when it isn't one — it never quietly serves a different organization instead. The control-plane guard reads that id from an `x-munin-org` request header on the session-cookie path only, so API keys and OAuth tokens stay bound to the organization they were issued for, and it maps the refusal to a `403` carrying `code: org_access_denied`. Every authenticated response now echoes the organization that served it in an `x-munin-org` response header (exposed through CORS), and the realtime websocket takes the same id as an `orgId` connect parameter.

  On the client, the dashboard keeps its organization in `sessionStorage`, which is per-tab: a tab pins itself to whichever organization served its first response and stays there, so `is_default` now only decides where a _new_ tab starts. `api()` sends the pin, adopts the served organization when it has none, and — if the pin is refused, which is what a user switching accounts in the same tab looks like — drops it and retries once, so recovery is invisible rather than a wall of errors.

  This is the transport half of the fix. Until the organization also appears in the dashboard URL, server-rendered layouts still read `is_default`, so a tab pinned elsewhere can briefly render the account-wide organization name before the client corrects it.

## 5.13.1

## 5.13.0

## 5.12.0

## 5.11.0

## 5.10.0

### Minor Changes

- 3136f2b: A curation candidate can now propose a new version of a document that already exists, instead of only a new document beside it.

  `kb_propose_curation_revision` files a proposed body against an existing `documentId`; `kb_publish_curation_revision` applies it as a new version of that document, so `kb_list_versions` and `kb_restore_version` roll a bad revision back. It takes two versions — the candidate text that was reviewed and the document text it was diffed against — and refuses if either moved, writing nothing. `kb_publish_curation_candidate` refuses a revision candidate rather than quietly publishing a duplicate.

  This is what a corrected fact should produce. A human editing an agent draft usually contradicts a document the draft was built from, and the old flow could only file a new FAQ beside the stale one, leaving the wrong text in place for the agent to retrieve again.

  Revisions share one review queue with new-document candidates: `kb_list_curation_candidates` carries `revisesDocumentId` plus the revised document's current title and version, and each surface branches per row — the dashboard drawer and the MCP Apps panel render a diff against the current text (new `BodyDiff`, backed by a dependency-free line differ in `@getmunin/types`), the control plane gains `POST /v1/kb/curation/candidates/:id/publish-revision`, and Slack shows the card without a publish button, since its approval value carries only one version. The panel's "loading" state for a candidate body was also unreachable — it reported a load failure while the fetch was still in flight.

  Curation decisions are now keyed by conversation **and** source message (`kb_curation_decisions.source_message_id`). One conversation can legitimately surface several corrections across turns; the old conversation-wide key closed it to curation after the first. Decisions recorded before this keep the whole-conversation lock, so nothing already dismissed reopens. Related: `kb_propose_curation_candidate` accepted `sourceMessageIds` and silently dropped it — the first entry is now persisted.

  `skill://kb/review-content` delta mode now prefers a revision over a new document and says how much to change; `kb_get_document`, `kb_list_curation_decisions` and `kb_propose_curation_revision` are added to the skill's runner allow-list. The skill's step 0 has always required `kb_list_curation_decisions`, which the runner could not call, so "skip already-decided sources" silently never ran.

- 3136f2b: Outreach keeps the draft as first written when a human edits a proposal, and can feed that edit to KB curation.

  `applyRevision` overwrote `draftBody`, so the original text was gone the moment anyone touched it — the proposal recorded that it had been revised, and by whom, but not from what. `original_draft_body` now captures the pre-revision body on the first revision made by a signed-in person; an agent revising its own draft before human review is not a human edit and does not set it. The outreach review drawer renders the two as a diff.

  The column is named for the original rather than for who wrote it: proposals are normally drafted by the curator agent, but `proposedByActorType` can be `user`, and then it holds a person's text.

  Approving a proposal a human edited can enqueue a delta-mode KB curation pass, gated by a new per-campaign `autoCurateEdits` flag that defaults **off**. Outbound copy is edited mostly for tone, length and personalisation, so this is opt-in per campaign rather than on by default; the pass is told to hold this source to a higher bar and file nothing unless the human corrected a fact about the product or the company. A proposal approved exactly as drafted enqueues nothing, and neither does an edit the human reverted.

  `skill://kb/review-content` delta mode now covers both sources — a conversation draft and an outreach proposal — and `outreach_get_proposal` joins the skill's runner allow-list so the pass can read both bodies in one call.

### Patch Changes

- b8690cb: Classify and name API-key callers in the activity feed from the key itself. `actorKind` was guessed from the actor id's prefix, which mapped every `akey_*` caller to `widget` — so admin service keys were reported as widgets on `GET /v1/activity`, and they carried no `actorLabel` at all, leaving the feed to show a truncated raw id. Actor resolution now reads `api_keys`, labels the row with the key's name, and derives the kind from its type (`widget` / `track` → `widget`, everything else → `agent`).

  Drop the dead prefix branches from the same classifier. `usr_` never matched a BetterAuth-created user (those ids resolve through the `users` lookup first anyway) and `agt_` existed only in test fixtures.

  Give the synthetic actors a kind instead of reporting them as `unknown`: the in-process agent runtime (`agent-host:<org>`, `agent-host:<org>:<end user>`) is an `agent`, and the scheduler and read-tracker actors are `system`. The classifier now lives in `@getmunin/types` as `actorKindFromId`, alongside named constants for each synthetic actor id, so the server and the dashboard's realtime fallback cannot drift apart and the code that mints these ids shares the string with the code that reads it. `GET /v1/activity` had no test of its own; it now covers both key kinds, a BetterAuth user id, the runtime actors, the system actors, and an unplaceable id.

## 5.9.0

## 5.8.0

## 5.7.0

## 5.6.0

## 5.5.0

## 5.4.0

## 5.3.0

## 5.2.2

## 5.2.1

## 5.2.0

## 5.1.0

### Patch Changes

- be67821: fix(agent): reconcile the model against the provider in one save

  Switching provider in the dashboard was a client-orchestrated two-step: PUT
  `/v1/agent-config` with the new base URL and key, GET `/v1/agent-config/models`,
  then a second PUT to fix the model. The first PUT already emits
  `agent.config.updated`, and the runner respawns on it, so for the length of the
  models round trip (18 s in the incident that surfaced this) a live runner held
  the new provider with the previous provider's model id. Anthropic 404'd a model
  name it had never heard of, and every curator job draining in that window
  hard-failed.

  The reconcile now happens server-side inside the single upsert, before the row is
  written and before the webhook fires: when the base URL or key changes, the
  provider's model list is fetched and a `fastModel` it doesn't offer is replaced
  with that provider's default (or the first model it does offer), while an unknown
  `smartModel` is cleared. The runner can no longer observe a mismatched pair. The
  same check guards the other direction — an explicitly supplied model the provider
  doesn't offer is now rejected with an `agent_config_invalid_model` code instead of
  being persisted into a config that can only 404, translated in both locales for
  the one path a dashboard user can hit it on (a model dropped from the provider's
  catalog while the page held a cached list). Providers without an OpenAI-compatible
  `/models` endpoint are left alone, so bring-your-own gateways still work.

  Provider failures also stop spending a job's retry budget. `attempts` is
  incremented at claim and was never given back when a provider error parked the
  job as `failed_retryable`, so a job that came back through the recovery sweep had
  already burned attempts and the next genuine failure sent it straight to `dead`.
  Parking now refunds the attempt. Provider alerts additionally carry the model id
  and base URL, so a mismatch reads as one instead of a bare 404.

- be67821: refactor: one shared trailing-slash trim instead of 50 copies of a polynomial regex

  `replace(/\/+$/, '')` appeared at ~50 base-URL call sites. The pattern is
  quadratic on a long run of slashes — the engine retries the match from every
  start position — which CodeQL flags wherever the input can come from outside
  the process. Most sites read an env var and were never reachable, but the
  connector base URLs (`magento.adapter.ts`, `gastroplanner.adapter.ts`), the
  agent provider base URL, the SDK's `baseUrl` and the tracker's `data-api`
  attribute all take theirs from a request or a customer's config.

  `stripTrailingSlashes` now lives in `@getmunin/types` — the one package
  everything already depends on — and walks back from the end of the string in
  linear time. `@getmunin/sdk` and `@getmunin/analytics-tracker` ship standalone
  bundles with no workspace dependencies, so they keep a local copy of the same
  four lines rather than take one. Behavior is unchanged at every site, which
  `packages/types/src/url.test.ts` pins against the old regex case by case.

## 5.0.2

## 5.0.1

## 5.0.0

### Minor Changes

- ace185f: Give email open tracking a read surface.

  Opens have been recorded since the tracking pixel landed — `conv_message_deliveries`
  carries `first_opened_at`, `last_opened_at` and `open_count` — but nothing read them
  back. The pixel controller was the table's only reader, so the data was write-only:
  unreachable from MCP, the control plane and the dashboard alike.

  Three changes close that:

  - `conv_get_conversation` now returns `firstOpenedAt`, `lastOpenedAt` and `openCount`
    per message, mirroring how the widget's `seenAt` read receipt is already surfaced.
    `openCount` is `null` when the message has no delivery row at all (inbound, internal,
    or a non-email channel) and `0` when it was emailed but never opened — the two cases
    mean different things when reporting, so they stay distinguishable.
  - New `conv_get_email_open_stats` tool aggregates deliveries per email channel over a
    window (default 30 days): messages sent, how many were opened at least once, total
    opens, and the open rate, plus org-wide totals. Each row carries the channel's
    `trackOpens` flag, because a channel with tracking off reports a 0% rate that would
    otherwise read as "nobody opened these".
  - `conversation.message.opened` is added to the event-type catalog. The pixel has been
    emitting it all along, but it was absent from `webhooks_list_event_types` and the
    `skill://webhooks/subscribe-to-events` docs, so the only way to subscribe was to guess
    the string. `conversation.message.read` (widget read receipts, emitted by the realtime
    gateway) and `cms.entry.archived` (emitted alongside the already-listed `unpublished`
    and `scheduled` transitions) were missing for the same reason and are now listed too.

  Also adds `skill://conv/track-email-opens`, which documents enabling `trackOpens`,
  reading both surfaces, and the under- and over-counting that pixel tracking carries
  (blocked images, Apple Mail Privacy Protection pre-fetch) — those caveats belong next to
  the numbers, not in a commit message.

## 4.81.0

## 4.80.1

## 4.80.0

## 4.79.0

## 4.78.0

### Minor Changes

- 5802b45: Outreach: `proposedSendAt` now actually schedules a send

  A proposal's `proposedSendAt` used to be inert metadata — it was stored, revisable and exported, but approval always delivered immediately and no worker ever read the column. Approving a draft that said "send Tuesday 09:00" sent it on the spot.

  Approval is now the authorization, and the send time is honored:

  - `outreach_approve_proposal` takes an optional `sendAt`. With no argument it inherits the draft's `proposedSendAt` when that is still in the future; `sendAt: null` forces an immediate send; a `sendAt` in the past is refused. A scheduled proposal parks at `status: 'approved'` with `scheduledSendAt` set, and `outreach_list_proposals({ status: 'approved' })` lists what is waiting, soonest first.
  - A new `OutreachSendWorker` drains due proposals (default every 60s, `MUNIN_OUTREACH_SEND_POLL_MS`, disabled by `MUNIN_OUTREACH_SEND_WORKER_DISABLED`) and re-runs every eligibility check at send time: campaign still enabled, contact not suppressed and still consented, and no prospect reply on a follow-up. A proposal that fails any of them goes to `status: 'failed'` with `failureReason` instead of being delivered. Quiet hours and blackout dates hold the send until the window opens rather than failing it. Transient delivery errors retry up to five attempts (`send_attempts`) before giving up.
  - New `outreach_cancel_scheduled_send` pulls an approved send back to `pending` before it goes out — the one real undo in outreach, and only before delivery.
  - New events: `outreach.proposal.scheduled`, `outreach.proposal.send_canceled`, `outreach.proposal.send_failed`.
  - The dashboard drawer names the inherited time on its approve button and offers Send now / Schedule…; a Scheduled sends section lists what is queued with a call-off action. The Inspector panel labels the button **Approve & schedule** and spells out the time above it.

  The one-proposal-per-(campaign, contact, kind) unique index now covers `approved` alongside `pending`, so a contact with a scheduled send cannot pick up a second in-flight draft. Proposals that were scheduled on a source server import as `pending` with a warning — no timer follows the data across servers.

### Patch Changes

- 180727a: fix(slack): mirrored replies lose their signature when the strip lands late

  An inbound email is mirrored into Slack the moment it is ingested, but the
  signature stripper is a curator job that runs afterwards — so the dashboard
  showed the cleaned one-liner while the Slack thread kept the full sign-off and
  contact block. `conv_strip_message_signature` now emits
  `conversation.message.body_revised`, and the Slack bridge edits the reply it
  already posted (`chat.update`) instead of leaving the stale copy in place.

  `slack_message_links.author_labeled` records whether the mirror had to embed the
  speaker's name in the message text (the `chat:write.customize` fallback), so the
  edit reproduces the same shape rather than silently dropping the author line.

## 4.77.0

### Minor Changes

- cfa7b4f: refactor(outreach): first-touch replaces "initial" on the public surface

  `outreach_propose_initial_message` is now `outreach_propose_first_touch`, the campaign flag `autoDraftInitial` is now `autoDraftFirstTouch` (column `auto_draft_initial` → `auto_draft_first_touch`), and the three skills `skill://outreach/draft-initial-{email,sms,call}` are now `skill://outreach/draft-first-touch-{email,sms,call}`.

  The three propose tools file the three proposal kinds (`initial`, `reply`, `followup`), but only the first carried a medium in its name — `_message` was filler to make `outreach_propose_initial` grammatical, and inaccurate besides: the tool also files the script for an outbound voice call, which is not a message. Its description now says "first-touch outreach draft", the neutral term the input schema already uses (`draftSubject` / `draftBody`). The campaign flag had the same defect: `autoDraftInitial` paired with `autoDraftReplies` put a bare adjective next to a noun, while the surrounding descriptions had already switched to saying "first-touch".

  The weekly scheduled sweep follows: it is now `curator-outreach-first-touch`, reads `MUNIN_CURATOR_OUTREACH_FIRST_TOUCH_CRON`, and enqueues under the dedupe key `outreach-first-touch:scheduled`.

  Internals that track the stored kind keep `initial`: the `outreach_proposals.kind` value and `OutreachService.proposeInitial`.

  Breaking, with no aliases published:

  - callers that hardcode `outreach_propose_initial_message`
  - callers that send or read `autoDraftInitial` on `outreach_create_campaign` / `outreach_update_campaign` / `outreach_list_campaigns`
  - callers that read the old `skill://outreach/draft-initial-*` URIs via `skills_read` / `resources/read`
  - self-hosters who set `MUNIN_CURATOR_OUTREACH_INITIAL_CRON` — the old name is ignored and the sweep silently reverts to its weekly default, so rename it
  - campaign JSON exported before this release fails `outreach_import` validation on the renamed field

  Migration `0059_outreach_first_touch_rename` renames the column in place, so stored per-campaign values survive, and carries the persisted curator queue across. `job_uri`, `dedupe_key` and `source_event_type` are rewritten on every row — they point at things that were renamed, so history stays queryable and a pending row still dedupes against the next scheduled enqueue. `user_prompt` is rewritten only for `status = 'pending'` rows: the scheduler persists its prompt verbatim at enqueue time, so a queued job would otherwise wake up naming a tool and a skill that no longer exist, while a finished job's prompt is the record of what it was actually told. Every step is guarded and safe to re-run.

## 4.76.0

### Minor Changes

- 1461e0e: Rename MCP tools so a tool's name says which surface it acts on, and add a test that keeps names and titles in agreement

  The channel tools were the worst offenders: `conv_test_channel` and `conv_send_channel_test` sounded universal but only resolve vendors in the voice/SMS adapter registry, so calling either on an email channel failed with `unknown channel vendor 'smtp'`. Meanwhile `conv_create_channel` sounded universal but only handles email and chat. The unqualified names were the narrow ones, and three verbs (`create` / `setup` / `configure`) meant the same action across three channel families. Renames:

  - `conv_setup_email_channel` → `conv_configure_email_channel`
  - `conv_send_email_test` → `conv_send_email_channel_test`
  - `conv_widget_create_channel` → `conv_create_widget_channel`
  - `conv_widget_update_channel` → `conv_update_widget_channel`
  - `conv_widget_rotate_key` → `conv_rotate_widget_key`
  - `conv_widget_rotate_identity_secret` → `conv_rotate_widget_identity_secret`
  - `conv_configure_channel` → `conv_configure_voice_sms_channel`
  - `conv_test_channel` → `conv_test_voice_sms_channel`
  - `conv_send_channel_test` → `conv_send_voice_sms_channel_test`
  - `conv_list_channel_vendors` → `conv_list_voice_sms_vendors`

  `conv_create_channel` now rejects `voice` and `sms` at the schema instead of asking the model not to pass them. Taking that path used to insert a row with `active: true`, no adapter binding and no credential link — a channel that looked configured and could not send. `conv_import` still accepts all four types, since importing historical conversations is not the same as provisioning transport.

  Elsewhere the same operation carried different verbs, and four singular/plural pairs were distinguished by one letter where the rest of the surface uses `get_X` / `list_Xs`:

  - `crm_find_contact` → `crm_lookup_contact` (matches the connector modules' `lookup` for keyed-by-email reads)
  - `bookings_lookup_bookings` → `bookings_list_guest_bookings`
  - `bookings_get_my_bookings` → `bookings_list_my_bookings`
  - `commerce_lookup_orders` → `commerce_list_customer_orders`
  - `commerce_get_my_orders` → `commerce_list_my_orders`
  - `crm_change_stage` → `crm_change_deal_stage`
  - `cms_search` → `cms_search_entries`
  - `slack_test` → `slack_send_test_message`
  - `kb_import_website_status` → `kb_get_website_import_status`
  - `outreach_propose_initial` → `outreach_propose_initial_message`
  - `analytics_get_traffic_by_source` → `analytics_list_traffic_sources`
  - `feedback_get` → `feedback_get_item`, `feedback_create` → `feedback_create_item`, `feedback_list` → `feedback_list_pending_items`, `feedback_search` → `feedback_search_roadmap`, `feedback_vote` → `feedback_vote_on_roadmap_item`

  The `feedback_*` prefix covered two unrelated corpora with nothing in the names to say so: `feedback_list` reads the local outbox awaiting admin action, while `feedback_search` queries the public Munin roadmap.

  Descriptions that no longer matched behaviour are corrected. `outreach_propose_initial_message` and `outreach_approve_proposal` still described email-only sends after SMS and voice campaigns shipped; approving now documents an email, an SMS, or an outbound call, and `outreach_propose_followup` states that sequences are email-only. `conv_list_channels` claimed `voice` and `sms` were "reserved for upcoming adapters" — both have shipped. `conv_request_channel_credentials` is generically named and generically implemented but claimed to be email-only, so an agent holding a pending Twilio channel would have skipped the one tool that mints its credential link.

  Titles now restate their tool's name rather than drifting from it — they are what a host shows in a permission prompt. Analytics titles were noun phrases ("Top referrer hosts") where the rest of the surface is imperative, and the bookings titles said "Book a table" for a vendor-agnostic bookings contract that also serves non-restaurant venues.

  `tool-naming.test.ts` boots the registry and asserts, across every registered tool, that names carry a known module prefix, that titles start with that module's display prefix, that a title's leading word matches the verb in its name, that a title mentions the object its name acts on, and that no two tools share a title. It caught three tools this pass that the manual review missed: `conv_widget_rotate_key` and `conv_widget_rotate_identity_secret` kept the family-before-verb shape, `conv_request_callback` was titled "Place a phone call…" against a name that promises a request, and `analytics_export_config` was titled "Export trackers + visitor identities" — accurate about the payload, silent about the `config` its name promises.

## 4.75.0

### Minor Changes

- c5a05c5: SMS channels can set how the agent handles inbound texts

  `defaultAgentMode` has always been a `conv_channels` column, but only the email path could write it — the vendor-backed path that creates every SMS channel had no way to set it, and neither did the dashboard. Every SMS number was stuck on `auto`, replying to inbound texts automatically.

  It is now settable on SMS channels through `conv_configure_channel`, the vendor tools, the `/v1` SMS endpoints, and a control in the Twilio and MessageBird dialogs alongside the one email already had. Set `draft_only` on a number you only run campaigns from and inbound replies are drafted for approval instead of auto-answered.

  Voice channels reject it with an explanation rather than accepting a value that would do nothing: an inbound call is run by the vendor's assistant, not by the Munin agent, so there is no reply for the mode to govern.

  Also corrects `conv_create_channel`'s description, which claimed "the `voice` and `sms` channel types are reserved and not yet wired to an adapter". Both SMS vendors and both voice vendors have shipped adapters; those channels are created with `conv_configure_channel`, which the description now says.

### Patch Changes

- c5a05c5: SMS channel dialogs: agent-reply select on create, sender switching actually clears

  The "Agent replies" select is now on the SMS create dialog, not just edit — a new channel no longer silently starts on `auto` until someone goes back and changes it. Renamed from "Default agent mode" / "Inbound replies" to a shared "Agent replies" across email and SMS dialogs, since "agent mode" is the database column name, not something an operator configuring a phone number has a mental model for.

  Twilio's From-number and Messaging-Service-SID fields are now a single "Send from" choice instead of two always-visible inputs with an "either, both is also OK" caveat. Switching the choice on an existing channel now actually clears the field you switched away from — `updateChannel` previously merged with `?? prev`, so the old value survived a switch and both were sent on every message.

## 4.74.0

### Minor Changes

- cad7227: Analytics: one row per page view, read depth and route changes tracked by default, canonical subject ids, declarative events, generic search ingest, and identity backfill.

  **Breaking for dashboards, not for code: `views` changes meaning.** Until now every page load wrote at least two rows — the initial view plus an exit beacon carrying `dwellMs`, plus one more per SPA route change — so tracker-sourced `views` was inflated roughly 2×. The tracker now mints a `viewId` per page view and sends it on both beacons; ingest upserts on the new partial-unique `(org_id, client_view_id)`, so the exit beacon enriches the row instead of adding one. Tracker `views` drops ~50% on the deploy date; `visitors` is unchanged. History carries no `viewId` and is not repairable, so don't compare `views` across the upgrade. Beacons without a `viewId` still insert one row each — old cached bundles keep working.

  Enrichment is max-wins for `dwell_ms` / `read_depth` and fill-if-null for attribution (`referrer`, `utm_*`, `path`, `locale`, `country`, `metadata`, `end_user_id`), so an exit beacon that overtakes the initial view — `sendBeacon` guarantees no ordering — can create the row without erasing the real referrer. `clientViewId` is deliberately absent from `analytics_export_events` / `analytics_import`: it is an ingest dedup key, and merging two servers' events would collide on the index.

  **No new flags.** The bundle now measures scroll depth and tracks route changes for every site, and ingest canonicalizes subject ids, all without configuration:

  - **Read depth** — passive `scroll` + `resize` listeners, rAF-throttled, deepest 25/50/75/100 milestone, sent on the exit beacon so it costs no extra row. `avgReadDepth` in `analytics_get_subject_engagement` finally has data.
  - **Exit reporting on two triggers** — dwell and read depth are sent on `visibilitychange` → hidden as well as `pagehide`. Unload-only beacons are why `dwell_ms` was sparse (mobile app-switch and tab-kill often fire only `visibilitychange`), and reporting twice is free because enrichment is idempotent: same `viewId`, max-wins on both columns. The usual hidden-then-`pagehide` pair sends once; a reader who returns and leaves again reports a larger value. `dwell_ms` now accumulates only the time the page was visible, so max-wins can't be poisoned by a tab left open in the background — previously it was wall-clock from view start, which with two triggers would have made the inflated report the winning one.
  - **Route changes** — `history.pushState` / `replaceState` / `popstate` close the previous view and open a new one. Changes that leave `location.pathname` alone are ignored, so query-param filter and tab state costs nothing and a classic multi-page site never triggers it.
  - **Canonical subject ids** — trailing slashes are always folded (`/pricing/` → `/pricing`), and a leading locale segment is folded when it matches the locale the page itself reports via `<html lang>`, which every beacon already carries (`/en/pricing` on `lang="en-US"` → `/pricing`). The match is exact against the full tag or its language subtag, so `/enterprise/pricing` and `/uk/pricing` on `lang="en-GB"` are untouched, ids that don't start with `/` are never rewritten, and `path` always keeps the raw URL. **Existing localized sites will see subject ids move at the deploy date** — `/en/pricing` events start landing on `/pricing`, so one subject goes quiet and another appears.

  `analytics_create_tracker` / `analytics_update_tracker` take `canonicalLocales` for the two cases inference can't reach: pages that set no `lang`, and a URL prefix that disagrees with the tag (`/no/priser` on `lang="nb-NO"`). It applies from the next event with no site redeploy, which is why it lives on the tracker rather than in markup.

  Also new:

  - `data-mn-event` on any element records a click as a view event, with `data-mn-subject-type`, `data-mn-metadata` (defensively parsed JSON object) and `data-mn-once="session"`. `window.mn.trackOnce()` is the JS twin.
  - `POST /v1/a/s` and `window.mn.trackSearch(query, resultCount)` record search events from any search implementation. `analytics_list_zero_result_searches` previously only saw Munin's own CMS delivery search, which left every site running Pagefind/Algolia/a hand-rolled index structurally dark.
  - CMS entry views: `_tracking` now ships the bare `token` alongside `pixelUrl`/`beaconUrl`, and the tracker records entry views with a visitor id via `window.mn.trackEntry(token)` or `<div data-mn-entry-token="…">` — on the page that shows the entry, not on list cards, since a `cms_entry` view means "read this" and tagging an index would rank the homepage highest (the skill says so, and names a separate `subjectType` for impressions). The pixel cannot report `visitors` (it takes no visitor parameter, and a first-party cookie can't survive the cross-origin API) — that limitation is now stated in the skill instead of being discovered from `visitors: 0`.

  Identity linking backfills: `identify` (and the chat widget's own identity resolution) now stamps `end_user_id` on that visitor's anonymous `analytics_view_events` / `analytics_search_events` rows from the last 30 days, in the same transaction as the bridge row. The auto page view always beats the `identify` round-trip, so without this the first event of every new visitor's session stayed anonymous forever. Adds `analytics_search_events_visitor_idx` to keep that update indexed.

## 4.73.0

### Patch Changes

- 0ac33df: Commerce: a product search renders as a gallery instead of a wall of prose.

  `commerce_search_products` returns image, title, price range and a storefront link per product, and until now every one of those had to survive a round trip through the model's prose. This adds a rendered surface for that result on all three chat surfaces, over one payload contract.

  - **New `MessageComponent` contract** (`@getmunin/types`): a Zod-validated `product_list` payload with a `source` block naming the connection that produced it, capped at 8 items. Price formatting lives in a deliberately dependency-free `@getmunin/types/message-format` subpath so the browser bundles can import it without dragging zod along — `formatPriceRange` renders `priceMin`/`priceMax` through `Intl.NumberFormat` from the payload's own `currency`, collapsing an equal min/max to a single price and falling back to `<amount> <code>` when a vendor reports a currency `Intl` doesn't know.
  - **The payload is derived server-side from the typed tool result, never authored by the model.** `runAgent` already returns each turn's tool calls with their raw results, so the conversation handler maps the last successful `commerce_search_products` call of the turn into components and persists them on `conv_messages.metadata`. The model cannot invent a price, a stock claim or a spec line, because there is no field for one. A refined second search supersedes the first; an errored search falls back to an earlier successful one; a search with no matches attaches nothing.
  - **Insecure or malformed URLs are nulled rather than dropping the product**, so a vendor serving images over http yields a card with a placeholder instead of a missing product. The schema itself requires https, and non-JSON or unparseable results are ignored entirely.
  - **Widget exposure is a whitelist, not a spread.** `conv_messages.metadata` also carries runner state (session ids, provider message ids, claim holders), so the widget's message list reads only the `components` key and re-validates it against the schema on the way out. Components are only ever attached to, or rendered on, `agent`/`user` messages, and never on internal notes.
  - **Chat widget** renders the gallery natively: an edge-to-edge scroll-snap rail that bleeds into the panel's own padding so the next card is visibly cut, a placeholder for missing or blocked imagery, and the connection named in a provenance line. It costs **1 kB gzip**. Hosting the real MCP App panel here was measured and rejected: `AppBridge` alone is 33.5 kB gzip and the panel it renders is 324 kB gzip — roughly twice the entire widget — on a customer's own marketing page, and an anonymous visitor has no MCP session for the panel to call tools against.
  - **Agent inbox** renders the same payload with the same rules, below the bubble at full drawer width rather than inside the 85%-max bubble. Native rather than an `AppBridge` host because the inbox is a transcript: a conversation with five product searches would mean five 324 kB iframes, each fed a persisted snapshot into a panel built around a live `ontoolresult`.
  - **claude.ai and other MCP App hosts** get the gallery via a new `views/products.tsx` in the inspector panel, shape-routing on the `{ connection, products }` tool result the way the six existing views do, with `commerce_search_products` now declaring `_meta.ui.resourceUri`. The panel keeps its own shape guard rather than importing the schema, matching how every other view there works. An empty result falls through to the neutral view.
  - `cdn.shopify.com` joins the panel's CSP `resourceDomains` so Shopify imagery actually loads. Other vendors host product images on the merchant's own domain, which is per-connection and cannot be known when the resource is built — those cards show the placeholder. Making that allowlist org-aware is follow-up work.
  - The `skill://commerce/answer-product-questions` skill now tells the agent what the gallery already shows, so prose stops restating prices and links, stops promising a count it hasn't verified, and names missing specs (weights, materials) as absent from the product feed rather than inferring them.

  No migration: `conv_messages.metadata` is existing jsonb.

## 4.72.0

## 4.71.0

### Minor Changes

- 426a66e: CMS: keep the master, serve derivatives. Image assets now carry a ladder of WebP renditions and the delivery API hands out the light one.

  Until now an asset was delivered exactly as uploaded. The dashboard downscaled client-side before upload, but every other path — `cms_upload_asset_from_base64`, `cms_upload_asset_from_url`, presigned uploads, and generated images — stored whatever bytes arrived and served them verbatim. A 2.2MB PNG hero and a 99KB hand-uploaded JPEG could sit in the same library with no policy between them.

  - `cms_assets` gains `width`, `height`, `variants`, and `variants_version`. Variants are derived state: the original upload is always preserved as the master at `public_url`.
  - Uploads derive renditions at 320/640/1024/1536/2048px plus one full-size recompress (capped at 2560px), skipping any width at or above the source so nothing is ever upscaled. WebP at quality 80. For a 1536×1024 master the whole ladder costs ~10% of the master's bytes.
  - The delivery API rewrites inline `asset://` tokens to the widest variant instead of the master, and `AssetSummary` (typed asset fields and the `_assets` sidecar) now carries `width`, `height`, and the full variant list so consumers can build a `srcset`. Assets without variants keep resolving to the master, so nothing breaks while the library converges.
  - Generation is not a one-shot backfill. The existing CMS worker reconciles any asset below the current ladder version, which covers assets that predate this change, presigned uploads whose bytes arrived late, and generation that failed on the upload path. Changing the ladder later is a version bump rather than a new migration script, and generation on upload is therefore an optimisation rather than a correctness requirement.
  - Non-images and undecodable bytes are settled once so the worker stops reclaiming them. Batch size is tunable with `MUNIN_CMS_VARIANT_BATCH` (default 10 per tick).

## 4.70.1

## 4.70.0

### Minor Changes

- e123820: Add `outreach_revise_proposal` and `outreach_withdraw_proposal`, the two agent-side corrections to a pending outreach draft.

  `outreach_revise_proposal` rewrites the draft in place on the same proposal id — the contact and campaign are fixed, since a different recipient is a different proposal. A `reason` is required and the revision is recorded (`revisionCount`, `lastRevisedAt`, `lastRevisionReason`, revising actor), so an edit can never be silent. Proposals now also record the first time a human opens them for review; when a revision lands after someone else has already read the draft, `revisedAfterReviewAt` is stamped and both the dashboard review drawer and the MCP Apps inspector panel warn the reviewer that Wednesday's text is not the text they read on Monday.

  `outreach_withdraw_proposal` lets a curator retract its own pending draft — a duplicate, a prospect who turned out not to qualify, a bounced address — under a new terminal `withdrawn` status. Withdrawal is deliberately neutral: it does not suppress the contact, does not touch consent, and does not stop a campaign sequence, so a withdrawn follow-up leaves that step eligible again where a dismissed one ends the sequence for good. Slack approval cards resolve as withdrawn, and `skill://outreach/review-proposals` documents when each of the four verbs applies.

## 4.69.3

## 4.69.2

## 4.69.1

## 4.69.0

### Minor Changes

- 18dc6a6: Slack approval notifications: pending CRM merge proposals, outreach drafts, and KB curation candidates now post to Slack with approve/dismiss buttons, and the message updates in place once the item is decided anywhere. New optional `approvals` channel route (`slack_set_routing` with `purpose: "approvals"`), falling back to escalations, then default. KB curation now emits `kb.curation_candidate.proposed/published/dismissed` events, and the CRM merge events `crm.merge_proposal.applied/dismissed` join the public event catalog. Adds the `slack_notification_links` table and a `subject_key` ordering column on `slack_deliveries` (migration 0055).
- 6f31549: Slack thread parents now headline the conversation subject once it is set. `conv_set_subject` emits a new `conversation.subject_changed` event, the Slack bridge mirrors it by refreshing the thread root in place (no thread reply), and the parent headline switches from "New conversation #N" to the subject.

  Resolved conversations are now unmistakable in Slack: the parent's status line becomes a ":white*check_mark: \_Conversation is resolved.*" banner (":no*entry_sign: \_Marked as spam.*" for spam), and status-change thread replies use human phrasing ("Conversation is resolved.", "Conversation reopened", "Conversation snoozed") instead of "Status changed to _closed_".

## 4.68.0

### Minor Changes

- 491186c: Multi-step outreach sequences. Campaigns can define ordered `sequenceSteps` (wait period + drafting brief per step, email campaigns only); a daily curator sweep (`skill://outreach/draft-followup-email`, `MUNIN_CURATOR_OUTREACH_FOLLOWUP_CRON`) finds conversations whose next step is due via the new `outreach_list_due_followups` tool and files `kind: 'followup'` proposals with `outreach_propose_followup` into the existing human review queue. Any inbound reply permanently stops a sequence (the reply flow takes over), as does unsubscribe/suppression or dismissing a follow-up draft. Follow-ups thread into the initial's conversation with no subject or unsubscribe footer, and export/import round-trips sequences.

## 4.67.2

## 4.67.1

## 4.67.0

## 4.66.1

## 4.66.0

## 4.65.0

## 4.64.0

## 4.63.1

## 4.63.0

## 4.62.1

## 4.62.0

## 4.61.1

## 4.61.0

## 4.60.0

## 4.59.2

## 4.59.1

## 4.59.0

### Minor Changes

- 2e3b87a: feat(conv): per-channel default agent mode

  Add `defaultAgentMode` (`auto` | `draft_only` | `off`) to conversation channels. New conversations inherit the channel's mode when no explicit mode is passed — including inbound replies that fail threading and open a fresh conversation. Set an outreach-only inbox to `draft_only` so prospect replies are always drafted for human approval and never auto-sent, even when threading can't link the reply to its originating conversation. Configurable via `conv_setup_email_channel` and the email channel dialog.

## 4.58.0

### Patch Changes

- 3d91858: Reduce curator token usage: tighter per-skill tool allowlists and a lower iteration cap.

  - **Tighter tool allowlists.** `TOOL_PREFIXES_BY_URI` in the job catalog gated each curator skill by broad module prefixes (`conv_`, `kb_`, `crm_`, `outreach_`), which loaded 10–30 tool schemas into the model context on every turn of the tool loop — re-sent on each iteration. Each scheduled/event-driven skill now allowlists only the exact tools its procedure actually calls (e.g. `set-topic-and-title` drops from all `conv_*` to 5 tools; `clean-contact-data` drops the unused `conv_` prefix entirely; `review-stale-entries` drops every mutating `cms_*` tool, enforcing its propose-only invariant at the runtime layer). Behavior is unchanged — the dropped tools were either operator-review-loop tools or ones the skills never call.
  - **Lower iteration cap.** Curator skill passes now stop after `CURATOR_MAX_TOOL_ITERATIONS` (16) tool-loop iterations instead of 24. Since the full prompt prefix is re-sent on every iteration, this clips the worst-case per-job token spend; batch sweeps that don't finish in one pass resume on the next scheduled run (dedupe keeps them idempotent).

## 4.57.1

## 4.57.0

## 4.56.1

## 4.56.0

## 4.55.0

## 4.54.0

## 4.53.0

### Minor Changes

- 95f2983: Prioritize interactive onboarding work over background curator jobs. Curator jobs now carry a `priority` (default `0`), and the claim path orders by `priority DESC, next_attempt_at ASC` so a user-initiated website import (`task://web/scrape-website`, priority `100`) is claimed ahead of a backlog of older scheduled `skill://` sweeps instead of waiting behind them. Priority is derived centrally via `priorityFor(uri)` and can be overridden per-enqueue; a partial index keeps the claim path index-served.
- 82fef68: Redesign the onboarding "Lift-off" summary's website-import section into three real states — importing, failed, and succeeded — driven by live crawl progress.

  The web crawler now emits incremental progress (`{ total, done, recentPaths }`) as it reads pages; the runner persists it to a new nullable `curator_jobs.progress` column (throttled, best-effort), and the curator-job DTO surfaces it via `GET /v1/curator/jobs/:id`. The summary screen polls that to show a live `done / total` counter, a progress bar, and the paths being read while importing; the imported page count and duration on success; and the failure reason plus an inline **Retry import** on failure. A new internal `POST /v1/curator/jobs/:id/progress` endpoint backs the out-of-process runner path.

  Also align the full-screen loading screens with the page background: `AuthLoading` (and the root route loader) now paint `bg-bone` so the loader no longer flashes the lighter paper surface before the bone-backed page resolves.

## 4.52.1

## 4.52.0

## 4.51.4

## 4.51.3

### Patch Changes

- 139d00e: feat(channels): pick voice options from a dropdown, discover them over MCP, and dedup the Threll webhook

  Setting up a voice channel no longer makes you hand-type opaque ids. For Threll you now enter just the API key and press Continue — the account is resolved from the key (via `GET /v1/accounts/current`, since a key maps 1:1 to an account) and the dialog fetches that account's workers into a dropdown; nothing is persisted until you pick a worker and confirm, so cancelling leaves no channel and no webhook subscription behind. Vapi follows the same two-step shape: enter the API key (and optional public key / phone number id), press Continue, then pick the assistant from a dropdown — no more hand-typed assistant id. Edit dialogs load the same dropdowns from the channel's stored credentials.

  The Threll account ID is no longer required input anywhere (MCP `conv_configure_channel` / control-plane / dashboard) — it's derived from the key when omitted (still accepted as an optional override, and re-derived if the API key is rotated on edit). It's still persisted and shown as a chip on the channel row.

  Option discovery is exposed generically so agents get parity with the dashboard: a new `conv_list_channel_options` MCP tool returns a vendor's selectable options (Threll `workers`, Vapi `assistants`) as `{ value, label, hint }` groups — pass `vendor` + credentials before the channel exists, or `channelId` for an existing one. Adding discovery for a new vendor is just a `listOptions` method on its `ChannelAdminProvider`. The control plane exposes the same via `POST /v1/conversations/channels/options` and `POST /v1/conversations/channels/:id/options`.

  Threll webhook auto-setup now lists the account's existing subscriptions and reuses a matching one's signing secret instead of blindly creating another. The post-setup "webhook URL" screen is gone — Munin registers the webhook with Threll automatically.

  Vapi now auto-configures its webhook too: on create, Munin points the chosen assistant's `server` at the channel's webhook URL (with the shared-secret header) — but only when that server is unset or already a Munin URL, so it never clobbers an assistant you've wired elsewhere (in which case it falls back to the manual connection screen). The prior server config is stashed and restored when the channel is archived, via a new best-effort `onArchive` provider hook.

  When auto-setup would collide with an existing webhook, Munin now asks instead of failing. Threll rejects a second account-wide `*` subscription, and Vapi's server URL may already point elsewhere — in both cases setup now returns a `409 webhook_conflict` and the dashboard shows a "Replace existing webhook?" confirm. Confirming retries with `replaceWebhook: true` (Threll deletes the conflicting subscription and registers its own; Vapi overwrites the assistant's server URL); cancelling goes back with nothing changed. The flag is exposed on `conv_configure_channel` too, so agents can resolve the conflict the same way.

  Internal: the Threll and Vapi HTTP clients now route every call through one `request` helper that centralizes auth headers, timeouts, and status→error mapping; the dashboard `ApiError` now surfaces the response `code` so callers can branch on `webhook_conflict`.

## 4.51.2

## 4.51.1

## 4.51.0

## 4.50.1

## 4.50.0

### Minor Changes

- 3f034de: Auto-provision the Threll webhook subscription when creating a Threll voice channel.

  Munin now uses the Threll API key to register the webhook subscription with Threll (`POST /accounts/{accountId}/webhook-subscriptions`, `eventType: "*"`) and stores the signing secret Threll returns — the admin no longer generates a secret and pastes it into Threll. Provisioning happens atomically during channel create: the channel id is minted up front and the Threll call runs before the row is inserted, so if provisioning fails nothing is persisted and the dashboard shows a retry-only error. The webhook URL is built from the canonical server-side API base (`readApiBaseUrl()` / `MUNIN_API_URL`). The webhook signing secret is now Threll-owned and immutable, so the manual webhook-secret field is removed from the Threll create and edit dialogs. `ConfigureThrellBody` and the Threll MCP configure tool no longer accept `webhookSecret` on create. The Vapi flow is unchanged.

## 4.49.0

## 4.48.0

### Minor Changes

- dc70c67: Automatically triage new inbound conversations with a topic and a title.
  - New `skill://conv/set-topic-and-title` curator skill (fast tier, `conv_` tools): reads a freshly-created conversation, tags it with the best-fitting topic (creating one only when confident none fit), and gives it a short title when it has no subject yet.
  - New `conv_set_subject` MCP tool (admin, `conv:write`) so the skill can title conversations that arrive without a subject (chat, SMS, voice). Email subjects are left untouched.
  - The job is enqueued on the first inbound end-user message across every channel: email (new thread), generic webhook channels, the chat widget, and `conv_*`/control-plane conversation creation. A per-conversation dedupe key keeps it idempotent.

## 4.47.0

## 4.46.0

## 4.45.1

## 4.45.0

## 4.44.1

## 4.44.0

## 4.43.2

## 4.43.1

## 4.43.0

### Minor Changes

- 3858d3e: Link analytics tracking to CRM contacts and chat conversations through a shared `end_users` identity.

  Until now the analytics tracker, the chat widget, and the CRM lived in three separate identity silos: `analytics_view_events` carried only an opaque `visitor_id`, while the widget and CRM both spoke `end_users.id`. A visitor's page-view history stayed orphaned even when they later identified themselves in chat or signed in.

  This change introduces an `analytics_visitor_identities` bridge table mapping `(org_id, visitor_id) → end_user_id`, and a denormalised `end_user_id` column on both event tables that the analytics service stamps at ingest time. Two write paths populate the bridge:
  - **Widget**: `findOrCreateEndUser` in `widget-ingest.service.ts` now upserts the bridge whenever a chat session carries a `visitorId`. The chat widget and the analytics tracker now share the same `localStorage` key (`mn.vid`), so a visitor who first opens the widget retroactively links their already-stored tracker visitor id.
  - **Tracker**: new `POST /v1/a/identify` endpoint plus a `window.mn.identify(externalId, userHash)` method on the tracker bundle. Identity is verified by HMAC against a per-tracker secret; mint one via `analytics_create_tracker` (returned once) or rotate with the new `analytics_rotate_tracker_identity_secret` tool. Tampered hashes are rejected silently.

  Query tools now accept an optional `endUserId` / `contactId` filter (`analytics_views_over_time`, `analytics_subject_engagement`, `analytics_top_subjects`), and a new `analytics_contact_journey` tool returns the chronological page-view + search timeline for a known visitor. Past anonymous rows stay orphaned — there is no retroactive backfill.

  The dashboard gains a **Settings → Analytics trackers** page that lists trackers, mints new ones (with the public key + identity secret revealed once), shows whether identity verification is configured, and lets admins rotate the identity secret or revoke the tracker without dropping to MCP tools.

  The tracker bundle gains a script-tag identity path (`data-external-id` + `data-user-hash`), matching the chat widget's embed shape. The runtime `window.mn.identify()` call remains as the SPA escape hatch.

  The chat widget gets a matching runtime identity path: `window.munin.identify(externalId, userHash)` posts to a new `POST /v1/widget/identify` endpoint. When an anonymous chat session identifies mid-flight, the backend migrates the conversation: the verified `end_users` row replaces the `anon:…` one, the contact's `metadata.externalId` is updated, and the analytics bridge is rewritten — so the same browser's prior page-views attach to the now-known visitor without losing the chat history.

## 4.42.0

## 4.41.1

## 4.41.0

## 4.40.4

## 4.40.3

## 4.40.2

## 4.40.1

## 4.40.0

## 4.39.0

## 4.38.0

## 4.37.0

## 4.36.0

## 4.35.0

## 4.34.0

## 4.33.0

## 4.32.0

### Minor Changes

- 03d62af: Webhook management is now available to AI agents via MCP. Adds seven `webhooks_*` tools (`list`, `create`, `update`, `delete`, `rotate_secret`, `list_deliveries`, `list_event_types`) backed by a new `WebhooksService` that the existing REST controller at `/v1/webhooks` also delegates to. The controller gains `POST :id/rotate-secret`, `GET :id/deliveries`, and `GET event-types` endpoints. Tools follow the system-alerts convention (`audiences: ['admin']`, `scopes: []`) — no new OAuth scopes were introduced.

  Adds `cms_upload_asset_from_url`: server-side fetches an HTTPS asset and stores it as a CMS asset in one call. Bypasses the presigned-PUT + base64 round-trips that some agent sandboxes (e.g. ChatGPT/Claude workspaces) cannot complete. Guarded by `safeFetch` (SSRF, redirect cap, 15s timeout), a 50 MB streamed size cap (Content-Length is not trusted), and a MIME allowlist (`image/*`, `video/*`, `audio/*`, `application/pdf`; SVG remains rejected). The original URL is recorded in `metadata.sourceUrl`.

  Consolidates webhook event-type strings in `@getmunin/types`: new exports `CMS_EVENT_TYPES`, `CRM_EVENT_TYPES`, `KB_EVENT_TYPES`, `CONVERSATION_EVENT_TYPES`, `OUTREACH_EVENT_TYPES`, `SYSTEM_EVENT_TYPES`, `EVENT_TYPES_BY_MODULE`, `KNOWN_EVENT_TYPES`, and `isKnownEventType`. The dispatcher's `emit({ type })` still accepts arbitrary strings; the catalog is the source of truth for `webhooks_list_event_types` and is available for typed consumers going forward.

  Realtime gateway now sends `{ type: 'read_ack', conversationId, messageIds }` to the originating socket after a `read` frame's `conv_message_reads` INSERT commits. All existing WebSocket consumers (chat-widget, dashboard, agent-runtime) silently ignore unknown frame types, so this is additive. The widget integration test for `conv_message_reads` waits for the ack instead of `setTimeout(200)`, eliminating a CI flake.

## 4.31.0

## 4.30.0

## 4.29.2

## 4.29.1

## 4.29.0

## 4.28.0

## 4.27.1

## 4.27.0

## 4.26.0

## 4.25.0

## 4.24.3

## 4.24.2

## 4.24.1

## 4.24.0

## 4.23.5

## 4.23.4

## 4.23.3

## 4.23.2

### Patch Changes

- f0e5389: Security: close widget→admin escalation, SSRF in website-import, upload signing weaknesses, and control-plane authorization gaps.
  - Public `mn_widget_*` keys now resolve as a new `widget_agent` actor (not `admin_agent`), with audience forced to `self_service` and scopes narrowed to `conv:widget:write`. New `ControlPlaneGuard` rejects widget/end-user/partner actors and scoped admin keys (must have `*`) on `/v1/*` admin routes, so embedded widget keys can no longer mint, list, or revoke admin API keys, configure channels, or enqueue curator jobs.
  - Website-import enqueue and the underlying crawler validate URLs against private/loopback/link-local/cloud-metadata ranges. A new `safeFetch` helper enforces an undici dispatcher that re-validates the resolved IP at connect time (DNS-rebinding-safe) and walks redirects manually.
  - Local-storage upload signing switched from plain SHA-256 to HMAC-SHA256; `LocalFsStorage` throws on startup if `MUNIN_STORAGE_LOCAL_SECRET` is missing under `NODE_ENV=production`. Static asset serving sets `X-Content-Type-Options: nosniff`.
  - S3 uploads switched from presigned PUT to presigned POST with a `content-length-range` policy condition pinned to the declared size, so an oversized body is rejected by S3 itself. `cms_complete_asset_upload` HEADs the object and rejects (deleting the storage object) on size mismatch. `AssetStorage.presignedUpload` now returns `{ uploadUrl, uploadMethod, uploadFields, … }`; `AssetStorage.statBytes` is now required on the interface.

## 4.23.1

## 4.23.0

## 4.22.0

## 4.21.0

## 4.20.0

## 4.19.4

## 4.19.3

## 4.19.2

## 4.19.1

## 4.19.0

## 4.18.0

## 4.17.0

## 4.16.0

## 4.15.0

## 4.14.0

## 4.13.0

## 4.12.0

## 4.11.0

## 4.10.0

## 4.9.0

## 4.8.0

## 4.7.1

## 4.7.0

## 4.6.1

## 4.6.0

## 4.5.1

## 4.5.0

## 4.4.1

## 4.4.0

## 4.3.0

## 4.2.0

## 4.1.1

## 4.1.0

## 4.0.0

## 3.9.1

## 3.9.0

### Minor Changes

- ed2bb6b: Add generic `SmtpMailer` provider to `@getmunin/core`.

  Covers any SMTP-speaking transactional email service (Scaleway TEM, Postmark,
  Mailgun, Postmark, etc.) via a single implementation. Activated by setting
  `MUNIN_MAIL_PROVIDER=smtp` along with `MUNIN_SMTP_HOST`, `MUNIN_SMTP_PORT`,
  `MUNIN_SMTP_USER`, `MUNIN_SMTP_PASSWORD` (optional `MUNIN_SMTP_SECURE=1` for
  implicit-TLS on port 465). `nodemailer` is the underlying transport.

## 3.8.0

### Minor Changes

- a3f532e: Onboarding cleanup, agent-config hot-reload, provider auth validation.
  - Dropped the chatbot-name field from the onboarding form; new orgs seed with an empty name so step 1 is shown until the user names their bot.
  - Removed the unused `orgs.slug` column (migration 0027); CMS delivery routes (`/api/v1/cms/:orgId/...`) and the matching SDK clients now key on `orgId` rather than the slug.
  - `AgentConfigService` validates provider credentials _before_ persisting — OpenRouter is probed via `/auth/key` (since its `/models` endpoint is public), Anthropic/OpenAI rely on `/models` 401. Bad keys no longer silently overwrite a working config.
  - Saving agent config emits `agent.config.updated` via the WebhookDispatcher; the realtime gateway broadcasts it and `AgentHostRunner` respawns the affected runner — model/provider changes apply without a backend restart.
  - Models picker reconciles a stale stored model slug against the fetched model list at render time, so the dropdown can't round-trip an unknown id back to the server.
  - Chat widget no longer filters the current session's conversation out of the past-conversation list — going back from a fresh conversation shows it.

## 3.7.0

### Minor Changes

- 1cec7ea: Make `@getmunin/dashboard-pages` the canonical home for OSS messages so downstream apps don't have to copy the shared keys.

  **New exports:**
  - `loadBaseMessages(locale)` — dynamic-imports the bundled `en.json` / `nb.json`. Returns a `MessagesTree`.
  - `mergeMessages(base, overrides)` — recursive deep merge for spreading host-app overrides on top of the base messages.
  - `BASE_LOCALES` / `BaseLocale` — the locale set the package ships translations for.

  The OSS web app's `apps/web/messages/{en,nb}.json` are gone — their content moved to `packages/dashboard-pages/src/messages/`. `apps/web/i18n/request.ts` now calls `loadBaseMessages(locale)` directly.

  Downstream apps (e.g. munin-cloud) can adopt the same loader and pass only their cloud-specific overrides:

  ```ts
  const base = await loadBaseMessages(locale);
  const overrides = (await import(`../messages/${locale}.json`)).default;
  return { locale, messages: mergeMessages(base, overrides) };
  ```

  This is additive — no existing exports removed.

## 3.6.0

### Minor Changes

- bbd1d03: Extract dashboard + settings shells from `@getmunin/web` into `@getmunin/dashboard-pages` so downstream consumers can compose the same dashboard structure instead of redeclaring it.

  **New exports from `@getmunin/dashboard-pages`:**
  - `DashboardShell` — wraps `useDashboardGate`, session check, topbar render, and the `inSettings` pathname toggle. Props: `brand`, `logoSrc?`, `leftSlot?`, `withConfirmDialog?`.
  - `SettingsShell` — wraps the settings layout: role gate, `SettingsTopbar`, `RailNav` sidebar built from a `groups` prop, and the mobile `Sheet`. Consumers pass a `SettingsSubNavGroup[]`.
  - `OSS_SETTINGS_GROUPS` — the canonical OSS settings nav config (moved from `apps/web/.../nav-config.ts`).
  - `extendSettingsGroups(base, extensions)` — merges items into existing groups (or appends a new group). Supports `insertAfter`, `insertBefore` (by slug or labelKey), and `position: 'start' | 'end'` for ordering.
  - `createSettingsIndexRedirect({ defaultLocale, target? })` — factory for the `settings/page.tsx` default redirect.

  **Convention:** any `labelKey` you put in a settings group must have a matching `nav.*` entry in the host app's `messages/*.json`. Group keys map to `dashboard.settings.groups.*`.

  This is purely additive — no public API removed. The web app's own `dashboard/{layout,settings/layout,settings/page}.tsx` files were collapsed onto the new shells in the same PR (#166).

## 3.5.0

### Minor Changes

- be32cb4: Email channel polish, read tracking, and agent-model tier rename.

  **Email channel (#136, #140)**
  - New "Send test email" action in the channel dropdown — opens a dialog
    prefilled with the logged-in user's email, sends via the channel's real
    outbound transport.
  - SMTP/IMAP networking: force IPv4 DNS resolution at backend startup
    (fixes `EHOSTUNREACH` on hosts with broken IPv6 routing); auto-pick TLS
    mode by port (465 implicit, 587/25/2525 STARTTLS).
  - SMTP error surfacing: readable messages for `EAUTH` / `ECONNECTION` /
    `EENVELOPE` plus the server's response text, replacing generic
    "Internal error".
  - Inbound mail now creates an `end_users` row keyed
    `external_id = email:<addr>` and links the contact; agent runtime no
    longer skips conversations with "no end-user bound".
  - Inbound dedupe on RFC-5322 `Message-ID` — defense-in-depth against
    cursor failures, UIDVALIDITY changes, restored backups.
  - IMAP poll fixes: cursor read/write use `app.bypass_rls=on`; fetch by
    UID range instead of sequence numbers; per-tick logging.
  - Strip quoted reply blocks (multi-language) AND signatures (RFC 3676 +
    mobile-client openers + common separators) before persisting inbound
    bodies. Nested-quote prior 3 messages in outbound replies; add `Re:`
    prefix when missing.

  **Read tracking (#137, #139)**
  - New `conv_message_reads` table; chat widget reports agent messages as
    read when they enter the viewport (`IntersectionObserver` + 200 ms
    coalesce window). Backend gateway handles the `read` WS frame,
    inserts with `ON CONFLICT DO NOTHING`, emits
    `conversation.message.read` webhook per new row.
  - Email open pixel: opt-in per channel (`trackOpens` flag), HMAC-signed
    token, `GET /api/v1/c/o/:token.gif` endpoint returns a transparent
    GIF and bumps `first_opened_at` / `last_opened_at` / `open_count` on
    `conv_message_deliveries`. Emits `conversation.message.opened` on
    first open.
  - Operator-side "Seen HH:MM" badge under outbound messages in the
    dashboard conversation drawer. Live-updates through the existing
    realtime hook on `conversation.message.read` events.

  **Model tier rename (#141)**
  - `chatModel` → `fastModel`, `curatorModel` → `smartModel` across
    `agent_config` schema, types, controllers, dashboard form, and i18n
    strings. Capability tiers instead of use-cases — every code path
    picks the right tier without adding a new column per feature.
  - Idempotent `ALTER COLUMN RENAME` in both DDL strings handles
    existing databases.
  - Dashboard form now shows example use-cases under each field.

  **Schema migrations**
  - `0020_conv_read_and_open_tracking.sql` — `conv_message_reads` table
    - `first_opened_at` / `last_opened_at` / `open_count` columns on
      `conv_message_deliveries`.
  - `agent_config` `chat_model` → `fast_model`, `curator_model` →
    `smart_model` (idempotent rename inside the agent-host DDL).

## 3.4.1

## 3.4.0

## 3.2.1

### Patch Changes

- c5e93e1: Add a `development` package-export condition pointing at `./src/index.ts` (and `./src/schema.ts` for `@getmunin/db`). Loaders that resolve with `--conditions=development` (e.g. the OSS backend's new `node --import @swc-node/register/esm-register --watch --conditions=development src/main.ts` dev script) see the TypeScript source directly; the existing `types` → `dist/*.d.ts` and `default` → `dist/*.js` resolution paths are unchanged, so production runtime, typecheck, and downstream consumers that don't opt into the condition keep their current behavior.

## 3.2.0

## 3.1.0

## 3.0.0

## 2.5.1

## 2.5.0

## 2.4.0

## 2.3.0

## 2.2.0

## 2.1.0

## 2.0.0

## 1.0.0

## 0.25.0

## 0.24.1

## 0.24.0

## 0.23.3

## 0.23.2

## 0.23.1

## 0.23.0

## 0.22.0

## 0.21.0

## 0.20.0

## 0.19.0

## 0.18.0

## 0.17.0

## 0.16.1

## 0.16.0

## 0.15.0

## 0.14.0

## 0.13.0

## 0.12.0

## 0.11.0

## 0.10.0

## 0.9.1

## 0.9.0

## 0.8.0

## 0.7.0

## 0.6.0

## 0.5.0

## 0.4.0

## 0.3.1

### Patch Changes

- fe8fd21: TenancyInterceptor: bypass RLS for `actor.type === 'partner'`.

  Partner actors (in a downstream package) operate across multiple orgs they
  provisioned. Their controllers filter manually by `partner_id`. OSS
  never produces `'partner'` actors, so this branch is dead code there.

## 0.3.0

### Minor Changes

- 5c140d5: Add credential-resolver extension point to AuthGuard.

  `AuthGuard` now accepts an optional injected `AdditionalCredentialResolver[]`
  via the `ADDITIONAL_CREDENTIAL_RESOLVERS` token. When OSS's `resolveApiKey`
  returns null, each additional resolver gets a shot at the raw key.
  Downstream packages plug in via this token to recognize their own key
  kinds without touching OSS code.

  `looksLikeApiKey` regex broadened from `mn_(admin|dlg)_*` to `mn_[a-z]+_*`
  so additional kinds reach the resolver chain.

## 0.2.0

### Minor Changes

- f3abef4: Add cross-org switcher endpoint + UI.
  - New `GET /api/orgs/me/memberships` — list every org the caller is a member of (id, name, slug, role, isDefault).
  - New `PATCH /api/orgs/me/memberships/active` — flip `is_default` so the next session-cookie request resolves to the chosen org.
  - New `<OrgSwitcher />` component in `@getmunin/dashboard-pages` that wraps both endpoints. Cloud's dashboard layout renders it in the header.

  OSS (single-tenant) installs see exactly one membership and don't render a switcher.
