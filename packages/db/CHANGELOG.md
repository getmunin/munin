# @getmunin/db

## 5.68.0

### Patch Changes

- @getmunin/types@5.68.0

## 5.67.0

### Patch Changes

- @getmunin/types@5.67.0

## 5.66.0

### Minor Changes

- 6efbc5e: The API stays up when it loses its database connection, and reconnects when the database is back. Before, every replica could exit within seconds of a database restart or failover: the background workers left a failed lock query unhandled, and the Postgres driver threw where nothing could catch it when a transaction's connection dropped.

  While the database is away, requests that need it fail with a 500 and background workers log a warning and try again on their next tick. Afterwards the realtime listener listens again and agent runners check for curator jobs and unanswered conversations that arrived in between. An agent runner also gives up its replica locks as soon as the connection holding them is lost, so two replicas never both believe they serve the same organization.

  The `postgres` driver moves from 3.4 to 4.4. `createDb` keeps version 3's parameter typing with `infer: true`. A project that also depends on `postgres` directly should move to `^4.4.0` so only one copy is installed. `runScheduledTick` is exported next to `withSchedulerLock` for timer callbacks: it logs a failed tick instead of rejecting.

### Patch Changes

- f4ceaa9: Stop brief AI-provider and mail-server hiccups from emailing org owners, and retry background AI jobs that hit one.

  **Background jobs.** A job whose AI call failed was parked until some other AI call for the same org succeeded, which could take days in a quiet org.

  - An outage (HTTP 408, 500, 502, 503, 504, 529) or a rate limit now retries on a timer: after 2–4 minutes at first, doubling up to 30–60 minutes, eight times. After that the job waits for the provider to recover, as before, and is given up after twelve such failures in total. None of this spends the job's own attempts. Migration `0152_curator_provider_failures` adds the counter.
  - A retry that came due while the runner was restarting is picked up within about 30 seconds.
  - Recovery no longer fails when parked jobs share a dedupe key. Putting two back in the queue broke the unique index and rolled the recovery back, which also left the alert open. The newest copy now runs and the others are marked `dead`.

  **AI calls.** A 502, 503 or 504 is retried up to twice within the call, but only during the call's first minute, so a slow timeout cannot outlast the job's lease.

  **Alerts.**

  - Those HTTP statuses have their own error code, `provider_unavailable` (previously `provider_other`).
  - An outage or rate limit opens an `llm_provider` alert only when calls are still failing five minutes after the first failure, with no success in between. A rejected key, a wrong model or a blocked region still alerts on the first failure.
  - A rejected mailbox login opens a `channel_inbound` alert on the third in a row, about three minutes in, instead of the first. Five in a row still deactivate the channel.

- Updated dependencies [83bda9c]
  - @getmunin/types@5.66.0

## 5.65.0

### Patch Changes

- Updated dependencies [2c9317e]
- Updated dependencies [ba1d85a]
- Updated dependencies [1e1c9e1]
  - @getmunin/types@5.65.0

## 5.64.0

### Patch Changes

- @getmunin/types@5.64.0

## 5.63.0

### Minor Changes

- 4d4105d: Push notifications for the Munin iOS and Android apps. A signed-in owner or admin registers a phone with `POST /v1/push/devices`, choosing which kinds to receive: a conversation that needs a person, a customer message in a conversation they handle, a conversation assigned to them, and proposals waiting for approval.

  - The notification says which organization and conversation number it concerns. It never carries a customer's name or message, because it passes through Apple or Google.
  - Conversation notifications go to the person who handles the conversation, or to every admin when nobody does. People are not notified about what they did themselves.
  - Proposals are gathered into one notification, at most one every half hour per phone.
  - The two device routes accept the app's MCP token through the new `@AdmitMcpToken()` marker. Every other `/v1` route still rejects it.
  - Set `MUNIN_APNS_TEAM_ID`, `MUNIN_APNS_KEY_ID` and `MUNIN_APNS_PRIVATE_KEY` to turn it on for iPhones, and `MUNIN_FCM_PROJECT_ID`, `MUNIN_FCM_CLIENT_EMAIL` and `MUNIN_FCM_PRIVATE_KEY` for Android phones. Nothing is queued or sent to a platform without its key.

- a976e66: Approval cards in Microsoft Teams. CRM merge proposals, outreach and journey drafts, KB curation candidates, social post drafts and CMS drafts now post as Adaptive Cards with approve and dismiss buttons. The buttons decide the item as the teammate who clicked, through the same executor Slack uses, so the fingerprint, voice/SMS and linked-account rules match. A card updates in place when its item is revised or decided, wherever that happens, and then names who decided it.

  `teams_set_routing` and the dashboard Teams card accept a new `approvals` route purpose. Cards go to that channel, then to the escalations channel, then to the default one. Cards are not yet grouped under campaign, post-set or translation parents, and content announcements are still Slack-only.

  Migration `0151_teams_approval_cards` adds `teams_deliveries.subject_key`, so approval deliveries queue in order per item the way conversation deliveries queue per conversation. It also adds `teams_notification_links`, which records where each card was posted.

  The approval event list (`APPROVAL_EVENT_TYPES`) and `subjectTypeOf` move to `operator-bridge/bridge-approvals.ts`. `slack.constants.ts` still re-exports both.

- a5724ff: Three Teams bridge features that Slack already had:
  - **Escalation mentions.** The escalations route can @mention chosen people on every handover alert. `teams_set_routing` takes `mentionAadObjectIds`, and each id must belong to someone in the channel's team. Migration `0150_teams_route_mentions` adds `teams_channel_routes.mentions`, which holds each person's member id and display name.
  - **`!assign` from a thread.** `!assign me` or `!assign @Name` assigns the conversation, as long as the named teammate is linked to a Munin member. A bare `!assign`, or one that only mentions the bot, gets a private usage hint instead of being filed as an internal note.
  - **Private notices.** The notices the bot sends a single operator now go out as a Teams targeted message, visible only to that person. If Teams refuses the targeted message, the bot falls back to the earlier @mention in the thread.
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

### Patch Changes

- Updated dependencies [c47ee86]
  - @getmunin/types@5.63.0

## 5.62.0

### Minor Changes

- 3d6459c: Background jobs now account for the tokens their failed attempts used. A skill pass that fails partway through reports the tokens it had already spent, the runner sends them with the failure, and `POST /v1/curator/jobs/:id/fail` accepts an optional `totalTokens`. A new `curator_jobs.spent_tokens` column adds up every attempt, failed and successful, while `last_total_tokens` keeps meaning the successful attempt. The migration backfills `spent_tokens` from `last_total_tokens`.

  The AI-tokens usage page ranks jobs by `spent_tokens`, so a job that failed before succeeding, or never succeeded, shows its full cost instead of leaving it under "Not attributed".

### Patch Changes

- @getmunin/types@5.62.0

## 5.61.1

### Patch Changes

- @getmunin/types@5.61.1

## 5.61.0

### Patch Changes

- @getmunin/types@5.61.0

## 5.60.0

### Patch Changes

- @getmunin/types@5.60.0

## 5.59.0

### Patch Changes

- @getmunin/types@5.59.0

## 5.58.0

### Patch Changes

- bdcee7f: Adds a read-only **Contacts** tab to the admin console, for owners and admins, placed before Content.

  - **Directory**: every contact with search across name, email, phone, title and company, filters for segment, reachability, whose turn it is and company, and sorting by last updated, last contacted or name. Merged duplicates are hidden. Each row shows who is waiting and any reachability problem.
  - **Profile**: what we know about the person. Status pills for reachability (can be contacted, missing consent, unsubscribed, do not contact, email bouncing) and for whose turn it is, the next move, key figures, the AI summary, drafts waiting for approval, company and colleagues, journeys, deals, segments, consent and custom fields. A pending merge proposal shows as a notice, and opening a merged duplicate points to the contact that was kept.
  - **Timeline**: fourteen kinds of activity grouped by day, filtered on the server by who acted (the contact, the team or the system), keyset-paged.
  - **Orders and bookings**: read live from the org's commerce and bookings connections, five per connection, with a failing connection kept to its own group. Nothing is stored, and a caller without `commerce:read` or `bookings:read` never sees that domain.
  - **Links between surfaces**: contact names link to the profile from Conversations, Review and Journeys. The conversation header offers the contact profile, or "Add as contact" when the sender is not in the CRM. A profile's "All conversations" opens Conversations filtered to that person.

  The list, the open profile and its timeline update live when an agent changes the contact, logs activity, proposes a merge or a conversation moves.

  Backed by new `/v1` routes, each a thin wrapper over a service method: `GET /v1/crm/contacts`, `/:id`, `/:id/timeline`, `/:id/records` and `POST /v1/crm/contacts/from-conversation`. `GET /v1/conversations` and `/v1/conversations/queue` take a `contactId` filter. A missing contact answers a 404 with a translatable code.

  Agents get a new read-only tool, `crm_get_contact_timeline`, with the `skill://crm/review-contact-history` skill, and `conv_get_conversation` now returns `crmContactId`. `crm_search_contacts` matches `%` and `_` literally instead of as wildcards.

  Migration `0146_contact_email_match_indexes` adds `lower(email)` indexes on `crm_contacts` and `conv_contacts` and a phone index on `conv_contacts` for matching conversations to contacts.

- @getmunin/types@5.58.0

## 5.57.0

### Patch Changes

- @getmunin/types@5.57.0

## 5.56.1

### Patch Changes

- @getmunin/types@5.56.1

## 5.56.0

### Patch Changes

- e954c5e: Bump dependencies to their latest minor and patch releases, including better-auth 1.7.28, NestJS 12.6, React 19.3, nodemailer 10.6 and mailparser 3.15. No major versions change. `@nestjs/common` is held at exactly 12.6.0 because 12.6.1 types `applyDecorators` with a return value that TypeScript rejects as a method or class decorator. Norwegian mobile numbers now display as `+47 999 99 999` instead of in pairs, following libphonenumber's updated metadata.
- Updated dependencies [e954c5e]
  - @getmunin/types@5.56.0

## 5.55.0

### Patch Changes

- @getmunin/types@5.55.0

## 5.54.2

### Patch Changes

- @getmunin/types@5.54.2

## 5.54.1

### Patch Changes

- @getmunin/types@5.54.1

## 5.54.0

### Patch Changes

- @getmunin/types@5.54.0

## 5.53.0

### Minor Changes

- 5b5c344: CRM companies can carry their legal identity: a registration country (ISO 3166 alpha-2) and the number the national business registry issued there. Numbers are normalized before they are stored (spaces, dots and dashes removed; Norway's `NO` prefix and `MVA` suffix, Sweden's VAT form and twelve-digit form, Denmark's and Finland's `DK`/`FI` prefixes stripped; short UK Companies House numbers zero-padded) and the check digit is verified for NO, SE, DK and FI. An org can hold each registration at most once, so creating a second company with the same country and number fails with `crm_company_registration_conflict` naming the company that already holds it. CRM export carries the registration, and import matches an existing company by registration before falling back to domain and name.

  Owner fields now have to name a member of the org. `createCompany` accepts an owner, and setting an owner on a contact (directly or through a merge proposal's recommended patch) that belongs to someone outside the org fails with `crm_invalid` instead of storing a foreign user id.

- ae0ae20: A take-over now holds a conversation until someone releases it, closes it or marks it spam, or another teammate takes it over. It used to lapse after 30 minutes: an operator would take over from Slack or the dashboard, ask the customer for photos, and when the customer answered an hour later the AI replied to them and paged for a handover nobody needed.

  `claims.expires_at` is now nullable (migration `0144_claims_held_until_released`), and null means "held until released". The dashboard's _Take over_ button, the Slack _Take over_ button and `POST /v1/conversations/:id/take-over` without `ttlMinutes` all create an open-ended hold. `ttlMinutes` still sets a timed claim. The implicit claim a user reply makes when nobody has taken over keeps its 30-minute window, now exported as `REPLY_CLAIM_TTL_MS`. Replying under a take-over no longer shortens the hold to that window.

  Type-level break: `expiresAt` on the claim DTOs (`GET /v1/conversations/:id`, the queue's `claim`, the take-over response), the `conversation.taken_over` webhook payload and `@getmunin/agent-runtime`'s `ConversationDetail.claim` is now `string | null`. Every reader of active claims goes through the new `claimIsActive()` predicate, so an open-ended hold counts in the inbox, roster, queue ordering and Slack status line.

### Patch Changes

- Updated dependencies [cf2d407]
  - @getmunin/types@5.53.0

## 5.52.1

### Patch Changes

- @getmunin/types@5.52.1

## 5.52.0

### Patch Changes

- @getmunin/types@5.52.0

## 5.51.0

### Patch Changes

- Updated dependencies [965df22]
  - @getmunin/types@5.51.0

## 5.50.0

### Patch Changes

- @getmunin/types@5.50.0

## 5.49.0

### Minor Changes

- ffdfdf2: Journey agent analytics and conversion: `journeys_get_agent_stats` (and `GET /v1/journeys/:id/agent-stats`) reports each agent step's runs, fallback rate, tokens, daily edge distribution and, for agent-drafted emails, edit and rejection rates; the report tab shows it. `journeys_simulate` now estimates agent runs, tokens and list-price cost. `entry.reentry: "concurrent"` starts one run per triggering event for event-triggered journeys without message steps. `journeys_create_from_campaign` converts an outreach campaign's first touch and sequence steps into a draft journey of agent-drafted emails.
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

- c07c18a: Journeys can now send email. A message step renders its subject and markdown or MJML body in the org's email template and files it as an outreach proposal of kind `journey`, so it appears in the review inbox labelled as a journey email. The run waits there: approval sends it and the journey continues; a dismissal ends that person's run; a withdrawal skips the step. Steps the publisher set to `auto` send without review and do not post a Slack approval card. The first email opens a conversation and later steps reply in the same thread, as HTML with a working unsubscribe link and List-Unsubscribe header.

  Every journey email passes the send rules at drafting, at approval and again at send time. Marketing email never goes to unsubscribed, do-not-contact or undeliverable addresses or to contacts without a recorded lawful basis; transactional email reaches unsubscribed contacts but never do-not-contact ones. Quiet hours and valid days follow the contact's time zone, a weekly cap counts journey, campaign and broadcast emails together, and marketing email waits while the contact is talking to the team and for a cool-down after their last message. When a contact replies, the run follows the step's `onReply` path, or holds until the conversation closes.

  A campaign run by a journey no longer accepts hand-filed first touches or follow-ups, its legacy follow-up sweep skips it, and journey proposals are left out of outreach exports.

- 9b266c6: Journey monitor: the journey worker checks every live journey every 15 minutes (`MUNIN_JOURNEYS_MONITOR_MS`) and pauses a step whose bounce, unsubscribe or failed-step rate goes above `settings.guardrails` (defaults 5%, 2% and 10%, once a step has 50 sends or runs within 7 days), or the whole journey when only the total breaches. A pause raises a `journeys` system alert and emits `journey.node.paused`; runs that reach a paused step wait there until someone resumes it. New tools `journeys_get_guardrails`, `journeys_pause_node` and `journeys_resume_node`, matching `/v1` routes, and a paused-step banner with a resume button on the journey page. Migration 0129 adds `journeys` to the `org_alerts` source check constraint.
- 6a2de58: Journey optimiser: a `split` can name a `control` path and a `sampleSize`; once the sample is full everyone goes to the control, and `journeys_get_split_results` reports goal conversion, lift and a two-proportion p-value per path with a winner when one significantly beats the control. `journeys_propose_change` opens a draft version of a live journey with its hypothesis, rationale and evidence, validates and dry-runs it, and never publishes; the dashboard marks such versions as proposed. A weekly curator sweep runs `skill://journeys/optimise-journey` only for orgs with a live journey that set `settings.optimiser: "weekly"`.
- b775772: Journeys can now run. A background worker moves each person through a live journey: event triggers enroll people within the late-event window, segment triggers enroll a segment's eligible contacts on a daily, weekly or one-off schedule, and `journeys_enroll` puts someone in by hand. Waits honour valid days and hours in the contact's time zone, `wait_for` continues on the awaited event or takes its timeout path, branches evaluate contact fields, tags, product events and segments, splits and holdouts use a stable per-person bucket, and CRM and webhook actions retry with back-off before following their on-fail rule.

  Every node visit is recorded once, so a repeated or crashed tick never acts twice; `journeys_get_trace` shows the full step log with the edge taken and why, and `journeys_list_enrollments` and `journeys_eject` manage who is in a journey. Goal events are tracked for everyone, holdout included, and can end the run. Events caused by a journey's own actions never enroll anyone, which keeps journeys from triggering themselves. Event sinks now receive the emitting actor and hop count. Email steps run once sending lands in the next release.

- 910e921: Journey SMS steps: a `message` node can use `channel: "sms"` and send from `settings.smsChannelId`, so one journey mixes email and text messages. SMS steps carry only a body (480 characters, `{{name|fallback}}`), never send automatically and are approved by a signed-in person; replies on the SMS thread follow the step's `onReply`. Outreach proposals gain an optional `channel_id` that overrides the campaign's channel, and the review inbox shows them as SMS. A reply now resumes from the step whose message landed in the replied thread.
- 8f3e2b5: Journey `approval` and `sub_journey` steps. An approval step holds the run until a signed-in person approves or rejects it on the journey page (`POST /v1/journey-approvals/:id/decide`; agents and API keys are refused), then follows `next`, `onReject` or `onTimeout`; `journeys_list_approvals` shows what is waiting. A sub-journey step enters the person into another live journey and, with `await: true`, continues on `onGoal` when that journey reached its goal. Validation refuses sub-journeys that loop back into the journey and the runtime stops nesting at three levels. Step runs are now stamped with clock time, so steps run in one transaction keep their order in the trace.
- ca5f1c7: Journey templates: six built-in starter journeys (inbound lead, trial onboarding, webinar, win-back, satisfaction after a conversation, sunset unengaged) in nb, sv and en, plus org-saved templates with `{{param:key}}` placeholders. New tools `journeys_list_templates`, `journeys_get_template`, `journeys_instantiate_template` and `journeys_save_as_template`, and the Architect skill `skill://journeys/draft-journey-from-brief` that turns a plain-language brief into a validated, simulated draft.
- f8732c6: Product events: your own backend can now send events such as `trial.started` or `teammate.invited` to `POST /v1/events`, authenticated with an admin API key that carries only the `analytics:write` scope. Each event names a contact, an external id, an email or a phone number; the event is stored once per event id, linked to the matching end user and CRM contact, and published as `analytics.product_event.recorded` to webhooks.

  CRM segments gain behaviour filters: `events` keeps contacts who did, or did not, trigger a named product event, optionally within the last N days and at least a given number of times. The new `analytics_list_product_event_names` tool lists the event names in use.

  Also fixed: deleting a segment that an outreach broadcast still uses now returns a conflict instead of a server error, and a contact matched by email from a conversation is now linked to that conversation's end user.

### Patch Changes

- f854002: Journey messages now go out through their own journey outbox instead of special cases spread through the outreach service.

  - `JourneyOutboxService` drafts journey messages, checks that the run is still live and the pinned email template is unchanged, applies the journey's send policy, and delivers by email, SMS, chat or call. It registers itself as the handler for `journey` proposals, so the outreach approve, schedule and send lifecycle no longer branches on journeys, and outreach never imports the journeys module (a test guards this).
  - The consent, suppression and deliverability check that six send paths repeated is now one `assertEligible` (marketing needs consent and no unsubscribe; transactional only respects do-not-contact; email also refuses addresses known to bounce).
  - A journey proposal's delivery settings (channel, format, template pin, send policy, auto-approval) move from the reviewer-facing `evidence` into a new `journey_delivery` column, validated on every send. A proposal whose settings can't be read is refused with `outreach_journey_invalid` instead of falling back to defaults, and a database check keeps the column set on journey proposals only. Proposals now also return `journeyEnrollmentId`, `journeyStepRunId` and `journeyDelivery`.
  - Migration `0140_proposal_journey_delivery` adds the column, copies existing settings out of `evidence` (filling the previous defaults where they were missing) and adds the check.

- 1ea7795: Journeys no longer need an outreach campaign to send through.

  - `journeys_create` with `senderChannelId` stores the journey's own email channel (`senderChannelId` on the journey) instead of creating a hidden campaign, and `journeys_update_sender` changes it, moving open emails along. A journey converted from a campaign keeps that link, and the campaign still stops proposing while the journey runs.
  - Journey proposals carry `journeyId` and no `campaignId`, and send from the journey's channel. The review inbox, decided feed and Slack approvals name the journey (`journey` on the proposal DTO).
  - Unsubscribe links in journey emails name the journey; `crm.contact.unsubscribed` carries `journeyId`, and the unsubscribe guardrail counts it against that journey. A stop decision is counted the same way.
  - Call outcomes from journey calls are extracted without a campaign.
  - A reply the journey hands to the team is answered in Conversations; outreach reply proposals stay for campaign threads.
  - Migration `0143_journey_proposals_without_campaign` adds `journeys.sender_channel_id` (filled from each journey's campaign) and `outreach_proposals.journey_id` (filled for existing journey proposals). It makes both campaign references nullable and adds a check that a proposal belongs to a campaign or, for journeys, to a journey. Proposals filed before this keep their campaign.

- 3af36fe: Journeys and outreach no longer step on each other. `journeys_create` and `journeys_instantiate_template` now take the email channel to send from (`senderChannelId`) instead of an outreach campaign: the journey creates its own campaign, without a segment and with outreach's own drafting turned off, and campaigns report the journey that sends through them as `journeyId`. While a journey exists, `outreach_update_campaign` only accepts a new name, extraction fields or another email channel (and the channel only while the journey is not live); anything else is refused with `outreach_journey_managed` instead of silently changing or breaking a running journey. Archiving a journey releases its campaign, so a converted campaign can be run by a new journey.

  Replies on a journey's threads belong to the journey. Outreach no longer auto-drafts a reply there, so a contact who answers a journey email can't end up with two replies in review. `outreach_propose_reply` is refused while the journey run is following the reply. When the step has no `onReply` path, the run waits as before and the conversation is now flagged for the team in Conversations.

- 853391a: Journey engine fixes from review: scheduled segment entry now pages through the whole segment and runs at the trigger's time of day, weekday and time zone; a failing inbox event is retried with backoff instead of being dropped; the event that enrolls someone, or one from before they entered, no longer counts as their goal or exit; holdout people and finished concurrent runs are not re-enrolled by the same trigger; enrolling an unknown contact is a 404; draft edits are serialised; a failing action rolls back to a savepoint so retries and onFail work; deal events carry the primary contact; product event names cannot use Munin's own event prefixes; `journeys_validate` is annotated as a write.
- 853391a: Journey messaging fixes from review: outreach import never recreates journey proposals; when a journey run ends or the contact replies, its open proposals are withdrawn, and a journey proposal can no longer be approved or sent once its run has ended; auto email steps pin their email template's content at publish (it is part of the publish fingerprint), and an auto email whose template changed since is held for review instead of sent; two open journey emails to the same person on one campaign no longer collide on a unique index; the publish dialog shows each auto step's subject, text, marketing or transactional class and author; quiet-while-talking also covers contacts with no end user; transactional journey emails keep a working unsubscribe link; a person's journey texts share one SMS thread per channel; a failing event emit no longer turns a completed unsubscribe into an error; bounces count by address when the notice did not thread.
- 853391a: Journey fixes from review of the closed loop: `outreach.outcome.recorded` fires only when the outcome is new, and a call step waits for the outcome of its own call; resuming a step or journey the monitor paused restarts its guardrail measurement instead of re-pausing on the same data; step runs record their version so moving runs or deleting old traces no longer distorts split samples and results, and retention keeps split steps; moving runs re-checks each run under a lock; an approval is decided once; `journeys_propose_change` refuses an invalid spec without opening a draft and serialises with other proposals; the LLM availability port comes from a small global module instead of making all of agent-host global, and runs in a savepoint; Slack journey labels stay inside the org; the Shopify webhook answers unknown and unsigned calls the same way and ignores unreadable dates.
- 18b266f: Journey runs recover from errors, races and pauses instead of spinning or sending at the wrong time.

  - **Step errors end the run.** Each step runs in its own savepoint, so a step that throws rolls back alone and the steps before it stay done. The run retries after 1, 5, 15 and 60 minutes and ends with `step_failed` after five errors in a row, where it used to retry every minute forever. Enrollments carry `stepErrors` and `lastError`; the trace shows the last error, and the guardrail monitor counts `step_failed` as a failed step.
  - **Scheduled segment entry pages by id.** Members that are skipped (at the concurrency cap, say) are passed over instead of selected again on every tick.
  - **Publishing is race-free.** Requesting and confirming a publish lock the journey and only write a version that is still unpublished with the reviewed spec and fingerprint; editing a draft no longer writes into a version published meanwhile.
  - **Pauses hold, never fail.** An approved journey message whose step or journey is paused is held and checked again every 15 minutes, where a paused journey used to fail it.
  - **Archiving ends runs.** Open runs of an archived journey end with `journey_archived`, their unsent messages are withdrawn and their approvals expire. Every run that ends now expires its pending approvals, closes its open steps (`cancelled`) and clears its current step.
  - **Replies are applied under a lock**, re-reading the run first, so a reply racing a step no longer moves an ended run, and the step it interrupts is closed.
  - `exit.idleDays` now measures time without progress: the deadline moves on every step.
  - A person journey waiting on a company journey now resumes when the company run ends (`journey.exited` carries `companyId` and `parentEnrollmentId`), and a sub-journey that fails to start no longer breaks the parent's step.
  - Trace retention drains in ordered batches and stops reselecting runs whose split records it keeps.
  - The journey event sink skips the inbox for orgs with no live or paused journey (`journeys_org_running()`, readable from end-user requests), and branch conditions read at most as many events per name as the rule counts.
  - Migration `0141_journey_runtime_hardening` adds `journey_enrollments.step_errors`, `journey_enrollments.last_error` and `journeys.entry_cursor`.

- 5331110: Org-wide send rules for marketing. A new Sending page under Settings, and `outreach_get_send_rules` / `outreach_configure_send_rules` (plus `GET`/`PUT /v1/outreach/send-rules`), set a default time zone, quiet hours, allowed weekdays, a weekly cap per contact and a pause after a contact last wrote to the team. They are the floor for every marketing send: campaign first touches and follow-ups, broadcasts and journey messages. A journey's settings or a campaign's cadence rules can only make them stricter. A send that would break them is scheduled for the next allowed time in the contact's own time zone. A broadcast recipient in quiet hours or a cool-down is held back and sent later, and one already over the weekly cap is skipped with `frequency_cap`. Transactional messages and replies to a contact's own message are never held back by these rules. Nothing changes until an org sets the rules; the page and `outreach_get_send_rules` offer recommended values (20:00–08:00, 3 a week, 24 hours).

  The weekly cap now counts only marketing: transactional journey messages no longer use up a contact's allowance.

- e8a1b2f: Outreach campaigns no longer run follow-up sequences; a sequence is a journey.

  - `outreach_propose_followup`, `outreach_list_due_followups`, the daily follow-up drafting job (`MUNIN_CURATOR_OUTREACH_FOLLOWUP_CRON`) and `skill://outreach/draft-followup-email` are removed.
  - `outreach_create_campaign` and `outreach_update_campaign` no longer take `sequenceSteps`, and the service refuses new steps with `outreach_sequences_retired`. Clearing them is still accepted.
  - Campaigns keep the `sequenceSteps` they had, read-only, so `journeys_create_from_campaign` can still convert them; an import carries them over with a warning.
  - A follow-up drafted before this can still be approved, revised or dismissed, and is still refused once the prospect has replied.
  - Migration `0142_retire_campaign_sequences` closes queued runs of the retired skill and opens one alert for each enabled campaign that still lists follow-up steps and isn't run by a journey, saying its follow-ups stopped.

- Updated dependencies [1ea7795]
- Updated dependencies [ffdfdf2]
- Updated dependencies [e9e172b]
- Updated dependencies [0510ace]
- Updated dependencies [0dad486]
- Updated dependencies [ea4a2c8]
- Updated dependencies [7fcea45]
- Updated dependencies [109a97f]
- Updated dependencies [9bb0e17]
- Updated dependencies [8d5a43c]
- Updated dependencies [69e88f8]
- Updated dependencies [9b266c6]
- Updated dependencies [7714bc9]
- Updated dependencies [6a2de58]
- Updated dependencies [b775772]
- Updated dependencies [82430d1]
- Updated dependencies [e32a230]
- Updated dependencies [910e921]
- Updated dependencies [8f3e2b5]
- Updated dependencies [1abd29e]
- Updated dependencies [f8732c6]
- Updated dependencies [e8a1b2f]
  - @getmunin/types@5.49.0

## 5.48.4

### Patch Changes

- @getmunin/types@5.48.4

## 5.48.3

### Patch Changes

- 2143742: Upgrade dependencies with published security advisories, including `better-auth` and `@better-auth/oauth-provider` to 1.7.14 (an OAuth state value accepted as a magic-link token, and the OAuth Proxy accepting sign-in state as a provider profile, both allowing sign-in as another user), `@modelcontextprotocol/node` to 2.1.1 (unbounded request bodies and JSON-RPC batches on the HTTP transport), `undici` 7.30.1 and 6.29.1, `nodemailer` 10.2.1, `multer` 2.5.0, `body-parser` 2.4.0, `qs`, `fast-uri` and `postcss-selector-parser`.

  better-auth 1.7.3 reverted the 1.7.0 account identity change: accounts are keyed by `(provider_id, account_id)` again and `issuer` is no longer written. Migration `0121_better_auth_account_provider_key` makes `accounts.issuer` nullable, drops the `(issuer, account_id)` unique index and restores the `(provider_id, account_id)` one. Google sign-ins on 1.7.1–1.7.2 were looked up under `https://accounts.google.com` while existing rows had been backfilled as `local:oauth:google`, so a returning Google user could end up with two linked rows for the same account; the migration keeps the most recently updated one. If a provider account is linked to two different users it stops instead and applies nothing. **Apply migrations before or together with this release** — on 1.7.14 without it, every sign-up and account link fails on the `NOT NULL` column. The column is kept so existing rows still carry their issuer if a deploy rolls back.

- @getmunin/types@5.48.3

## 5.48.2

### Patch Changes

- Updated dependencies [b7c5291]
  - @getmunin/types@5.48.2

## 5.48.1

### Patch Changes

- @getmunin/types@5.48.1

## 5.48.0

### Patch Changes

- Updated dependencies [e676699]
  - @getmunin/types@5.48.0

## 5.47.0

### Minor Changes

- e29ed5c: Stop returning raw internal errors from MCP tools, and take the at-rest encryption key out of SQL parameters.

  A tool that failed on a database or runtime error used to hand the caller the error's own message. For a failed query that message is drizzle's `Failed query: … params: …`, so the SQL and every bound parameter reached the calling agent (end-user agents included), the audit log, stored job and delivery errors, and the server log. Until now the at-rest encryption key was itself a bound parameter: every request transaction ran `set_config('app.crypt_key', $1, true)`.

  **The encryption key travels once per connection, never with a query**

  - `createDb` sends `MUNIN_ENCRYPTION_KEY` as the `app.crypt_key` startup parameter when it opens each pooled connection. It reads the key when the pool is created, or takes it from the new `encryptionKey` option. `current_setting('app.crypt_key')` works for the whole session, including for the non-superuser `munin_app` role, and survives `RESET ALL` and `DISCARD ALL`.
  - The per-transaction `set_config('app.crypt_key', …)` is gone from the tenancy interceptor, the agent-host service context and every decrypt/encrypt helper. No statement carries the key any more, so it cannot appear in a failed query's text, its parameters or `pg_stat_activity`.
  - `setEncryptionKeySql` is removed from `@getmunin/core`. A pool created through `createDb` already has the key, so drop any call to it. Code that opens its own `postgres` client needs to pass `app.crypt_key` as a connection parameter.
  - Set `MUNIN_ENCRYPTION_KEY` before the database pool is created. Changing it now takes a process restart, since existing connections keep the key they opened with.
  - A pooler that multiplexes transactions across server connections (PgBouncer in transaction mode) does not forward custom startup parameters, and it already did not forward `app.bypass_rls`. Connect the backend to Postgres directly, or use session pooling.

  **Internal errors stay on the server**

  - MCP tools now return `internal_error: … quote ref <correlationId>` for database errors, socket errors, built-in runtime errors (`TypeError`, `RangeError`, …), thrown non-errors, and any message that embeds a failed query. The audit row records `internal_error[<ErrorClass>:<SQLSTATE>] ref <correlationId>`. The full error is logged on the server under the same ref and passed to the error reporter with a `ref` field.
  - Deliberate errors keep their message unchanged, so agents still get the `<code>: …` prefix they act on. That covers Nest `HttpException`s, the modules' own error classes, and plain `Error`s thrown with a coded message. Rate-limit and quota failures follow the same rule.
  - `/v1` audit rows use the same rule.
  - Stored error text has `params: …` replaced with `params: [redacted]` before it is written. That covers `audit_log.error`, `curator_jobs.last_error`, outreach `failure_reason`, social post and account `last_error`, alert details, and alert-notification and widget-fallback errors. Channel test results returned to admins are redacted the same way.
  - `createApp` installs a console logger that redacts `params: …` in logged messages and stacks and keeps the SQL text; pass your own `logger` to opt out. The direct `console.*` calls in core, backend-core, mcp-toolkit and the agent runtime now log through `describeError`, which redacts. A test fails the build if one logs a raw error object or `err.message` again.
  - `@getmunin/core` exports `isInternalError`, `internalErrorKind`, `auditErrorText`, `errorMessage`, `errorClassName`, `sqlStateOf`, `redactQueryParams`, `redactQueryParamsDeep` and `redactLogValue`. It also has a dependency-free `@getmunin/core/errors` entry point for code that loads before the rest of the app, such as an error-reporter init.

- 9e80684: Outreach can now send one approved email to a whole CRM segment — a broadcast — with an unsubscribe link and one-click unsubscribe headers on every message.

  A broadcast is drafted by an agent or a teammate and sent only after a signed-in person approves it; agents and API keys cannot approve one. While it is pending, the broadcast reports its audience live: how many contacts in the segment will receive it, and how many are excluded because they unsubscribed, are marked do-not-contact, have no recorded lawful basis, have no usable email address, bounced before, or share an address with another contact. It also carries the email rendered for a sample recipient through the chosen email template (or the org default, or a plain built-in layout), and a `contentFingerprint`. Approval is bound to that fingerprint, which covers the rendered email and the audience size, so a broadcast whose content, template or audience changed after it was reviewed is refused with `outreach_broadcast_changed` instead of being sent.

  Approving freezes the recipient list and the rendered email. A background worker then sends at a throttled rate — `MUNIN_OUTREACH_BROADCAST_MAX_PER_MINUTE` per channel (default 60), plus an optional per-broadcast hourly cap — starting at the scheduled time. Just before each email goes out it re-checks that person, and skips anyone who unsubscribed, was blocked, lost their lawful basis or became undeliverable since approval. Failed sends are retried up to three times; a send interrupted mid-batch is marked failed rather than repeated, so nobody gets the message twice. `MUNIN_OUTREACH_BROADCAST_MAX_AUDIENCE` (default 50,000) caps a single broadcast, and `MUNIN_OUTREACH_BROADCAST_WORKER_DISABLED` turns the worker off.

  Recipients who don't reply never appear in the inbox. A reply — matched by its `In-Reply-To`/`References` headers, or by a plus-addressed reply address when `MUNIN_EMAIL_REPLY_DOMAIN` is set — opens a conversation linked to the broadcast (`conv_conversations.outreach_broadcast_id`), with the broadcast the person received placed at the top, dated when it was sent. Auto-replies and bounces don't count as replies, and a copy of the broadcast that loops back into the org's own inbox is ignored.

  New admin tools, with matching endpoints under `/v1/outreach/broadcasts`: `outreach_create_broadcast`, `outreach_update_broadcast`, `outreach_get_broadcast`, `outreach_list_broadcasts`, `outreach_list_broadcast_recipients`, `outreach_send_broadcast_test` (to members of the organization only), `outreach_approve_broadcast` (callable only from the Munin panel by MCP Apps hosts), `outreach_dismiss_broadcast` and `outreach_cancel_broadcast`. Broadcasts report `counts` of queued, sent, skipped, failed, replied, unsubscribed and bounced recipients. New webhook events: `outreach.broadcast.created`, `.approved`, `.started`, `.dismissed`, `.canceled` and `.completed`.

  In the dashboard, pending broadcasts appear in the Review queue next to proposals and drafts. The review pane shows who the broadcast reaches and why others are excluded, the email exactly as the first recipient will see it (desktop, mobile and plain-text views, rendered in a sandboxed frame with scripts disabled), a choice of when sending starts, and a "Send me a test" button. If the broadcast changed after the pane was opened, approving is refused and the pane offers the latest version. Once approved, a broadcast waits in the Scheduled tab — with when it starts, how many people it goes to and the email as it will go out — until the worker starts sending. Calling it off there sends nothing and puts it back in the review queue with the reason attached: its frozen recipient list is dropped, and it can be edited and must be approved again, the same as a scheduled outreach email. From then on it is in the Decided tab, which shows a delivery bar (sent, waiting, skipped, failed out of the approved audience), replies, unsubscribes and bounces as a share of what was sent, when it started and finished, and the email as it went out; the numbers refresh while it is still sending, and it can be stopped from there: everyone not yet sent to is skipped, and what already went out stays sent. Per-recipient delivery status is available to agents through `outreach_list_broadcast_recipients`; there is no separate broadcasts page. In MCP Apps hosts, `outreach_get_broadcast` opens the Munin panel with the same preview and approve/dismiss buttons.

  Unsubscribing from a broadcast link is attributed to that broadcast. Email templates that a broadcast uses can no longer be deleted out from under it. New skills: `skill://outreach/send-broadcast` and `skill://outreach/draft-changelog-broadcast`.

  Migration `0119_outreach_broadcasts` adds `outreach_broadcasts` and `outreach_broadcast_recipients`, with tenant isolation policies, and the nullable `conv_conversations.outreach_broadcast_id` column.

- 9e80684: Organizations can now keep branded email templates for outreach, written in MJML.

  A template is a complete MJML document holding the org's layout: logo, colours, fonts, and a footer with the organization's name and the unsubscribe link. Each message's content goes in at one marked spot. Templates are stored per organization in the new `outreach_email_templates` table (migration `0118_outreach_email_templates`), and one of them can be the org default. They are compiled with MJML 5 into the table-based, inline-styled HTML that Outlook, Gmail and Apple Mail render consistently.

  New admin tools, with matching endpoints under `/v1/outreach/email-templates`:

  - `outreach_create_email_template`, `outreach_update_email_template`, `outreach_get_email_template`, `outreach_list_email_templates` and `outreach_delete_email_template` manage templates. Names are unique per org, and marking a template as default clears the previous one.
  - `outreach_preview_email_template` renders sample content through a saved template, through unsaved MJML, or through the org default. It sends nothing and returns the final HTML, a plain-text part, the size in bytes, and warnings.

  Templates use a fixed set of placeholders: `{{content}}` (required, exactly once, where sections may go), `{{unsubscribe_url}}` (required, in an `href`), and optionally `{{subject}}`, `{{preheader}}`, `{{org_name}}` and `{{name}}` / `{{name|fallback}}`. Unknown placeholders are refused. Content comes as markdown, which the template styles as one text section, or as an MJML fragment of sections for richer layouts such as release cards. Values are HTML-escaped when they are filled in.

  Validation runs MJML in strict mode and reports the template or content line an error is on, without exposing server paths. Templates and MJML content that contain scripts, iframes, forms and other form controls, `<base>`, `<meta>`, `<link>`, inline event handlers, `javascript:`, `vbscript:` or `data:` URLs, CSS `@import` or `expression()`, or `<mj-include>` are refused. File includes are switched off. Warnings flag images without alt text, and HTML above 90KB, since Gmail clips messages above 102KB and the cut hides the unsubscribe footer.

  A new skill, `skill://outreach/design-email-template`, walks an agent through collecting the brand, drafting the MJML, previewing it with both content formats, and saving it.

  Nothing is sent through a template yet. This lays the groundwork for sending one approved message to a whole segment.

- 36a0190: Keep chat-widget conversations that no one wrote in out of the inbox and out of Slack. Opening the widget starts a conversation and the agent greets straight away, so every visitor who closed the panel without asking anything used to leave an open conversation in the inbox, a Slack thread, and a "resolved" reply in that thread when auto-close reached it two days later.

  A new `conv_conversations.unengaged` flag marks a conversation the widget opened. It clears on the first visitor message, when a voice call starts in the widget, or when a teammate writes in the conversation. While it is set:

  - the conversation is left out of `conv_list_conversations`, the inbox queue and its counts, the usage tile, the first-run setup state and the identity profile's conversation count;
  - the Slack bridge records its deliveries but holds them back. They are released when the flag clears, so the thread then appears with the full history, greeting included, in the original order;
  - auto-close skips it.

  A new hourly sweep deletes unengaged conversations after 24 hours without activity. It skips any conversation that still has attachment rows; the attachment GC removes those uploads first, and a later sweep deletes the conversation. A visitor who comes back to a swept session gets a new conversation when they write. Configure it with `MUNIN_CONV_UNENGAGED_CLEANUP_CRON` (`off` disables it) and `MUNIN_CONV_UNENGAGED_IDLE_HOURS`. The sweep shares `MUNIN_CONV_AUTO_CLOSE_DISABLED` with auto-close.

  Migration `0120_conv_unengaged_conversations` adds the column and a partial index. It also flags existing widget-opened conversations that hold no visitor or teammate message, so the first sweep clears the backlog. Slack threads already posted for those conversations stay in Slack.

### Patch Changes

- Updated dependencies [9e80684]
  - @getmunin/types@5.47.0

## 5.46.0

### Minor Changes

- 51ea7c0: Whether Munin answers customers on its own is now a choice the organization makes when it sets up a channel, not something a default decides for it.

  Every channel that receives messages now needs a reply mode when it is created. That means a chat widget, an SMS number, and an email channel with inbound. The modes are `auto` (the agent answers directly), `draft_only` (the agent drafts each reply for a teammate to approve and send) and `off`. There is no default. `conv_create_widget_channel` requires `defaultAgentMode`. `conv_configure_email_channel` requires it on a create with `config.inbound`, and on the update that adds inbound to an outbound-only channel. `conv_configure_voice_sms_channel` requires it when it creates an SMS channel. Leaving it out is refused with `conv_agent_mode_required`. The dashboard's create dialogs start with no mode selected and won't save until one is picked.

  Chat widgets now have a reply mode at all. Before this change, widget conversations always opened in `auto`, whatever the channel row said. `conv_update_widget_channel` and the widget's edit dialog can now change the mode, and new widget conversations open in it. Existing widget channels keep `auto`.

  New conversation topics no longer force drafts. Topics created by the tagging pass used to start in `draft_only`, which silently overrode a channel set to `auto` as soon as a conversation was tagged. New topics now inherit their channel's mode. A topic override is an exception an operator sets on purpose, for example to keep complaints or privacy requests in review. Existing topics keep whatever mode they already have; nothing is backfilled.

- db1ef83: The inbox now translates a conversation's subject along with its messages.

  A teammate whose dashboard language differs from the customer's already got the messages translated, but the title above them stayed in the customer's language — in the conversation header and in every inbox row. The subject now rides along in the same translation pass: `pendingTranslations` returns it next to the pending messages, the translator returns it under its own id in the same model call, and `saveTranslations` accepts `subject: { source, body }`. The header shows the translation (the existing "show original" toggle switches it back), and `GET /v1/conversations/queue?translateTo=<locale>` adds a `translatedSubject` to each row that has one, so the list reads in the viewer's language too once a conversation has been opened in it.

  Translations live in a new staff-only `conv_subject_translations` table (migration `0116`), one row per conversation and target language. Each row records the subject it was made from and only applies while the conversation still carries that subject, so a retitled conversation is translated afresh instead of showing a translation of its old title. Rewriting a subject during a redaction backfill deletes its translations, as rewriting a message body already did.

  A subject-only translation pass never sets the customer's language from the title alone; that still comes from their messages.

### Patch Changes

- Updated dependencies [51ea7c0]
  - @getmunin/types@5.46.0

## 5.45.0

### Patch Changes

- c450995: Take a table booking from a guest whose email isn't verified, such as an anonymous chat visitor or a phone caller.

  `bookings_create_my_booking` used to refuse any session without a verified email, so phone callers and anonymous widget visitors could never book. Creating a booking reveals nothing about anyone, so such a session may now book under an email the guest gives in `email`. On a call, the phone defaults to the caller's number.

  - **Limited reach.** The tool returns only the booking it just made, never another booking filed under that address.
  - **Up to 3 such bookings per conversation**, refused with `bookings_limit` after that.
  - **Same-conversation changes only.** `bookings_update_my_booking` and `bookings_cancel_my_booking` work on those bookings within the same conversation, after confirming with the vendor that each booking is still filed under the email it was made with. Every other booking still needs a verified email, so a guest session cannot look up, change or cancel anything it didn't make.
  - **Verified sessions are unchanged**, except that passing a different `email` is now refused instead of ignored.
  - **Forgery checks still apply.** A session whose email fails the DMARC or forwarded-sender check is still refused, rather than treated as a guest.

  Bookings made this way are recorded in a new `bookings_guest_bookings` table (migration `0115_bookings_guest_bookings`). Its RLS policy lets an end user see only rows on their own conversations.

- 5260afc: Trust an end user's email for personal lookups only when its source is known.

  Self-service store-order, booking and own-contact lookups used to refuse an email only when it was marked as typed by a visitor (or the session was anonymous). Any email written by a path that forgot to mark itself was trusted by default. The check is now an allow-list on `end_users.metadata.emailSource`:

  - `org-attested`: a delegated-token mint with `email`, a signed widget email, a signed analytics `identify` email, or `/v1/end-users`.
  - `channel`: the sender of an inbound email or channel webhook.
  - `legacy`: an email that predates this change. Migration `0114_end_user_email_source_backfill` stamps it, so no existing lookup changes outcome.

  Anything else, including no source at all, is treated as self-reported. Every path that writes an email now stamps its source. The three org-attested paths share one rule for a conflict: an email held only by a self-reported end user is taken back from it rather than blocking the owner.

  Signed analytics `identify` no longer adopts an anonymous widget identity just because the visitor typed the same address. It takes the address back and keeps the customer's identity separate. External MCP identity assertions report an email from an unknown source as `self_reported`.

- @getmunin/types@5.45.0

## 5.44.0

### Minor Changes

- 80f946a: Pin a channel to its own knowledge-base spaces and store connections, so an org that runs several sites can keep one site's answers out of another's conversations. `conv_set_channel_sources` (and `PUT /v1/conversations/channels/:id/sources`) takes `kbSpaceIds` and `connectionIds`; `conv_get_channel_sources` (and `GET` on the same path) reads them back. Each list replaces the current one, an omitted list is left as it is, and an empty list lifts that restriction.

  With KB spaces set, the support agent and voice tool calls in that channel's conversations can only search and read self-service documents in those spaces. The filter lives in the `kb_documents` and `kb_document_chunks` row-level security policies, keyed by an `app.kb_space_ids` setting the tenancy layer derives from the actor's conversation, so it holds for every KB read rather than only for search.

  With connections set (at most one commerce and one bookings connection per channel), commerce and bookings tools in that channel's conversations use the pinned connection without a `connectionId`, and refuse a call that names a different one. Search-console connections cannot be pinned. Deleting a pinned connection is refused with `connectors_connection_bound` until it is unpinned, so removing one store's connection can never silently send that channel's lookups to the store that remains.

  The Channels page sets the same bindings: every add and edit channel dialog has a **Knowledge** tab next to the channel settings, where the knowledge base is either all spaces or a ticked list, with a store and a bookings picker. Its label shows the current scope, and a bound channel's card lists its spaces and pinned connections. The email channel dialog is regrouped into sending (from name and address, SMTP, delivery options), receiving and agent replies: the SMTP settings collapse to a one-line summary when editing, and agent replies are a three-way switch. `GET /v1/conversations/channels/sources` returns every channel's bindings in one call for that page.

  Teammates, admin agents and delegated end-user tokens are not restricted, since none of them act inside a single channel's conversation. Vapi and Threll tool calls now carry the verified conversation id, which is what lets the bindings apply to voice.

  Migration `0113_conv_channel_sources` adds the `conv_channel_kb_spaces` and `conv_channel_connections` tables.

### Patch Changes

- Updated dependencies [80f946a]
  - @getmunin/types@5.44.0

## 5.43.0

### Patch Changes

- Updated dependencies [f336f40]
  - @getmunin/types@5.43.0

## 5.42.0

### Patch Changes

- @getmunin/types@5.42.0

## 5.41.0

### Minor Changes

- a58e120: Slack: several Munin orgs in one workspace can now route into the same Slack channel.

  - `slack_set_routing` no longer refuses a channel because another org already routes into it. `slack_conflict` now only means the channel is already one of this org's own routes. The response gains `sharedChannel`, true when another org also routes into the channel.
  - While a channel is shared, every top-level message the bot posts there opens with the org's name: thread parents, escalation alerts, approval cards and their group parents, and publish announcements. Thread replies stay unlabelled, and a channel only one org uses looks exactly as before. Updates follow the current routing, so a message gains or loses the label as other orgs join or leave the channel.
  - When the bot joins a channel in a workspace several orgs share, it now posts one routing prompt with a row of buttons per org instead of staying silent. Each org's owners and admins answer for their own org, answering one row leaves the others open, and orgs already routed into the channel are left out.
  - In a shared channel, the "not linked" notices for replies and button clicks name the org they refer to.
  - Migration `0112_slack_shared_channels` replaces the `(team_id, slack_channel_id)` unique index on `slack_channel_routes` with a unique index on `(integration_id, slack_channel_id)`, plus a plain index on `(team_id, slack_channel_id)`.
  - `skill://slack/connect-slack` documents channel sharing.

### Patch Changes

- @getmunin/types@5.41.0

## 5.40.0

### Patch Changes

- @getmunin/types@5.40.0

## 5.39.2

### Patch Changes

- Updated dependencies [481a40e]
  - @getmunin/types@5.39.2

## 5.39.1

### Patch Changes

- @getmunin/types@5.39.1

## 5.39.0

### Patch Changes

- Updated dependencies [f5b61a1]
  - @getmunin/types@5.39.0

## 5.38.1

### Patch Changes

- @getmunin/types@5.38.1

## 5.38.0

### Patch Changes

- Updated dependencies [55e57fe]
  - @getmunin/types@5.38.0

## 5.37.0

### Minor Changes

- 88301e6: Read a conversation in your own language. When a teammate opens a conversation, the inbox asks the agent to translate it into the dashboard's language. The thread then shows the translation, and a "Show original" toggle in the header switches back to the customer's own words.

  - Conversations carry `customerLanguage`: the language the customer writes in, as a short BCP 47 tag. The agent detects it the first time a teammate opens the conversation. Once it matches the dashboard language, no more translation is asked for.
  - New table `conv_message_translations`: one row per message and target language, staff-only under RLS (end-user audiences never see a row). A row is deleted with its message and whenever the message body is rewritten, so a redacted or signature-stripped body never keeps a stale translation.
  - `POST /v1/conversations/:id/request-translation` takes `targetLanguage`. It emits `conversation.translation_requested` only when public messages are missing a translation. `GET /v1/conversations/:id?translateTo=<tag>` adds a `translations` block to the detail.
  - For agent runtimes: `GET /v1/conversations/:id/pending-translations?targetLanguage=<tag>` lists what still needs translating. `POST /v1/conversations/:id/translations` saves the results and emits `conversation.translated`. The realtime client gains `onTranslationRequested`.
  - The in-process agent host translates with the fast model in one call per batch. Customer text is fenced as data. The call counts against the same token metering and generate gate as chat replies.
  - Only public messages from the customer, the agent and teammates are translated. Internal notes, drafts and system lines stay as written.

- 4c333bc: Let an organization upload a logo.

  Owners and admins can upload, replace and remove a logo from the Account settings page. The
  control plane gains `PUT /v1/orgs/me/logo` (the raw image as the request body, its type as
  `Content-Type`) and `DELETE /v1/orgs/me/logo`, and `GET /v1/orgs/me` now returns `logoUrl`, or
  `null` when no logo is set. PNG, JPEG, WebP and SVG are accepted up to 2 MB; the bytes must
  match the declared type, and a rejected upload answers `org_logo_unsupported_type` or
  `org_logo_too_large`, both translated in the dashboard. Replacing or removing a logo deletes the
  old object from asset storage.

  Logos are served anonymously from `GET /v1/public/orgs/:orgId/logo`, and `logoUrl` carries a
  version parameter so a replaced logo busts caches. They are never linked as raw storage URLs:
  SVG can carry script, which is why CMS assets refuse it, so the logo endpoint serves every
  format with a `sandbox` Content-Security-Policy and `nosniff`. A script inside an SVG logo
  therefore cannot run, even when the file is opened directly rather than through `<img>`.

  Migration `0110_org_logo` adds nullable `logo_storage_key`, `logo_mime` and `logo_updated_at`
  columns to `orgs`. The logo lives in real columns rather than in `settings`, because
  `PATCH /v1/orgs/me` replaces `settings` wholesale and would clobber it.

  Uploads whose declared `Content-Length` exceeds the cap on the signed local-storage endpoint are
  now answered with a 400 instead of having their connection reset.

### Patch Changes

- f4f514e: Stop an unstable mail server from flooding org owners with alert emails, and stop a short outage from switching an email channel off.

  An inbound poll failure used to open a `channel_inbound` alert straight away, and the next successful poll resolved it. A server that kept dropping out therefore opened a brand-new alert, and sent a brand-new email to every owner, on each failure that followed a success: up to one every two minutes. A server that stayed down instead reached five failures in about five minutes and auto-deactivated the channel, which then stayed off after the server came back.

  **Alerts and alert emails (every source).**

  - An alert that comes back within six hours of resolving now reopens the same row and keeps counting (`MUNIN_ALERT_REOPEN_WINDOW_MS`, `0` turns this off). `org_alert.opened` fires again for it with `reopened: true` in the payload so webhook receivers and the dashboard banner see it flip back to open, but no second email is sent. A reopened alert also has its acknowledgement cleared.
  - A new alert's owner email now waits for a grace period before its first send attempt. The worker already skipped alerts that had resolved by send time, so a blip that clears within the grace period emails nobody. The grace period is set per source in `NOTIFY_POLICY`, and sources without their own value use `MUNIN_ALERT_NOTIFY_GRACE_MS` (default ten minutes, `0` sends at once). `channel_inbound` uses `0`, because the poll worker already waits before opening a transient alert and a rejected login should reach the owner straight away.

  **Inbound polling.**

  - A poll adapter can classify a failure as `transient` or `permanent` through a new optional `classifyError` on its `poll` inbound mode. For IMAP, a rejected login or a server response of `AUTHENTICATIONFAILED`, `AUTHORIZATIONFAILED`, `EXPIRED` or `NONEXISTENT` is permanent. Everything else, including connection refusals, timeouts and DNS errors, is transient. An adapter that does not classify its errors gets transient.
  - Every failing channel now backs off: after the second failure in a row the gap doubles, up to 15 minutes. Editing or reactivating the channel clears the backoff.
  - A permanent failure alerts on the first failure and auto-deactivates the channel after five in a row, as before.
  - A transient failure never deactivates the channel, and opens an alert only once the channel has been failing for five minutes. With the backoff that is the poll seven minutes in, and the owner email goes out at that point. The first successful poll resolves the alert. A server that fails intermittently, with successful polls in between, never builds up five minutes of continuous failure and does not alert; mail is still collected on the polls that succeed.
  - The worker keeps its consecutive-failure count on `conv_inbound_state` instead of reading the alert's `occurrenceCount`, which now carries on across reopens. Migration `0109_conv_inbound_poll_backoff` adds `consecutive_failures`, `failing_since`, `last_failure_at` and `next_poll_at` to that table.
  - `channel_inbound` alerts carry `metadata.failureKind`. The channel card shows "retrying automatically" for a transient failure instead of counting down to a deactivation that won't happen.

- 6fbbe6f: Stop simultaneous scheduler ticks from deadlocking the database pool.

  `withSchedulerLock` holds a transaction for the advisory lock while the tick does its work through the same pool. When as many ticks fired at once as the pool had connections — typically when a host wakes from sleep and every interval is overdue — each tick held a connection and waited for another, and the pool stayed stuck for good. Every authenticated request then hung behind it.

  At most a third of the pool (at least one connection) now holds a scheduler lock at a time; a tick that finds every slot taken is skipped, just as it is when another replica holds the lock, and runs on its next interval. `@getmunin/db` exports `resolvePoolMax` so the cap follows `MUNIN_DB_POOL_MAX`.

- Updated dependencies [11d73ca]
- Updated dependencies [88301e6]
  - @getmunin/types@5.37.0

## 5.36.0

### Patch Changes

- @getmunin/types@5.36.0

## 5.35.0

### Patch Changes

- @getmunin/types@5.35.0

## 5.34.0

### Patch Changes

- f94f4e2: Slack: move a CMS locale card into its article's thread when the parent arrives late

  A translation group is a group of one until its second locale exists, and locales are written one `cms_create_entry` call at a time. So the bridge posted the first locale's card while `cmsGroupContext` still saw a single sibling, found no parent to thread under, and left it standing in the channel — the parent appeared underneath it seconds later and collected only the remaining locales. A four-locale article showed one stray headline plus a parent claiming four locales over three replies.

  Slack has no API for moving a message into a thread, so the card is reposted under the parent and the original deleted. Whether a card is threaded is now stored (`slack_notification_links.slack_thread_ts`) rather than inferred: rehoming runs on every parent lookup and skips cards already in the thread, which makes it idempotent and safe to retry after a failed delivery. The backfill marks existing cards created after their parent — the ones that were threaded all along — so only genuinely stranded cards are moved.

- @getmunin/types@5.34.0

## 5.33.0

### Minor Changes

- d8a22c3: Schema groundwork for publishing as a Facebook Page.

  `facebook` joins `linkedin` in the platform check constraints on `social_post_drafts`,
  `social_platform_apps` and `social_accounts`. Nothing writes it yet — the adapter and the
  connect flow follow — but a draft is filed before anything can be published, so the drafts
  table needed it too.

  `social_pending_grants` is new, and exists because a Facebook authorization does not
  resolve to an author the way a LinkedIn one does. LinkedIn hands back a token that is
  already a person, so the OAuth callback can write the account row on the spot. Facebook
  hands back a long-lived _user_ token, which is only a key to the list of Pages that person
  administers; which Page to post as is a human decision. So the callback parks the encrypted
  owner token here and the dashboard asks. The Page access token is fetched live when the
  choice is made, which is why no page credential is ever stored on this table. Rows live for
  minutes and are deleted the moment a Page is chosen.

  `social_accounts_org_platform_external_uq` becomes partial, applying only where
  `author_kind = 'member'`. It was added so two colleagues could not both attach the same
  LinkedIn profile and each believe they were posting as themselves. That reasoning holds for
  a personal profile and inverts for a company Page, where several admins posting as the Page
  is the normal arrangement — and the guarantee is unchanged for the case it was written for.

### Patch Changes

- @getmunin/types@5.33.0

## 5.32.0

### Patch Changes

- @getmunin/types@5.32.0

## 5.31.0

### Minor Changes

- dc54f0a: Social posts can carry a picture or a video, and can put their link in the first comment.

  LinkedIn's Posts API does not scrape URLs — the docs say so outright — so the bare link we
  appended to the commentary rendered as plain text with no card and no image. A picture has
  to be uploaded as an asset and referenced by the post, which is what this adds: at publish
  time Munin fetches the media, uploads it through the platform's own image or video API
  (video goes up in 4 MB parts, ETags collected and finalized), and posts it as the content
  of the post.

  Where the media comes from has two answers. A draft that names nothing gets the image the
  linked page advertises: Munin reads the page's Open Graph tags at publish time and attaches
  `og:image`, so an existing draft with a `linkUrl` starts going out with a picture without
  being re-filed. A draft that names `mediaUrl` gets exactly that file. The asymmetry is
  deliberate in failure too — media the draft asked for failing to fetch refuses the publish
  (`social_media_failed`, draft left pending), while a page's own image failing to fetch just
  publishes the post as text, because nobody asked for that particular picture.

  `linkPlacement: 'comment'` keeps the link out of the post body and publishes it as the
  first comment instead, with optional `linkCommentText` for the wording. The post is the
  part that matters, so a comment the platform refuses does not fail the publish: the draft
  is recorded as published with `commentError` explaining what came back. On LinkedIn the comment is tried on the versioned
  `/rest/socialActions` route first and falls back to unversioned `/v2` only when the
  versioned one answers with a product gate (403/404/426), so an organisation whose app
  carries the Community Management API uses the supported route and everyone else still gets
  their comment.

  Outbound fetches are guarded: http(s) only, DNS resolved and checked against private,
  loopback, link-local and carrier-NAT ranges on every redirect hop, per-kind size ceilings,
  and bounded redirects.

  - New: `social_set_post_draft_media`, `social_set_post_draft_link_placement`.
  - `social_create_post_draft` / `social_propose_post_set` take `mediaUrl`, `mediaKind`,
    `mediaAltText`, `linkPlacement`, `linkCommentText`.
  - `social_list_platforms` reports accepted media types and size ceilings.
  - The review queue previews the attached image or video and shows the comment the link
    will be posted as.
  - New skill `skill://social/attach-media-to-a-post` covers attaching a local file through
    the CMS.
  - A CMS asset a pending social draft points at can no longer be deleted. CMS gained an
    `AssetUsageRegistry` that modules outside it register with, so `cms_delete_asset` refuses
    with `cms_conflict` and `cms_list_asset_usage` now answers `{ entries, elsewhere }`
    instead of a bare array. The hold lifts as soon as the draft is decided — the platform
    has its own copy of the bytes by then.
  - Existing drafts keep `linkPlacement: 'body'`, so nothing changes for a post already
    filed.

### Patch Changes

- Updated dependencies [4bab452]
  - @getmunin/types@5.31.0

## 5.30.1

### Patch Changes

- @getmunin/types@5.30.1

## 5.30.0

### Patch Changes

- Updated dependencies [fa3e72e]
  - @getmunin/types@5.30.0

## 5.29.0

### Patch Changes

- @getmunin/types@5.29.0

## 5.28.0

### Minor Changes

- d948367: Detect national identity numbers on every inbound conversation message.

  All three ingest paths — email, the generic channel webhook, and the widget — now run inbound text through the detectors before the first write. Detection is unconditional; redaction is not. Until an org configures a policy nothing is rewritten, and the only visible effect is a `detectedNationalIds` summary on the message (kinds and counts, never values) plus a `data_protection` alert pointing at the setting.

  That ordering is deliberate. A destructive default that silently rewrites customer data on upgrade is not shippable, and a setting nobody finds helps nobody — so an org that receives these numbers is told so, and opts in on purpose.

  Detection also runs for detectors an org has _not_ enabled, which is how a Norwegian tenant discovers it is receiving Danish CPR numbers too.

  The redaction pass covers every persisted copy, not just the body: `bodyHtml`, the conversation subject, and the `preStripBody`, `signatureText`, `raw` and `quotedThread` entries in message metadata. Adds a `data_protection` alert source, which needs a check-constraint migration.

- bfc4369: Lead a social draft with its angle, and drop the suggested author.

  A set of variants is one post written several ways, so what a reviewer is choosing between is the _angle_. That already existed: `variantLabel` is specified as the angle the variant takes (`practitioner`, `contrarian`, `story`, `data`), and it becomes `utm_content` on the share link so later click figures say which angle earned the attention. It just wasn't visible anywhere a decision gets made — the dashboard showed it only in the decided feed, after the choice, and the Slack card buried it as a parenthetical serial number.

  So the angle now leads: the Slack card headline is the angle rather than the platform, the set parent lists the angles in the thread (you know what the choice is before expanding it), and the dashboard's pending pane shows it in the meta line.

  `suggestedUserId` is removed — column, tool inputs, DTO and card line. It named a person, conferred nothing, and was never read by the publish path, so the card naming it had to disclaim itself in the same breath ("suggested author: X · publishing posts it from your own account, not theirs"). A label that needs an immediate correction is the wrong label. Nothing replaces it: a draft carries no owner by design, because whose feed a post lands in is decided by who clicks publish, not by who filed it.

  `skill://social/route-a-post-to-a-person` is deleted with it. Stripped of the routing half it was four facts, and the curator job that actually files social drafts could never run it anyway — `TOOL_PREFIXES_BY_URI` does not grant that job `social_list_connected_accounts`, the tool the skill opens by calling. The surviving facts moved next to the operations they affect: the lapsed-LinkedIn-grant explanation (`canRefresh: false` is correct for the self-serve product, not a misconfiguration) and the never-ask-for-a-token rule now sit beside `social_reconnect_required` in `publish-a-reviewed-post`; "file the drafts even when nobody can publish yet" sits in `draft-companion-posts`, where that call is made. `social_list_connected_accounts` stays — it still answers whether anybody can publish at all.

- 011af1a: feat(social): connect a person's LinkedIn account so a reviewed draft has an author

  Adds `social_accounts` — one grant per person per platform — and
  `social_platform_apps`, the org's own OAuth client. A self-hoster cannot use
  Munin's LinkedIn client, so client id and secret are per-org rows rather than
  deployment environment variables, the same reasoning that put them on connector
  connections.

  The grant's refresh token is nullable, and that shapes the whole feature.
  LinkedIn issues a renewable grant only to approved Marketing Developer Platform
  partners; an organisation on the self-serve "Share on LinkedIn" product — the
  product that grants `w_member_social`, and the one most orgs will be on — gets a
  60-day access token and nothing to renew it with. So expiry is a normal event
  here rather than a fault:

  - A grant that carries a refresh token renews itself on use and nobody is told.
  - A grant that does not lapses on schedule. An hourly sweep raises a warning a
    week ahead and an error once it is out, and because the alert is scoped to the
    person who owns the account rather than the org, it reaches the one individual
    who can act on it and nobody else.

  Marking a lapsed grant unusable commits in its own transaction, separate from
  the error handed back to the caller — doing it inside the transaction you then
  throw out of rolls the marker back and leaves the account reporting healthy
  while failing every call.

  Two people in the same organisation cannot attach the same LinkedIn profile: the
  second attempt is refused with `social_account_taken` rather than silently
  re-pointing the first person's row.

  Nothing here publishes. The grant exists so that a draft already approved by a
  person has somewhere to go.

  Adds `social_list_connected_accounts` and `skill://social/route-a-post-to-a-person`
  so an agent can set `suggestedUserId` to someone who can actually publish, and
  says plainly what to do when nobody can.

- 5104064: feat(social): publish a reviewed draft to LinkedIn from the reviewer's own account

  Closes the gap the grant work left open. `w_member_social` was already being
  requested and the draft table already carried `external_post_id`, `permalink` and
  `last_error`, but nothing ever called LinkedIn: `approve` recorded
  `published_externally`, the statuses `published` and `failed` were unreachable, and
  the review pane told people to copy the text and post it by hand.

  `SocialOAuthAdapter` gains an optional `publish`, implemented for LinkedIn against
  `/rest/posts`. Optional rather than required for the same reason `SeoAdapter.submitUrls`
  is: a platform Munin can draft for but not post to is a real thing, and the service
  says so with `social_publish_unsupported` instead of faking it.

  **A post is published from the account of whoever clicks publish** — never from the
  draft's `suggestedUserId`, which stays a routing hint about who should pick the draft
  up and confers nothing. A service key has no person behind it and is refused outright
  with `social_publish_needs_person`, so an unattended agent cannot post under someone's
  name no matter what scopes it holds.

  Two ordering decisions, both the same lesson the grant work learned about markers and
  rollbacks:

  - The draft is locked with `SELECT … FOR UPDATE` across the platform call, so two
    reviewers clicking publish on the same draft cannot both post it.
  - Both outcomes are written inside that root transaction, which commits before the
    error is raised. A failure that marked the draft inside the request transaction and
    then threw would roll its own marker back; a success written there would lose the
    record of a post that is already public if anything later in the request failed.

  LinkedIn's commentary format reserves `\|{}@[]()<>#*_~`, so bodies are escaped before
  they are sent — including the tracked share URL, whose `utm_` parameters carry reserved
  underscores. The link is appended to the commentary rather than sent as an article,
  because an article needs a title Munin does not have.

  Adds `social:read` and `social:write` to `SUPPORTED_SCOPES`, which the social tools have
  declared since they were written but no OAuth client could actually be granted.

  Dashboard: the review pane's primary action becomes Publish (as the connected account's
  name) with mark-as-posted kept beside it for the manual route, and Settings →
  Integrations gains a Publishing accounts section — the org's LinkedIn app, the connect
  and reconnect flow, and the redirect URL to paste into the developer portal. Until now
  the expiry alert's "Reconnect account" link led to a page with nothing on it.

  Adds `skill://social/publish-a-reviewed-post`, and corrects
  `skill://social/route-a-post-to-a-person`, which told agents that nothing here publishes.

  Adds `social_accounts.client_secret_set_at` (migration 0103) so the dashboard can
  say when an org's OAuth client secret was stored without overstating it —
  `updated_at` also moves when only the client id is edited. A secret is now kept
  when a save omits it, so editing the client id no longer demands re-pasting a
  secret LinkedIn shows only once.

  The authorization callback carries the platform's own `error_description` back to
  the dashboard. Without it every failure read as "the connection could not be
  completed", including the one a real setup hits first: an app with Share on
  LinkedIn but not Sign In with LinkedIn using OpenID Connect, where LinkedIn
  answers `Scope "openid" is not authorized for your application`. Setup is now two
  screens — the work done in LinkedIn's portal, then the credentials pasted back —
  and names both products, since the first grants posting and the second grants the
  identity every post is authored by.

### Patch Changes

- a3881ba: Email the people who can act on an alert when one opens.

  An alert that only appears in the dashboard is only seen by someone already
  looking. Owners get mail for org-scoped faults; a member gets mail for a fault
  on their own account, because nobody else can clear that one for them. The
  two routes follow the same rule that governs visibility, so there is one
  notion of who an alert belongs to rather than two.

  `openAlert` runs inside the caller's request transaction, so sending from
  there would be external I/O inside a transaction — exactly what the event-sink
  rule forbids. An `EventSink` on `org_alert.opened` enqueues into a new
  `alert_notifications` table and a drain worker sends, the same shape as
  `slack_deliveries` and `webhook_deliveries`.

  The enqueue is idempotent by construction rather than by care.
  `org_alert.opened` is emitted only when a row is first inserted and never on an
  occurrence bump, so a fault that repeats two hundred times enqueues once; the
  unique key on `(alert_id, recipient_user_id)` is the backstop rather than the
  mechanism. The worker also re-reads the alert at send time and closes the
  notification silently if it has already resolved, so a fault that fixes itself
  inside one poll interval sends nothing.

  Because rows are only ever enqueued by the sink, a deploy does not mail anyone
  about alerts that were already open when it shipped — the queue starts empty
  and fills from the next alert onward.

  Not every alert is worth an inbox. `NOTIFY_POLICY` is keyed per source: the
  existing channel and provider sources notify on `error` only, `curator` never
  notifies, and `social` notifies from `warning` because an expiring credential
  needs a person before it becomes an outage. `MUNIN_ALERT_EMAILS_DISABLED`
  switches the whole path off; a per-member preference can follow if anyone
  wants one.

  The alert's own `title` and `detail` are composed in English by whichever
  service raised it, so only the email's chrome is localised. Translating the
  body properly means replacing `title` with a key plus parameters across every
  existing call site, which is unrelated work.

  Two things in `@getmunin/emails` are worth knowing. `pickLocale` returns
  `typeof en`, so `nb` is structurally checked against `en` and a missing or
  mistyped string fails the build — but TypeScript accepts a function that takes
  _fewer_ parameters than the one it is assigned to, so an `nb` string that
  silently drops an interpolation argument typechecks and then renders without
  the value. `locale parity` covers exactly that gap and nothing TypeScript
  already handles.

- 88588e0: Scope operational alerts to a single org member.

  Every alert source so far has been an org-level fault — a provider outage, a
  channel that stopped polling — where any owner can act. Integrations that
  authorise per person are not like that: when one member's credential expires,
  only that member can re-authorise it, and an alert addressed to the whole org
  is noise nobody else can clear.

  `org_alerts` gains a nullable `user_id`. NULL means org-scoped, which is what
  every existing row is and what every current writer still produces, so the
  column is additive and needs no backfill.

  Two database objects enforce this table's shape and neither is visible to
  `schema.ts`, so `drizzle-kit generate` could not have found them. The `source`
  CHECK constraint from 0034 has to learn `social` — adding the value to the
  `ALERT_SOURCES` union alone would have passed typecheck and failed at runtime.
  More importantly, the partial unique index `org_alerts_open_uniq` is what
  actually enforces one open alert per key, since `openAlert` does a
  find-then-insert that is racy without it; its key had to gain `user_id` or two
  members whose credentials expire under the same source and subject would
  collide on insert and one member's alert would be lost.

  Visibility is filtered in `AlertsService` against `actor.userId`, not in RLS.
  The tenancy GUCs carry an org and an end-user id, and an end user is a
  customer rather than an org member, so there is no member identity for a policy
  to key on. Tenant isolation remains RLS's boundary; `get` and
  `acknowledgeAlert` now also scope explicitly by org rather than leaning on the
  policy alone.

  An owner does not see another member's user-scoped alerts. They cannot act on
  one, so surfacing it only adds a row they have no way to clear. That holds
  while per-member integrations are peripheral; if a critical one lands, the
  exception is one predicate here rather than a redesign.

- 3c732fe: Add a `social` module: post drafts a person reviews before anything is published.

  An article earns nothing sitting on the site, and the step between publishing
  one and posting about it is manual, repetitive and usually skipped. This adds
  the reviewable unit that step needs. Munin drafts; a person decides; nothing
  leaves Munin on its own.

  The unit is a post draft, not a companion to an article. That ordering matters:
  the generic "store this text for social" tool and the three-or-four-variants
  flow are the same table and the same review path, so a draft written in a chat
  about nothing in particular behaves exactly like one written from a CMS entry.
  Building it the other way round produces a CMS-shaped API that never
  generalises. A one-off share is a set of one, which is why `set_id` is
  `NOT NULL` and there is no parent table to keep in step.

  `social` is deliberately **not** a `ConnectorDomain`. That union drives the
  self-service scope maps and the voice self-service gate, and a tool that posts
  under an employee's own name has no business being reachable from either. The
  platform descriptors live in the module instead.

  `SocialPlatformDescriptor` is separate from the publishing adapter that will
  come later, so the drafting skill can read real limits before anything can
  publish. The skill is instructed to call `social_list_platforms` and write to
  the limit it returns rather than to a remembered one — a skill with 3000
  characters baked in silently produces unusable drafts the day a shorter
  platform is added, and that failure would surface as bad copy rather than an
  error. LinkedIn does not charge a post for the characters its links cost, so
  `measureBody` subtracts inline link length before comparing against the limit;
  `linkCountsTowardBody` exists because that is not true everywhere.

  Links are tagged per variant. The stored `linkUrl` stays clean and the tracked
  URL is derived, so `utm_campaign` is the set and `utm_content` is the angle —
  which means the existing `analytics_list_traffic_sources` already answers which
  _angle_ earned the clicks, per person, without a new reporting path.

  Enum-shaped columns are guarded by CHECK constraints in the migration rather
  than in `schema.ts`, matching `org_alerts`. Drizzle cannot see those, so adding
  a platform or a status in TypeScript means editing a migration too. That
  asymmetry is a real cost and worth knowing about; the benefit is that the
  database rejects a bad value instead of storing it.

  End-user sessions are excluded from `social_post_drafts` in RLS even when the
  org matches. What an organisation is about to say about itself is not something
  its customers' delegated tokens should be able to read.

- 9ef22f0: Social post drafts become the sixth review-queue kind.

  Drafts already existed and a person already had to decide them — but the only way
  to see one was to ask an agent. They now sit in Waiting beside curation candidates
  and CMS drafts, and land in Decided with the other five once decided.

  **Approving a social draft means "I posted this", not "Munin, post this."** There is
  no publishing integration yet, so the pane is built around the workflow people
  actually have: read the variant, copy the text, copy the tagged link, open the
  platform, publish under your own name, then say so. The primary action is
  therefore _Mark as posted_ rather than _Approve_, and the pane says outright that
  Munin does not post for you. When publishing does arrive it adds a second action —
  it does not change the meaning of this one.

  The tracked share URL is what the Copy button hands over, not the clean stored
  `linkUrl`. That is the whole point of tagging per variant: a reviewer who copies
  the untagged link silently opts their post out of the per-angle click figures, and
  the difference between the two URLs is not something you would notice by eye.

  **`dismiss_reason` is new on `social_post_drafts`** (migration 0101). Every other
  queue kind records why a reviewer passed, and the decided feed renders one column
  across all six; without the column social would be the one kind permanently blank
  there — not because nobody typed a reason, but because there was nowhere to put
  one. `social_dismiss_post_draft` takes an optional `reason` to match.

  A decided draft maps to an outcome rather than storing one: `dismissed` is
  dismissed, `failed` is failed and reports `last_error` as its reason, and both
  published states are approved. `published` and `published_externally` are a real
  distinction — through Munin versus by hand — but not one a reviewer reading the
  decided feed is asking about, so the feed collapses them and the DTO keeps them.

  Backend and dashboard ship together deliberately. `inbox-data.ts` dispatches queue
  kinds through a chain of `if` statements ending in a terminal `else`, both when
  building rows and when approving, so an unrecognised kind does not fail loudly —
  it renders as a feedback card and approves against
  `/v1/outreach/proposals/:id/approve`. A backend-only release would have served a
  kind the dashboard silently mishandles.

  Adds `/v1/social/drafts/:id` (read, revise, approve, dismiss) to the control plane.

- Updated dependencies [9d68e6d]
- Updated dependencies [b313935]
- Updated dependencies [bfc4369]
  - @getmunin/types@5.28.0

## 5.27.0

### Patch Changes

- @getmunin/types@5.27.0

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

- Updated dependencies [7572eb4]
- Updated dependencies [8c49080]
  - @getmunin/types@5.26.0

## 5.25.1

### Patch Changes

- 2bd3138: Set the RLS bypass from inside `conv_next_display_id` instead of attaching it to the function, so a non-superuser migration role can create it.

  5.25.0 gave the allocator a `SET app.bypass_rls = 'on'` function attribute, which is the right behaviour and the wrong mechanism. `app.bypass_rls` is a custom placeholder GUC that no extension defines, so `CREATE FUNCTION ... SET` runs it through `pg_parameter_aclcheck`, and a role without `GRANT SET ON PARAMETER` is refused with `permission denied to set parameter "app.bypass_rls"`. That GRANT can only be issued by a superuser. The migration therefore failed outright on exactly the managed Postgres the attribute was added for — Scaleway's `munin_admin` is an admin role, not a Postgres superuser, and the database is owned by `_rdb_superadmin`. Local and CI databases migrate as a real superuser, which is why nothing caught it before a deploy did.

  The function is plpgsql now: it reads the caller's `app.bypass_rls`, turns it on with `set_config(..., true)`, takes the `MAX(display_id)` over the whole org, and puts the caller's own value back before returning. `set_config` at run time has no privilege check — it is how the application sets these GUCs on every request — and an error between the two aborts the (sub)transaction, which rolls the setting back anyway. The advisory lock, the org-wide count under end-user-delegated RLS, and the untouched caller context after the call are all unchanged and still asserted; a new test pins `proconfig` to nothing under `app.`, since that is the part a superuser-backed CI run cannot fail on.

- @getmunin/types@5.25.1

## 5.25.0

### Patch Changes

- c88c894: Serialize per-org `display_id` allocation so two conversations arriving at once cannot claim the same number. `conv_next_display_id` computed `MAX(display_id) + 1`, which is a read: the row it predicts stays invisible to every other transaction until the inserting one commits, so two simultaneous ingests in the same org both got the same number. The second blocked on `conv_conversations_display_uq` until the first committed and then died with a duplicate-key error — raised inside the caller's transaction, aborting it, so the retry in `ConvService` (and nothing at all on the other six allocation sites) could recover. In production this dropped an inbound email: `POST /v1/conversations/email/relay` answered 500 and the MX relayed that on as SMTP 451, leaving redelivery to the sender's MTA. The allocator now takes `pg_advisory_xact_lock` on (function, org) before the read and holds it until the caller's transaction ends, which is exactly as long as the number stays invisible to everyone else. Allocation stays per-org and stays idempotent within a transaction.

  Compute that allocation with row-level security actually bypassed. `SECURITY DEFINER` was meant to count the whole org rather than the rows the caller can see — an end-user-delegated session sees only its own conversations and re-picks numbers other end users already hold. It only ever worked because the migration role is a superuser: `conv_conversations` is `FORCE ROW LEVEL SECURITY`, so policies apply to the table owner too, and a managed Postgres whose migration role is not a superuser still had the end-user-scoped `MAX`. The function now sets the same GUC the policies read, function-locally, so the caller's row-level security is untouched on return.

  Store inbound email attachments before allocating, not after. `EmailAdapter.ingest` uploaded every MIME part and derived its variants between the conversation insert and the message insert — seconds of object storage work per photo, all of it now inside the window the advisory lock covers, where it would serialize a burst of mail past the relay's 30 s timeout. The uploads run first and the rows are written once the conversation exists; `ConvAttachmentsService.persistBytes` is split into `storeBytes` and `recordStoredBytes` to allow it.

- b3339ed: Close pooled connections that have sat idle for a minute, and make the window configurable through `MUNIN_DB_IDLE_TIMEOUT` (seconds; `0` restores postgres-js' own default of keeping them open forever). postgres-js buffers a small write and flushes it from a `setImmediate`; if the connection is torn down in between, `nextWrite` runs `socket.write(chunk, fn)` against a `socket` that is now `null` (`postgres/src/connection.js:255`). That throws from inside an immediate callback, where no caller can catch it, so it reaches `uncaughtException` and ends the process — one prod replica died that way on 2026-09-07, 19 seconds after the same database interruption produced an `ECONNREFUSED` on another. Leaving idle connections open indefinitely is what maximises the number of sockets the server can reap while the pool still believes they are live; closing them from our side shrinks the population at risk. It narrows the race rather than removing it — a connection torn down mid-query still reaches the same line — and the underlying guard belongs upstream in postgres-js, which has no newer release than 3.4.9 as of this change.
- @getmunin/types@5.25.0

## 5.24.1

### Patch Changes

- 7db0272: Stop reading an Outlook reply's sender off the block it quotes.

  `FORWARD_MARKERS` counts a rule of ten or more underscores as a forward marker. Outlook and Exchange print exactly that rule above the header block they quote — on replies as much as on forwards — so `resolveForwardOrigin` scanned the lines below it, found the quoted `Fra:`, and filed the address the customer was _answering_ as the address they wrote from. The real sender, which is the envelope `From` and was never in doubt, was demoted to `metadata.forwarding.forwardedBy`.

  Where an organisation sends campaign or transactional mail from the same address its support channel receives on, every Outlook reply therefore collapsed onto one contact: the organisation's own support address. Unrelated customers shared a single identity and a single history, `crm_get_my_contact` answered with the organisation rather than the person, and an approved draft would have been addressed back at the mailbox it arrived from.

  A manual forward is now distinguished from a quoted reply by two facts already present in the block being parsed. If the quoted `To:` or `Cc:` names the envelope sender, that sender was the original _recipient_ — they replied, they did not forward — and the header block is quoted history, not a forward. And a forward origin is never allowed to resolve to an address the channel itself owns: neither its `addressing.fromAddress` nor its inbound relay address. Genuine forwards are unaffected, including the divider-only block Outlook writes when an operator forwards a customer's mail on.

  Recipient labels are read with the same localised vocabulary the quoted-thread parser already carried, now shared between the two rather than duplicated, so the `To:` check holds in every language the `From:` detection that triggers the block does.

  A migration repairs the messages already misattributed this way. The sender is recovered from `forwardedBy`, the conversation, its messages and its identity are re-pointed at that person — reusing their existing contact where one exists rather than minting a second — and a display name is lifted from the quoted recipient line when one sits there, left null otherwise, since a wrong name reaches the customer in a greeting while a missing one only shows the address. The organisation's own address is then dropped as a contact once nothing points at it. Ids are derived from org and address so a re-run converges rather than duplicating.

- @getmunin/types@5.24.1

## 5.24.0

### Minor Changes

- 91179f9: Track address deliverability separately from consent, and check it before an outreach send

  Munin had no notion of an email address being undeliverable. It knew only about consent — `crm_contacts.do_not_contact` and `unsubscribed_at` — so when an address died, outreach kept mailing it forever.

  Overloading the consent fields would have been the wrong fix: someone who changed jobs has not opted out, and `do_not_contact` suppresses the _person_, on every channel, permanently. Consent is permission; deliverability is reachability. They now move independently.

  **New state.** `crm_address_deliverability` is keyed by `(org_id, address)` — not by contact, because a contact has more than one address over time and the whole value is being able to say "that one is dead, this one isn't". It holds `valid | soft_failing | undeliverable`, the rule that fired, the evidence, a failure count and the timestamps. `crm_get_contact` surfaces it as `deliverability` (null while the address is fine).

  **Signals**, strongest first:

  - A delivery-status report (RFC 3464) or `X-Failed-Recipients` naming the recipient → `undeliverable`, `hard_bounce`. Only a named recipient counts; a bounce that names nobody records nothing.
  - An outbound delivery reaching `dead` → `undeliverable`/`smtp_rejected` when the SMTP error is a permanent recipient rejection (`5.1.x`, "user unknown"), `soft_failing`/`delivery_dead` when it is about the mailbox itself (full, over quota), and **nothing** otherwise. Bad credentials, an unreachable host or a content-policy rejection say nothing about the recipient — a broken channel must not condemn every address it touches.
  - A no-reply "mailbox no longer available" notice on an existing thread → `soft_failing`/`no_reply_notice`. It is prose from a company's autoresponder rather than an MTA, so it is corroboration, not a verdict.

  Soft failures reach `undeliverable` only at three inside a rolling 30 days, and the window resets — a full mailbox or a weekend outage does not accumulate into a permanent verdict by accident.

  **The gates.** All five outreach send gates now check it — `proposeInitial`, `proposeFollowup`, `deliverInitial`, `deliverFollowup`, and the follow-up sweep's SQL — and only for email channels, since the state is about an email address. They fail with `outreach_undeliverable`, distinct from the consent refusal's `outreach_invalid`, so a caller can tell "we may not mail this person" from "we cannot reach them here". The dashboard's outreach review pane shows the warning before the operator clicks Approve, and the error is translated (en/nb).

  **The way back.** `crm_set_address_deliverability` lets a human or an agent condemn an address or reopen it (`state: "valid"` zeroes the failure count), and `crm_list_address_deliverability` shows the backlog. `skill://crm/repair-undeliverable-address` walks an agent through finding a person's current address — and through why the answer is never `do_not_contact`.

  Surfaced by Globex conv #186, where a recipient had left their employer and `contoso.test` answered every send with "the email address you have tried to reach does not exist within our company anymore".

### Patch Changes

- eed5055: Remember a junk sender, so their next thread costs nothing.

  A spammer does not send one message — they send eight, each in its own thread with its own subject. `mark_spam` (the runtime audit action) and an operator's own mark both wrote `conv_conversations.status` and nothing else, so the judgment died with the thread: the same sender was re-judged eight times, each at the cost of a knowledge-base search, a drafted reply and an audit pass, and each of those drafts then sat in the review queue waiting for a human to delete it. `resolveDelivery` only ever checked the status of the conversation in front of it.

  Marking a conversation spam now stamps its contact (`conv_contacts.spam_marked_at` / `spam_marked_by`). Inbound from a stamped contact is settled during ingest — the conversation is created `spam`, no handover is raised, no curator job is enqueued, and the realtime event carries the suppression so the runner returns before it fetches anything. No model runs at all. An existing open thread from a flagged sender is settled the same way when their next message lands.

  The flag comes off through ordinary operator actions rather than a special tool: reopening any of that sender's conversations clears it, and so does a teammate posting a public reply on one — a person choosing to answer someone is proof they are not junk. A mistaken mark repairs itself the moment anyone engages.

  `conv_conversations.suppressed_reason` is new alongside it: `auto_reply`, `bounce`, `no_reply_address` or `spam_sender` when ingest settled a conversation on its own, `null` when a person opened it (including when an operator marked it spam by hand — the status already records that judgment). The same fact was already on the first inbound message's metadata, but JSONB is not something the inbox can index, and an operator auditing what got suppressed needs exactly this column. `conv_list_conversations` and `GET /v1/conversations{,/queue}` take `suppressedReason` (a reason, `any`, or `none`) and `channelType` filters, and `since` now reaches the control plane too.

  Migration `0094_conv_spam_sender_memory` backfills all three: existing suppressed conversations get their reason lifted off the message metadata, contacts who already own a spam-marked conversation are stamped, and their unanswered open threads are settled — a thread a teammate has already replied to keeps its status whatever the sender's reputation.

  `skill://conv/stop-junk-senders` documents the whole lifecycle, including when _not_ to mark spam: a terse message, an empty body with the detail in an attachment, or a real question in broken English are all normal shapes for genuine mail.

- @getmunin/types@5.24.0

## 5.23.3

### Patch Changes

- 9419210: Show the address when a sender's display name is a placeholder

  Mail whose `From` display name carries no letters or digits — `? <name@example.com>`, from a
  client that fills the field rather than leaving it out — stored that punctuation as the
  contact's name. Every surface that prefers a name over an address then showed it: the queue
  row read `? — Missing last message`, the conversation header `? <name@example.com>`, and each
  message bubble was signed `?`.

  Inbound parsing now treats a display name with no letter or digit as absent, on both the
  direct `From` header and the `From:` line read out of a manually forwarded body, so the
  contact keeps a null name and every one of those surfaces falls back to the address it
  already falls back to for mail that omits the name entirely.

  Migration 0093 clears the names already stored the same way, across conversation contacts,
  end users and CRM contacts. The predicate matches only names made up entirely of whitespace
  and punctuation, so names in any script are untouched.

- @getmunin/types@5.23.3

## 5.23.2

### Patch Changes

- f24b8a4: Stop reading a Microsoft 365 out-of-office as a bounce, and close the conversations machine mail opens

  `classifySender` took a `postmaster@` envelope sender as proof of a delivery failure. That
  is the envelope sender Microsoft 365 puts on an out-of-office reply, and `suppressionReason`
  reports `bounce` before `auto_reply`, so every M365 vacation reply was stored as
  `suppressed: 'bounce'`. The ingest-time close only fired on `auto_reply`, so each one opened
  a conversation of its own and sat in the operator's queue — 38 of them in one inbox.

  A bounce-shaped envelope sender (`<>` per RFC 3834, or `postmaster@`) is now a bounce signal
  only when nothing says auto-reply; a delivery-status report, `X-Failed-Recipients`, a
  `mailer-daemon@` return path or a bounce mailbox in `From` still reports `bounce` over an
  auto-reply subject. A brand-new conversation opened by any suppressed sender now closes at
  ingest, bounces included — a delivery failure is no more answerable than a vacation reply.

  Migration 0092 corrects the stale classification on out-of-office mail stamped as a bounce
  and closes the conversations already sitting open, the state the corrected ingest path now
  produces. Genuine bounces keep their label; the close treats both the same.

- @getmunin/types@5.23.2

## 5.23.1

### Patch Changes

- 7def0de: Repair mail that a forwarding hop got misclassified as an auto-reply.

  Migration `0091_conv_repair_forwarded_auto_reply` undoes the damage from the
  `classifySender` false positive: inbound mail that arrived through an auto-forwarding
  mailbox (Microsoft 365 with SRS stamps `X-Auto-Response-Suppress` and, on some paths,
  `Auto-Submitted: auto-forwarded` on the forwarded copy) classified as machine mail, and
  once suppression started acting on that flag those messages lost their attention flag,
  their agent draft, their Slack mirror and their place in the awaiting-reply sweep.

  The migration drops the suppression from forwarded human mail, corrects the stale
  classification on forwarded mail that predates suppression, and closes conversations
  whose every public message is a genuine suppressed auto-reply — the state ingest-time
  close would have produced. Genuine out-of-office mail stays suppressed: it is recognised
  by an auto-reply subject (the prefixes `classify-sender.ts` matches, diacritics folded)
  or an unmistakable out-of-office phrase in the body, and anything ambiguous is left
  alone, because a wrongly suppressed message is recoverable and a robot answered as a
  customer is not.

  Repaired conversations whose newest public message is still the customer's are flagged
  for attention again, so they surface in the operator queue rather than sitting open and
  unmarked. The agent turn they lost is not replayed — drafting is driven by a
  `conversation.draft_requested` event whose NOTIFY needs a live listener, which a
  migration cannot rely on — but each repaired message carries
  `metadata.autoReplyRepair = 'unsuppressed'`, so the affected threads stay findable.

- @getmunin/types@5.23.1

## 5.23.0

### Patch Changes

- @getmunin/types@5.23.0

## 5.22.0

### Patch Changes

- @getmunin/types@5.22.0

## 5.21.0

### Minor Changes

- 25857bf: Add the conversation attachment store that image support on email and the chat widget will be
  built on.

  Bytes live in the existing `AssetStorage` backend under a `conv/<orgId>/<conversationId>/` prefix
  and are reachable only through short-lived HMAC-signed URLs (`GET /v1/c/a/:token`), never a
  public key — conversation media is private per-conversation data, so it deliberately does not go
  into `cms_assets` and never appears in the CMS library. The serve route re-checks the row on
  every request, which is what lets a deletion invalidate URLs that were already handed out.

  The attachment token uses its own `av1` version prefix. The email-open and attachment token
  payloads are structurally identical, so sharing a version string would let a token minted for one
  purpose verify as the other; there is now a test asserting they do not cross over.

  Deletion is deliberately two-shaped. A not-yet-sent upload is hard-deleted, while an attachment on
  a message that has already gone out is tombstoned: the objects are purged (master _and_ every
  derived variant, which `cms.deleteAsset` neglects for its own assets), but name, mime and size
  survive with `deleted_at` for the audit trail. A message already delivered to a customer cannot be
  unsent, so the stored thread has to keep recording that something was attached.

  `assetExtensionFromName`, SVG rejection and the storage-key generator move out of `cms.service.ts`
  into `common/storage/asset-validation.ts` so both modules share one definition.

  The persisted message projection deliberately carries no URL. Signed attachment tokens expire
  after an hour, so a URL copied into the `conv_messages.attachments` jsonb — or into a stored
  `body_html` — is dead by the time most threads are read again, and renders as a broken image.
  `projectForMessage` now emits durable metadata only, and `hydrateProjection` mints fresh URLs at
  read time for whoever is building a DTO.

### Patch Changes

- Updated dependencies [b787e96]
  - @getmunin/types@5.21.0

## 5.20.0

### Patch Changes

- @getmunin/types@5.20.0

## 5.19.0

### Patch Changes

- @getmunin/types@5.19.0

## 5.18.0

### Patch Changes

- @getmunin/types@5.18.0

## 5.17.0

### Patch Changes

- @getmunin/types@5.17.0

## 5.16.0

### Minor Changes

- 1378212: Oversight console polish round two. Handover reasons are now recorded as internal agent notes instead of system divider messages (`requestHandover` accepts `postSystemNote: false`, and migration 0086 deletes old draft-park dividers and converts reasoned ones to the note shape). The runner's draft-request mode survives transcripts that end with a staff turn, withholds `conv_request_human`, and reports failures as internal notes. The console gets the review-driven UI batch: two-phase Thinking/Writing composer states with a locked input, per-action button spinners, auto-growing textareas, a compact mobile composer that expands to a full-screen editor, shallow conversation selection (no list remount flash), subject-first pane header, sticky settings rail, and the on-duty roster card removed.
- 356885c: Per-topic reply automation with promotion. `conv_topics` gains `agent_mode` and `auto_promoted_at` (migration 0085): a topic's mode, when set, overrides the per-conversation agent mode everywhere it is read — the runner's conversation detail, the queue DTO (which also carries `topicAgentMode` for the row nudge), and the dashboard. `ConvAutomationService` aggregates each topic's 30-day review record (approved-unedited / edited / rejected counts, weekly volume, auto-sent share over 7 days) and flips modes, stamping `auto_promoted_at` on promotion and emitting the new `conversation.topic_automation_changed` event. Exposed as `GET /v1/conversations/automation` + `POST /v1/conversations/topics/:topicId/agent-mode`, the MCP tools `conv_list_topic_automation` / `conv_set_topic_automation`, and the `skill://conv/promote-topic-to-auto-send` procedure. The dashboard's Automation screen shows the per-topic table with the ≥90 %-unedited readiness gate, the promote dialog with the disposition breakdown, and one-click demotion — and the queue rows now read `Topic · Auto/Review/Human`.
- f781f5f: Topics carry a description — what belongs in them, in the operator's words

  Picking a topic is an automation decision, not just filing: a topic can force `draft_only` or `off` on every conversation tagged with it. Until now the classifier made that decision from a name and its kebab-case slug — the same word twice. Nothing told it where an org draws the line between Support, Technical and Security, what its own vocabulary means, or that an existing topic already covers the case it was about to create a near-duplicate for.

  `conv_topics` gains a nullable `description`. It is returned by `conv_list_topics` and `conv_list_topic_automation`, settable on `conv_create_topic`, and editable through the new `conv_update_topic` tool or the topic editor on the automation page. The slug stays fixed at creation — it is how exports and imports address a topic.

  `skill://conv/set-topic-and-title` now reads descriptions ahead of names, treats a description that rules a case out as decisive, and writes one for every topic it creates. It deliberately does not edit descriptions on topics it did not create: one conversation is not enough evidence to redraw a boundary an operator drew.

- f781f5f: Per-topic promote threshold, and a customer message on an always-human topic now asks for a human

  The automation page hardcoded a 90% unedited bar for every topic, and the only way to
  express a topic's policy was the Promote / Back-to-manual buttons. Topics now carry
  `promote_threshold_pct` (default 90, so existing topics keep the current bar) and the page
  gets an explicit mode selector — inherit, always human, drafts only, auto-send — plus a
  threshold picker for the topics where the bar still applies. `conv_set_topic_automation`
  and `POST /v1/conversations/topics/:id/agent-mode` accept `promoteThresholdPct`; omitting
  it leaves the stored value alone, so changing mode never silently resets the bar.

  Auto-send is a standing rule, not a one-time promotion. It is selectable at any time, and
  the gate is evaluated at reply time on every reply: above it the agent sends unread, below
  it the agent drafts and waits. A topic whose unedited share falls back under its gate
  returns to drafting on its own, with no human action and no notification needed — which is
  what the dialog copy ("below it, Munin drafts and waits for you instead") always promised.
  `effectiveAgentModeSql` in `topic-auto-gate.ts` is the single definition, used by both the
  conversation-detail read the runner decides from and the queue-list read the dashboard
  labels from, so the row label and the actual behaviour cannot disagree.

  That fold changes what reads mean, and the read-model tests are split to say so. A read now
  reports two different things: `agentMode` is the gated, effective mode a caller should act
  on, while `topicAgentMode` stays the mode an operator configured — the automation page shows
  the second, the inbox row shows the first, and collapsing them back into one column would
  break one of the two surfaces silently. The old single test asserted an `auto` topic reads
  back as `auto` everywhere, which was the pre-gate contract and only passed because nothing
  evaluated the threshold yet. It is now two: the override rule is tested with `off`, the one
  class of mode the gate can never veto, and a second case pins the fold itself — an `auto`
  topic with no review history reads `draft_only` while still naming `auto` as the topic mode.

  Separately, a conversation on a topic whose effective agent mode is `off` could go silent
  with nobody watching. `needs_human_attention` was only ever raised by the agent calling
  `conv_request_human`, and on an `off` topic the agent never runs — so once a teammate had
  replied (which clears the flag), a follow-up from the customer left the conversation
  unflagged, unclaimed, and filed under "In progress", where it reads as though the agent
  owns it. Inbound end-user messages now raise the flag when nothing else can answer.

  The check runs on every inbound text path — widget, email, and the generic webhook channel
  ingest — because those write `conv_messages` directly rather than going through
  `sendMessage`. Voice is deliberately untouched: the vendor's assistant owns that response
  loop. An already-flagged conversation keeps its original `needs_human_attention_at`, so the
  "stopped 2h ago" age doesn't reset on every new message.

  The automation console is rebuilt to the Munin Oversight design: a topic row now reads
  topic / volume / approved-unedited / policy, with one Edit button opening a policy dialog
  instead of inline selects and duplicated hold labels. The dialog offers four policies as
  described radio rows — channel default, always human, drafts only, auto-send — plus an
  ≥85/90/95/98 gate that only appears for auto-send, and tells you whether that gate is
  sending right now or still holding.

  That table stops being a table on a phone. Four columns inside a 760px minimum meant the
  page scrolled sideways at every phone width, so the policy — the one thing you came to
  change — sat off-screen. Under `md` each topic stacks instead: name and description, then
  the approved-unedited percentage with a label where the column header used to be, then the
  policy and its Edit button on one line. The weekly-volume column and the percentage's
  progress bar are dropped there rather than shrunk; volume is context for a decision, not
  the decision, and a bar that restates the number beside it earns none of the width it costs.
  Both are unchanged from `md` up, where the grid still holds.

  New topics default to `draft_only` rather than inheriting the channel default: a topic
  nobody has judged yet should draft, not auto-send. Inheriting stays available as a
  deliberate fourth policy ("channel default"), so existing topics with no override keep
  their meaning — nothing is backfilled.

  A conversation you hold the claim on now stays in "Needs your attention" for as long as you
  hold it. Previously it dropped to "In progress" the moment you replied, because the section
  was gated on `endUserSpokeLast` — so the conversations you had personally picked up
  scattered between two sections depending on who happened to have spoken last, and the ones
  where you were waiting on a customer looked like the agent's work. A claim is a statement
  that you own the outcome, not just the next message. A flagged conversation someone else
  holds still sits in "In progress": it is theirs to finish.

  `draft_only` now means what it says on a conversation a human has claimed: the agent drafts
  on every new customer message, claim or not. Previously the claim check ran ahead of the
  mode and skipped the agent entirely, so a topic set to drafts-only produced nothing the
  moment someone took the conversation over — exactly when a suggestion is most useful — and
  the only way to get one was the explicit "ask for a draft" button.

  Auto-send is unchanged: the agent still refuses to _send_ on a claimed conversation. The
  claim gate now applies to delivery, not to thinking, so `delivery === 'send'` is what it
  tests.

  That change alone would have destroyed work. The composer seeded itself from an arriving
  draft with `setReply(draft.body)` and no guard, so a draft landing while you were mid-reply
  replaced your text silently. A draft now only fills an empty composer; anything you have
  typed wins. The explicit ask-for-a-draft path still streams over the box, because there you
  asked for it.

  The console now shows when the agent is working on a conversation you didn't ask it to
  draft. `ConversationQueueItem` gains `agentWorking`, read straight off the runner lease
  (`runner_holder` plus an unexpired `runner_lease_expires_at`) that `tryAcquireConversation`
  already writes — so it is the actual state of the runner, not a guess, and needed no new
  event. Rows and the pane reuse the existing "the agent is drafting…" badge, and the queue
  takes one extra poll 1.5s after an inbound message because the runner claims the
  conversation just after the message event lands.

  Only a draft you asked for locks the composer. Autonomous drafting shows the badge but
  leaves the keyboard alone: taking the textarea read-only for the few seconds the model runs
  would interrupt someone mid-sentence, which is the same reason a landing draft no longer
  overwrites typed text.

  The audit pass that runs after each agent turn now sees the conversation, not just the last
  message. It previously received only the newest customer message plus the reply, and decides
  from that whether to close the conversation, snooze it, mark it spam, or request a handover
  — judgements that are close to unmakeable without context. A customer answering "Kult!!!!"
  to a substantive answer read as a goodbye and the thread was closed under a reply that had
  just asked "anything else?"; the same conversation had earlier been marked spam, because one
  short line in isolation is indistinguishable from junk. The last 10 public messages now go in
  as `[Conversation so far]`, fenced with `fenceUntrusted` since they are third-party text, and
  the auditor is told to read a short reaction mid-thread as continuation rather than a
  sign-off.

### Patch Changes

- Updated dependencies [d443f42]
- Updated dependencies [356885c]
  - @getmunin/types@5.16.0

## 5.15.0

### Patch Changes

- 3252cd1: Bump Next.js to 16.3.4 and other dependencies to their latest compatible minor/patch versions.
- Updated dependencies [3252cd1]
  - @getmunin/types@5.15.0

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

### Patch Changes

- Updated dependencies [a5acd6c]
- Updated dependencies [80d6f34]
- Updated dependencies [701413c]
  - @getmunin/types@5.14.0

## 5.13.1

### Patch Changes

- 447b2b8: Restore OAuth authorization under better-auth 1.7. `validAudiences` no longer
  exists in `@better-auth/oauth-provider@1.7`, which replaced it with a
  DB-backed resource registry, so every authorize request carrying an RFC 8707
  `resource` was rejected with `invalid_target: … is not configured` — that is
  every MCP connector. The provider is now given `resources` to seed, and
  `enforcePerClientResources: false` so dynamically registered clients can reach
  them without an explicit link row. Migration `0082` adds the seven columns 1.7
  persists on `oauth_refresh_token`, which `0080` added to `oauth_access_token`
  but not here; without them the token endpoint answered 500 on both the
  authorization_code and refresh_token grants. Org-scoped resources
  (`/mcp/o/<orgId>`) are narrowed to their base resource in the authorize query
  as they already were in the token body, so they need no registry row and the
  org still pins through the code-challenge association.
  - @getmunin/types@5.13.1

## 5.13.0

### Minor Changes

- a990278: A KB document's canonical URL is now a field, `sourceUrl`, instead of a tag only the website importer could read.

  The importer recorded where a page came from as a `source-url:<url>` tag — a convention private to `web-import.handler.ts`. Nothing else could use it: `kb_search` returns no tags at all, so an agent that wanted to link a customer to the page behind an answer had to fetch each cited document separately, and prefix-parsing a jsonb array is not a contract worth teaching a model. `kb_search`, `kb_get_document`, `kb_get_document_by_slug`, `kb_list_documents`, `kb_export` and `kb_import` now all carry `sourceUrl`, and `kb_create_document` / `kb_update_document` accept it — validated as an absolute http(s) URL, capped at 2048 characters. On update, omitting it keeps the current value and `null` clears it. It is provenance rather than content, so it is not versioned: `kb_restore_version` leaves it alone.

  This generalises past website import. A hand-written document can now point at the canonical help-centre page it mirrors, which the tag convention could not express because nothing but the importer read tags.

  The website importer writes the field and stops writing the tag. `candidateUrls` — the re-crawl and prune path — reads the field first and falls back to the tag, so documents imported before this keep revalidating correctly whether or not the backfill has run. Migration `0081_kb_document_source_url` adds the column and lifts existing tags into it (under `app.bypass_rls`, since `kb_documents` is FORCE RLS and the app role is not a superuser). The tag itself is left in place; the next re-import rewrites tags without it.

  The seeded system prompt now tells the agent to link to `sourceUrl` when a document it used has one, and never to assemble a URL itself. Orgs created before this keep the prompt they were seeded with — patch `agent-runtime/system-prompt` per org to pick up the new wording.

### Patch Changes

- @getmunin/types@5.13.0

## 5.12.0

### Minor Changes

- 1836666: Upgrade better-auth to 1.7.1 and clear the open dependency advisories.

  `@better-auth/oauth-provider` before 1.7.0-beta.4 could issue access tokens for
  unauthorized audiences via unbound resource indicators (GHSA-p2fr-6hmx-4528).
  Munin's `/mcp` gates on scope, so a token minted for one resource being accepted
  at another is directly on-threat — this is the advisory that mattered, and the
  only one reachable outside the build.

  1.7 pays for that fix with schema. Two migrations:

  - `0079_better_auth_account_issuer` — accounts are now keyed by
    `(issuer, account_id)` rather than `(provider_id, account_id)`. `issuer` is
    NOT NULL upstream, so existing rows are backfilled with the synthetic issuers
    better-auth derives for providers that have none of their own:
    `local:credential` for internal credentials, `local:oauth:<providerId>` for
    Google and GitHub. JWKS rows gain `alg` and `crv`.
  - `0080_better_auth_resource_indicators` — the resource-indicator storage the
    fix runs on: an `oauth_resource` registry, an `oauth_client_resource` grant
    table, an `oauth_client_assertion` replay guard, and the columns the provider
    now persists on clients, access tokens and consents. Entirely additive; every
    column is nullable or defaulted, so no backfill.

  Both are idempotent, and both were smoke-tested against a database already at
  the preceding migration with representative rows, not a fresh one.

  Two behaviour changes worth knowing about, both upstream tightening rather than
  anything Munin chose:

  - Dynamic client registration returns `201 Created`, per RFC 7591 §3.2.1. It
    previously returned `200`.
  - A client that registers a loopback redirect URI (`http://localhost:…`) is now
    rejected unless it declares `application_type: "native"`. OIDC defaults an
    omitted `application_type` to `web`, and web clients must use https on a
    non-loopback host. Hosted connectors are unaffected — they redirect over
    https — but a local MCP client that registers `http://localhost:…` without
    declaring itself native will now be turned away at registration.

  Also refreshes the stale `brace-expansion` override floors, pins `nanoid` past
  GHSA-2v37-7h3g-55p8 and `@hono/node-server` past GHSA-frvp-7c67-39w9, and
  deduplicates `@better-auth/utils` to 0.5.0. That last one works around an
  upstream contradiction: `@better-auth/core@1.7.1` peer-pins both
  `better-call@1.4.0` and `@better-auth/utils@0.4.2`, but `better-call@1.4.0`
  itself depends on `@better-auth/utils@^0.5.0`. Left alone, pnpm installs three
  copies of `@better-auth/core`, and the duplicate type identities make the
  oauth-provider plugin fail to typecheck against `BetterAuthPlugin`.

### Patch Changes

- @getmunin/types@5.12.0

## 5.11.0

### Minor Changes

- 2169915: Custom MCP connector: connect any proprietary system as a live tool source for the support agent.

  Orgs can now point Munin at an MCP server they host themselves (`vendor: "custom-mcp"`, new `mcp` connector domain). While the in-house agent handles a conversation, the remote server's tools are composed alongside the built-in ones under an `ext_<connection>_` namespace, so the agent can answer from the org's own system of record — subscriptions, memberships, internal CRM data — without Munin persisting any of it.

  The trust model externalizes the discipline the built-in self-service tools already follow: remote tools take no identity parameters. Munin sends a short-lived ES256-signed identity assertion (`X-Munin-Identity` JWT) on every call, verifiable against a new public per-org JWKS endpoint (`/v1/public/connectors/:orgId/jwks`, keys minted lazily into the new `connector_signing_keys` table).

  The assertion deliberately carries no `verified` boolean. It reports `email_provenance` / `phone_provenance` — `authenticated` (identity-verified widget session or delegated token), `channel_asserted` (an email `From:`, SMS sender or caller ID, all spoofable), or `self_reported` (typed by an anonymous visitor) — and the receiving server decides what each level may disclose. Provenance is computed from the channel the current turn arrived on, not from the end-user record, so an identity that was authenticated once in the widget is still reported as `channel_asserted` when someone later emails claiming to be that person. Unknown channels fall back to `channel_asserted` rather than over-claiming.

  Because the connected server is a _customer-facing_ tool source rather than a toolbox for admin agents, a connection exposes nothing by default: only tool names listed in the connection's `allowedTools` reach a conversation, a call to a withheld tool is refused even if the model guesses the name, and a server with an empty allow-list stays connected and silent. `connectors_test_connection` reports what the server offers versus what is actually exposed, warns about exposed tools the server has not marked read-only, and flags allow-listed names the server does not provide.

  Remote listings are capped at 20 tools, descriptions are sanitized and truncated before reaching the model, results stay fenced as untrusted data, all outbound traffic goes through the SSRF-guarded fetch (new `safeFetchCompat` in `@getmunin/core`), and a down or slow server degrades to "agent runs without those tools" — never a failed conversation.

  Setup follows the existing connector flow (credential link for the bearer token, `connectors_test_connection` probes the server and lists its tools), the dashboard Integrations page gets a Custom MCP card, and `skill://connectors/connect-custom-mcp-server` documents the server contract with a reference implementation to hand to the customer's developers.

  `skill://connectors/connect-external-system` also gains the same caveat for the built-in commerce and bookings connectors, whose self-service tools have always trusted an inbound email `From:` header or SMS sender the same way: fine for order status, not sufficient on its own for anything whose disclosure to the wrong person causes real harm.

  `SectionHead` in `@getmunin/ui` gains an optional `subtitle` slot, and the Integrations page's private copy of that component is deleted in favour of it — the copy had drifted to a smaller heading than every other settings page used.

  The docs site gains an Integrations guide category and a "Connect your own system" guide covering the customer-facing warning, the allow-list flow and the provenance levels — the first guide-level documentation for connectors of any kind.

### Patch Changes

- 9991922: Add Google Search Console to the `seo` domain, behind the same `seo_*` tools.

  This is the payoff for drawing `SeoAdapter` before there was a second vendor: `GoogleSearchConsoleAdapter` implements the same contract, registers into the same domain, and every `seo_*` tool works against it with **no tool-layer change at all**. It authorizes through the connector trunk's OAuth capability, so there is no Google-specific auth code either — an org supplies its own OAuth client id and secret, then approves the Google account by redirect.

  **Where the two engines genuinely differ, the interface admits it rather than faking it.**

  `submitUrls` is optional on `SeoAdapter`, and Google doesn't implement it: Search Console has no URL-submission endpoint (its Indexing API covers only job postings and broadcast events). So `seo_submit_urls` refuses on a Google connection with a message naming the vendor, instead of silently no-op'ing or pretending to queue something. Field coverage differs the same way — Bing reports `httpStatus`, `discoveredAt` and `inboundAnchorCount`; Google reports `detail`, its coverage state, which is the single most useful string it has ("Submitted and indexed", "Crawled - currently not indexed"). `detail` is new on `SeoUrlStatus` and null for Bing. A null field means the engine doesn't expose it, not that the value is zero, and the skill and tool descriptions now say so.

  **Both engines aggregate identically despite reporting differently.** Google honours an exact date range where Bing returns whole weeks, but the adapter still requests `['date', <dimension>]` and folds rows the same way — impressions and clicks summed per key, `avgPosition` weighted by impressions, `ctr` recomputed after aggregation rather than averaged from per-row values. That keeps the returned `window` honestly derived from the rows present in both adapters, so an agent reading one result cannot tell which engine produced it except by the fields that are null.

  Two Google specifics worth recording. The authorize URL sets `access_type=offline` **and** `prompt=consent`, because without forced consent a repeat authorization returns no refresh token and the connection would appear to succeed and then fail on first refresh. And `invalid_grant` on refresh maps to `OAuthGrantRevokedError` while every other token failure stays a vendor error — that distinction is what lets the trunk mark a connection `expired` for a genuinely dead grant without doing so on a transient Google 500.

  Property paths are URL-encoded, so both `https://example.com/` and `sc-domain:example.com` properties work.

  `webmasters.readonly` is a sensitive scope. An org's own OAuth client works unverified against accounts it owns, which is the self-hosting and single-tenant case; distributing one client to customers requires Google app verification (CASA assessment, privacy policy, demo video).

  **Unrelated fix, surfaced by this work:** `runMigrations` now takes a Postgres advisory lock for the duration. Concurrent callers were racing `CREATE EXTENSION IF NOT EXISTS`, which fails with `tuple concurrently updated`. It only bites on a cold database — several integration test files calling `runMigrations` at once — so it never reproduced on a warm local DB and would have shown up as a flaky CI failure in a file unrelated to whatever change added the extra racer. Adding two integration test files here was enough to trigger it.

- 8ebf92a: Publishing several locales of one article now posts one Slack line with a thread, not four headlines side by side.

  A four-locale batch published four near-identical announcements into the content channel, and nothing in them said they were the same article. `cms.entry.*` payloads now carry `translationGroupId` — the id every locale variant of an article already shares, which webhook subscribers can use to revalidate a whole language switcher — and the bridge worker threads on it: the locale that publishes first gets the channel message, the rest of its group post as replies under it, and Slack's own reply count does the summarising.

  Grouping is per UTC day, following the outreach-campaign parent already in `slack_notification_links` (new `subject_type` `cms_translation_group`, no buttons, never resolved). A locale published the next day starts a fresh channel message rather than reviving yesterday's thread, and an entry with no siblings posts exactly as before. No migration — the existing table carries it.
  - @getmunin/types@5.11.0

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

- 12d3b36: Mirror voice conversations into Slack in turn order, and stop Slack serving a stale cached avatar.

  A voice call's Slack thread showed the agent answering questions before they were asked: agent turns were hoisted above the caller turns they replied to, and two consecutive caller lines came out swapped. The stored data was never wrong — `conv_get_conversation` returned the same call in the right order, with `created_at` values already strictly increasing in `metadata.voiceTurnIndex` order.

  The order was lost at delivery time. A Slack thread is append-only, so the order the bridge worker drains `slack_deliveries` in _is_ the order a reader sees, and the drain ordered by `created_at` — the enqueue time, i.e. when the vendor's webhook arrived. Webhook arrival order is not turn order for a voice transcript: an agent turn finalizes as soon as it is spoken, while the caller turn that prompted it is still being finalized by ASR, so the reply is enqueued first. (The apparent grouping of two agent turns into one block is Slack's own collapsing of adjacent same-username posts — correct behavior applied to a wrong order.)

  `slack_deliveries` now carries the mirrored message's own position instead: `order_at` is the message's `created_at` and `order_seq` its `metadata.voiceTurnIndex`, both stamped by the event sink at enqueue time, and the drain's head-of-line gate and `ORDER BY` key on `(order_at, order_seq, created_at, id)`. `voiceTurnIndex` is the authoritative sequence when two turns share a timestamp; leading with `order_at` keeps rows that mirror no message — status changes, assignments, handovers, the voice-call-started note — at the real-time position they happened, rather than pushing every non-turn event to one end of the thread. Existing rows are backfilled from `created_at`, which reproduces the ordering they have today, and non-voice conversations keep ordering by message `created_at`.

  On the ingestion side the `turnIndex` fallback used when a transcript event omits one counted every message in the conversation, so it drifted on any non-transcript row and could hand two concurrent turns the same index — which then produced two identical synthetic timestamps. It now takes `MAX(voiceTurnIndex) + 1` over the turns of that call.

  Separately, a caller identified only by a phone number still rendered the pre-4.66 single-dot avatar in Slack even though the `user-round` icon shipped weeks ago and the endpoint serves it correctly. Slack's image proxy had cached the old bytes against `/v1/slack/avatars/default.png`, which is sent `cache-control: immutable, max-age=31536000` — so it never re-fetched. Avatar URLs are now content-addressed (`default.<8-hex>.png`), so changing an icon changes its URL; the un-hashed paths keep serving so avatars in already-posted threads don't break.

- Updated dependencies [3136f2b]
- Updated dependencies [3136f2b]
- Updated dependencies [b8690cb]
  - @getmunin/types@5.10.0

## 5.9.0

### Minor Changes

- 2e00517: Remove `conv_create_channel`. It took `config` as a free-form object and persisted it verbatim, with no per-type validation, no encryption and no credential slots — so an email channel created through it read as complete in `conv_list_channels` and was unusable: the stored config failed the schema every later read applied, the credential link could not describe its password fields, and the dashboard had nowhere to save them. A plaintext `password` passed in that config was stored unencrypted and echoed back, since config masking only covers `encrypted*` keys.

  Both remaining types already have a tool that provisions them properly, and the type this tool made easiest to reach was the one it broke: `conv_configure_email_channel` validates the transport config, encrypts secrets and returns a credential link; `conv_create_widget_channel` mints the widget key a chat channel cannot work without. Voice and SMS were removed from this tool for the same reason in 4.76.0; nothing remained that it could create correctly. Use those tools instead, or `conv_import` when moving historical channel rows between servers.

  Migration `0073_conv_email_channel_credential_slots` repairs email channels already written that way: it adds the missing `encryptedPassword` slots, deactivates the channel so an existing credential link can complete it, and drops any plaintext `password` key.

### Patch Changes

- 974470b: Make the end-user identity spine addressable over MCP: `identity_resolve`, `identity_get`, and an `endUserId` filter on `conv_list_conversations`.

  `end_users` is the record that actually unifies a person across channels — it is created deterministically the first time someone reaches the org by email, widget chat, or an analytics `identify` call. `crm_contacts` is derived from it and is lossy: the row is written by a curator pass that runs only when a conversation _closes_, and that pass is instructed to decline for mailing lists, auto-replies, bounces, and conversations where nothing identifying was volunteered. Until now the derived record had the full tool surface — create, update, search, lookup, merge proposals, consent, segments, activities — and the durable one had none. An agent could observe an `endUserId` only as an opaque field on a conversation, with no way to go from an email address to the identity it belongs to, which pushed agents toward `analytics_export_config` as an improvised lookup.

  - `identity_resolve` takes an email, phone, external id, or analytics visitor id and returns the matching `endUserId`, which identifier matched, and `crmContactId`. It is strictly read-only: a miss returns a null `endUserId` and leaves no row behind. It is a read-only sibling of `resolveIdentifiedEndUser`, not a call into it — that function is a write path that inserts, adopts provisional identities, and declines contested emails — but it reuses the same match order so the two agree.
  - `identity_get` returns one end user with a cross-channel summary: channel types written on, conversation count and recency, linked analytics visitor ids, view and search event counts, and the ids of the matching CRM and conversation contacts. Orders and bookings are deliberately excluded — those are live reads against a customer's own store or booking vendor, so folding them in would make every identity lookup slow and make it fail whenever a vendor is down.
  - A null `crmContactId` now means something an agent can act on: "known person, CRM pass has not run or declined", as distinct from "unknown person". `skill://identity/look-up-a-person` spells out the difference, because conflating them is the failure mode this surface exists to prevent.
  - Both tools are admin-audience under a new `identity:read` scope. `identity_resolve` accepts an arbitrary email, so it must never gain a self-service twin: the `commerce` and `bookings` self-service tools bind to the caller's email server-side precisely so an end-user agent cannot look up a third party, and an end-user-audience resolve would be the bypass for that whole design.

  The end-user service also moves out of `end-users.controller.ts`, which was querying the database inline, into `IdentityService`, so the `/v1` controller and the MCP tools are both thin wrappers over one service. The `/v1/end-users` request and response shapes are unchanged.

  Separately, `conv_message_reads` ids move from the `cmr_` prefix to `cvr_`. `cmr_` was minted by both `conv_message_reads` and `cms_references`; `cms_*` consistently uses `cm*`, so `cms_references` keeps it and conversation reads move to `cvr_`, matching `cvm_` for `conv_messages`. Existing ids are rewritten in place, which is safe because the table is a leaf with no inbound foreign keys and only the prefix changes. The prefix is minted in two places — the schema default and a raw `INSERT` in the realtime gateway — and both move. The backfill runs inside a `bypass_rls` block: `conv_message_reads` is `FORCE ROW LEVEL SECURITY`, which applies to the table owner too, so without it the update matches no rows on a real deploy while looking green in CI, where migrations connect as a superuser.

  Not included, and deliberately: there is still no way to merge two end users. Ten columns reference `end_users.id` and a merge has to free the loser's unique email and external id and dedupe the `(message_id, end_user_id)` index on message reads. `resolveIdentifiedEndUser` already detects the two-identities-one-human case and names it `email-held-by-another-identity`, declining to steal the address; nothing yet surfaces or resolves that state.
  - @getmunin/types@5.9.0

## 5.8.0

### Patch Changes

- 2c7e3fd: Audit log: show the agent icon in front of the client, and stop calling every browser
  "dashboard".

  `GET /v1/audit-logs` now returns `clientIconUrl` alongside `clientName`, read from the
  OAuth client's registered logo, and the client column renders the same glyph the Agents
  page uses (icon when the client registered one, first-letter fallback otherwise). The
  glyph moved into a shared `ClientGlyph` component so both pages stay in sync.

  `classifyClient` used to label any `Mozilla/*` user agent `dashboard`, which swept up
  every other browser caller — a customer's own web UI, a docs "try it" console, Swagger.
  `dashboard` now requires a session-authenticated actor with no OAuth client (only our
  own dashboard holds a BetterAuth session cookie); every other browser caller classifies
  as the new `browser` kind, filterable from the client dropdown. Audit rows also record
  the calling `origin` (`Origin` header, falling back to the `Referer`'s origin), so a
  `browser` row shows the origin host — `docs.getmunin.com` — instead of a generic label,
  with the full origin and user agent in the cell tooltip. Existing rows keep a null
  origin and read as the bare kind.
  - @getmunin/types@5.8.0

## 5.7.0

### Minor Changes

- 5818e0e: Remove the agent-as-actor identity model.

  The `agents` table has never held a row — nothing in the codebase inserts into it — and neither does anything set `tokens.agent_id`. `claims.agent_id` could only be written by a claimer whose actor id starts with `agt_`, which requires `tokens.agent_id`, so agent-held claims have never existed either. Conversation claims are an operator lock: they are taken only when a human sends a message, and read only to block the AI from replying over a human (`HandoverActiveError`). "The AI is handling this conversation" is modelled by `conv_conversations.agent_mode`, which is untouched.

  Dropped: the `agents` table and its RLS policy, `claims.agent_id`, `tokens.agent_id`, and `ClaimManager` from `@getmunin/core` — a generic entity-claim helper keyed on agent id with no callers in this repo or munin-cloud. `ConversationClaimsService` keeps its full behavior for user claims.

  `ClaimHolderType` narrows from `'user' | 'agent'` to `'user'`, which flows through the `/v1/conversations` claim DTOs, the `conversation.taken_over` and `conversation.released` webhook payloads, and `@getmunin/agent-runtime`'s claim type. The `'agent'` value has never been emitted, so consumers switching on it only lose a dead branch — but it is a type-level break, hence the minor bump.

  The migration refuses to run if any of the above turns out to be false in a real database: it raises rather than dropping when `agents` has rows or either `agent_id` column holds non-null values.

### Patch Changes

- 233842d: Attribute MCP activity to the agent that made it.

  The usage page's "By agent" table was always empty, and the Agents page never showed a last-used time. Both read from identity that was never recorded. OAuth-authorized agents (claude.ai, Claude Code) resolve to `actor_type = 'user'` with `actor_id` set to the authorizing user — deliberately, because their permissions derive from that user's org role — so the by-agent query's `actor_type IN ('admin_agent','end_user_agent')` filter excluded them, and its join against the `agents` table dropped whatever was left: nothing in the codebase ever inserts a row there. Even with the filter widened, `actor_id` could not have separated two connectors authorized by the same person.

  `audit_log` now records `client_id`, the OAuth client the credential was issued to, taken from `oauth_access_token.client_id` for opaque tokens and the `azp` claim for JWTs. The by-agent report groups on it (joined to `oauth_client` for the connector name) and no longer consults the vestigial `agents` table; admin API keys, delegated end-user agents and the in-process agent runtime resolve to their own labels instead of being filtered out. Average latency is now a call-weighted mean rather than an average of per-group averages. The Agents page derives last-used from the newest audit row per connector, so it fills in as traffic arrives rather than being hardcoded null.

  The audit log's Client column also stops reporting "unknown" for traffic it can identify: browser requests classify as `dashboard`, widget callers as `widget`, and the transport-level `POST /mcp` row as `mcp` (previously only the row carrying a tool name matched). Where a row has an OAuth client, the column shows the connector's name instead of a coarse bucket.
  - @getmunin/types@5.7.0

## 5.6.0

### Patch Changes

- @getmunin/types@5.6.0

## 5.5.0

### Patch Changes

- @getmunin/types@5.5.0

## 5.4.0

### Patch Changes

- @getmunin/types@5.4.0

## 5.3.0

### Patch Changes

- @getmunin/types@5.3.0

## 5.2.2

### Patch Changes

- @getmunin/types@5.2.2

## 5.2.1

### Patch Changes

- @getmunin/types@5.2.1

## 5.2.0

### Patch Changes

- @getmunin/types@5.2.0

## 5.1.0

### Patch Changes

- Updated dependencies [be67821]
- Updated dependencies [be67821]
  - @getmunin/types@5.1.0

## 5.0.2

### Patch Changes

- @getmunin/types@5.0.2

## 5.0.1

### Patch Changes

- @getmunin/types@5.0.1

## 5.0.0

### Minor Changes

- 39613c3: Analytics `identify` accepts a signed email, so web analytics and the email inbox converge on one identity

  `window.mn.identify(externalId, userHash, { email })` now takes an optional email trait, and the email address is covered by the HMAC — an unsigned or mis-signed address is rejected, so a browser cannot claim someone else's address and pull down their journey.

  This closes a split that used to be invisible. Inbound email creates a provisional identity keyed `email:<address>`; `identify` created one keyed by the customer's own id. The same human ended up as two `end_users` rows, and neither the contact journey nor the funnel could see across them. Now:

  - **Email first, sign-in second** — `identify` finds the provisional row by address and promotes it in place. `external_id` becomes the caller's id and the row id is unchanged, so every conversation, CRM contact and analytics event already pointing at it stays attached. No merge, no FK repointing.
  - **Sign-in first, email second** — inbound mail resolves by the email column and reuses that identity instead of forking a provisional one. Both inbound paths (email channel and channel webhooks) share one resolver.
  - **Two established identities already hold the address** — nothing is merged; the conflict is logged as `identify.email_conflict` for an operator to resolve. Auto-merging two real people on a page load is not a decision this code should make.

  The identity payload is now length-prefixed per field (`mn.identity.v1`) so no value can be shifted across a field boundary — the previous `${externalId}:${visitorId}` form was ambiguous, and Munin's own provisional ids contain a colon. Integrations that send no email keep working: the legacy payload is still accepted in that case.

  Adds a partial unique index on `(org_id, lower(email))`, which is what makes the two paths converge rather than race.

  Existing duplicates are merged by the migration rather than left for an operator, because a self-hosted deploy has no one to hand-merge them. The rows are the same human by construction — one address, one org — so only the survivor is a decision, and it is ordered rather than guessed: a real `external_id` beats a provisional `email:<address>` one, then oldest, then id. Every reference is repointed before the losers are deleted, and the keeper backfills its own null `name`/`phone` from them, so nothing is detached and nothing is overwritten. Read receipts are deduplicated to the earliest per message, since `(message_id, end_user_id)` is unique and the same read can sit on the keeper and on two different losers at once. Each merge is announced with a `RAISE NOTICE` naming the address and the surviving id.

### Patch Changes

- Updated dependencies [ace185f]
  - @getmunin/types@5.0.0

## 4.81.0

### Minor Changes

- 42abe67: Analytics: separate the stats per tracker.

  An org with several trackers (marketing site, docs, app) could mint one key per site but only ever read the sum: every query tool aggregated across the whole org, and `analytics_view_events.tracker_id` was written but never read. Search events didn't even record which tracker sent them, so `analytics_list_zero_result_searches` could never be split.

  Every analytics read tool now takes an optional `trackerId` — `analytics_list_top_subjects`, `analytics_list_top_countries`, `analytics_list_traffic_sources`, `analytics_list_referrer_hosts`, `analytics_get_views_over_time`, `analytics_get_subject_engagement`, `analytics_get_funnel`, `analytics_get_contact_journey` and `analytics_list_zero_result_searches`. Omitting it keeps the previous org-wide behaviour; an id that doesn't belong to the org is a `404` rather than an empty result, so a typo can't be misread as "no traffic".

  `analytics_search_events` gains a `tracker_id` column (migration `0068`), stamped by the `/v1/a/s` ingest endpoint from the tracker key. Pre-existing rows and searches Munin ran itself through the CMS delivery API stay NULL and are excluded from tracker-scoped queries. Views recorded through the token-signed CMS entry pixel/beacon carry no tracker either — filter those with `source` instead.

  Analytics export/import now round-trips the tracker foreign key on both event kinds, resolved through the transfer `idMap`, so moving an org between servers no longer flattens per-tracker attribution.

### Patch Changes

- @getmunin/types@4.81.0

## 4.80.1

### Patch Changes

- @getmunin/types@4.80.1

## 4.80.0

### Patch Changes

- 556e620: Redesign Channels and Trackers as card grids matching the Integrations page, and give Trackers real 7-day view stats.

  Channels and Trackers rendered as full-width `<ul><li>` rows while Integrations already shipped a bordered-card grid (`IntegrationCard`/`CardMenu`/`StatusLine`/`CardGrid`), so the three settings pages didn't read as one family. `CardGrid`, `CardMenu`, and `StatusLine` move out of `components/integrations/integration-card.tsx` into a new shared `components/card-kit.tsx`, alongside a new `SettingsCard` shell: mono kind eyebrow (chat/email/SMS/voice — no logo tile, since nothing real would go in one) with the vendor logo + name demoted to footer metadata, serif name with a mono qualifier, an always-visible status line, a one-line description, and a 1.5px amber top rule for anything needing attention (awaiting credentials, never fired). A new `CardGridSkeleton` gives the loading state the same shape as the loaded grid; the Integrations page itself is visually untouched (only its internal imports move), and Channels/Trackers keep their existing `EmptyCallout`/`LoadFailed` empty and error states unchanged.

  Trackers' cards also show a 7-day view count and sparkline per tracker. `analytics_view_events` previously had no way to attribute a view to a specific tracker — the ingest controller resolved the tracker from its API key but discarded the id before calling `recordView` — so this needed a small backend addition: a nullable `trackerId` column (+ index) on `analytics_view_events`, threaded through from the two ingest call sites, a new `AnalyticsService.trackerViewSummaries()` aggregation, and a dashboard-only `GET /v1/analytics/trackers/views-summary` endpoint (kept off the `analytics_*` MCP tool surface deliberately). Phone-number qualifiers (SMS `fromNumber`/`originator`) now format through `libphonenumber-js` instead of showing the raw E.164 string.
  - @getmunin/types@4.80.0

## 4.79.0

### Patch Changes

- ef55960: Fix two voice channel bugs found while testing Threll:

  - Phone calls stored every transcript turn twice. Threll redelivers the full call transcript as a burst of `call.transcript` events shortly after the live turns already streamed in, with no signal distinguishing the redelivery from the original. `ThrellAdapter` now dedupes voice messages on insert via a partial unique index on `(conversation_id, threllCallId, voiceTurnIndex, threllRole)`, so a redelivered turn is dropped instead of creating a second `conv_messages` row — and a second copy mirrored into Slack. The migration also collapses turns already duplicated on existing deploys, keeping the earliest copy of each.
  - A voice call that auto-closed on hangup still looked open everywhere except the dashboard. Both voice adapters closed the conversation with a raw `UPDATE` and emitted only `conversation.voice.call_ended`, which no operator bridge consumes: `conversation.status_changed` never fired, so the Slack thread parent kept rendering the open state with a "Close" button until someone clicked it, and the `skill://crm/extract-contact-from-message` pass that every other close enqueues never ran for voice — the channel most likely to have a name or email volunteered out loud. `ThrellAdapter` and `VapiAdapter` now write call metadata and then route the status transition through `ConvService.changeStatus`, so an auto-close emits the same events, clears human-attention state, releases the runner lease, and enqueues the same follow-up job as a manual close.

- 068fb46: Show voice transcript turns in the order they were spoken.

  Threll redelivers the full call transcript as a burst of `call.transcript` events around `call.ended`, and on a browser voice call that burst is the only delivery — no turns stream in live. Munin handled each webhook the instant it arrived, so nothing was delayed on our side, but `conv_messages.created_at` was left to its `now()` default and so recorded when the webhook was _processed_, not when the turn was spoken. Every read path orders by `created_at`, so a burst that arrived grouped by speaker rendered as every agent turn followed by every caller turn. A real call in the widget produced exactly that.

  `ThrellAdapter` now derives `created_at` from the `turnIndex` Threll already sends, anchored to the call's start (`metadata.voiceStartedAt`, falling back to the conversation's own `created_at` for inbound phone calls). `turnIndex` was already being captured into `metadata.voiceTurnIndex` and never read. It also makes the timestamp idempotent across redeliveries: the turn dedup added alongside this keeps whichever copy inserted first, and an arrival-time `created_at` meant that copy decided where the turn sorted. `handleEnded` no longer deletes `voiceStartedAt`: transcripts and `call.ended` arrive in the same burst with retries, so a straggler processed after the call closed would otherwise re-anchor to a conversation that opened days earlier and scatter those turns through the chat history. Nothing reads the field, so keeping it is free.

  Backdating `created_at` collided with the widget's incremental fetch, which is the only way a rendered conversation ever gains a message: the realtime event carries no body, it just triggers `backfillSince(lastSeenAt)`, and `lastSeenAt` is a monotonic high-water mark. The "Call ended · 00:36" separator is a real message inserted at real time, so it pushed the cursor past the entire call before the transcript burst landed — and every backdated turn then sat below the cursor and was never delivered at all. Ordering the rows correctly in the database would have traded a scrambled transcript for a missing one.

  So `created_at` is now purely the display clock and `conv_messages.ingested_at` (default `clock_timestamp()`) is the arrival clock. The widget's `since` filter and page ordering both move to `ingested_at`, the response carries an explicit `cursor` the client advances instead of inferring one from the last message's `at`, and rows are sorted by `created_at` before serialization. `clock_timestamp()` rather than `now()` because `now()` is fixed for a transaction: a batch that inserts several turns at once — Vapi's end-of-call report does — would tie on the cursor column and let keyset pagination skip rows. The server-computed cursor also advances past a page of internal-only messages, which previously stalled the `while (hasMore)` loop.

  `ui.addMessages` inserts by timestamp instead of appending, so a turn that arrives late but was spoken earlier lands in the right place without waiting for a reload.

  Existing rows inherit `created_at` as their `ingested_at`. The backfill runs inside a `bypass_rls` block because `conv_messages` is FORCE ROW LEVEL SECURITY, which applies to the table owner too — without it the `UPDATE` matches nothing on a live deploy while a fresh CI database, where the policies are applied only after migrations run, looks green.

  Vapi has the same display-ordering defect and is untouched here: `handleEndOfCallReport` inserts every turn of a report inside one transaction, so all of them share a `created_at` and `ORDER BY created_at` breaks ties arbitrarily.
  - @getmunin/types@4.79.0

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

- fdf6734: Give every locale variant of a CMS entry its own slug.

  `cms_entries` was already unique per `(collection, slug, locale)`, so a Norwegian row with slug `varlansering-2026` next to an English `spring-launch-2026` always stored fine. What blocked it was identity: the shared slug _was_ the link between locale variants — `skill://cms/localize-entry` told agents to create siblings with the same slug — so the moment the slugs diverged there was no way to answer "what are the other languages of this entry?". That question drives `hreflang`, language switchers, "which locales are still missing", and any decision about fallback.

  Entries now carry `translation_group_id`. Variants share it, `(org, group, locale)` is unique, and no locale in a group is privileged — which matters because `cms_set_default_locale` can flip the default at any time, and a parent/child model would have made that a data migration. Slug and group are independent: a shared slug across locales is now a stylistic choice (fine for product codes, wrong for prose) rather than the mechanism.

  `cms_create_entry` takes `translationOf` — the id of any entry in the group to join — and pre-checks the locale so a second `nb` variant conflicts with `cms_translation_conflict` instead of poisoning the request transaction into a bare 500. `cms_list_entry_translations` returns every variant with its own slug and status. `cms_link_translation` joins two entries that were authored separately and should have been linked; `cms_unlink_translation` undoes a wrong link by minting a fresh group of one. Changing an entry's `locale` through `cms_update_entry` gets the same group pre-check.

  The delivery API adds `_locales: [{ locale, slug }, …]` to a published entry — every _published_ variant in its group, which is what `hreflang` and a language switcher need, and which drafts never enter. It still matches on both slug and locale, and a pair with no published row is still a `404`: `skill://cms/localize-entry` claimed a server-side fallback to the default locale that the controller never implemented, and the honest fix is documenting the `404` rather than shipping the fallback. Serving English under a Norwegian URL is worse than a miss, and `_locales` lets a frontend redirect deliberately.

  Export/import keeps variants linked: `translationGroupId` rides along in the payload and is remapped to local groups on import. Payloads written before this change fall back to grouping by `(collection, slug)` — the old convention — and a variant whose target group already holds its locale is imported standalone with a warning rather than failing the import.

  Migration `0062_cms_entry_translation_groups` backfills the same way, deriving the group id from `(collection_id, slug)` so it is idempotent and identical across environments. It sets `app.bypass_rls` inside the backfill: `cms_entries` is `FORCE ROW LEVEL SECURITY` and no `app.org_id` is set during a migration, so without it the `UPDATE` matches zero rows on a real deploy while a fresh CI database looks green.

- 59634b2: Let `conv_list_conversations` express the curation sweep's eligibility rule.

  `skill://kb/review-content` told the sweep agent to scope to "the last 7 days of resolved handovers" and to pass `since` to `conv_list_conversations`. That tool had no `since` and no handover filter, so both rules were prose the agent could skip — and on 2 August the weekly sweep skipped both, drafting KB candidates from six-week-old conversations that never had a handover at all.

  Worse, the field the skill named as the handover signal does not survive the handover. It claimed `needsHumanAttentionAt` "is set whenever the conversation was _ever_ flagged, even if the flag has since been cleared". Both clear paths — a non-internal staff reply, and closing the conversation — set `needsHumanAttention = false` **and** `needsHumanAttentionAt = null`. A resolved handover was indistinguishable from a conversation the agent handled alone.

  `conv_conversations.handover_resolved_at` is stamped when the flag clears (only for rows that were actually flagged) and nulled when a handover is re-requested. `conv_list_conversations` gains:

  - `handover: 'active' | 'resolved' | 'never'` — waiting on a human, answered and cleared, or no handover on record.
  - `since` — ISO 8601; keeps conversations whose `lastMessageAt` is at or after it. A malformed value is a `conv_invalid` error, not a 500.

  `handoverResolvedAt` is on the conversation DTO. It is null for everything resolved before this migration — there is nothing to backfill, since the timestamp was being erased — so old conversations do not appear under `handover: 'resolved'`. The skill says so, and the sweep prompt now names the exact call.

- 992f78a: Make a dismissed KB curation candidate stay dismissed.

  Candidates are `kb_documents` rows that are deleted on dismiss and on publish, and the only thing stopping a curation pass from refiling a source conversation was a candidate still sitting in `kb-curation-inbox`. Empty the inbox — review a batch, publish two, dismiss the rest — and the next weekly sweep redrafts the same conversations from scratch. That happened in production: candidates reviewed on 26 July came back on 2 August, six weeks after the conversations themselves.

  `kb_curation_decisions` records one row per decision (`dismissed` or `published`) with the reason, the deciding actor, and the published document when there is one. Rows outlive the candidate and the source conversation. `kb_propose_curation_candidate` now pre-checks the source conversation and throws `kb_curation_decided` when one exists, so the gate is enforced in the service rather than described in the skill — the "last 7 days" and "resolved handovers only" rules were prose-only, and the sweep that produced those drafts honored neither.

  Blocking is coarse and permanent, matching `crm_merge_proposals`: one decision retires the whole conversation, and there is no un-dismiss. Title matching would lose to rewording — the June and August drafts of the same answer had different titles. Something genuinely new from a decided conversation goes in with `kb_create_document`.

  New tools: `kb_dismiss_curation_candidate` (deletes the draft, records the decision, takes an optional `reason` and the reviewed `ifVersion`) and `kb_list_curation_decisions` (filter by `outcome` or `sourceConversationId`). Dismissing with `kb_delete_document` still records a reasonless decision, so the Slack button, the dashboard drawer and the Inspector panel are all covered by the same choke point in `removeDocument`.

  `POST /v1/kb/curation/candidates/:id/dismiss` accepts `reason` and `ifVersion`; `KbCurationDecidedError` maps to a 409 there. The dashboard drawer and the panel now say the dismissal is permanent.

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

- Updated dependencies [5802b45]
- Updated dependencies [180727a]
  - @getmunin/types@4.78.0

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

### Patch Changes

- Updated dependencies [cfa7b4f]
  - @getmunin/types@4.77.0

## 4.76.0

### Patch Changes

- Updated dependencies [1461e0e]
  - @getmunin/types@4.76.0

## 4.75.0

### Patch Changes

- Updated dependencies [c5a05c5]
- Updated dependencies [c5a05c5]
  - @getmunin/types@4.75.0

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

### Patch Changes

- Updated dependencies [cad7227]
  - @getmunin/types@4.74.0

## 4.73.0

### Patch Changes

- Updated dependencies [0ac33df]
  - @getmunin/types@4.73.0

## 4.72.0

### Patch Changes

- @getmunin/types@4.72.0

## 4.71.0

### Minor Changes

- 426a66e: CMS: keep the master, serve derivatives. Image assets now carry a ladder of WebP renditions and the delivery API hands out the light one.

  Until now an asset was delivered exactly as uploaded. The dashboard downscaled client-side before upload, but every other path — `cms_upload_asset_from_base64`, `cms_upload_asset_from_url`, presigned uploads, and generated images — stored whatever bytes arrived and served them verbatim. A 2.2MB PNG hero and a 99KB hand-uploaded JPEG could sit in the same library with no policy between them.

  - `cms_assets` gains `width`, `height`, `variants`, and `variants_version`. Variants are derived state: the original upload is always preserved as the master at `public_url`.
  - Uploads derive renditions at 320/640/1024/1536/2048px plus one full-size recompress (capped at 2560px), skipping any width at or above the source so nothing is ever upscaled. WebP at quality 80. For a 1536×1024 master the whole ladder costs ~10% of the master's bytes.
  - The delivery API rewrites inline `asset://` tokens to the widest variant instead of the master, and `AssetSummary` (typed asset fields and the `_assets` sidecar) now carries `width`, `height`, and the full variant list so consumers can build a `srcset`. Assets without variants keep resolving to the master, so nothing breaks while the library converges.
  - Generation is not a one-shot backfill. The existing CMS worker reconciles any asset below the current ladder version, which covers assets that predate this change, presigned uploads whose bytes arrived late, and generation that failed on the upload path. Changing the ladder later is a version bump rather than a new migration script, and generation on upload is therefore an optimisation rather than a correctness requirement.
  - Non-images and undecodable bytes are settled once so the worker stops reclaiming them. Batch size is tunable with `MUNIN_CMS_VARIANT_BATCH` (default 10 per tick).

### Patch Changes

- 5b49ac1: Slack outreach approvals now thread per campaign instead of posting one standalone message per draft: a parent message carries a live pending count (flipping to an all-handled banner at zero, with one parent per campaign per UTC day, so daily waves never land in a buried thread), each draft posts as a compact thread reply with a shorter body preview, and a new _View full draft_ button opens the complete subject and body in a Slack modal so reviewing no longer requires the dashboard.
- Updated dependencies [426a66e]
  - @getmunin/types@4.71.0

## 4.70.1

### Patch Changes

- @getmunin/types@4.70.1

## 4.70.0

### Minor Changes

- e123820: Add `outreach_revise_proposal` and `outreach_withdraw_proposal`, the two agent-side corrections to a pending outreach draft.

  `outreach_revise_proposal` rewrites the draft in place on the same proposal id — the contact and campaign are fixed, since a different recipient is a different proposal. A `reason` is required and the revision is recorded (`revisionCount`, `lastRevisedAt`, `lastRevisionReason`, revising actor), so an edit can never be silent. Proposals now also record the first time a human opens them for review; when a revision lands after someone else has already read the draft, `revisedAfterReviewAt` is stamped and both the dashboard review drawer and the MCP Apps inspector panel warn the reviewer that Wednesday's text is not the text they read on Monday.

  `outreach_withdraw_proposal` lets a curator retract its own pending draft — a duplicate, a prospect who turned out not to qualify, a bounced address — under a new terminal `withdrawn` status. Withdrawal is deliberately neutral: it does not suppress the contact, does not touch consent, and does not stop a campaign sequence, so a withdrawn follow-up leaves that step eligible again where a dismissed one ends the sequence for good. Slack approval cards resolve as withdrawn, and `skill://outreach/review-proposals` documents when each of the four verbs applies.

### Patch Changes

- Updated dependencies [e123820]
  - @getmunin/types@4.70.0

## 4.69.3

### Patch Changes

- @getmunin/types@4.69.3

## 4.69.2

### Patch Changes

- @getmunin/types@4.69.2

## 4.69.1

### Patch Changes

- @getmunin/types@4.69.1

## 4.69.0

### Minor Changes

- 18dc6a6: Slack approval notifications: pending CRM merge proposals, outreach drafts, and KB curation candidates now post to Slack with approve/dismiss buttons, and the message updates in place once the item is decided anywhere. New optional `approvals` channel route (`slack_set_routing` with `purpose: "approvals"`), falling back to escalations, then default. KB curation now emits `kb.curation_candidate.proposed/published/dismissed` events, and the CRM merge events `crm.merge_proposal.applied/dismissed` join the public event catalog. Adds the `slack_notification_links` table and a `subject_key` ordering column on `slack_deliveries` (migration 0055).

### Patch Changes

- Updated dependencies [18dc6a6]
- Updated dependencies [6f31549]
  - @getmunin/types@4.69.0

## 4.68.0

### Minor Changes

- 1482bbe: Connectors trunk: encrypted `connector_connections` storage behind a vendor-adapter registry, `connectors_*` admin MCP tools (list vendors, CRUD, credential test), `connectors:read`/`connectors:write` scopes, and the shared scope/identity helpers domain modules (commerce, bookings) build their typed read surfaces on.
- 8da0e90: Connectors management UI and secure credential handoff. The Integrations settings page gains a Data connectors section to list, add, test, and remove connections. Secrets can be entered inline or handed off: creating a connection without its secret returns a one-time link (`/connect/credentials`) a human opens to enter credentials in the dashboard, so secrets never pass through an agent conversation. Backed by a generic `credential_requests` handoff primitive (reusable by other MCP-set-up integrations) and a `/v1/connectors` control-plane API.
- 491186c: Multi-step outreach sequences. Campaigns can define ordered `sequenceSteps` (wait period + drafting brief per step, email campaigns only); a daily curator sweep (`skill://outreach/draft-followup-email`, `MUNIN_CURATOR_OUTREACH_FOLLOWUP_CRON`) finds conversations whose next step is due via the new `outreach_list_due_followups` tool and files `kind: 'followup'` proposals with `outreach_propose_followup` into the existing human review queue. Any inbound reply permanently stops a sequence (the reply flow takes over), as does unsubscribe/suppression or dismissing a follow-up draft. Follow-ups thread into the initial's conversation with no subject or unsubscribe footer, and export/import round-trips sequences.
- cdff1ad: Slack integration phase 3: claim/close buttons, live parent state, source-channel routing

  The thread parent message becomes interactive: Claim and Close buttons (Reopen once resolved) plus a live status line (status, claimed-by, assigned-to, needs-attention) that updates via `chat.update` as conversation events flow through the mirror. A signed interactivity endpoint (`POST /v1/slack/interactivity`) maps button clicks onto the existing service paths — `ConversationClaimsService.claim` and `conv_change_status` — as the clicking teammate, with the same account-linking rule and ephemeral rejections as thread replies (including "already claimed by someone else").

  Routing gains source-channel overrides: `slack_set_routing` with `convChannelId` mirrors conversations from one Munin conversation channel into their own Slack channel (widget → #support-chat, email → #support-email) while everything else keeps the default. Migration `0051_slack_route_overrides` adds the column and reworks the route uniques. Also fixes a phase-1 gap where routing two purposes at the same Slack channel surfaced as a bare 500 instead of a conflict.

  The Slack app manifest gains the interactivity request URL (`/v1/slack/interactivity`).

- 8037e74: Slack integration phase 1: mirror conversations into Slack threads (operator surface)

  - New `slack` module: per-org workspace connection via Slack OAuth (deployment-level app credentials in `SLACK_CLIENT_ID`/`SLACK_CLIENT_SECRET`), channel routing, and a bridge worker that projects conversation events (`created`, messages, status, assign/claim, handover) into one Slack thread per conversation. Handover requests additionally alert a configurable escalations channel with an optional mention.
  - The bridge registers an `EventSink` on `WebhookDispatcher` (contract introduced in the integration foundations release) — deliveries are enqueued transactionally with the emitted event; the webhooks queue and the Slack bridge are peer consumers.
  - New tables (`slack_integrations`, `slack_channel_routes`, `slack_conversation_links`, `slack_message_links`, `slack_user_links`, `slack_deliveries`) with RLS; a Slack channel can only mirror one org (`(team_id, slack_channel_id)` unique), so one workspace can serve multiple orgs.
  - Admin MCP tools `slack_get_install_url`, `slack_get_status`, `slack_set_routing`, `slack_test`, `slack_disconnect` (scopes `slack:read`/`slack:write`), the `skill://slack/connect-slack` setup skill with the app manifest, `/v1/slack` control endpoints, and a Slack card under AI settings → Integrations.

  Reply-from-Slack and interactive claim/close buttons are follow-up phases; message links already dedupe both directions to keep the loop-prevention invariant.

### Patch Changes

- Updated dependencies [491186c]
  - @getmunin/types@4.68.0

## 4.67.2

### Patch Changes

- @getmunin/types@4.67.2

## 4.67.1

### Patch Changes

- @getmunin/types@4.67.1

## 4.67.0

### Patch Changes

- @getmunin/types@4.67.0

## 4.66.1

### Patch Changes

- @getmunin/types@4.66.1

## 4.66.0

### Patch Changes

- @getmunin/types@4.66.0

## 4.65.0

### Patch Changes

- @getmunin/types@4.65.0

## 4.64.0

### Patch Changes

- @getmunin/types@4.64.0

## 4.63.1

### Patch Changes

- @getmunin/types@4.63.1

## 4.63.0

### Minor Changes

- 834138e: outreach: stop re-drafting already-contacted prospects + add per-campaign automation switches

  - `outreach_propose_initial` now refuses a fresh first-touch when the contact already has a `sent` or `approved` initial proposal in that campaign (previously dedup only covered pending drafts, so the weekly curator could re-draft someone who was already emailed). `dismissed`/`failed` proposals still allow a re-draft.
  - New `outreach_campaigns` columns `auto_draft_initial` (default `false`) and `auto_draft_replies` (default `true`), exposed on `outreach_create_campaign` / `outreach_update_campaign` / `outreach_list_campaigns`. The weekly first-touch curator only drafts for campaigns with `autoDraftInitial = true`, and inbound prospect replies are auto-drafted only when `autoDraftReplies = true`. Existing campaigns keep auto-replies but must opt in to automated first-touch.

### Patch Changes

- @getmunin/types@4.63.0

## 4.62.1

### Patch Changes

- 81e91ae: Fix the `cms_asset_references` migration (0048) being silently skipped on
  existing databases. Its journal `when` timestamp was lower than the preceding
  migration's, and drizzle only applies migrations whose timestamp is newer than
  the latest one already recorded — so on any database already past 0047 the
  table was never created, and the follow-up RLS step failed with
  `relation "cms_asset_references" does not exist`. Fresh databases (CI) applied
  everything in order, which is why it passed review.

  The timestamp is corrected, the migration is made idempotent (so a database
  that already applied the broken version re-runs it as a no-op), and a new test
  asserts journal `when` timestamps strictly increase with idx to catch this
  class of bug before release.
  - @getmunin/types@4.62.1

## 4.62.0

### Minor Changes

- 4d7d83a: CMS: support inline images in entry bodies. Embed an `asset://<assetId>` reference inside a `markdown`/`rich_text` field and the delivery API, `cms_get_entry`, and `cms_search` resolve it to the asset's `publicUrl` plus an `_assets` sidecar map. Inline references are validated on write (an unknown or unconfirmed asset is rejected). Asset references — inline and typed fields alike — are now tracked, so `cms_delete_asset` refuses to delete an asset still in use, and a new `cms_list_asset_usage` tool reports which entries reference an asset.

### Patch Changes

- @getmunin/types@4.62.0

## 4.61.1

### Patch Changes

- @getmunin/types@4.61.1

## 4.61.0

### Minor Changes

- 86bf3d0: Add `analytics_get_funnel`: an admin MCP tool that computes ordered conversion funnels (per-step visitor counts, conversion and drop-off rates) from page-view events. Steps match by `subjectType`/`subjectId` and/or a `pathLike` pattern, are strictly ordered, and support an optional per-step time budget (`stepWindowHours`). Visitors are grouped by their identified end-user when known (else their anonymous `visitor_id`), so a journey crossing the anonymous → identified boundary isn't double-counted.

  `analytics_get_contact_journey` now resolves the `visitor_id → end_user` link at read time, so a contact's page-views and searches recorded _before_ they identified are included retroactively (no backfill).

  Adds an `analytics_view_events (org_id, visitor_id, created_at)` index to back visitor-grouped scans.

### Patch Changes

- @getmunin/types@4.61.0

## 4.60.0

### Patch Changes

- @getmunin/types@4.60.0

## 4.59.2

### Patch Changes

- e5f7d98: fix(db): backfill OAuth token reference_id under bypass_rls

  Migration `0045` backfilled `oauth_refresh_token.reference_id` (and access tokens) by joining `org_members`, but that table has `FORCE ROW LEVEL SECURITY`. Real deploys run migrations as the database **owner** (Scaleway RDB has no Postgres superuser), and `FORCE` RLS applies to the owner — so without `app.bypass_rls` set, the `org_members` join saw zero rows and the backfill silently updated nothing, leaving every existing OAuth agent unpinned and hidden from the flock. (It only appeared to work in tests, which run as a superuser that bypasses RLS.)

  `0046` re-runs the backfill inside a `DO` block that sets `app.bypass_rls` first, so it works under the owner role too.
  - @getmunin/types@4.59.2

## 4.59.1

### Patch Changes

- b8c162b: feat(oauth): pin OAuth/MCP agent connections to an organization

  OAuth agents used to float to the user's current default org, resolved live on every request — so the flock listed an agent under whichever org happened to be default, switching the default silently retargeted live agents, and revoke was user-global.

  Connections are now pinned to a specific org at consent time via BetterAuth's `consentReferenceId`, which persists the org as `reference_id` on the refresh token and as an `org_id` claim on the issued JWT access token (carried forward on refresh). The credential resolvers read that pinned org and require the user to still be a member of it — removing someone from an org now kills their agents there. Tokens issued before this change fall back to the default org and are backfilled by a migration.

  As a result the flock is truthful per-org (lists only agents pinned to the calling org) and revoke is org-scoped (only revokes grants pinned to the caller's org, leaving the same user's other-org agents alone). Which org an agent binds to is the user's active org at consent time, set with the existing topbar org switcher.
  - @getmunin/types@4.59.1

## 4.59.0

### Minor Changes

- 2e3b87a: feat(conv): per-channel default agent mode

  Add `defaultAgentMode` (`auto` | `draft_only` | `off`) to conversation channels. New conversations inherit the channel's mode when no explicit mode is passed — including inbound replies that fail threading and open a fresh conversation. Set an outreach-only inbox to `draft_only` so prospect replies are always drafted for human approval and never auto-sent, even when threading can't link the reply to its originating conversation. Configurable via `conv_setup_email_channel` and the email channel dialog.

### Patch Changes

- Updated dependencies [2e3b87a]
  - @getmunin/types@4.59.0

## 4.58.0

### Patch Changes

- Updated dependencies [3d91858]
  - @getmunin/types@4.58.0

## 4.57.1

### Patch Changes

- @getmunin/types@4.57.1

## 4.57.0

### Patch Changes

- @getmunin/types@4.57.0

## 4.56.1

### Patch Changes

- @getmunin/types@4.56.1

## 4.56.0

### Patch Changes

- @getmunin/types@4.56.0

## 4.55.0

### Patch Changes

- @getmunin/types@4.55.0

## 4.54.0

### Patch Changes

- @getmunin/types@4.54.0

## 4.53.0

### Minor Changes

- 95f2983: Prioritize interactive onboarding work over background curator jobs. Curator jobs now carry a `priority` (default `0`), and the claim path orders by `priority DESC, next_attempt_at ASC` so a user-initiated website import (`task://web/scrape-website`, priority `100`) is claimed ahead of a backlog of older scheduled `skill://` sweeps instead of waiting behind them. Priority is derived centrally via `priorityFor(uri)` and can be overridden per-enqueue; a partial index keeps the claim path index-served.
- 82fef68: Redesign the onboarding "Lift-off" summary's website-import section into three real states — importing, failed, and succeeded — driven by live crawl progress.

  The web crawler now emits incremental progress (`{ total, done, recentPaths }`) as it reads pages; the runner persists it to a new nullable `curator_jobs.progress` column (throttled, best-effort), and the curator-job DTO surfaces it via `GET /v1/curator/jobs/:id`. The summary screen polls that to show a live `done / total` counter, a progress bar, and the paths being read while importing; the imported page count and duration on success; and the failure reason plus an inline **Retry import** on failure. A new internal `POST /v1/curator/jobs/:id/progress` endpoint backs the out-of-process runner path.

  Also align the full-screen loading screens with the page background: `AuthLoading` (and the root route loader) now paint `bg-bone` so the loader no longer flashes the lighter paper surface before the bone-backed page resolves.

### Patch Changes

- Updated dependencies [95f2983]
- Updated dependencies [82fef68]
  - @getmunin/types@4.53.0

## 4.52.1

### Patch Changes

- @getmunin/types@4.52.1

## 4.52.0

### Patch Changes

- @getmunin/types@4.52.0

## 4.51.4

### Patch Changes

- @getmunin/types@4.51.4

## 4.51.3

### Patch Changes

- Updated dependencies [139d00e]
  - @getmunin/types@4.51.3

## 4.51.2

### Patch Changes

- @getmunin/types@4.51.2

## 4.51.1

### Patch Changes

- @getmunin/types@4.51.1

## 4.51.0

### Patch Changes

- @getmunin/types@4.51.0

## 4.50.1

### Patch Changes

- @getmunin/types@4.50.1

## 4.50.0

### Patch Changes

- Updated dependencies [3f034de]
  - @getmunin/types@4.50.0

## 4.49.0

### Patch Changes

- @getmunin/types@4.49.0

## 4.48.0

### Patch Changes

- Updated dependencies [dc70c67]
  - @getmunin/types@4.48.0

## 4.47.0

### Patch Changes

- @getmunin/types@4.47.0

## 4.46.0

### Patch Changes

- @getmunin/types@4.46.0

## 4.45.1

### Patch Changes

- @getmunin/types@4.45.1

## 4.45.0

### Patch Changes

- @getmunin/types@4.45.0

## 4.44.1

### Patch Changes

- @getmunin/types@4.44.1

## 4.44.0

### Patch Changes

- @getmunin/types@4.44.0

## 4.43.2

### Patch Changes

- @getmunin/types@4.43.2

## 4.43.1

### Patch Changes

- @getmunin/types@4.43.1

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

### Patch Changes

- Updated dependencies [3858d3e]
  - @getmunin/types@4.43.0

## 4.42.0

### Patch Changes

- 205e1eb: Repair the drizzle migration snapshot chain so `drizzle-kit generate` works again. Snapshots `0003-0005` were byte-identical duplicates with the same `prevId`, which made drizzle-kit abort with a collision error; snapshots for `0006-0038` were never written because migrations after `#22` have been hand-authored. Result: nobody on the team has been able to run the generator, and any hand-written migration risks conflicting with what drizzle would have produced.

  Fix: delete the three duplicate snapshots and add a fresh `0038_snapshot.json` generated from the current `schema.ts`, with `prevId` chained to `0002`. drizzle-kit's snapshot validation only enforces parseability and no-duplicate-`prevId`, and the generator diffs against the lex-last snapshot — so this is sufficient to restore `db:generate`. `_journal.json` and all `.sql` files are untouched; `drizzle-orm`'s migrator never reads snapshots, so `db:migrate` behavior is unchanged for both fresh installs and existing databases.
  - @getmunin/types@4.42.0

## 4.41.1

### Patch Changes

- @getmunin/types@4.41.1

## 4.41.0

### Minor Changes

- 145dbd9: Add optional server-side country resolution on `analytics_view_events`.
  - New nullable `country` column (ISO 3166-1 alpha-2) on `analytics_view_events`. Backfill is not done — historical rows stay NULL.
  - New `GeoIpService` (in `@getmunin/backend-core`) wraps a local MaxMind-format `.mmdb` reader via the `maxmind` npm package. The reader memory-maps the file at boot, so per-request lookups are O(µs) and involve no network calls.
  - The `AnalyticsTrackerController` resolves `req.ip` to a country at both the pixel (`GET /v1/a/t/:key.gif`) and beacon (`POST /v1/a/t`) ingest paths. The IP is consumed only here and never persisted — only the 2-char country lands on the row.
  - New MCP tool `analytics_top_countries` for the visitors-by-country query.
  - Zero-config by default: without `MUNIN_GEOIP_DB_PATH` set, `GeoIpService` logs `geoip.disabled` at boot and returns null for every lookup, so ingest still works and the column simply stays NULL. With the env var pointing at a valid `.mmdb`, country starts populating immediately.

  No dependency on a hosted geo API — the lookup happens entirely in-process. Both MaxMind GeoLite2-Country and DB-IP Country Lite are compatible file formats.

### Patch Changes

- @getmunin/types@4.41.0

## 4.40.4

### Patch Changes

- @getmunin/types@4.40.4

## 4.40.3

### Patch Changes

- @getmunin/types@4.40.3

## 4.40.2

### Patch Changes

- @getmunin/types@4.40.2

## 4.40.1

### Patch Changes

- 706d8c9: CodeQL cleanup: drop the `Math.random` session-id fallback in the chat widget (modern browsers always have `crypto.randomUUID`/`getRandomValues`), tighten the HTML-stripping regexes used by the web crawler and widget email fallback so nested/whitespaced `</script>` tags don't slip through, and rejection-sample in `makeId` to remove the modulo bias on the cryptographic random source.
  - @getmunin/types@4.40.1

## 4.40.0

### Minor Changes

- 547a97b: Drop the legacy `oauth_clients` (plural) table and its dormant FK column `tokens.oauth_client_id`.

  `oauth_clients` predates the BetterAuth OAuth provider plugin we adopted in migration 0017/0018. Since then the real OAuth client model has lived in `oauth_client` (singular) — that's the table the consent page reads from, the table DCR writes into, and the table FK'd by `oauth_access_token` / `oauth_refresh_token` / `oauth_consent`. The legacy `oauth_clients` was kept around because `tokens.oauth_client_id` had an FK pointing at it, but nothing has ever written either side: BetterAuth uses its own table, and `tokens.oauth_client_id` has only ever held NULL.

  Both `oauth_clients` and `tokens.oauth_client_id` were verified empty in dev and prod before the drop. The new migration `0037_drop_legacy_oauth_clients.sql` drops the FK, the column, the index, and the table; `src/sql/rls.sql` loses the matching RLS block; `schema.ts` loses the `oauthClients` export and the `oauthClientId` field on `tokens`.

  No application-level changes — nothing referenced the dropped column or table.

### Patch Changes

- @getmunin/types@4.40.0

## 4.39.0

### Patch Changes

- @getmunin/types@4.39.0

## 4.38.0

### Patch Changes

- @getmunin/types@4.38.0

## 4.37.0

### Patch Changes

- @getmunin/types@4.37.0

## 4.36.0

### Patch Changes

- @getmunin/types@4.36.0

## 4.35.0

### Minor Changes

- 73320e2: Add a drop-in tracker script for arbitrary web pages — same ergonomics as the chat widget. `analytics_create_tracker` mints a public `mn_track_*` API key, then a single `<script async src=".../v1/a/tracker.js" data-key="mn_track_…">` tag auto-fires page views, tracks dwell on `pagehide`, and exposes `window.mn.track(subjectId, attrs)` for SPA route changes. Events land in `analytics_view_events` with `source='tracker'`. Tracker keys are write-only and org-scoped — safe to embed in browsers.

  Also adds three admin read tools: `analytics_top_subjects` (most-viewed pages/entries), `analytics_subject_engagement` (views/dwell/depth for one subject), `analytics_zero_result_searches` (queries readers asked that returned nothing — the best "what to write next" signal). The `cms/review-stale-entries` skill now consults `analytics_subject_engagement` to judge refresh-vs-archive instead of relying on inbound references alone; a new `skill://analytics/track-website-traffic` walks operators through the full setup.

### Patch Changes

- @getmunin/types@4.35.0

## 4.34.0

### Minor Changes

- 290472e: Add an `analytics` module that records page-view and search events for any consumer surface. Two ingress paths: a 1×1 GIF pixel at `GET /v1/a/v/:token.gif` and a JSON beacon at `POST /v1/a/v`. Both anonymous, throttled, bot-UA filtered, and gated by an HMAC-signed view token bound to `(orgId, subjectType, subjectId)` so callers can't spoof arbitrary subjects. Events land in two new polymorphic tables (`analytics_view_events`, `analytics_search_events`) keyed by `subject_type` (`'cms_entry'` today, `'landing'`/`'dashboard_route'`/… later) — no per-consumer schema churn.

  CMS delivery wires in as the first consumer: every entry and list item from `/v1/cms/{orgId}/...` now ships with a `_tracking: { pixelUrl, beaconUrl }` block (suppressible via `?tracking=0`), and the public `/search` endpoint logs every query plus its `result_count` for "what to write next" analysis (zero-result queries are indexed for fast lookup).

  Also: the email open pixel and the new CMS tracking URLs both now build off `MUNIN_API_URL` via a new `readApiBaseUrl()` helper, fixing a latent bug where pixels were minted against the MCP host on split-host deployments (`api.*` vs `mcp.*` subdomains). The unused `readPublicBaseUrl()` shim is removed, and `MUNIN_API_URL` is documented in `.env.example` under the Backend section.

- 8d25fee: **`@getmunin/db` — configurable connection pool size.** `createDb` now accepts a `poolMax` option, and falls back to the `MUNIN_DB_POOL_MAX` env var when none is passed. Lets self-hosters and cloud operators size the per-process pool against their Postgres `max_connections` budget without forking the package. Invalid values (non-positive integers, non-numeric strings) throw at startup so configuration mistakes fail fast instead of silently degrading. Default behavior unchanged — when neither is set, postgres-js' default (10) still applies.

### Patch Changes

- @getmunin/types@4.34.0

## 4.33.0

### Patch Changes

- @getmunin/types@4.33.0

## 4.32.0

### Patch Changes

- Updated dependencies [03d62af]
  - @getmunin/types@4.32.0

## 4.31.0

### Patch Changes

- @getmunin/types@4.31.0

## 4.30.0

### Patch Changes

- @getmunin/types@4.30.0

## 4.29.2

### Patch Changes

- @getmunin/types@4.29.2

## 4.29.1

### Patch Changes

- @getmunin/types@4.29.1

## 4.29.0

### Minor Changes

- bc0d601: Introduces `org_alerts`, a first-class operational alerts surface (new `system_alerts_*` MCP tools, `GET /v1/system/alerts`, `org_alert.opened|resolved|acknowledged` realtime events). LLM-provider and channel-inbound failure paths now write to alerts instead of dedicated `last_error` columns on `agent_health` / `conv_inbound_state`, which are dropped. The dashboard banner reads from the alerts feed and renders per-source CTAs.

  Auto-deactivates an inbound poll channel after 5 consecutive failures: `conv_channels.active` flips to `false` (so the worker stops hammering broken credentials), the existing alert metadata records `deactivatedAt` + `attemptCount`, and the channels settings page renders an `ACTIVATE` button. `POST /v1/conversations/channels/:id/activate` re-enables the channel and resolves the alert.

  Also fixes an `imapflow` crash loop in the email adapter: a late TLS socket error after `tick()` returned was emitted with no listener attached, terminating the Node process. The adapter now attaches an `error` listener at construction and tears down the client on `connect()` failure.

### Patch Changes

- @getmunin/types@4.29.0

## 4.28.0

### Patch Changes

- @getmunin/types@4.28.0

## 4.27.1

### Patch Changes

- @getmunin/types@4.27.1

## 4.27.0

### Patch Changes

- 24905e6: **Security**: enable RLS on `org_members`.

  `org_members` was the last org-scoped table without a tenant-isolation policy.
  The composite `(org_id, user_id)` primary key meant correct controllers couldn't
  return cross-org rows by accident, but the database stopped catching mistakes —
  any future controller that forgot the WHERE clause would leak membership info
  across tenants. The meta-test in `rls.test.ts` was suppressed with an
  exemption.

  This patch:
  - Adds a `tenant_isolation` policy on `org_members` mirroring the other
    org-scoped tables (`org_id = app_org_id() OR app_bypass_rls()`).
  - Wraps the three structurally cross-org reads (OAuth credential resolver,
    JWT credential resolver, session credential resolver, signup) in a
    `bypass_rls` transaction — they filter by `user_id` and run before
    `TenancyInterceptor` sets `app.org_id`, so they could not satisfy a strict
    policy. Introduces a shared `readMembershipsForUser` helper in
    `@getmunin/core` so the three sites stay consistent.
  - Drops the `org_members` exemption from the "every org_id table has RLS"
    meta-test.

  Migrations are idempotent and re-apply `rls.sql` on each run, so existing
  deployments pick up the policy on next migrate.
  - @getmunin/types@4.27.0

## 4.26.0

### Patch Changes

- @getmunin/types@4.26.0

## 4.25.0

### Patch Changes

- 7ddf932: **Security**: address four audit findings.
  - **High**: gate every sensitive control-plane endpoint on owner/admin role (webhooks, conversation channels, agent-config, org/assistant PATCH, etc.). Previously any signed-in member could rotate widget keys, change LLM provider credentials, or create event-exfiltrating webhooks.
  - **High**: agent provider URLs (`providerBaseUrl`) now route through `safeFetch` (blocks private/loopback/link-local hosts) and reject `http://` unless `MUNIN_SSRF_ALLOW_PRIVATE` is set. Closes the SSRF + credential-exfil path that let a misconfigured base URL leak the provider API key.
  - **High**: add RLS policy on `conv_widget_email_fallbacks` (the ledger had `org_id` but no policy). Plus a meta-test in `rls.test.ts` that fails when any `org_id`-bearing table is missing RLS.
  - **Medium**: expand role-coverage integration tests to cover the newly-gated endpoints (webhooks, conv channels, org/assistant PATCH).

  **Ergonomics**: introduce `@RequireRole(...)` / `@RequireActorType(...)` decorators + a single `RoleGuard` to replace inline `assertOwnerOrAdmin(...)` calls scattered across ~13 controllers. Conditional / body-dependent checks (`members:patch`) stay inline.
  - @getmunin/types@4.25.0

## 4.24.3

### Patch Changes

- @getmunin/types@4.24.3

## 4.24.2

### Patch Changes

- @getmunin/types@4.24.2

## 4.24.1

### Patch Changes

- f96c899: Make the embedding HNSW index creation in `kb.sql` and `cms.sql` opclass-aware.

  Postgres `CREATE INDEX IF NOT EXISTS` parses and validates the operator class against the column type _before_ the name-existence check fires, so once a deployment had switched the embedding column to `halfvec` (via `MUNIN_EMBEDDING_DIMENSIONS > 2000`), every subsequent `runMigrations` call errored with `operator class "vector_cosine_ops" does not accept data type halfvec` — even though the index already existed. That includes every `pnpm migrate` on container redeploy.

  Wrap each index creation in a `DO` block that inspects `information_schema.columns` for the actual `udt_name` (`vector` vs `halfvec`) and picks the matching opclass (`vector_cosine_ops` or `halfvec_cosine_ops`). The result is identical for the default OSS schema (`vector(1536)`) and unblocks deployments running at `halfvec(dim)`.
  - @getmunin/types@4.24.1

## 4.24.0

### Minor Changes

- ef55e18: Make the embedding vector dimension a deploy-time parameter.

  `OpenAIEmbeddingProvider` now accepts an optional `dimensions` field that is sent in the request body (honored by `text-embedding-3-*` and Scaleway's `qwen3-embedding-8b`) and enforced on the response — Matryoshka-truncated and L2-renormalized if the upstream returns a larger vector. The factory reads `OPENAI_EMBEDDING_DIMENSIONS` and cross-validates against `MUNIN_EMBEDDING_DIMENSIONS` so a mismatched deploy fails at boot rather than corrupting the index.

  `packages/db/src/schema.ts` reads `MUNIN_EMBEDDING_DIMENSIONS` (default 1536, range 32..4000). The embedding column is `vector(dim)` when `dim <= 2000` and `halfvec(dim)` above that, so deployments wanting near-native Qwen3 quality can pick `halfvec(4000)` and still index with HNSW. OSS defaults are unchanged — leaving the env var unset keeps the existing `vector(1536)` schema and 1536-dim provider.

  OSS migrations stay pinned to `vector(1536)`; bumping the dimension requires a fresh database or a deployment-specific ALTER. Self-hosters on the default see no behavior change.

### Patch Changes

- @getmunin/types@4.24.0

## 4.23.5

### Patch Changes

- @getmunin/types@4.23.5

## 4.23.4

### Patch Changes

- @getmunin/types@4.23.4

## 4.23.3

### Patch Changes

- @getmunin/types@4.23.3

## 4.23.2

### Patch Changes

- Updated dependencies [f0e5389]
  - @getmunin/types@4.23.2

## 4.23.1

### Patch Changes

- @getmunin/types@4.23.1

## 4.23.0

### Patch Changes

- @getmunin/types@4.23.0

## 4.22.0

### Patch Changes

- @getmunin/types@4.22.0

## 4.21.0

### Patch Changes

- @getmunin/types@4.21.0

## 4.20.0

### Minor Changes

- cedba8d: Adds an opt-in feedback module: OSS instances can collect feedback locally and, with an org admin's explicit approval, forward each item to `feedback.getmunin.com`. Gated by `MUNIN_FEEDBACK_ENABLED` (default `false`) — when disabled, no controllers, no MCP tools, no outbound code path is loaded.
  - `db`: new `feedback_outbox` table (org-scoped, RLS) for pending items and `system_config` for the deployment-wide `instance_id`. Drizzle migration `0032_feedback_outbox.sql`.
  - `backend-core`: `@Global() FeedbackModule` exposing `feedback_{create,list,get,approve,reject}` MCP tools and `POST /v1/feedback` + `/:id/{approve,reject}` REST routes. `InboxController` takes `@Optional() FeedbackService` so pending items appear inline in `GET /v1/inbox`'s queue when the module is loaded. Approval signs the outbound payload with `HMAC(instance_id, "munin-feedback-intake-v1")` so cloud can verify by re-deriving. Also renames `assistants.controller`'s `getOrCreate()` → `findOrCreateAssistant()` to match the dominant `findOrCreate*` convention.
  - `dashboard-pages`: extends `QueueItem` / `useQueueBuilder` / `QueueRow` / `QueueDrawer` with a `feedback` kind so pending items render in the unified inbox queue, with attribution copy disclosing data flow to Munin developers.
  - `ui`: new `feedback` tone variant on `Pill`.

### Patch Changes

- @getmunin/types@4.20.0

## 4.19.4

### Patch Changes

- @getmunin/types@4.19.4

## 4.19.3

### Patch Changes

- @getmunin/types@4.19.3

## 4.19.2

### Patch Changes

- @getmunin/types@4.19.2

## 4.19.1

### Patch Changes

- @getmunin/types@4.19.1

## 4.19.0

### Patch Changes

- @getmunin/types@4.19.0

## 4.18.0

### Patch Changes

- @getmunin/types@4.18.0

## 4.17.0

### Patch Changes

- @getmunin/types@4.17.0

## 4.16.0

### Patch Changes

- @getmunin/types@4.16.0

## 4.15.0

### Minor Changes

- d8ed4f6: Two changes that together unblock running the backend with multiple replicas safely.

  ### `withSchedulerLock(db, name, fn)` (new helper in backend-core)

  Wraps an in-process scheduler tick in a Postgres `pg_try_advisory_xact_lock` so only one replica's tick runs per interval. The lock is transaction-scoped — auto-released on commit/rollback, no connection-pool reuse traps.

  Applied to every cron-driven or `setInterval`-driven tick in the codebase:
  - `curator-scheduler.service.ts` (4 sweep cron jobs)
  - `webhook.worker.ts`
  - `cms.schedule.worker.ts`
  - `conv/widget/widget-email-fallback.worker.ts`
  - `conv/channels/outbound-delivery.worker.ts`
  - `conv/channels/inbound-poll.worker.ts`

  Each replica still ticks on its own clock; only the replica that wins the per-name lock runs the work. No new infrastructure (Redis, separate worker container) needed — Postgres advisory locks are free and idiomatic.

  Public export: `import { withSchedulerLock } from '@getmunin/backend-core'`.

  ### Postgres-backed rate-limit storage for better-auth

  New `auth_rate_limit` table (`@getmunin/db`) backs better-auth's per-endpoint throttling. The auth factory wires it through the drizzle adapter as the `rateLimit` model. Callers opt in by passing `rateLimit: { storage: 'database' }` to `createMuninAuthCore`.

  Previously the rate limit lived in an in-memory `Map()` per process — fine for a single replica, but every replica had its own counters at scale > 1, effectively multiplying the configured limit by N.

  Migration: `0030_auth_rate_limit` adds the table + key index. No RLS (global, service-role).

  ### Together

  Cloud can now safely set `backend_max_scale > 1` (and OSS multi-process deployments behave correctly behind a load balancer). No behaviour change for existing single-replica deployments.

### Patch Changes

- @getmunin/types@4.15.0

## 4.14.0

### Patch Changes

- @getmunin/types@4.14.0

## 4.13.0

### Patch Changes

- @getmunin/types@4.13.0

## 4.12.0

### Patch Changes

- @getmunin/types@4.12.0

## 4.11.0

### Patch Changes

- @getmunin/types@4.11.0

## 4.10.0

### Patch Changes

- @getmunin/types@4.10.0

## 4.9.0

### Patch Changes

- @getmunin/types@4.9.0

## 4.8.0

### Patch Changes

- @getmunin/types@4.8.0

## 4.7.1

### Patch Changes

- @getmunin/types@4.7.1

## 4.7.0

### Patch Changes

- @getmunin/types@4.7.0

## 4.6.1

### Patch Changes

- @getmunin/types@4.6.1

## 4.6.0

### Minor Changes

- b770bce: OAuth consent UX rework and bootstrap MCP removal.

  **Backend**
  - New `GET /api/v1/oauth/clients/:clientId` endpoint (anonymous, on `OAuthModule`) returns the disclosure-safe fields `{ client_id, name, uri, icon }` from the `oauth_client` table. Lets the consent page render the registered client name + URL + logo instead of the random RFC 7591 `client_id`.
  - `SUPPORTED_SCOPES` gains `outreach:read` / `outreach:write`. Outreach MCP tools are retagged from `crm:*` to `outreach:*` so an external connector can be granted outreach access without inheriting CRM access.

  **Dashboard pages**
  - `OAuthConsentPage` rewritten:
    - Fetches the new client-info endpoint on mount, falls back to `client_id` if missing.
    - Hides scopes that aren't user-tunable on the consent screen — `openid`, `profile`, `email`, `offline_access` (OIDC/OAuth standards required by any connector), and `mcp:tools` / `mcp:admin` / `mcp:self_service` (the MCP umbrella + audience-decided-by-user, not by-scope).
    - Groups remaining scopes by user-facing app: Knowledge Base, Conversations, Contacts, Content, Outreach. Internal modules (`curator`, `playbooks`, `web`) are not surfaced — they remain reachable via the `mcp:tools` umbrella.
    - Disclosure footer: "Sign-in identity and session refresh are also granted."

  Scope-narrowing checkboxes at consent time are still deferred — needs upstream `@better-auth/oauth-provider` support or a wrap-and-mutate layer in the consumer.

  **Bootstrap MCP removal**
  - Removes the `bootstrap_status` / `bootstrap_answer` MCP tools, the `@getmunin/bootstrap` package, the per-app `*.bootstrap.ts` runners (kb / conv / crm / cms), and the `bootstrap_state` table (migration 0028). The conversational first-run wizard was redundant with the dashboard's UI onboarding and never picked up real callers. Direct admin tools (`kb_create_space`, `crm_create_pipeline`, `cms_create_locale`, `cms_create_collection`, `conv_*_setup_channel`) now cover everything bootstrap did.
  - Skill markdown for `kb-onboarding` and `conv/bulk-channel-setup` rewritten to call the direct tools.

### Patch Changes

- @getmunin/types@4.6.0

## 4.5.1

### Patch Changes

- @getmunin/types@4.5.1

## 4.5.0

### Patch Changes

- @getmunin/types@4.5.0

## 4.4.1

### Patch Changes

- @getmunin/types@4.4.1

## 4.4.0

### Patch Changes

- @getmunin/types@4.4.0

## 4.3.0

### Patch Changes

- @getmunin/types@4.3.0

## 4.2.0

### Patch Changes

- @getmunin/types@4.2.0

## 4.1.1

### Patch Changes

- @getmunin/types@4.1.1

## 4.1.0

### Patch Changes

- @getmunin/types@4.1.0

## 4.0.0

### Patch Changes

- @getmunin/types@4.0.0

## 3.9.1

### Patch Changes

- @getmunin/types@3.9.1

## 3.9.0

### Minor Changes

- ed2bb6b: Add generic `SmtpMailer` provider to `@getmunin/core`.

  Covers any SMTP-speaking transactional email service (Scaleway TEM, Postmark,
  Mailgun, Postmark, etc.) via a single implementation. Activated by setting
  `MUNIN_MAIL_PROVIDER=smtp` along with `MUNIN_SMTP_HOST`, `MUNIN_SMTP_PORT`,
  `MUNIN_SMTP_USER`, `MUNIN_SMTP_PASSWORD` (optional `MUNIN_SMTP_SECURE=1` for
  implicit-TLS on port 465). `nodemailer` is the underlying transport.

### Patch Changes

- Updated dependencies [ed2bb6b]
  - @getmunin/types@3.9.0

## 3.8.0

### Minor Changes

- a3f532e: Onboarding cleanup, agent-config hot-reload, provider auth validation.
  - Dropped the chatbot-name field from the onboarding form; new orgs seed with an empty name so step 1 is shown until the user names their bot.
  - Removed the unused `orgs.slug` column (migration 0027); CMS delivery routes (`/api/v1/cms/:orgId/...`) and the matching SDK clients now key on `orgId` rather than the slug.
  - `AgentConfigService` validates provider credentials _before_ persisting — OpenRouter is probed via `/auth/key` (since its `/models` endpoint is public), Anthropic/OpenAI rely on `/models` 401. Bad keys no longer silently overwrite a working config.
  - Saving agent config emits `agent.config.updated` via the WebhookDispatcher; the realtime gateway broadcasts it and `AgentHostRunner` respawns the affected runner — model/provider changes apply without a backend restart.
  - Models picker reconciles a stale stored model slug against the fetched model list at render time, so the dropdown can't round-trip an unknown id back to the server.
  - Chat widget no longer filters the current session's conversation out of the past-conversation list — going back from a fresh conversation shows it.

### Patch Changes

- Updated dependencies [a3f532e]
  - @getmunin/types@3.8.0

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

### Patch Changes

- Updated dependencies [1cec7ea]
  - @getmunin/types@3.7.0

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

### Patch Changes

- Updated dependencies [bbd1d03]
  - @getmunin/types@3.6.0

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

### Patch Changes

- Updated dependencies [be32cb4]
  - @getmunin/types@3.5.0

## 3.4.1

### Patch Changes

- @getmunin/types@3.4.1

## 3.4.0

### Patch Changes

- @getmunin/types@3.4.0

## 3.2.1

### Patch Changes

- c5e93e1: Add a `development` package-export condition pointing at `./src/index.ts` (and `./src/schema.ts` for `@getmunin/db`). Loaders that resolve with `--conditions=development` (e.g. the OSS backend's new `node --import @swc-node/register/esm-register --watch --conditions=development src/main.ts` dev script) see the TypeScript source directly; the existing `types` → `dist/*.d.ts` and `default` → `dist/*.js` resolution paths are unchanged, so production runtime, typecheck, and downstream consumers that don't opt into the condition keep their current behavior.
- Updated dependencies [c5e93e1]
  - @getmunin/types@3.2.1

## 3.2.0

### Patch Changes

- @getmunin/types@3.2.0

## 3.1.0

### Patch Changes

- @getmunin/types@3.1.0

## 3.0.0

### Major Changes

- e5a5450: Migrate from the deprecated `oidcProvider` (in-tree better-auth plugin) to the published `@better-auth/oauth-provider`. The OAuth schema changes from 3 tables to 4 (`oauth_client`, `oauth_access_token`, `oauth_refresh_token`, `oauth_consent`) plus a `jwks` table for the JWT plugin. RFC 8707 resource indicators are now native via `validAudiences`, JWT access tokens replace opaque tokens for resource-bound flows, and the consent page contract switches from `consent_code` to a signed `oauth_query`. The dashboard consent page is fully localized (en + nb).

  Breaking: any deployment with rows in the old `oauth_applications` / `oauth_access_tokens` / `oauth_consents` tables will lose them — Munin OAuth has not been deployed anywhere yet, so this is a no-op in practice.

### Patch Changes

- @getmunin/types@3.0.0

## 2.5.1

### Patch Changes

- @getmunin/types@2.5.1

## 2.5.0

### Patch Changes

- @getmunin/types@2.5.0

## 2.4.0

### Patch Changes

- @getmunin/types@2.4.0

## 2.3.0

### Minor Changes

- d07dc99: feat(oauth): wire Better-Auth oidcProvider, add OIDC tables, alias `/.well-known/oauth-authorization-server`

  Phase 2 of MCP-spec OAuth 2.1 compliance. Builds on the Phase 1 resource-discovery scaffolding.

  **`@getmunin/db`**: three new tables for Better-Auth's OIDC provider plugin: `oauth_applications` (registered clients via DCR), `oauth_access_tokens` (issued tokens, separate from the legacy `tokens` table), `oauth_consents` (per-user consent records).

  **`@getmunin/core`**: `CredentialResolver.resolveBearerToken()` now also matches against `oauth_access_tokens`. OAuth-issued tokens resolve to a `user`-type actor with the user's default org membership and the requested scopes. Audiences are derived from `mcp:admin` / `mcp:self_service` scope presence.

  **`@getmunin/backend-core`**:
  - New `OAuthAsAliasController` exposing `/.well-known/oauth-authorization-server` (RFC 8414) by proxying Better-Auth's `/auth/.well-known/openid-configuration`. MCP clients hit a single discovery URL on the resource host.
  - Updated `OAuthModule` to include the alias.

  **`apps/backend`** (not in changeset): wires `oidcProvider` plugin in `auth.config.ts` with PKCE required, DCR enabled, the full Munin scope list (`openid`, `profile`, `email`, `offline_access`, `mcp:tools`, `mcp:admin`, `mcp:self_service`, `kb:*`, `conv:*`, `crm:*`, `cms:*`), and consent-page redirect to `/dashboard/oauth/consent`.

  End-to-end DCR flow tested: `POST /auth/oauth2/register` mints a client; `GET /.well-known/oauth-authorization-server` reports the right endpoints; the issued tokens, when sent as `Authorization: Bearer`, resolve correctly through `CredentialResolver`.

  Still missing for full MCP-spec compliance:
  - RFC 8707 resource indicators (Phase 3) — `aud` claim binding to a specific resource URL
  - Consent UI page (Phase 4) — currently uses Better-Auth's default
  - Conformance audit (Phase 5)

### Patch Changes

- @getmunin/types@2.3.0

## 2.2.0

### Patch Changes

- @getmunin/types@2.2.0

## 2.1.0

### Patch Changes

- @getmunin/types@2.1.0

## 2.0.0

### Patch Changes

- @getmunin/types@2.0.0

## 1.0.0

### Patch Changes

- @getmunin/types@1.0.0

## 0.25.0

### Patch Changes

- @getmunin/types@0.25.0

## 0.24.1

### Patch Changes

- @getmunin/types@0.24.1

## 0.24.0

### Patch Changes

- @getmunin/types@0.24.0

## 0.23.3

### Patch Changes

- @getmunin/types@0.23.3

## 0.23.2

### Patch Changes

- @getmunin/types@0.23.2

## 0.23.1

### Patch Changes

- @getmunin/types@0.23.1

## 0.23.0

### Minor Changes

- 88b1bc3: Outreach feature, PR3 of 3 — `agentMode` + draft-on-reply loop. Closes the outreach loop: every reply on an outreach-originated conversation gets drafted by an admin agent and waits for human approval. The AI conversational runner never auto-replies on these conversations, even when the prospect responds.

  **`agentMode` on conversations.** New enum column `agent_mode` on `conv_conversations` with values `auto | draft_only | off`, default `auto`. Orthogonal to claims (claims are _who's working it now, with TTL_; agentMode is _what posture the agent takes, durable_). Reusable beyond outreach — a customer can flip a single conversation or a whole channel into `draft_only` for trust-building, moderation, or VIP review.
  - `ConvService.setAgentMode(id, mode)` + REST `POST /api/conversations/:id/agent-mode`.
  - `ConvService.createConversation` accepts `agentMode` (default `'auto'`).
  - `ConversationSummary`/`Detail` DTOs now expose `agentMode` and `outreachCampaignId`.
  - `agent-runtime`'s `ConversationHandler.shouldRespond` defers when `agentMode !== 'auto'` (logged as `skip <id>: agentMode=draft_only`). Two new unit tests cover both `draft_only` and `off`.
  - `MuninRestClient.ConversationDetail` adds `agentMode` and `outreachCampaignId`.

  **Outreach reply-curator skill.** New `skill://outreach/draft-reply`. Triggered event-driven: when an inbound message lands on a conversation that has both `outreachCampaignId` set and `agentMode='draft_only'`, `ConvService.sendMessage` enqueues a curator job (dedupe-keyed by message id). The skill reads the thread, identifies the prospect's intent (question / decline / ask-for-human / off-topic / hostile), grounds factual claims via `kb_search`, drafts a 30–120-word reply, and files it via `outreach_propose_reply` for human approval. Strict rules: no unsubscribe footer (initials carry it; replies thread inside), no auto-send.

  **Outreach service.**
  - `OutreachService.proposeReply({ conversationId, draftBody, evidence })` — files a `kind='reply'` proposal. Rejects when the conversation is not outreach-originated. Resolves CRM contact via the conversation's `conv_contacts.email`.
  - `OutreachService.approveProposal` now branches on kind. `kind='initial'` flips the new conversation to `agentMode='draft_only'` (so the AI runner defers on subsequent inbound messages). `kind='reply'` sends the draft body verbatim via `conv.sendMessage` on the existing conversation — no unsubscribe footer.
  - New MCP tool `outreach_propose_reply` (admin audience). The reply skill calls it.

  **Sidecar `toolPrefixesFor`** adds `'skill://outreach/draft-reply'` → `['conv_', 'kb_', 'crm_', 'outreach_']`. Cloud `AgentRunnerService.toolPrefixesFor` needs the same one-line addition (separate cloud PR after this OSS release).

  **Dashboard.** `OutreachDraftsTab` differentiates kind with a coloured badge (`Reply` filled, `Initial` outline). Reply cards link to `/dashboard/conversations?id=<id>` so the operator can see thread context before approving. i18n string `viewThread` added in en + nb.

  **Schema migration** `0013_conv_agent_mode.sql` — single column add; default `'auto'` so all existing conversations are unaffected. Outreach conversations created via `approveProposal` going forward land in `'draft_only'`.

  **Tests.** 6 new (2 in agent-runtime for the defer; 2 in conv.service for the inbound-on-outreach enqueue path; 4 in outreach.service for proposeReply, approveReply send + no-footer assertion, agentMode=draft_only on initial approve, and the not-outreach-conversation rejection). All 321 backend-core tests pass; 67 agent-runtime tests pass.

  **End-to-end:** an operator can now run a campaign where the entire loop — first send and every reply — is human-approved. Combined with PR1's suppression+consent floor and the unsubscribe infrastructure, this is the GDPR-compliant, never-auto-sends outbound channel the plan promised.

### Patch Changes

- @getmunin/types@0.23.0

## 0.22.0

### Minor Changes

- 355856a: CRM segments, GDPR consent on contacts, and outreach unsubscribe infrastructure — the foundation for the upcoming outreach feature, but independently useful as compliance work.

  **Schema additions** (`@getmunin/db`)
  - New `crm_segments` table — saved contact filters with org-scoped uniqueness on `(org_id, name)`. Filter shape: `tagsAny`, `tagsAll`, `companyId`, `searchQuery`, `contactedSince` — all optional, ANDed together. RLS-isolated and admin-only via the existing `app_org_id()` / `app_end_user_id()` policy pattern.
  - `crm_contacts` gains `consent_lawful_basis` (varchar 32), `consent_given_at` (timestamptz), `consent_source` (text), `consent_evidence` (jsonb). Lawful basis values: `consent | legitimate_interest | contract`.

  **CRM service + MCP tools** (`@getmunin/backend-core`)
  - New service methods: `createSegment`, `updateSegment`, `getSegment`, `listSegments`, `deleteSegment`, `listContactsInSegment`, `setContactConsent`.
  - `listContactsInSegment` enforces a non-overridable suppression+consent floor: it always excludes contacts where `do_not_contact = true`, `unsubscribed_at IS NOT NULL`, or `consent_lawful_basis IS NULL`. Use this — not `listContacts` — to materialize an outreach audience; the floor lives in the service layer so every caller (operator UI, curator skill, future automation) inherits the same compliance posture.
  - New MCP tools (admin audience): `crm_create_segment`, `crm_update_segment`, `crm_list_segments`, `crm_get_segment`, `crm_delete_segment`, `crm_list_contacts_in_segment`, `crm_set_contact_consent`. The consent tool logs a CRM activity row for audit.
  - `ContactDto` now exposes the consent fields.

  **REST controllers** (`@getmunin/backend-core`)
  - `GET/POST /api/crm/segments`, `GET/POST/DELETE /api/crm/segments/:id`, `GET /api/crm/segments/:id/contacts` — admin-auth, mirrors the merge-proposals controller shape.
  - `GET /api/outreach/unsubscribe?token=...` — public (`@AllowAnonymous`), token-resolved. Verifies HMAC, marks `unsubscribed_at` and `do_not_contact = true`, logs an `Unsubscribed` activity row, and returns `{ ok, alreadyUnsubscribed, contactFound }`. Replays as a no-op for already-unsubscribed contacts.

  **HMAC unsubscribe tokens** (`@getmunin/core`)
  - New `signUnsubscribeToken({orgId, contactId, campaignId})` and `verifyUnsubscribeToken(token)` helpers. Format: `v1.<orgId>.<contactId>.<campaignId>.<issuedAt>.<hmacSig>`. Signed with `MUNIN_KEY_PEPPER` via the existing `signHmac` primitive; constant-time verified. No expiry by design — survives forwarding so a forwarded recipient can also unsubscribe themselves. `UnsubscribeTokenError` thrown on malformed / tampered / wrong-pepper tokens.

- ebda56e: Outreach feature, PR2 of 3 — campaigns + initial drafts + send-approve loop.

  The first user-visible piece of outbound: an operator defines a campaign (name + brief + CRM segment + email channel + cadence + CTA), the new `skill://outreach/draft-initial` curator drafts a personalised first-touch email per consenting contact in the segment, the operator reviews each draft on `/dashboard/review` (third tab), and approving sends via the existing email-channel outbound pipeline. Replies thread into normal conversations via the existing RFC 5322 thread-resolution.

  **Schema:**
  - `outreach_campaigns` — operator-defined campaigns (segment_id → `crm_segments`, channel_id → `conv_channels` (must be email), brief, cadence_rules JSONB, cta_url, enabled, unsubscribe_required). Unique `(org_id, name)`. RLS admin-only.
  - `outreach_proposals` — drafted email queue with `kind` (`initial` in PR2; `reply` in PR3), nullable `conversation_id` (set when sent), `status` lifecycle (pending → sent / dismissed / failed), evidence JSONB, audit fields. **Unique pending index on (campaign_id, contact_id, kind)** to prevent dup drafts. RLS admin-only.
  - `conv_conversations` gains `outreach_campaign_id` (nullable FK + index) — sticky once set, used for reply attribution and (in PR3) `agentMode` defaulting.
  - New `packages/db/src/sql/outreach.sql` with RLS policies, wired into `runMigrations`.

  **Service / MCP / REST** (all in new `@getmunin/backend-core/src/modules/outreach/`):
  - `OutreachService` — `listCampaigns`/`getCampaign`/`createCampaign`/`updateCampaign`/`listProposals`/`getProposal`/`proposeInitial`/`approveProposal`/`dismissProposal`. `approveProposal` re-checks suppression+consent at decision-time (the contact may have unsubscribed between draft and approval), creates a conversation with `outreach_campaign_id` set, sends via the existing email outbound pipeline, and appends a signed unsubscribe footer to the body server-side so it can't be tampered with at draft-time.
  - MCP tools (admin audience): `outreach_create_campaign`, `outreach_update_campaign`, `outreach_list_campaigns`, `outreach_get_campaign`, `outreach_list_proposals`, `outreach_propose_initial`.
  - REST: `GET/POST /api/outreach/campaigns`, `GET/POST /api/outreach/campaigns/:id`, `GET /api/outreach/proposals?status=pending&kind=initial&campaignId=…`, `GET /api/outreach/proposals/:id`, `POST /api/outreach/proposals/:id/approve`, `POST /api/outreach/proposals/:id/dismiss`. The proposals list/get embeds `contact` and `campaign` summaries so the dashboard doesn't need parallel fetches.
  - Realtime events: `outreach.proposal.created`, `outreach.proposal.sent`, `outreach.proposal.dismissed` (rides existing WebhookDispatcher).

  **Conv-side:** `ConvService.createConversation` now accepts `outreachCampaignId` and enqueues outbound delivery for non-end_user authors on email channels (it previously only did this from `sendMessage`, which broke first-touch sends). All existing flows are unaffected — they don't pass `outreachCampaignId` and their authorType doesn't trigger outbound enqueue.

  **Skill:** `skill://outreach/draft-initial` (markdown, copied into dist by the existing `copy-skills.mjs`). Procedure: list enabled campaigns → materialise audience via `crm_list_contacts_in_segment` (which already enforces the suppression+consent floor) → dedupe via `outreach_list_proposals` → ground in `kb_search` → draft 80–200 word personalised email → file via `outreach_propose_initial`. Strict formatting: no headings, plain prose, no JSON-escaping; the unsubscribe footer is appended at approve-time, not draft-time.

  **Curator scheduling:**
  - New sweep `curator-outreach-draft-initial` (default cron `'0 0 * * 0'` weekly, env `MUNIN_CURATOR_OUTREACH_INITIAL_CRON`).
  - Sidecar `toolPrefixesFor` adds `'skill://outreach/draft-initial'` → `['conv_', 'kb_', 'crm_', 'outreach_']`. Cloud `AgentRunnerService.toolPrefixesFor` needs the same one-line addition (separate cloud PR after this OSS release).

  **Dashboard:**
  - Third tab on `/dashboard/review`: `OutreachDraftsTab` lists pending proposals with markdown body (heading-flatten components shared with KB), Approve / Edit (placeholder; inline editing ships next) / Dismiss buttons. Realtime updates on `outreach.proposal.*` events.
  - New `/dashboard/settings/outreach` (under Monitoring → Workspace group) — list campaigns, create dialog with name + brief + segment dropdown + channel dropdown + CTA URL, enable/disable toggle. Empty-state nudges the operator if they have no email channels or segments yet.
  - i18n: `dashboard.outreach.*`, `dashboard.outreachDrafts.*`, `nav.outreach`, `dashboard.review.tabs.outreach` in en + nb.

  **Tests:** 9 new integration tests covering campaign CRUD (including non-email-channel rejection and duplicate-name conflict), `proposeInitial` (dedupe + consent floor), `approveProposal` (success path stamps conv id + delivery row, suppression-race refuses, disabled-campaign refuses), and `dismissProposal`. Existing 306 backend-core tests unchanged. `curator-scheduler.test.ts` updated to expect the new fourth cron job.

  **Out of PR2 scope (lands in PR3):** `agentMode` column + reply-curator skill + draft-on-reply loop. Operators currently get a one-way send; replies land in normal conversations and the AI agent will reply auto-mode by default until PR3 wires `agentMode = 'draft_only'` on outreach-originated conversations.

### Patch Changes

- @getmunin/types@0.22.0

## 0.21.0

### Patch Changes

- @getmunin/types@0.21.0

## 0.20.0

### Patch Changes

- @getmunin/types@0.20.0

## 0.19.0

### Minor Changes

- f57a86b: Rename `apps/self-service-ai` → `apps/agent-sidecar` (`@getmunin/self-service-ai` → `@getmunin/agent-sidecar`). The package's job has expanded from "self-service AI conversational reply" to "everything an OSS Munin needs as a runtime sidecar": conversations + event-driven KB curation on `conversation.handover_resolved` + scheduled CRM hygiene (weekly) + scheduled CMS stale-content review (monthly).

  Adds a persistent `curator_jobs` queue in the backend (new table `curator_jobs`, RLS-isolated, admin-only). The conv service now enqueues a `skill://kb/curation` job at the same point it emits `conversation.handover_resolved`, deduped by message id. The sidecar runs a push-driven worker that claims pending jobs (`SELECT … FOR UPDATE SKIP LOCKED`), runs `runSkillPass`, and acks/fails. Failures are retried with exponential backoff (30s, 1m, 2m, 4m, 8m) up to `maxAttempts` (default 5), then marked `dead`. Permanent failures (e.g. `skill_missing`) are reported with `retryable=false` and aren't retried.

  Wakeups go through the existing realtime gateway: every enqueue (and every retry-reschedule) emits a `curator_job.pending` event via Postgres `LISTEN/NOTIFY` → events table → DbListener → websocket → sidecar. Due-now events trigger an immediate claim; future-dated events (retry backoff) schedule a `setTimeout` for the delay. On websocket reconnect, the sidecar fires one drain to catch buffered work. No periodic polling.

  The queue gives at-least-once delivery across sidecar restarts and survives transient provider errors. Sidecar offline when the event was emitted? The job sits in `pending`; on reconnect the drain picks it up. Sidecar crashed mid-pass? The lease expires after 10 minutes; the next event triggers a re-claim. Provider returned 502? Failed with retryable=true, re-emitted with the new `nextAttemptAt`, sidecar schedules its own setTimeout to wake at the due time. The weekly KB sweep stays as a belt-and-suspenders measure but the queue is now the durable path.

  New REST endpoints (admin-only):
  - `POST /api/curator/jobs` — enqueue (used by `conv.service` internally; also available for ad-hoc operator scheduling).
  - `POST /api/curator/jobs/claim` — atomic batch claim with lease.
  - `POST /api/curator/jobs/:id/ack` — mark done with execution stats.
  - `POST /api/curator/jobs/:id/fail` — record error; retryable=true bumps `next_attempt_at`, retryable=false marks `failed`.
  - `GET /api/curator/jobs` / `GET /api/curator/jobs/:id` — inspect queue state.

  `MuninRestClient` exposes the corresponding methods (`enqueueCuratorJob`, `claimCuratorJobs`, `ackCuratorJob`, `failCuratorJob`).

  Sweep cadences moved from the sidecar to the backend via `@nestjs/schedule`. New `CuratorSchedulerService` registers cron jobs for KB sweep (weekly), CRM hygiene (weekly), and CMS stale-content (monthly), each enqueueing a job per org. Sidecar is now purely a queue worker. Benefits: declarative cron expressions instead of `setInterval` ms math, no Node-timer-overflow workaround needed, sweeps fire on cadence even if the sidecar is down (jobs accumulate, drain on next sidecar boot).

  New env-var prefix on the sidecar: `MUNIN_SIDECAR_*`. Existing `SELF_SERVICE_AI_*` env vars still work as deprecated aliases — when both are set, `MUNIN_SIDECAR_*` wins. Sidecar curator vars are now just two: `MUNIN_SIDECAR_CURATORS_DISABLED` (worker kill switch) and `MUNIN_SIDECAR_KB_CURATION_ON_HANDOVER` (cosmetic flag — backend always enqueues regardless).

  New env-vars on the backend: `MUNIN_CURATOR_KB_SWEEP_CRON`, `MUNIN_CURATOR_CRM_HYGIENE_CRON`, `MUNIN_CURATOR_CMS_STALE_CRON` (standard cron expressions; defaults `0 0 * * 0` weekly Sunday midnight, weekly Sunday midnight, `0 0 1 * *` monthly 1st at midnight). Set any to `off` or `0` to disable that sweep. `MUNIN_CURATOR_SCHEDULER_DISABLED=1` disables the entire scheduler.

  Operator review is required for every KB candidate (`kb_publish_curation_candidate`) and every CRM merge proposal (`crm_apply_merge_proposal`) — the sidecar never auto-applies. This is a system invariant: an LLM-drafted doc going straight to the public KB is exactly how you ship hallucinations to your end-users.

  Docker compose service renamed `self-service-ai` → `agent-sidecar`. The default MCP `clientName` in `@getmunin/agent-runtime` is now `munin-agent-sidecar` (was `munin-self-service-ai`); call sites that don't pass `clientName` will see this in MCP server logs.

  Migration: `0009_curator_jobs` adds the table + indexes. RLS in `rls.sql` blocks end-user contexts from seeing queue rows even within the same org. No data migration needed — the queue starts empty; existing handovers don't backfill.

### Patch Changes

- @getmunin/types@0.19.0

## 0.18.0

### Patch Changes

- @getmunin/types@0.18.0

## 0.17.0

### Minor Changes

- db26079: Adds a self-service-agent availability indicator to the dashboard. The realtime gateway now tracks live subscribers whose audiences include `self_service` (excluding end-user widgets) per org. New endpoint `GET /api/overview/agent-status` returns `{ selfServiceAgentSubscriberCount, lastInboundEndUserMessageAt, lastAgentMessageAt }`. Overview page renders a card showing connected/not-connected, and surfaces a warning state when there's no agent connected and end-user messages are unanswered. Solves the OSS bootstrapping confusion where a self-hoster's chat widget delivers messages into the void with no UI signal that nothing is listening on the agent side.

  Adds an `audiences` jsonb column on `api_keys` (default `['admin']`) and the credential resolver now reads it instead of hardcoding the audience set. This lets a key be minted with `audiences: ['admin', 'self_service']` so its realtime subscriptions are recognised as self-service-agent connections. Backwards compatible — existing rows default to admin-only.

### Patch Changes

- @getmunin/types@0.17.0

## 0.16.1

### Patch Changes

- cd2ba29: Fixes a bug where a second end-user starting a conversation in an org that already has another end-user's conversation would 500 with `conv_conversations_display_uq` collision. `conv_next_display_id(p_org_id)` was running under the caller's RLS context — when called from a delegated end-user token, it only saw that end-user's own conversations and computed `MAX(display_id) + 1` from the wrong baseline, picking values already taken by _other_ end-users' rows. The application-layer retry couldn't recover because Postgres aborts the whole transaction after the first INSERT conflict. Marks the function `SECURITY DEFINER` (with a fixed `search_path`) so the per-org sequence is computed against all conversations in the org, regardless of caller tenancy. Added a regression test (`a second end-user can start a conversation after the first`) covering the exact pattern that triggered the bug.
  - @getmunin/types@0.16.1

## 0.16.0

### Patch Changes

- @getmunin/types@0.16.0

## 0.15.0

### Minor Changes

- b7b7644: CRM merge proposals: new `crm_merge_proposals` table (migration `0007`) plus four admin MCP tools — `crm_propose_merge_candidate`, `crm_list_merge_proposals`, `crm_apply_merge_proposal`, `crm_dismiss_merge_proposal`. New `skill://crm/hygiene` walks an admin agent through filing structured proposals; `crm_apply_merge_proposal` atomically copies the recommended patch onto the keeper, archives the duplicate (`dedup-archived-YYYY-MM` tag + `customFields.mergedInto` + `doNotContact`), and marks the proposal applied. Pending proposals are unique per `(orgId, contactA, contactB)` pair so re-running the curator is idempotent. `OverviewBacklog` now exposes `crmMergeProposalsPending` for the dashboard backlog card.

### Patch Changes

- @getmunin/types@0.15.0

## 0.14.0

### Patch Changes

- @getmunin/types@0.14.0

## 0.13.0

### Patch Changes

- @getmunin/types@0.13.0

## 0.12.0

### Patch Changes

- @getmunin/types@0.12.0

## 0.11.0

### Patch Changes

- @getmunin/types@0.11.0

## 0.10.0

### Patch Changes

- @getmunin/types@0.10.0

## 0.9.1

### Patch Changes

- @getmunin/types@0.9.1

## 0.9.0

### Patch Changes

- @getmunin/types@0.9.0

## 0.8.0

### Patch Changes

- @getmunin/types@0.8.0

## 0.7.0

### Patch Changes

- @getmunin/types@0.7.0

## 0.6.0

### Minor Changes

- 1aaaa24: Move suggestions feature out of OSS to a private feature board.

  The `suggestions` feature was structured as a Canny-clone but its `appScope`
  enum (`kb | conv | crm | core`) was hardcoded to Munin's own modules — the
  real intent was a vendor roadmap, not per-org product feedback.

  **Breaking changes (pre-1.0; consumers must update at the same minor):**
  - Removed `SuggestionsModule` from `@getmunin/backend-core`.
  - Removed `suggestions` and `votes` tables from `@getmunin/db`'s published
    schema. New OSS migration `0002_drop_suggestions.sql` drops the tables on
    fresh and existing installs (idempotent).
  - Removed RLS policies for `suggestions` / `votes` from `rls.sql`.
  - Removed `SuggestionsPage`, `CommunityBoardPage`, and the
    `publicSuggestionsMetadata` / `publicSuggestionsRevalidate` exports from
    `@getmunin/dashboard-pages`.
  - Removed `/api/suggestions` and `/api/public/suggestions` REST routes.
  - Removed five MCP tools (`suggestion_*`) from the OSS surface.
  - Removed `suggestions` from the data-export bundle.

  The replacement lives in a downstream package. Voting is now per-org instead of
  per-actor — one vote per `(suggestion_id, org_id)` so multiple
  users/agents in the same customer org collectively contribute one vote.
  The five MCP tool names are unchanged; admins/agents keep calling
  `suggestion_search`, `suggestion_create`, etc., but they hit the cloud
  schema.

  **OSS users who relied on the per-org board:** the feature is gone. Build
  your own roadmap using the existing CRM/CMS primitives or a third-party
  tool. (No public OSS deployment uses it pre-this release.)

### Patch Changes

- @getmunin/types@0.6.0

## 0.5.0

### Minor Changes

- 6506b10: Channel-adapter contract + chat-widget adapter.

  Generalizes the conversation channel runtime: a single `ChannelAdapter`
  interface (poll / webhook / push inbound modes), generic `InboundPollWorker`
  and `OutboundDeliveryWorker` that dispatch by `conv_channels.type`, and a
  `POST /api/channels/:id/webhook` scaffold for future webhook-mode adapters
  (SMS, voice). Email is refactored behind the new contract — no behavior
  change; the existing email integration test passes unchanged.

  New chat-widget channel kind for external AI agents (chat widgets on
  customer sites) to push transcripts into Munin's `conv_*` tables. Includes:
  - `mn_widget_*` API key kind, channel-bound via new nullable
    `api_keys.channel_id` column.
  - `POST /api/conv/widget/messages` — public ingest endpoint authenticated
    by the widget key. Idempotent on `metadata.providerMessageId`; conv
    upsert by `metadata.sessionId`.
  - MCP admin tools: `conv_widget_create_channel`, `conv_widget_rotate_key`,
    `conv_widget_update_channel`.

  Schema changes:
  - New `conv_inbound_state(channel_id, cursor jsonb, ...)` replaces the
    email-only `conv_email_inbound_state`. Existing rows backfilled.
  - `api_keys.channel_id` (nullable, FK to `conv_channels`).
  - Two partial unique expression indexes for widget idempotency.

  The email worker env vars `MUNIN_EMAIL_INBOUND_WORKER_DISABLED` and
  `MUNIN_EMAIL_OUTBOUND_WORKER_DISABLED` are still honored as aliases of
  `MUNIN_INBOUND_POLL_WORKER_DISABLED` and `MUNIN_OUTBOUND_DELIVERY_WORKER_DISABLED`.

### Patch Changes

- @getmunin/types@0.5.0

## 0.4.0

### Patch Changes

- @getmunin/types@0.4.0

## 0.3.1

### Patch Changes

- fe8fd21: TenancyInterceptor: bypass RLS for `actor.type === 'partner'`.

  Partner actors (in a downstream package) operate across multiple orgs they
  provisioned. Their controllers filter manually by `partner_id`. OSS
  never produces `'partner'` actors, so this branch is dead code there.

- Updated dependencies [fe8fd21]
  - @getmunin/types@0.3.1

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

### Patch Changes

- Updated dependencies [5c140d5]
  - @getmunin/types@0.3.0

## 0.2.0

### Minor Changes

- f3abef4: Add cross-org switcher endpoint + UI.
  - New `GET /api/orgs/me/memberships` — list every org the caller is a member of (id, name, slug, role, isDefault).
  - New `PATCH /api/orgs/me/memberships/active` — flip `is_default` so the next session-cookie request resolves to the chosen org.
  - New `<OrgSwitcher />` component in `@getmunin/dashboard-pages` that wraps both endpoints. Cloud's dashboard layout renders it in the header.

  OSS (single-tenant) installs see exactly one membership and don't render a switcher.

### Patch Changes

- Updated dependencies [f3abef4]
  - @getmunin/types@0.2.0
