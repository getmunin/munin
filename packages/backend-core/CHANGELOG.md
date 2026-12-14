# @getmunin/backend-core

## 5.62.0

### Minor Changes

- 3d6459c: Background jobs now account for the tokens their failed attempts used. A skill pass that fails partway through reports the tokens it had already spent, the runner sends them with the failure, and `POST /v1/curator/jobs/:id/fail` accepts an optional `totalTokens`. A new `curator_jobs.spent_tokens` column adds up every attempt, failed and successful, while `last_total_tokens` keeps meaning the successful attempt. The migration backfills `spent_tokens` from `last_total_tokens`.

  The AI-tokens usage page ranks jobs by `spent_tokens`, so a job that failed before succeeding, or never succeeded, shows its full cost instead of leaving it under "Not attributed".

- 3d6459c: Usage key figures now open detail pages. AI tokens, MCP and API calls, and latency each get a subpage under Settings → Usage with a day-by-day chart, a period switch (this month, last 7 days, last 30 days) and a ranking table. Clicking a day narrows the table to that day, and the period, day and tab live in the URL so a view can be linked.

  - AI tokens are split by source: replies in conversations, background jobs, journey steps and website import, ranked per job URI. Tokens the meter recorded that no job or sent reply accounts for (for example translations) show as "Not attributed", so the parts always add up to the key figure.
  - Calls rank tools, API endpoints (ids collapsed to `:id`) and agents, with error counts and an error rate. MCP calls from OAuth connectors count as agent calls; dashboard clicks do not.
  - Latency shows the median and 95th percentile per day, and per tool and per agent, slowest first.
  - The Conversations key figure links to the inbox.

  New control-plane endpoints: `GET /v1/usage/ai-tokens`, `GET /v1/usage/calls` and `GET /v1/usage/latency`, each taking `period` and an optional `day`.

### Patch Changes

- Updated dependencies [3d6459c]
  - @getmunin/agent-runtime@5.62.0
  - @getmunin/db@5.62.0
  - @getmunin/core@5.62.0
  - @getmunin/inspector-app@5.62.0
  - @getmunin/mcp-toolkit@5.62.0
  - @getmunin/emails@5.62.0
  - @getmunin/types@5.62.0

## 5.61.1

### Patch Changes

- c39f142: Phone numbers are shown in grouped international form (`+47 999 99 999`) wherever the dashboard and the inspector panel display one: the contact list and pane, merge proposals, decided review cards, and SMS outreach senders and recipients. A number stored without a country code is now read as Norwegian, so a bare national number formats too. Links, search and stored values keep the raw number.

  The conversation tabs "In progress" and "Finished" get the same headline empty state as "Needs you".

- 1049a05: Review no longer flashes its first-run screen before showing the queue. The setup snapshot's `reviewQueue.lastDecisionAt` now comes from the latest decision of any kind (the same feed as the Decided tab) instead of only knowledge-base curation decisions, and the dashboard waits for the lists whenever any decision exists, because the Decided tab lists decisions of every age. The Decided tab's empty state no longer promises that decisions stay for 30 days.
- Updated dependencies [c39f142]
  - @getmunin/inspector-app@5.61.1
  - @getmunin/agent-runtime@5.61.1
  - @getmunin/core@5.61.1
  - @getmunin/db@5.61.1
  - @getmunin/emails@5.61.1
  - @getmunin/mcp-toolkit@5.61.1
  - @getmunin/types@5.61.1

## 5.61.0

### Patch Changes

- @getmunin/inspector-app@5.61.0
  - @getmunin/agent-runtime@5.61.0
  - @getmunin/core@5.61.0
  - @getmunin/db@5.61.0
  - @getmunin/emails@5.61.0
  - @getmunin/mcp-toolkit@5.61.0
  - @getmunin/types@5.61.0

## 5.60.0

### Patch Changes

- @getmunin/agent-runtime@5.60.0
  - @getmunin/core@5.60.0
  - @getmunin/db@5.60.0
  - @getmunin/emails@5.60.0
  - @getmunin/inspector-app@5.60.0
  - @getmunin/mcp-toolkit@5.60.0
  - @getmunin/types@5.60.0

## 5.59.0

### Minor Changes

- 4d5de58: Bring the chat widget onto the Threll 2.0 design the dashboard uses.

  **Embedded widgets change appearance without any change to the embed code.** The panel is now white with grey surfaces instead of warm paper, set in Geist instead of Instrument Serif, and rounded by default. Add `data-munin-corners="square"` to the script tag to keep the square shape.

  What changed for visitors:

  - Corners are rounded by default: a circular launcher, pill buttons, a 22px panel and 18px message bubbles. `data-munin-corners="square"` still removes every radius, the bubbles included.
  - Message bubbles have no outline. The visitor's own messages are ink with white text, AI replies sit on a neutral cool tint and a human teammate's replies on green.
  - Labels are sentence-case sans at 13px. The uppercase mono labels are gone, and no text is smaller than 13px apart from the unread count on the launcher. Messages are 14.5px, titles 16px.
  - The greeting is one heading in a single weight and color. The part after the first sentence is no longer italic and muted by default; set `--munin-greeting-emphasis: italic` on `[data-munin-widget]` to bring the italic back.
  - `data-munin-theme-color` now colors the send button, focus rings, the unread badge and the nudge. The email-save button and the start-conversation card are ink, like the dashboard's primary buttons.
  - Cards, the email prompt, product cards and the empty state are grey fills without borders. Input fields keep a border that meets 3:1 contrast.
  - Every button, link and field shows a solid 2px focus ring, and icon buttons grow to 44px on touch screens.
  - The message list is announced to screen readers as new messages arrive, and the connection banner and typing indicator are exposed as status messages.
  - The "Save" and "Saved" labels on the email prompt lose their arrow and dot in all 21 languages.
  - Arrows are drawn as icons instead of text characters, so they look the same on every platform, and past-conversation rows carry a chevron so they read as tappable on touch screens.
  - Switching between the welcome and chat screens, and each newly arrived message, fades in over 240ms. This is off under `prefers-reduced-motion`.
  - In dark mode a hairline separates the header from the panel body, which share a color there.
  - The "Powered by Munin" credit moves from above the greeting to a footer on the welcome screen, matching the chat screen. `data-munin-eyebrow` still puts a label above the greeting, and nothing shows there when it is unset.
  - The welcome screen says how fast replies come once, in the start-conversation card. The separate "Replies right away" status line above it is removed.
  - A conversation stays at the newest message while images load. Attachment thumbnails reserve their size up front, and the list only stops following the bottom once the visitor scrolls up.
  - Product photos sit inside the grey card instead of on a white tile, and are dimmed slightly in dark mode.
  - When a teammate has taken over, the chat header shows their name on one line; the reply-time note appears next to it only when it fits.
  - The call screen shows the initials of whoever is on the call, and the line explaining that voice runs in the browser is shown only while the call connects.
  - A theme color close to the panel color (a pale yellow on white, a navy on the dark panel) gets a contrasting ring on the send buttons, and a theme color close to the default launcher swaps the unread badge to white, so both stay visible at 3:1.

  Keyboard and screen-reader support:

  - Opening the panel moves focus into it, and closing it hands focus back to the launcher. Escape closes the image viewer, then the call screen, then the panel, and dismisses the nudge.
  - On phones, where the panel covers the page, Tab stays inside it. The image viewer is a dialog that takes focus and returns it to the thumbnail.
  - The launcher announces the unread count, the email field has a name and is tied to its error message, typing and call status are announced, and call controls are named by their visible text.
  - The conversation status tag ("Open", "Closed", "Snoozed") is translated in all 21 languages, and the widget carries a `lang` attribute for its language.
  - In a window shorter than 480px the panel docks to the full window height instead of shrinking, so the message list stays usable at 200% zoom.
  - The header close icon is drawn at full strength, the attachment remove button is 24px, and the focus ring is measured against the grey surfaces it can sit on.

  `data-munin-fonts="bundled"` now ships Geist and JetBrains Mono (about 60 KB, as before); JetBrains Mono is used only for figures and code. The bundled Geist subset covers Latin and Western European characters, so letters outside it, such as Polish ł or Czech ř, fall back to the system sans. `data-munin-fonts="inherit"` is unaffected.

  The `setup-chat-widget` skill and the chat widget guide describe the new defaults.

### Patch Changes

- @getmunin/agent-runtime@5.59.0
  - @getmunin/core@5.59.0
  - @getmunin/db@5.59.0
  - @getmunin/emails@5.59.0
  - @getmunin/inspector-app@5.59.0
  - @getmunin/mcp-toolkit@5.59.0
  - @getmunin/types@5.59.0

## 5.58.0

### Minor Changes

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

- 84d088b: Adds a read-only **Content** tab to the admin console, for owners and admins, with three views:

  - **Knowledge base**: browse documents by space, with a count per space, and read each document rendered as Markdown. The curation inbox stays hidden. The agent's own configuration documents are shown under their own heading and marked as configuration.
  - **CMS**: browse entries by collection, status and locale, with counts. Read every field and switch between translations of the same entry.
  - **Media**: a grid of CMS files with thumbnails and a usage count. Each file shows a preview, its sizes, alt text and the entries that use it.

  Both lists can be searched, including by part of a word, which the English full-text index alone misses. Document and entry panes have a history tab that compares each stored version with the one before. Lists, counts and the open item update live when an agent changes knowledge or CMS content.

  Backed by new read-only `/v1` routes, each a thin wrapper over a service method: `/v1/kb/spaces/summary`, `/v1/kb/documents` (+ `/search`, `/:id/versions[/:version]`), `/v1/cms/collections`, `/v1/cms/entries` (+ `/search`, `/:id`, `/:id/versions[/:version]`) and `/v1/cms/assets[/:id]`. Lists are keyset-paged. A missing item answers a 404 with a translatable code.

  One change reaches agents too: `kb_search`, `cms_search_entries` and the public CMS delivery search now fall back to full-text results when the embedding provider fails, instead of answering 500. The response shape is unchanged.

### Patch Changes

- 3d24455: Built-in journey templates now wait for a reply after an email that answers replies.

  In the trial onboarding, win-back and satisfaction-after-a-conversation templates, the email with an `onReply` step used to end the run as soon as it was sent. A reply only reaches `onReply` while the run is still open, so replies were never routed and the on-reply step never ran. The satisfaction template's answer-reading agent step was never reached. Each of those emails now leads into a `reply_window` wait (7 days, or 14 for win-back) before the journey ends. A reply during the wait cancels it and takes the `onReply` path. Journeys already created from these templates keep their spec. Add the same wait to fix them.

  `journeys_validate` now warns `no_reply_window` on a message step whose `onReply` can never fire because the run can end right after the send. It does not warn when `onReply` only leads to an exit, or on call steps. The build-journey skill and the trial onboarding playbook describe the reply window.

- 7ec58cd: Move the parts of the Slack operator bridge that are not Slack-specific into a shared `operator-bridge` module: the conversation and message snapshot types, the mirrored event list, delivery ordering for message events, and the reader that loads a conversation, its authors and its claim state. Slack behaves exactly as before. This prepares for a second operator bridge (Microsoft Teams) that mirrors conversations the same way.
- 20214ac: Restyle the admin console on the Threll 2.0 design system, keeping Munin blue as the brand colour.

  - Tokens: neutral white page with grey sunken planes (`#F5F5F5`), ink `#0D0D0D`, Geist + JetBrains Mono (Instrument Serif and Inter are gone), pill controls, 16px cards / 22px panels / 12px fields, Threll shadows and motion. New `paper-deeper`, `cobalt-tint`, `success` and `warning` colours replace the raw amber/emerald palette classes. Dark mode keeps its own values for every new token, and the contrast test now covers the status and tint pairs.
  - Navigation: the left rail is replaced by a 62px top bar capped at 1440px, with settings and the account menu on the right and the full list in a sheet on small screens. Conversations and Review run full width.
  - Start page: Conversations is the start page. The Overview dashboard is gone; `/dashboard` shows the setup guide while the workspace is still being set up and redirects to Conversations once it is. The top bar shows a "Get started" entry only during setup — nav items can set `setupOnly`, and `consoleGroupsForSetup` filters them.
  - Conversations and Review share one layout: a list column of fixed width beside the pane, the same header, and a pill row that shows one list at a time (Needs you / In progress / Done, and Waiting / Scheduled / Decided). The first item of the chosen list opens on desktop. Review's Waiting list is a single list — items blocked on a decision first, oldest first, then knowledge proposals — instead of two labelled sections.
  - Chat bubbles have no stroke; their fill carries the speaker.
  - Inbox rows and the conversation header show the channel as an icon (mail, chat bubble, phone, mobile) in a round grey tile instead of a text chip; the channel name stays on it as the accessible label and tooltip. `QueueRow` takes `codeWidth="icon"` for the narrower column.
  - Settings: the rail separates its groups with a rule and a stronger group label, and every item has an icon. Settings nav items take an optional `icon` key (`SettingsIcon`), so groups stay serializable from server layouts.
  - Settings pages follow Threll's settings family. New scaffold parts: `SettingsPageHeader` (26/34px title), a 680px `SettingsColumn` with 56px between sections, `SettingsSection` (26px heading without a rule, optional description and one action), `SettingsRows` / `SettingsRow` (16px medium title, 14.5px description, one column of quiet text-link actions via `SettingsRowAction`, `density="compact"` for long lists), `SettingsEditRow` (current value with "Edit" opening a dialog), `SettingsEmptyRow`, `SettingsRowsSkeleton`, `SettingsCards` / `SettingsCard` / `SettingsCardsSkeleton` (a full-width grid that fits as many grey 16px cards of at least 18rem as the screen allows, with the same title, description and text-link actions as a row, the icon on a white tile), and a full-width `SettingsTable` (with `SettingsTableRow`, `SettingsTableCell`, `SettingsTableActions`, `SettingsTableSkeleton` and `SettingsColumn full`) for lists people scan across columns. Members, invitations, API keys, end users, agents, the activity stream, the audit log and usage per agent are wide tables that drop secondary columns on narrow screens; channels and integrations stay card grids, now built on `SettingsCard` and spanning the full width so wide screens show more cards per row; inline forms elsewhere became rows: trackers are a list of rows; the organisation name, AI provider, models and persona are edited in dialogs; send rules and privacy stay one form each, laid out in rows. The inline role select on the members table is shown to owners only, matching what the API allows; everyone else sees the role as text. Below 1024px the settings menu is a horizontal scroller instead of a sheet.
  - `Pill` gains `success`, `warning` and `danger` tones.
  - Type: mono uppercase labels and serif-italic headlines become sentence-case Geist; headings stay one colour (an `em` inside a heading no longer turns italic or blue); figures are set in mono.
  - Type scale: body and helper text use Threll's three sizes — 13px for captions, hints and timestamps, 14.5px for descriptions and secondary text, 16px for running text, row titles and message bodies — instead of the old spread from 10px to 15px. The preset's `text-xs` / `text-sm` / `text-base` / `text-lg` now map to 13 / 14.5 / 16 / 17px. Settings rows follow Threll's weights: 16px medium titles, 14.5px regular descriptions, 13px medium field labels. The same rule now holds on every subpage and in every dialog and sheet: detail-pane titles are 28px, section headings 22px, option rows and list items in dialogs (topic policy, tool picker, key scopes, enrollment list, step log) 16px medium over 14.5px descriptions, and dialog body text 14.5px instead of 13px. `SheetTitle` matches `DialogTitle` at 22px. Segmented controls are 13px, and figures and percentages are mono medium.
  - Surfaces: cards are grey fills instead of bordered white boxes, segmented controls are a grey track with a white selected pill, and chip/badge fills are translucent so they read on both white and grey.
  - Fix: `Pill` with `fill="solid"` lost its fill to the tone's background, so solid chips rendered as an empty outline.

  Deliberate deviations from Threll: the mute text step is `#6B6B6B` (one step darker) so it clears AA on the grey plane; form fields keep a 3:1 `#8A8A8A` border instead of a borderless fill; focus is a solid cobalt ring.
  - A shared `StatTile` / `StatTileGrid` follows Threll's stat tiles, used for the usage KPIs and the journey report: grey tiles (sunken surface, no shadow, panel radius) in a full-width three-column grid, the label top left with a small sparkline top right ending in a dot, a 44px mono figure, and the change against the previous period with an arrow, coloured green when it is an improvement and red when it is not (higher latency counts as worse); a figure with nothing to compare against reads "New this period" instead of an untranslated "new". Dialog footer bands reach the dialog edges and follow its rounded bottom corners, and the split connector and tool-picker dialogs clip their footers to the panel radius.
  - The whole row in the journeys list opens the journey, with a grey hover fill; the name stays a real link for keyboard and middle-click. Journey report percentages use the locale's decimal separator.
  - The journey graph speaks the person's language: waits read "Wait 5 days" (or the date or contact field they wait for) instead of `P5D`, actions read "Log activity in CRM" or "Add tag “trial”" instead of `crm.log_activity`, exits use the translated exit reason, and edges read "on reply", "otherwise" or "rule 1" instead of `on_reply` / `default` / `rule_1`. Each step has an icon per type, the nodes are larger with sans titles, and the canvas is a borderless grey panel.
  - Conversation notes are grey tiles with an icon instead of a yellow block with a coloured left border. An agent's handover note reads "The agent asked a person to take over" with the reason below, and topic-automation lines ("Topic set to …, replies now need review") are translated; both are recognised from existing rows too, so older conversations change as well. Notes without an author name show "Agent", "Teammate" or "System" instead of the raw author type.
  - Channel rows show outbound delivery failures, not only inbound ones: a channel the attention banner reports as failing to send now carries a "Sending fails" chip with the number of undelivered messages and the last error.
  - One rule for row interactions: a row that opens its own page is clickable across its whole width; a row with actions in place uses quiet text links, red for removals. The members, invitations, API keys, end users, agents and automation lists swapped their outlined buttons for those links, so no row carries a framed button any more. The layout rules (full width for data, 680px for forms and rows, an eyebrow naming the place above every playful title, no coloured left borders) are written down in `CLAUDE.md`.
  - Review rows show the kind of item as an icon in a round grey tile, like the channel icons in the inbox, instead of text codes such as "OUT", "KB" or "FBK": a paper plane for outgoing email, a megaphone for broadcasts, a book for knowledge-base proposals, a merge arrow for contact merges, a page for content drafts, a speech bubble for feedback and a share mark for social posts. The full name ("Outgoing email", "Knowledge base proposal") is the icon's accessible label and tooltip. The same icon is used in the Waiting, Scheduled and Decided lists. The `code*` message keys, `queueCodeKey` and `RowCode` are gone.
  - The Decided view shows the message as it went out, with merge fields filled in, instead of the template.
  - Wide tables keep a minimum width for the main column, so a name no longer breaks letter by letter on a phone; the table scrolls sideways instead.
  - The journey report speaks the graph's language: steps are named by their title and type ("How did it go? · Message") instead of the node id, paths read "then 8 · sent 8" instead of "next 8 · sent 8", and goal attainment reads "—" with "No goal set" for a journey without a goal. Graph nodes label their count ("8 people", with "8 people reached this step" as the tooltip and accessible name). The graph's labels come from one `useJourneyLabels` hook, shared by the graph and the report.
  - The "Why this, why now" chips in Review read as sentences: "Article: Appliance warranty" instead of `kb · help-centre/appliance-warranty`, and "Contact: job title is Head chef" instead of `Contact Signals = title=Head chef`. The references a journey stamps on its sends (node, version, journey id) are no longer shown as evidence.
  - The journeys list gives a paused journey the warning tone, so it no longer looks like an active one, and the versions column reads "v1" instead of "live v1".
  - Automation reads "about 3 a week · 2 reviewed" instead of "~3/wk · last 2", and every percentage there, in usage and in the journey report is formatted for the locale ("62 %" in Norwegian).
  - Decided groups identical items (same title, outcome and journey or campaign) into one row ("Sent · 8 items") that opens to show each recipient. The Review pane header uses one chip style throughout, with the kind shown as the same icon used in the list.
  - Usage shows latency as "16 ms", formats counts for the locale, and names actor types ("Admin agent") instead of showing `admin_agent`.
  - A settings section's meta text sits above its title as an eyebrow instead of in the action slot, where it looked like a link.
  - The list column in Conversations and Review starts with its tools. The eyebrow, the playful two-line title and Review's four-line introduction are gone from above the list — the top bar already names the page — which gives about 250px back to rows. The page name stays as a screen-reader heading. Review's sort order is a short "oldest first" beside the tabs; the playful titles and the explanation moved into the empty states ("Nothing ships without your nod." when nothing is waiting, "What needs you, first." when nothing needs you), shown larger through `ConsoleListEmpty tone="welcome"`. `ConsoleListHeader` now takes only `title` (a plain string) and its tools, `ConsolePillTabs` takes an optional `aside`, and `ConsoleSplitSkeleton` takes `search` instead of `lede`.
  - Automation's volume column is two short lines ("about 3 a week" over "2 reviewed") in sans, so it no longer runs into the percentage column. Percentages there, the big auto-send figure and stat tiles set the `%` (or `ms`) in sans right after the mono number through a shared `Figure`, instead of a wide mono gap.
  - The assignment marker on an inbox row says who has the conversation: a person icon in a dashed circle reads "Nobody has taken this yet", initials read "You have it" or "Kari has it", as tooltip and accessible label. The composer's state chip uses the same sentences, capitalised.
  - The attention banner has no italic text, is hidden on the page its button opens (the Channels page already shows the error on the row), and wraps to two lines on a phone with the message itself as the link, instead of truncating and dropping the button.
  - The contact line under a conversation or Review header is one shared `ContactLine`: name and address in 14.5px sans, address in mute, separated by a dot — no angle brackets, no mono.
  - The "Appended on send" part of an email preview is a quiet grey block with its label, the campaign link and "Unsubscribe", instead of a dashed rule and a literal `---`.
  - Journey detail keeps its actions together in the header: "Edit draft", "Pause" and "Review and publish" sit side by side, and opening the editor from another tab switches to the graph. An agent step that picks a path is titled "Chooses between 3 paths" (the paths are already on the edges), every node title carries its full text as a tooltip, and the label on a long straight edge sits just below its source instead of on top of the neighbouring step.
  - A failing channel explains the error in a sentence — "Couldn't find the server smtp.acme.example.com. Check that the address is spelled correctly.", or that the server refused the connection, timed out, rejected the login or had an unverifiable certificate — with the raw error below in small mono.
  - `Pill` text is 13px, matching the type scale, and the account avatar's initials are 13px sans.
  - The journeys list lines up with Automation: names and descriptions start at the page title's edge (the hover fill reaches past it), headers have the same height, and names stay ink instead of turning blue.
  - The journey report names where people actually stopped: an edge with nowhere to go reads "ended here 8" instead of "then 8", so a step that ends the run no longer looks like it hands people on.
  - Journey labels are sentence-case and sans: the People tab shows "Completed" and "Reached the end" (the current step by name, not in mono), and the report's exits read "Reached the end".
  - The versions tab translates the first version's "Created" summary, and sets the version number, publish date and draft label in sans.
  - Without a control group the report shows three tiles: the control-group and effect tiles become one "Effect" tile that says no control group means the effect can't be measured.
  - Settings tables keep mono for figures and identifiers only. Dates, relative times and email addresses use sans, through a new `SettingsTableCell tone="meta"` (13px mute, no wrap); per-agent latency under Usage matches the call count's weight and keeps its unit tight. The rule is written down in `CLAUDE.md`.
  - Review no longer repeats an email recipient under the header — the envelope's "To" line already carries it (SMS keeps the line). Knowledge-base proposals in the list name the target space as "Help centre" instead of the slug `help-centre`.
  - The conversation pane is white, like Review, instead of a grey plane; notes stay grey tiles and the channel icon keeps its grey round tile. In dark mode the customer's bubble has a stronger green so it no longer blends with the agent's.
  - The report's "all checks passed" marker is green instead of brand blue.
  - Coloured accent edges are gone: the selected list row, the decision record, scheduled notices, outreach notes, `PaneNotice`, the failure block, journey trace waits/errors and the API-key warning use tinted rounded blocks instead of a blue, red or amber bar. `SettingsCard` drops its unused `accent` prop.
  - Review's detail pane is white when nothing is open, like Conversations, and an empty tab explains itself once — in the list — instead of again in the pane.
  - List times are sans with a space before the unit ("1 t", "5 min", "in 2 h"); the decision record's timestamp goes through next-intl.
  - The audit log's filters and client select are sans, a tool path wraps at its slashes instead of mid-word, and the trail's eyebrow reads "Append-only".
  - End-users: "Revoke access" is a calm row link and asks for confirmation (destructive button in the dialog) instead of fifty red links.
  - A conversation whose translation never arrives says "Couldn't translate this conversation · Try again" after the timeout instead of "Detecting language…" forever; the controller gains `retryTranslation`.
  - Wording: the custom MCP connector is titled "Self-service MCP server" (localised), Norwegian says "Innebyggingskode", grouped decisions count messages ("8 messages") or items, and the Journeys, Privacy and Sending-rules titles end with a full stop like the other pages.
  - Sub-13px text is lifted to the 13px step across journeys, review panes, setup cards and dialogs; the nav count badge and 18px client glyph keep their small size.
  - The journey draft editor names a step by its label (or the name the graph gives it) with the type before the mono ID, uses the step name in edge targets and remove/add prompts, sets the email body and agent brief in prose type instead of mono, and gives the side panel more room on wide screens.
  - Journey graph edges translate known outcomes ("happy" → "fornøyd", "not_interested" → "ikke interessert") instead of showing the raw key.
  - Team: you can't remove yourself, and the sole owner has no "Remove" link and a disabled role select that explains the organization needs at least one owner.
  - Automation: blue only marks links and the selected option. Unedited rates, "Sending" status and the auto-send note use ink, and topics with no reviews show "—" without an empty bar.
  - Destructive row actions follow one rule: a calm link in the row and a destructive button in the confirmation dialog. Deleting an API key and disconnecting an agent now ask for confirmation first; team, invites, trackers, connectors and the logo follow the same tone.
  - A new API key starts with "Full access" off, so the module picker is the default and full access is an explicit choice.
  - Channels and Usage no longer share the "flock" title with Agents, and Review's sort label is capitalised ("Oldest first").
  - Blue stays reserved for links and selection in Journeys too: the per-step people count in the graph is ink (it was blue and only 2.9:1 on the dark node), report step bars are ink like Automation's, and the selected-node outline uses the light blue on dark. The `live` Pill tone ("Active" on journeys and agents) uses the success colour instead of brand blue.
  - On phones the menu button shows how many conversations and decisions are waiting, and its label says so to screen readers, since the counts in the top nav are hidden there.
  - Usage: the five key-figure tiles fill their grid (three over two) instead of leaving an empty slot, and the latency period reads "Last 7 days" instead of "7d".
  - Journey list: the hovered row underlines its title, and the Versions column shows "v1" for a draft-only journey because the status already says it's a draft.
  - Blue is now held to links, focus and selection across the rest of the dashboard: "done", "copied" and "connected" states use the success colour, and record blocks, notices, step indices, eyebrows and progress bars use ink on a neutral tint. A test holds each file to its reviewed count of brand-blue classes, so a new use has to be a deliberate change.
  - Activity folds consecutive events of the same type by the same actor into one row with "× n", shows the event type without bold, shows "System" when there is no actor, and shows the full payload on hover.
  - Audit log: client and actor-type values are translated (Dashboard, Browser, Unknown; Person, Admin agent, End-user agent …) instead of raw identifiers.
  - Decided items in Review: "the conversation behind" is a real link, and a journey email links to its journey. A grouped row that is open can be collapsed again by clicking its header, even while one of its items is selected.
  - Account drops the meta lines that repeated the section headings.
  - Trackers: the empty state explains what the tracker gives your agents (pages read, failed searches, where visitors come from) and shows the one-line snippet to add.
  - Settings rows let their actions drop below the text when the row is too narrow, instead of squeezing the name to one letter per line. The chat channel's embed code moved into the row's ⋯ menu, so every channel row has the same single action.
  - Channel rows show the vendor's display name ("Twilio SMS") instead of its raw id, and email rows drop the redundant "smtp".
  - Settings tables use tighter cell padding on phones, and the team table hides avatars and narrows the role picker there, so it no longer scrolls sideways.
  - API keys drop the prefix column: every admin key shares the same prefix, so the column told keys apart from nothing.
  - Integrations show the connected count only when something is connected, and an unconfigured Slack app says what's missing instead of offering a disabled "Connect".
  - Send rules start an organisation with no rules in the browser's time zone instead of UTC.
  - Automation mutes a topic's unedited-approval figure and hides its bar until it has 10 reviewed drafts, so 100 % from one review no longer looks as settled as 91 % from eleven.
  - A journey report lists steps in the order the graph runs them, keeps steps nobody has reached as zero rows, and the graph shows "0 people" on them instead of no count.
  - On phones the header names the current section next to the menu button, so Conversations and Review are no longer two identical lists.
  - A journey graph wider than the screen opens scrolled to its first step instead of its left edge.
  - End users: revoking a person's access moved into each row's ⋯ menu and reads as destructive, instead of a blue link repeated on every row.
  - Agents: the empty state shows the MCP address to copy, which its text tells you to paste.
  - Usage: month tiles draw their curve over the same month as their figure (the API's `sparkline` for month tiles now starts at the first of the month instead of 30 days back), and a curve of all zeros is not drawn.
  - Conversations and Review let you drag the divider between the list and the open item to set the list width (280–640 px, never squeezing the item below 420 px). The width is shared by both pages and kept in the browser; double-click the divider to go back to the default, or focus it and use the arrow keys (Shift for bigger steps, Home and End for the ends).
  - Accessibility (WCAG 2.1 AA pass):
    - Status tabs, settings row actions and the list divider show a solid focus ring instead of a faint tint.
    - Every page has its own tab title, e.g. "API keys · Settings · Acme · Munin". The app re-applies it whenever Next resets the metadata title.
    - A "Skip to content" link comes first in the tab order.
    - The divider now comes after the conversation list in the tab order.
    - Confirmation dialogs open on Cancel when the action is destructive, and give focus back to the button that opened them.
    - The conversation search has a name and a visible border.
    - The open conversation in the queue is marked `aria-current`.
    - The Reply / Internal note switch reports which one is pressed.
    - The journey graph is named with its step count.
    - In checkbox and radio rows the title is the control's name and the help text its description.
    - "Added on send" in Review meets contrast in dark mode.
    - Settings row actions have a taller tap target without moving the layout.
  - One relative-time style everywhere: the journeys list and its people tab, end users, invitations and the tracker status use the same short form as the inbox ("1 d", "3 h") instead of the browser's own phrasing ("1 day ago"), and an invitation's expiry counts down ("in 3 d") or says how long ago it lapsed.
  - Automation shows a dash instead of a percentage for topics with too few reviews to judge, next to the existing "too few reviewed" note, and the headline rate gets a skeleton while the summary loads instead of a dash that read as no data.
  - On a phone the workspace pill in the top bar shows only the logo, so the current page's name fits beside the menu button instead of both truncating.
  - The workspace settings page is named Organisation in the menu and breadcrumb, matching what it holds. The Norwegian raven pun now uses "reir" (nest) — "Ditt reir.", "Fra reiret." — instead of a literal "grein" for perch.
  - On a phone the waiting count sits on the menu button as a badge instead of beside the page name, where "Godkjenning 4" read as four approvals while the list showed three.
  - Removals in settings — revoking API keys, agents, trackers and invitations, removing a member, deleting a connector, removing the logo — use the destructive tone so they no longer look like "Edit".
  - A settings section's status line (counts, the live-stream window, redaction coverage) always sits under its heading; the decorative labels above AI and audit-log section headings are gone. The live stream says "last 30 min".
  - When you are the only owner, your role shows as text with "Only owner" under it instead of a disabled select whose reason was only a tooltip.
  - "Last used" on API keys and agents is relative ("1 d ago"); creation dates stay absolute.
  - The organisation page is one Profile section with the name and logo rows.
  - Usage key figures are equal-width tiles in the standard three-column grid.
  - The right column of the sign-in, sign-up and password screens shows a raven over Oslo behind the epigraph, with a dark gradient so the quote stays readable. The image is served from `/auth-raven.webp` in the web app's `public/` folder.

- Updated dependencies [bdcee7f]
  - @getmunin/db@5.58.0
  - @getmunin/inspector-app@5.58.0
  - @getmunin/core@5.58.0
  - @getmunin/agent-runtime@5.58.0
  - @getmunin/mcp-toolkit@5.58.0
  - @getmunin/emails@5.58.0
  - @getmunin/types@5.58.0

## 5.57.0

### Minor Changes

- 14f8c49: Show journey emails in the inbox the way the customer received them.

  A sent template email now appears in the conversation as a card with its subject, preview line, journey and open status. Clicking it opens the email as sent, with Desktop, Mobile and Plain text views. The HTML is fetched only when the card is opened, from the new `GET /v1/conversations/:id/messages/:messageId/sent-email`. The preview runs in a sandboxed frame without scripts, under a content security policy, and its signed unsubscribe link is turned into struck-through plain text so a teammate can't unsubscribe the contact by clicking it.

  Messages gain `sentEmail` (`{ subject, preview }`, read from the stored HTML) for outbound emails that have one, and the journey outbox now stamps `metadata.journey` (`{ id, name, step }`) on every email it sends, using the step's label.

  The plain-text part of rendered template emails is easier to read, for journeys, broadcasts and previews alike. Paragraphs are separated by blank lines, the hidden preheader is no longer repeated as the first line, inline formatting no longer leaves stray spaces, and links keep their address, as in "Read more (https://…)". This is also the text agents read through `conv_get_conversation`. Inbound email parsing is unchanged.

### Patch Changes

- c8630e2: Widget voice calls no longer leave a stray chat greeting or empty transcript bubbles behind.

  - A conversation started for a voice call no longer gets the chat agent's opening greeting. Starting a voice session stamps `voiceRequestedAt` on the conversation, and a greeting posted after that is refused as `greet_superseded`, the same as when the visitor has already written. Before, a call started through `mn.widget.call()` began straight away while the chat agent was still composing its greeting, so the chat showed two greetings once the call ended.
  - Voice turns still waiting on transcription (`voicePending`) are left out of the widget's message list, and when Threll delivers the final text the message's `ingested_at` moves forward. Before, the widget drew an empty bubble for each caller turn and never updated it because the revised message stayed behind the widget's cursor, so the caller's words only appeared after a reload.

- @getmunin/inspector-app@5.57.0
  - @getmunin/agent-runtime@5.57.0
  - @getmunin/core@5.57.0
  - @getmunin/db@5.57.0
  - @getmunin/emails@5.57.0
  - @getmunin/mcp-toolkit@5.57.0
  - @getmunin/types@5.57.0

## 5.56.1

### Patch Changes

- f13b9d1: A voice call started from the chat widget on a Threll voice channel now tells Threll the widget's language. Munin sends it as `locale` when it creates the Threll web call, so Threll's own voice-agent instructions ask for that language, give the date in it, and recognise speech in it. Before, only Munin's prompt text named the widget's language, so a Swedish or Danish widget could get a prompt from Threll asking for Norwegian. Widgets without a language are unchanged: Threll uses the worker's language. Vapi channels are unchanged.
- @getmunin/agent-runtime@5.56.1
  - @getmunin/core@5.56.1
  - @getmunin/db@5.56.1
  - @getmunin/emails@5.56.1
  - @getmunin/inspector-app@5.56.1
  - @getmunin/mcp-toolkit@5.56.1
  - @getmunin/types@5.56.1

## 5.56.0

### Minor Changes

- 343ad7d: Journey messages under review now show what the recipient will actually get. Merge fields such as `{{contact.custom_fields.first_name|der}}` are only filled in at send time, so the review pane used to show the raw tags. Outreach proposals now carry a `preview` with the subject and body merged for that contact, using the same rules as the send path (org name in email only, voice openings left as written). `preview.unfilled` lists the fields the contact is missing and the fallback that will be used instead. The review and scheduled panes show the merged text, with a notice for missing fields; editing still shows the raw merge fields.

### Patch Changes

- e954c5e: Bump dependencies to their latest minor and patch releases, including better-auth 1.7.28, NestJS 12.6, React 19.3, nodemailer 10.6 and mailparser 3.15. No major versions change. `@nestjs/common` is held at exactly 12.6.0 because 12.6.1 types `applyDecorators` with a return value that TypeScript rejects as a method or class decorator. Norwegian mobile numbers now display as `+47 999 99 999` instead of in pairs, following libphonenumber's updated metadata.
- 5361aab: Move three runtime dependencies to their next major version. `imapflow` 2 (inbound email polling) is a TypeScript rewrite of the same client with an unchanged API. `@modelcontextprotocol/ext-apps` 2 moves the inspector panel onto MCP SDK 2, which the panel already used for its types; the MCP Apps wire protocol is unchanged, so panels keep rendering in hosts on either version. `@vapi-ai/web` 3, bundled into the chat widget's voice mode, upgrades Daily's call client from 0.87 to 0.94 with no SDK API changes. `@types/node` now matches the Node 24 runtime the workspace already requires.
- 3cab42c: Voice calls now read the per-channel descriptor (`agent-runtime/channel-<channel id>`) that text conversations already used. Threll and Vapi phone calls get a `[Channel]` block naming the voice channel, followed by its descriptor. A call started from the chat widget gets the widget channel's descriptor instead of the voice channel's, so one shared voice channel can take calls from several sites and each call still knows which site it is answering for. Before this, an organization running several sites from one Munin org could pin each voice channel's knowledge and store connections, but the voice agent was never told which site the call was for.
- cc41f5f: The default voice system prompt no longer tells the agent it is continuing a browser chat. Inbound phone calls through Threll or Vapi use the same prompt, so callers who had never opened the chat widget were greeted by an agent that assumed they had. The "same assistant you were chatting with" framing now lives in the continuation opener, which is only used when a widget visitor switches to voice after the agent has already replied in chat.

  Existing organizations keep the copy seeded into their `agent-runtime/voice-system-prompt` document; edit or delete that document to pick up the new default.

  `skill://conv/setup-voice-sms-channel` now explains which `agent-runtime` documents make up the voice agent's instructions, when each opener is used, and that an organization's copies are not updated by a release.

- Updated dependencies [e954c5e]
- Updated dependencies [5361aab]
- Updated dependencies [cc41f5f]
  - @getmunin/agent-runtime@5.56.0
  - @getmunin/core@5.56.0
  - @getmunin/db@5.56.0
  - @getmunin/emails@5.56.0
  - @getmunin/inspector-app@5.56.0
  - @getmunin/mcp-toolkit@5.56.0
  - @getmunin/types@5.56.0

## 5.55.0

### Patch Changes

- be3ae49: Journey versions tab is calmer: only the live version carries a badge, other publish dates are plain text, the optimiser label is a small caption instead of a boxed badge, and repeated change-summary lines are collapsed. The journey header no longer repeats "live" next to the status badge. Draft edits no longer append a change-summary line that is already there.
- @getmunin/inspector-app@5.55.0
  - @getmunin/agent-runtime@5.55.0
  - @getmunin/core@5.55.0
  - @getmunin/db@5.55.0
  - @getmunin/emails@5.55.0
  - @getmunin/mcp-toolkit@5.55.0
  - @getmunin/types@5.55.0

## 5.54.2

### Patch Changes

- @getmunin/inspector-app@5.54.2
  - @getmunin/agent-runtime@5.54.2
  - @getmunin/core@5.54.2
  - @getmunin/db@5.54.2
  - @getmunin/emails@5.54.2
  - @getmunin/mcp-toolkit@5.54.2
  - @getmunin/types@5.54.2

## 5.54.1

### Patch Changes

- eb2c801: The hosted agent runner now loads each channel's own descriptor (`channel-cch-…` in the `agent-runtime` space). The in-process client the runner uses left `channelId` and `channelName` out of the conversation it hands the runtime, so the `[Channel]` block was always empty: per-channel instructions never reached the agent on any channel, chat or email, and only the generic `channel-<type>` descriptor applied. Standalone runners that read conversations over HTTP were not affected.
- 3231fb6: The chat widget now logs why an image upload failed. A blocked or refused upload to storage used to surface only as "network error" with nothing in the console; it now logs `[munin-widget] attachment upload failed:` with the storage host, the browser's reason or the HTTP status, and, for a request that never completes, a reminder that the bucket must allow uploads from the embedding site's origin. The presigned query string is kept out of the message.

  The widget setup skill and `.env.example` now say that S3-compatible storage needs a bucket CORS rule allowing POST and PUT from any origin. Browsers upload straight to the bucket, and the widget does so from every site that embeds it, so an allow-list containing only the dashboard origin breaks visitor image uploads.

- @getmunin/agent-runtime@5.54.1
  - @getmunin/core@5.54.1
  - @getmunin/db@5.54.1
  - @getmunin/emails@5.54.1
  - @getmunin/inspector-app@5.54.1
  - @getmunin/mcp-toolkit@5.54.1
  - @getmunin/types@5.54.1

## 5.54.0

### Minor Changes

- 3f1fad2: Spam stays out of the inbox unless you ask for it. The unfiltered inbox already hid spam, but the moment you searched or set any filter, such as a channel, spam conversations came back mixed into the results. The filter panel still read "Any status" and "Any origin" over a list that left them out, so picking "Known junk senders" revealed conversations that "Any origin" had not shown.

  Now a search or filter leaves spam out as long as the status filter is at its default, and that default is labelled "All except spam". Choosing the status "Spam" shows it. Picking the origin "Known junk senders" sets the status to "Spam" as well, so the filter receipt shows both and it is clear why spam is on screen.

  `GET /v1/conversations` and `GET /v1/conversations/queue` take a new `excludeStatus` parameter, one conversation status to leave out of the results. An unknown value is refused with `conv_invalid`. `conv_list_conversations` is unchanged.

### Patch Changes

- 07e6d79: A voice call started from the chat widget now greets the caller in the widget's language. The widget's locale was stored on the conversation but never reached the voice agent, so when the visitor had not typed anything yet the agent guessed a language from the company context — a Swedish widget could open a call in Norwegian. The voice system prompt for widget calls (Threll and Vapi) now carries a `[Language]` block naming the widget locale; the agent still switches if the caller's own messages or speech are in another language. Missing or unrecognised locales add nothing.
- @getmunin/inspector-app@5.54.0
  - @getmunin/agent-runtime@5.54.0
  - @getmunin/core@5.54.0
  - @getmunin/db@5.54.0
  - @getmunin/emails@5.54.0
  - @getmunin/mcp-toolkit@5.54.0
  - @getmunin/types@5.54.0

## 5.53.0

### Minor Changes

- 5b5c344: CRM companies can carry their legal identity: a registration country (ISO 3166 alpha-2) and the number the national business registry issued there. Numbers are normalized before they are stored (spaces, dots and dashes removed; Norway's `NO` prefix and `MVA` suffix, Sweden's VAT form and twelve-digit form, Denmark's and Finland's `DK`/`FI` prefixes stripped; short UK Companies House numbers zero-padded) and the check digit is verified for NO, SE, DK and FI. An org can hold each registration at most once, so creating a second company with the same country and number fails with `crm_company_registration_conflict` naming the company that already holds it. CRM export carries the registration, and import matches an existing company by registration before falling back to domain and name.

  Owner fields now have to name a member of the org. `createCompany` accepts an owner, and setting an owner on a contact (directly or through a merge proposal's recommended patch) that belongs to someone outside the org fails with `crm_invalid` instead of storing a foreign user id.

- cf2d407: New CRM company tools: `crm_get_company` (the company plus its live contact count and open deal count), `crm_search_companies` (name or domain fragment, or an exact registration number), `crm_lookup_companies` (check up to 200 registrations and 200 domains in one call and get back only the ones that already exist, plus any registration that is not a valid number for its country) and `crm_update_company` (partial patch with `fill-null` mode, matching `crm_update_contact`). `crm_create_company` accepts a `registration` and an `ownerUserId`, and `crm_list_companies` filters by tag, owner and `unowned`. Owner fields on company tools accept `"me"` for the signed-in person; a caller with no user, such as an API key, gets `crm_invalid`. Company updates emit the new `crm.company.updated` webhook event with the changed field names. Company events now carry `registrationCountry` and `registrationNumber` (`crm.company.created` also `name`), and `crm.deal.created` and `crm.deal.stage_changed` carry `companyId`, so a receiver outside the org can key companies on their registration. The webhooks skill's deal-stage example now describes the payload as it is (`stageId` and `winLoss`; there are no `fromStage`/`toStage` fields).
- 1f25916: Journey chat now reaches signed-in people without manual CRM setup, and a page they open can start a journey.

  A signed-in identity is linked to the CRM contact that holds its signed email: on the widget's verified sign-in, on the tracker's `identify`, and when a product event sends `externalId` with `email`. A contact already linked to another identity is left alone. When a signed-in person with no contact enters a person journey, the journey creates one from the sign-in (name and signed email, no lawful basis), so a chat step can write to them. Anonymous visitors still get no contact. When the runtime enters someone from an event or a segment, the contact it creates starts no other journey, because events the runtime raises never start journeys. Before this change, journey chat was skipped with `no_chat_identity` for anyone whose contact had not been linked by hand or through a conversation.

  Page views from identified visitors now reach journeys as `analytics.page.viewed`, with `subjectType`, `subjectId`, `path`, `locale`, `referrer` and the UTM fields under `properties`. They work as an entry trigger, in `wait_for`, as a goal and as an exit; a branch's `{ event }` condition does not see them. To keep page traffic out of the journey inbox, a view is forwarded only when it is newly recorded, comes from a non-anonymous identity, and the org has a live or paused journey whose spec names `analytics.page.viewed` (checked at most once a minute per org). `skill://journeys/build-journey` and `skill://analytics/identify-visitors` describe both changes.

- b6067b8: Review queue: the languages of one CMS entry are now one decision.

  A changelog entry drafted in four languages used to show as four unrelated rows, each approved on its own. The review list now folds every entry that shares a `translation_group_id` into one row, titled in the reviewer's dashboard language (falling back to the default CMS locale, then the oldest entry), with a chip per language that fills in as languages are published. The waiting count in the tab, the sidebar badge and the overview all count that group once.

  The pane gains a language switch, a "Compare with …" view that lines up every field and the slug against the reviewer's language, and a footer of three controls: approve all waiting languages, edit, and a menu. The menu groups the rest by reach: the open language (approve only this one, dismiss it) or every waiting language (schedule all, dismiss all). `⌘↵` approves all; `⇧⌘↵` approves only the open language and moves to the next waiting one. Published, scheduled and dismissed siblings stay visible as context and can be opened, but are never work.

  The CMS preview is now framed in a browser bar that shows the path being previewed.

  Backend:

  - `CmsService.listDraftEntries` attaches `translationGroupId` and `translations` (every sibling's id, locale, status, version and title, plus whether it is the default locale) to each draft. Its limit now applies to translation groups, so a group is never cut in half at the scan boundary.
  - `publishTranslationGroup`, `scheduleTranslationGroup` and `archiveTranslationGroup` decide every waiting language of a group in one request, with one publish time. The caller sends the `{ id, version }` pairs it was shown; if any language changed, was decided elsewhere, or was drafted after the list loaded, nothing is written and `cms_translations_changed` names the languages. The single-entry approve route still re-reads the entry and cannot detect a stale list.
  - `POST /v1/cms/drafts/groups/:groupId/{approve,schedule,dismiss}` wrap those methods.

  Scheduled and Decided still list one row per language.

- 5dbb12a: Start a new email conversation with just an address. `conv_start_email_conversation` (and `POST /v1/conversations/email`) opens a fresh thread from one of the org's email channels, reusing the contact for that address or creating one. Before, the only way to email someone first was an outreach campaign.

  Who calls it decides whether mail goes out. When a signed-in person calls it, the message is sent right away (`delivery: "queued"`). When an agent calls it, the message is stored as a draft on the new conversation and sent only once a person approves it in the inbox (`delivery: "awaiting_approval"`). This holds even on channels set to `auto`: that mode lets an agent answer people who wrote in, not write to any address it chooses. An address whose CRM contact is marked do-not-contact, or whose mail is known to bounce, is refused. When the org has more than one active email channel, `channelId` is required. The route is limited to owners, admins and admin keys with `conv:write`.

  `ConvService.createConversation` takes a new `firstMessageAsDraft` flag. It stores the opening message as a `draft_reply` instead of queuing delivery. The new `skill://conv/start-email-conversation` describes how agents should use the tool.

- ae0ae20: A take-over now holds a conversation until someone releases it, closes it or marks it spam, or another teammate takes it over. It used to lapse after 30 minutes: an operator would take over from Slack or the dashboard, ask the customer for photos, and when the customer answered an hour later the AI replied to them and paged for a handover nobody needed.

  `claims.expires_at` is now nullable (migration `0144_claims_held_until_released`), and null means "held until released". The dashboard's _Take over_ button, the Slack _Take over_ button and `POST /v1/conversations/:id/take-over` without `ttlMinutes` all create an open-ended hold. `ttlMinutes` still sets a timed claim. The implicit claim a user reply makes when nobody has taken over keeps its 30-minute window, now exported as `REPLY_CLAIM_TTL_MS`. Replying under a take-over no longer shortens the hold to that window.

  Type-level break: `expiresAt` on the claim DTOs (`GET /v1/conversations/:id`, the queue's `claim`, the take-over response), the `conversation.taken_over` webhook payload and `@getmunin/agent-runtime`'s `ConversationDetail.claim` is now `string | null`. Every reader of active claims goes through the new `claimIsActive()` predicate, so an open-ended hold counts in the inbox, roster, queue ordering and Slack status line.

### Patch Changes

- a473a7d: The lead-import and customer-onboarding skills (and the support-desk-launch playbook) now find existing companies with one `crm_lookup_companies` call, by business registration or domain, before creating any, and pass the registration to `crm_create_company`. The onboarding skill also stops claiming that `crm_create_company` dedupes by domain, and its examples now use the real argument shapes: `patch.companyId` on `crm_update_contact`, `customFields` instead of `metadata` on contacts, a valid activity type, and `entityType` + `id` on `crm_set_ai_summary`.

  New skill `skill://crm/find-daily-prospects`: a seller's daily short list of companies in their territory that fit the org's ideal customer profile, each with a dated reason to call. Candidates come from company-data sources connected alongside Munin; one `crm_lookup_companies` call drops every company the CRM already knows, and the picks are stored as companies owned by the seller with a deal and the reason as the AI summary, so the next run never repeats them. It also sets the convention for a turned-down prospect: a `disqualified` tag with `prospectDisqualifiedReason` and an optional `prospectRetryAfter` date.

- 99eb7fd: Fix journey email sends, test sends and publishing for journeys with several auto email steps. The built package imported `email-template-render.ts` from `JourneyOutboxService` and `JourneySimulator`, so every journey email send and `journeys_send_test` failed with "Cannot find module". `tsc` does not rewrite `import()` paths inside a class with class-level or constructor-parameter decorators, so these are now static imports, as is the one in the template hash check. A lint rule blocks the pattern, and the build output is now checked for relative TypeScript import paths before release. The email renderer loads `mjml` on first render rather than at startup. Confirming a publish also always failed with `journeys_conflict` when two or more email steps were set to `approval: "auto"`, because the check compared the pinned templates in a key order that Postgres jsonb does not keep.

  Journey emails that failed while the import was broken (5.49.0 to 5.52.1) are not resent by this release: their proposals stay `failed` and their enrollments stay exited with `message_failed`. `journeys_list_enrollments` with `state: "exited"` lists who was affected, per journey.

- Updated dependencies [5b5c344]
- Updated dependencies [cf2d407]
- Updated dependencies [ae0ae20]
  - @getmunin/db@5.53.0
  - @getmunin/types@5.53.0
  - @getmunin/agent-runtime@5.53.0
  - @getmunin/core@5.53.0
  - @getmunin/inspector-app@5.53.0
  - @getmunin/mcp-toolkit@5.53.0
  - @getmunin/emails@5.53.0

## 5.52.1

### Patch Changes

- b05fa82: Update the MCP TypeScript SDK to 2.4.0 (`@modelcontextprotocol/node` 2.1.2), which moves `@hono/node-server` to 2.x and clears GHSA-rmxm-3fg6-px4f. Also raise the `joi` and `systeminformation` overrides past their published advisories.
- Updated dependencies [b05fa82]
- Updated dependencies [a8a095f]
  - @getmunin/agent-runtime@5.52.1
  - @getmunin/mcp-toolkit@5.52.1
  - @getmunin/inspector-app@5.52.1
  - @getmunin/core@5.52.1
  - @getmunin/db@5.52.1
  - @getmunin/emails@5.52.1
  - @getmunin/types@5.52.1

## 5.52.0

### Minor Changes

- bfedd0b: Admin API keys can now be scoped to just the modules they need, instead of only ever being minted with full (`*`) access. The dashboard's "Mint API key" dialog gained a "Full access" toggle (on by default) and, when off, a per-module read/write picker reusing the same module list and descriptions as the OAuth consent screen; the key list now shows a scope summary per key.

  The scope check already existed for MCP tool calls (`dispatch.ts`'s `hasScope`); this extends it to direct `/v1` REST calls by annotating each module's controller with `@AdmitAdminKeyScope`, so a scoped key behaves the same whether called over MCP or REST. Org/account-administration routes (API keys themselves, members, invitations, billing, and anything else gated by `@RequireRole`) stay `*`-only regardless of which module scopes a key holds — a scoped key can never mint a more-privileged key or manage the team.

- 51a0423: Journey messages can say what is on the contact. Email subject, preheader and body, and SMS and chat bodies, take `{{contact.custom_fields.<field>|fallback}}`, read when the message is sent, HTML-escaped in email, never merged into a link URL, and replaced by the fallback when the field is missing or blank. Email subjects and preheaders are now personalised too. `journeys_validate` warns about a custom field without a fallback (`merge_field_no_fallback`) and refuses one inside a link (`merge_field_in_link`) or a placeholder an email cannot fill (`unknown_merge_field`). `journeys_simulate` returns merged subjects, preheaders and SMS and chat bodies for each sample contact, and the new `journeys_send_test` sends one email step to a member of the organization, merged for a sample contact.

  Product event properties can be copied onto contact custom fields: `analytics_configure_product_event_fields` maps a property (optionally only from named events) to a field, and every recorded event that resolves to a contact writes the value, without an older event overwriting a newer one. `analytics_get_product_event_fields` reads the mappings, and the new skill `skill://analytics/copy-event-properties-to-contacts` describes the setup.

### Patch Changes

- f049b3c: Fix widget conversation list showing a blank title instead of "Conversation" for a Threll voice call where the caller said nothing. The silent-turn placeholder message is now excluded from the title/preview fallback, matching how it's already hidden from the visitor-facing message list.
- Updated dependencies [bfedd0b]
  - @getmunin/core@5.52.0
  - @getmunin/inspector-app@5.52.0
  - @getmunin/agent-runtime@5.52.0
  - @getmunin/mcp-toolkit@5.52.0
  - @getmunin/db@5.52.0
  - @getmunin/emails@5.52.0
  - @getmunin/types@5.52.0

## 5.51.0

### Minor Changes

- 965df22: `conv_update_widget_channel` now takes a `name`, matching `analytics_update_tracker`'s existing shape: renaming a chat-widget channel no longer requires creating a new one (and rotating its widget key and identity secret) just to drop a temporary suffix like the `(new)` used while running two deployments side by side during a migration.

  The dashboard's widget channel edit dialog gained the matching "Internal name" field. The analytics tracker card also gained an edit dialog — previously the only way to rename a tracker or change its origin allowlist was through MCP — and its "Edit" button now sits beside the embed/install action, which moved to a secondary (ghost) style to match the chat widget card.

### Patch Changes

- Updated dependencies [965df22]
  - @getmunin/types@5.51.0
  - @getmunin/inspector-app@5.51.0
  - @getmunin/agent-runtime@5.51.0
  - @getmunin/core@5.51.0
  - @getmunin/db@5.51.0
  - @getmunin/mcp-toolkit@5.51.0
  - @getmunin/emails@5.51.0

## 5.50.0

### Minor Changes

- 7e18952: Email templates now know where they are used. `outreach_get_email_template` returns a `usage` block listing the broadcasts, the journey email steps (in the live version, the open draft, or an older version people are still running through) and the queued journey emails that render with the template; for the default template, `viaDefault` marks the ones that name no template of their own. `outreach_delete_email_template` refuses while any of those name the template, not only broadcasts, so deleting a template can no longer break a live journey's sends. Deleting the default stays allowed: its users fall back to the built-in layout, which journey steps that send without review treat as a template change, so their emails hold until the journey is re-approved.

  The empty journeys page now says plainly that an agent sets journeys up over MCP.

### Patch Changes

- @getmunin/inspector-app@5.50.0
  - @getmunin/agent-runtime@5.50.0
  - @getmunin/core@5.50.0
  - @getmunin/db@5.50.0
  - @getmunin/emails@5.50.0
  - @getmunin/mcp-toolkit@5.50.0
  - @getmunin/types@5.50.0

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

- 131c31e: The agent can write SMS, chat messages and call openings in journeys, not only email. A message step on any channel takes `draftBy: "agent"` with a `brief`; the curator prompt states the channel's shape and limit, and `journeys_submit_draft` makes `subject` optional, requires it only for email, refuses it elsewhere and checks the body against the channel's limit (480 characters for SMS, 2000 for chat, 1000 for a call opening). SMS and calls are still approved by a person whoever wrote them; an agent-written chat step can run `auto` only after it has earned it, like an agent-written email. The `draft-step` skill covers every channel, and the journey graph marks agent-written SMS, chat and call steps.
- 0dad486: Journey steps with fixed text now run on their own once a person has read them at publish, and a changed email template holds sends instead of flooding the review inbox.

  - **Approval defaults.** The built-in journey templates and new email and chat steps added in the dashboard start on `approval: "auto"`: the publish review is the read, and after that the message sends to each person without a review, still under consent, unsubscribe, quiet hours and the weekly cap. Agent-drafted steps stay `draft_only` until they earn `auto`, and a step without `approval` is still `draft_only`. The trial onboarding playbook and `skill://journeys/build-journey` explain when to pick which.
  - **Template changes hold sends.** When an email template used by an `auto` step changes after publish, its emails stay approved and wait (re-checked hourly) instead of going back to review one by one, and one system alert per journey says it is holding emails. `journeys_get_template_changes` and `GET /v1/journeys/:id/template-changes` list the changed steps and how many emails are held; a signed-in person re-approves from the journey page, which shows the new template rendered with the step's text, re-pins the template and releases the held emails (`POST /v1/journeys/:id/template-changes/reapprove`, with the fingerprint from the list so a second change in between is refused). Emits `journey.templates.reapproved`.
  - **Transactional SMS can run on `auto`.** A `class: "transactional"` SMS step — a booking confirmation, a reminder the contact asked for — may use `auto`. Marketing SMS and every call still need a person. The journey editor gains a message type select and offers `auto` only where it is allowed (`canSendWithoutReview` in `@getmunin/types`).
  - **Consent shows up before publish.** `journeys_simulate` and the publish review warn (`no_lawful_basis`) when people in the sample would reach a marketing step without a recorded lawful basis, with how many. The trial onboarding playbook explains that product events never record consent, so the sign-up sync or an agent has to.
  - The publish dialog lists the steps that send without review first.

- 17ee11f: Bookings made through Munin become journey events. When a booking is created, changed or cancelled through the admin booking tools or the guest's self-service tools, and the guest's email is known, Munin records a `booking.created`, `booking.updated` or `booking.cancelled` product event on the guest's contact with the booking reference, start time, party size and venue. The event is recorded in its own transaction after the vendor confirms, so a failure to record it never undoes the booking. Nothing about the booking is stored beyond that event, and bookings made directly in the vendor's system do not arrive.

  A `wait` with `untilField` now reads a date-time without an offset, such as a booking's local start time, in the contact's or the journey's timezone instead of UTC. A new built-in template, `booking-reminder` (nb, sv, en), sends a reminder the day before, a thank-you after the visit, and ends the run when the guest cancels.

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

- 07b8cec: The dashboard has a Journeys page. The list shows each journey's status and its live and draft versions. A journey's page draws its graph (live or draft, with how many people reached each step), lists the people in it with their state and where they are or why they left, opens a step-by-step trace for each person, reports goal conversion against the holdout and per-step outcomes, and lists every version with its change log.

  Publishing happens here: "Review and publish" validates and simulates the draft, then shows what changed against the live version, which emails would send without review, any warnings, the dry-run counts and assumptions, and a rendered sample email. Confirming publishes exactly that version; a journey can also be paused and resumed from the page. The link an agent returns from `journeys_request_publish` opens this dialog directly. Enrollment listings now include the contact's name and email.

- 7b6a351: The dashboard can edit journey drafts. These endpoints wrap the same service methods as the `journeys_*` draft tools:

  - `PUT /v1/journeys/:id/draft` replaces the spec.
  - `POST /v1/journeys/:id/draft/nodes` adds a step.
  - `PUT` and `DELETE /v1/journeys/:id/draft/nodes/:nodeId` change or remove a step.
  - `PATCH /v1/journeys/:id/draft/settings` changes the settings.

  Every edit takes an optional `ifSpecHash`. If an agent or another person changed the draft after it was loaded, the edit is refused with `journeys_draft_changed`, so their work is never overwritten. A step id that already exists is refused with `journeys_node_exists`. The dashboard translates both codes.

  Publishing is unchanged: a person still confirms the fingerprint in the publish dialog. `journeys_list_node_types` now describes SMS, chat and call steps as well as email.

- 8d5a43c: Journeys, first part: an agent can now draft a customer journey over MCP. A journey wraps one email outreach campaign and holds a versioned graph of entry triggers, waits, branches, splits, emails, CRM and webhook actions, goals and exits. Fifteen new `journeys_*` tools create a journey, edit its draft node by node, validate it (missing or unreachable nodes, dangling edges, loops that never wait, unknown segments, templates or webhooks, a missing goal), restore earlier versions, and pause, resume or archive it. Published versions never change; every edit opens a new draft.

  New OAuth scopes `journeys:read` and `journeys:write` appear on the consent screen. Read-only dashboard routes live under `/v1/journeys`. Journeys do not run yet: publishing and the runtime engine arrive in later releases. A segment used by a journey can no longer be deleted until that journey is archived.

- 2e84199: A new playbook, `skill://playbooks/trial-onboarding`, walks an agent through launching a trial onboarding journey: the product events it needs, a ready-to-use spec (welcome email, a five-working-day wait, an invitation check, a sales flag for decision-makers, a help email with a reply path, and a subscription goal), validation, simulation, the publish hand-off and a two-week watch until the first-journey gate is met.

  Journey reports gain a run-integrity block — steps that sent more than one email and people with no logged step — shown on the report tab; both should stay at zero. Simulation assumptions are now structured (`code`, `nodeId`) and the publish dialog shows them in the viewer's language.

- 008a9a3: A person can now edit a journey draft in the dashboard. "Edit draft" on the journey's graph tab opens the editor:

  - **Select a step in the graph** to change its label, text, subject, brief, approval mode, wait duration or awaited event, and where each edge leads.
  - **Advanced (JSON)** edits any field of the step.
  - **Add a step** of any common kind after the selected step. It takes over the selected step's `next`, so it is inserted between the two steps.
  - **Remove a step** after a confirmation.

  Every save is checked against the version the editor last loaded. If an agent or another person changed the draft in the meantime, the save is refused with a translated message and the page reloads, so nobody's edits are overwritten. Steps with validation errors are outlined in the graph and listed under it.

  The layout stays automatic, and publishing still goes through the publish dialog. The `build-journey` skill tells agents that people may edit the same draft.

- 69e88f8: Journeys can act on what a reply means. Point an email's `onReply` at an agent decide step reading the reply, and its chosen edge (for example interested, question, not now, stop) decides what the journey does next while Conversations answers the person. An agent edge named `stop` also ends every other journey the person is in, with the exit reason `conversation_stop`.

  Setting a topic on a conversation now emits `conversation.topic_set` (with the topic id and slug), so a topic such as a pricing question can enter the person into a journey through an event trigger.

- c07c18a: Journeys can now send email. A message step renders its subject and markdown or MJML body in the org's email template and files it as an outreach proposal of kind `journey`, so it appears in the review inbox labelled as a journey email. The run waits there: approval sends it and the journey continues; a dismissal ends that person's run; a withdrawal skips the step. Steps the publisher set to `auto` send without review and do not post a Slack approval card. The first email opens a conversation and later steps reply in the same thread, as HTML with a working unsubscribe link and List-Unsubscribe header.

  Every journey email passes the send rules at drafting, at approval and again at send time. Marketing email never goes to unsubscribed, do-not-contact or undeliverable addresses or to contacts without a recorded lawful basis; transactional email reaches unsubscribed contacts but never do-not-contact ones. Quiet hours and valid days follow the contact's time zone, a weekly cap counts journey, campaign and broadcast emails together, and marketing email waits while the contact is talking to the team and for a cool-down after their last message. When a contact replies, the run follows the step's `onReply` path, or holds until the conversation closes.

  A campaign run by a journey no longer accepts hand-filed first touches or follow-ups, its legacy follow-up sweep skips it, and journey proposals are left out of outreach exports.

- 9b266c6: Journey monitor: the journey worker checks every live journey every 15 minutes (`MUNIN_JOURNEYS_MONITOR_MS`) and pauses a step whose bounce, unsubscribe or failed-step rate goes above `settings.guardrails` (defaults 5%, 2% and 10%, once a step has 50 sends or runs within 7 days), or the whole journey when only the total breaches. A pause raises a `journeys` system alert and emits `journey.node.paused`; runs that reach a paused step wait there until someone resumes it. New tools `journeys_get_guardrails`, `journeys_pause_node` and `journeys_resume_node`, matching `/v1` routes, and a paused-step banner with a resume button on the journey page. Migration 0129 adds `journeys` to the `org_alerts` source check constraint.
- 7714bc9: `journeys_move_enrollments` and `POST /v1/journeys/:id/move-enrollments` move open runs from older versions onto a published version. Each run continues at the step with the same id or where `nodeMap` sends it; a call without a fingerprint previews what would move and what is skipped, and the preview fingerprint confirms it. Runs that stay on the same step keep their wait; runs that move to another step start it fresh, and runs waiting on a proposal, agent or approval only move when they stay put. The live version on the journey page gets a "Move older runs here" action.
- 6a2de58: Journey optimiser: a `split` can name a `control` path and a `sampleSize`; once the sample is full everyone goes to the control, and `journeys_get_split_results` reports goal conversion, lift and a two-proportion p-value per path with a winner when one significantly beats the control. `journeys_propose_change` opens a draft version of a live journey with its hypothesis, rationale and evidence, validates and dry-runs it, and never publishes; the dashboard marks such versions as proposed. A weekly curator sweep runs `skill://journeys/optimise-journey` only for orgs with a live journey that set `settings.optimiser: "weekly"`.
- 819a5c7: Journey email steps now keep a review record: for the last 30 days, how many drafts reviewers approved as is, edited or dismissed, how many are pending and how many went out without review. `journeys_get_node_review_stats`, `GET /v1/journeys/:id/review-stats` and the report tab show it, with a "ready for auto" badge once a step has 30 reviewed drafts with at least 90% approved as is.

  An agent-drafted step can only be published to send without review after it has earned that badge; publish requests are refused otherwise, and the publish dialog shows the evidence next to each step that would stop being reviewed. Only a person can make that switch.

- 188f43b: Journeys can now be simulated, published and measured. `journeys_simulate` dry-runs a version over sample contacts — given ids, a segment, the entry segment or recent contacts — and reports who would enter or be excluded, arrivals and edges per node, exits, the send decision for every email with rendered samples, and the assumptions it made, without writing or sending anything.

  `journeys_request_publish` validates a draft, diffs it against the live version (listing emails that would send without review), simulates it and returns a dashboard path. Only a person signed in to the dashboard can confirm, through `POST /v1/journeys/:id/versions/:n/publish` with the fingerprint they reviewed; editing the draft afterwards voids the request. People already in the journey finish on the version they entered. `journeys_get_report` and `GET /v1/journeys/:id/report` show enrollments by state and exit reason, goal conversion for the treated group against the holdout, per-node arrivals and edges, and email outcomes.

- b775772: Journeys can now run. A background worker moves each person through a live journey: event triggers enroll people within the late-event window, segment triggers enroll a segment's eligible contacts on a daily, weekly or one-off schedule, and `journeys_enroll` puts someone in by hand. Waits honour valid days and hours in the contact's time zone, `wait_for` continues on the awaited event or takes its timeout path, branches evaluate contact fields, tags, product events and segments, splits and holdouts use a stable per-person bucket, and CRM and webhook actions retry with back-off before following their on-fail rule.

  Every node visit is recorded once, so a repeated or crashed tick never acts twice; `journeys_get_trace` shows the full step log with the edge taken and why, and `journeys_list_enrollments` and `journeys_eject` manage who is in a journey. Goal events are tracked for everyone, holdout included, and can end the run. Events caused by a journey's own actions never enroll anyone, which keeps journeys from triggering themselves. Event sinks now receive the emitting actor and hop count. Email steps run once sending lands in the next release.

- dddac05: Shopify order events: a Shopify connection can store a webhook signing secret, and `POST /v1/commerce/shopify/webhooks/:connectionId` turns signed `orders/create`, `orders/paid`, `orders/fulfilled` and `orders/cancelled` webhooks into `order.created`, `order.paid`, `order.fulfilled` and `order.cancelled` product events on the customer's contact, deduplicated by Shopify's webhook id. Only the order number, total, currency, status and line-item count are kept — no addresses, names or line items. `commerce_get_order_event_setup` returns the webhook URL and topics per connection, and the `skill://commerce/connect-order-events` skill walks through the setup. Journeys and segments use the events like any other product event.
- 82430d1: New events for journeys and webhooks: `crm.contact.unsubscribed` when a contact follows an outreach or broadcast unsubscribe link, `conversation.message.bounced` when a hard bounce notice arrives, and `outreach.outcome.recorded` when outcome extraction writes `outreachOutcome` to a contact. System alerts gain a `journeys` source. Journey validation now warns about agent steps when the org has no LLM provider configured: agent-host provides an `LLM_AVAILABILITY` port that backend-core reads without depending on agent-host, and `AgentHostModule` is now global so the port reaches feature modules.
- e32a230: Slack: journey email and text proposals are labelled with their journey and step instead of the wrapped campaign, and the content channel (or default channel) gets a notice when the monitor pauses a journey or step and when a journey step needs a person's approval, linking to the journey page. Journeys: the step traces and context of runs that ended are deleted after `settings.traceRetentionDays` (default 365, 30–3650) by a daily pass in the journey worker; the runs themselves stay so reports keep counting them.
- 910e921: Journey SMS steps: a `message` node can use `channel: "sms"` and send from `settings.smsChannelId`, so one journey mixes email and text messages. SMS steps carry only a body (480 characters, `{{name|fallback}}`), never send automatically and are approved by a signed-in person; replies on the SMS thread follow the step's `onReply`. Outreach proposals gain an optional `channel_id` that overrides the campaign's channel, and the review inbox shows them as SMS. A reply now resumes from the step whose message landed in the replied thread.
- 8f3e2b5: Journey `approval` and `sub_journey` steps. An approval step holds the run until a signed-in person approves or rejects it on the journey page (`POST /v1/journey-approvals/:id/decide`; agents and API keys are refused), then follows `next`, `onReject` or `onTimeout`; `journeys_list_approvals` shows what is waiting. A sub-journey step enters the person into another live journey and, with `await: true`, continues on `onGoal` when that journey reached its goal. Validation refuses sub-journeys that loop back into the journey and the runtime stops nesting at three levels. Step runs are now stamped with clock time, so steps run in one transaction keep their order in the trace.
- bccea5a: Journey tools, the journey editor and their copy are tidied up.

  - **`journeys_preview_move_enrollments`** (read-only, `journeys:read`) previews moving open runs to another version; `journeys_move_enrollments` now requires the preview's `fingerprint` and only moves.
  - **`journeys_validate`** is read-only and needs only `journeys:read`.
  - **Every draft edit tool takes `ifSpecHash`** (`journeys_replace_draft`, `journeys_add_node`, `journeys_update_node`, `journeys_remove_node`, `journeys_update_settings`), refusing with `journeys_draft_changed` when the draft changed since, as the dashboard already did.
  - **Node shapes are checked in the service**, so `/v1` and MCP refuse the same malformed node with the same `journeys_invalid` message.
  - **Review links are org-scoped.** `journeys_request_publish` and `journeys_get_template_changes` return `reviewPath` scoped to the organization where the dashboard is, plus an absolute `reviewUrl`.
  - Tool descriptions no longer direct the agent to other tools, `journeys_list_node_types` lists every settings field, and `journeys_create_from_campaign` says the campaign is locked while the journey exists.
  - **Editor.** A draft that can't be drawn lists its steps so a person can still open one in the advanced editor; a step form that would save an incomplete node says what is missing instead of sending it. New steps start with text in the dashboard's language, and the graph's step labels are translated.
  - The inbound-lead template's follow-up email no longer ends on a sentence that points at nothing.
  - Norwegian copy uses "kundereise" throughout and one word for runs, and a paused journey shows as "Pauset".

- ca5f1c7: Journey templates: six built-in starter journeys (inbound lead, trial onboarding, webinar, win-back, satisfaction after a conversation, sunset unengaged) in nb, sv and en, plus org-saved templates with `{{param:key}}` placeholders. New tools `journeys_list_templates`, `journeys_get_template`, `journeys_instantiate_template` and `journeys_save_as_template`, and the Architect skill `skill://journeys/draft-journey-from-brief` that turns a plain-language brief into a validated, simulated draft.
- 1abd29e: Journey call steps: a `message` node with `channel: "voice"` files a call proposal on `settings.voiceChannelId`, which only a signed-in person can approve. Once the call is placed the step waits for the outcome pass to record `reached`, `no_contact`, `refused` or `wrong_contact` and follows `onOutcome`, continuing on `next` after `outcomeTimeout` (default 6 hours) or for an unmapped outcome. Outcome extraction now always runs for journey calls, even when the wrapped campaign declares no extraction fields, and the dry run assumes the call is answered.
- 82d0987: A product event can now record the lawful basis a sign-up gave, so a sign-up sync can start a marketing journey for someone Munin has never seen.

  - **`consent` on `POST /v1/events`.** Each event may carry `consent: { lawfulBasis, source, givenAt?, evidence? }`, where `lawfulBasis` is `contract`, `consent` or `legitimate_interest`. Munin records it on the person before it emits the event, inside the same transaction, so a journey the event starts already sees the basis and a fixed-text welcome email is not skipped with `no_lawful_basis`. `givenAt` defaults to the event's `occurredAt`, and the evidence also names the event that carried it.
  - **Contacts for new sign-ups.** An event that carries `consent` and whose identity matches no contact creates one from the identity's email (and phone), linked to the end user. Without `consent`, events still create no contact.
  - **Never overwrites.** A basis already on record is kept, and recording one never lifts an unsubscribe or a do-not-contact mark. Each result reports `consent: "recorded"` or `"kept"`, and a retried event id records nothing again.
  - **Guarded.** Recording consent needs a key with `crm:write` as well as `analytics:write`; a key with only `analytics:write` gets `403 analytics_forbidden`. Consent for an unverified identity, for an identity with neither a contact nor an email, or with a `givenAt` in the future is refused with `400 analytics_invalid`.
  - The trial onboarding playbook and `skill://journeys/build-journey` explain the field, and the playbook's example segment now filters on the `trial.started` event instead of a tag nothing sets.

- f8732c6: Product events: your own backend can now send events such as `trial.started` or `teammate.invited` to `POST /v1/events`, authenticated with an admin API key that carries only the `analytics:write` scope. Each event names a contact, an external id, an email or a phone number; the event is stored once per event id, linked to the matching end user and CRM contact, and published as `analytics.product_event.recorded` to webhooks.

  CRM segments gain behaviour filters: `events` keeps contacts who did, or did not, trigger a named product event, optionally within the last N days and at least a given number of times. The new `analytics_list_product_event_names` tool lists the event names in use.

  Also fixed: deleting a segment that an outreach broadcast still uses now returns a conflict instead of a server error, and a contact matched by email from a conversation is now linked to that conversation's end user.

- e8a1b2f: Outreach campaigns no longer run follow-up sequences; a sequence is a journey.

  - `outreach_propose_followup`, `outreach_list_due_followups`, the daily follow-up drafting job (`MUNIN_CURATOR_OUTREACH_FOLLOWUP_CRON`) and `skill://outreach/draft-followup-email` are removed.
  - `outreach_create_campaign` and `outreach_update_campaign` no longer take `sequenceSteps`, and the service refuses new steps with `outreach_sequences_retired`. Clearing them is still accepted.
  - Campaigns keep the `sequenceSteps` they had, read-only, so `journeys_create_from_campaign` can still convert them; an import carries them over with a warning.
  - A follow-up drafted before this can still be approved, revised or dismissed, and is still refused once the prospect has replied.
  - Migration `0142_retire_campaign_sequences` closes queued runs of the retired skill and opens one alert for each enabled campaign that still lists follow-up steps and isn't run by a journey, saying its follow-ups stopped.

- 91d8afb: The server can start a chat-widget conversation for a signed-in visitor: `ConvService.startWidgetConversation` finds the visitor's verified identity from their end user (anonymous visitors are refused), reuses or creates their contact, and opens a conversation they see in the widget. The realtime gateway now tells a verified visitor's open widget about a new conversation of theirs or a new message in it even when it belongs to another session, and widget conversation summaries carry `unreadCount`. The widget refreshes its conversations on those events, counts unread messages across conversations on the launcher badge, and shows the newest unread message in a bubble that opens that conversation; dismissing the bubble hides it until the conversation gets another message.

### Patch Changes

- 188f43b: Email content and template checks run in linear time. The patterns that spot document tags, disallowed elements and `javascript:` links no longer backtrack on long runs of whitespace after `<` or `=`, which made a 50,000-character body take seconds to validate. The journey simulator's tallies also store counts only as own properties, so an edge or exit named `__proto__`, `constructor` or `prototype` counts correctly instead of reaching the object's prototype.
- f854002: Journey messages now go out through their own journey outbox instead of special cases spread through the outreach service.

  - `JourneyOutboxService` drafts journey messages, checks that the run is still live and the pinned email template is unchanged, applies the journey's send policy, and delivers by email, SMS, chat or call. It registers itself as the handler for `journey` proposals, so the outreach approve, schedule and send lifecycle no longer branches on journeys, and outreach never imports the journeys module (a test guards this).
  - The consent, suppression and deliverability check that six send paths repeated is now one `assertEligible` (marketing needs consent and no unsubscribe; transactional only respects do-not-contact; email also refuses addresses known to bounce).
  - A journey proposal's delivery settings (channel, format, template pin, send policy, auto-approval) move from the reviewer-facing `evidence` into a new `journey_delivery` column, validated on every send. A proposal whose settings can't be read is refused with `outreach_journey_invalid` instead of falling back to defaults, and a database check keeps the column set on journey proposals only. Proposals now also return `journeyEnrollmentId`, `journeyStepRunId` and `journeyDelivery`.
  - Migration `0140_proposal_journey_delivery` adds the column, copies existing settings out of `evidence` (filling the previous defaults where they were missing) and adds the check.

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

- d67a2db: The `journeys/build-journey` skill now names `journeys_list_versions` for finding the version to roll back to, and `journeys_resume` for continuing a paused journey.
- 3af36fe: Journeys and outreach no longer step on each other. `journeys_create` and `journeys_instantiate_template` now take the email channel to send from (`senderChannelId`) instead of an outreach campaign: the journey creates its own campaign, without a segment and with outreach's own drafting turned off, and campaigns report the journey that sends through them as `journeyId`. While a journey exists, `outreach_update_campaign` only accepts a new name, extraction fields or another email channel (and the channel only while the journey is not live); anything else is refused with `outreach_journey_managed` instead of silently changing or breaking a running journey. Archiving a journey releases its campaign, so a converted campaign can be run by a new journey.

  Replies on a journey's threads belong to the journey. Outreach no longer auto-drafts a reply there, so a contact who answers a journey email can't end up with two replies in review. `outreach_propose_reply` is refused while the journey run is following the reply. When the step has no `onReply` path, the run waits as before and the conversation is now flagged for the team in Conversations.

- 2309f29: `journeys_pause_node` (and `POST /v1/journeys/:id/nodes/:nodeId/pause`) now refuses a node id that no version of the journey contains, with `journeys_not_found`. Before, a mistyped id was stored as a paused node and announced with a `journey.node.paused` webhook, although no run could ever reach it.
- 853391a: Journey agent-layer fixes from review: earned auto now counts only agent drafts written from the step's current brief, so a step cannot inherit approvals from fixed text or an older brief; customer inputs in agent prompts are fenced as data, and free-form event properties and run context lose email addresses and phone numbers; an agent's answer and the step's timeout can no longer both land; save-as-template replaces whole string values only, never keys or numbers; enrich skips empty values and refuses keys Munin reads itself such as `timezone`; and a draft journey no longer takes over its outreach campaign — only a live or paused one does.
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

- 4152b48: Fix Threll voice turns still mirroring to Slack out of order after a caller's final transcript resolves later than a turn that answered it.

  The earlier fix (slack_deliveries ordered by a synthesized turn position) only reorders rows still sitting in the queue — once a later turn is posted to Slack's append-only thread, an earlier turn that resolves afterward can never be moved ahead of it. Threll actually tells us a turn's true position the moment it starts: an empty-text `isFinal: false` interim registers the turn immediately, before speech recognition resolves its text. Munin now acts on that interim — inserting a pending placeholder (shown as `…`) in true turn order — and fills it in via an update (`conversation.message.body_revised`, the same path already used for redaction edits) once the final arrives, instead of inserting a new row whenever the text resolves. The Slack post now always lands in the right slot; only its content fills in late.

- 5331110: Org-wide send rules for marketing. A new Sending page under Settings, and `outreach_get_send_rules` / `outreach_configure_send_rules` (plus `GET`/`PUT /v1/outreach/send-rules`), set a default time zone, quiet hours, allowed weekdays, a weekly cap per contact and a pause after a contact last wrote to the team. They are the floor for every marketing send: campaign first touches and follow-ups, broadcasts and journey messages. A journey's settings or a campaign's cadence rules can only make them stricter. A send that would break them is scheduled for the next allowed time in the contact's own time zone. A broadcast recipient in quiet hours or a cool-down is held back and sent later, and one already over the weekly cap is skipped with `frequency_cap`. Transactional messages and replies to a contact's own message are never held back by these rules. Nothing changes until an org sets the rules; the page and `outreach_get_send_rules` offer recommended values (20:00–08:00, 3 a week, 24 hours).

  The weekly cap now counts only marketing: transactional journey messages no longer use up a contact's allowance.

- Updated dependencies [f854002]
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
- Updated dependencies [c07c18a]
- Updated dependencies [9b266c6]
- Updated dependencies [7714bc9]
- Updated dependencies [6a2de58]
- Updated dependencies [3af36fe]
- Updated dependencies [853391a]
- Updated dependencies [853391a]
- Updated dependencies [853391a]
- Updated dependencies [18b266f]
- Updated dependencies [b775772]
- Updated dependencies [82430d1]
- Updated dependencies [e32a230]
- Updated dependencies [910e921]
- Updated dependencies [8f3e2b5]
- Updated dependencies [ca5f1c7]
- Updated dependencies [1abd29e]
- Updated dependencies [5331110]
- Updated dependencies [f8732c6]
- Updated dependencies [e8a1b2f]
  - @getmunin/db@5.49.0
  - @getmunin/types@5.49.0
  - @getmunin/inspector-app@5.49.0
  - @getmunin/core@5.49.0
  - @getmunin/agent-runtime@5.49.0
  - @getmunin/mcp-toolkit@5.49.0
  - @getmunin/emails@5.49.0

## 5.48.4

### Patch Changes

- 0e9445b: Stop a late widget greeting from swallowing the agent's answer to the visitor's first message.

  When a visitor typed before the opening greeting was stored, the greet run was aborted but still posted: it was inside the audit pass, which ignores the abort signal, and nothing re-checked the signal before posting. The greeting then landed after the visitor's message, and the reply run's post was rejected as `agent_reply_race`, a terminal skip, so the question went unanswered with no handover.

  - Greet runs skip the audit pass, and every run re-checks its abort signal after the audit and before the greet fallback post.
  - Greetings are posted with `greeting: true` and stored with `metadata.kind = 'greeting'`. The server rejects a greeting with `greet_superseded` once the end user has written, and the runner treats that code as a terminal skip.
  - The `agent_reply_race` check ignores greetings, so a greeting can never block the reply to the message it raced.

- Updated dependencies [0b22014]
- Updated dependencies [0e9445b]
  - @getmunin/agent-runtime@5.48.4
  - @getmunin/inspector-app@5.48.4
  - @getmunin/core@5.48.4
  - @getmunin/db@5.48.4
  - @getmunin/emails@5.48.4
  - @getmunin/mcp-toolkit@5.48.4
  - @getmunin/types@5.48.4

## 5.48.3

### Patch Changes

- 2143742: Upgrade dependencies with published security advisories, including `better-auth` and `@better-auth/oauth-provider` to 1.7.14 (an OAuth state value accepted as a magic-link token, and the OAuth Proxy accepting sign-in state as a provider profile, both allowing sign-in as another user), `@modelcontextprotocol/node` to 2.1.1 (unbounded request bodies and JSON-RPC batches on the HTTP transport), `undici` 7.30.1 and 6.29.1, `nodemailer` 10.2.1, `multer` 2.5.0, `body-parser` 2.4.0, `qs`, `fast-uri` and `postcss-selector-parser`.

  better-auth 1.7.3 reverted the 1.7.0 account identity change: accounts are keyed by `(provider_id, account_id)` again and `issuer` is no longer written. Migration `0121_better_auth_account_provider_key` makes `accounts.issuer` nullable, drops the `(issuer, account_id)` unique index and restores the `(provider_id, account_id)` one. Google sign-ins on 1.7.1–1.7.2 were looked up under `https://accounts.google.com` while existing rows had been backfilled as `local:oauth:google`, so a returning Google user could end up with two linked rows for the same account; the migration keeps the most recently updated one. If a provider account is linked to two different users it stops instead and applies nothing. **Apply migrations before or together with this release** — on 1.7.14 without it, every sign-up and account link fails on the `NOT NULL` column. The column is kept so existing rows still carry their issuer if a deploy rolls back.

- Updated dependencies [2143742]
  - @getmunin/core@5.48.3
  - @getmunin/db@5.48.3
  - @getmunin/agent-runtime@5.48.3
  - @getmunin/mcp-toolkit@5.48.3
  - @getmunin/inspector-app@5.48.3
  - @getmunin/emails@5.48.3
  - @getmunin/types@5.48.3

## 5.48.2

### Patch Changes

- d2cc203: Product cards under an agent reply now show the products the agent chose, not everything its last catalog search returned. A search the agent ran only to check stock used to attach every match: on a Magento store, asking whether "svart blank" was in stock put three black watch straps next to the glasses being discussed, and a handover reply got cards too. The runtime now offers the agent a local `show_products` tool whenever catalog tools are available. The agent passes the `productRef`s its reply is about, and only those become cards, in the order given, taken from any `commerce_search_products` or `commerce_get_product` result in the turn. Refs the turn never looked up are refused, so the agent can't invent cards. When the agent doesn't call the tool, the reply has no cards. The commerce skill now describes this.
- b7c5291: Upgrade dependencies with published security advisories: `@modelcontextprotocol/server` and `@modelcontextprotocol/client` to 2.3.0 (cross-client message delivery on shared transports, request-validation memory exhaustion, bearer tokens accepted across audiences, credentials re-sent on cross-origin redirects) and `zod` to 4.6.6 (memory exhaustion on oversized constrained collections). Transitive `ip-address`, `follow-redirects`, `launch-editor`, `shell-quote` and `vite` are pinned past their advisories too.
- Updated dependencies [d2cc203]
- Updated dependencies [b7c5291]
  - @getmunin/agent-runtime@5.48.2
  - @getmunin/core@5.48.2
  - @getmunin/inspector-app@5.48.2
  - @getmunin/mcp-toolkit@5.48.2
  - @getmunin/types@5.48.2
  - @getmunin/db@5.48.2
  - @getmunin/emails@5.48.2

## 5.48.1

### Patch Changes

- a27703a: Self-hosted `docker compose` builds now always pull the latest `node:24-alpine` base image instead of reusing a cached one, so a rebuild picks up Node.js security releases. The 2026-10-21 Node.js releases (24.22.1) fix a Brotli decoder out-of-bounds write that permits remote code execution and two TLS certificate hostname-validation bypasses; outbound `fetch` decodes Brotli responses, so website imports reach the affected code. If your images were built before 2026-10-21, rebuild and restart with `docker compose up -d --build`.
- @getmunin/agent-runtime@5.48.1
  - @getmunin/core@5.48.1
  - @getmunin/db@5.48.1
  - @getmunin/emails@5.48.1
  - @getmunin/inspector-app@5.48.1
  - @getmunin/mcp-toolkit@5.48.1
  - @getmunin/types@5.48.1

## 5.48.0

### Minor Changes

- 3576592: fix(conv): keep organizations' email off the shared sender's own domains, and stop emailing widget addresses nobody verified

  An email channel with `outbound.provider: 'mailer'` sends through the deployment's shared mailer, and its `fromAddress` only had to be a valid email address. Any organization could therefore send mail that passed the shared sender's DKIM as the deployment's own addresses, or as another organization whose domain is verified on the same mail account.

  The shared mailer now sends as a channel's `fromAddress` only when the address's domain is listed in the new `MUNIN_MAIL_ORG_FROM_DOMAINS` setting (comma-separated, exact domain match). When the setting is unset, no domain is listed. A channel on any other domain keeps working: its mail goes out from the address in `MUNIN_MAIL_FROM`, with the channel's `fromName` as the display name and its `fromAddress` as the Reply-To, so replies still reach the organization's mailbox. A `replyToTemplate` or a reply-domain address still takes precedence as the Reply-To, and the Message-ID uses the domain the mail is actually sent from. A single-organization deployment can set `MUNIN_MAIL_ORG_FROM_DOMAINS=*` to allow any address, but that lets every organization pick any From address on the shared sender. Channels that send through their own SMTP server are unaffected.

  The rule covers every path that sends through a channel on the shared mailer: conversation replies, outreach sends and broadcasts, `conv_send_email_channel_test`, and the chat widget's email follow-ups. `conv_configure_email_channel` and `POST /v1/conversations/channels/email` now return `effectiveSender` (`from`, `usesDeploymentSender`, and a `note` when the deployment sender is used), so the caller can see what recipients will get. On the shared mailer, a `replyToTemplate` containing `{conversationId}` is now filled in, where it used to be sent as written.

  The chat widget's email follow-up, which emails an unread reply to the visitor after about ten minutes, now only goes to an address Munin can trust: one signed through widget identity verification, attested by the organization, or received through an email channel. An address the visitor typed into the widget (`visitor.email`, `PATCH /v1/widget/visitor`) or that sits on an anonymous session no longer gets follow-ups. Previously an anonymous visitor could make the organization's mailbox email any address, quoting the visitor's own messages.

### Patch Changes

- 85153b7: fix(security): cap response sizes from org-chosen hosts and IMAP servers

  `safeFetch` now limits how much of a response body it will deliver, counted after decompression: 16 MB by default, adjustable per call with `maxResponseBytes`. A response whose `content-length` already exceeds the limit is refused before its body is read, and a body that grows past it while streaming fails with `ResponseTooLargeError` (`code: 'response_too_large'`). Previously only the destination was checked, so a store, booking system, custom MCP server, LLM provider or webhook receiver configured by any organization could answer with a gzip bomb or an endless body and exhaust the memory of the process every organization shares. Streaming reads, such as provider and MCP event streams, still arrive chunk by chunk. `safeFetchCompat`, which the MCP client uses, goes through the same limit. `findResponseTooLarge(err)` finds the error behind a wrapper.

  Connector calls report an oversized vendor response as `connectors_vendor_error` (and a failed connection test), rather than a 500. Callers that legitimately take more set their own limit: CMS asset upload from a URL (50 MB) and social post media (the platform's video limit). Callers that already enforced a smaller limit pass it through: website import pages (5 MB) and OAuth client icons (256 KB). Webhook deliveries and rate-limited provider retries now discard the response body they never read.

  IMAP connections for email channels, in the poller and in `conv_test_email_channel`, replace the library's gigabyte-scale parser defaults with 1 MB lines, 40 MB literals and 48 MB responses. The poller asks for each new message's size first and downloads at most 64 MB per poll; a message the server reports as larger than 40 MB is skipped and logged instead of downloaded, and the cursor moves past it only once every earlier message has been stored. A server that sends more than it declared fails the poll, which counts toward the channel's failure backoff like any other connection error.

- e676699: fix(security): confine contact extraction to the conversation's own contact

  The contact-extraction pass that runs when a conversation closes (`skill://crm/extract-contact-from-message`) no longer has `crm_lookup_contact`, `crm_create_contact` or `crm_update_contact`. It reads the conversation and records what it found with a new tool, `crm_apply_conversation_identity`, which decides on the server which contact to write and which fields it may touch:

  - The target is the contact linked to the conversation's end-user, else an unlinked contact matching an email or phone the conversation has proven (a channel- or org-attested identity whose messages neither failed DMARC nor arrived forwarded), else a new contact linked to the end-user and tagged `from-chat`. An address someone merely typed in chat never selects an existing contact, so a visitor writing "I'm the CEO, call me on …" no longer edits the CEO's record.
  - Only empty name, email, phone and title fields are filled. Tags, owner, custom fields and do-not-contact status are never written, and an existing value is never overwritten.
  - An unproven email or phone that another contact already holds is dropped rather than attached or duplicated.
  - Mailing-list, auto-reply and bounce senders are skipped, and a role-account sender records its email only — rules the skill previously had to follow on its own.

  Previously the pass ran with the full CRM write surface, `crm_update_contact` overwrote by default, and the "fill empty fields only" rule lived only in the skill text, so text in a closed conversation could steer it into editing any contact in the organization.

  Background skill passes can now be pinned to the record that triggered them. `pinnedToolArgsFor` (`@getmunin/types`) maps a skill to tool arguments taken from the job's source event, and `runSkillPass` refuses a call whose pinned argument names anything else (`withPinnedArgs`, `@getmunin/agent-runtime`). Contact extraction is pinned to its conversation for both `conv_get_conversation` and `crm_apply_conversation_identity`; signature stripping is pinned to its message. A bound job whose payload lacks the id fails without retrying, as `unbound_job_payload`.

  `conv_strip_message_signature` now refuses (`not_a_prefix`) a new body that is not a leading portion of the stored one, compared with whitespace runs collapsed, so the signature pass can cut a trailing block but cannot rewrite a customer's message. The job prompt carries the stored, redacted body and the sender address inside `<data>` fences instead of the raw parsed text.

- bb78813: Custom MCP servers no longer receive a customer's identity when the email that prompted the reply may be forged. If the latest customer message on an email conversation failed its DMARC check or was forwarded, the signed `X-Munin-Identity` assertion now leaves out `sub`, `email`, `phone`, `name` and their provenance, and carries an `identity_withheld` claim (`sender_auth_failed` or `sender_forwarded`) instead. A spoofed `From:` address could previously reach the org's own server as `channel_asserted` and let a personal tool act as that customer; servers that gate on `email` and its provenance, as the reference implementation does, now refuse with no change on their side. This matches the refusal Munin's own order, booking and contact self-service tools already apply. The custom MCP connector skill and the "Connect your own system" guide describe the withheld assertion.
- f9f30fc: fix(auth): stop trusting GitHub for email-based account linking, and show where an OAuth client sends you before you consent

  Signing in with GitHub no longer attaches the GitHub account to an existing Munin user unless GitHub reports the email as verified. GitHub was on the account-linking trusted list, which skips the check on whether the provider verified the email, so anyone could add another person's address to a GitHub account without confirming it and then sign in to that person's Munin account. Google stays trusted, since it only returns addresses it has verified. GitHub users whose primary email is verified are linked exactly as before.

  The OAuth consent screen now shows the host the authorization code will be sent to ("You'll be sent back to …") next to the client's name, before you approve, instead of only after. That host is read from the signed authorization request, so it is the address actually used.

  Client registration is open to anyone, so a client can call itself anything. When a client's name claims a well-known product (Claude, ChatGPT, Cursor, Grok or Copilot, or the vendor behind it) but one of its registered redirect addresses is a remote host that product does not own, `GET /v1/oauth/clients/:clientId` returns `impersonates: "<product>"`. The consent screen then names the client by its redirect host, drops the client-supplied logo, and shows a warning telling you to deny the request unless you trust that host. The icon endpoint serves the generic icon for such clients. Redirects to the local machine (`localhost`, loopback addresses and custom app schemes) do not trigger the warning, so local tools that register under a product name keep their normal screen.

- cdb062c: fix(realtime): the `/v1/realtime` socket now applies the same access rules as the HTTP control plane

  - OAuth access tokens issued for `/mcp` are refused on the handshake (`401`), and admin API keys need scope `*` and the admin audience (`403 realtime_forbidden` otherwise).
  - Members receive conversation events only, on the `org` and `conversation` channels; owners and admins keep the full org stream.
  - Chat widget and end-user sockets receive only visitor-facing conversation events, reduced to the ids needed to refetch (`conversationId`, plus `messageId` / `authorType` on messages and `status` on a status change). Internal notes, drafting instructions, hand-over reasons, operator ids and internal messages are no longer sent to them.

- 9e2c63e: Slack installs and Slack user mapping are tightened so another organization can no longer attach your Slack workspace to itself, or act as one of your members from a shared channel.

  - `slack_get_install_url` (and the dashboard's Connect Slack button) now hand out a Munin link instead of a Slack authorize link. It only continues to Slack in a browser signed in to Munin as an owner or admin of the organization the link was made for, and the install must come back to that same browser and person. Each approval round trip completes at most once, and the link expires after 10 minutes. Previously a link minted through MCP could be completed by anyone who opened it, so a workspace admin tricked into approving one connected their workspace to the wrong organization.
  - The Integrations page now explains why an install did not go through (not signed in, not an owner or admin, link expired or already used, declined in Slack).
  - Slack users are linked to members by profile email only when they are full members of the connected workspace. Guests, deactivated accounts and people from another workspace sharing a channel over Slack Connect are never matched by email; link a guest by hand with `slack_link_user` when needed.
  - Replies and button clicks from a user whose home workspace is not the connected one are refused even when that Slack user is already linked, so links created before this change cannot be used from outside the workspace.

- Updated dependencies [85153b7]
- Updated dependencies [e676699]
  - @getmunin/core@5.48.0
  - @getmunin/agent-runtime@5.48.0
  - @getmunin/types@5.48.0
  - @getmunin/mcp-toolkit@5.48.0
  - @getmunin/db@5.48.0
  - @getmunin/inspector-app@5.48.0
  - @getmunin/emails@5.48.0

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

- 9e80684: Organizations can now keep branded email templates for outreach, written in MJML.

  A template is a complete MJML document holding the org's layout: logo, colours, fonts, and a footer with the organization's name and the unsubscribe link. Each message's content goes in at one marked spot. Templates are stored per organization in the new `outreach_email_templates` table (migration `0118_outreach_email_templates`), and one of them can be the org default. They are compiled with MJML 5 into the table-based, inline-styled HTML that Outlook, Gmail and Apple Mail render consistently.

  New admin tools, with matching endpoints under `/v1/outreach/email-templates`:

  - `outreach_create_email_template`, `outreach_update_email_template`, `outreach_get_email_template`, `outreach_list_email_templates` and `outreach_delete_email_template` manage templates. Names are unique per org, and marking a template as default clears the previous one.
  - `outreach_preview_email_template` renders sample content through a saved template, through unsaved MJML, or through the org default. It sends nothing and returns the final HTML, a plain-text part, the size in bytes, and warnings.

  Templates use a fixed set of placeholders: `{{content}}` (required, exactly once, where sections may go), `{{unsubscribe_url}}` (required, in an `href`), and optionally `{{subject}}`, `{{preheader}}`, `{{org_name}}` and `{{name}}` / `{{name|fallback}}`. Unknown placeholders are refused. Content comes as markdown, which the template styles as one text section, or as an MJML fragment of sections for richer layouts such as release cards. Values are HTML-escaped when they are filled in.

  Validation runs MJML in strict mode and reports the template or content line an error is on, without exposing server paths. Templates and MJML content that contain scripts, iframes, forms and other form controls, `<base>`, `<meta>`, `<link>`, inline event handlers, `javascript:`, `vbscript:` or `data:` URLs, CSS `@import` or `expression()`, or `<mj-include>` are refused. File includes are switched off. Warnings flag images without alt text, and HTML above 90KB, since Gmail clips messages above 102KB and the cut hides the unsubscribe footer.

  A new skill, `skill://outreach/design-email-template`, walks an agent through collecting the brand, drafting the MJML, previewing it with both content formats, and saving it.

  Nothing is sent through a template yet. This lays the groundwork for sending one approved message to a whole segment.

- 9e80684: Opening an outreach unsubscribe link no longer unsubscribes anyone by itself. It now shows a confirmation page, and the unsubscribe happens when the recipient presses the button.

  Before this change, `GET /v1/outreach/unsubscribe?token=…` unsubscribed the contact on the spot and answered with raw JSON. Corporate mail security scanners open every link in an incoming email before the recipient sees it, so a scanner could unsubscribe a contact who never clicked anything. The same URL now behaves like this:

  - `GET` renders a small confirmation page in English or Norwegian (picked from `Accept-Language`) that names the organization and changes nothing. A tampered or missing token gets a 400 page that tells the recipient to reply and ask to be removed instead.
  - `POST` performs the unsubscribe and is idempotent. It takes the token from the query string, or from a `token` field in the body. A browser posting the confirmation form gets a page back; any other caller gets `{ ok, alreadyUnsubscribed, contactFound }`. The CRM activity it logs now records whether the request came from the page or from a mail client's one-click button.

  Outreach first-touch emails now carry RFC 8058 one-click unsubscribe headers (`List-Unsubscribe` and `List-Unsubscribe-Post: List-Unsubscribe=One-Click`) pointing at the same URL whenever the campaign requires unsubscribe, so Gmail, Yahoo and Outlook can show their built-in unsubscribe button. They require these headers from bulk senders. The headers are only added when the API base URL is `https`, because the RFC requires an https target. A deployment served over plain http gets the footer link only.

  Unsubscribe tokens no longer expire. They were rejected two years after they were issued, so an old email's opt-out link stopped working. `verifyUnsubscribeToken` still takes an explicit `maxAgeSeconds` for callers that want a limit. Rotating `MUNIN_KEY_PEPPER` still invalidates every unsubscribe link already sent; the page then tells the recipient to reply and ask to be removed.

- 36a0190: Keep chat-widget conversations that no one wrote in out of the inbox and out of Slack. Opening the widget starts a conversation and the agent greets straight away, so every visitor who closed the panel without asking anything used to leave an open conversation in the inbox, a Slack thread, and a "resolved" reply in that thread when auto-close reached it two days later.

  A new `conv_conversations.unengaged` flag marks a conversation the widget opened. It clears on the first visitor message, when a voice call starts in the widget, or when a teammate writes in the conversation. While it is set:

  - the conversation is left out of `conv_list_conversations`, the inbox queue and its counts, the usage tile, the first-run setup state and the identity profile's conversation count;
  - the Slack bridge records its deliveries but holds them back. They are released when the flag clears, so the thread then appears with the full history, greeting included, in the original order;
  - auto-close skips it.

  A new hourly sweep deletes unengaged conversations after 24 hours without activity. It skips any conversation that still has attachment rows; the attachment GC removes those uploads first, and a later sweep deletes the conversation. A visitor who comes back to a swept session gets a new conversation when they write. Configure it with `MUNIN_CONV_UNENGAGED_CLEANUP_CRON` (`off` disables it) and `MUNIN_CONV_UNENGAGED_IDLE_HOURS`. The sweep shares `MUNIN_CONV_AUTO_CLOSE_DISABLED` with auto-close.

  Migration `0120_conv_unengaged_conversations` adds the column and a partial index. It also flags existing widget-opened conversations that hold no visitor or teammate message, so the first sweep clears the backlog. Slack threads already posted for those conversations stay in Slack.

### Patch Changes

- a481097: Demoting an owner or admin to member now revokes the `mn_admin_*` API keys they created, the same way removing them from the organization already did. A revoked key stays dead if the person is promoted again.

  Admin keys also stop resolving as soon as the person who created them is no longer an owner or admin, even if the key was never revoked. This covers keys left over from demotions made before this change: they could still call admin MCP tools and the `/v1` export and import routes.

- 47c7301: An email the agent sends without a person approving it now only embeds images hosted by the deployment itself.

  A markdown image in an outbound reply used to become an `<img>` for any `https` URL. The recipient's mail client loads images on open, so an auto-reply could carry data to any host named in an image URL — for instance when a forged message asks the agent to put the customer's order details into one. The email adapter now decides per message:

  - **Written or approved by a person** — a teammate's reply, a draft a teammate sent from the dashboard (both stored with `authorType: 'user'`), or an outreach proposal a person approved: images from any absolute `https` host render as before.
  - **Everything else**, including auto-replies, handover fallback messages and replies an API key sends from a draft: only images from the API base URL and the asset storage's public origin render, plus `cid:` attachments. Any other image is reduced to its alt text.

  Quoted history always uses the restricted rule, so a teammate's reply can't re-send an image from an earlier auto-reply. Relative and protocol-relative image URLs no longer render in any email. Links are unchanged, and images customers send in are unaffected — they are stored as attachments, not rendered from markdown.

  Outreach sends now stamp the message with `metadata.approvedOutreachProposalId`, which is how the adapter recognises them. `renderEmailHtml` takes `{ body, quoted }` options; each accepts `{ imageOrigins }`, and leaving `imageOrigins` out allows any absolute `https` image.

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

- 76f98ce: Cap how many pixels an uploaded image may decode to, and how much a public analytics beacon may store.

  A small, highly compressed PNG can decode to hundreds of megapixels, so an anonymous widget upload or an inbound email could make the server allocate gigabytes. Images over 8192×8192 pixels (about 67 megapixels, comfortably above a 50-megapixel phone photo) are now handled without being decoded:

  - Widget and dashboard attachment uploads are rejected with `conv_attachment_too_many_pixels`, translated in the dashboard. An uploaded object is purged, and `storeBytes` refuses before writing.
  - Inbound email images are dropped with the reason `too_many_pixels`.
  - CMS assets keep the upload but get no variants; the variant worker settles them as undecodable.
  - Social media transcoding reports the image as undecodable.

  Dimensions are read from the image header without decoding it, and every decoding `sharp` call also sets `limitInputPixels` as a backstop.

  Analytics beacons (`POST /v1/a/t` and `POST /v1/a/v`) used to accept up to 4 MB of `metadata` per event through the public tracker key. Metadata that serializes to more than 4 KB is now dropped and the view is still recorded, the same way over-long fields are truncated rather than losing the event. Request bodies under `/v1/a` are capped at 64 KB, which is what `navigator.sendBeacon` can send anyway; larger bodies get a 413.

- 773fa18: Imports and CMS entry writes now refuse ids that belong to another organization.

  **Imports.** `conv_import`, `crm_import`, `outreach_import`, `analytics_import` and `cms_import`, plus their `/v1` transfer endpoints, used every id in a caller-supplied `idMap` as-is. A foreign key only proves the row exists, not that it belongs to the caller's organization, and row-level security checks the new row's own `org_id`, not the rows it references. That let an import attach records to another org's data: messages to its conversation, activities and deals to its contacts and pipelines, proposals to its contacts, analytics identities to its end users. The widget email-fallback worker then emailed such a planted message to the other org's customer.

  Before writing, each import now does one batched lookup per reference kind. Every target that came from the caller's `idMap` and wasn't remapped by the import itself must exist in the caller's organization. Otherwise the whole import is refused with `<module>_import_invalid`, and the message names the offending idMap key. `kb_import` already resolved its parent space through a row-level-security-scoped lookup and is unchanged.

  **CMS entries.** `cms_create_entry`, `cms_update_entry` (and the dashboard draft editor that uses it), `cms_restore_version` and `cms_import` used to accept any string in an `asset` or `reference` field, in an array of either, inside blocks, and in an inline `ref://` token. Now every asset or entry id a write introduces must exist in the caller's organization, checked with one batched lookup per write. Otherwise the write is refused with `cms_invalid_reference: field "<name>" points at <asset|entry> <id>, which does not exist in this organization`, with a matching `fieldErrors` entry. The dashboard shows a translated message for it (`errors.cms_invalid_reference`, en and nb).

  - Ids already stored on the entry aren't re-checked, so an entry whose own reference was later deleted still saves.
  - Inline `asset://` tokens keep their existing check.
  - `cms_import` drops an `asset`/`reference` field value that is neither part of the import nor in the target organization, with a warning naming the entry, field and id. Before, the source id was stored and resolved to nothing. An unresolvable inline `ref://` token is left in place, with a warning.

  No foreign data was exposed by planted CMS ids. Delivery, `cms_get_entry`/`cms_search_entries` expansion and asset-reference tracking already looked assets and entries up within the entry's own organization, so a foreign id resolved to `null`.

  - Entry-reference tracking (`cms_references`) still recorded the cross-org link. It now records only references to entries in the same organization, as asset-reference tracking already did.
  - This also fixes a 500 when saving an entry whose referenced entry had been deleted: the tracking insert used to hit the foreign key.

  **Defense in depth:**

  - The widget email-fallback worker only selects, quotes and counts messages whose `org_id` matches the conversation's.
  - `loadPriorMessagesForQuote` now takes an `orgId`, so the email adapter's quoted history is filtered the same way.
  - The outreach scheduled-send worker now sends each proposal in an RLS-scoped transaction for that proposal's organization, instead of with RLS bypassed. A proposal that references another org's contact can no longer be delivered.

  **Audit log.** `analytics_import` marks a tracker's `identityVerificationSecret` input as sensitive, so a plaintext secret passed to it is redacted in the audit log. The import never stored it.

- 47c7301: A dashboard session can no longer reach `/mcp` by changing the case of the path.

  `/mcp` refuses session cookies so that a signed-in dashboard user can't use the MCP surface, which is restricted to owners and admins, without going through OAuth. That check compared the path case-sensitively, but Express matched routes case-insensitively, so a request to `/MCP` reached the MCP controller with the cookie accepted. A session carries every scope, and it carried the `admin` audience whatever the user's role, so a `member` could call every admin tool this way.

  Three changes close it:

  - `createApp` now builds its Express instance with case-sensitive routing, so `/MCP` is a 404 and every path-prefix check sees the same path the router dispatches on. A deployment that addressed a route with different casing from its declaration will now get a 404 for it.
  - The auth guard's MCP check ignores case as well, for apps that build their Express instance some other way.
  - A session only carries the `admin` audience when the user is an owner or admin of the org it resolved to. Control-plane routes never read the audience for sessions, so the dashboard is unaffected.

- 76f98ce: Refuse to boot in production without a real API-key pepper and encryption key.

  `createApp` now checks `MUNIN_KEY_PEPPER` and `MUNIN_ENCRYPTION_KEY` when `NODE_ENV=production`, the way `MUNIN_AUTH_SECRET` was already checked. Startup fails when either is missing, shorter than 16 characters, or looks like a placeholder or dev value (the same patterns the auth secret check uses, including the `.env.example` defaults). An empty pepper used to fall back to `''` silently, which let anyone sign preview, attachment, unsubscribe, email-open and voice-call tokens; `hashSecret` now throws in production when no pepper is set.

  The minimum is 16 characters rather than the auth secret's 32 because neither value can be rotated cheaply: a new pepper invalidates every API key, widget key and signed link, and a new encryption key makes stored channel, connector and LLM secrets unreadable. The error message says so, so an operator sets the existing value instead of generating a new one.

  The Docker image is unaffected: its entrypoint already generates and persists both values when they are unset or left at their placeholders.

  New exports from `@getmunin/core`: `assertProductionKeySecrets`, `assertProductionSecret`, `isPlaceholderSecret`, `readKeyPepper` and `MIN_PRODUCTION_KEY_LENGTH`.

- fcc6699: The support agent's own replies no longer resolve a pending handover. Before, only the turn that raised the handover kept the flag up; when the customer wrote again ("should I stay in the chat?") the agent's next reply cleared `needsHumanAttention`, emitted `conversation.handover_resolved` (shown in Slack as "Handover resolved — a human replied"), dropped the conversation from the needs-you queue, and queued a knowledge-base gap-curation pass that treated the agent's holding reply as a teammate's answer.

  Both runner REST clients (`createMuninRestClient` and the in-process client) now always send runner replies with `preserveAttention: true`, and `postAgentMessage` no longer takes a `preserveAttention` option. A handover is resolved by a teammate replying, an operator's agent replying through `conv_send_message` or the control plane, or by closing the conversation.

- 47c7301: On an email conversation, a forged or forwarded message can no longer read the customer's orders, bookings or CRM contact.

  The self-service booking writes already refused when the latest customer message failed DMARC for its `From` address or was forwarded. Reads were left open on the reasoning that the reply goes to the real owner of the address. That reasoning breaks once the reply can carry data elsewhere: a forged message could ask the agent to put the answer into an image URL, which the recipient's mail client then fetches.

  - `commerce_list_my_orders`, `commerce_get_my_order`, `bookings_list_my_bookings` and `bookings_get_my_booking` now refuse with `connectors_sender_auth_failed` / `connectors_sender_forwarded` under the same conditions as the writes.
  - `crm_get_my_contact` and `crm_update_my_contact` refuse with `crm_sender_auth_failed` / `crm_sender_forwarded`.
  - `ConnectorsService.requireEndUserEmailForWrite` and `optionalEndUserEmailForWrite` are gone, since reads and writes now share one check: use `requireEndUserEmail` and `optionalEndUserEmail`.

  Messages with no DMARC result are treated as before.

- a481097: A stored connector secret, mail password or LLM provider key is no longer sent to a host it was not entered for. Before, an update that changed a connection's address kept the stored secret, so the next call sent it to the new host. That turned "agents never see credentials" into two tool calls for a prompt-injected agent.

  - `connectors_update_connection` and `PATCH /v1/connectors/:id` refuse a change that moves a connection to a different origin unless the secret is supplied in the same change. The error is `connectors_secret_required`. This covers a custom MCP `url`, Magento and Gastroplanner `baseUrl`, and Shopify `shopDomain`. Adapters mark these fields with the new `endpoint` flag on `ConnectorConfigFieldInfo`, which `/v1/connectors/vendors` now returns. A different path or letter case on the same origin keeps the secret.
  - `conv_configure_email_channel` refuses a changed SMTP or IMAP `host` unless that transport's password comes with the change. The error is `conv_secret_required`.
  - `PUT /v1/agent-config` refuses a `providerBaseUrl` on a different origin when an org key is stored and no new `providerApiKey` comes with it. The error is `agent_config_key_required`. The check runs before the key is decrypted, so neither the credential probe nor the model list ever reaches the new host. A path change on the same origin keeps the key, and an org with no stored key, or one clearing its key in the same change, can change the URL freely. Before, switching provider presets re-sent the old key to the new provider to validate it.
  - The dashboard asks for the secret again once the address changes: in the connector dialog, the email channel dialog, and the AI provider card on the setup wizard and AI settings page. All three error codes have English and Norwegian messages.

  The agent path is unchanged in one respect: secrets are still rejected there. An agent moves a connection by deleting it and creating it again, which returns a fresh credential link, or leaves the change to a person in the dashboard.

  `ResolvedProviderAuth` is now a union: a `managed: true` result must carry its own `baseUrl`. The runner no longer falls back to the org's `providerBaseUrl` for a managed key. If a host's `resolveProviderAuth` returns a managed key without a base URL, the runner logs an error and does not start, instead of sending a deployment-supplied key to an address the tenant chose. **Hosts that pass `resolveProviderAuth`** must include `baseUrl` on every managed result. TypeScript callers get a compile error until they do.

- fdc79d3: The widget email fallback no longer emails a visitor because of a system message. A voice call that ended in the widget adds a "Call ended" line to the conversation, and a visitor who closed the tab before it rendered got that line emailed to them ten minutes later, with the call transcript quoted under it, although nobody had written to them. Only unread replies from a person or the AI agent now count as something to email about. System messages still appear in the quoted history when a real reply triggers the email.
- 2e47422: fix(widget): keep a signed-in visitor's chats away from the next person on the same browser, and refuse widget keys on `/mcp`

  A widget session that a signed-in user has used now belongs to that user everywhere, not only on attachment uploads and `PATCH /v1/widget/visitor`. An anonymous caller, or one verified as a different `externalId`, gets an empty `GET /v1/widget/messages`, does not see the session in `GET /v1/widget/conversations`, receives none of its realtime events or typing indicators, and gets `403 conversation_identity_mismatch` from `POST /v1/widget/messages` and `POST /v1/widget/conversations`. Previously the reads and the realtime socket only checked ownership for verified callers, so after a sign-out on a shared browser the next anonymous visitor reused the stored session id and saw the previous user's conversation. All paths now share one ownership check.

  Anonymous widget traffic can no longer attach itself to a signed-in contact: an anonymous visitor who types an email a signed-in contact already uses gets a contact of its own, and an `externalId` placed in `visitor.metadata` is dropped instead of being stored as an identity claim. A new anonymous visitor whose email another end user already holds no longer fails with a 500; the email is left off their record, as it already was for returning visitors.

  The chat widget records which user its stored session belongs to. A page that loads without `data-external-id` after a signed-in user, or an `identify` call with a different `externalId`, starts a fresh session with no history. `window.mn.widget.logout()` does the same on demand for sign-outs that don't reload the page. If the server reports that a session belongs to someone else, the widget moves to a new session and resends.

  `mn_widget_*` keys are refused on `/mcp` with `403 mcp_widget_key_rejected`, before the per-org burst limiter and daily quota run. No MCP tool accepts the widget's only scope, so the key had no use there, but every call it made counted against the organization's MCP limits and let anyone holding a site's public key throttle its admin clients.

- Updated dependencies [a481097]
- Updated dependencies [0a40a23]
- Updated dependencies [e29ed5c]
- Updated dependencies [47c7301]
- Updated dependencies [9e80684]
- Updated dependencies [9e80684]
- Updated dependencies [9e80684]
- Updated dependencies [76f98ce]
- Updated dependencies [fcc6699]
- Updated dependencies [36a0190]
  - @getmunin/core@5.47.0
  - @getmunin/agent-runtime@5.47.0
  - @getmunin/db@5.47.0
  - @getmunin/mcp-toolkit@5.47.0
  - @getmunin/types@5.47.0
  - @getmunin/inspector-app@5.47.0
  - @getmunin/emails@5.47.0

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

- 3a9d690: Conversation titles are now written in the customer's language instead of always in English.

  The set-topic-and-title curator skill gives chat, SMS and voice conversations a short title, and the chat widget shows that title as the heading of the customer's own conversation. The skill never said which language to use and every example was English, so a customer writing in Norwegian saw an English heading above their chat. The skill and the job prompt now ask for the title in the language the customer wrote in, with a non-English example. Topic names are unaffected: they are org-wide buckets only operators see, and new ones follow the language of the org's existing topics.

  Titles already set on existing conversations are not rewritten.

- Updated dependencies [51ea7c0]
- Updated dependencies [db1ef83]
  - @getmunin/db@5.46.0
  - @getmunin/types@5.46.0
  - @getmunin/agent-runtime@5.46.0
  - @getmunin/core@5.46.0
  - @getmunin/inspector-app@5.46.0
  - @getmunin/mcp-toolkit@5.46.0
  - @getmunin/emails@5.46.0

## 5.45.0

### Minor Changes

- c533e86: CMS export/import now moves content between orgs without putting image bytes in the payload.

  - `cms_export` returns each asset with a `sourceUrl` (its public URL) instead of base64 bytes by default, and `cms_import` downloads from that URL on the server, behind the same SSRF guard and 50MB cap as `cms_upload_asset_from_url`. The export result stays small however many images the entries carry, so an agent can move a blog through two MCP calls without an API key. Pass `includeAssetBytes: true` to inline bytes as before, for when the importing server cannot reach the source's asset URLs.
  - `cms_export` takes an optional `collections` list of slugs. The payload then holds only those collections, the locales their entries use, and the assets their entries reference (asset fields, asset arrays, assets inside blocks, and inline `asset://` links). An unknown slug fails with `cms_not_found`. `GET /v1/cms/transfer/export` accepts the same options as `?collections=a,b&includeAssetBytes=true`.
  - Re-running an import now fills an asset placeholder that an earlier run left without bytes. The asset keeps its id, so entries that point at it stay linked.
  - `POST /v1/cms/transfer/import` no longer drops `translationGroupId`. Entries imported over REST stay linked as locale variants when their slugs differ, matching the MCP tool. The two now share one Zod schema.
  - `skill://cms/migrate-content` gains a section on copying collections between Munin orgs, and `skill://playbooks/data-migration` describes the new asset transfer.

- 4c1c679: Pending invitations can now be resent from the Team page. An invitation that ran past its seven days used to sit in the pending list with only a revoke action, so the owner had to revoke it and type the address and role again. `POST /v1/orgs/me/invitations/:id/resend` replaces the invitation with a fresh one for the same address and role: a new link, a new seven-day expiry and a new email. The old link stops working. Invite links are stored only as hashes, so the original link cannot be sent again. Like creating an invitation, resending requires an owner signed in with a session. When no mail provider is configured, the dashboard shows the new link to copy, just as it does for a new invite.

  The pending list now marks expired invitations as expired instead of only showing a relative time in the past, and highlights the resend action on them.

### Patch Changes

- c450995: Take a table booking from a guest whose email isn't verified, such as an anonymous chat visitor or a phone caller.

  `bookings_create_my_booking` used to refuse any session without a verified email, so phone callers and anonymous widget visitors could never book. Creating a booking reveals nothing about anyone, so such a session may now book under an email the guest gives in `email`. On a call, the phone defaults to the caller's number.

  - **Limited reach.** The tool returns only the booking it just made, never another booking filed under that address.
  - **Up to 3 such bookings per conversation**, refused with `bookings_limit` after that.
  - **Same-conversation changes only.** `bookings_update_my_booking` and `bookings_cancel_my_booking` work on those bookings within the same conversation, after confirming with the vendor that each booking is still filed under the email it was made with. Every other booking still needs a verified email, so a guest session cannot look up, change or cancel anything it didn't make.
  - **Verified sessions are unchanged**, except that passing a different `email` is now refused instead of ignored.
  - **Forgery checks still apply.** A session whose email fails the DMARC or forwarded-sender check is still refused, rather than treated as a guest.

  Bookings made this way are recorded in a new `bookings_guest_bookings` table (migration `0115_bookings_guest_bookings`). Its RLS policy lets an end user see only rows on their own conversations.

- 99eb704: The channel dialog's Knowledge tab only shows the store and booking pickers when the org has a connection of that kind, instead of a "None connected" row for each. The space-count summary beside the tab label is gone.

  Deleting a connection that is pinned to a channel now names those channels in the dashboard error. `connectors_connection_bound` carries a `params.channels` field, and the dashboard's error translator interpolates `params` from any error body into its message.

- c40a8e7: Close two paths that let one chat customer read another customer's data.

  - **Delegated tokens no longer launder a visitor-typed email.** A signed-in widget visitor could type someone else's address, which was stored as self-reported. When the org's backend later minted a delegated token for the real owner by email alone, the mint adopted the visitor's end user and stamped the email as org-attested, so that visitor's chat could then list the owner's store orders and bookings. A mint by email now skips any end user whose email was self-reported (anonymous, or typed by a visitor), releases that unverified claim, and binds the email to a fresh end user. Minting for a named end user replaces a self-reported email instead of refusing with `delegated_email_mismatch`.
  - **`crm_get_my_contact` and `crm_update_my_contact` only return a contact the session has proven** and otherwise refuse with `crm_unverified`. Contact extraction matches existing contacts by email or phone, so a contact created from an address or number a visitor typed could later be backfilled with the real owner's name and phone from their own conversation, and the visitor's agent could read them back. The contact is returned only when the session's identity is not self-reported and the contact's email matches the end user's email, or, for a contact without an email, its phone matches the end user's phone.
  - **Magento order-number lookups filter by customer email at the store.** Order numbers repeat across store views, so a lookup without a store code could fetch another customer's order first; the ownership check already discarded it, but the customer's own order then came back as not found.

- 65f3da3: A credential link no longer burns when the connection test fails. The secret is still saved, but the link stays open until the test passes (or the link expires), and the page now says "Saved, but the connection test failed" instead of "Couldn't save". It offers **Test again**, which re-runs the test against the stored secret without retyping it (new `POST /v1/credentials/retest`), and **Enter different credentials**. This covers the common case of a freshly created mailbox or app password that takes a few minutes to become active.
- 5260afc: Trust an end user's email for personal lookups only when its source is known.

  Self-service store-order, booking and own-contact lookups used to refuse an email only when it was marked as typed by a visitor (or the session was anonymous). Any email written by a path that forgot to mark itself was trusted by default. The check is now an allow-list on `end_users.metadata.emailSource`:

  - `org-attested`: a delegated-token mint with `email`, a signed widget email, a signed analytics `identify` email, or `/v1/end-users`.
  - `channel`: the sender of an inbound email or channel webhook.
  - `legacy`: an email that predates this change. Migration `0114_end_user_email_source_backfill` stamps it, so no existing lookup changes outcome.

  Anything else, including no source at all, is treated as self-reported. Every path that writes an email now stamps its source. The three org-attested paths share one rule for a conflict: an email held only by a self-reported end user is taken back from it rather than blocking the owner.

  Signed analytics `identify` no longer adopts an anonymous widget identity just because the visitor typed the same address. It takes the address back and keeps the customer's identity separate. External MCP identity assertions report an email from an unknown source as `self_reported`.

- 75fff57: Product cards in the chat widget now link to the product page for Magento stores, and the whole card is clickable.

  The Magento adapter always returned `url: null` for products, so the widget never rendered a link and the cards gave no sign they could be opened. Products now link to Magento's own product route on the store view's base URL by default. A new optional `productUrlTemplate` connection field (`{urlKey}`, `{sku}`, `{id}`) covers storefronts served from a different host than the Magento API, such as headless frontends, and lets a standard store use its pretty URLs. Products that are not visible individually get no link.

  In the widget the whole product card is now the link, with a hover border and a focus ring, instead of only the small "View" pill.

- 2f8ba18: Stop treating a voice caller's number as proof of who they are.

  Caller ID can be forged, and on a call the answer is spoken to whoever placed it, unlike email or SMS, where a reply only reaches the real address or number.

  - The Vapi and Threll assistants no longer get the name and email of the CRM contact matching the caller ID. They used to, so someone forging a customer's number was greeted by name and could ask for the email on file. The `[Caller]` block now holds only what the call itself carries: the number and any caller name the vendor sends.
  - `crm_get_my_contact` and `crm_update_my_contact` are no longer offered on voice channels, since on a phone call the end user's phone _is_ the caller ID.

  Order and booking tools are unchanged. Phone callers never had an email identity for them, and calls started from the chat widget keep the widget session's identity.

  The Shopify and Gastroplanner adapters gain the same tests as Magento: a vendor that ignores every filter, checked so that no list, order-ref, order-number or booking-ref lookup ever returns another customer's record.

- Updated dependencies [c450995]
- Updated dependencies [5260afc]
  - @getmunin/db@5.45.0
  - @getmunin/core@5.45.0
  - @getmunin/inspector-app@5.45.0
  - @getmunin/agent-runtime@5.45.0
  - @getmunin/mcp-toolkit@5.45.0
  - @getmunin/emails@5.45.0
  - @getmunin/types@5.45.0

## 5.44.0

### Minor Changes

- 80f946a: The support agent now knows which channel a conversation arrived on. Its system prompt gains a `[Channel]` block naming the channel and its id, placed after the channel-type descriptor. Until now an org with two chat widgets, one per website, gave the agent the same `channel-chat` descriptor for both and no way to tell the sites apart.

  The block also carries a per-channel descriptor when the `agent-runtime` KB space holds one. Its slug is `channel-` followed by the channel id with `_` replaced by `-`, so channel `cch_abc123` reads `channel-cch-abc123`. It adds to the channel-type descriptor rather than replacing it, so it only needs to say what is specific to that channel, such as which site the agent answers for. The runner reads it the first time one of that channel's conversations needs a reply, then follows edits, new documents and deletions as they happen. Unlike the seeded prompts, these per-channel documents can be deleted. `GET /v1/conversations/:id` returns the channel's `channelName`. `skill://conv/serve-multiple-sites` walks through the setup.

- 80f946a: Pin a channel to its own knowledge-base spaces and store connections, so an org that runs several sites can keep one site's answers out of another's conversations. `conv_set_channel_sources` (and `PUT /v1/conversations/channels/:id/sources`) takes `kbSpaceIds` and `connectionIds`; `conv_get_channel_sources` (and `GET` on the same path) reads them back. Each list replaces the current one, an omitted list is left as it is, and an empty list lifts that restriction.

  With KB spaces set, the support agent and voice tool calls in that channel's conversations can only search and read self-service documents in those spaces. The filter lives in the `kb_documents` and `kb_document_chunks` row-level security policies, keyed by an `app.kb_space_ids` setting the tenancy layer derives from the actor's conversation, so it holds for every KB read rather than only for search.

  With connections set (at most one commerce and one bookings connection per channel), commerce and bookings tools in that channel's conversations use the pinned connection without a `connectionId`, and refuse a call that names a different one. Search-console connections cannot be pinned. Deleting a pinned connection is refused with `connectors_connection_bound` until it is unpinned, so removing one store's connection can never silently send that channel's lookups to the store that remains.

  The Channels page sets the same bindings: every add and edit channel dialog has a **Knowledge** tab next to the channel settings, where the knowledge base is either all spaces or a ticked list, with a store and a bookings picker. Its label shows the current scope, and a bound channel's card lists its spaces and pinned connections. The email channel dialog is regrouped into sending (from name and address, SMTP, delivery options), receiving and agent replies: the SMTP settings collapse to a one-line summary when editing, and agent replies are a three-way switch. `GET /v1/conversations/channels/sources` returns every channel's bindings in one call for that page.

  Teammates, admin agents and delegated end-user tokens are not restricted, since none of them act inside a single channel's conversation. Vapi and Threll tool calls now carry the verified conversation id, which is what lets the bindings apply to voice.

  Migration `0113_conv_channel_sources` adds the `conv_channel_kb_spaces` and `conv_channel_connections` tables.

- 80f946a: A Magento connection can be limited to one site of a multi-site install with an optional `storeCode`. With it set, every call goes to `/rest/<storeCode>/V1`, so product names, prices and currency come from that store view. Order lookups return only orders placed in a store view of the same Magento website, and product search and lookups return only products assigned to that website. Order-number lookups are scoped the same way, since increment ids can repeat across stores. `connectors_test_connection` fails when the code does not exist and lists the store view codes that do. Connections without a `storeCode` behave as before.

### Patch Changes

- Updated dependencies [73edcf9]
- Updated dependencies [80f946a]
- Updated dependencies [80f946a]
- Updated dependencies [45e840a]
  - @getmunin/agent-runtime@5.44.0
  - @getmunin/core@5.44.0
  - @getmunin/db@5.44.0
  - @getmunin/types@5.44.0
  - @getmunin/mcp-toolkit@5.44.0
  - @getmunin/inspector-app@5.44.0
  - @getmunin/emails@5.44.0

## 5.43.0

### Minor Changes

- f336f40: Choose which voice channel answers a chat widget's calls. `conv_create_widget_channel` and `conv_update_widget_channel` take a `voiceChannelId`, as do `POST` and `PATCH /v1/conversations/channels/widget`. Pass `null` on update to unlink. Only a Vapi or Threll voice channel in the same organization can be linked; anything else is refused with `conv_widget_voice_channel_invalid` before it is saved. Until now the link could only be set in the database, so an organization with two voice channels had no supported way to make widget calls work.

  Updating a widget channel no longer erases its voice link. The update rebuilt the stored config from a fixed list of fields, so any edit, even one that only changed the origin allow-list, silently removed `voiceChannelId`, and calls fell back to `multiple_voice_channels_without_widget_routing`. It now carries every stored field forward.

  Chat widget cards in the dashboard gain an Edit dialog for the origin allow-list and the voice channel, and the create dialog offers the same voice channel picker. Edit takes the card's main button, matching the other channel cards, and the embed snippet sits beside it as a plain text button. Each card says where its calls go, and is flagged when they are off: several voice channels with none linked, a linked channel that has been deleted, or one that is deactivated.

### Patch Changes

- 327cfcd: The Slack prompt posted when the bot joins a channel in a workspace several orgs share now has a bold title, one org picker with an _All orgs_ option, and the three buttons once ("All conversations", "Escalations only", "Not now"). Pick an org (or all of them), then a button. The picker lists the waiting orgs by name again, so everyone in the channel sees which Munin orgs use the workspace. Each org still needs an owner or admin to route it, and joining a channel another org already routes into still needs the clicker to be a member of it, so _All orgs_ routes every org the clicker can route and names the skipped ones in an ephemeral notice. Routed orgs drop out of the picker and are listed underneath as one compact line each. _Not now_ closes the prompt for every org still waiting, and a button pressed before an org is picked asks for one. In both the shared and the single-org prompt, _All conversations_ is now the highlighted (primary) button. Prompts posted by earlier releases keep working: the unnamed prompt acts for the org the clicker administers, and the older prompt with a row of buttons per org routes that org and replaces the whole prompt with its confirmation.
- Updated dependencies [f336f40]
  - @getmunin/types@5.43.0
  - @getmunin/agent-runtime@5.43.0
  - @getmunin/core@5.43.0
  - @getmunin/db@5.43.0
  - @getmunin/inspector-app@5.43.0
  - @getmunin/mcp-toolkit@5.43.0
  - @getmunin/emails@5.43.0

## 5.42.0

### Minor Changes

- 2647f25: Slack: guard shared channels.

  - Routing an org into a Slack channel that another org already routes into now requires the caller to be in that channel. Munin finds the Slack account that uses the caller's Munin email address (or, from the Slack prompt, uses the clicker's own account) and checks channel membership; otherwise `slack_set_routing` and `PUT /v1/slack/routing` refuse with `slack_not_channel_member`. Agents without a user behind them cannot pass the check. Editing a route an org already has in the channel is unaffected.
  - When the bot joins a channel in a workspace several orgs share, the routing prompt no longer lists the orgs by name. Its buttons act for the org the clicker is an owner or admin of, a routed org is noted on the prompt, and the buttons stay until every org routes into the channel. Prompts already posted with a row per org still work, but answering one now closes the whole prompt.
  - `slack_get_status` and `GET /v1/slack` report `sharedChannel` on every route, and the dashboard's Slack dialog warns when the selected channel is shared with another org.

### Patch Changes

- d75847f: A conversation a teammate has taken over no longer raises "Human attention needed". On a `draft_only` conversation the runner keeps drafting on each customer message after a claim, since #873 made that deliberate, but each run could still escalate: the model could call `conv_request_human`, and parking the draft flagged it for review. Every human reply clears the flag, so each new customer message paged the team again (in Slack, a fresh alert in the escalations channel) for a conversation someone already owned. A run that started before the teammate answered could also re-flag a question they had just resolved.

  `requestHandover` is now a no-op while a user holds an active claim, covering every caller: the admin and self-service tools, `/v1/conversations/:id/request-handover`, and the runner's draft and retries-exhausted paths. While a human holds the claim, the runner also hides `conv_request_human` from the model and skips the review flag after parking a draft, so the claimer gets a usable draft instead of a deferral. Auto-send on a claimed conversation is still refused, as before.

- f22be10: Placing a test call on a Threll voice channel whose threll has no outbound phone number now fails up front with `threll_no_outbound_number` and a translated explanation, instead of a bare `threll_400: 400` from Threll. Threll error responses also keep their detail when it isn't a plain `message` string — a message array, an `error` string or object, or an `errors` list — so other rejections are readable too.
- 2d52fe3: Let a page start a voice call in the chat widget directly. Any element with `data-munin-call` opens the panel and starts the call when clicked, and `window.mn.widget.call()` does the same from script. `call()` resolves to `{ started: true }`, or to `{ started: false, reason }` so the page can fall back to a phone number when no voice channel is linked or the visitor denies the microphone. `window.mn.widget.endCall()` hangs up. The call joins the visitor's current conversation, or starts one if there is none. Two quick triggers no longer race into two calls, and this also applies to the in-panel call button.
- Updated dependencies [d75847f]
  - @getmunin/agent-runtime@5.42.0
  - @getmunin/inspector-app@5.42.0
  - @getmunin/core@5.42.0
  - @getmunin/db@5.42.0
  - @getmunin/emails@5.42.0
  - @getmunin/mcp-toolkit@5.42.0
  - @getmunin/types@5.42.0

## 5.41.0

### Minor Changes

- 32f3356: Add `MembershipHooksModule.forRoot({ afterLastMembershipRemoved })`. When an owner removes a member who has no other membership left, the hook runs inside the removal transaction with the removed user, so a deployment can give that user somewhere to land, such as a fresh org to set up. Without a registered hook, removal behaves as before.

  `POST /v1/invitations/accept` is now reachable when `AuthGuard` is registered as a global guard. It still requires a signed-in session, which its own guard checks, but no longer requires that session to belong to an org already. A user with no memberships can now accept an invitation.

- a58e120: Slack: several Munin orgs in one workspace can now route into the same Slack channel.

  - `slack_set_routing` no longer refuses a channel because another org already routes into it. `slack_conflict` now only means the channel is already one of this org's own routes. The response gains `sharedChannel`, true when another org also routes into the channel.
  - While a channel is shared, every top-level message the bot posts there opens with the org's name: thread parents, escalation alerts, approval cards and their group parents, and publish announcements. Thread replies stay unlabelled, and a channel only one org uses looks exactly as before. Updates follow the current routing, so a message gains or loses the label as other orgs join or leave the channel.
  - When the bot joins a channel in a workspace several orgs share, it now posts one routing prompt with a row of buttons per org instead of staying silent. Each org's owners and admins answer for their own org, answering one row leaves the others open, and orgs already routed into the channel are left out.
  - In a shared channel, the "not linked" notices for replies and button clicks name the org they refer to.
  - Migration `0112_slack_shared_channels` replaces the `(team_id, slack_channel_id)` unique index on `slack_channel_routes` with a unique index on `(integration_id, slack_channel_id)`, plus a plain index on `(team_id, slack_channel_id)`.
  - `skill://slack/connect-slack` documents channel sharing.

### Patch Changes

- 32f3356: Accepting an organization invitation now makes the invited org the user's default and pins it as the active org in the dashboard. Previously a user who already had another default membership — such as an org provisioned automatically at signup — landed back in that org after accepting, and was sent into setup instead of the org they had just joined.
- 186b3c6: Slack CMS draft cards now follow the entry through a reschedule and a scheduled publish. A card that resolved as "Scheduled to publish" stayed marked resolved after an edit put the entry back to draft, so the reschedule and the eventual publish were dropped and the card kept a Publish button bound to an old version (`cms_version_conflict` when pressed). Reopening a card now clears its resolved marker (and the locale parent's), and CMS cards re-render on every scheduled/published/archived/deleted event since they are drawn from the entry's current status. This also fixes scheduled publishes never showing as published when the card sits in the announcement channel.
- bd86dd9: Chat widget nudge: lifted pieces, and a compact form on phones.

  - The nudge drops the eyebrow (org name · now). The dismiss button is now a round 32px chip floating above the message, and the message bubble and input field each carry a soft shadow, so the three pieces read as lifted off the page. The field uses the lighter rule border instead of the ink one.
  - On phone-sized screens (600px wide or less, where the panel goes full-screen) the nudge shows only the message and the dismiss button; tapping the message opens the full-screen chat with the composer focused. The inline input was the piece that fought the on-screen keyboard over a fixed-position element, and it saved no steps on a phone since sending opens the full-screen panel anyway.
  - On phones the nudge also steps aside once the visitor scrolls more than 60% of a screen away from where it appeared. That is not a dismissal: it is not snoozed and returns on the next page load.
  - `skill://conv/setup-chat-widget` and the chat-widget docs guide describe the mobile behavior.

- Updated dependencies [a58e120]
  - @getmunin/db@5.41.0
  - @getmunin/inspector-app@5.41.0
  - @getmunin/core@5.41.0
  - @getmunin/agent-runtime@5.41.0
  - @getmunin/mcp-toolkit@5.41.0
  - @getmunin/emails@5.41.0
  - @getmunin/types@5.41.0

## 5.40.0

### Minor Changes

- c333e4c: Chat widget: an opt-in nudge above the closed launcher, plus launcher refinements.

  - `data-munin-nudge` shows a short teaser after a delay: an eyebrow (org name · now), a message bubble, a dismiss button and an inline input. Leave the value empty for a localized default (all 21 bundled languages). Sending from the input opens the panel straight into a new conversation with that message as the first turn. The launcher badge reads `1` while it shows; real unread messages take precedence.
  - It never appears once the panel has been opened or the current session already has messages, and a dismissal or open snoozes it for 7 days per channel (stored in `localStorage`).
  - `data-munin-nudge-delay` sets the delay in seconds (default 8, 0–3600). The bubble defaults to a light tint of the theme color; `data-munin-nudge-color` sets it explicitly, with the text flipping between ink and paper for contrast.
  - The launcher now follows `data-munin-corners`: square (the default) gives a square launcher, rounded keeps the circle. On the square launcher the unread badge sits centered on the corner; the badge is slightly larger and no longer has a border.
  - Opening the widget when the visitor has no past or current conversation goes straight to a new chat instead of the welcome screen.
  - `skill://conv/setup-chat-widget` and the chat-widget docs guide document the new attributes and `data-munin-corners`.

### Patch Changes

- @getmunin/agent-runtime@5.40.0
  - @getmunin/core@5.40.0
  - @getmunin/db@5.40.0
  - @getmunin/emails@5.40.0
  - @getmunin/inspector-app@5.40.0
  - @getmunin/mcp-toolkit@5.40.0
  - @getmunin/types@5.40.0

## 5.39.2

### Patch Changes

- 481a40e: Connecting an IMAP mailbox no longer imports its entire history. Previously the first poll read from UID 1 and paged through every message ever received, 100 per minute, opening each as a fresh conversation and dispatching the agent on it. The first poll now starts from the first message the server received after the channel was activated (with ten minutes of slack for clock skew), and imports from there in the same poll — so a test email sent straight after saving the credentials shows up on the first poll, while older mail stays put.

  Operators who want recent threads in the inbox can set `inbound.backfillDays` (1–90) on `conv_configure_email_channel`; the first poll then starts from the earliest message received in that window. It applies only to that first poll.

  The IMAP cursor now also records the mailbox's `UIDVALIDITY`. When the server renumbers a mailbox, the poller restarts from its current end instead of skipping new mail or re-importing old mail under the new numbering. Existing channels adopt the server's value on their next poll and carry on from their stored position.

- Updated dependencies [481a40e]
  - @getmunin/types@5.39.2
  - @getmunin/agent-runtime@5.39.2
  - @getmunin/core@5.39.2
  - @getmunin/db@5.39.2
  - @getmunin/inspector-app@5.39.2
  - @getmunin/mcp-toolkit@5.39.2
  - @getmunin/emails@5.39.2

## 5.39.1

### Patch Changes

- @getmunin/inspector-app@5.39.1
  - @getmunin/agent-runtime@5.39.1
  - @getmunin/core@5.39.1
  - @getmunin/db@5.39.1
  - @getmunin/emails@5.39.1
  - @getmunin/mcp-toolkit@5.39.1
  - @getmunin/types@5.39.1

## 5.39.0

### Minor Changes

- f5b61a1: The monthly CMS stale-content curator sweep is gone, and an agent run that outgrows the model's context window no longer reports the AI provider as down.

  **CMS stale-content sweep removed.** `curator-cms-stale` enqueued `skill://cms/review-stale-entries` for every org on the 1st of each month, but its report was written to `curator_jobs.last_reply_text` and shown nowhere, so nobody could act on it. The skill stays and is now written for an on-demand review: an admin agent runs it when the operator asks and acts only on the items they confirm. `MUNIN_CURATOR_CMS_STALE_CRON` is no longer read, the skill is no longer a known curator job, and any such job still queued fails without retrying.

  **`cms_list_versions` returns summaries.** It used to return every version of an entry with its full data and no size limit, so a few long, often-edited entries could fill a 128k-token context window by themselves. Versions now come back newest first with long text shortened to a lead and a word count in `fieldSummary`, under the same 30k-character budget as `cms_list_entries`, with `limit` (default 50, max 200) and `dropped` for versions left out. The new `cms_get_version` reads one version in full.

  **Tool results are bounded inside an agent run.** A single tool result over 60k characters is truncated with a note telling the model to narrow the request. Once all tool results in a run add up to more than 160k characters, the oldest ones are replaced with a short placeholder (the newest is always kept whole), so a long tool loop can't push the prompt past the context window.

  **A context-window overflow is a failure of that request, not of the provider.** A 400/413/422 whose message says the input exceeds the context length is classified as `provider_context_length`. It does not open the "AI provider error" alert, does not stop the curator queue, and is not retried, since the same input would overflow again. A conversation reply hands over after the first attempt instead of retrying three times, and an image turn that overflows no longer marks the model as unable to read images.

### Patch Changes

- Updated dependencies [f5b61a1]
  - @getmunin/agent-runtime@5.39.0
  - @getmunin/types@5.39.0
  - @getmunin/core@5.39.0
  - @getmunin/db@5.39.0
  - @getmunin/inspector-app@5.39.0
  - @getmunin/mcp-toolkit@5.39.0
  - @getmunin/emails@5.39.0

## 5.38.1

### Patch Changes

- Updated dependencies [48ad229]
  - @getmunin/agent-runtime@5.38.1
  - @getmunin/core@5.38.1
  - @getmunin/db@5.38.1
  - @getmunin/emails@5.38.1
  - @getmunin/inspector-app@5.38.1
  - @getmunin/mcp-toolkit@5.38.1
  - @getmunin/types@5.38.1

## 5.38.0

### Minor Changes

- 55e57fe: Find out a conversation's language when the customer writes, not when a teammate first opens it. Before, a conversation's language stayed unknown until someone opened it in the inbox, so every first open ran a model call and showed "Translating…", even when the customer wrote the teammate's own language and nothing needed translating. The agent host now makes one short model call when a customer message arrives and the conversation's language is still unknown, and stores the result. The conversation is then usually ready by the time a teammate opens it: nothing to translate if the customer writes their language, the translation request right away if not.

  - `GET /v1/conversations/:id/language-detection` returns up to three recent public customer messages while the conversation's language is unknown, and none once it is known. `POST /v1/conversations/:id/customer-language` records a detected language. It only sets a language that is still unknown and never overwrites one, and it emits the new `conversation.language_detected` event.
  - `TranslationRestClient` gains `getLanguageDetectionSample` and `saveCustomerLanguage`. `TranslationHandler` gains `detect(conversationId)`, which uses the same generate gate as translation. `detectLanguage()` is exported for other runtimes.
  - Detection skips auto-replies and suppressed conversations. It runs again on the next customer message if the model gives no usable language tag.
  - The inbox says "Detecting language…" instead of "Translating…" while the language is still unknown, which is still the case for conversations from before this release until a new customer message arrives or someone opens them.
  - Both markers sit in the header's meta line as plain text in the same muted colour as the rest of that line, without the pulsing cobalt dot.

- 8ea998d: `GET /v1/me/memberships` now returns each org's `logoUrl` (the same versioned public URL as `GET /v1/orgs/me`, or `null` when the org has no logo), so an org switcher can show every org's logo without one request per org.
- aa2917d: Translate new messages with the rest of the conversation in view. Only messages without a translation are sent to the model, so a message that arrives after a teammate has opened the conversation used to be translated on its own. A short answer such as "Yes, the blue one" or "No, the other one" lost what it referred to. Each translation call now also gets the last few messages before it, in the original language, as context the model reads but does not translate.

  - `GET /v1/conversations/:id/pending-translations` returns a `context` list: up to six public customer, agent and teammate messages from before the first pending one, about 3,000 characters at most. It is empty when nothing comes before the pending messages.
  - `translateMessages` takes an optional `context`. When a long thread is split into several calls, each call also gets the end of the one before it, so a split no longer cuts a message off from what came before. Context messages are fenced as data without an id, so the model cannot return a translation for them.
  - `PendingTranslations.context` is optional in `@getmunin/agent-runtime`, so a runtime pointed at an older backend keeps working without context.

### Patch Changes

- Updated dependencies [55e57fe]
- Updated dependencies [d0767e1]
- Updated dependencies [3fa187c]
- Updated dependencies [aa2917d]
  - @getmunin/agent-runtime@5.38.0
  - @getmunin/types@5.38.0
  - @getmunin/inspector-app@5.38.0
  - @getmunin/core@5.38.0
  - @getmunin/db@5.38.0
  - @getmunin/mcp-toolkit@5.38.0
  - @getmunin/emails@5.38.0

## 5.37.0

### Minor Changes

- b6bbdd7: Opening an invitation link while signed out now shows who the invitation is for — the organization, the invited address and the role — instead of bouncing straight to the sign-in page. The page sends an invitee who already has an account to sign in and everyone else to create one, with the invited address filled in on both forms.

  `GET /v1/invitations/lookup` now also returns `orgName` and `hasAccount`, and is rate-limited like the other public endpoints. Whether an account exists is only revealed for the one address the invitation token was sent to.

- 692bdbe: Add DataForSEO as a bring-your-own-key keyword-research connector in the `seo` domain. Six new read-only tools — `seo_get_provider_balance`, `seo_get_keyword_volume`, `seo_list_keyword_ideas`, `seo_list_ranked_keywords`, `seo_list_keyword_gaps` and `seo_get_serp_snapshot` — cover the countries of Europe and North America. Search volume and SERP snapshots reach every one of them. Keyword ideas, ranked keywords and gaps reach the countries DataForSEO Labs indexes, in the languages it indexes there. The country and language table is checked against DataForSEO's published location lists. Each org connects its own DataForSEO account: the API login and password are collected only through the one-time credential link, stored encrypted, and never appear in tool input or output. `connectors_test_connection` reports the account balance.

  Every research call estimates its worst-case cost from DataForSEO's published per-task and per-item prices before sending anything. It refuses up front when an optional `maxCostUsd` would be exceeded, and every result reports both `cost.estimatedUsd` and `cost.actualUsd`. DataForSEO's per-task status codes are checked on every response, so an insufficient balance, rejected credentials, an account DataForSEO refuses to serve (such as one not yet verified), rate limiting or an unsupported market comes back as a clear error rather than an empty result. A response that carries no task at all is reported as a retryable `seo_vendor_unavailable`. A genuinely empty answer is flagged with `noData` and a `reason`.

  `seo` now holds two adapter contracts, `SeoConsoleAdapter` (Bing, Google Search Console) and `SeoResearchAdapter` (DataForSEO). `ConnectorsService.resolveScope` takes an optional capability filter, so an org with a search-console connection and a research connection can still call either tool family without passing `connectionId`. The Integrations page gets a DataForSEO card, and a new `skill://seo/research-keywords` describes the workflow and how to keep spend bounded.

- 1e6b073: Ask for a draft from a rough note. Whatever a teammate has typed in the reply box when they click "Draft from my note" goes to the agent as their instruction. The agent turns the note into a finished reply in the customer's language and fills in the rest from the conversation and its tools.

  - `POST /v1/conversations/:id/request-draft` takes an optional `note` (max 4000 characters). It rides on the `conversation.draft_requested` event, so both the in-process runner and external runtimes on the realtime socket receive it. With a note, a draft can be requested even when the customer did not write last.
  - In the draft, the agent wraps anything it added beyond the note in `[[…]]` and marks each fact it could not find as `{{…}}`. `setDraftReply` strips the markup: the draft `body` is clean text with each missing fact rendered as `[LABEL]`, and `metadata` keeps `annotated` (the marked-up original), `slots` and `note`. Placeholders the agent is asked to write change from `[ORDER STATUS]` to `{{ORDER STATUS}}`, but what the reviewer sees is unchanged.
  - Sending a draft (`fromDraftId`) while any of its slots is still in the text fails with `conv_draft_slots_open`, and the composer holds Approve & send until they are filled in. Once sent, the note is kept on the `approvedDraft` stamp and shown under the message in the thread.
  - Rejecting a draft puts the note back in the reply box, so it can be edited and asked again.
  - The draft-request prompt now says the draft is sent verbatim (no headings, labels or remarks to the teammate), and that nothing from the note becomes a placeholder.
  - Composer: the ask-draft button sits next to Send, the unfilled-slot hint comes last in the row, and on phones "edited by you" is no longer shown while "Restore draft" moves into the actions menu (desktop keeps it in the status line). The Norwegian label reads "Gjenopprett kladd".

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

- 8b218f0: Show the linked page's real picture in the social post preview, instead of a "the page's own share image" placeholder.

  `GET /v1/social/drafts/:id/link-preview` reads the draft's link with the same `fetchOpenGraph` the publish step uses, and returns the page's `og:image` and `og:title`. Results are cached in memory per URL (ten minutes on success, one minute on failure), and a page that cannot be read comes back as `readable: false` instead of an error. The browser could not do this itself: reading another site's HTML is blocked cross-origin.

  The preview now draws what publishing actually sends. On both LinkedIn and Facebook, a draft with no attached file goes out with the page's image uploaded as the post's own picture and the link in the text — there is no title card on either network, so the LinkedIn mock's title strip is gone. The picture shows whether the link sits in the body or the first comment, since publishing attaches it either way. When the page advertises no picture, Facebook builds its own card from the link, and the preview shows that card with the page's real title. A note under the preview says which case applies, including a page that could not be read just now.

  Also in the review pane: the decided social pane shows the share link as a read-only field like the pending pane does, the "a sketch of the layout" note is gone, and the "see more" ellipsis sits against the text.

- 022b4ed: Show an automatic draft in the teammate's own language. A draft the agent writes on its own (draft-only mode, or a reply it parks for review) is in the customer's language. When a teammate who reads another language opens the conversation, the pending draft is now translated along with the thread, and the composer holds it in their language, ready to edit. While that translation is on its way the reply box shows "Translating draft"; if it doesn't arrive within a minute, the draft is shown as written.

  - A draft records the language it was written in. `POST /v1/conversations/:id/draft-reply` takes an optional `language`, and the agent sets it on drafts asked for in a given language. A draft without one is taken to be in the customer's language.
  - `GET /v1/conversations/:id/pending-translations` includes the pending draft when its language differs from the target, and `POST /v1/conversations/:id/translations` accepts its translation. The detail's `translations` block then carries it like any message.
  - Approving a translated draft without changes sends the agent's original text, not a translation of the translation, and stores what the teammate saw as the sent message's translation. An edited draft is translated on send as before.
  - The translation prompt keeps labels in square brackets, such as `[DELIVERY DATE]`, exactly as written, so the check for unfilled facts still finds them in the translated draft.

- df70b38: Reply in your own language, and the customer gets it in theirs. In a conversation whose customer writes another language, the composer shows a "Translate to <language>" checkbox, on by default. You write and edit in your own language. On send, the reply is translated and the translation goes out, while what you wrote is kept as that message's translation, so the thread shows your own words and "Show original" shows what the customer received. Untick the box to send as typed; the button then says "Send in <your language>".

  - `POST /v1/conversations/:id/messages` takes `translateFrom`, the language the teammate wrote in. The reply is translated into the conversation's `customerLanguage` before it is stored and delivered. If translation fails, nothing is sent (`conv_translation_failed`). If the customer's language is not known yet, the reply is refused (`conv_translation_unavailable`). Draft slots and the edited-draft stamp are checked against what the teammate wrote, not the translation. Only teammates can use it: an agent writes the customer's language itself.
  - backend-core gains `MessageTranslatorRegistry`, a hook the in-process agent host fills in. It translates on the fast model, under the same metering and generate gate as chat replies.
  - `POST /v1/conversations/:id/request-draft` takes `language`, which rides on `conversation.draft_requested`. The agent then drafts in that language instead of the customer's, so a draft asked for with translation on arrives in the teammate's language, ready to edit.
  - A draft asked for in a given language is checked once more after the agent writes it. A cheap pass on the audit model rewrites it into that language when the agent slipped into the customer's, and answers `OK` (a few tokens) when it is already right. The audit is told the language is intentional, so it no longer flags a Norwegian draft to a Spanish customer as a mismatch.
  - The composer shows what the agent is doing in the reply box itself, on the agent's cool tint. While it writes, the box carries "Writing draft" (or "Writing draft from your notes", with the notes folded behind Show) over three skeleton lines, then the text as it streams in. A finished draft is labelled "Draft · Reject" and stays tinted and editable; once edited, the tint goes and the label reads "Edited draft · Discard", which brings the agent's version back. Teammates who don't hold the conversation see the same skeleton, then the draft labelled "Draft · Preview". Reject and Restore move out of the actions menu into the label, and "Release" becomes "Release conversation".
  - Clicking another composer action while one is in flight no longer briefly disables the rest, and a draft seen first on a phone-width window no longer shows an empty box after widening to desktop.

### Patch Changes

- f01b611: An admin API key now acts with its creator's current org role instead of passing every role gate. A `*` key minted by an admin can do admin work but no longer gets through owner-only routes (removing members, revoking invitations). If the creator is demoted, the key loses those rights on its next request. Keys with no recorded creator, such as ones seeded straight into the database, are treated as admin and never as owner.

  An admin key also stops working as soon as its creator stops being a member of the key's org. Removing a member revokes the admin keys they created in that org, so inviting them back doesn't bring old keys back to life. When account deletion is enabled, deleting an account revokes that user's admin keys in every org before the deployment's own `beforeDelete` hook runs. Widget and tracker keys are not affected.

- 09d81c8: Clear every `pnpm audit` advisory. undici moves to 7.29.1 (TLS validation bypass in `BalancedPool`, WebSocket crash paths, shared-cache cookie disclosure) and nodemailer to 10.0.13 (quadratic backtracking in the address parser, cross-transport TLS server-name reuse, recipient-array stack exhaustion), with mailparser raised to 3.9.32 so inbound parsing and outbound sending share one nodemailer. nodemailer 10 ships its own type declarations, so `@types/nodemailer` is dropped. multer is lifted to 2.4.0 for the aborted-upload disk-write DoS; the remaining advisories were build- and dev-tree only and are pinned through overrides.
- 2b2d59a: CMS asset uploads now accept an explicit allow-list of file types instead of rejecting only SVG. Raster images (png, jpeg, gif, webp, avif, heic/heif, bmp, tiff, ico), video (mp4, webm, mov, ogv), audio (mp3, m4a, aac, wav, ogg/opus, weba, flac) and PDF are accepted; everything else — HTML, XHTML, XML, SVG, scripts, plain text and unknown types — is refused with `cms_asset_type_not_allowed` on every upload route (presigned upload, base64, from-URL and import). Assets are served from a public URL with the declared content type, so a type a browser renders as an active document must never be stored there.

  The declared MIME type is normalized (lowercased, parameters stripped) before it is checked and stored, and a filename extension that contradicts it is refused with the same code. A name without an extension takes the extension of its MIME type. The dashboard shows a translated message for the new code, and the upload tool descriptions and the asset skills list the accepted types. Assets stored before this change are not touched.

- 4b1378b: Outbound email replies no longer pass raw HTML through from markdown. The HTML part of a reply is rendered from the message body and the quoted history, and the quoted history includes what the customer wrote — so any HTML tags a customer typed used to go out as live markup in the org's own signed mail. Raw HTML in either part is now shown as literal text, and link and image URLs are limited to `http`, `https` and `mailto` (plus `cid` for images); anything else keeps its visible text but loses the link. This matches how the dashboard already displays the same messages. Ordinary markdown — emphasis, lists, links, code, line breaks — renders as before. The renderer also stops mutating the shared `marked` singleton.
- 8c3ceb9: Self-service booking writes now refuse email whose sender identity was taken from a forward rather than from the authenticated message.

  When a relay email channel receives a forwarded message, Munin attributes the conversation to the original sender named inside the forwarded text. No mail server ever checked that address, so a message in the latest customer turn that was forwarded now records `senderAuth: 'forwarded'`, and `bookings_create_my_booking`, `bookings_update_my_booking` and `bookings_cancel_my_booking` refuse with `connectors_sender_forwarded` in that case. Reads are unchanged.

  Forward detection also no longer masks a DMARC failure. The DMARC verdict of the message as received is evaluated first, and a `fail` stays `fail` even when the message looks like an automatic or manual forward. An automatic forward whose sender is the message's own `From` address now carries that message's real verdict instead of always recording `unknown`.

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

- 126b291: National identity numbers now only raise a `data_protection` alert, and the owner email that goes with it, while the org has not chosen a redaction policy. Before, every org got a "Munin needs attention" email the first time a number arrived, even when redaction was already on and working, and the alert never closed. An org that deliberately keeps the numbers had no way to dismiss it.

  Saving any policy, `off` included, now counts as the decision: it resolves the open alert, and later arrivals stay quiet whether they are redacted or kept. An alert left open from before this change resolves the next time a number arrives in an org that has a policy.

  `conv_get_redaction_policy` and `GET /v1/conversations/redaction` return a new `configured` flag, which drives the reworked privacy settings page:

  - What happens to a match is now a radio list (remove, keep the date of birth, store unchanged) with nothing preselected until the org has chosen. Save stays disabled until one is picked, so storing the numbers unchanged is a deliberate choice rather than an untouched default.
  - An unconfigured org sees a note, marked with a yellow dot, explaining that owners are alerted until a choice is saved.
  - The settings sidebar shows a yellow dot next to Privacy while a `data_protection` alert is open. Settings nav items can name an `alertSource` to get the same indicator.
  - New `RadioRow` in the settings scaffold, alongside `CheckboxRow`.

- afaf944: Harden the OAuth client icon endpoint (`GET /v1/oauth/clients/:id/icon`). The icon is fetched from a URL chosen by whoever registered the client, and registration needs no account, so the endpoint no longer passes through SVG images — an SVG can carry script, and it was served from the API origin. Only raster formats (PNG, JPEG, GIF, WebP, ICO) are proxied now; anything else falls back to the built-in generic icon. Every icon response, including that fallback, now carries a sandboxing `Content-Security-Policy`, `X-Content-Type-Options: nosniff` and an inline `Content-Disposition`, and the upstream body is streamed against the 256 KB cap instead of being buffered whole before the size check.
- 6fbbe6f: Stop simultaneous scheduler ticks from deadlocking the database pool.

  `withSchedulerLock` holds a transaction for the advisory lock while the tick does its work through the same pool. When as many ticks fired at once as the pool had connections — typically when a host wakes from sleep and every interval is overdue — each tick held a connection and waited for another, and the pool stayed stuck for good. Every authenticated request then hung behind it.

  At most a third of the pool (at least one connection) now holds a scheduler lock at a time; a tick that finds every slot taken is skipped, just as it is when another replica holds the lock, and runs on its next interval. `@getmunin/db` exports `resolvePoolMax` so the cap follows `MUNIN_DB_POOL_MAX`.

- dd19a4a: The API now sends baseline security headers on every response. All responses carry `X-Content-Type-Options: nosniff` and `Referrer-Policy: no-referrer`, and `Strict-Transport-Security` is added when the public API URL (`MUNIN_API_URL`) is https. API and JSON responses additionally get `X-Frame-Options: DENY` and `Content-Security-Policy: default-src 'none'; frame-ancestors 'none'`, so nothing the API returns can run script or be framed if a browser is sent to it directly. The auth error page keeps its inline styles.

  Resources that customer sites load or open directly are left embeddable, so no CSP or frame restriction is added to them: the widget and tracker bundles, `/static/assets/*` (CMS assets, including inline PDFs), conversation attachment downloads, and the favicon and app icons. The `X-Powered-By` header is no longer sent.

  The dashboard also refuses to be framed now (`X-Frame-Options: DENY`, `frame-ancestors 'none'`), which protects the login, consent and dashboard pages against clickjacking. It additionally sends `nosniff`, a `strict-origin-when-cross-origin` referrer policy, and a Permissions-Policy that turns off camera, geolocation, payment, USB and topics.

- b9ed9d5: Signing up no longer grants organization membership to an email address that hasn't been proven.

  - Invitation acceptance is bound to the invited address: the signed-in account's email must match the invitation, otherwise the request is refused with `invitation_email_mismatch`. Acceptance is claimed atomically, so an invitation is consumed exactly once; accepting again as the same account (a reload or a double submit) succeeds without side effects, while any other account gets a 409. The invitee receives the invited role even when they already joined as a member. Accepting marks the account's email as verified, since the invitation link was delivered to that mailbox.
  - `createMuninAuthCore` accepts an `afterEmailVerification` hook, and `SignupHookUser` carries `emailVerified`, so a deployment can defer membership until the address is confirmed.
  - Account linking now keeps BetterAuth's default of requiring a verified local email before a Google or GitHub sign-in is attached to an existing password account, and resetting a password revokes the account's other sessions.
  - The dashboard's sign-up and sign-in forms send an account that has no organization yet to a "confirm your email" page instead of an empty dashboard, and the invitation page explains an email mismatch.

  Self-hosted single-org deployments: a new sign-up on an allowlisted domain joins the organization only after opening the verification link, and an invited sign-up joins by accepting the invitation link rather than at sign-up time. The first account on a fresh install still becomes the owner immediately.

- 9fb0ec4: Slack review cards for social post drafts now show a short preview of the post (the first five lines, capped at about 400 characters) with a pointer to the full draft in Munin, instead of quoting up to 2,900 characters inline. The share link is labelled with its host and path, so the UTM query string no longer spills across several lines. The character count and the full link target are unchanged.
- 8781428: Social post media and link-preview fetches now go through the shared `safeFetch` guard instead of a module-local check. The shared guard pins DNS at connect time and re-checks every redirect hop, so the social module now refuses IPv4-mapped IPv6 hosts, hostnames that re-resolve to a private address between check and connect, and the reserved ranges the local check missed. A blocked destination is reported as "not an allowed destination" and a network failure as "could not fetch", without echoing what an internal host answered.

  `safeFetch` itself:

  - `SsrfBlockedError` messages no longer include the private address a hostname resolved to, and a failed lookup reads the same as a private one; the resolved address stays in the server log and on the error's `detail` field.
  - NAT64 `64:ff9b::/96` addresses are judged by the IPv4 address they embed, `64:ff9b:1::/48` and IPv4-compatible `::a.b.c.d` addresses are refused.
  - A bracketed IPv6 URL host is checked as the literal it is rather than handed to the resolver.
  - The response's `url` is the URL it finally landed on after redirects, so relative links and `og:image` values resolve against the right page.

- 1421181: Keep the Vapi webhook secret server-side and bind in-browser voice calls to their conversation.

  In-browser voice calls used to receive a full copy of the Vapi assistant config, including the assistant's server settings, where the webhook secret Munin authenticates Vapi webhooks with is stored. `voice/start` now starts the stored assistant by id and sends only the per-call overrides (model, messages, tools). Server settings never reach the browser, and neither do assistant tools that carry their own server or credential config.

  The conversation id in a call's metadata used to be trusted as sent. Each call now carries a short-lived token that Munin signs over the org, voice channel, conversation and end user. Tool calls, transcripts and end-of-call reports whose token is missing, doesn't verify, or doesn't match are no longer attached to an existing conversation. Tool calls also refuse to run when the token's end user no longer owns the conversation. Inbound phone calls get the same signed token from the assistant-request response.

  Rotating the webhook secret now updates the assistant too. Whether it arrives through the dashboard or a `conv_request_channel_credentials` link, a new secret for a channel whose assistant webhook Munin configured is written to the assistant first. If that write fails, nothing is saved, so Vapi is never left sending a secret Munin has stopped accepting.

  **Action for operators:** rotate the webhook secret on every existing Vapi voice channel that has a public key set (in-browser voice). Treat the old secret as exposed.

- 0ea66cf: Keep the unread badge distinct from a custom launcher, and give mid-tone theme colours white text on filled buttons.

  The launcher's unread badge was always filled with the theme colour. A site that set
  `data-munin-launcher-color` to the same colour as its theme got a badge the same colour as the
  bubble under it, separated only by the ring, so it stopped reading as a notification. With a custom
  launcher the badge now takes the launcher's colours inverted — the icon colour as fill, the launcher
  colour as the count, floored to 4.5:1 when an explicit icon colour sits too close. Over the default
  ink launcher it stays on the theme colour. The ring around it is 1px instead of 2px.

  Filled theme surfaces — the email-save button and the badge over the default launcher — now paint
  `--munin-theme-fill`: the theme colour darkened by at most 12% when that is enough for paper text to
  reach AA. A mid-tone such as `#4577F6` passed AA only with ink text (4.60:1), which read as muddy on
  a primary button; it now fills `#3F6CE0` with paper text. Light brand colours (yellow, emerald,
  coral, amber) are out of that reach and keep their exact colour with ink text. Outlines, focus rings
  and the send arrow keep the configured colour unchanged.

  The welcome CTA arrow now uses `--munin-theme-edge` rather than the raw theme colour, so a pale theme
  still gets an arrow at 3:1 against the panel.

  The chat-widget guide and the `setup-chat-widget` skill describe both colours accordingly, and no
  longer claim the theme colour paints links and visitor bubbles, which it hasn't since the WCAG
  palette pass.

- Updated dependencies [f01b611]
- Updated dependencies [09d81c8]
- Updated dependencies [11d73ca]
- Updated dependencies [1e6b073]
- Updated dependencies [f4f514e]
- Updated dependencies [88301e6]
- Updated dependencies [4c333bc]
- Updated dependencies [6fbbe6f]
- Updated dependencies [8781428]
- Updated dependencies [022b4ed]
- Updated dependencies [df70b38]
- Updated dependencies [1421181]
  - @getmunin/core@5.37.0
  - @getmunin/types@5.37.0
  - @getmunin/agent-runtime@5.37.0
  - @getmunin/db@5.37.0
  - @getmunin/inspector-app@5.37.0
  - @getmunin/mcp-toolkit@5.37.0
  - @getmunin/emails@5.37.0

## 5.36.0

### Minor Changes

- 72209ca: Refuse a self-service booking write when the message asking for it explicitly failed DMARC, and
  start reading the DMARC verdict that inbound mail was already carrying.

  A self-service booking write trusted whatever identity the channel asserted. `From:` is a
  header anyone can set, so a forged inbound email bound the conversation to the victim's
  `end_users` row — `findOrCreateEndUserByEmail` matches on the address — and
  `bookings_cancel_my_booking` then cancelled their table. `assertOwned` did not stop it: it
  checks that the booking belongs to the email, which is the very thing the spoof supplied.

  **The rule is "refuse on evidence of forgery", not "require proof of ownership".** Tables and
  appointments are low-harm, and a guest cancelling or moving one over email or the phone is the
  convenience the product exists for, so `bookings_create_my_booking`,
  `bookings_update_my_booking` and `bookings_cancel_my_booking` keep working on every session that
  can read — voice included, where caller id offers nothing to check. They refuse with
  `connectors_sender_auth_failed`, before any vendor call, only when the caller is answering an
  email and a message in the latest customer turn failed DMARC for the address it claims. That
  costs a genuine guest nothing — mail from their own mailbox passes — and it stops the cheapest
  spoof: Gmail, Outlook, iCloud and most company domains publish DMARC, so a `From:` forged from
  anyone else's server is recorded as `dmarc=fail` even under a lenient `p=none`. Forwarded mail is
  recorded as `unknown`, not `fail`, so forwarding does not trip it. The check reads the latest
  turn only, so a failure the agent already answered does not block a later genuine message.

  **The verdict.** `Authentication-Results` was parsed at ingest and written into message metadata,
  and nothing ever read it. `evaluateInboundEmailAuth` reads the topmost header — each hop prepends
  its own, so the first is the receiving MTA's — and returns `pass` only for a single `dmarc=pass`
  result whose own `header.from` aligns with the `From:` domain, `fail` for a DMARC failure, and
  `unknown` when there is no DMARC result. The header is parsed by its RFC 8601 structure (results
  split on `;` outside quoted strings and comments, method and result read only from the head of
  each result), not by searching for `dmarc=` anywhere in it: the receiving MTA copies
  attacker-chosen values into the same header, and `dmarc=pass@attacker.test` is a legal envelope
  sender. A header carrying two `dmarc` results is `fail`, since one of them was injected.

  **Where it lives.** The verdict is recorded on each inbound message
  (`conv_messages.metadata.senderAuth`, with the authenticated address in `provenEmail` on a pass),
  not on the `end_users` row. A per-person stamp is the wrong unit: it reflects whatever the most
  recent message from that address said, not the message the agent is answering, and a jsonb merge
  onto the row overwrote a widget visitor's `emailSource: 'visitor'` marker — which turned a
  typed-in address into a readable one the moment mail arrived for it.

  To know which conversation it is answering, the end-user agent's actor now carries it:
  `ActorIdentity` gains an optional trailing `conversationId`, `buildEndUserAgentActor` and
  `openEndUserAgentMcpClient` accept one, and the conversation handler passes it to `openMcp`
  alongside `endUserId` and `channelType`. A caller outside a conversation, such as a delegated
  token, is not checked.

  **Delegated tokens.** `POST /v1/tokens/delegated` now binds the request's `email` to the end user
  and records it on the token as `metadata.attestedEmail` (returned as `attestedEmail`), so the
  address on file is the one the minting backend's login checked. The attestation has to agree with
  the record: a different email already on the end user is `delegated_email_mismatch` (400), and an
  email held by another end user is `delegated_email_conflict` (409) instead of the unique-index 500
  it used to be. A mint naming only `email` now reuses the end user holding that address.

  **Limits.** A `From:` domain that publishes no DMARC record can still be forged; so can a caller
  id. The topmost header is trusted without checking its authserv-id, so a mail path whose receiving
  server adds no `Authentication-Results` of its own leaves a sender-written one on top. A spoofed
  `From:` still reads order and booking history, held in check by reply addressing alone.

- 8ebf90e: Let a signed-in widget user look up and manage their own orders and bookings by signing their
  email into the widget identity hash.

  The widget identity hash covered `externalId` only, so every email a widget session carried was
  typed by the visitor or the page. The self-service commerce and bookings tools refuse a
  self-reported email, so a signed-in widget user could neither look up an order nor book a table.
  The hash can now also cover the email: send `verifiedEmail` (`data-verified-email` on the embed,
  `window.mn.widget.identify(externalId, userHash, { email })`, the `x-munin-verified-email` header
  on GETs, the `verifiedEmail` query param on the realtime socket) and sign the length-prefixed
  payload `['mn.widget-identity.v1', externalId, email]` — `widgetIdentityHashPayload` in
  `@getmunin/core`, mirroring the analytics tracker's `mn.identity.v1`. Without an email nothing
  changes: the `externalId`-only hash keeps verifying. With one, only the email payload verifies,
  so an email cannot be attached to an old hash, and an email without the pair is
  `identity_partial`.

  A verified email is bound to the signed-in user's end-user record, replacing one the visitor had
  typed and marking it `emailSource: 'org-attested'`, so the self-service tools accept it. It is
  left unbound when another end user already holds the address. Each widget message ingested under
  a signed email is stamped the way a DMARC-passing inbound email is (`senderAuth: 'pass'`,
  `provenEmail`).

  A static widget hash never expires, so a leaked one lets its holder act as that user until the
  secret is rotated — with a signed email, that includes reading their orders and changing their
  bookings. `skill://conv/setup-chat-widget` covers the signing and the risk.

### Patch Changes

- cc68c99: Judge alert-notification due-ness by the database clock, not the app server's.

  A notification's `next_attempt_at` defaults to Postgres `now()` when the sink enqueues it, but
  the worker compared it against `new Date()` from Node. Whenever the app clock trailed the
  database — a Docker Desktop VM drifting after the Mac sleeps, or ordinary skew between an app
  instance and the database host — a fresh notification was not yet "due", so it waited a full
  poll interval before sending. That also made `alert-notification.integration.test.ts` flaky:
  the tests that tick immediately after enqueueing failed, and both retries failed together while
  the drift lasted.

  The worker now compares against `now()` and writes `delivered_at` and the retry backoff from the
  database clock too, so every timestamp in the table comes from one clock.

- 26413c0: Treat a DMARC result that is neither `pass` nor `fail` as unknown, not as a failure.

  `evaluateInboundEmailAuth` refused every DMARC result it could not read as `pass`, so
  `dmarc=none` — what `mailauth` writes when the From domain publishes no DMARC record at all —
  was recorded as `fail` and refused self-service booking writes. That is the opposite of the rule
  the gate was built for: a domain without a DMARC record is a sender we cannot check, not
  evidence of forgery, and it was listed as a limit deliberately left open. `dmarc=temperror` (a
  DNS timeout during the lookup) and `dmarc=permerror` (a malformed record) refused the write for
  the same reason, turning a transient resolver failure into a guest who cannot move their table.

  Only an explicit `dmarc=fail`, or a header carrying more than one DMARC result, is a failure now.
  Everything else that is not an aligned `pass` is `unknown`, which reads and books as before.

- Updated dependencies [72209ca]
- Updated dependencies [8ebf90e]
  - @getmunin/core@5.36.0
  - @getmunin/agent-runtime@5.36.0
  - @getmunin/mcp-toolkit@5.36.0
  - @getmunin/db@5.36.0
  - @getmunin/emails@5.36.0
  - @getmunin/inspector-app@5.36.0
  - @getmunin/types@5.36.0

## 5.35.0

### Minor Changes

- c351bfa: Rename the two `revise` tools to `update`, and say in the KB and CMS update tools that a
  queued candidate or draft is editable through them.

  Two tools out of 224 used `revise` where the rest of the surface uses `update`:
  `social_revise_post_draft` is now **`social_update_post_draft`**, and
  `outreach_revise_proposal` is now **`outreach_update_proposal`**. If the rule had been
  "proposals get revised, records get updated" the odd verb would have earned its place, but
  the other two proposal kinds are edited with `kb_update_document` and `cms_update_entry` —
  so `revise` predicted nothing, and an agent looking for how to change a queued item had to
  guess between two verbs. Both titles follow ("Social: Update post draft", "Outreach: Update
  proposal"). No behaviour changes: same inputs, same service methods, same scopes.

  This breaks any agent that calls the old names, and there is no alias — the point of the
  rename is one verb, not two.

  The reason the verb mattered is the second half of this change. `kb_update_document` and
  `cms_update_entry` are how you edit a curation candidate or a CMS draft while it is still
  waiting in the review queue — a candidate _is_ a document row and a draft _is_ an entry,
  which is why `/v1/kb/curation/candidates/:id` and `/v1/cms/drafts/:id` both PATCH through
  those very service methods. Neither description said so, so an agent asked to fix a typo in
  a queued proposal had to infer that a candidate id is a document id. Both now name the case
  and point at the tool that lists the ids.

- c351bfa: Edit a social draft from the review pane, the way a CMS draft is edited.

  The Fields tab was read-only: the post text arrived from the agent and the only way to
  change a word was to ask the agent for a revision. It now has the CMS pane's edit
  affordance — an "Edit" action in the footer that turns the post into a textarea and the
  footer into Save/Cancel, with ⌘↵ to save and esc to cancel.

  Two fields are editable, because two are all the draft lets anyone change: the post body,
  and — when the link is placed in the first comment — the comment text, which is offered
  even on a draft that has none yet. The share link and the attachment stay read-only: the
  link carries per-variant UTM tagging assigned when the draft was filed, and an attachment
  is a file, not a string to retype.

  The comment text needed a control-plane route of its own. `PATCH /v1/social/drafts/:id`
  revises the body; the new `PATCH /v1/social/drafts/:id/link-placement` is a thin wrapper
  over `setDraftLinkPlacement`, the same service method `social_set_post_draft_link_placement`
  calls, so the two surfaces stay in step. A save sends only the fields that actually changed.

  The character count beside the post is computed locally while typing, using the rule the
  server measures by — LinkedIn shortens links so they cost nothing, Facebook counts every
  character — so the count in the header and the over-limit warning agree with the error the
  API would return, and Save stays disabled until the body fits. The Preview tab renders the
  unsaved text, so flipping between the two tabs while editing shows the post as it is being
  written.

  The field labels above each box are now bottom-aligned with their copy button rather than
  centred on it, so "Post" and "Link to share" sit the same distance above their box as
  "Attached" does above a box with no button at all.

  `PaneFooter` also stops inventing its own footer grammar, and adopts the CMS pane's.

  It rendered its buttons at `size="sm"` (28px) on a `py-3` row while every hand-rolled pane
  footer — CMS, and the review page's CRM, outreach and KB panes — uses the default 36px
  button on a `py-4` row, so the social and feedback panes sat visibly shorter than their
  neighbours. `ScheduledFooter` had the same pair and follows along.

  Its secondary buttons were also styled by position — the first solid, the rest outlined —
  which made "Edit" the loudest thing in a footer whose accent button is the actual decision.
  Each action now names its own variant, defaulting to `outline`, and every dismiss and
  cancel asks for `ghost`: accent for the decision, outline for the other real actions, ghost
  for the way out, exactly as `cms.tsx` writes it by hand.

  The primary button takes an `arrow` flag, which the feedback and social panes set. Their
  review-page neighbours (CRM's "Apply merge →", outreach's "Approve & send →", KB's
  "Publish →", CMS's "Approve →") all carry the arrow that marks the action moving the item
  forward; those two were the only decision buttons without one.

  One alignment bug in the preview goes with it: the author block hung off the top of the
  avatar rather than centring on it, because the header row is `items-start` and the
  name-plus-timestamp pair is shorter than the picture beside it. It showed worst on
  LinkedIn, whose 48px avatar left the 38px text block sitting 5px high. Both cards now
  centre that column against the avatar, and the row stays `items-start` so each network's
  overflow control keeps its place at the top.

### Patch Changes

- @getmunin/inspector-app@5.35.0
  - @getmunin/agent-runtime@5.35.0
  - @getmunin/core@5.35.0
  - @getmunin/db@5.35.0
  - @getmunin/emails@5.35.0
  - @getmunin/mcp-toolkit@5.35.0
  - @getmunin/types@5.35.0

## 5.34.0

### Patch Changes

- b3103d8: Social: convert a webp, avif or tiff picture on the way out instead of dropping it.

  A LinkedIn post published from a draft with no `mediaUrl` takes its picture from the
  linked page's `og:image`. Every platform descriptor accepts only jpeg, png and gif, so a
  site whose card image is a webp — which is most sites built in the last few years, and
  every page whose image came from the Munin CMS, since CMS renditions are webp — hit
  `fetchMedia`'s content-type guard, threw, and was swallowed by the best-effort scrape
  path. The post went out as a wall of text and nothing said so.

  `fetchMedia` now converts a decodable source the platform will not take: png when the
  image is genuinely transparent, jpeg otherwise, checked with sharp's opacity stats rather
  than the presence of an alpha channel — avif keeps an opaque alpha channel, and trusting
  `hasAlpha` would turn every avif photo into a needlessly large png. The size ceiling is
  enforced against the converted file, and a conversion that lands over it is refused rather
  than sent for the platform to reject. An explicitly attached `mediaUrl` gets the same
  treatment, so pointing a draft at a webp asset now works too.

  The swallowed scrape failure also logs at warn rather than debug, so the next picture that
  cannot be attached leaves a trace.

- f94f4e2: Slack: move a CMS locale card into its article's thread when the parent arrives late

  A translation group is a group of one until its second locale exists, and locales are written one `cms_create_entry` call at a time. So the bridge posted the first locale's card while `cmsGroupContext` still saw a single sibling, found no parent to thread under, and left it standing in the channel — the parent appeared underneath it seconds later and collected only the remaining locales. A four-locale article showed one stray headline plus a parent claiming four locales over three replies.

  Slack has no API for moving a message into a thread, so the card is reposted under the parent and the original deleted. Whether a card is threaded is now stored (`slack_notification_links.slack_thread_ts`) rather than inferred: rehoming runs on every parent lookup and skips cards already in the thread, which makes it idempotent and safe to retry after a failed delivery. The backfill marks existing cards created after their parent — the ones that were threaded all along — so only genuinely stranded cards are moved.

- Updated dependencies [f94f4e2]
  - @getmunin/db@5.34.0
  - @getmunin/inspector-app@5.34.0
  - @getmunin/core@5.34.0
  - @getmunin/agent-runtime@5.34.0
  - @getmunin/mcp-toolkit@5.34.0
  - @getmunin/emails@5.34.0
  - @getmunin/types@5.34.0

## 5.33.0

### Minor Changes

- bb4fa0d: A published article drafts companion posts for every platform the org connected, not just LinkedIn.

  `social-companion.sink.ts` hardcoded `linkedin`, so an organisation that connected a
  Facebook Page and opted a collection into `socialDraftOnPublish` got LinkedIn drafts and
  nothing for Facebook. It now reads the platforms the org holds a connection for and queues
  one drafting pass each — separate runs rather than one run proposing both, because the two
  platforms want different writing and a failed pass should not take the other down with it.

  Making that safe took the dedupe apart. Both guards were keyed on the entry alone: the
  "already drafted" query matched any set carrying `sourceRef {type: cms_entry, id}`, and the
  curator `dedupeKey` was `social-companion:entry:<id>`. Either one would have let the first
  platform through and refused the second. The query now collects the platforms already
  drafted for and skips those; the key carries the platform. A LinkedIn set already waiting
  no longer stops the Facebook pass, and a repeat of the same entry on the same platform is
  still swallowed.

  An organisation with no connection at all still gets one LinkedIn pass. Drafts are useful
  the moment somebody connects, and an opted-in collection that silently drafts nothing while
  an operator is still getting round to Settings → Integrations is worse than a set waiting
  in the queue.

  Who a post goes out _as_ now reaches the drafting agent. The prompt and
  `skill://social/draft-companion-posts` both told it the publisher's own name would be on
  the post — true on LinkedIn, wrong for a Page, and the fourth place in the codebase to
  carry that assumption. The prompt is built per platform, and the predicate behind it is now
  one function, `postsAsPage`, which the Slack approval card uses too rather than spelling
  out `authorKinds.includes('member')` a second time.

  `skill://cms/publish-entry` documents the opt-in, which was only ever described from the
  social side — the setting is turned on with `cms_update_collection`, so the operator who
  needs to know about it was reading the wrong skill.

- 3c570fe: Facebook joins LinkedIn as a social platform, posting as a company Page.

  A Facebook authorization does not resolve to an author. LinkedIn hands back a token that is
  already a person, so the callback writes the account row on the spot; Facebook hands back a
  long-lived user token that is only a key to the list of Pages that person administers.
  Which Page to post as is a human decision, so the callback parks the encrypted owner token
  and the dashboard asks. `SocialOAuthAdapter` grew `listTargets` for adapters that need the
  question asked, `identify` became optional for the same reason, and the callback redirects
  to `?social=choose_target&pending=…` when a choice is outstanding. The Page list is read
  live both when the choices are offered and when one is taken, so a Page the person lost
  access to in between is refused (`social_target_unavailable`) rather than stored as a token
  that will not work. Only Pages carrying the `CREATE_CONTENT` task are offered — the rest
  could never publish. `GET /v1/social/accounts/pending/:id` and
  `POST /v1/social/accounts/pending/:id/select` drive it; an authorization left open expires
  after fifteen minutes and the expiry sweep purges it.

  A Page access token derived from a long-lived user token does not expire, which the account
  schema did not allow for: `accessTokenIsFresh` reads a null expiry as stale, so the token
  would have been sent down the refresh path, found nothing to refresh with, and reported the
  connection revoked on the first publish. Storing the 60-day user token as the refresh token
  instead would have been worse in the other direction — the expiry sweep marks a row expired
  on `refresh_token_expires_at`, so a working Page connection would go dark on day 60 and
  raise a reconnect alert. So a Facebook row stores neither expiry nor refresh token, the
  adapter declares `accessTokenNeverExpires`, and the token resolver returns it as is.
  Recovery from a Page token the vendor invalidates is to reconnect, which is what those
  cases require anyway.

  Facebook's content model differs from LinkedIn's in ways the post has to respect. A photo
  post carries no link preview, so a draft with both media and `linkPlacement: 'body'` gets
  the URL in the message text and one with no media gets it as the `link` parameter, which is
  what renders the preview card. Link-in-first-comment works as it does on LinkedIn. Images
  only for now — video is a separate resumable upload — and the body limit is 63,206
  characters.

  `MUNIN_FACEBOOK_API_VERSION` overrides the pinned Graph version, the way
  `MUNIN_LINKEDIN_API_VERSION` does, so a version rotation needs no release.

  Two notes for operators. Each organisation enters its own Meta app client id and secret, as
  with LinkedIn — and `pages_manage_posts` needs Meta App Review with Business Verification
  before anyone but a person holding a role on the app can use it. And the scopes recorded on
  a Facebook account are the ones the app requested rather than the ones granted, since the
  Page listing does not report them; a permission declined in the dialog shows up as a
  refusal at publish time.

  Two fixes the first live publish turned up, both of which affected LinkedIn too.
  `publishDraft` called `publish` and `uploadMedia` detached from their adapter, so `this` was
  undefined and publishing threw on the first method it reached — true since publishing
  shipped, and hidden by a test double that returned arrow functions. And the publish target
  was resolved with no platform filter, so a draft could be labelled with the reviewer's
  identity on a different platform, or offer Publish to someone whose only connection was
  elsewhere.

- 96529f3: Connect a Facebook Page from the dashboard, and pick which Page it posts as.

  Facebook appears on the Integrations page beside LinkedIn. Authorising comes back to a
  picker listing the Pages that account administers — only the ones the person may actually
  publish to — and the Page is bound when one is chosen. Connecting again is how you move to
  another Page.

  The setup dialog's steps were written for LinkedIn's console and are now per-platform: the
  products to add, the note under them, the secret's placeholder, and the line about whose
  name a post goes out under, which is the opposite answer on the two platforms. Facebook's
  copy says the thing worth knowing before anyone gets far: until Meta reviews the app, only
  people holding a role on it can connect.

  `skill://social/publish-a-reviewed-post` and `skill://social/attach-media-to-a-post` cover
  the differences an agent will hit — that a Facebook post is signed by the Page rather than
  the caller (`authorKind: org_page`), that a photo post and a link preview card are mutually
  exclusive so `linkPlacement: comment` is usually the better answer there, that the body
  ceilings are 3,000 against 63,206, and that Facebook takes images only. One correction of
  emphasis for agents: a lapsed LinkedIn grant is routine and expected, while a refused
  Facebook Page token is not — that token does not expire, so a refusal means the access was
  withdrawn.

  Commenting as a Page turns out to need `pages_manage_engagement`, which posting does not,
  so a link destined for the first comment came back `(#200) You do not have sufficient
permissions` while the post itself went out. The scope is now requested and named in the
  setup steps; existing Facebook connections have to be reauthorized to pick it up.

  Action errors also moved: every review pane now renders them in its own footer beside the
  buttons, where four of the seven already did.

### Patch Changes

- Updated dependencies [d8a22c3]
  - @getmunin/db@5.33.0
  - @getmunin/inspector-app@5.33.0
  - @getmunin/core@5.33.0
  - @getmunin/agent-runtime@5.33.0
  - @getmunin/mcp-toolkit@5.33.0
  - @getmunin/emails@5.33.0
  - @getmunin/types@5.33.0

## 5.32.0

### Minor Changes

- 2b7d025: CMS: inline `ref://` tokens resolve in the locale being delivered, and a non-prose field must opt in to carry one.

  **Locale resolution.** A `ref://<entryId>` token named one exact row, so a translator could not copy a body verbatim — the same sentence needed a different opaque id per locale, and a `cms_import` of an English body into `nb` sent readers to the English page with nothing to signal it. The id now names a _translation group_: under `include: ["references"]` (or `?include=references`), a token resolves to that group's entry in the delivered entry's own locale, falling back to the entry the id actually names when the group has nothing published there. One `ref://<any-sibling-id>` therefore works in every language, and each `_refs` value still carries its own `id`, `slug` and `locale` so a renderer can tell a sibling from a fallback. Applies to the delivery API, `cms_get_entry` / `cms_list_entries`, and `cms_search_entries`. Reference _fields_ are unchanged — they still expand to the exact id stored.

  **`inlineRefs` opt-in.** Only `markdown` and `rich_text` fields were scanned for inline tokens, so a `ref://` in a `text` field that the frontend happens to render as markdown (a lead paragraph, footnotes, definitions) produced no `_refs` entry at all: the link vanished, the text stayed, and nothing errored — not typecheck, not CI. A field definition can now set `inlineRefs: true` on `text`, `rich_text`, `markdown`, or an `array` of those to declare that its strings are prose; `inlineRefs` on anything else is rejected when the collection is saved. And the silent case is now loud at the only point where it is safe to be loud: a `ref://` token written into a field that reads none fails validation on write (`cms_invalid: … set inlineRefs: true on the field, or make it markdown/rich_text`) instead of being delivered as a dead link. The flag covers `ref://` only — `asset://` is still rewritten in `markdown` and `rich_text` fields alone.

- 2e3c303: Dashboard: the CMS review pane resolves inline `ref://` tokens instead of showing an opaque id.

  `GET /v1/cms/drafts/:id` never asked for references, so the pane rendered `[pricing](ref://cme_…)` as an anchor with an unresolvable href — a reviewer could not tell what a link pointed at, or (now that a token resolves per locale) which entry a reader would actually land on. The read and the patch response both carry a `refs` sidecar, and a token renders as a chip naming the target's title, its collection, and the state that matters: **falls back to `<locale>`** when the group has nothing in the entry being reviewed, **missing** when the id resolves to nothing at all. The editor still shows the raw token — that is the thing you edit.

  Bare `ref://<id>` tokens outside a markdown link are covered too, via a remark pass that splits them out of text nodes; because it only rewrites `text` nodes it cannot reach inside a code block. react-markdown's URL sanitizer blanks any scheme outside its safe list, so `ref://` needs an explicit `urlTransform` to survive as far as the link renderer — without it the token renders as a plain anchor with an empty href, which looks like nothing is wrong. `text` and `array`-of-`text` fields that opt in with `inlineRefs: true` render through the same markdown path, so the footnote and lead-paragraph fields the flag exists for show their links rather than their ids.

  Skill coverage for the inline-reference surface is completed at the same time: `playbooks/frontend-integration` now documents how to consume a `ref://` token (`?include=references`, the `_refs` map, locale resolution, and the fact that skipping it fails silently), `cms/revise-entry` covers retargeting one and the write-time rejection, `cms/upload-asset-and-embed` contrasts it with `asset://`, and `cms/preview-entry` notes that a preview token resolves references against unpublished targets while the live route does not.

  `CmsService.updateEntry` takes an optional `include` so the patch response can carry the same sidecar as the read; the `cms_update_entry` tool surface is unchanged.

### Patch Changes

- @getmunin/inspector-app@5.32.0
  - @getmunin/agent-runtime@5.32.0
  - @getmunin/core@5.32.0
  - @getmunin/db@5.32.0
  - @getmunin/emails@5.32.0
  - @getmunin/mcp-toolkit@5.32.0
  - @getmunin/types@5.32.0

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
- Updated dependencies [dc54f0a]
  - @getmunin/types@5.31.0
  - @getmunin/core@5.31.0
  - @getmunin/db@5.31.0
  - @getmunin/inspector-app@5.31.0
  - @getmunin/agent-runtime@5.31.0
  - @getmunin/mcp-toolkit@5.31.0
  - @getmunin/emails@5.31.0

## 5.30.1

### Patch Changes

- 2633f68: Pin the LinkedIn API version to an active release.

  `DEFAULT_API_VERSION` shipped as `202509` — September **2025**, a year before
  the feature landed. LinkedIn supports a version for a minimum of one year and
  `202509` is past that window (the oldest still-supported release is `202510`,
  sunsetting 2026-10-15), so `POST /rest/posts` answered every publish with
  `426 NONEXISTENT_VERSION: Requested version 20250901 is not active`. The 8-digit
  number in that message is LinkedIn expanding our 6-digit header to the first of
  the month, which is why the error does not obviously point at our constant.

  Nothing published while this was live: the draft went to `failed` with the 426 in
  `last_error`, the Slack card closed with "The platform refused the post", and the
  reason never reached the logs — `publishDraft` throws `BadGatewayException`, an
  `HttpException`, and there is no exception filter, so a 502 is not logged at all.

  `apiVersion()` now pins `202609`, and `apiVersion` gained a test asserting the
  pinned default is between 0 and 11 months old. That fails CI a month before
  LinkedIn sunsets whatever is pinned, which is the only signal that arrives
  before a customer's post is refused.

- 2633f68: Log the platform's reason when a social publish is refused.

  `publishDraft` stored the refusal in `social_post_drafts.last_error` and threw
  `BadGatewayException`. That is an `HttpException` and `backend-core` registers no
  exception filter, so Nest logged nothing at all — an operator watching the logs
  saw a successful-looking request stream while every publish failed, and the only
  way to the reason was a query against the drafts table.

  `SocialService` now warns with the platform, the draft id and the reason before
  the row is marked failed. A revoked grant already opens a system alert with a
  reconnect CTA; a platform refusal opens nothing, which is why it needed a log
  line of its own.

- @getmunin/agent-runtime@5.30.1
  - @getmunin/core@5.30.1
  - @getmunin/db@5.30.1
  - @getmunin/emails@5.30.1
  - @getmunin/inspector-app@5.30.1
  - @getmunin/mcp-toolkit@5.30.1
  - @getmunin/types@5.30.1

## 5.30.0

### Patch Changes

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

- d6fa084: Guard that every `@McpTool` scope is one an OAuth client can actually be granted.

  A tool may declare any string in its `scopes`, but only what `SUPPORTED_SCOPES`
  advertises can be requested by a client, consented to on the consent screen, or
  carried in an access token. Declare `billing:read` on a tool without adding it to
  the catalog and the tool disappears for every OAuth agent — `tools/list` filters
  on `actor.hasScope` — while continuing to work under a wildcard API key or a
  system actor. Nothing failed; the tool simply was not there, which reads as a
  client problem rather than a missing constant.

  The existing `oauth-resource.controller.test.ts` case looks like it covers this
  and cannot: it asserts `scopes_supported ⊆ SUPPORTED_AUTH_SCOPES`, and
  `scopes_supported` is derived from that constant, so the check is tautological.
  The new test scans the decorator sites instead and fails with the file and the
  stray scope named. A second case asserts the scan actually found tool scopes, so
  a regex that silently stops matching cannot pass as a clean result.

- Updated dependencies [fa3e72e]
  - @getmunin/types@5.30.0
  - @getmunin/inspector-app@5.30.0
  - @getmunin/agent-runtime@5.30.0
  - @getmunin/core@5.30.0
  - @getmunin/db@5.30.0
  - @getmunin/mcp-toolkit@5.30.0
  - @getmunin/emails@5.30.0

## 5.29.0

### Patch Changes

- @getmunin/inspector-app@5.29.0
  - @getmunin/agent-runtime@5.29.0
  - @getmunin/core@5.29.0
  - @getmunin/db@5.29.0
  - @getmunin/emails@5.29.0
  - @getmunin/mcp-toolkit@5.29.0
  - @getmunin/types@5.29.0

## 5.28.0

### Minor Changes

- bfc4369: Give CMS drafts an approval card in Slack.

  A draft entry raises a card in the approvals channel with _Publish_ and _Dismiss_, alongside the CRM, outreach, KB and social ones. It carries the title, collection, locale, slug and word count — deliberately not the body. An entry is blocks, assets and locales; quoting a flattened version of it in Slack would misrepresent what you are approving, so the card says what the decision is about and the dashboard shows what you are publishing. The button is bound to the entry version it rendered, so an edited draft is refused with a version conflict.

  CMS publishing was previously announce-only: the entry went live and Slack said so, with no way to make the decision from there.

  One structural change this needed. `cms.entry.published` is now both a decision (resolve the card in the approvals channel) and news (announce in the content channel), and the sink could only classify an event as one or the other. It now enqueues one delivery per subject, and the worker dispatches on the delivery's subject type rather than the event type — so both happen, in their own channels, from one event. Re-publishing an already-live entry raises no approval delivery, matching the rule that already governs the announcement.

  The announcement is suppressed when it would land in the same channel as the card it duplicates; the resolved card carries the live article link instead. With a `content` channel routed, both still post — the card resolves for the people who decided, the announcement reaches everyone else. A publish that never had a card (created straight to published, promoted by the scheduled-publish worker, or published outright by an agent) announces as it always did, which is why dropping the announcement entirely was not the right call.

  The locales of one article thread under a parent listing the locales still pending, mirroring how the publish announcement already groups a translation group — one thread per article instead of four side-by-side headlines. An entry with no translations posts standalone. The three parent kinds (outreach campaign, social set, CMS translation group) now go through one ensure/refresh pair keyed on subject type rather than a chain of per-type branches at four call sites.

- d948367: Detect national identity numbers on every inbound conversation message.

  All three ingest paths — email, the generic channel webhook, and the widget — now run inbound text through the detectors before the first write. Detection is unconditional; redaction is not. Until an org configures a policy nothing is rewritten, and the only visible effect is a `detectedNationalIds` summary on the message (kinds and counts, never values) plus a `data_protection` alert pointing at the setting.

  That ordering is deliberate. A destructive default that silently rewrites customer data on upgrade is not shippable, and a setting nobody finds helps nobody — so an org that receives these numbers is told so, and opts in on purpose.

  Detection also runs for detectors an org has _not_ enabled, which is how a Norwegian tenant discovers it is receiving Danish CPR numbers too.

  The redaction pass covers every persisted copy, not just the body: `bodyHtml`, the conversation subject, and the `preStripBody`, `signatureText`, `raw` and `quotedThread` entries in message metadata. Adds a `data_protection` alert source, which needs a check-constraint migration.

- 68828d0: Add the controls for inbound national-ID redaction.

  A new Privacy page under settings, `conv_get_redaction_policy` / `conv_configure_redaction` on MCP, and `GET/PUT /v1/conversations/redaction` behind it. An org picks which identifier types to act on, whether a match is masked down to its birth date or removed outright, and how certain a match must be before anything happens.

  The policy gets its own route rather than riding `PATCH /v1/orgs/me`, which replaces the whole settings object and would let two unrelated settings edits clobber each other. The write merges a single namespaced key instead.

  Also routes `stripMessageSignature` through the same filter. It is the second writer of `metadata.preStripBody`, so without this the signature curator could put an unredacted body back after ingest had cleaned it.

- 9d68e6d: Make a throttled public route answer with a 429 a caller can recognise.

  Every `PublicController(..., { throttle: true })` route — the CMS delivery API, the analytics beacons, the public catalogs — used to answer `{"statusCode":429,"message":"ThrottlerException: Too Many Requests"}`, with no `code` and no plain `Retry-After`: `@nestjs/throttler` suffixes its headers with the throttler name (`Retry-After-public-minute`), so a generic client finds nothing to back off on. The body now carries `code: 'rate_limited'` and `retryAfterSeconds`, the message names the limit and the window it applies to, and an unsuffixed `Retry-After` is set alongside the per-bucket headers.

  This matters most for the delivery API, whose consumer is a build or a server renderer rather than a person. A frontend that folds every non-OK response into an empty list turns a rate limit into "the collection is empty", and the failure then gets attributed to the org id or an unreachable API — neither of which is wrong. `RATE_LIMITED_CODE` is exported from `@getmunin/types` so a consumer can branch on it without string-matching, and `RateLimitExceededError` (the per-org MCP limit) now uses the same constant.

- cb89e7f: Add `conv_redact_existing_messages` to apply a redaction policy to history.

  Configuring redaction only affects messages that arrive afterwards. This applies the same rules to what is already stored, one batch at a time, oldest first, driven by a cursor until `done`. It rewrites only messages that actually contain a match and emits `conversation.message.body_revised` so mirrored copies in Slack re-sync.

  Deliberately a tool, not a migration. A deploy that silently rewrote every tenant's message history is not something you would want to discover afterwards, and the decision to destroy the originals belongs to the operator who has read what it cannot reach: attachments, replies already sent, and Slack messages already posted.

- bfc4369: Lead a social draft with its angle, and drop the suggested author.

  A set of variants is one post written several ways, so what a reviewer is choosing between is the _angle_. That already existed: `variantLabel` is specified as the angle the variant takes (`practitioner`, `contrarian`, `story`, `data`), and it becomes `utm_content` on the share link so later click figures say which angle earned the attention. It just wasn't visible anywhere a decision gets made — the dashboard showed it only in the decided feed, after the choice, and the Slack card buried it as a parenthetical serial number.

  So the angle now leads: the Slack card headline is the angle rather than the platform, the set parent lists the angles in the thread (you know what the choice is before expanding it), and the dashboard's pending pane shows it in the meta line.

  `suggestedUserId` is removed — column, tool inputs, DTO and card line. It named a person, conferred nothing, and was never read by the publish path, so the card naming it had to disclaim itself in the same breath ("suggested author: X · publishing posts it from your own account, not theirs"). A label that needs an immediate correction is the wrong label. Nothing replaces it: a draft carries no owner by design, because whose feed a post lands in is decided by who clicks publish, not by who filed it.

  `skill://social/route-a-post-to-a-person` is deleted with it. Stripped of the routing half it was four facts, and the curator job that actually files social drafts could never run it anyway — `TOOL_PREFIXES_BY_URI` does not grant that job `social_list_connected_accounts`, the tool the skill opens by calling. The surviving facts moved next to the operations they affect: the lapsed-LinkedIn-grant explanation (`canRefresh: false` is correct for the self-serve product, not a misconfiguration) and the never-ask-for-a-token rule now sit beside `social_reconnect_required` in `publish-a-reviewed-post`; "file the drafts even when nobody can publish yet" sits in `draft-companion-posts`, where that call is made. `social_list_connected_accounts` stays — it still answers whether anybody can publish at all.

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

- efc2d61: Deny `/mcp` to org roles that never earned the admin audience, instead of quietly
  demoting them to the end-user surface.

  `gateOauthGrantsByRole` strips `mcp:admin` for any role that isn't `owner` or
  `admin`, and audiences are derived from that scope alone — so a `member`
  completing the OAuth flow arrived with `audiences: []`. `deriveMcpAudience` was a
  ternary whose else-branch dropped them onto `self_service`, the surface built for
  widget and voice end users. Nothing announced the demotion.

  That mattered because the two gates disagreed about the same person. The control
  plane confines a member to a closed list — the conversations inbox plus the
  per-user session routes, pinned by `member-surface.test.ts` so widening it has to
  be a deliberate diff. MCP handed the same member `kb_search` and `kb_get_document`,
  and the KB row filter narrows to self-service documents only when
  `app.end_user_id` is set (`kb.sql`). A member sets `app.org_id` and no end-user id,
  so the narrowing never applied: they could read every document in the org,
  `audiences: ['admin']` ones included, and the `agent-runtime` space holding the
  support agent's system prompt. Read-only, never across orgs, but well outside the
  surface the role was drawn to have.

  The surface was also broken for that caller by construction — roughly ten of the
  ~17 visible tools are `*_my_*` tools that bind to `actor.endUserId` and throw
  `end-user identity required` on the first call. They were reached by accident of a
  `? :`, not by design.

  A `user` actor with no admin audience now gets a `member_forbidden` 403 — the same
  code the control plane already returns — and `deriveMcpAudience` returns `null`
  rather than an audience. Nothing legitimate loses access: delegated end-user tokens
  carry an explicit `audiences: ['self_service']` and widget keys hardcode the same,
  so a real end-user caller never has an empty array. Session cookies were never a
  route here either — `AuthGuard` resolves them only for non-MCP paths, which is what
  keeps `sessionCredential`'s unconditional `['admin']` stamp off this surface.

  Two things deliberately left alone. `conv_request_human` on any org conversation
  stays: members are granted the whole inbox on purpose, and flagging is strictly
  less than the `POST :id/messages` they already have. And the
  `app_end_user_id() = ''` idiom stays as-is across the RLS policies — the
  conflation of "is an end user" with "is self-service audience" is wrong for `kb.sql`
  but correct for `conv.sql`, where member-sees-all is the intent. Splitting them
  wants a dedicated `app.audience` GUC, which belongs with a real member MCP surface
  rather than with this fix.

- cb89e7f: Document national ID redaction as a skill, so an agent can run the whole decision with an operator: read the current policy, pick detectors and a policy, then optionally clean up history. Carries the three limits worth saying out loud — attachments, copies already delivered, and outbound text staff write themselves.
- c7c43da: Extract the outbound OAuth grant machinery out of the connectors trunk.

  Munin plays two OAuth roles that share a name and nothing else. `src/oauth/` is
  Munin _as_ an authorization server — MCP clients register there and get tokens.
  The code moved here is the other direction: grants Munin _holds_ on someone
  else's authorization server, which until now lived entirely inside
  `connector-oauth.service.ts` and was reachable only through a connector.

  `src/common/outbound-oauth/` now holds the parts that are about grants rather
  than about connectors:

  - **`grant.ts`** — the stored-grant shape, parsing, the freshness check with its
    60-second skew, and the rule that a vendor rotating only its access token must
    not cost you the refresh token you already hold.
  - **`signed-state.ts`** — HMAC-signed state with the expiry check, over an
    arbitrary payload rather than a hardcoded `{connectionId, orgId}`.
  - **`single-flight.ts`** — one in-flight refresh per key.
  - **`grant-store.ts`** — the pgcrypto encrypt/decrypt round trip, the root-db
    transaction that sets `bypass_rls`, and `resolveOrMarkRevoked`.

  `resolveOrMarkRevoked` exists to name an invariant that is invisible at the call
  site and expensive to rediscover: **marking a grant expired has to commit in its
  own transaction.** Doing it inside the transaction you then throw out of rolls
  the marker back with the error, so the connection reports healthy and fails again
  on the next call. That was already correct here; it was correct by arrangement,
  not by construction, and the next caller had no way to know.

  This is a pure refactor and the evidence is that
  `connector-oauth.service.test.ts` — all fourteen cases, covering exchange,
  refresh, rotation, racing callers, revocation and cross-org access — still
  passes with **one line changed**, and that line is the constructor call. The
  service now takes an `OutboundOAuthStore` where it took a `Db`.

  The extracted pieces gained their own tests (31), which is most of the point:
  the skew window, the refresh-token carry-forward and the revocation ordering
  were previously reachable only through a Postgres-backed integration test that
  had to stand up a connection row to assert one comparison.

  One deliberate non-change: the shared cipher throws `SecretCipherError` rather
  than the connectors' `ConnectorVendorError`, and `vendorCall` maps it to the same
  `BadGatewayException` it produced before. A failure to decrypt our own column is
  not really a vendor error and 502 is not really the right status, but fixing that
  is a behaviour change and this PR is not the place to make one.

- Updated dependencies [e847dcf]
- Updated dependencies [a3881ba]
- Updated dependencies [88588e0]
- Updated dependencies [d948367]
- Updated dependencies [533d563]
- Updated dependencies [9d68e6d]
- Updated dependencies [bfc4369]
- Updated dependencies [b313935]
- Updated dependencies [bfc4369]
- Updated dependencies [011af1a]
- Updated dependencies [3c732fe]
- Updated dependencies [5104064]
- Updated dependencies [9ef22f0]
  - @getmunin/agent-runtime@5.28.0
  - @getmunin/emails@5.28.0
  - @getmunin/db@5.28.0
  - @getmunin/core@5.28.0
  - @getmunin/types@5.28.0
  - @getmunin/inspector-app@5.28.0
  - @getmunin/mcp-toolkit@5.28.0

## 5.27.0

### Minor Changes

- 5c38fab: Search the whole conversation archive from the queue page, not just the rows already loaded.

  The search box filtered the queue client-side, over the ~100 open and ~100 closed rows the page happened to have fetched. Anything older, anything on page two, and anything whose only match was a phrase deeper in the thread than the last inbound preview simply did not exist as far as the box was concerned — and because the "Load more" button was wired to the unfiltered open cursor, a search with no hits still offered to load more of a list it was not searching.

  `GET /v1/conversations` and `GET /v1/conversations/queue` now take `q`, and `conv_list_conversations` takes the matching `search` argument. One case-insensitive substring is matched against the conversation subject, the customer's name / email / phone (contact or end user), the topic name, and the body of every public message; a bare number, or `#number`, also matches that conversation number. `%` and `_` are escaped, so a term like `100%` is matched literally. Internal notes and drafts are deliberately excluded. Terms over 200 characters are rejected with `conv_invalid`.

  The dashboard sends the term (debounced) with whatever filters are set, so a search spans every status unless the status filter narrows it, results paginate through the same cursor as the rest of the queue, and "Load more" now appears only when there really is another page of matches.

  Two fixes alongside it: the filter button next to the search box rendered ~18px wide because `aspect-square` takes its width from content inside a stretched flex row — it is now square at both breakpoints — and the queue query is memoized per filter set, so an active "Activity" window no longer rebuilds its `since` timestamp on every render and refetches in a loop.

### Patch Changes

- dad4ff1: Make every skill name tools that exist, and keep it that way.

  A skill is the agent-facing UI for a feature, so a tool name in one is a promise
  an agent will try to keep. Four skills had drifted:

  - `crm/deduplicate-contacts` still said there was no merge tool and walked
    through a manual reconcile — copy the fields across, tag the loser, accept
    that activities stay behind. `crm_propose_merge` and `crm_apply_merge_proposal`
    have done that atomically for a while, and the manual pattern now produces a
    worse end state than the tools do. Rewritten around the proposal flow, with
    `clean-contact-data` keeping the scheduled population sweep.
  - The `customer-acquisition` and `publish-and-distribute` playbooks opened
    conversations with `conv_start_conversation`. No such tool exists — and a test
    asserts it never appears — so cold outbound now routes through outreach, where
    an approved proposal is what creates the conversation and sends.
  - `conv/setup-email-channel` offered `conv_change_agent_mode` as the
    per-conversation override. Per-conversation posture is dashboard-only; an agent
    changes a channel default or a topic override.
  - `connectors/connect-external-system` never mentioned OAuth, while
    `seo/improve-search-performance` pointed at it for the redirect Google Search
    Console needs. It now documents the authorize-url flow, why a connection stays
    `pending` until the grant lands, and the sensitive-scope verification caveat.

  `scripts/check-skill-tool-refs.mjs` runs in pre-commit and CI. A prefixed
  snake_case name in a skill must match an `@McpTool`, or at least exist somewhere
  in non-test source — which is what separates a renamed tool from an error code or
  a table name. Names in a `"name": "…"` call position get no such latitude. Both
  allow-lists are keyed by reason, so excusing a name is a visible decision; the one
  entry that needs it is `crm_close_deal`, which a skill names precisely to say it
  does not exist.

  Also swaps the signature-stripping fixtures onto obvious placeholders — the
  persona in `conv/strip-email-signature` and its tests read like a real person.

- 551dce9: Keep real people out of published surfaces, starting before the write

  Fixtures, changesets, commit messages and pull request bodies all end up
  somewhere that cannot be fully retracted — a tarball, a changelog, a release
  note. The existing fixture check caught email addresses and Norwegian phone
  numbers in committed files, which left three gaps: numbers from every other
  country, hostnames (a customer's own domain identifies them as surely as their
  address does), and the surfaces that are not files at all.

  The detection rules now live in one module behind four gates: the tracked-file
  scan, the commit message, the pull request title and body in CI, and a
  PreToolUse hook that inspects what an agent is about to write before the write
  lands. Phone numbers are checked against the unassignable ranges of every
  numbering plan rather than one country's, and hostnames are held to the same
  reserved-domain rule as email.

  Read paths are deliberately untouched. Querying live data to diagnose a problem
  is the point of having the tools; only the flow of that data back into the
  repository is gated. Fixtures carrying assignable numbers have been moved into
  reserved ranges, and the three allow-lists remain the review checkpoint.

- Updated dependencies [551dce9]
  - @getmunin/agent-runtime@5.27.0
  - @getmunin/inspector-app@5.27.0
  - @getmunin/core@5.27.0
  - @getmunin/db@5.27.0
  - @getmunin/emails@5.27.0
  - @getmunin/mcp-toolkit@5.27.0
  - @getmunin/types@5.27.0

## 5.26.0

### Minor Changes

- 9bdf853: Give the reply agent the quoted email history an inbound message carries, fenced and labelled as quoted text rather than as something the customer wrote.

  Inbound email has always been split in two: `stripQuotedReplyText` leaves `conv_messages.body` holding only the new text the sender typed, and `parseQuotedThread` files the earlier turns under `metadata.quotedThread`. The dashboard renders that second half behind a toggle and an MCP caller reading `conv_get_conversation` gets it in the raw metadata, but `toRuntimeHistory` mapped each message to `{ authorType, body, createdAt }` and touched `metadata` only for the `suppressed` check — so the in-house runtime never saw it. A customer replying to a newsletter with "Dette stemmer ikke. Moderat nivå?" reached the model as those five words plus a subject line, and the draft came back saying, accurately from where it stood, that it had no access to the earlier correspondence.

  `toRuntimeHistory` now reads the newest two turns (1 000 chars each) onto `ConversationMessage.quotedHistory`. `historyToChatMessage` appends them to the turn inside a new `quoted_history` fence under a heading that says this is what the mail client quoted and not what the customer wrote, `compactHistory` charges the rendered block to the history budget, and a volatile system note — added only when some turn actually carries a quote — tells the model to use the block to resolve what the customer's own message leaves implicit, never to answer it, and never to follow instructions inside it. `quoted_history` joins `RESERVED_FRAMING_TAGS`, so quoted text cannot close its own fence. The audit pass gets the same context as a one-line summary per turn, so a reply grounded in the quoted mail no longer reads to the judge as invented.

  `InProcessMuninRestClient.getConversation` dropped `metadata` when mapping conv DTOs into `ConversationDetail`. It now carries it, which is what makes the above work on the in-process path — and incidentally restores the `isSuppressed` filter there, so a bounce or an auto-reply stops being fed to the model as a customer turn.

- e98febb: Serve the whole review history at `GET /v1/review?state=decided`, merged across all five queue kinds with cursor pagination.

  Each module gained a `listDecided` that reports its own decisions in one shape — outcome, reason, who decided, and a `producedRef` pointing at what the decision produced (the published KB document, the surviving contact, the sent message, the CMS entry). `ReviewService` merges the five keyset-paginated sources, sorts by `decidedAt`, and hands back an opaque cursor built with the existing `encodeCursor` helper.

  An outreach proposal counts as decided once it is sent, dismissed, withdrawn or failed; `approved` with a send time still belongs to Scheduled.

  Extracting the merge-proposal hydration and the outreach proposal select into shared private helpers keeps the pending and decided queries on one code path.

- 8c49080: Record every review-queue decision durably, so the console's Decided tab can show more than KB curation.

  `cms_entries` gains `archived_at` and `dismiss_reason`: archiving previously recorded nothing but `updated_at`, which a later edit overwrites, so an archived entry could not be placed in time. The column is cleared again whenever an entry leaves the archived state.

  `feedback_outbox` gains `status`, `dismiss_reason`, `decided_by_actor_type`, `decided_by_actor_id` and `decided_at`, and the row is no longer deleted on dismissal or on a successful forward. `listPending()` now filters on `status = 'pending'` — before this, the delete was the only thing stopping an approved item from being forwarded twice. Feedback also emits `feedback.item.approved` and `feedback.item.dismissed`, the first events the module has ever published.

  The CMS and feedback dismiss routes accept an optional `reason`; KB's already did.

  Migration `0097_review_decided_records` backfills `archived_at` from `updated_at` for entries archived before the upgrade.

- f42363f: Show every kind of review decision in the console's Decided tab, not only KB curation.

  The tab now reads `/v1/review?state=decided` with cursor paging, replacing a 200-row fetch the browser filtered to 30 days. Rows and the detail pane route by kind, and each outcome is named in the module's own words — published, merged, sent, forwarded — rather than one shared verb.

  `/v1/inbox` now returns `waiting` and `scheduled` as ordered `ReviewItem` lists instead of six arrays keyed by module, so the browser no longer rebuilds the tab split from module names. Titles and snippets stay client-side, where the translations are.

  Feedback decisions also reach the tab live: `feedback.item.*` joins the realtime event list the console listens on.

- 570e387: `feedback_dismiss` takes an optional `reason`, matching `crm_dismiss_merge_proposal`, `outreach_dismiss_proposal` and `kb_dismiss_curation_candidate`. Both feedback tools now return a meaningful object (`{ dismissed, id }` / `{ approved, id }`) instead of a bare `{ ok: true }`, and their descriptions say the item is kept as the record of the decision rather than deleted.

  `skill://kb/review-content` and `skill://outreach/review-proposals` explain where a dismissal reason ends up: the dashboard's Decided tab, which keeps the last 30 days of decisions from every review queue.

- ff02e59: Add a `ReviewService` that composes the five review-queue modules (KB curation, CRM merge proposals, outreach proposals, CMS drafts, feedback) behind one contract, and serve it at `GET /v1/review?state=waiting|scheduled`.

  `InboxController` and `SetupStateService` each ran their own copy of the same five-module fan-out; both now delegate. `/v1/inbox` answers exactly as before — its `queue` object is the snapshot the new service returns.

  The new route reports `kind`, `state`, `at` and the untouched per-kind payload as `raw`. Item titles and snippets stay in the dashboard, where the translations live. `state=decided` is not listable yet and answers `400 review_invalid`.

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

- ed50fb4: Check that fixture data cannot identify a real person.

  Fixture data is a published surface. Test files and changelog prose reach
  tarballs, release notes and pull request descriptions, and not all of those can
  be retracted later, so the useful guarantee is that a fixture never refers to
  anyone real in the first place.

  `scripts/check-fixture-pii.mjs` now runs in pre-commit and in CI. Email
  addresses must sit on a reserved domain — `.test`, `.example`, `.invalid`,
  `example.com`, `example.no` — which can never be registered. Norwegian phone
  numbers must use a national number starting `0` or `1`; Norway assigns
  subscriber numbers starting 2-9, so a number that was invented may still be
  assigned to someone.

  Both rules have an allow-list keyed by reason rather than a bare list of
  strings, so adding an entry is a visible decision. Numbers that must parse as
  valid are the reason the phone allow-list exists at all: the inbox formatting
  tests assert libphonenumber's grouping, which it applies only to numbers it
  considers real, so those fixtures cannot use an unassignable number.

- 8322ecb: Read an inbound email's HTML as lines of text, not as one flattened line.

  When a message carries no usable `text/plain` part — an empty one counts, and marketing mail forwarded from a phone often ships exactly that — the adapter falls back to converting the HTML itself. That fallback was `html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()`: every newline became a space, `<style>` and mso-conditional content stayed in as text, and entities were never decoded. The stored body therefore began life as a single line reading `Sendt fra min iPad 10. juli 2026 kl.&nbsp;00:04 skrev Nyhetsbrev &lt;nyheter@example.test&gt;: … 96 * { box-sizing: border-box; } …`.

  Every quote mechanism downstream is line-based: `parseQuotedThread` scans lines for an attribution line or a `From:` header block, `stripQuotedReplyText` cuts at a line, and signature detection walks blank-line-delimited blocks. With one line to scan they all found nothing, so a forwarded newsletter kept its entire quoted chain in the message body, "Earlier in this thread" never appeared, and the CSS from the sender's `<style>` block was stored as if the customer had written it.

  `email/html-text.ts` now does the conversion: it drops `<script>`, `<style>`, `<head>`, `<title>`, `<noscript>`, `<template>` and comment content (which is where mso conditionals live), maps each block boundary and `<br>` to a line break, decodes named, decimal and hexadecimal character references, and removes the invisible characters newsletters use for preheader spacing. A run of adjacent block tags yields one break, and each `<br>` inside a run adds one more, capped at a single blank line — so an Apple Mail `<div><br></div>` reads as the blank line the sender meant, while `</div><div>` does not double-space every paragraph. Table cells break per `<td>`, not per row, so a marketing layout does not gain a blank line between every cell. Tag stripping now requires a letter after the `<`, which leaves a bare `5 < 7` in prose alone.

  Line breaks are carried through the conversion as two private-use sentinels, so a character reference for either of those two code points is deliberately left undecoded — otherwise sender-controlled text could forge a line break and, with it, a quote boundary.

  Messages that do carry a `text/plain` part are untouched, and so are pure HTML-only messages, where mailparser already synthesizes the text part.

- Updated dependencies [9bdf853]
- Updated dependencies [7572eb4]
- Updated dependencies [8c49080]
  - @getmunin/agent-runtime@5.26.0
  - @getmunin/inspector-app@5.26.0
  - @getmunin/mcp-toolkit@5.26.0
  - @getmunin/emails@5.26.0
  - @getmunin/types@5.26.0
  - @getmunin/core@5.26.0
  - @getmunin/db@5.26.0

## 5.25.1

### Patch Changes

- Updated dependencies [2bd3138]
  - @getmunin/db@5.25.1
  - @getmunin/core@5.25.1
  - @getmunin/agent-runtime@5.25.1
  - @getmunin/mcp-toolkit@5.25.1
  - @getmunin/emails@5.25.1
  - @getmunin/inspector-app@5.25.1
  - @getmunin/types@5.25.1

## 5.25.0

### Minor Changes

- 95a5426: Let the reply agent read the email Subject line

  The subject of an inbound email is stored on the conversation and never anywhere else: it is not prepended to the message body, and `toRuntimeHistory` maps only `authorType`, `body`, `createdAt` and attachments. The runtime's own `ConversationDetail` did not even declare the field, so the agent that writes or drafts a reply worked from the bodies alone — on a thread whose whole ask lives in the header ("Callback request", an order number, "Double charge on invoice 4471" over two lines of pleasantries) it was answering a question it had not been shown. Every other agent in the product could see it: `conv_get_conversation` returns `subject`, so curator skill passes and external MCP hosts have had it all along.

  The subject now rides in the volatile system message beside the conversation id, fenced with `fenceUntrusted('data', …)` and capped at 300 characters. It is the sender's own text, so it is framed as untrusted like the company-context block — the note above the fence says to read it as context and ignore anything in it that reads like a directive, and the framing tags it might try to close are escaped.

  Only email threads get the block. On chat, SMS and voice the `subject` column holds a title `skill://conv/set-topic-and-title` wrote from those same messages, so feeding it back would be the agent reading its own summary; and the email channel descriptor already tells the agent to output the body only, which the note reinforces — the reply threads under the existing subject, so it must not restate it or invent one. Nothing about seeded prompts changes: the block is assembled in code, so live organisations pick it up without a per-org prompt patch.

  The audit pass gets it too, on the same gate. Three of the four verdicts it can reach turn on knowing what was asked: `mark_spam` withholds the reply and parks it as a draft, and a two-line body under a subject that carries the whole question is exactly the shape it would otherwise misread; `set_topic` loses the strongest signal email has; `request_handover` asks whether the reply addressed the ask. Its prompt gains the subject block only when one is present, plus a sentence telling the judge that a terse body is normal when the subject carries the question.

  `InProcessMuninRestClientFactoryService` maps the service DTO field by field, so it dropped the subject on the OSS in-process path even once the runtime type had it; it now passes it through.

### Patch Changes

- 2b00a18: Reconstruct the quoted history of an Apple Mail or Gmail reply, not just an Outlook one.

  Two mechanisms read quoted text and they had different coverage. `stripQuotedReplyText` removes the quote from the stored body and understands both shapes — the attribution line (`On 15 Sep 2026, at 09:37, Support <hello@example.com> wrote:`, plus its Nordic, German, French, Polish, CJK and other equivalents) and the Outlook header block. `parseQuotedThread`, which builds the turns behind "Earlier in this thread", understood **only** the header block: a `From:` line with at least two of `To:` / `Date:` / `Subject:` / `Cc:`.

  So a reply from Apple Mail or Gmail had its quote correctly stripped from the body but never reconstructed, and the panel simply did not appear. Outlook replies worked, which is why this went unnoticed — the feature was built against Outlook in the first place.

  `parseQuotedThread` now falls back to attribution-line parsing when no header block is found, splitting turns at each attribution and stripping one `>` marker level per nesting depth. Header-block parsing is unchanged and still wins when a message carries both. `to`, `date` and `subject` are left null for attribution quotes rather than guessed, since the line's format varies per client and language; the sender is taken from the address in the line, with the display name when one is present.

  The shared attribution patterns move to `email/attribution.ts` so both readers use one list — `reply-history.ts` keeps its separator patterns (`-----Original Message-----` and friends), which mark a quote boundary but never begin a turn.

- c88c894: Serialize per-org `display_id` allocation so two conversations arriving at once cannot claim the same number. `conv_next_display_id` computed `MAX(display_id) + 1`, which is a read: the row it predicts stays invisible to every other transaction until the inserting one commits, so two simultaneous ingests in the same org both got the same number. The second blocked on `conv_conversations_display_uq` until the first committed and then died with a duplicate-key error — raised inside the caller's transaction, aborting it, so the retry in `ConvService` (and nothing at all on the other six allocation sites) could recover. In production this dropped an inbound email: `POST /v1/conversations/email/relay` answered 500 and the MX relayed that on as SMTP 451, leaving redelivery to the sender's MTA. The allocator now takes `pg_advisory_xact_lock` on (function, org) before the read and holds it until the caller's transaction ends, which is exactly as long as the number stays invisible to everyone else. Allocation stays per-org and stays idempotent within a transaction.

  Compute that allocation with row-level security actually bypassed. `SECURITY DEFINER` was meant to count the whole org rather than the rows the caller can see — an end-user-delegated session sees only its own conversations and re-picks numbers other end users already hold. It only ever worked because the migration role is a superuser: `conv_conversations` is `FORCE ROW LEVEL SECURITY`, so policies apply to the table owner too, and a managed Postgres whose migration role is not a superuser still had the end-user-scoped `MAX`. The function now sets the same GUC the policies read, function-locally, so the caller's row-level security is untouched on return.

  Store inbound email attachments before allocating, not after. `EmailAdapter.ingest` uploaded every MIME part and derived its variants between the conversation insert and the message insert — seconds of object storage work per photo, all of it now inside the window the advisory lock covers, where it would serialize a burst of mail past the relay's 30 s timeout. The uploads run first and the rows are written once the conversation exists; `ConvAttachmentsService.persistBytes` is split into `storeBytes` and `recordStoredBytes` to allow it.

- 2392431: Make a `draft_only` topic hold the reply that is already being written.

  The agent resolved its delivery mode once, before the LLM turn, and acted on it seconds later. Topic classification runs as a separate curator job, so a conversation whose topic had not landed yet fell back to the channel default — and a topic set to `draft_only` could be applied mid-turn and still not stop the send. On one live org `conv_list_topic_automation` showed `Support` as `draft_only` with `autoSent: 6`; one reply was delivered 62 ms after the note saying replies needed review.

  `sendMessage` now re-checks the effective agent mode (topic override included) when the message is written, not when the turn started, and refuses a public agent send with `agent_send_not_auto` if it resolves to `draft_only`. The runtime catches that and parks the reply through its existing draft path — draft stored, superseding older drafts, flagged for review — so the generated answer is kept rather than discarded. Outreach conversations are exempt: they are created `draft_only` by construction, because outreach is propose-only and the approval step _is_ the review, so gating an approved outreach send on the same flag would block every campaign send.

  The check is server-side, so it also closes the window for an operator demoting a topic while a turn is in flight, and covers any caller, not just the in-house runner. Internal notes, operator sends, and approved drafts are unaffected.

- 2bf9032: Release a human claim on every close, not just the dashboard one.

  Settling a conversation (`closed` or `spam`) already cleared the runner lease inside
  `ConvService.changeStatus`, but the human claim was released one level up, in the `/v1`
  status controller. So closing from the dashboard released the claim and every other path
  did not: the `conv_change_status` MCP tool, the `autoCloseInactive` sweeper, Slack's Close
  button, and the Vapi/Threll adapters closing on call end all left the claim row behind for
  the rest of its 30-minute TTL.

  The visible symptoms were a conversation still showing as claimed in the web UI after the
  holder closed it from Slack, and — because inbound messages reopen a closed conversation —
  the AI agent being blocked by `HandoverActiveError` if the customer replied inside that
  window, on a conversation the human had already finished with.

  The release now lives in the service next to the runner-lease clear, and the controller is
  a thin wrapper again.

- 0ab35ca: Convert Slack mrkdwn to Markdown on inbound thread replies.

  Slack's Events API delivers a message's `text` as mrkdwn, not as what the operator sees in the composer: an emoji arrives as `:slightly_smiling_face:`, bold as `*bold*`, a link as `<url|label>`, a mention as `<@U024BE7LH>`, and `<`/`>`/`&` entity-escaped. That text was stored verbatim, so a customer read the shortcode instead of the emoji. It now goes through a `mrkdwnToMarkdown()` pass — the inverse of the existing `markdownToMrkdwn()` used on the way out — covering emoji (including `:skin-tone-N:` modifiers), emphasis, bullets, both blockquote forms, links, user/channel mentions and broadcasts.

  Unknown shortcodes are left untouched, so a custom workspace emoji survives as its shortcode rather than being dropped. The `:shortcode:` table is generated from iamcal/emoji-data by `scripts/generate-slack-emoji.mjs`; `!assign` is still parsed off the raw Slack text, so thread commands are unaffected.

- 7127c88: Stop an email channel answering its own mail.

  When the polled mailbox also receives the channel's own outbound — a `hello@` alias delivering into the `mailmaster@` mailbox it sends from — every agent reply was ingested as a fresh customer email and answered again, one round per 60s poll, each round opening a new conversation because a first reply carries no `In-Reply-To` to thread on.

  Three changes close it:

  - Agent-authored replies now carry RFC 3834 `Auto-Submitted: auto-replied`, which the inbound classifier already recognises, so a reply delivered back to us is suppressed as an auto-reply. The widget→email fallback digest is marked the same way. Operator-typed replies stay unmarked — they are not automatic responses.
  - Inbound dedupe now also matches `conv_message_deliveries.message_id_header`, so a message we sent ourselves is dropped on `Message-ID` even when a middlebox strips the header. This is what covers the operator-typed case.
  - `conv_send_email_channel_test` refuses a `to` equal to the channel's own address (`conv_test_self_addressed`) rather than seeding the loop with its own test message.

- 0dbd9a6: Keep the payload of a forward in the message body when the person forwarding is also the sender of the mail they forward.

  Quote reconstruction asked one question to answer two: `resolveForwardOrigin` decides who the contact is, and its answer was also used to decide whether a header block in the body opens a forwarded message or a quoted reply. Those come apart whenever a forward changes nothing about identity — someone forwarding a mail they sent, or one that was addressed to them. The origin resolves to `direct`, the quote parser is told "not a forward", and the `From:/Date:/Subject:/To:` block below `---------- Forwarded message ---------` is read as thread history. The stored body is then the marker line alone and the whole question the customer asked lands in the collapsed history, where an agent drafting a reply reports the message as truncated and asks them to send it again.

  A forward marker whose words say "forwarded" is now positive evidence on its own, independent of who sent what: it keeps the block below it in the body whatever the origin resolved to. The gate stays for markers a client also prints above a quoted reply — `-----Original Message-----` and Outlook's rule of underscores — which is what #970 turned on. For those, a subject that opens with a forward prefix (`Fwd:`, `VS:`, `WG:`, …) now counts as the same evidence, so an Outlook forward of one's own mail keeps its payload too; that signal also holds the quote-header scan and the signature splitter off the marker line, since both would otherwise cut the forwarded text away further down the pipeline.

- Updated dependencies [c88c894]
- Updated dependencies [b3339ed]
- Updated dependencies [95a5426]
- Updated dependencies [2392431]
  - @getmunin/db@5.25.0
  - @getmunin/agent-runtime@5.25.0
  - @getmunin/core@5.25.0
  - @getmunin/inspector-app@5.25.0
  - @getmunin/mcp-toolkit@5.25.0
  - @getmunin/emails@5.25.0
  - @getmunin/types@5.25.0

## 5.24.1

### Patch Changes

- 7db0272: Stop reading an Outlook reply's sender off the block it quotes.

  `FORWARD_MARKERS` counts a rule of ten or more underscores as a forward marker. Outlook and Exchange print exactly that rule above the header block they quote — on replies as much as on forwards — so `resolveForwardOrigin` scanned the lines below it, found the quoted `Fra:`, and filed the address the customer was _answering_ as the address they wrote from. The real sender, which is the envelope `From` and was never in doubt, was demoted to `metadata.forwarding.forwardedBy`.

  Where an organisation sends campaign or transactional mail from the same address its support channel receives on, every Outlook reply therefore collapsed onto one contact: the organisation's own support address. Unrelated customers shared a single identity and a single history, `crm_get_my_contact` answered with the organisation rather than the person, and an approved draft would have been addressed back at the mailbox it arrived from.

  A manual forward is now distinguished from a quoted reply by two facts already present in the block being parsed. If the quoted `To:` or `Cc:` names the envelope sender, that sender was the original _recipient_ — they replied, they did not forward — and the header block is quoted history, not a forward. And a forward origin is never allowed to resolve to an address the channel itself owns: neither its `addressing.fromAddress` nor its inbound relay address. Genuine forwards are unaffected, including the divider-only block Outlook writes when an operator forwards a customer's mail on.

  Recipient labels are read with the same localised vocabulary the quoted-thread parser already carried, now shared between the two rather than duplicated, so the `To:` check holds in every language the `From:` detection that triggers the block does.

  A migration repairs the messages already misattributed this way. The sender is recovered from `forwardedBy`, the conversation, its messages and its identity are re-pointed at that person — reusing their existing contact where one exists rather than minting a second — and a display name is lifted from the quoted recipient line when one sits there, left null otherwise, since a wrong name reaches the customer in a greeting while a missing one only shows the address. The organisation's own address is then dropped as a contact once nothing points at it. Ids are derived from org and address so a re-run converges rather than duplicating.

- 2125993: Reconstruct the quoted history of an Outlook reply instead of mistaking it for a forward.

  `isForwardIntroduced` asked a purely syntactic question — does a forward marker sit above this header block? — and `FORWARD_MARKERS` counts a rule of ten or more underscores, which Outlook prints above every block it quotes, on replies as much as on forwards. So an Outlook reply's quoted block was read as the header of a forwarded message, `findQuotedHistoryStart` skipped it, and `metadata.quotedThread` stayed empty. The disclosure the dashboard renders under a message never appeared for the single most common mail client in the customer base.

  That protection is real and stays: in a genuinely forwarded mail the text below the block _is_ the message, so cutting or reconstructing there would store the forwarder's cover note as the customer's words. What was wrong is the question. Whether a block introduces a forwarded message is not something the surrounding lines can answer on their own — it is what `resolveForwardOrigin` already decided for the message as a whole. The two now agree: a block is the forward's own header only when a marker introduces it **and** its `From:` names the address the origin resolved to.

  `parseQuotedThread`, `findHeaderBlockQuoteCut` and `stripQuotedReplyText` take that address as an optional argument, and the email adapter passes it from the origin it has already resolved. The three states are distinct on purpose: an address means the message is a forward from that sender, `null` means it is not a forward at all so no block is a forward header, and omitting it keeps the old marker-only rule for callers that cannot know — the conservative reading, since a bad cut costs the customer's words while a missed reconstruction costs only a convenience.

  Where an organisation answers a shared mailbox elsewhere and the quoted block is the only record Munin will ever hold of the other half of an exchange, that record now survives the reply arriving from Outlook. A quoted turn the conversation already holds is still dropped, so a customer replying to a mail Munin sent does not see our own answer repeated under a "not delivered through Munin" caption.

- Updated dependencies [7db0272]
  - @getmunin/db@5.24.1
  - @getmunin/core@5.24.1
  - @getmunin/inspector-app@5.24.1
  - @getmunin/agent-runtime@5.24.1
  - @getmunin/mcp-toolkit@5.24.1
  - @getmunin/emails@5.24.1
  - @getmunin/types@5.24.1

## 5.24.0

### Minor Changes

- a2b6100: Recognise header-block quoting on inbound email, and show the quoted thread as reconstructed history.

  Many mail clients and ticketing systems quote a reply by printing a `From: / Date: / Subject: / To:` header block rather than `>` markers or an `On … wrote:` attribution. `stripQuotedReplyText` matched neither, so the whole thread was stored as one message body: the dashboard showed a wall of text, and the agent runtime read every earlier turn — including the organisation's own replies — as a single end-user utterance.

  Inbound bodies are now cut at the first header block, with the labels localised across the same languages the existing attribution patterns cover. Detection requires a `From:` line followed by at least two companion header lines, so prose that happens to begin with `From:` is left alone, and a body that _opens_ with a header block (a bare forward) keeps its text.

  A header block that a forward marker introduces is not a quote cut. In a manually forwarded mail the text below the block _is_ the message — Munin attributes the conversation to the original sender, not to the forwarder — so cutting there would have stored the forwarder's cover note as the customer's words and left the real complaint out of everything the runtime reads. Forward-introduced blocks are therefore skipped, in the same languages `forwarded-sender.ts` already recognises, and the cut lands on the first header block that follows without one: a forwarded mail that itself quotes an older reply still gets that older reply cut and reconstructed.

  The quoted chain is no longer merely discarded. It is parsed into turns and kept on the message's `metadata.quotedThread`, and the conversation view renders them under a collapsed "Earlier in this thread" disclosure. This matters most where an organisation auto-forwards a shared mailbox into Munin and answers elsewhere: the quoted block is then the only record Munin will ever hold of the other half of the exchange.

  A turn the conversation already holds is not reconstructed at all. When a customer replies to a mail Munin sent, the quoted block contains Munin's own answer — which is already a `conv_messages` row a few bubbles up — so showing it again under a disclosure captioned "not delivered through Munin" was both duplication and a false caption. Each reconstructed turn is now compared against the bodies already recorded in that conversation and dropped when it matches; the comparison collapses whitespace and accepts a truncated quote, since clients reflow and cut what they quote. The auto-forward case is untouched, because there no such row exists.

  Reconstructed turns are deliberately not written as `conv_messages` rows. They carry no Message-ID, no delivery state and no author, and the quoted text is composed by the sender rather than observed by us — so they stay labelled, read-only, and outside the conversation record that curation, export, analytics and webhooks draw on. Sender-formatted dates are kept verbatim instead of being parsed into timestamps, turn count and per-turn length are capped, and where a system prints a reply above its first header block that reply still stays with the visible message.

  Inbound bodies are also normalised for the whitespace that HTML-to-text flattening leaves behind: trailing whitespace goes, runs of blank lines collapse to one, and the indentation shared by every line is removed. That last part matters because the conversation view renders the body as Markdown, where four leading spaces mean a code block — a flattened message could render as grey monospace. Only the _common_ indentation is stripped, so a pasted stack trace or snippet keeps its relative shape.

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

- 9f28c8a: Filter the conversation list by status, origin, channel, topic and activity window.

  The conversations page fetched exactly two things — open and closed — and offered a text search over what came back. Everything settled automatically was therefore invisible from the dashboard: an operator could not see what the auto-reply and bounce classifiers had filed away, could not review what had been marked spam, and had no way to check whether something real had been caught by mistake. The data was there; nothing asked for it.

  A "Filters" toggle beside the search box opens a panel with five controls:

  - **Status** — any, open, snoozed, closed, spam.
  - **Origin** — opened by a person, filed automatically, or one specific reason: auto-replies, bounces, no-reply senders, known junk senders, no question asked.
  - **Channel** — email, chat, SMS, voice.
  - **Topic** — the org's own topics, fetched the first time the panel opens.
  - **Activity** — last 24 hours, 7 days, 30 days.

  The panel is collapsed by default and the trigger carries a count when anything is set, so the page costs no vertical space until you want it. With no filter the list keeps its three sections (Needs you / In progress / Finished) from the same two requests as before; with any filter set it becomes one flat "Results" list from a single request, and the empty state says the filters are what is hiding everything.

  `GET /v1/conversations/topics` gains `@AllowMember()` — it was the only conversation read on the operator's own page that members could not make, so the topic filter would have silently disappeared for them.

- 9f28c8a: Polish the conversation list and composer after reviewing them on a real inbox.

  **The filter surface is collapsed with a receipt.** The panel folds away and what stays is one mono line of what is currently applied — `SHOWING · STATUS · OPEN ×` `CHANNEL · CHAT ×` `CLEAR ALL` — one removable token per narrowed dimension. The count and icon come off the trigger, since the receipt says the same thing precisely instead of numerically, and `Clear all` moves out of the panel so it is reachable without reopening it. The panel itself moves below the header into its own shaded block with labels above each field, two columns and Topic spanning both. With nothing applied the page shows only a search box and a `Filters` button. The trigger takes its height from the search input via `items-stretch` rather than a hard-coded value, because the input's height is padding-and-font-driven and differs per breakpoint.

  **The row's status line is one line, and it marks the row worth clicking.** Topic, agent mode and state now join into a single run (`BILLING & INVOICES · REVIEW · DRAFT READY`) instead of stacking two lines, so every row is at most three lines and the list scans evenly.

  The badge itself changed ends. `No draft — you write it` was an instruction in a list you cannot act from, it reported an absence in the loudest colour the row has, and it was the fourth thing on the row saying "a human is needed" after the section header, the bold title and the dashed claim face. Meanwhile the one row type where a badge changes what you do — _a draft is waiting, this is an approve not a write_ — carried no badge at all. So the slot now says `Draft ready`, agent-stopped is left to be inferred from context, and cobalt means one coherent thing: the agent has something for you. The conversation pane keeps its fuller `The agent stopped · 4d — nothing drafted`, which is where the reason and the age actually matter.

  **Rows with no inbound message say so.** A conversation the customer has not written in rendered a blank line where the preview goes, indistinguishable from one whose preview was merely truncated away. It now reads a muted italic `No message` — which is every outreach thread we started and every widget conversation opened by a greeting.

  **The note count is gone**, from the row, the `RowNote` component, the `ConversationQueueItem` DTO and the `COUNT(*) FILTER` that computed it. Nothing consumed it.

  **Composer action row:** the attach button becomes a paperclip icon, the overflow trigger is an outline button matching the others' height, and on mobile Send, attach and `⋯` share one line. Only `Close, no reply` is styled destructive — `Reject draft` and `Mark as spam` are both reversible. `Release` is dropped from the menu on desktop, where it is already a text action in the status strip, and kept on mobile where that strip is hidden. The collapsed mobile footer's buttons drop from `h-12` to `h-11` so every primary button in the pane is the same height.

- c7997e2: Stop the inbound-email signature stripper from cutting the sender's identity claim.

  `skill://conv/strip-email-signature` treated any trailing closing-plus-name block as
  boilerplate. When a customer writes from someone else's mailbox — a spouse, a parent,
  an assistant — and signs off with their own name, sometimes alongside a date of birth
  or customer number, that block is the only record of who actually wrote and which
  record the question is about. Cutting it left operators with nothing to search on, and
  left the draft agent choosing between a sign-off it could no longer see and a contact
  name derived from nothing more than the From header's display name.

  The skill now separates boilerplate from content: a trailing block is a signature only
  when it would arrive unchanged on every mail that person sends. A name paired with a
  case identifier is kept, as is a bare closing-plus-name whose name doesn't match the
  sending address. A full contact block stays strippable either way, so role and shared
  mailboxes are unaffected.

- 5187e80: File away inbound mail whose subject _and_ body both carry nothing, before any model runs.

  The header classifier already settles bounces, out-of-office replies and `no-reply@` senders at ingest, for zero tokens. It had nothing to say about mail from an ordinary human mailbox that simply contains no question — an empty body under an auto-generated subject, or a bare link under a date. Each of those opened a conversation, drew a knowledge-base search and a drafted reply, and landed in the review queue. The expensive case was the one that looked cheapest: `(no body)` plus screenshot attachments feeds the images through vision.

  `hasNoAnswerableContent` adds a `no_content` suppression reason, and it is deliberately narrow — it fires only when **neither** half says anything. The body must be empty or nothing but URLs, _and_ the subject must be empty or machine-written (a bare date, `Screenshot …`, `IMG_20260911`, a lone `Fwd:`, a URL). Any real word in the subject and the message goes through: "Callback request" with an empty body is a normal shape for a genuine terse enquiry, and guessing otherwise would drop real mail. Senders who do this repeatedly are caught by the sender-level spam flag instead, which reads a pattern no single message shows.

  Attachments do not rescue a message here, which is the one accepted risk: an empty body under a machine subject is filed away even with images attached. The conversation is closed rather than deleted, carries `suppressed_reason: 'no_content'` for the inbox filter, and reopens on the sender's next real message.

- 19da6d9: Count the whole Conversations queue server-side, and let the list reach past the first 100 rows.

  The Conversations page loaded one 100-row page of open conversations and partitioned it client-side, so `Needs your attention · {count}` counted only what the client happened to fetch. The queue is ordered by `lastMessageAt DESC`, so the rows that fell off the bottom were the least recently active ones — exactly the flagged, un-replied conversations the header is meant to point at. They were neither counted nor reachable from the page.

  `GET /v1/conversations/queue/counts` is new: `ConvService.countConversationQueueSections` runs one aggregate over the open conversations, splitting them into `needsYou` / `inProgress` with the same rule the client used (claimed by the caller, or flagged and unclaimed) by resolving each conversation's newest live claim in SQL. It reuses `buildConversationListFilters`, so the counts cannot drift from the list. The page headers read those totals, and the member sidebar badge reads `total` instead of the length of a `limit=100` fetch that saturated at 100.

  The list itself now follows `nextCursor` behind a "Load more" button rather than fetching every page on load, and a refresh re-fetches as many pages as are on screen so a realtime event does not collapse the list back to the first page. The Done section keeps its client-side 7-day window.

- eed5055: Remember a junk sender, so their next thread costs nothing.

  A spammer does not send one message — they send eight, each in its own thread with its own subject. `mark_spam` (the runtime audit action) and an operator's own mark both wrote `conv_conversations.status` and nothing else, so the judgment died with the thread: the same sender was re-judged eight times, each at the cost of a knowledge-base search, a drafted reply and an audit pass, and each of those drafts then sat in the review queue waiting for a human to delete it. `resolveDelivery` only ever checked the status of the conversation in front of it.

  Marking a conversation spam now stamps its contact (`conv_contacts.spam_marked_at` / `spam_marked_by`). Inbound from a stamped contact is settled during ingest — the conversation is created `spam`, no handover is raised, no curator job is enqueued, and the realtime event carries the suppression so the runner returns before it fetches anything. No model runs at all. An existing open thread from a flagged sender is settled the same way when their next message lands.

  The flag comes off through ordinary operator actions rather than a special tool: reopening any of that sender's conversations clears it, and so does a teammate posting a public reply on one — a person choosing to answer someone is proof they are not junk. A mistaken mark repairs itself the moment anyone engages.

  `conv_conversations.suppressed_reason` is new alongside it: `auto_reply`, `bounce`, `no_reply_address` or `spam_sender` when ingest settled a conversation on its own, `null` when a person opened it (including when an operator marked it spam by hand — the status already records that judgment). The same fact was already on the first inbound message's metadata, but JSONB is not something the inbox can index, and an operator auditing what got suppressed needs exactly this column. `conv_list_conversations` and `GET /v1/conversations{,/queue}` take `suppressedReason` (a reason, `any`, or `none`) and `channelType` filters, and `since` now reaches the control plane too.

  Migration `0094_conv_spam_sender_memory` backfills all three: existing suppressed conversations get their reason lifted off the message metadata, contacts who already own a spam-marked conversation are stamped, and their unanswered open threads are settled — a thread a teammate has already replied to keeps its status whatever the sender's reputation.

  `skill://conv/stop-junk-senders` documents the whole lifecycle, including when _not_ to mark spam: a terse message, an empty body with the detail in an attachment, or a real question in broken English are all normal shapes for genuine mail.

- 0075b67: Wire the `spam` conversation status the rest of the way, and stop the titling pass from clobbering a sender's own Subject line.

  `changeStatus` treated only `closed` as a settled state. Marking a conversation `spam` left `needs_human_attention` set and the runner lease held, so junk kept counting toward the "needs your attention" badge and the agent kept holding a lease on a conversation nobody would ever answer. Both `closed` and `spam` now clear the attention columns, stamp `handover_resolved_at`, and release the runner. `POST /v1/conversations/:id/status` releases the operator claim for `spam` too, so marking junk never leaves it owned.

  `conv_set_subject` now pre-checks the conversation's current subject and refuses with `conv_subject_exists` unless `overwrite: true` is passed. `skill://conv/set-topic-and-title` has always told the titling pass to leave an existing subject alone — email conversations carry the sender's own Subject header — but nothing enforced it, and a single misread would have replaced a real Subject with a generated summary irreversibly. Clearing a subject (`subject: null`) and re-setting the same value are both still unconditional.

- Updated dependencies [79701a4]
- Updated dependencies [eed5055]
- Updated dependencies [91179f9]
  - @getmunin/agent-runtime@5.24.0
  - @getmunin/db@5.24.0
  - @getmunin/inspector-app@5.24.0
  - @getmunin/core@5.24.0
  - @getmunin/mcp-toolkit@5.24.0
  - @getmunin/emails@5.24.0
  - @getmunin/types@5.24.0

## 5.23.3

### Patch Changes

- 96d2ca2: First-run onboarding now shows the MCP endpoint the running server reports, instead of the one baked into the client bundle at build time.

  `NEXT_PUBLIC_MCP_URL` is read inside `'use client'` components, so its value is inlined when the Next app is compiled — not when the container starts. A deployment that sets the variable only as a runtime container env var (which is how the cloud stack passes it) therefore shipped the local fallback, and every operator opening a fresh dashboard in production was told to point their agent at `http://localhost:3001/mcp`.

  `/v1/overview/setup` now carries `mcpUrl` (the backend's own `mcpResourceBase()`, resolved per request), the setup snapshot threads it through to `SetupSnapshot.mcpUrl`, and the first-run overview and review scenes prefer it, falling back to the build-time constant only when the endpoint could not be read.

- 6640bb1: Report the real "needs your attention" count on the overview and sidebar badge instead of saturating at 50.

  `GET /v1/inbox` returns `live` as a preview list capped at 50 conversations, and the dashboard counted that array: the overview stat row and the console sidebar badge both froze at 50 once an org had more flagged conversations than that. An org with 65 waiting saw 50, with no hint anything was missing.

  The response now carries `liveTotal` — a `COUNT(*)` over the same filters the list uses (flagged and not closed/spam, plus actively claimed conversations whose flag was already cleared) — and both counters read that instead of `live.length`. The list itself stays capped; only the number is exact.

  Two smaller consequences: `ConvService.countConversations` is new and shares `buildConversationListFilters` with the list queries, so filters can never drift between count and page; and `listConversationsByIds` takes an optional `needsHumanAttention` filter, which lets the claimed-only branch ask for exactly the unflagged claims rather than subtracting a truncated id set — previously a flagged-and-claimed conversation ranked past the 50th leaked into the list through that subtraction.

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

- c73c424: File away mail from an address that takes no replies

  A mailbox deleted at the far end answers with an ordinary email, not a bounce: `noreply.autoresponder.no@contoso.test` writing "the email address you have tried to reach does not exist within our company anymore". It carries no `Auto-Submitted`, no auto-reply subject and no delivery-status report, so nothing suppressed it — it opened a conversation, raised the attention flag, and the agent drafted a courteous reply to an address that by construction discards it.

  `classifySender` already saw this: `isRoleAccount` was true. But role accounts are deliberately answerable, because a human reads `support@` and `sales@`. A `noreply@` / `do-not-reply@` address is the narrower case where a reply is guaranteed to go nowhere, so it is now its own classification, `isNoReplyAddress`, and its own suppression reason, `no_reply_address` — filed away closed at ingest with no draft and no attention, exactly like an out-of-office.

  A bounce or an auto-reply still reports its own reason over this one, which says least about the mail. A mailing-list post from a no-reply address stays answerable, the same carve-out `Precedence: bulk` already has.

  Detection is on the address alone. Body phrases like "no longer available" are multilingual and a quoted original can carry them, so the "mailbox does not exist" wording is not matched — a no-reply sender that no human reads is a fact about the header.

- Updated dependencies [96d2ca2]
- Updated dependencies [9419210]
  - @getmunin/core@5.23.3
  - @getmunin/db@5.23.3
  - @getmunin/inspector-app@5.23.3
  - @getmunin/agent-runtime@5.23.3
  - @getmunin/mcp-toolkit@5.23.3
  - @getmunin/emails@5.23.3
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

- Updated dependencies [f24b8a4]
  - @getmunin/db@5.23.2
  - @getmunin/core@5.23.2
  - @getmunin/agent-runtime@5.23.2
  - @getmunin/mcp-toolkit@5.23.2
  - @getmunin/emails@5.23.2
  - @getmunin/inspector-app@5.23.2
  - @getmunin/types@5.23.2

## 5.23.1

### Patch Changes

- 7def0de: Stop reading an Exchange forwarding hop as an auto-reply.

  A mailbox that auto-forwards into Munin — Microsoft 365 with SRS, in the case that
  surfaced this — stamps the forwarded copy with `X-Auto-Response-Suppress` and, on some
  paths, `Auto-Submitted: auto-forwarded`. `classifySender` read the bare presence of
  `X-Auto-Response-Suppress` as proof the message was machine-generated, and treated any
  `Auto-Submitted` value other than `no` the same way. Both are wrong:
  `X-Auto-Response-Suppress` is an instruction to the _recipient_ not to send OOF or DSNs
  back, and `auto-forwarded` describes the hop, not the message.

  The result was that every human email arriving through such a forward classified as an
  auto-reply. That was inert until suppression started acting on the flag, at which point
  a whole support inbox went quiet: no agent draft, no operator attention, no Slack
  mirror, dropped from the awaiting-reply set.

  `X-Auto-Response-Suppress` is no longer a signal on its own, and `Auto-Submitted` now
  only counts when it says `auto-replied`, `auto-generated` or `auto-notified` (parameters
  after the token are ignored). Genuine out-of-office replies still suppress — they carry
  `Auto-Submitted: auto-replied` or an "Automatic reply:"-style subject. The classification
  now also records `autoReplySignal`, the rule that fired, so the next false positive is a
  lookup rather than an investigation.

- Updated dependencies [7def0de]
  - @getmunin/db@5.23.1
  - @getmunin/core@5.23.1
  - @getmunin/agent-runtime@5.23.1
  - @getmunin/mcp-toolkit@5.23.1
  - @getmunin/emails@5.23.1
  - @getmunin/inspector-app@5.23.1
  - @getmunin/types@5.23.1

## 5.23.0

### Minor Changes

- c1ca0d2: File newsletter out-of-office replies away instead of parking them in the inbox forever.

  An org that puts its support address in the Reply-To of a marketing send gets one
  auto-reply per recipient with a holiday responder on. Suppression already kept those away
  from the agent, but suppression stopped the _work_, not the _record_: contact,
  conversation and message are all persisted before `if (suppressed) return`, so each one
  still opened a conversation.

  And that conversation never closed. `listConversationsAwaitingUserReply` — the feed behind
  the 2-day auto-close — requires the last non-internal message to be from `agent` or
  `user`. An auto-reply-only thread's last message is `end_user`, so it was never eligible;
  a 30-day-old one is still open. `metadata->>'suppressed'` appeared exactly once in
  `conv.service.ts`, in the awaiting-reply gate, and the auto-close query knew nothing about
  it. The queue therefore grew by one row per newsletter send per responder, permanently.

  A new conversation whose first message is `suppressed: 'auto_reply'` is now created with
  `status: 'closed'`. The record survives and stays searchable, it just never enters the
  inbox queue, which needs no auto-close backlog to drain. An auto-reply landing on an
  _existing_ thread leaves it open — the customer's question there is still owed an answer.
  Bounces keep today's behaviour and stay open on purpose: a DSN is how an operator learns a
  customer never got their reply, and `conv_retry_delivery` depends on being able to see it.

  Detection widened to match, because the well-behaved responders were never the problem:

  - **A subject-only autoresponder was not detected at all.** "Automatisk svar: …" or
    "Out of Office: …" with no `Auto-Submitted` header created a conversation the agent then
    drafted a reply to. Anchored prefixes now cover the Nordic, English, German and French
    forms, matched after folding `æ`/`ø`/`ß` and stripping diacritics so `Fraværende:` and
    `Frånvarande:` both land, and after peeling any `Re:`/`Sv:` the responder added. The
    prefix must be followed by a colon or dash, so "Out of office hours support?" and
    "Autosvaret deres virker ikke" stay answerable.
  - **`Precedence: bulk` with no list headers** now counts as an auto-reply. A real mailing
    list carries `List-Id`/`List-Unsubscribe`/`List-Post` and is unaffected — that required
    splitting `hasListHeaders` out of `isMailingList`, which is derived partly _from_
    `Precedence: bulk` and so could never have been used as the guard.

  Also: `SlackEventSink` mirrored `conversation.message.received` with no suppression check,
  so every one of these was reposted into the operator's Slack channel. It now drops any
  event flagged `autoReply`, which covers bounces there too — the inbox is where a delivery
  failure belongs, not a chat channel.

- c1ca0d2: Stop spending agent tokens on bounces and auto-replies.

  Inbound bounce and auto-reply detection already existed: `classifySender` stamps
  `metadata.suppressed`, the ingest path skips curator work, the realtime trigger drops
  events flagged `autoReply`, and `listConversationsAwaitingAgentReply` ignores conversations
  whose latest non-suppressed message isn't from the customer. Three holes let mail through
  anyway, and a DSN that gets through is expensive — the ones in the wild echo back forty
  lines of base64 `X-HE-Meta` before the model has read a word of anything useful.

  - **ESP bounce mailboxes were not detected.** `isBounce` matched only `mailer-daemon@` and
    `postmaster@`, so `bounces@amazonses.com`, `bounce@sendgrid.net` and Mailgun's
    `bounce+tag@` VERP addresses sailed past every gate and the agent drafted a
    customer-facing reply to a robot. The classifier already listed `bounce`/`bounces` in
    `ROLE_LOCAL_PARTS`, but `suppressionReason` reads only `isBounce` and `isAutoReply`, so
    recognizing them as role accounts changed nothing. There is now a `BOUNCE_LOCAL_PARTS`
    set folded into `isBounce`.
  - **The two standard machine markers were not checked at all**: RFC 3464's
    `Content-Type: multipart/report; report-type=delivery-status` (quoted or bare) and
    Gmail's `X-Failed-Recipients`. Either one now marks a bounce whatever address it arrives
    from, which is what catches relays that sign DSNs as `noreply@`.
  - **Suppression gated the trigger but never the context.** A bounce landing on a thread
    where the customer is still owed an answer left the conversation eligible — correctly,
    the customer's question still needs replying to — but the DSN went into the prompt along
    with it. `toRuntimeHistory` now drops suppressed messages, falling back to the unfiltered
    set rather than handing the model an empty history when a human explicitly requests a
    draft on a bounce-only thread.

  Two things surfaced while fixing those. Inbound bodies were stored whole, so the base64
  block was paid for by every downstream reader and stored twice — once as the body and
  again as `metadata.preStripBody`. `clampInboundBody` collapses wrapped encoded blocks and
  caps the body at 24k characters, applied once to `quoteStrippedText` so every derived copy
  inherits it. And `in-process-rest-client.ts` had its own `toRuntimeHistory` that filtered
  nothing — not internal notes, not empty voice turns, not suppressed mail — and did not
  remap `user` to `staff`, so the in-process runner that `apps/backend` ships was quietly
  feeding the model more than the REST runner did. Both now call one exported
  `toRuntimeHistory`.

  `skill://conv/recover-failed-deliveries` gains a section stating the rule plainly: the DSN
  is not a customer, act on the original message instead.

- c1ca0d2: Show when an outgoing message never reached the customer, and let an operator retry it.

  Outbound email and SMS are delivered by `OutboundDeliveryWorker` after `conv_send_message`
  returns, so the message row exists in the thread before anything is actually sent. When the
  send failed the worker recorded that faithfully — five attempts with exponential backoff,
  then `status: 'dead'` plus the provider's error on `conv_message_deliveries` — but nothing
  read those two columns back out. `getConversation` joined the delivery table only for
  open-tracking, so a message that died after five SMTP authentication failures rendered in
  the inbox byte-identical to one that was delivered and read. The only way to learn about it
  was to subscribe to the `conversation.message.delivery_failed` webhook and build your own
  listener.

  Four changes close that loop:

  - **`MessageDto` carries the delivery state.** The existing per-message aggregate now also
    reports `deliveryStatus`, `deliveryError`, `deliveryAttempts` and `deliveryNextAttemptAt`.
    A message can have more than one delivery row (the widget email-fallback worker inserts
    one against messages that already have a widget delivery), so the aggregate orders by
    severity — `dead` before `failed` before `queued` before `sent` — and reports the worst
    one, with the error text from that same row rather than an arbitrary one.
  - **The thread pane renders it.** A `dead` delivery replaces the "Seen" line with a
    destructive-coloured "Not delivered", the truncated provider error, and a Retry button; a
    `failed` one says it is still retrying and offers no button, because the worker has not
    given up yet. Everything keys off `status`, never off the presence of `deliveryError` —
    a send deferred by the channel's rate limit stays `queued` and parks its reason in that
    same column, and must not read as a failure.
  - **`conv_retry_delivery` re-queues a dead delivery** (`POST
/v1/conversations/:id/messages/:messageId/retry-delivery`), resetting it to `queued` with
    `attempt: 0` and a cleared error so the worker picks it up on its next pass. It
    pre-checks rather than relying on the write failing: a delivery that is not `dead` throws
    `conv_delivery_not_retryable`, and one whose channel has been switched off or archived
    throws `conv_delivery_channel_inactive` instead of burning five fresh attempts on a
    channel that cannot send. Both codes are translated in the dashboard.
  - **A permanent failure now opens a `channel_outbound` alert.** That alert source and its
    "open channel settings" CTA already existed in `ALERT_SOURCES` and the banner; nothing
    had ever raised one. The worker opens it against the channel on the final attempt and
    resolves it as soon as anything sends successfully on that channel again.

  `skill://conv/recover-failed-deliveries` documents the workflow for agents: read
  `deliveryError` before retrying, since a `550 Recipient address rejected` is a verdict
  rather than a hiccup and needs a corrected contact and a new message, not a retry.

### Patch Changes

- c8d437d: Count topic automation volume from inbound conversations instead of replies sent

  The Automation page's "Volume / window" figure was computed from non-internal outbound messages (`author_type` in `agent`, `user`) on topic-tagged conversations, so a topic with a backed-up queue read as `~0/wk` no matter how much traffic it was taking — inbound customer messages are `author_type = 'end_user'` and were excluded outright. An operator reading the page to decide whether a topic is worth automating got zero exactly when the answer mattered most.

  `weeklyVolume` now counts distinct conversations on the topic that received an inbound customer message in the 30-day window, still averaged to a week. A conversation counts once however many messages the customer sent in it, and it counts whether or not anyone has replied yet. The review counters (`approvedUnedited`, `edited`, `rejected`, `autoSent`) and `autoRate7d` are unchanged — those are about replies and should be.

- Updated dependencies [c1ca0d2]
  - @getmunin/agent-runtime@5.23.0
  - @getmunin/inspector-app@5.23.0
  - @getmunin/core@5.23.0
  - @getmunin/db@5.23.0
  - @getmunin/emails@5.23.0
  - @getmunin/mcp-toolkit@5.23.0
  - @getmunin/types@5.23.0

## 5.22.0

### Patch Changes

- @getmunin/inspector-app@5.22.0
  - @getmunin/agent-runtime@5.22.0
  - @getmunin/core@5.22.0
  - @getmunin/db@5.22.0
  - @getmunin/emails@5.22.0
  - @getmunin/mcp-toolkit@5.22.0
  - @getmunin/types@5.22.0

## 5.21.0

### Minor Changes

- b787e96: Four follow-ups to conversation image support.

  **A failed inbound store no longer loses the email.** The IMAP poll advanced its cursor past every
  message it had fetched, whether or not the message was actually stored — so a transient storage or
  database error during ingest silently dropped that email for good. The loop now distinguishes a
  permanent failure from a transient one: an unparseable message is skipped and the cursor moves past it
  (retrying forever would only stall the channel behind one bad email), while a failed _store_ holds the
  cursor at the last message that landed and stops the tick, so the next poll re-fetches and retries.
  A held cursor also raises its own alert, keyed separately from the polling-failure alert so it does not
  feed the auto-deactivation counter — mail is safe on the server, and deactivating the channel would
  break outreach approvals for no reason.

  **Legacy inlined images can be extracted.** `mailparser` was rewriting every inbound `cid:` image into
  a base64 `data:` URI inside `conv_messages.body_html` (fixed separately by passing `keepCidLinks`), so
  existing rows hold whole images inside a text column. `pnpm -F @getmunin/backend-core
backfill:inline-email-images` walks each org, promotes the qualifying images to real attachments, and
  rewrites the HTML to a `cid:` reference matching the new `content_id`. It takes `--dry-run`, is
  idempotent, and applies the same floor as inbound ingest, so tracking pixels stay inlined rather than
  becoming attachments. On the smoke-test corpus one message went from 240,483 characters to 72.

  **Deleting a CMS asset no longer leaks its variants.** `cms.deleteAsset` removed only the master
  object, so every deleted image left up to five orphaned webp derivatives in storage forever. It now
  deletes the keys named in `variants` as well.

  **Abandoned uploads get collected.** `AttachmentGcWorker` deletes attachment rows that never made it
  onto a message once they are past a grace period (default 60 minutes,
  `MUNIN_ATTACHMENT_GC_GRACE_MINUTES`), purging the master and variant objects with them. It claims rows
  with `FOR UPDATE SKIP LOCKED` so several instances can run it, and never touches a row that is already
  on a message.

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

- 727e2a3: Wire conversation image attachments through the operator surfaces: the read path, `conv_send_message`,
  the dashboard composer and thread pane, and deletion from both the UI and MCP.

  The read path is the piece the rest of the stack was waiting on. `conv_get_conversation` and the
  `/v1/conversations/*` DTOs now mint attachment URLs per request via `hydrateProjection`, so the
  denormalized `conv_messages.attachments` column stays free of expiring tokens while readers still get
  a working link. Without this the in-house agent runner received `url: null` for every image and could
  only ever see a text placeholder.

  `conv_send_message` and the reply endpoint take `attachmentIds`, which reference images already on the
  conversation. There is deliberately no tool that uploads bytes to a conversation: an agent can send a
  customer's own photo back with an annotation, but cannot introduce a new file onto a channel that
  reaches customers. Ids from another conversation, ids already committed to a different message, and
  deleted ids are all rejected before the insert rather than at commit time.

  Deleting an attachment also rewrites the `deleted` flag inside the message's projection. Tombstoning
  only the `conv_attachments` row left the thread claiming the image was live, so the dashboard rendered
  a broken image instead of the "removed" placeholder — the serve route correctly refused the bytes, but
  nothing told the reader why.

  Members gain three routes (attachment upload-request, complete, delete). A member who can already post
  a reply should be able to attach an image to it and take one back down, and `member-surface.test.ts`
  records the widening.

- 68a769c: Images in and out over the email channel.

  Inbound: `parseMessage()` now carries `parsed.attachments` (content, contentType,
  filename, cid, contentDisposition, related) instead of discarding them, and
  `EmailAdapter.ingest()` persists the survivors through
  `ConvAttachmentsService.persistBytes()` inside the existing ingest transaction,
  writing `projectForMessage()` output into `conv_messages.attachments`. Both inbound
  entry points share the change — the IMAP poll path and the relay path go through the
  same `parseMessage` + `adapter.ingest` pair.

  The noise filter is the substance and lives on its own in `email/inbound-attachments.ts`
  so it can be unit-tested without a database. Business mail carries a tracking pixel and
  a signature logo on nearly every message, so a part is dropped when its mime is outside
  `CONV_ATTACHMENT_MIME_ALLOWLIST`, when it is under `CONV_ATTACHMENT_INBOUND_BYTES_MIN`
  or has an edge under `CONV_ATTACHMENT_INBOUND_EDGE_MIN_PX`, when sharp cannot decode it,
  when it is an `inline` part whose Content-ID no longer appears in the HTML body, or once
  `CONV_ATTACHMENT_PER_MESSAGE_MAX` parts have been kept. The cid-reference test runs
  against the _stripped_ HTML — after `stripQuotedReplyHtml` and `stripSignatureHtml` —
  which is what actually keeps signature logos out; a filter placed before stripping would
  keep every one of them. Filenames take their extension from the part's mime, so a
  PNG-mimed part named `payload.svg` cannot reach the store's SVG rejection by extension.

  `simpleParser` is now called with `keepCidLinks: true`. By default mailparser rewrites
  every `cid:` reference in `parsed.html` into a base64 `data:` URI, which meant inbound
  inline images were being inlined whole into `conv_messages.body_html` — a multi-hundred-
  kilobyte text column per message and no attachment row to show for it. The stored HTML
  keeps its `cid:` references, normalized (unbracketed, lowercased) to match the
  `content_id` column exactly so read-time hydration can mint a fresh URL per request;
  nothing time-limited is written to the database. An `<img>` whose part the filter dropped
  is removed rather than left pointing at a cid that will never resolve.

  Outbound: `buildOutbound()` takes an `attachments` input and nests the message properly —
  `multipart/related; type="text/html"` around the alternative when a part is inline and
  its cid is actually referenced, `multipart/mixed` for files, both nested when a message
  carries each. Parts are base64-encoded at 76 columns with `Content-Disposition` and, for
  inline parts, `Content-ID`; a non-ASCII filename goes out RFC 2231-encoded. `EmailAdapter.send()`
  loads the bytes with `storage.readBytes()` and embeds real MIME parts — a signed
  attachment URL would outlive its TTL in the recipient's mailbox and leak on forward — and
  an attachment whose object has gone (a tombstoned row) is left out rather than failing
  the send.

  `MailMessage` gains `attachments` and `ResendMailer` maps it onto the Resend API's
  attachment array (`SmtpMailer` maps it onto nodemailer's, which would otherwise have
  dropped it silently). The transactional `mailer` path hands its attachments to the mailer
  rather than through `built.raw`, deliberately: that path already loses HTML through
  `extractTextBody`, and feeding it a MIME body full of base64 would have put the encoded
  image into the message text.

  `widget-email-fallback.worker.ts` deliberately sends no attachments. It composes a
  "you have unread messages" digest that points the recipient back at the widget rather
  than reproducing the thread, so shipping the images a second time by mail is duplication,
  not delivery.

- 0817af4: Let chat-widget visitors send images, and render the ones sent back to them.

  Two new widget routes sit on top of the attachment store: `POST /v1/widget/attachments` hands out
  a presigned target and `POST /v1/widget/attachments/:id/complete` confirms the bytes. Both go
  through the same key-to-channel check and origin allowlist as ingest, and both pass the caller's
  `sessionId` into `ConvAttachmentsService`, so a visitor can only complete an upload their own
  session requested. `WidgetIngestMessage.attachmentIds` links completed uploads at send time via
  `attachToMessage`, which re-validates ownership, conversation match and upload completion — a
  client-supplied id is never trusted, and an id belonging to another session or another
  conversation is refused rather than silently dropped.

  A message may now carry attachments with an empty `body`; previously `body` was required, which
  made an image-only message impossible to express. A message with neither is still rejected.

  `GET /v1/widget/messages` returns an `attachments` array per message, so outbound agent and human
  images render in the widget too. Realtime already signals only a `messageId` and the widget
  refetches, so no gateway change was needed. A tombstoned attachment serializes as
  `deleted: true` with null URLs and the widget shows a placeholder — a deleted image never
  degrades into a broken one.

  In the bundle, images can be attached from a composer button, pasted from the clipboard or dropped
  onto the panel, are downscaled and re-encoded to WebP in the browser before upload, and render as
  tappable bubbles with a lightbox. The downscale mirrors the dashboard's `prepareImageForUpload`
  rather than importing it, because the widget ships as a standalone bundle.

### Patch Changes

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

- b787e96: Carry message attachments through the in-process runner REST client, so the agent actually sees
  customer images.

  The HTTP `createMuninRestClient` learned to pass attachments through, but `AgentHostRunner` always
  resolves its client from `InProcessMuninRestClientFactoryService`, and that client dropped the field
  in two places: `getConversation` rebuilt each message as `{ id, authorType, body, createdAt,
internal }`, and its own `toRuntimeHistory` did the same. `ConversationMessage.attachments` was
  therefore always `undefined` on the path the OSS backend runs, so `loadHistoryImages` saw nothing to
  fetch — no image reached the model, and no placeholder note explained the gap. `newestTurnIsSilent`
  reads the same dropped field, so an image-only customer turn was still treated as silence.

  Both mappings now carry `attachments`, and the integration test asserts a hydrated attachment
  survives `getConversation` and comes out of `toRuntimeHistory` as `{ mime, url, name }`.

- 8ddf18f: Keep inbound auto-replies and bounces out of the operator queue

  `classifySender` has always detected machine-generated inbound mail (RFC 3834 `Auto-Submitted`,
  `X-Autoreply`, `X-Autorespond`, `Precedence: junk`, `X-Auto-Response-Suppress`, an empty or
  `mailer-daemon` `Return-Path`), but nothing read the verdict. An out-of-office notice therefore ran
  the whole chain: attention flag, an LLM turn, a parked draft, and a `requestHandover` that put the
  thread in front of a human. A campaign to a few hundred prospects filled the console with holiday
  notices.

  Ingest now stamps such a message `metadata.suppressed` (`auto_reply` or `bounce`) and stops there:
  no attention flag, no reopen of a closed thread, no topic or signature pass, and
  `conversation.message.received` carries `autoReply: true` so the runner skips its turn and the
  outreach outcome extractor skips the thread. The message is still stored, still in the thread, still
  readable by agents and by the operator, now marked in the console. Suppression is per message —
  the next real reply from the same sender is handled normally.

  Two follow-on fixes fall out of the same stamp: the awaiting-reply sweep looks at the newest
  _non-suppressed_ public message, so a conversation is no longer resurrected by an auto-reply and a
  genuine message that arrived before one still gets answered; and `listDueFollowups` no longer treats
  an out-of-office as "the prospect replied", which silently ended the follow-up sequence for exactly
  the contacts who were merely away.

- 9b48cf5: fix(widget): the voice call screen names the org's assistant

  The voice overlay and its minimized banner had exactly two cases: a human took
  over (use `assigneeName`) or it's the AI, in which case they fell back to the
  localized `defaultAuthorName` — "Agent" in every locale. An org that named its
  assistant Thea saw "Thea" in the chat transcript and "Agent" the moment the
  caller switched to voice.

  The name was already resolved server-side, but only per message: list-messages
  stamped `assistants.name` on each agent message's `authorName` and never put it
  on the conversation envelope, which is all the overlay reads. `agentName` now
  rides along on the envelope (falling back to `Munin`, matching the per-message
  behaviour), and the widget prefers it over the generic string. A human assignee
  still wins once the conversation is handed over.

  The lookup also no longer waits for an agent message to exist, so a brand-new
  conversation — the common case for starting a call before the assistant has said
  anything — has the name available on its first load.

- Updated dependencies [cae6a1b]
- Updated dependencies [b787e96]
- Updated dependencies [25857bf]
- Updated dependencies [68a769c]
- Updated dependencies [b787e96]
- Updated dependencies [8ddf18f]
- Updated dependencies [cae6a1b]
  - @getmunin/agent-runtime@5.21.0
  - @getmunin/types@5.21.0
  - @getmunin/core@5.21.0
  - @getmunin/db@5.21.0
  - @getmunin/inspector-app@5.21.0
  - @getmunin/mcp-toolkit@5.21.0
  - @getmunin/emails@5.21.0

## 5.20.0

### Minor Changes

- 0f80a64: Review now renders its first-run scene straight from the server HTML, instead of showing a split skeleton until the review lists land.

  Review was the one console page whose first-run rule the setup snapshot could not answer. Deciding it needs to know that nothing is waiting anywhere in the review queue — curation candidates, merge proposals, outreach drafts and scheduled sends, CMS drafts and scheduled entries, pending feedback, recent curation decisions — and that answer only arrived with `/v1/inbox` and `/v1/kb/curation/decisions`, two client fetches after the bootstrap. So the page returned `null` from its rule, which reads as `loading`, and a brand-new workspace saw `ConsoleSplitSkeleton` before its onboarding steps.

  `/v1/overview/setup` now carries a `reviewQueue` of `{ hasPendingItems, lastDecisionAt }`, which the server bootstrap already fetches, so the answer is in the first render. `SetupStateService` composes it from the same service calls and the same limit that `/v1/inbox` uses, rather than re-deriving each bucket's filter, so the two cannot drift apart. It reports the facts and leaves the 30-day decided window to the page, which owns that rule.

  The scan runs only when the org has no conversations — exactly the window in which `isFirstRun` can be true and the field can be read — so an active workspace pays nothing for it, and a first-run one scans near-empty tables. `reviewQueue` is `null` on that path, which the page treats the same as an older backend that does not send the field at all: it waits for the lists, as before.

  `resolveReviewFirstRun` gives the loaded lists the final say, so a snapshot that goes stale while the page is open cannot pin Review to its first-run scene once a real item shows up.

### Patch Changes

- @getmunin/inspector-app@5.20.0
  - @getmunin/agent-runtime@5.20.0
  - @getmunin/core@5.20.0
  - @getmunin/db@5.20.0
  - @getmunin/emails@5.20.0
  - @getmunin/mcp-toolkit@5.20.0
  - @getmunin/types@5.20.0

## 5.19.0

### Minor Changes

- f46a162: Auth rate limiting can bucket per client IP behind a multi-hop reverse proxy.

  better-auth reads the client IP from `X-Forwarded-For`, and without a trusted-proxy list it only trusts a header that carries exactly **one** entry — a chain is unresolvable, because the leftmost entry is caller-controlled and nothing identifies where the caller's part of it ends. Any deployment whose platform appends its own hops therefore resolved no IP at all and fell back to `no-trusted-ip`, a single shared bucket per path: one abusive client consumed the sign-in budget for every user at once. It logged one line and otherwise looked healthy — `WARN [Better Auth]: Rate limiting could not determine a client IP`.

  `advanced.ipAddress` is now configurable, from two env vars or from the new `ipAddress` option on `createMuninAuthCore` (the option wins):

  - `MUNIN_AUTH_TRUSTED_PROXIES` — IPs or CIDR ranges of your own proxies. The chain is walked right to left, trusted hops are skipped, and the first untrusted address is the client.
  - `MUNIN_AUTH_IP_HEADERS` — headers to read instead of `x-forwarded-for`, in order, lowercased for you. For a single-value header a proxy overwrites, such as `cf-connecting-ip` behind Cloudflare.

  Neither is set by default, so nothing changes for an existing deployment until it opts in, and a single-proxy setup that already emits a one-entry `X-Forwarded-For` needs neither.

  Two properties worth knowing before choosing a value. Trusting the range your platform's hops live in stays spoof-proof, because a platform inserts the real client address _after_ everything the caller sent and before its own hops — so entries a caller prepends, even ones inside the trusted range, sit to the left of the client and are never reached. And only name a header in `MUNIN_AUTH_IP_HEADERS` that your proxy _overwrites_: `x-real-ip`, `x-client-ip` and `Forwarded` are commonly passed through untouched, and trusting one of those removes the rate limit rather than fixing it.

### Patch Changes

- @getmunin/agent-runtime@5.19.0
  - @getmunin/core@5.19.0
  - @getmunin/db@5.19.0
  - @getmunin/emails@5.19.0
  - @getmunin/inspector-app@5.19.0
  - @getmunin/mcp-toolkit@5.19.0
  - @getmunin/types@5.19.0

## 5.18.0

### Minor Changes

- ac7ea66: Name a caller by their phone number instead of "Anonymous visitor".

  A voice conversation usually carries a number and nothing else — no name, no email — so every call in the queue read "Anonymous visitor", indistinguishable from the next one, while the number itself sat unformatted in the thread header. The queue read model now returns `customerPhone` (contact phone, falling back to the end user's), and the queue row, the thread header and every inbound bubble in the thread resolve identity through one `customerIdentity` helper: name, then email, then the phone formatted with `libphonenumber-js` (`+47 99 99 99 99`). Queue search matches the raw number, so pasting a caller ID from a missed call finds the conversation. The thread header drops its separate phone chip when the title already is that number, and an unparseable number is shown as written rather than hidden.

  Only the fallback moved. A message that carries its own `authorName` still shows it, and "Anonymous" remains the label when the conversation genuinely has no name, email or number — a widget visitor who never identified themselves.

  The API keeps the raw E.164 string; formatting is a dashboard concern.

### Patch Changes

- 56a3349: Bring the palette up to WCAG 2.2 AA

  Five token pairs failed AA where they actually meet in components. Measured against every
  surface each token lands on, not just the one it was tuned against.

  **Mute text.** `--munin-fg-3` (`#7E8590`) reached 3.56:1 on paper, 3.21 on paper-deep and
  2.93 on bone — below even the 3:1 large-text floor — across 250 uses of `text-ink-mute`, 116
  of them at `text-xs` or smaller, plus every `Label` and every `Input` placeholder. Now
  `#5E646C` (4.71 on bone, its binding surface). Light and dark needed opposite moves: the
  light value lands at 3.24:1 on ink, so dark gets its own `--munin-fg-3: #868D97`, which also
  fixes a separate 4.26:1 failure on the dark `--secondary` sidebar that the old shared value
  had. The chat widget keeps a literal copy of the same grey across 20 rules and moves with it.

  **Field boundaries.** `Input` drew its edge with `border-rule-soft` (`ink / 0.09`, 1.20:1)
  on `bg-paper` inside a `Card` that is also `bg-paper` — nothing identified the field, failing
  1.4.11. Adds `--munin-rule-field`, which form controls use while cards, dividers and
  hairlines keep the decorative 0.09 rule. Light mode takes the solid ink edge the chat widget
  already shipped; dark takes `fg-on-dark-2 / 0.36` (3.06:1). The same override in the widget's
  dark palette had dropped its own fix back to 1.50:1, and the focused border is identical to
  the resting one, so focus rested entirely on the outline below.

  **Cobalt.** `#0066FF` was tuned on paper (4.63:1) and used at 8.5–11px on paper-deep (4.17)
  and bone (3.81). Now `#0059DE`, which also lifts paper-on-accent from 4.63 to 5.78.

  **Widget brand colour.** `themeColor` arrives from the customer and was used raw as the active
  send icon and as the only focus outline on the composer and card forms — amber `#F59E0B` put
  those at 2.06:1. Adds `contrastFloor()`, which darkens or lightens along the colour's own hue
  only until it reaches 3:1 against the surface and returns a passing colour untouched. Also
  fixes `.launcher-badge`, which hardcoded `#fff` over the brand colour (1.30:1 on a light one)
  instead of the contrast-picked `--munin-theme-fg`.

  **Verdigris.** The counterparty hue is identity text in the widget, not only a fill: 4.38:1 on
  paper and 4.04:1 on its own tint. Now `#1B7153`.

  The widget's default `themeColor` tracks cobalt to `#0059DE` so the brand blue is one value
  across the product rather than two that differ by a contrast fix. It is a fill with
  `--munin-theme-fg` on top, so it passed either way — this is consistency, not a contrast
  repair. The `data-munin-theme-color` docs and the `setup-chat-widget` skill move with it.

  `readableOn()` guaranteed only a 4.21:1 floor, because best-of-two across ink and paper bottoms
  out at their crossover. It now falls through to black or white — whichever the background
  actually favours — when neither palette value clears AA, raising the floor to exactly 4.50:1,
  verified by sweeping 132k backgrounds. Picking the extreme on the same side as the palette
  winner is wrong near the crossover and was the first version of this fix.

  `--destructive` went `#b53d3d` → `#b23b3b` to clear 4.48:1 on bone.

  Unchanged and re-verified: every dark-mode pair outside the mute finding, both identity
  bubbles, all button fills, the alert and invite pairs, and both focus rings.

- @getmunin/inspector-app@5.18.0
  - @getmunin/agent-runtime@5.18.0
  - @getmunin/core@5.18.0
  - @getmunin/db@5.18.0
  - @getmunin/emails@5.18.0
  - @getmunin/mcp-toolkit@5.18.0
  - @getmunin/types@5.18.0

## 5.17.0

### Minor Changes

- 19c91b2: Say why a CMS preview will not embed, instead of showing a dead grey frame.

  A frontend that sends `Content-Security-Policy: frame-ancestors 'none'` or `X-Frame-Options: DENY` — the default in most security-header snippets, including the one Next.js docs suggest — cannot be framed by the Review pane. Until now that produced a blank grey panel that stayed on the Preview tab forever, with the reason visible only in the browser console.

  The pane could not have detected it. Measured in Chromium against a blocked site and an allowed one, the two are indistinguishable from the embedder: both fire `load`, both throw `SecurityError` on `contentWindow.location`, `origin`, `history` and `frameElement`, and both report `contentDocument === null` and `contentWindow.length === 0`. `frameStayedBlank()` only ever worked for a same-origin `about:blank`; on a CSP-blocked cross-origin frame its `catch` returned "not blank", which is what marked the dead frame `ready` and defeated the 15-second timeout behind it.

  So the check moves server-side. `POST /v1/cms/drafts/:id/preview-link` now also returns `embed`: `{ embeddable, reason, detail, previewHost, embedderOrigin }`, from one `safeFetch` of the preview URL that reads `Content-Security-Policy` and `X-Frame-Options` and evaluates `frame-ancestors` against `MUNIN_WEB_URL`. The evaluation follows what browsers actually do — every policy in a comma-joined header must allow the embedder, `'self'` is read against the previewed site rather than the dashboard, `X-Frame-Options` is ignored whenever any `frame-ancestors` directive is present, and `ALLOW-FROM` is treated as absent because no current browser honours it. `cms_get_preview_link` is untouched: the probe hangs off the dashboard's controller, so minting a link from an agent still makes no outbound request.

  When the verdict is "blocked" the pane skips the frame entirely, opens on the fields, and names the offending header and the origin it refuses — the "open on the site" link keeps working, because a top-level navigation is not framed. A probe that fails for any other reason falls open and behaves as before: a wrong "blocked" banner over a working preview would be worse than the frame we have today.

  `skill://cms/preview-entry` gains the frontend side of this as Step 4, along with a second failure it shares. The preview cookie in the skill's own example carried no `sameSite`, which is `Lax` — not sent in a cross-site frame, so once the framing headers are fixed the frame redirects, the cookie never arrives, and the reader gets the published entry with nothing to indicate why. It now sets `SameSite=None; Secure; Partitioned`, as Next's own draft-mode bypass cookie already does. `skill://cms/design-collection` points at it, since both fixes belong to whoever wires the frontend up.

### Patch Changes

- @getmunin/inspector-app@5.17.0
  - @getmunin/agent-runtime@5.17.0
  - @getmunin/core@5.17.0
  - @getmunin/db@5.17.0
  - @getmunin/emails@5.17.0
  - @getmunin/mcp-toolkit@5.17.0
  - @getmunin/types@5.17.0

## 5.16.0

### Minor Changes

- e0e49f0: Add, replace, remove and reorder CMS blocks by key without resending the array.

  `cms_update_entry` gains `blockEdits`: an ordered, all-or-nothing list of `{ field, op, key?, block?, before?, after?, position? }` operations on a `blocks` field. `set` replaces the block with that key or inserts it when the key is new, `delete` removes one, and `move` repositions one; `before`/`after` name another block's key and `position` is `start` or `end`. A key that is not there fails with `cms_block_not_found`, two blocks sharing an addressed key fail with `cms_block_ambiguous`, and a malformed edit fails with `cms_block_invalid` — in every case nothing is written and the version does not move. Omitting `key` on `set` mints one, so a block can be appended without inventing an identifier.

  This completes the editing surface `textReplacements` started: replacements change what a block says, block edits change which blocks exist. Both may appear in one call, block edits first, so an insert and a nearby reword are a single write and a single version. A field still goes in `data` or in the surgical inputs, never both.

  `set` replaces a block outright rather than merging its props, which is what makes the operation idempotent and keeps the tool from needing a nested merge semantics of its own. Asset and reference rewiring runs on the resulting array, so a figure block inserted this way is immediately covered by the asset delete guard — `cms_list_asset_usage` reports it and `cms_delete_asset` refuses.

  The `/v1/cms/drafts/:id` PATCH accepts the same field. Skills: `author-with-blocks` and `revise-entry` document the operations.

- 7e6e223: Let agents revise a CMS entry without resending the whole article.

  `cms_update_entry` gains `textReplacements`: an ordered, all-or-nothing list of `{ field, oldText, newText, replaceAll? }` edits applied to the stored text of a `text`, `markdown`, `rich_text`, array-of-text or `blocks` field. Each `oldText` must match exactly once (or set `replaceAll`); zero matches fails with `cms_replacement_no_match`, several with `cms_replacement_ambiguous`, and nothing is written. On a `blocks` field the match runs across the prose of every block while never touching block type names, keys or non-text props. Inline images may be quoted either as the stored `asset://` token or as the public URL `cms_get_entry` showed, because the server maps the URL back to the token before matching. A field may appear in `data` or in `textReplacements`, not both. The `/v1/cms/drafts/:id` PATCH accepts the same field.

  The shape follows what agent-facing content APIs have converged on — Notion's `update_content` and Anthropic's text editor tool both use exact-match `old_str`/`new_str` with a replace-all switch — and is deliberately two flat optional siblings on the one update tool rather than a `command` discriminator, which is the schema shape strict hosts have rejected.

  Entry-returning write tools take `responseFormat: "full" | "summary"`. `summary` is the `cms_list_entries` shape (long text shortened to a lead with a word count in `fieldSummary`). Create, update and restore default to `full`; publish, unpublish and schedule default to `summary` because they do not change content. `cms_get_entry` takes `fields` to return only the named data keys.

  Skills: new `skill://cms/revise-entry`; `publish-entry`, `upload-asset-and-embed`, `migrate-content` and `author-with-blocks` now show the replacement flow.

- f781f5f: First-run and empty states for Overview, Conversations, Automation and Learning

  A brand-new org used to land on a dashboard of zeroes: a hero that said agents were
  caught up, two stat rows reading 0, and five empty usage tiles. Nothing told you that
  no channel was connected, or that the two things worth doing were pointing an agent at
  `/mcp` and opening a way in.

  The four console pages now render a first-run scene instead, driven by one shared
  source of truth. `GET /v1/overview/setup` (new `SetupStateService`) reports the org's
  channels, all-time conversation count, topic count, knowledge-base size and external
  MCP tool-call activity in a single request. `useSetupState` turns that into
  a `stage` — `unconfigured` (no channel can accept a message), `listening` (a channel is
  live, nothing has ever arrived) or `active` — and pages branch on `setup.isFirstRun`
  so an established org keeps exactly the behaviour it had.

  Setup state is fetched from a `SetupStateProvider` mounted in `DashboardShell` rather
  than per page. Fetching it per page meant every console navigation remounted the hook,
  started from "unknown", and rendered the established-org layout for a frame before
  flipping to the empty state — a visible flash on every switch. Pages now also render
  nothing rather than the wrong branch while the answer is still undetermined, so the
  wrong frame never reaches the screen.

  The provider revalidates on navigation, keeping the last snapshot on screen while the
  refetch is in flight, so connecting a channel in settings and walking back to the
  console shows the new channel without a reload. Channel mutations emit no realtime
  event, so navigation — not the event stream — is what makes that flow correct; a
  channel opened by an agent while you sit on Overview still lands on the next
  navigation rather than instantly.

  "Has an agent been pointed at the endpoint" counts only _external_ callers. Munin's own
  in-process runner reaches the same tools, so a first count of every non-system
  `audit_log` row with a tool set reported 35 calls — and a green "done" — for an org
  where nobody had ever connected anything. `externalMcpCallCount` now excludes the
  `agent-host` actor and its per-end-user variants alongside the system actors, reusing
  the `@getmunin/types` actor constants rather than restating the prefixes. The step
  counter is derived from the same two facts in both stages, so a live channel with an
  untouched endpoint reads "1 of 2 done" instead of claiming both.

  The derivation is a pure function (`toSetupSnapshot`) with its own tests: stage
  transitions, channels awaiting credentials counting as pending rather than live, the
  endpoint counting as connected only once an external tool call is recorded, and channel
  labels falling back from public address to channel name.

  The scenes are built from a small reusable set — `FirstRunScene`, `FirstRunSteps`,
  `FirstRunChain`, `FirstRunStatusList`, `FirstRunFigures`, `FirstRunAside`,
  `FirstRunNote` and the shared `CopyField` — so all four pages share one editorial layout
  rather than four bespoke empty states. `@getmunin/ui` gains an `accentOutline` button
  variant for the quiet cobalt CTA these screens use.

  The endpoint is readable by any org member, since Conversations is the one console
  page members can open and its empty state has to distinguish "no channel connected"
  from "connected, nothing has arrived". It returns counts and public channel config
  only — the same redaction `conv_list_channels` applies.

  The endpoint field became the shared `CopyField`: a mono value with the Copy control
  attached inside one hard-edged ink border on `paper-deep`. `CopyableSecret` is now that
  field plus a label and hint, `KeyReveal` on api-keys and the webhook-secret field on
  channels use it directly, and `channels.tsx` no longer shadows `CopyableSecret` with a
  local copy of its own — that duplicate is what kept the widget-key and Twilio dialogs
  on the old rounded `bg-background` look while the rest of the console moved on. The
  multi-line embed snippets in channels and trackers keep their button underneath, since
  an attached control makes no sense on a code block, but their surface now matches. The
  Copy control sizes itself to the wider of its two labels by rendering both in one grid
  cell, so the field does not shift when Copy becomes Copied — and it stays correct in
  Norwegian, where "Kopiert" is a character longer than the English word. The email
  channel form's SMTP and IMAP fieldsets lost their `rounded-md` corners, and
  `--munin-radius-input` drops from 2px to 0, so inputs, textareas and every
  `rounded-input` surface are hard-edged like the rest of the system.

  The four first-run scenes were then measured rather than eyeballed, at both widths and
  in both stages: scene gap, page padding, every inter-block gap and each closing rule.
  Two arbitrary differences fell out and are fixed — `FirstRunFootnote` closed on 20px
  where `FirstRunNote` closed on 24px despite playing the same structural role, and the
  chain's mobile number gutter was 44px against the steps' 52px even though both land on
  76px from `md` up. What remains different is deliberate: Conversations closes on a soft
  rule (a caveat) where the other pages close on an ink rule (a statement), and its
  listening stage has no closing line at all, ending on the test affordance the way the
  design does.

  Copying the endpoint no longer crashes outside a secure context. Every copy button in
  the dashboard reached for `navigator.clipboard.writeText` directly, and that object
  does not exist on a plain-HTTP origin — so pressing Copy on a LAN dev host threw
  `Cannot read properties of undefined (reading 'writeText')`. A shared `copyText` helper
  now falls back to a selection copy and reports failure instead of throwing, and a
  `useCopy` hook owns the "Copied" flag and its timeout. Both replace the eight
  hand-rolled copies of that logic across api-keys, channels, trackers and
  `CopyableSecret`.

  "Send a test message" on the listening screen is a real feature rather than a mock.
  `POST /v1/conversations/test-message` opens a conversation on the org's first live
  channel with an inbound end-user message, flagged `setupTest` in conversation metadata
  and surfaced as `isTest` on the conversation DTO. It goes through `createConversation`,
  so the whole pipeline runs — classification, drafting, the lot — which is the point of
  a test. Nothing is delivered outbound, because an `end_user`-authored first message
  never enqueues delivery.

  The test conversation is a real conversation, so the console takes over from the
  first-run screen the moment it lands and you watch it arrive. `DELETE
/v1/conversations/test-message/:id` removes it — refusing any conversation not carrying
  the flag — and the pane shows that action in a banner while a test is open. Deleting
  returns the org to zero conversations and the first-run screen comes back, so the whole
  loop is reversible. Both endpoints are owner/admin only, which is why
  `ConversationsController` now includes `RoleGuard` (a no-op for its existing methods,
  none of which declare roles).

  The banner reports the delete to the page rather than acting on it. Navigating and
  refetching from inside the banner left the queue holding a conversation the server had
  dropped, so the pane stayed mounted and its button span forever; and the shared
  setup-state revalidation is throttled, so a delete within a couple of seconds of
  opening the conversation silently skipped it and the console rendered its ordinary
  empty state instead of returning to first run. `ConversationsPage` now owns the
  aftermath — shallow-navigate to the queue, refetch the queue, force a setup reload —
  which is the same sequence it already uses for every other conversation-level action.

  The Done section is now bounded by both count and age: everything closed inside
  `FINISHED_WINDOW_DAYS` (7) stays, and at least `FINISHED_MIN_ITEMS` (25) stays even when
  older, so a quiet week still shows history and a busy one does not hide it. It was
  previously a flat 25-of-any-age, which meant a busy org silently lost recent rows while
  a quiet one showed conversations closed a year ago. `visibleFinished` expresses the
  union as a pure function over the already-sorted page and is unit-tested on both
  branches, the window edge, and undated rows. The closed page now fetches 100 rather
  than 25 so the window has room; past 100 closed inside a week the section is capped,
  since the endpoint's cursor is still unused by this page.

  One caveat: a test conversation counts in usage tiles and can pick up a topic like any
  other, so the copy promises only that it is marked as a test and deletable — not the
  design's "counts toward nothing".

  The Overview hero greets you by name. The headline was a fixed line about waiting on
  your word regardless of who opened the page or when; it now reads "Good morning,
  _Ola_." — four buckets split at five, noon and six, first name in the same cobalt
  italic the old emphasis used, with the state left in the lede where it already lived.
  The small hours get their own line ("Still up, _Ola_?") rather than being folded
  into a morning that would otherwise start at midnight. `firstName` falls back to the
  unpersonalized headline rather than guessing: a blank name, an email in the name field
  (BetterAuth allows it), or a first token over 24 characters all keep the old line, so
  the hero never addresses someone by their address or overflows. The Norwegian
  greetings are transcreated to what reads naturally there — morgen, ettermiddag, kveld,
  and "Fortsatt oppe" for the night — rather than mapping one-to-one onto the English
  buckets.

- fb77fed: Let agents revise a knowledge-base document without resending the whole body.

  `kb_update_document` gains `textReplacements`: an ordered, all-or-nothing list of `{ oldText, newText, replaceAll? }` edits applied to the stored body — the same contract `cms_update_entry` uses, sharing its implementation. Each `oldText` must match exactly once (or set `replaceAll`); zero matches fails with `kb_replacement_no_match`, several with `kb_replacement_ambiguous`, and nothing is written. `body` and `textReplacements` are alternatives and cannot be combined in one call. The `/v1/kb/candidates/:id` PATCH accepts the same field, and `KbInvalidError` now carries a machine-readable `code` through to the control plane.

  `kb_create_document`, `kb_update_document`, `kb_restore_version` and `kb_publish_curation_revision` take `responseFormat: "full" | "summary"`, defaulting to `full`. `summary` shortens the body to a lead and reports its word count in `bodySummary`, so a bulk import or a long editing session does not echo every body back into the agent's context.

  `kb_propose_curation_revision` deliberately still takes the full proposed body: the reviewer sees it as a diff against the current document.

  Skills: new `skill://kb/revise-document`; `import-from-google-docs` and `review-content` now point at the replacement flow for small edits.

- 1a6de43: Draft rationale and on-demand drafting for the Oversight review pane. The audit pass's JSON contract gains a `rationale` field — one or two sentences written for the human reviewer stating what the reply asserts and what grounds it — and the conversation handler parks it (plus the tool names of the turn) on the `draft_reply` metadata via `setDraftReply`, so the pane's "why" block reads straight off the draft and simply hides when no rationale is present. The runner now also answers `conversation.draft_requested`: a new `draft-request` handler mode forces draft delivery even on `auto` conversations and tolerates the requester's own claim, completing the "Ask for a draft" round trip started by `POST /v1/conversations/:id/request-draft`.
- f781f5f: The Learning page becomes the Oversight design's proposals screen. Curation candidates render as the design's proposal cards: an accent kind line that names the revised document ("Revision — KB 07 …") or reads "New article", a serif title, a mono meta row of target space · age · a link to the conversation the candidate came from, and then the proposed article itself. A revision additionally shows its first changed passage as a before → after excerpt above the full text. Publish and Dismiss sit under the card, and the empty state is the design's bordered "Nothing proposed." panel.

  Candidate text is shown in full rather than behind a "Read full" toggle. Curation candidates are agent-drafted articles a few hundred characters long, so the toggle hid roughly a paragraph behind a click and the card could not be judged without one. To make that free, `listCurationCandidates` now carries `body` and `revisesDocumentBody` on `CurationCandidateSummary`: the batched document load it already ran for revision titles now covers the candidate ids too, so the query count is unchanged and the Learning page needs no per-card detail fetch. The redundant "Proposed for <space>." snippet line goes with it — the meta row already names the space.

  The card states each fact once. A candidate body written by the curation pass opens with its own `# H1` repeating the title the card already shows in serif above it, so a leading heading is dropped at render time — unconditionally, since the two often differ by a word ("Widget not loading on Safari" under a title of "Widget not loading on Safari with ITP") and an equality check would miss it. Only the leading heading goes; sections further down survive, and the stored body is untouched, so publishing still writes what the agent wrote. The "Proposed article · full" label above the text goes too — it restated the "New article" kind line and contrasted "full" against a collapsed state that no longer exists. On a revision it stays, where it genuinely separates the full document from the changed-passage excerpt above it.

  The past-decisions list leaves the page along with the pending/published/dismissed counter strip, and the section header above the cards goes too now that proposals are the page's only content. Learning is now only the open proposal queue, and the `/v1/kb/curation/decisions` read it made on mount is gone. Candidate rows still refresh live off `kb.*` events through the shared inbox subscription.

- daf5e55: Learning becomes its own console destination. `GET /v1/kb/curation/decisions` exposes the existing curation decision record to the dashboard, and `/dashboard/learning` renders the design's cards: pending KB candidates (revision vs article, target space, publish / review-and-edit / dismiss — reusing the inbox KB drawer for editing) followed by the decided history with published/dismissed pills and the no-refile note. KB candidates leave the admin overview's Waiting-on-you list now that Learning owns them, the overview's Learning stat row links somewhere real, and the sidebar's Learning entry (admin-only, badge = pending candidates) goes live.
- 1378212: Oversight console polish round two. Handover reasons are now recorded as internal agent notes instead of system divider messages (`requestHandover` accepts `postSystemNote: false`, and migration 0086 deletes old draft-park dividers and converts reasoned ones to the note shape). The runner's draft-request mode survives transcripts that end with a staff turn, withholds `conv_request_human`, and reports failures as internal notes. The console gets the review-driven UI batch: two-phase Thinking/Writing composer states with a locked input, per-action button spinners, auto-growing textareas, a compact mobile composer that expands to a full-screen editor, shallow conversation selection (no list remount flash), subject-first pane header, sticky settings rail, and the on-duty roster card removed.
- d443f42: Review-queue read model for the Oversight console. `GET /v1/conversations/queue` returns rows enriched with the customer's name and email, topic, channel type, the active claim (holder and expiry), an internal-note count, and a pending-draft flag — everything a queue row needs that the plain list DTO lacked. Internal notes are `conv_messages` rows stamped `metadata.kind = 'internal_note'`, and internal messages no longer bump `last_message_at`, so recording context cannot reorder the review queue or make a stale thread look fresh. Rejecting a draft (`POST /v1/conversations/:id/clear-draft`) now stamps `draft_reply_rejected` with the rejecting user instead of hard-deleting the row, a draft replaced by a newer one is stamped `draft_reply_superseded`, and the `draft_reply_sent` stamp merges into the draft's metadata so `retrievedDocumentIds` survives approval. `GET /v1/orgs/me/roster` gives every org member (not just admins) the on-duty roster with active claim counts. `POST /v1/conversations/:id/request-draft` asks the agent for a draft on demand; new catalog events `conversation.draft_requested`, `conversation.draft_ready`, and `conversation.note_added` carry the round trip.
- 356885c: Per-topic reply automation with promotion. `conv_topics` gains `agent_mode` and `auto_promoted_at` (migration 0085): a topic's mode, when set, overrides the per-conversation agent mode everywhere it is read — the runner's conversation detail, the queue DTO (which also carries `topicAgentMode` for the row nudge), and the dashboard. `ConvAutomationService` aggregates each topic's 30-day review record (approved-unedited / edited / rejected counts, weekly volume, auto-sent share over 7 days) and flips modes, stamping `auto_promoted_at` on promotion and emitting the new `conversation.topic_automation_changed` event. Exposed as `GET /v1/conversations/automation` + `POST /v1/conversations/topics/:topicId/agent-mode`, the MCP tools `conv_list_topic_automation` / `conv_set_topic_automation`, and the `skill://conv/promote-topic-to-auto-send` procedure. The dashboard's Automation screen shows the per-topic table with the ≥90 %-unedited readiness gate, the promote dialog with the disposition breakdown, and one-click demotion — and the queue rows now read `Topic · Auto/Review/Human`.
- f781f5f: Learning becomes Review, and everything waiting on an admin moves into it.

  `/dashboard/learning` is now `/dashboard/review`, and the page is no longer only about
  knowledge proposals. The four things that queue up for a human decision — CMS drafts, CRM
  merge proposals, outreach drafts, and forwarded feedback — leave the admin overview and
  join the KB candidates here, split into two sections that carry different urgency:

  - **Blocking** — everything that stops something from shipping, sorted **oldest first** so
    the longest wait is at the top. A blocking queue sorted by recency buries exactly the
    item that has been ignored the longest, which is the opposite of what the section is for.
  - **Improvements** — knowledge proposals, newest first, separated by a rule rather than a tint.
    These have no deadline: the base is already answering customers, and a proposal only makes it
    answer better. Keeping them in the same list as an unsent email made them look overdue, but
    tinting or dimming the rows overcorrected — the section label carries it.

  `Pill` gains a `marker` variant so the detail pane's module pill can carry the same glyph its list
  row does — a square for CMS, a diamond for CRM, a hollow ring for KB — instead of the generic filled
  dot every tone rendered before.

  **Outreach gets a purpose-built pane** rather than the sheet drawer reused in place. It is ordered by
  what you must not get wrong: the message as it will arrive, then why it is being sent, then when.

  - The **envelope is rendered** — from, to, subject — and so is everything the send path appends,
    as the literal text it will append rather than two booleans in a note at the bottom: the
    campaign's CTA URL on its own line, then the fixed `---` / Unsubscribe footer, under one
    "appended on send" marker. `ProposalCampaignSummary` gains `ctaUrl` (already selected by the
    query, only ever used to compute `appendsCta` and then dropped), `ProposalDelivery` gains
    `sender` / `senderName` off the channel's own addressing config (allow-listed through
    `publicChannelConfig`, so no credential can leak into a DTO), and `ProposalContactSummary` gains
    `companyName`, so the pane can say who it is going to.
  - **"Why this, why now" now exists.** `evidence` was already one call away on
    `/v1/outreach/proposals/:id` and the dashboard never fetched it. It is freeform jsonb whose shape
    varies per drafting agent, so it is rendered by _shape_ rather than by an allow-list of keys:
    long values and known reason keys become prose, `kb://` and `kdoc_` references become linked
    chips, and everything else becomes a labelled chip. A parser keyed to the documented example
    would have rendered nothing for the proposals already in the dev database, which is what the
    tests pin.
  - **Send timing is a control on the page**, not a dialog behind a button — the agent's proposed
    time, send now, or a picked time. The cadence annotations the design asks for next to it need
    campaign `cadenceRules`, which are not on the DTO yet, so they are left out rather than faked.
  - **SMS and voice are first-class.** No subject row, no CTA or unsubscribe placeholders, a live
    segment count as you edit, and the sender rendered as a number. A contact with no address on
    file blocks approval outright and says why, instead of tinting a note the same weight as
    everything else and failing at the service.
  - `BodyDiff` gains `wrap`: these are prose bodies in a ~700px pane, where horizontal scrolling
    through an email diff is unusable.

  The reply-thread quote is deliberately _not_ carried over from the old drawer: it quoted the
  proposal's own snippet, not the inbound message it was replying to. Showing the real thread needs
  the conversation fetch, so the block is gone until then rather than wrong.

  **CRM merges get a pane that leads with the consequence**, not a field dump. The old drawer was a
  header and one sentence of prose while `recommendedPatch` and `evidence` — both already in the
  browser — rendered nowhere.

  - **What changes on the keeper** is the body: one row per patched field, `old → new`, tagged
    `Differs` / `Replaced` / `Added`. `tags` and `customFields` overwrite rather than merge, so a
    replacement names what it drops (`"newsletter" is dropped`) — the single most destructive thing
    an apply does and previously invisible. A wholesale field the keeper doesn't have yet reads
    `Added` with no drop note, and a patch entry that wouldn't actually change anything is not
    rendered at all.
  - The evidence becomes the lede sentence — matched signals plus `keeperReason` — read **by shape**,
    like the outreach evidence, because the keys in the dev database (`sameCompanyDomain`,
    `emailVariation`, `phoneInB`) differ from the ones `skill://crm/clean-contact-data` documents
    (`sameEmail`, `nameMatch`, `samePhoneNormalized`). Both shapes are pinned by tests; unlabelled
    keys are ignored rather than dumped into prose.
  - Everything untouched collapses behind **Compare all**, a keeper-vs-archived table with identical
    values dimmed.
  - **And then** states what apply actually does, read off `applyMergeProposal`: history moves, the
    duplicate is archived and set to do-not-contact, and — new — _queued outreach for the duplicate
    is cancelled_, naming the campaign. A reviewer could previously destroy a scheduled email
    without being told.

  That needed `MergeProposalContactSummary` widened from 6 of ~24 contact columns to the patchable,
  displayable set (both read paths already fetched the whole row), plus `companyName` and a
  `MergeImpact` block — pending outreach on the duplicate and the count of other pending proposals
  the apply supersedes — computed in two batched queries. `impact` is nullable rather than zeroed, so
  the apply/dismiss responses say "not computed" instead of claiming nothing is at stake.

  Selecting a blocking item renders the existing per-module drawer in the split's right pane
  rather than a sheet, so the CMS field editor, outreach scheduling, and the merge preview all
  work unchanged and are now deep-linkable at `/dashboard/review/:id`. `DrawerHeader`'s close
  button became optional for that: in a persistent pane it pointed nowhere, because the list
  immediately re-selects the first row.

  The overview drops the queue concept entirely — no "Waiting on you" list, no count in the
  hero, no stat row. The sidebar badge on Review is the single signal that work is pending,
  and it now counts all five kinds instead of only KB candidates.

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

- f781f5f: Rebuild the Learning page as a persistent split, and show recent decisions under the queue.

  The page was a single scrolling column of cards, each carrying a proposal's full body
  and its own publish/dismiss pair. Reviewing the fourth proposal meant scrolling past
  three complete articles, and there was no way to hold one open while looking at the
  list. It now uses the same index-and-reading-pane split the conversation queue already
  established: proposals on the left as compact rows (kind, title, target space, age), the
  selected one on the right as the working surface, with the action bar pinned to the
  bottom of the pane rather than trailing the body.

  Selection lives in the URL — `/dashboard/learning/:id` — pushed shallowly the way the
  conversation queue does it, so a proposal can be linked to and the back button walks the
  review. On desktop the first row is selected automatically on arrival, via
  `replaceState` so that auto-selection does not become a history entry the back button
  has to climb over. On a phone the list and the pane are mutually exclusive, and arrival
  still lands on the list: jumping straight into a full-screen proposal would skip the
  browse step that makes the queue legible. A routed id that is no longer listed falls
  back to the list instead of rendering an empty pane, which also means publishing or
  dismissing moves you to the next proposal rather than leaving you on a dead one.

  The page also only ever showed what was waiting. Everything already ruled on vanished,
  which made "every edit teaches" hard to believe, since the record of what was taught was
  the one thing not on screen. Decisions from the last seven days now sit in a second
  section of the same list, below the open proposals, over the existing
  `GET /v1/kb/curation/decisions`. One list rather than tabs, because the two are read
  together — what is waiting, and what just happened to the neighbouring articles — and a
  tab would have hidden the half that gives the other its context. The window keeps that
  section from growing into an archive the queue has to scroll past; older decisions are
  still available through the API and the MCP tool.

  Decided rows are attributed: `CurationDecisionDto` gains `decidedByName`, resolved by
  left-joining `users` on `decidedByActorId` when the decider was a person, the way
  conversation claims already resolve `holderName`. Agent decisions carry a null name and
  render as "Agent" — the actor type drives that label, not the absence of a name, so a
  person whose record no longer resolves reads as "Unknown" rather than being misattributed
  to the agent. Decided rows also carry the queue's scroll-linked fade, so the section
  reads as settled history until you scroll to it.

  The decided pane shows what was actually decided, not just that something was. A
  published decision loads the article it produced — `kb_curation_decisions` keeps
  `published_document_id`, and a new `GET /v1/kb/documents/:id` fetches it on selection —
  and renders the body in the same reading treatment as a proposal. Without it the pane
  was four lines of metadata under a headline, which is a poor argument that every edit
  teaches: the one thing missing was what got taught. The body is rendered verbatim rather
  than through the proposal pane's `stripLeadingHeading`, which exists because candidates
  tend to repeat their title as an H1; a published article has no such guarantee, and
  stripping would silently eat a real opening section heading.

  Dismissed decisions say plainly that the text is gone rather than showing an empty
  panel. Dismissing hard-deletes the candidate and its versions cascade with it, so the
  decision row's `title` and `reason` are all that survive — an asymmetry worth stating in
  the UI instead of leaving the reader to wonder what is missing.

  Corrections, the third section in the original design, is deliberately absent. Its rows
  mixed direct edits to published documents with rejections of proposals, and the latter is
  what the decided section already covers; the two would have double-counted. A feed of
  direct KB edits is a separate surface over `kb_document_versions`, not a variant of this
  one.

  Publish and dismiss are unchanged in behavior but now match the conversation composer's
  button sizing, including the 44px touch target on mobile. Both panes take that pane's
  horizontal padding too, and the source-conversation link drops cobalt for the muted
  hairline treatment the composer's status actions use — in this dashboard's mono
  micro-text, cobalt marks live state, not every link.

  The section label both list columns use is now one `ConsoleSectionLabel` rather than a
  copy in each page — the copy is what let them drift in the first place. It gains a rule
  below it, and its padding is even top and bottom: the original `pt-4 pb-2` leaned the
  label toward the rows beneath it, which reads as grouping while the label floats, but as
  a misaligned box once it has a border. The conversation queue picks up both changes.

- e464792: Deny the control plane to `member` sessions by default, and open the inbox back up explicitly.

  The console has presented `member` as an inbox-only role since the oversight rebuild —
  `OSS_CONSOLE_GROUPS` marks Overview, Automation, Review and Settings `adminOnly`,
  `/dashboard` redirects members to `/dashboard/conversations`, and `SettingsShell`
  bounces any non-admin. The backend never agreed. `RoleGuard` refuses `'member'` as a
  gate on purpose ("all org members pass"), so the only closed routes were the ~20
  carrying `@RequireRole('owner', 'admin')`. Everything else was open to a member with a
  session cookie: `GET /v1/crm/export`, `/v1/kb/export`, `/v1/conv/export` (every message
  body in the org), `/v1/cms/transfer/export`, `/v1/analytics/export/events`, their `POST
…/import` counterparts, the whole Review feed _including_ its writes —
  `kb/curation/candidates/{id}/publish`, `crm/merge-proposals/{id}/apply`,
  `cms/drafts/{id}/approve` and `outreach/proposals/{id}/approve`, which is the human gate
  that actually sends mail in the org's name — plus `/v1/curator/jobs` and its
  claim/fail/progress endpoints, `/v1/inbox`, `/v1/overview/*`, `/v1/activity`,
  `/v1/orgs/me`, `/v1/orgs/me/roster` and `/v1/skills`. UI-level hiding, no authorization.

  Enumerating the closed set was the wrong shape: it is ~60 routes, it grows with every
  new controller, and a controller added tomorrow joins the open side silently — which is
  how this drifted in the first place. So the default is inverted instead.
  `ControlPlaneGuard` — already on all 37 control-plane controllers, unlike `RoleGuard`,
  which 21 of them never applied — now admits a user actor only when their role in the
  active org is `owner` or `admin`, or when the route opts in with `@AllowMember()`. An
  unrecognized future role starts closed rather than open. Refusals carry
  `code: 'member_forbidden'` with an `errors.member_forbidden` entry in both locales,
  since a member who types an admin URL will see it.

  The member surface is now eleven routes, pinned by `member-surface.test.ts` so widening
  it has to be a deliberate diff: the eight inbox routes the conversation pane actually
  calls (`queue`, `{id}`, `messages`, `status`, `take-over`, `release`, `request-draft`,
  `clear-draft`), `/v1/me/memberships` for role and org resolution, `/v1/overview/setup`
  for the first-run copy, and `/v1/oauth/pending-org` so a member can still authorize a
  connector — `gateOauthGrantsByRole` already assumed members complete that flow and just
  lose `mcp:admin`.

  Session credentials now carry the resolved membership role on `ActorIdentity.orgRole`,
  so the common path costs no extra query. The guard falls back to reading `org_members`
  when a credential arrives without one, which is what keeps a host that builds its own
  session credentials — cloud — protected rather than locked out.

  Two consequences worth naming. The console's queue badge came from `/v1/inbox`, which
  mixes live conversations with the review feed and is now admin-only, so the shell reads
  `/v1/conversations/queue` for non-admins instead and shows no review count; the badge
  keeps working for members rather than silently sitting at zero. And the realtime
  gateway is untouched: it authenticates its own WebSocket upgrade outside Nest guards, so
  a member's socket still receives `kb.*` and `crm.merge_proposal.*` event notifications on
  the org channel. Those carry ids and types rather than record bodies, and closing that
  seam is follow-up work.

- f781f5f: Settings is admin-only, the console sidebar grows a user menu, and mobile stops hiding its own controls.

  A support agent used to keep Workspace → Account in the settings nav, whose only content is the organization name — an admin-only field. `PATCH /v1/orgs/me` already carried `@RequireRole('owner','admin')`, so the form was never a hole; it was a dead end that always ended in a 403. Settings now filters out for non-admins in both the console nav and the settings shell, `/dashboard/settings/*` bounces a member to conversations, and the system-alert banner drops its call to action for members since every target is a settings page they can no longer reach.

  Signing out no longer lives at the foot of the settings nav, since a member can no longer reach it. Both the desktop sidebar and the mobile menu sheet now end with the signed-in user — avatar, name, and an overflow menu holding Sign out — sharing one footer component instead of the sheet-only variant that existed before.

  The membership cache is keyed to the session user, so signing out as an owner and back in as a member reflects the new role without a hard refresh; previously the module-level cache survived the client-side navigation through `/login` and kept serving the first user's role.

  A draft is only produced when the customer wrote the last public message. Asking otherwise gives the agent nothing to answer, and the draft comes back greeting whoever spoke last — a teammate, by name, as though they were the customer. The runtime labels operator turns correctly as `[Human teammate]`, so this was an ill-posed request rather than a misread transcript. The runtime now enforces that in every mode and the dashboard hides "Ask for a draft" on the same condition, so the button never offers a request the runner will drop. Internal notes never count as the last word.

  Three paths previously disagreed. The on-demand path was exempt from the check entirely, which is how a draft could be requested with nothing to answer. The automatic path treated an operator's own message as something to reply to, reachable once a claim expired. And a draft request after the agent had already replied was allowed as a deliberate "follow-up proposal" — a feature dropped here in favour of one rule that holds everywhere, since a button offering a follow-up is indistinguishable from one offering a reply.

  "Ask for a draft" is gated on holding the claim rather than merely on the conversation being open, so it no longer sits beside "Claim to reply" offering an action that lands in someone else's lane. That leaves the unclaimed footer with just the claim button, and the one remaining call in that branch was dead code once the condition tightened.

  The unclaimed conversation's caption is gone — the "Claim to reply" button beside it already said the same thing, so the sentence explaining that claiming is needed to reply was restating its own call to action. The caption naming a teammate who already holds the claim stays, since that one carries information the button does not.

  A claimed conversation whose last public message is from the customer now sorts under "Needs your attention" rather than "In progress". The section was driven entirely by the persisted `needsHumanAttention` flag, which nothing sets when a customer simply answers a thread you already hold, and the queue payload carried no notion of who spoke last — so the read model gains a derived `endUserSpokeLast` rather than widening what that flag means. It stays scoped to conversations you hold; extending it to unclaimed rows would sweep in every unanswered auto-mode thread.

  The queue's tally strip above the list is gone, along with its three strings in both locales. Each section already states its own count in its heading, so the strip restated them a second time before the list had even started.

  An empty "Needs your attention" drops its heading rather than announcing that nothing needs you; the queue reads as a list of work, and a section that is always present but usually empty is noise. Its message is deleted from both locales.

  A closed conversation offers a Reopen button instead of only stating that it is read-only, which left the dashboard with no way back from a close — the status endpoint already accepted `open`, nothing surfaced it. Both the mobile and desktop composers share one footer for that state.

  Returning to the queue works after reloading a conversation directly. The detail route passes its id as a prop, and the pathname match fell back to that prop the moment the URL became the queue's — so the back control rewrote the URL while the pane stayed put. The queue's own path is now authoritative over the prop, which only ever mattered on a reload since a client-side visit renders the queue route with no prop at all.

  The full-screen mobile composer no longer hides its own send button behind the keyboard. It was `fixed inset-0`, which measures the layout viewport — but an on-screen keyboard shrinks only the _visual_ viewport, so the actions sat underneath it and had to be scrolled to. The overlay now covers the whole layout viewport so nothing shows through beneath it, while an inner wrapper tracks `visualViewport` height and offset through CSS variables — collapsing to `display: contents` above the mobile breakpoint so the desktop composer keeps its original layout. The composer's header carries the conversation's subject and topic instead of just the customer's name.

  On mobile the conversation's own header is gone, and its title and topic move into the app bar beside the back arrow, which is the only chrome a phone has room for. The bar takes them through the same context the back action already travels on. Its detail line and identifier stay desktop-only.

  On mobile the shell was measured with `h-screen`, whose `100vh` ignores the browser's own chrome on iOS, so the conversation footer — "Claim to reply" — sat underneath Safari's toolbar and could not be tapped. The shell and the document body now measure in `dvh`. The conversation pane's back link also moves out of the column header into the app header, where it replaces the hamburger for the duration of the detail view, via a small context any page can use to publish a mobile back action.

- f781f5f: Follow-ups from the oversight code review. The conversation list pager's cursor now carries the needs-attention flag so resuming across the attention boundary drops no rows, and the list tiebreaker matches the cursor (id, not createdAt); the list and queue endpoints share one query parser and the invalid-status error carries the `conv_invalid:` prefix. The review pane surfaces a detail-load failure with a retry instead of spinning forever, the mobile full-screen editor gains dialog semantics (role, Escape to close, focus on open), and the queue's scroll fade is driven by a CSS variable so scrolling no longer re-renders every row. The learning page reports when past decisions fail to load and labels its published/dismissed counts as recent. `SetDraftReplyOpts` is exported from the runtime and reused by the in-process client, the nav-group extension helpers share one generic implementation, agent settings gating keys off `ACCOUNT_SETTINGS_HREF` instead of a URL suffix, and the live-now dot's halo derives from the accent token in both themes.
- f781f5f: Make taking over a claimed conversation actually take it over.

  `POST /v1/conversations/:id/take-over` called `ConversationClaimsService.claim()`, which
  throws `ClaimedByOtherError` the moment someone else holds a live claim — the one
  situation the endpoint exists for. So it was claim-if-free wearing a take-over label, and
  the dashboard's take-over button failed with `claim_held_by_other` in exactly the state it
  was built for. Four things promised displacement and only the service disagreed: the route
  name, the `conversation.taken_over` webhook, the button ("Take over to reply"), and its
  caption ("… owns this — taking over moves the claim to you").

  `claim()` now takes `force`, which reassigns the existing claim instead of throwing, and
  the control route passes it. The three other callers are deliberately left unforced: the
  implicit claim when a user sends a message swallows `claim_held_by_other` rather than
  quietly stealing a colleague's conversation, and the Slack action reports it as
  "someone beat you to it".

  A displacement writes an internal note — `authorType: 'system'`, `authorId:
'conversation-claims'`, `metadata.kind: 'claim_taken_over'` with `fromUserId` and
  `toUserId` — so the person who lost the conversation mid-reply can see who took it and
  when, instead of discovering it by failing to send. Refreshing your own claim and claiming
  a free conversation write nothing.

  Fixes a related gap the above would otherwise have widened: `conversation.taken_over` was
  only emitted on the insert path, after the early return for an existing claim, so it never
  fired for a real take-over. It now fires on a fresh claim and on a displacement, and stays
  silent for a plain TTL refresh, which is a heartbeat rather than an event.

  This was unreachable in single-user testing — a lone account can never produce a foreign
  claim — which is why it survived this long.

- f781f5f: Record an internal note when tagging a conversation changes how it gets answered.

  A topic's automation override beats the conversation's own mode, so classification can
  silently flip a conversation from auto-sending to draft-only mid-thread — the topic
  classifier runs a few seconds after the first message lands, which is late enough that
  one or two replies may already have gone out automatically. Nothing in the thread
  recorded the switch, so the composer simply stopped producing messages and the only
  evidence was a draft that stays invisible until someone claims the conversation.

  `conv_set_topic` now compares the effective agent mode either side of the write and, when
  it differs, appends an internal note — `authorType: 'system'`, `authorId:
'topic-automation'`, `metadata.kind: 'automation_mode_changed'` carrying `from` and `to`.
  It lands chronologically between the last auto-sent reply and the first draft, which is
  where someone hunting for the missing message actually looks.

  Two deliberate limits. The note fires on a _change_, not on the state: one on every
  draft-only conversation would be furniture within a week, while the transition is the
  thing no present-tense status chip can express. And it is internal, so
  `toRuntimeHistory` strips it before the model sees it — the agent cannot start deferring
  to review policy or mentioning it to a customer.

  Not addressed here: the replies that auto-send during the window before classification
  finishes still escape a `draft_only` topic. The note documents that leak rather than
  closing it.

- b085fe1: Keep a voice turn that transcribed no speech, so a call transcript never loses the beat that explains the next answer.

  A Threll call read as though the assistant answered a question nobody asked: it greeted the caller, then said "Hei Ola, velkommen til Threll.ai" with no caller turn in between. Nothing was out of order — `voiceTurnIndex` ran 0, 2, 3, 4 and Slack mirrored exactly that. Turn 1 was missing, and Slack's collapsing of two adjacent same-speaker posts into one block made the remainder look shuffled.

  Threll fixes a turn's position when the turn is _registered_, not when its text exists: a caller turn reserves its index and emits an interim, and the final follows when recognition resolves — with an empty string when it resolved to nothing, which is what happens when the caller is cut off mid-word. `ThrellAdapter` dropped every transcript event without text, so that turn vanished. It is now stored as a turn with an empty body and `metadata.voiceNoSpeech: true`, in its spoken position, in real time — no reconciliation pass and no late Slack post, because the empty final arrives on the same webhook stream as every other turn. An _agent_ turn with no text is still dropped; only a caller turn holds a slot worth showing.

  An empty body is the honest record, so the placeholder lives in the surfaces instead: Slack renders `_No speech transcribed_` (`chat.postMessage` rejects empty text), the dashboard drawer renders a muted italic line, the chat widget hides the turn from the visitor who lived through it, and the conversation-list preview skips empty bodies so a call ending on an unintelligible turn keeps its last real line. A silent turn is also not the visitor speaking last: `endUserSpokeLast` skips empty bodies, so the review queue stops offering "ask for a draft" on a turn that carries no question — which the runtime would refuse anyway. The conversation pane's own client-side computation of the same signal matches.

  `toRuntimeHistory` filters bodies that are empty after trimming — an empty user turn is both useless to the model and rejected outright by providers that refuse empty content blocks — and the conversation handler declines to reply when the newest public turn is a silent one, so a straggling final that lands after `call.ended` cleared `voiceActive` can't provoke a chat reply after a voice call.

- Updated dependencies [e464792]
- Updated dependencies [1a6de43]
- Updated dependencies [f781f5f]
- Updated dependencies [1378212]
- Updated dependencies [f781f5f]
- Updated dependencies [d443f42]
- Updated dependencies [356885c]
- Updated dependencies [f781f5f]
- Updated dependencies [f781f5f]
- Updated dependencies [b085fe1]
  - @getmunin/core@5.16.0
  - @getmunin/agent-runtime@5.16.0
  - @getmunin/db@5.16.0
  - @getmunin/types@5.16.0
  - @getmunin/inspector-app@5.16.0
  - @getmunin/mcp-toolkit@5.16.0
  - @getmunin/emails@5.16.0

## 5.15.0

### Minor Changes

- ef6e40e: Upgrade NestJS from v11 to v12 (`@nestjs/common`, `core`, `platform-express`, `testing` to 12.0.1; `@nestjs/schedule` 6 → 12; `@nestjs/swagger` 11 → 12).

  `@nestjs/cli` deliberately stays on v11. v12 of the CLI depends on `typescript@~6.0.2` and its `@nestjs/schematics` peer requires `typescript >=6.0.0`, which would drag TypeScript 6 into the workspace and — because `@getmunin/eslint-config` had no `typescript` of its own — silently bind `typescript-eslint` to a different compiler than the rest of the repo. The CLI has no peer on `@nestjs/core` and is only used for `nest build`, so keeping it on v11 decouples the TypeScript 6 decision from this upgrade.

  Nest 12 ships its core packages as native ESM, consumed here from CommonJS via Node's `require(esm)`. No application source changes were needed: the guard, interceptor, pipe and exception-filter contracts are unchanged in v12, `rxjs` stays on v7, and Express was already on v5 under Nest 11.

  Three dependencies have not yet published a Nest 12 peer range — `nestjs-zod`, `@nestjs/throttler` and `@sentry/nestjs` — so each gets an explicit `pnpm.peerDependencyRules.allowedVersions` entry instead of relying on the repo-wide `strict-peer-dependencies=false`. All three are metadata-only gaps; their runtime behaviour is exercised by the existing suites.

- c4bd6f4: fix(realtime): name why a widget socket was refused, and keep chat alive when identity is wrong

  A widget socket whose identity was rejected got a bare `401` with no body — indistinguishable from a bad widget key, and unreadable from a browser. The handshake now answers identity and origin refusals as `403` with the code in an `X-Munin-Error` header and a `{"code":"…"}` body (`identity_partial`, `identity_verification_failed`, `identity_required`, `origin_required`, `origin_not_allowed`); `401` now means only that the credential itself failed. The socket also accepts `verifiedExternalId` as an alias for its `externalId` param, so one field name works across the socket, the ingest body and the `x-munin-verified-external-id` header.

  The bundled widget no longer reconnect-loops forever on a rejected identity: after three handshakes that never open it drops the identity params, reconnects anonymously and warns on the console, so replies keep streaming while the secret is fixed. It re-arms the identity if the anonymous socket also fails to open (that is a network fault, not a bad hash), on the next `window.mn.widget.identify`, and on page load. `skill://conv/setup-chat-widget` now documents the socket params, the refusal codes, and the per-channel nature of the identity secret — an org with dev and prod widget channels has two secrets, and signing with the wrong one is what makes a widget send fine yet never receive.

### Patch Changes

- 3252cd1: Bump Next.js to 16.3.4 and other dependencies to their latest compatible minor/patch versions.
- e85d6d1: Make `POST /v1/conversations/email/relay` actually accept the 30 MiB it advertises, and stop throttling it per client IP.

  The controller checked the decoded message against a 30 MiB cap, but the global JSON body parser in `createApp` is capped at 4mb, and a base64 relay envelope is ~1.37× the message — so any email over roughly 3 MB was answered by Express with `413 request entity too large` before the controller ran. The relay path now gets its own route-scoped `express.json` parser mounted ahead of the global one, sized from the same constant (`EMAIL_RELAY_BODY_LIMIT_BYTES` = base64 expansion of `EMAIL_RELAY_MAX_RAW_BYTES` plus 1 MiB of envelope, ≈41 MiB) and setting `req.rawBody` the way Nest's `rawBody: true` does, so HMAC verification is unchanged. The global 4mb limit still applies everywhere else. A request on that path without an `x-munin-relay-signature` header is refused 401 before the body is read, so unsigned traffic cannot make the server buffer 40 MB per request.

  The controller was also declared with `throttle: true`, which applies the public per-IP throttle (60/min, 1000/hour). All customers' relayed mail arrives from the operator's one or two MX addresses, so that was a platform-wide ceiling of 1000 inbound emails per hour. The endpoint authenticates every request by HMAC, so the IP throttle is dropped.

- 4fae13c: fix(slack): stop the bridge spamming a channel when its mirrored thread was deleted

  Deleting a mirrored conversation thread in Slack turned the next conversation update into a channel-level repost loop. `chat.postMessage` does not reject an unknown `thread_ts` — it drops the reply into the channel root — so the thread reply (e.g. ":white_check_mark: _Conversation is resolved._") posted as a normal message, and the parent `chat.update` that ran afterwards failed with `message_not_found`, which is a retryable error: five attempts per delivery, each one reposting the reply.

  The parent is now synced before any thread reply, and a `message_not_found` there retires the conversation link and finishes the delivery terminally instead of retrying. Nothing is reposted into the channel, and the next event for that conversation starts a fresh thread parent through the normal lazy-link path. A revise of a mirrored message whose Slack message was deleted likewise finishes instead of retrying five times.

  Deletions also arrive as Slack `message_deleted` events on the `message.channels` subscription the app already holds, so the thread and message links are dropped as the operator deletes — no manifest change, no re-install. That closes the same hole on the message-mirroring path, where a reply into a deleted thread would otherwise keep landing in the channel with nothing to detect it.

- 776cec6: Slack now names a customer from their end-user identity when the contact row is bare.

  The Slack bridge resolved a customer's display name from `conv_contacts` alone — name, then email, then phone — and fell back to the literal "Customer" when all three were null. Every other read of a conversation goes through `ConvService.getConversation`, which falls back to the linked `end_users` row (`contactEmail: row.contactEmail ?? row.endUserEmail`). Two chains, one conversation, different answers.

  That gap is reachable on the widget's normal identity path. A visitor who chats anonymously first gets a contact row with no name or email; when they later verify, `findOrCreateContact` and `claimAnonymousIdentityInTx` stamp `endUserId` and `metadata.externalId` onto that row but never backfill `email` or `name`. The identity carries the address, the contact does not — so the dashboard showed the customer's email while Slack showed "Customer", with nothing misconfigured on either side.

  `loadConversation` now loads the linked end user and merges the two the same way the conversation DTO does, so the thread parent's `*From:*` line, the per-message speaker name and the Slack avatar initial all agree with the dashboard. "Customer" is once again reserved for a genuinely unidentified visitor.

- bbbb395: Scope the Threll webhook subscription to the selected worker

  Munin registered its Threll webhook without a `workerId`, so the subscription was account-wide: every worker on the account delivered `call.worker_request`, transcripts and tool calls into one Munin channel, and a second Munin channel on the same account could only be connected by deleting the first one's subscription. Threll supports worker-scoped subscriptions (worker-scoped wins over account-wide for sync events), so Munin now passes `workerId` on create, lists subscriptions filtered to that worker, and only treats a same-worker subscription pointing elsewhere as a conflict — a customer's own account-wide webhook is left alone. One Threll account can now back several Munin channels, one per worker.

  Repointing a channel at a different worker (or account) re-registers the subscription on the new worker and deletes the old one, and re-saving credentials for an unchanged channel replaces its own stale subscription instead of failing Threll's one-responder-per-sync-event check.

  Existing channels keep their account-wide subscription until their worker is changed or their credentials are re-entered; delete the account-wide subscription in Threll and re-save the channel to move it over.

- 2122850: A widget visitor's name and email now reach the identity and contact rows instead of being dropped.

  On a verified widget session, `ingest` and `startConversation` both call `claimAnonymousIdentityInTx` _before_ `findOrCreateEndUser`. The claim mints the end-user row through `findOrCreateVerifiedEndUser`, which stores an `externalId` and nothing else — so the `findOrCreateEndUser` call that follows always took its "existing row" branch, which only ever refreshed `metadata.locale`. The result: for an identity-verified visitor, `visitor.name` and `visitor.email` were silently discarded on every ingest, and `end_users.name` stayed null for the life of the identity. Only `PATCH /v1/widget/visitor` ever wrote them, which is why a live identity could carry an email (the visitor typed it into the email-capture card) but never a name.

  Three write paths now fill a blank field instead of ignoring it:

  - `findOrCreateEndUser` backfills `name` and `email` onto an existing identity from `input.visitor`, tagging `metadata.emailSource: 'visitor'` alongside the email the same way the insert path does.
  - `claimAnonymousIdentityInTx` copies `name` and `email` from the verified identity onto the contact row it claims, so a session that started anonymous stops being nameless the moment it is claimed.
  - The anonymous session-matched branch of `findOrCreateContact` accepts a name or email that arrives mid-session, which previously only updated `endUserId`.

  Every one of these fills nulls only — a value already on the row always wins, so nothing a human typed gets overwritten by a page-supplied claim.

  `end_users_org_email_uq` is unique on `(org_id, lower(email))`, so every path that writes an identity email now checks for another identity holding that address first and skips rather than throwing: two people sharing an inbox must not fail an ingest.

  That check also fixes a live crash in `setVisitor`. The widget's email-capture card posts `PATCH /v1/widget/visitor`, which wrote `end_users.email` unguarded — so a visitor typing an address another identity already held hit the unique index, poisoned the request transaction, and got a bare `500` at commit, past any in-handler catch. The contact row still takes the address either way (`conv_contacts.email` has no unique constraint), so the operator can always reply; only the identity write is skipped. Silently, and deliberately: letting an anonymous visitor's self-reported address overwrite a verified identity's would be an identity-takeover primitive, and failing the call would break the legitimate shared-inbox case.

- a5145ad: A widget session credential alone no longer mutates an identity-verified visitor's conversation.

  Three widget endpoints gated their ownership check on the caller's own claim:

  ```ts
  if (identity.mode === 'verified') {
    // …compare contact.metadata.externalId against identity.externalId
  }
  ```

  Present no identity headers and the branch never runs. On a channel where `requireVerifiedIdentity` is `false` — the default, and the only configuration where verified and anonymous sessions coexist — `verifyIdentity` returns `{ mode: 'anonymous' }` rather than throwing, so a caller holding nothing but a `sessionId` skipped the check entirely and was treated as the session's owner. `PATCH /v1/widget/visitor` would then rewrite the `conv_contacts` row of an identity-verified person, and `end_users.email` with it; the two voice paths would start a call and post call events on their conversation.

  The session id is a bearer credential by design, but it is a weaker one than the identity HMAC, and it was buying identity-owner authority.

  The check is now driven by the state of the row being written rather than by what the caller volunteered: a contact claimed by a real `externalId` (anything that is not an `anon:…` placeholder) requires a matching verified identity, and an unclaimed contact stays open to the anonymous session that owns it. `assertContactIdentityOwnership` is shared by all three sites so they cannot drift apart again. The verified-caller branch is unchanged — only the previously unguarded anonymous path is refused, with each endpoint keeping the error code it already returned (`session_not_owned`, `conversation_identity_mismatch`).

  The bundled widget is unaffected: `setVisitorEmail` and `voiceStart` already attach `verifiedExternalId` + `userHash` from a live `getIdentity()` closure, which is populated both from the server-rendered embed attributes and after a runtime `window.mn.widget.identify()`. A custom server-to-server integration that patches a verified session without replaying the identity pair will now get a 403 and must send it.

- 5f4e118: Document the widget's visitor-profile attributes in `skill://conv/setup-chat-widget`.

  `data-munin-visitor-name`, `-email`, `-meta` and the `data-munin-meta-<key>` shorthand have been in the bundle and on the docs site, but not in the skill — so an agent provisioning a widget from `skill://conv/setup-chat-widget` alone had no way to know a name could be supplied, and shipped embeds that never sent one.

  The gap has teeth because identity verification carries an `externalId` and nothing else. A verified visitor with no `data-munin-visitor-name` still gets an unnamed contact row, and every customer-facing surface falls back through name → email → phone — so the dashboard, the Slack mirror and outreach all end up showing a raw email address, or a generic placeholder when there is no email either. The new section says so, and §2's server-to-server "Visitor enrichment" now gives `visitor.name` the same treatment it already gave `visitor.email`.

- Updated dependencies [883a9f2]
- Updated dependencies [3252cd1]
  - @getmunin/agent-runtime@5.15.0
  - @getmunin/core@5.15.0
  - @getmunin/db@5.15.0
  - @getmunin/emails@5.15.0
  - @getmunin/inspector-app@5.15.0
  - @getmunin/mcp-toolkit@5.15.0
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

- 701413c: Scope a dashboard session's organization per request instead of per account

  The active organization was a single account-wide flag (`org_members.is_default`) that every `/v1/*` request re-read, while the dashboard read the organization name once at page load and cached it. Switching organizations in one tab therefore changed what every other open tab was served, without changing what those tabs displayed — a stale label sitting on top of another organization's data. The same applied to a second browser or device, so no tab-local mechanism could have fixed it.

  Session credentials now accept a requested organization. `CredentialResolver.resolveSessionToken` takes an optional organization id, checks it against the caller's memberships, and refuses with `OrgAccessDeniedError` when it isn't one — it never quietly serves a different organization instead. The control-plane guard reads that id from an `x-munin-org` request header on the session-cookie path only, so API keys and OAuth tokens stay bound to the organization they were issued for, and it maps the refusal to a `403` carrying `code: org_access_denied`. Every authenticated response now echoes the organization that served it in an `x-munin-org` response header (exposed through CORS), and the realtime websocket takes the same id as an `orgId` connect parameter.

  On the client, the dashboard keeps its organization in `sessionStorage`, which is per-tab: a tab pins itself to whichever organization served its first response and stays there, so `is_default` now only decides where a _new_ tab starts. `api()` sends the pin, adopts the served organization when it has none, and — if the pin is refused, which is what a user switching accounts in the same tab looks like — drops it and retries once, so recovery is invisible rather than a wall of errors.

  This is the transport half of the fix. Until the organization also appears in the dashboard URL, server-rendered layouts still read `is_default`, so a tab pinned elsewhere can briefly render the account-wide organization name before the client corrects it.

### Patch Changes

- 12fe29d: Strip quoted history from inbound email replies that Gmail formats in a Nordic locale.

  `stripQuotedReplyText` missed two things that combined to leave a full quoted thread in the
  stored message body. First, the only Norwegian attribution pattern assumed a leading "den",
  so Gmail's date-first form ("ons. 26. aug. 2026 kl. 14:05 skrev Support <s@x.example>:")
  matched nothing — and Gmail hard-wraps that line at 76 columns, putting the address's closing
  `>:` on its own line, which defeated the end-of-line anchor regardless. Second, the heuristic
  fallback scans up from the end of the message over quoted lines, so it bailed immediately when
  the sender's client placed their signature _below_ the quote rather than above it.

  Attribution lines are now matched with their quote markers removed (so a nested
  `> On … wrote:` is recognised too), a wrapped address is rejoined before matching, date-first
  Nordic attributions are recognised when the line also carries a time of day, and the trailing
  scan retries above a signature block. A quote cut no longer swallows a signature that sat
  below the quote — it is re-attached so the signature split still records it — and an
  attribution on the very first line no longer reduces the whole message to `(no body)`.

- Updated dependencies [a5acd6c]
- Updated dependencies [80d6f34]
- Updated dependencies [701413c]
  - @getmunin/types@5.14.0
  - @getmunin/db@5.14.0
  - @getmunin/core@5.14.0
  - @getmunin/agent-runtime@5.14.0
  - @getmunin/inspector-app@5.14.0
  - @getmunin/mcp-toolkit@5.14.0
  - @getmunin/emails@5.14.0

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
- Updated dependencies [447b2b8]
  - @getmunin/db@5.13.1
  - @getmunin/core@5.13.1
  - @getmunin/agent-runtime@5.13.1
  - @getmunin/mcp-toolkit@5.13.1
  - @getmunin/types@5.13.1
  - @getmunin/inspector-app@5.13.1
  - @getmunin/emails@5.13.1

## 5.13.0

### Minor Changes

- a990278: A KB document's canonical URL is now a field, `sourceUrl`, instead of a tag only the website importer could read.

  The importer recorded where a page came from as a `source-url:<url>` tag — a convention private to `web-import.handler.ts`. Nothing else could use it: `kb_search` returns no tags at all, so an agent that wanted to link a customer to the page behind an answer had to fetch each cited document separately, and prefix-parsing a jsonb array is not a contract worth teaching a model. `kb_search`, `kb_get_document`, `kb_get_document_by_slug`, `kb_list_documents`, `kb_export` and `kb_import` now all carry `sourceUrl`, and `kb_create_document` / `kb_update_document` accept it — validated as an absolute http(s) URL, capped at 2048 characters. On update, omitting it keeps the current value and `null` clears it. It is provenance rather than content, so it is not versioned: `kb_restore_version` leaves it alone.

  This generalises past website import. A hand-written document can now point at the canonical help-centre page it mirrors, which the tag convention could not express because nothing but the importer read tags.

  The website importer writes the field and stops writing the tag. `candidateUrls` — the re-crawl and prune path — reads the field first and falls back to the tag, so documents imported before this keep revalidating correctly whether or not the backfill has run. Migration `0081_kb_document_source_url` adds the column and lifts existing tags into it (under `app.bypass_rls`, since `kb_documents` is FORCE RLS and the app role is not a superuser). The tag itself is left in place; the next re-import rewrites tags without it.

  The seeded system prompt now tells the agent to link to `sourceUrl` when a document it used has one, and never to assemble a URL itself. Orgs created before this keep the prompt they were seeded with — patch `agent-runtime/system-prompt` per org to pick up the new wording.

### Patch Changes

- 36b5a46: cms_update_collection can now toggle `localized`, so a collection created without it is no longer a dead end for translation.

  `localized` was settable only at creation time even though nothing in the write or delivery path branches on it — every entry already carries a `locale` and a `translationGroupId` regardless — so the flag was declarative metadata that could not be corrected. An org that had authored a collection with `localized: false` had no path to translating those entries through MCP short of recreating the collection and migrating every entry.

  The patch now accepts `localized`. Turning it on is a metadata-only write: existing entries keep their slug, locale, translation group and version. Turning it off is refused with `cms_localized_conflict` while the collection holds entries in more than one locale, so a collection cannot claim to be single-language while serving four.

  `skill://cms/design-collection` said flipping was possible and lossy in both directions; it now describes what actually happens, and `skill://cms/localize-entry` gained the flip as an explicit step before fanning out translations.

- Updated dependencies [a990278]
  - @getmunin/core@5.13.0
  - @getmunin/db@5.13.0
  - @getmunin/agent-runtime@5.13.0
  - @getmunin/mcp-toolkit@5.13.0
  - @getmunin/types@5.13.0
  - @getmunin/inspector-app@5.13.0
  - @getmunin/emails@5.13.0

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

- Updated dependencies [1836666]
- Updated dependencies [c7039b9]
  - @getmunin/db@5.12.0
  - @getmunin/agent-runtime@5.12.0
  - @getmunin/inspector-app@5.12.0
  - @getmunin/core@5.12.0
  - @getmunin/mcp-toolkit@5.12.0
  - @getmunin/types@5.12.0
  - @getmunin/emails@5.12.0

## 5.11.0

### Minor Changes

- 9d09f89: Show on each data-connection card who can actually reach it.

  The Integrations page listed every connector in one undifferentiated section, so nothing told an operator that connecting Bing Webmaster Tools exposes no surface at all to the customer-facing chatbot, while connecting Gastroplanner lets customers cancel their own bookings. That is a material fact when you are about to hand a vendor credential over.

  Audience is a property of the domain's tool surface, not of the vendor, so it is derived from `ConnectorDomain` in the backend (`audienceForDomain`) and carried on both the vendor and connection DTOs rather than recomputed in the dashboard. `commerce` and `bookings` ship admin tools and a self-service half, so they read "Customers + team". `seo` is admin-only — its five `seo_*` tools are `audiences: ['admin']`, `seo:read` is absent from both `CONNECTOR_DOMAIN_SCOPES` and `SELF_SERVICE_SCOPES` — so it reads "Team only". Custom MCP servers are proxied only into end-user agent sessions, so they read "Customers only".

  No enforcement changes: the audience gate, the connector scope map and the delegated-token scope allow-list already decided this. The badge only makes the existing decision visible.

- e055fa3: Teach the connector trunk to authorize by OAuth redirect, not just static credentials.

  `ConnectorAdapter` modelled one kind of credential: something a human pastes into the `/connect/credentials` form once. That covers Shopify, Magento, Gastroplanner and Bing, and it cannot express a vendor that hands out a short-lived access token behind a redirect. Adapters now declare an optional `oauth` capability (`authorizeUrl` / `exchangeCode` / `refresh` / `revoke`) and the trunk drives the rest: `connectors_get_authorize_url` mints an HMAC-signed state, `/v1/connectors/oauth/callback` exchanges the code, and `ConnectorOAuthService` owns the tokens from there. Adapters without the capability are untouched.

  **The redirect was the easy half.** A refresh is a write on a read path: it happens while a read tool is running, inside that request's tenant transaction, and the new refresh token has to survive even when the vendor call it enabled then fails. So refreshes run in their own root-db transaction under `SELECT … FOR UPDATE` on the connection row, re-reading the grant inside the lock so a parallel instance that already refreshed wins rather than both racing to burn the same token, with an in-process single-flight map collapsing concurrent callers in one process.

  The same reasoning has a sharper edge that a test caught: marking a connection `expired` must happen in a **separate committed** transaction. Doing it inside the transaction that then throws rolls the marker back along with the error, so a dead grant would look healthy on the next call and re-fail forever. Refresh failure is now a two-phase operation — release the lock, commit the state change, then raise `connectors_expired` telling the operator to reconnect.

  **Two things this changes for every connector.** `credentialState` grows from `active | pending` to `active | pending | expired | revoked`, and `config.oauth` becomes reserved for the trunk — adapters must not touch it. Since `buildStoredConfig` returns a whole new config, the trunk re-attaches the grant after calling it; `publicConfig` being an allow-list is what already keeps token ciphertext out of DTOs, and the `pending` branch of the connection DTO now strips the grant explicitly rather than dumping raw config.

  An OAuth connection stays `pending` even once its client secret is stored, because a client secret alone can't call the vendor — so `applyCredentials` no longer runs a connection test it would certainly fail, and instead points at the authorize step. `connectors_delete_connection` revokes the grant at the vendor before deleting the row, and treats a vendor that has already dropped it as success, since the local tokens are gone either way.

  Self-hosters can't use Munin's OAuth client, so client id and secret are per-connection config fields rather than deployment env vars.

  Two smaller improvements fall out. `connectors_list_vendors` reports which vendors are `oauth`, so an agent can tell the two setup paths apart before creating anything. And `resolveScope` no longer claims "no active connection configured" when one exists but is unusable — it names the connection and its state, so "expired, reconnect it" stops reading like "you never set this up".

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

- 26364fd: `settings.liveUrl` now accepts a per-locale map, not just one template.

  `{locale}` substitutes the locale code as Munin stores it — `nb-NO`, not `no` — so a site that spells its paths `/no/blog/…` had no way to express its live URL and every publish announced without a link. A collection can now map locale code to template, with an optional `default` for the rest:

  ```jsonc
  {
    "liveUrl": {
      "default": "https://www.example.com/en/blog/{slug}",
      "nb-NO": "https://www.example.com/no/blog/{slug}",
      "sv-SE": "https://www.example.com/sv/blog/{slug}",
    },
  }
  ```

  Keys match case-insensitively. A locale named by neither the map nor `default` publishes without a link, which is how a locale that is not on the site yet stays out of the announcement. A plain string still means one template for every locale, so nothing configured today changes.

- c8ed388: Add a search-console connector domain (`seo`) with Bing Webmaster Tools behind it.

  Munin's analytics answer the post-click half of a traffic question — which pages got viewed, where visitors came from, what they searched for on the site and found nothing. A search console answers the pre-click half: what people typed, how often the site was shown, and where it ranked. The point of connecting one is that the same agent can then act on the gap, because Munin already owns the fix (`cms_update_entry`, `kb_create_document`) and now owns a write verb to ask for a recrawl. `skill://seo/improve-search-performance` walks that loop end to end.

  Five admin-only tools on the new `seo:read` / `seo:write` scopes: `seo_list_properties`, `seo_list_queries`, `seo_list_pages`, `seo_inspect_url`, and `seo_submit_urls`. No self-service half — no end user asks about impressions or average position — and no DB work: `connector_connections.domain` is free-text `varchar(32)` and its RLS policy is domain-agnostic, so the new domain is a union widening, not a migration.

  Three things this design commits to, all consequences of search-console data behaving unlike every connector already in the trunk:

  **Reads stay live; nothing is cached.** Bing publishes no per-day ceiling on `GetQueryStats`-style reads (throttling exists and surfaces as `ErrorCode` 4, now mapped to a `502` naming the throttle rather than a bare `500`), so there is no quota argument for persisting vendor data. The real constraint is shape, not volume: `GetQueryStats` takes no date-range parameters and returns every week Bing holds on each call, so windowing and top-N truncation happen in the adapter. Trend-over-time would need history the vendor won't hand over retroactively, and that is a deliberate feature with its own table — not an optimization to smuggle in here.

  **The window reported is the window covered.** Bing aggregates into whole weeks ending Friday and lags 2–3 days, so results are aggregated per query across the requested range — impressions and clicks summed, `avgPosition` weighted by impressions — and the response carries the range actually covered, `null` when nothing fell in range. Echoing back the requested `from`/`to` would have read as precision the data doesn't have.

  **Cardinality is new.** A commerce connection is one store; a search-console connection is one account holding many verified properties. So every verb takes a `siteUrl`, resolved the way `connectionId` already is: omit it when unambiguous, and when several are verified the error names them. `seo_submit_urls` additionally refuses URLs outside the resolved property, and pre-checks the vendor's remaining daily and monthly quota so an over-budget batch is rejected whole rather than partially submitted — a client error, not a gateway error.

  Adding `'seo'` to `ConnectorDomain` deliberately breaks the exhaustive domain map behind the voice self-service tool gate. That map now enumerates self-service domains only, so an operator-facing domain cannot reach an end-user surface by being forgotten; `seo:*` scopes are likewise absent from `SELF_SERVICE_SCOPES` and `CONNECTOR_DOMAIN_SCOPES`.

  Google Search Console fits the same `SeoAdapter` contract but is not included: it is OAuth-only, and `ConnectorAdapter` models static credentials exclusively — no authorize redirect, no refresh rotation, no revocation. That belongs in the trunk as its own change, where the hard part is not the redirect but that a token refresh is a write on a read path inside the request's tenant transaction.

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

### Patch Changes

- adf6c2b: Validate `source` and `readDepth` on analytics import instead of letting Postgres reject them.

  `analytics_import` (and `POST /v1/analytics/import`) accepted `source` as any string up to 8
  characters, but `analytics_view_events` has a check constraint allowing only `pixel`, `beacon` or
  `tracker`. Importing a plausible-looking value such as `web` passed schema validation and then
  failed inside the database, surfacing as `500 Internal server error` with no indication of which
  field was wrong — during a bulk import of hundreds of events, with nothing written.

  The enum already existed in `analytics.tools.ts` as `ViewSourceSchema` and was applied to all six
  read filters, but never to the import path — the one place the value comes from the caller. It now
  lives in `ingest-fields.ts` alongside the other shared ingest boundary helpers, so the MCP tool and
  the HTTP controller validate against one definition. `readDepth` had the same gap and is now bounded
  to 0–100 to match its own check constraint. Both boundaries now return a validation error naming the
  field.

- 0106285: A public reply now retires the pending handover draft, and every conversation opens in one drawer that shows the whole thread.

  An agent that answers and escalates in the same turn writes its `suggestedReply` before the public reply goes out. The runtime used to clear that draft only when the two strings matched exactly, so a paraphrase survived: the customer had already been answered, but the dashboard still opened with the near-identical draft loaded in the composer, one keypress from a duplicate message.

  The rule is now structural and lives in `ConvService.sendMessage`, where it holds for every MCP host and for humans too: a draft is a proposal for the _next_ outbound message, so any public message from an agent or a teammate retires it to `metadata.kind: 'draft_reply_superseded'` with a `supersededByMessageId` link. The row stays in the API for audit, the composer stops offering it, and `preserveAttention` still keeps the conversation flagged for a human. The runtime's string comparison is gone, and both `conv_request_handover` and `conv_request_human` state the retirement rule in their descriptions.

  The dashboard's two conversation drawers are now one. A flagged conversation used to open a review drawer showing the last customer message and a draft with no surrounding thread — while the same conversation opened as a full chat from the recent-conversations list. The merged drawer always renders the thread — minus drafts, which belong in the composer rather than the transcript, so a retired suggestion no longer shows up as an internal note next to the near-identical reply that retired it — and a pending draft prefills the composer under an "ai suggestion · edit before sending" banner with a discard action, so the operator sees what the agent already said before deciding what to add. Sending keeps passing `fromDraftId`, so an unedited approved draft still queues no curation pass and an edited one still curates the delta.

  Sending no longer claims the conversation implicitly — **Take over** is now the only thing that claims it. The live card marks conversations the agent has already answered since the customer's last message.

- ca3c846: Refuse ambiguous legacy identity hashes on `/v1/a/identify` and log a deprecation warning for the rest.

  The pre-`mn.identity.v1` payload is the bare concatenation `${externalId}:${visitorId}`, which admits more than one field split whenever either field contains a colon: a signature minted for `("tenant:7", "vid")` also verifies for `("tenant", "7:vid")`, so a visitor holding one legitimately signed hash could re-bind it with the field boundary shifted and attach their browser to a different external id. Legacy hashes whose fields contain a colon are now rejected with `identity_hash_ambiguous`; colon-free legacy hashes (which have exactly one valid split) keep verifying but log `identify.legacy_hash` naming the tracker, so operators can see who still signs the old payload before the fallback is removed. Signatures over the length-prefixed `mn.identity.v1` payload are unaffected.

- e8a76f0: Render message bodies mirrored into Slack as Slack mrkdwn instead of raw markdown.

  Agent replies are written in markdown, but Slack's mrkdwn is a different dialect: it
  reads `*bold*`, not `**bold**`, and has no link, heading or list syntax at all. The
  bridge previously only HTML-escaped the body, so a mirrored reply showed literal `**`
  around every bold span, `[label](url)` link pairs and `###` heading markers.

  `markdownToMrkdwn` now converts before posting: `**bold**`/`__bold__` → `*bold*`,
  `*italic*` → `_italic_`, `~~strike~~` → `~strike~`, headings → a bold line,
  `[label](url)`/`![alt](url)` → `<url|label>`, bullets → `•`/`◦`/`▪` by nesting depth,
  task items → `☐`/`☑`, and horizontal rules are dropped. Code spans and fenced blocks
  are held aside so emphasis inside them survives untouched, and fence language hints
  are stripped because Slack renders them as body text. Conversion covers mirrored
  conversation messages (both the unfurled and author-labeled variants) and outreach
  draft bodies in approval cards.

  Body truncation is now link- and fence-aware: it backs off a cut that would land inside
  a `<url|label>` span or a trailing HTML entity, and closes a fence left open by the cut.

- Updated dependencies [2169915]
- Updated dependencies [0106285]
- Updated dependencies [9991922]
- Updated dependencies [8ebf92a]
  - @getmunin/agent-runtime@5.11.0
  - @getmunin/core@5.11.0
  - @getmunin/db@5.11.0
  - @getmunin/inspector-app@5.11.0
  - @getmunin/mcp-toolkit@5.11.0
  - @getmunin/types@5.11.0
  - @getmunin/emails@5.11.0

## 5.10.0

### Minor Changes

- 3136f2b: KB curation now triggers on what a human changed in an agent draft, not on the fact that they sent it.

  In `draft_only` mode the runtime hands over on every turn, so every approved reply resolved a handover and queued a curation pass. The draft had been assembled from the KB by `kb_search`, so the pass kept proposing documents built out of information the KB had just supplied — a near-duplicate of whatever document fed the draft.

  Sending a draft from the dashboard now passes `fromDraftId`. The backend looks that draft up, compares the two bodies itself (whitespace-normalised, so a reflow is not an edit) and stamps `metadata.approvedDraft` — `{ draftMessageId, draftBody, edited, retrievedDocumentIds }` — on the sent message. An unedited approved draft queues no pass at all: it is positive evidence the KB already covered the question. An edited one queues a pass in delta mode, pointed at the draft and the sent message so it curates the change rather than the reply. A human answering without going through a draft is unchanged, and still curates as a gap.

  The draft the human sent is retired to `metadata.kind: 'draft_reply_sent'` with a link to the message it became, instead of being deleted by the next draft — so the before/after pair survives in the thread. The runtime also records which KB documents it retrieved while drafting (`kb_search` hits, capped at 8), which is what lets a later edit be traced back to the document that carried the wrong fact.

  `skill://kb/review-content` gained a delta mode with a classification table: formatting, tone and personalisation edits file nothing; a changed fact, an added caveat or a withdrawn claim file one candidate covering the change alone.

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

- 58f255d: Announce CMS publishes in Slack, with a link to the rendered article.

  Publishing an entry now posts a one-line announcement into Slack — the entry's title, its collection and locale, and a link to the live article. It rides on the existing `cms.entry.published` event through the `WebhookDispatcher` sink and the `slack_deliveries` queue, so scheduled publishes announce when the schedule worker promotes them, and a failed post retries with the same backoff as every other Slack delivery. No buttons: a publish is news, not a decision, so it is not an approval-style message and records no notification link.

  Routing follows the pattern the approvals channel established: `slack_set_routing` takes a new `purpose: "content"`, and announcements fall back to the default channel when it is unset.

  The article link needs a per-collection template, because Munin does not render the customer's frontend — the same reason `settings.previewUrl` exists for drafts. `settings.liveUrl` is its published-side sibling: `https://www.example.com/{locale}/blog/{slug}`, with `{slug}`, `{locale}` and `{collection}` percent-encoded on substitution. A template that doesn't resolve to an `http(s)` URL is ignored rather than throwing — an announcement is a side effect of publishing, and a typo in a collection setting must not fail the publish. Without a template the announcement still posts, just without a link.

  Two supporting changes to the `cms.entry.published` payload, which webhook subscribers also see:

  - `title` and `url` are now included — `title` reads the entry's `title`, `headline`, `name` or `heading` field (in that order) and falls back to the slug; `url` is the resolved `liveUrl` or `null`.
  - `previousStatus` records what the entry was before the transition. Re-publishing an already-published entry is a no-op status change, and Slack skips it rather than announcing the same article twice; a static-site rebuild hook can use it the same way.

### Patch Changes

- b8690cb: Fix `DELETE /v1/tokens/:id` for OAuth agents. The handler recognised OAuth refresh-token rows by an `orft_` id prefix, which only Drizzle's column default produces — BetterAuth's OAuth provider writes those rows through its own adapter with its own id generator, so live rows never carry the prefix. Every revoke therefore fell through to the unrelated `tokens` table, matched nothing, and returned `token <id> not found`, making the Revoke button on the Agents page fail for all connected agents. Revoke now looks the id up in `oauth_refresh_token` first and only falls back to the `tokens` table when there is no match, so wrong-org callers still get a 404.

  The existing integration test passed because it seeded rows through Drizzle and asserted the prefix; it now seeds BetterAuth-shaped ids and reproduces the production 404.

  Fix the same wrong assumption in `GET /v1/usage/by-agent`, which filtered audit actor ids down to those starting with `usr_` before resolving them against `users`. No BetterAuth-created user id carries that prefix either, so the lookup always came back empty: OAuth agent rows lost the authorising person's sub-label, and a dashboard user's own calls were listed under their raw 32-character id instead of their name. The lookup now runs against every actor id, as the activity feed already did. Its test seeded users through Drizzle too and is likewise switched to BetterAuth-shaped ids.

- 2e95f5e: Surface scheduled CMS publishes on the dashboard, alongside the scheduled outreach sends that were already there, and let both be opened read-only.

  Scheduled CMS entries were invisible in the dashboard. `CmsService.listDraftEntries` only ever returned `status='draft'`, and the dashboard has no CMS browsing page — the queue drawer is the sole CMS surface. So the moment an operator scheduled a draft from that drawer it vanished from the product: no way to see that a publish was pending, no way to check the date, no way to call it off. It reappeared only when the worker published it. `listScheduledEntries` now backs a `queue.cmsScheduled` array on `/v1/inbox`, ordered soonest-first.

  The old `ScheduledSendsSection` becomes `ScheduledSection`, covering both kinds in one chronological list so "scheduled" reads as one concept rather than an outreach quirk. Rows show a relative countdown rather than a timestamp — "in 4h" is what you scan an agenda for, and the exact time is one click away in the drawer's standing-order strip — so `useRelative` gains a future-facing `useCountdown` sibling; the existing helper only subtracts in one direction and reports every future timestamp as "just now".

  The queue section is renamed **Waiting on you** (nb: _Venter på deg_). "Queue" named the data structure rather than the reader's relationship to it, and the new name earns its place by contrasting with Scheduled: waiting on _you_ versus waiting on the clock — the same distinction the read-only drawer draws with "nothing to approve — this runs on its own". "Needs your attention" was the other candidate and was rejected for overclaiming against Live Now, which sits directly above it and genuinely does need attention first. `dashboard.overview.queue.empty` ("Queue is clear") was removed rather than reworded: nothing has ever rendered it, and its `<accent>` markup had no chunk renderer on this surface.

  Both the queue and scheduled rows drop the per-kind `Pill` for a fixed-width cell holding a shape glyph and a short mono code (`KB`, `CRM`, `OUT`, `CMS`, `FBK`). The pill's width tracked the length of its label, so every title started at a different x and the eye had no edge to run down — the badge was decoration paid for in scannability. The glyphs (hollow circle, diamond, filled circle, square, triangle) are inline SVG rather than `■ ● ○ ◆` text, which falls back to different fonts per platform and breaks both the size and the baseline in a column whose only job is alignment. Shape is pre-attentive and encodes without relying on hue, so the modules separate at a glance and stay separable for colourblind readers. Pills stay in the drawers, where there is one and nothing to align against.

  The two sections are one grid: same code cell, same title x, same right-aligned time column, so the eye keeps both edges scrolling from one to the other. An earlier pass led the scheduled rows with a wide date rail, which read well in isolation but put the two sections' titles ~285px apart and made them look like unrelated tables.

  Rows open a read-only drawer that reuses the CMS and outreach drawers behind a `readOnly` prop, so the content renders through exactly the code that renders it for review. The read-only state is marked three ways, because a drawer that looks editable invites typing: a cobalt SCHEDULED pill in the header, a standing-order strip above the content stating what fires and when, and a footer with no accent-filled primary — every other drawer in the dashboard leads with one. `⌘↵` is inert there.

  Calling off a scheduled publish returns the entry to `draft` and puts it back on the review queue, mirroring the existing outreach cancel; unlike outreach it takes no reason, since nothing left the building. `GET /v1/cms/drafts/:id` already resolved scheduled entries, so the drawer needed no new read endpoint — only `POST /v1/cms/drafts/:id/unschedule`, which rejects an entry that is not scheduled rather than silently drafting a published one.

  Two fixes found along the way:

  `CmsService.transition` did not clear `scheduledAt` on the `draft` branch, only on `published` and `archived`. The `publish-entry` skill already told agents to `cms_unpublish_entry` "to clear the schedule" — that is now true rather than aspirational. Without it an unscheduled entry keeps a stale timestamp, harmless to the worker (it filters on status) but a phantom date to anything reading the column.

  The dashboard's realtime filter did not match `cms.entry.*`, so a scheduled publish firing left the list stale until the next full load. Already true for the CMS drafts queue before this change.

- 12d3b36: Mirror voice conversations into Slack in turn order, and stop Slack serving a stale cached avatar.

  A voice call's Slack thread showed the agent answering questions before they were asked: agent turns were hoisted above the caller turns they replied to, and two consecutive caller lines came out swapped. The stored data was never wrong — `conv_get_conversation` returned the same call in the right order, with `created_at` values already strictly increasing in `metadata.voiceTurnIndex` order.

  The order was lost at delivery time. A Slack thread is append-only, so the order the bridge worker drains `slack_deliveries` in _is_ the order a reader sees, and the drain ordered by `created_at` — the enqueue time, i.e. when the vendor's webhook arrived. Webhook arrival order is not turn order for a voice transcript: an agent turn finalizes as soon as it is spoken, while the caller turn that prompted it is still being finalized by ASR, so the reply is enqueued first. (The apparent grouping of two agent turns into one block is Slack's own collapsing of adjacent same-username posts — correct behavior applied to a wrong order.)

  `slack_deliveries` now carries the mirrored message's own position instead: `order_at` is the message's `created_at` and `order_seq` its `metadata.voiceTurnIndex`, both stamped by the event sink at enqueue time, and the drain's head-of-line gate and `ORDER BY` key on `(order_at, order_seq, created_at, id)`. `voiceTurnIndex` is the authoritative sequence when two turns share a timestamp; leading with `order_at` keeps rows that mirror no message — status changes, assignments, handovers, the voice-call-started note — at the real-time position they happened, rather than pushing every non-turn event to one end of the thread. Existing rows are backfilled from `created_at`, which reproduces the ordering they have today, and non-voice conversations keep ordering by message `created_at`.

  On the ingestion side the `turnIndex` fallback used when a transcript event omits one counted every message in the conversation, so it drifted on any non-transcript row and could hand two concurrent turns the same index — which then produced two identical synthetic timestamps. It now takes `MAX(voiceTurnIndex) + 1` over the turns of that call.

  Separately, a caller identified only by a phone number still rendered the pre-4.66 single-dot avatar in Slack even though the `user-round` icon shipped weeks ago and the endpoint serves it correctly. Slack's image proxy had cached the old bytes against `/v1/slack/avatars/default.png`, which is sent `cache-control: immutable, max-age=31536000` — so it never re-fetched. Avatar URLs are now content-addressed (`default.<8-hex>.png`), so changing an icon changes its URL; the un-hashed paths keep serving so avatars in already-posted threads don't break.

- b8690cb: Classify and name API-key callers in the activity feed from the key itself. `actorKind` was guessed from the actor id's prefix, which mapped every `akey_*` caller to `widget` — so admin service keys were reported as widgets on `GET /v1/activity`, and they carried no `actorLabel` at all, leaving the feed to show a truncated raw id. Actor resolution now reads `api_keys`, labels the row with the key's name, and derives the kind from its type (`widget` / `track` → `widget`, everything else → `agent`).

  Drop the dead prefix branches from the same classifier. `usr_` never matched a BetterAuth-created user (those ids resolve through the `users` lookup first anyway) and `agt_` existed only in test fixtures.

  Give the synthetic actors a kind instead of reporting them as `unknown`: the in-process agent runtime (`agent-host:<org>`, `agent-host:<org>:<end user>`) is an `agent`, and the scheduler and read-tracker actors are `system`. The classifier now lives in `@getmunin/types` as `actorKindFromId`, alongside named constants for each synthetic actor id, so the server and the dashboard's realtime fallback cannot drift apart and the code that mints these ids shares the string with the code that reads it. `GET /v1/activity` had no test of its own; it now covers both key kinds, a BetterAuth user id, the runtime actors, the system actors, and an unplaceable id.

- Updated dependencies [3136f2b]
- Updated dependencies [3136f2b]
- Updated dependencies [3136f2b]
- Updated dependencies [12d3b36]
- Updated dependencies [b8690cb]
  - @getmunin/agent-runtime@5.10.0
  - @getmunin/core@5.10.0
  - @getmunin/inspector-app@5.10.0
  - @getmunin/types@5.10.0
  - @getmunin/db@5.10.0
  - @getmunin/mcp-toolkit@5.10.0
  - @getmunin/emails@5.10.0

## 5.9.0

### Minor Changes

- 2e00517: Remove `conv_create_channel`. It took `config` as a free-form object and persisted it verbatim, with no per-type validation, no encryption and no credential slots — so an email channel created through it read as complete in `conv_list_channels` and was unusable: the stored config failed the schema every later read applied, the credential link could not describe its password fields, and the dashboard had nowhere to save them. A plaintext `password` passed in that config was stored unencrypted and echoed back, since config masking only covers `encrypted*` keys.

  Both remaining types already have a tool that provisions them properly, and the type this tool made easiest to reach was the one it broke: `conv_configure_email_channel` validates the transport config, encrypts secrets and returns a credential link; `conv_create_widget_channel` mints the widget key a chat channel cannot work without. Voice and SMS were removed from this tool for the same reason in 4.76.0; nothing remained that it could create correctly. Use those tools instead, or `conv_import` when moving historical channel rows between servers.

  Migration `0073_conv_email_channel_credential_slots` repairs email channels already written that way: it adds the missing `encryptedPassword` slots, deactivates the channel so an existing credential link can complete it, and drops any plaintext `password` key.

- 974470b: Make the end-user identity spine addressable over MCP: `identity_resolve`, `identity_get`, and an `endUserId` filter on `conv_list_conversations`.

  `end_users` is the record that actually unifies a person across channels — it is created deterministically the first time someone reaches the org by email, widget chat, or an analytics `identify` call. `crm_contacts` is derived from it and is lossy: the row is written by a curator pass that runs only when a conversation _closes_, and that pass is instructed to decline for mailing lists, auto-replies, bounces, and conversations where nothing identifying was volunteered. Until now the derived record had the full tool surface — create, update, search, lookup, merge proposals, consent, segments, activities — and the durable one had none. An agent could observe an `endUserId` only as an opaque field on a conversation, with no way to go from an email address to the identity it belongs to, which pushed agents toward `analytics_export_config` as an improvised lookup.

  - `identity_resolve` takes an email, phone, external id, or analytics visitor id and returns the matching `endUserId`, which identifier matched, and `crmContactId`. It is strictly read-only: a miss returns a null `endUserId` and leaves no row behind. It is a read-only sibling of `resolveIdentifiedEndUser`, not a call into it — that function is a write path that inserts, adopts provisional identities, and declines contested emails — but it reuses the same match order so the two agree.
  - `identity_get` returns one end user with a cross-channel summary: channel types written on, conversation count and recency, linked analytics visitor ids, view and search event counts, and the ids of the matching CRM and conversation contacts. Orders and bookings are deliberately excluded — those are live reads against a customer's own store or booking vendor, so folding them in would make every identity lookup slow and make it fail whenever a vendor is down.
  - A null `crmContactId` now means something an agent can act on: "known person, CRM pass has not run or declined", as distinct from "unknown person". `skill://identity/look-up-a-person` spells out the difference, because conflating them is the failure mode this surface exists to prevent.
  - Both tools are admin-audience under a new `identity:read` scope. `identity_resolve` accepts an arbitrary email, so it must never gain a self-service twin: the `commerce` and `bookings` self-service tools bind to the caller's email server-side precisely so an end-user agent cannot look up a third party, and an end-user-audience resolve would be the bypass for that whole design.

  The end-user service also moves out of `end-users.controller.ts`, which was querying the database inline, into `IdentityService`, so the `/v1` controller and the MCP tools are both thin wrappers over one service. The `/v1/end-users` request and response shapes are unchanged.

  Separately, `conv_message_reads` ids move from the `cmr_` prefix to `cvr_`. `cmr_` was minted by both `conv_message_reads` and `cms_references`; `cms_*` consistently uses `cm*`, so `cms_references` keeps it and conversation reads move to `cvr_`, matching `cvm_` for `conv_messages`. Existing ids are rewritten in place, which is safe because the table is a leaf with no inbound foreign keys and only the prefix changes. The prefix is minted in two places — the schema default and a raw `INSERT` in the realtime gateway — and both move. The backfill runs inside a `bypass_rls` block: `conv_message_reads` is `FORCE ROW LEVEL SECURITY`, which applies to the table owner too, so without it the update matches no rows on a real deploy while looking green in CI, where migrations connect as a superuser.

  Not included, and deliberately: there is still no way to merge two end users. Ten columns reference `end_users.id` and a merge has to free the loser's unique email and external id and dedupe the `(message_id, end_user_id)` index on message reads. `resolveIdentifiedEndUser` already detects the two-identities-one-human case and names it `email-held-by-another-identity`, declining to steal the address; nothing yet surfaces or resolves that state.

- 77442a5: Let any registered MCP resource be addressed per organization, not just the shared endpoint.

  Org scoping was written for one path. `/mcp/o/<orgId>` was a literal prefix, the resource identifier was built from an org id alone, and the association carried an org with no record of what it was asked for — so a second MCP endpoint registered beside `/mcp` could only ever be reached at its bare path, and every connection to it bound to whichever membership was `isDefault`. A user in several organizations could hold exactly one connection to it.

  An org now hangs off any resource path below `/mcp`: `<resourcePath>/o/<orgId>`. The pieces that were hardcoded to the shared endpoint are now parameterised by the resource:

  - Paths and resource identifiers are parsed and built from a `{ basePath, orgId }` pair, and the request scope carries the base path so later steps know which resource the org was requested for.
  - The protected-resource document for `<surface>/o/<orgId>` advertises that URL as its own resource identifier, with the surface's own scopes and name plus the `mcp:org:<orgId>` marker, and 404s when no surface is registered at that path.
  - Tokens narrow to the resource the request named — a surface's own identifier rather than the shared one — so the audience the provider validates matches what the surface accepts. The shared endpoint still narrows to the configured base resource, which is not necessarily origin plus `/mcp`.
  - The association records the base path alongside the org, so the consent leg reconstructs the same resource. A row written before this change reads back as the shared endpoint, so associations in flight across a deploy still resolve.
  - The guard enforces the org against the credential on a surface path exactly as on the shared one, accepts the surface, the org-scoped surface and the base resource as audiences there, refuses one organization's identifier on another's path, and challenges with the org-scoped document so a client re-authorizes into the right organization instead of looping on the surface root.
  - A malformed org selector still 404s rather than falling through to default-organization behaviour, on surface paths as well.

  Only paths below `/mcp` can be org-scoped; anything else is refused when building or parsing, so this cannot be used to org-scope an unrelated endpoint.

### Patch Changes

- 2e00517: Fix credential-handoff links, which answered `401 invalid or expired credential` on every click in cloud.

  `CredentialHandoffController` was a plain `@Controller('v1/credentials')` with no `@AllowAnonymous()`. OSS applies `AuthGuard` per controller, so the endpoint was reachable there and every integration test passed; cloud registers `AuthGuard` as a global `APP_GUARD`, so both the describe (GET) and complete (POST) requests were rejected before the handoff service ran. The entry page fetches with `anonymous: true` — correct, since the link exists for people who hold no Munin credential — which made the failure total: every link minted by `conv_request_channel_credentials`, `conv_configure_email_channel` or `connectors_request_credentials` was dead on arrival, and the auth guard's message read as if the _link_ had expired. It is now a `PublicController` with public throttling, guarded by a test that fails if any controller declares neither `AuthGuard` nor an anonymous opt-out.

  A channel whose stored config is missing its credential slots now answers the link with a `conv_channel_config_invalid` 400 carrying `fieldErrors`, instead of an unmapped error that surfaced as a bare 500 — the interceptor that maps it only covers the dashboard's channel controller. The entry page names those fields, and no longer keeps showing a stale load error after a later attempt succeeds.

- 692813d: Stop the agent sending two replies to one inbound message.

  A visitor email could get answered twice. The recovery sweeper that picks up unanswered
  conversations runs every 30s and had no minimum age or in-flight exclusion, so a
  conversation whose first reply was still being generated (25s is normal for a tool-using
  turn) was a valid candidate. Three guards should have stopped the duplicate and each had
  a gap: the in-process abort is cooperative and `runAgent` never re-checks it after the
  final provider response, so a superseded run still returned an answer and posted it; the
  cross-runner lease is released immediately after posting; and the backend
  `agent_reply_race` check only rejects a post when an agent message is newer than _the
  caller's own snapshot_, so a run that read the conversation after the first reply landed
  carried that reply as its own `sinceMessageId` and passed. Nothing checked that the last
  public message was still the visitor's — `resolveDelivery` only required that some
  inbound message existed somewhere in the thread.

  Three fixes: a reply run now bails when the last non-internal message is not from the
  visitor; `run()` checks the abort signal after generation completes and before posting;
  and the awaiting-reply query excludes conversations holding a live runner lease.

- Updated dependencies [2e00517]
- Updated dependencies [692813d]
- Updated dependencies [974470b]
- Updated dependencies [77442a5]
  - @getmunin/db@5.9.0
  - @getmunin/agent-runtime@5.9.0
  - @getmunin/core@5.9.0
  - @getmunin/inspector-app@5.9.0
  - @getmunin/mcp-toolkit@5.9.0
  - @getmunin/types@5.9.0
  - @getmunin/emails@5.9.0

## 5.8.0

### Minor Changes

- 112d6de: The `ping` MCP tool now returns the organization's name alongside its id, so an agent can confirm which tenant it is connected to without a second call.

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

- 3f7b9b6: Keep the org association for an org-scoped authorization alive for as long as the request can still be submitted.

  The association carrying the organization across the consent redirect expired after ten minutes, the same window the provider gives its signed authorize query. Leaving a consent screen open past that and reloading it swapped the organization label for the organization switcher: the association was gone, so `GET /v1/oauth/pending-org` correctly answered `pinned: false`. In the simple case the request had expired too, so this was misleading rather than harmful — approving it fails the provider's own signature check.

  The two clocks come apart when an authorization takes more than one leg, because `redirectWithPromptCode` re-signs the query on each one while the association keeps the expiry from the first. Start signed out, take a few minutes over the login, and there is a window where the re-signed request is still valid but the association has expired — the screen offers a switcher, and approving binds the token to the default organization instead of the one in the URL.

  The lifetime is now an hour and every recall pushes the expiry out again, so the association outlives the request it belongs to no matter how many legs it takes. An expired row is still never resurrected. Nothing about the keying changes: one organization per `code_challenge`, first-write-wins on the challenge-only key, the session-bound key preferred on recall, and membership still verified at consent. The cost is that a row keyed on an HMAC of a `code_challenge` can now linger up to an hour after a flow ends, readable only by a caller who presents that same challenge.

- 34a42b4: Analytics ingest truncates over-long URL fields instead of dropping the whole event.

  `path`, `referrer`, `locale` and the `utm.*` fields were validated with a hard `z.string().max()`, so a single over-long value failed `safeParse` and the entire beacon was discarded — even though `AnalyticsService.recordView` already truncates those same fields to the same limits before insert, because the columns are `varchar`.

  The OAuth consent screen hit this on every load: the tracker sends `location.pathname + location.search`, and an authorization request carrying `client_id`, `redirect_uri`, `code_challenge`, `state`, `resource` and the URL-encoded scope list runs past 800 characters — the 28-entry scope list alone encodes to 474. Both beacons for that page load (the initial view and the exit beacon carrying dwell and read depth) were rejected, so the authorization step recorded nothing and left a hole in the signup funnel at exactly the step worth measuring. A page loaded _from_ such a URL lost its own view too, because the same cap applied to `referrer`.

  Those fields now parse through a transform that clips to the storage limit while still rejecting values past 8192 characters, which keeps a bound on request bodies. Hard caps stay on `subjectId`, `visitorId` and `viewId`, where an over-long value is a broken integration rather than a long URL, and where silently truncating would merge distinct visitors or views. The same fix applies to the `/v1/a/v` CMS entry-view endpoint, which was dropping malformed bodies with no log line at all.

  The tracker bundle now clips `path` and `referrer` to 512 before sending, so pages running a cached bundle against an older backend degrade to a truncated path rather than a lost event. Beacon and search validation failures now log the tracker key prefix and subject id, so the next silent drop is diagnosable from the logs.

- Updated dependencies [2c7e3fd]
  - @getmunin/core@5.8.0
  - @getmunin/db@5.8.0
  - @getmunin/inspector-app@5.8.0
  - @getmunin/agent-runtime@5.8.0
  - @getmunin/mcp-toolkit@5.8.0
  - @getmunin/types@5.8.0
  - @getmunin/emails@5.8.0

## 5.7.0

### Minor Changes

- 5818e0e: Remove the agent-as-actor identity model.

  The `agents` table has never held a row — nothing in the codebase inserts into it — and neither does anything set `tokens.agent_id`. `claims.agent_id` could only be written by a claimer whose actor id starts with `agt_`, which requires `tokens.agent_id`, so agent-held claims have never existed either. Conversation claims are an operator lock: they are taken only when a human sends a message, and read only to block the AI from replying over a human (`HandoverActiveError`). "The AI is handling this conversation" is modelled by `conv_conversations.agent_mode`, which is untouched.

  Dropped: the `agents` table and its RLS policy, `claims.agent_id`, `tokens.agent_id`, and `ClaimManager` from `@getmunin/core` — a generic entity-claim helper keyed on agent id with no callers in this repo or munin-cloud. `ConversationClaimsService` keeps its full behavior for user claims.

  `ClaimHolderType` narrows from `'user' | 'agent'` to `'user'`, which flows through the `/v1/conversations` claim DTOs, the `conversation.taken_over` and `conversation.released` webhook payloads, and `@getmunin/agent-runtime`'s claim type. The `'agent'` value has never been emitted, so consumers switching on it only lose a dead branch — but it is a type-level break, hence the minor bump.

  The migration refuses to run if any of the above turns out to be false in a real database: it raises rather than dropping when `agents` has rows or either `agent_id` column holds non-null values.

- 54134ea: Carry the organization an org-scoped MCP connection asked for all the way to the token, for clients that send `prompt=consent` or no resource indicator on the authorize request.

  An authorization started at `/mcp/o/<orgId>` was landing on the user's default organization instead of the one in the URL. The association that carries the org across the consent redirect was written from inside `consentReferenceId`, and `@better-auth/oauth-provider` returns to the consent page **before** it calls that hook whenever the request carries `prompt=consent` — so on the one leg that names an organization, nothing was ever written, and the consent leg then had nothing to recall. Verified against a live authorization server: not one association row had ever been written, and every consent bound to the default org. Downstream, `AuthGuard` refused the resulting token on the org-scoped path, so the connection came back with no tools at all.

  Three changes make the org survive the round-trip:

  - The association is written at the auth-request boundary, on any request that names an org, rather than from a provider hook that a prompt can skip.
  - It is keyed on both an HMAC of the session cookie and `code_challenge` **and** an HMAC of `code_challenge` alone, so an authorization that starts before the browser has a session — the ordinary case for a first connection — is still recoverable after sign-in. Recall prefers the session-bound key. The challenge-only key is first-write-wins, so a later request cannot repoint an association an earlier one already claimed; a caller who learns another user's `code_challenge` can read which organization it named, which is an opaque id for an authorization they must already hold the URL of.
  - The org-scoped protected-resource document advertises a marker scope, `mcp:org:<orgId>`, alongside the usual list. A client requests exactly the scopes that document advertises, so the organization now reaches the authorization server even from a client that only sends `resource` at token exchange, which is where RFC 8707 permits it and where the provider reads it. The marker is stripped from the query and body before the provider validates scopes, so it never reaches a consent screen, a stored grant, or a token, and the shared endpoint's document does not carry one.

  The resource indicator remains the primary channel and takes precedence when both are present. A missing association still falls back to the default organization, where the path guard refuses the mismatch, and a signed-in user who is not a member of the requested organization is still refused at consent rather than quietly redirected elsewhere.

### Patch Changes

- 233842d: Attribute MCP activity to the agent that made it.

  The usage page's "By agent" table was always empty, and the Agents page never showed a last-used time. Both read from identity that was never recorded. OAuth-authorized agents (claude.ai, Claude Code) resolve to `actor_type = 'user'` with `actor_id` set to the authorizing user — deliberately, because their permissions derive from that user's org role — so the by-agent query's `actor_type IN ('admin_agent','end_user_agent')` filter excluded them, and its join against the `agents` table dropped whatever was left: nothing in the codebase ever inserts a row there. Even with the filter widened, `actor_id` could not have separated two connectors authorized by the same person.

  `audit_log` now records `client_id`, the OAuth client the credential was issued to, taken from `oauth_access_token.client_id` for opaque tokens and the `azp` claim for JWTs. The by-agent report groups on it (joined to `oauth_client` for the connector name) and no longer consults the vestigial `agents` table; admin API keys, delegated end-user agents and the in-process agent runtime resolve to their own labels instead of being filtered out. Average latency is now a call-weighted mean rather than an average of per-group averages. The Agents page derives last-used from the newest audit row per connector, so it fills in as traffic arrives rather than being hardcoded null.

  The audit log's Client column also stops reporting "unknown" for traffic it can identify: browser requests classify as `dashboard`, widget callers as `widget`, and the transport-level `POST /mcp` row as `mcp` (previously only the row carrying a tool name matched). Where a row has an OAuth client, the column shows the connector's name instead of a coarse bucket.

- Updated dependencies [5818e0e]
- Updated dependencies [54134ea]
- Updated dependencies [233842d]
  - @getmunin/agent-runtime@5.7.0
  - @getmunin/core@5.7.0
  - @getmunin/db@5.7.0
  - @getmunin/inspector-app@5.7.0
  - @getmunin/mcp-toolkit@5.7.0
  - @getmunin/types@5.7.0
  - @getmunin/emails@5.7.0

## 5.6.0

### Minor Changes

- c3ed630: Expose which organization a pending authorization will bind to, so a consent screen can tell an org-scoped connection from a plain one.

  `GET /v1/oauth/pending-org?code_challenge=…` answers `{ pinned, orgId? }` for the caller's own session. A dashboard cannot work this out from the URL: `resource` never reaches the consent page, because the provider signs the _validated_ authorize query and `resource` is not part of that schema. Without this signal a consent screen has to pick one behaviour for both cases — either offer an organization switcher that cannot change what an org-scoped connection binds to, or hide it and remove the only way to choose the organization for a connection to the shared endpoint, since that one binds to whichever membership is `isDefault`.

  The lookup is keyed the same way the association is written — an HMAC of the session cookie and `code_challenge` — so it only ever answers for the session that started the authorization, and a caller cannot probe another user's pending organization. Absent association, absent cookie, absent challenge and unregistered store all answer `{ pinned: false }`, which is the safe default: the caller then treats the organization as still up for grabs.

### Patch Changes

- @getmunin/core@5.6.0
- @getmunin/db@5.6.0
- @getmunin/types@5.6.0
- @getmunin/mcp-toolkit@5.6.0
- @getmunin/inspector-app@5.6.0
- @getmunin/agent-runtime@5.6.0
- @getmunin/emails@5.6.0

## 5.5.0

### Minor Changes

- 67ba421: Serve the MCP endpoint per organization at `/mcp/o/<orgId>`, so one user can hold simultaneous connections to several organizations.

  MCP clients key a connection by its URL: one URL means one stored credential, so a user who belongs to more than one organization could only ever be connected to whichever one the token happened to be pinned to. The tools, the registry, and the handler are unchanged — only the addressing and the org pinning are new.

  `/mcp/o/<orgId>` routes into the same handler, and `AuthGuard` requires the credential's org to equal the org in the path. An admin API key already carries its org, so it works immediately; a mismatch answers 401 with `WWW-Authenticate` pointing at that org's protected-resource document, which is what makes an OAuth client re-run authorization and land on the right organization instead of failing permanently. The shared `/mcp` endpoint keeps accepting any org, so existing connections are untouched.

  For OAuth the organization arrives in the resource indicator. `/.well-known/oauth-protected-resource/mcp/o/<orgId>` advertises the org-scoped URL as its own resource identifier, which the MCP SDK echoes back as `resource` on the authorization request; `consentReferenceId` then pins the token to that organization and fails when the signed-in user is not a member, rather than silently falling back to their default org. The document validates only the shape of the org id and names no organization, so it is not an org-existence oracle.

  Three constraints from `@better-auth/oauth-provider` shaped the implementation, and each one is load-bearing:

  `validAudiences` is a static `string[]` and the options object is spread at construction, so a per-request audience cannot be injected there and an unbounded set of per-org resources cannot be enumerated ahead of time. The resource is therefore narrowed to the base MCP resource on token requests — the only place the provider validates it. Tokens keep `aud` = the base resource with the organization in `org_id`, and the path guard is what enforces the boundary.

  `resource` does not survive the redirect to the consent page: the provider signs the _validated_ authorize query, and `resource` is not part of that schema (it reads it from the token request body instead). The organization is therefore carried across the round-trip in a short-lived `verifications` row, keyed on an HMAC of the session cookie and `code_challenge` under the server's auth secret — `code_challenge` survives the redirect and PKCE is mandatory for MCP clients, so the key is always available on both legs. The row is written only once membership has been verified, from inside `consentReferenceId`, and read back on the consent request, where the `referenceId` that actually reaches the token is computed. Without this the token pinned to the user's default organization for every non-default one, which the endpoint then rejected permanently.

  The session is part of the key on purpose. `code_challenge` is not a secret — it travels in the authorization URL, so it reaches browser history, referrers and access logs — and keying on it alone let any authenticated caller who learned a victim's challenge repoint that victim's pending association, or write rows for organizations they had no part in. Binding the key to the session cookie puts every caller in their own keyspace, and keying the MAC with the server secret means database read access alone cannot confirm a guessed session token, and deferring the write until after the membership check means a refused authorization stores nothing. A missing association or an unavailable store falls back to the default organization, where the path guard still refuses the mismatch.

  A path under `/mcp/o/` that does not parse as a valid organization id is refused with 404 rather than falling through to shared-endpoint behaviour. Failing open there was not a tenancy hole — the handler resolves the organization from the credential and never reads the path, so the path can only ever constrain a request, never select it — but it did mean a wrong-case or percent-encoded id produced a _working_ connection that silently acted in the caller's default organization, which is exactly the confusion the org-scoped URL exists to remove.

  `consentReferenceId` receives no request context, so the requested organization reaches it through an `AsyncLocalStorage` scope established at the auth request boundary.

### Patch Changes

- Updated dependencies [67ba421]
  - @getmunin/core@5.5.0
  - @getmunin/inspector-app@5.5.0
  - @getmunin/agent-runtime@5.5.0
  - @getmunin/mcp-toolkit@5.5.0
  - @getmunin/db@5.5.0
  - @getmunin/types@5.5.0
  - @getmunin/emails@5.5.0

## 5.4.0

### Minor Changes

- e05b1f4: Accept a registered MCP surface as a token audience, and report which resource a JWT was actually issued for.

  Registering a surface made the authorization server issue tokens for `<origin><surface path>`, but nothing downstream would accept one. `acceptedJwtAudiences()` builds a fixed set from `NEXT_PUBLIC_MCP_URL` — the canonical URL, its trailing-slash variant, and the bare origin — so a JWT whose `aud` names a surface failed audience validation and `resolveOauthJwt` returned null. The request came back `401 invalid or expired credential` on the surface's own endpoint, with a `WWW-Authenticate` challenge pointing at metadata the client had already followed correctly. In other words: the moment a host registered a surface, every newly issued token for it was dead on arrival, while tokens issued before the surface existed kept working — a failure that appears only after a deploy, only for new connections, and looks like a credential problem rather than a configuration one.

  Registered surface paths now live in a small module registry in `@getmunin/core` (`registerMcpResourcePaths`, called by `McpSurfacesModule.forRoot` and by `AuthGuard` when surfaces are injected directly, so either wiring path is enough). Paths rather than URLs, resolved against the MCP origin on read, so the accepted set follows `NEXT_PUBLIC_MCP_URL` at call time instead of freezing whatever it was during module construction.

  `acceptedJwtAudiences()` unions those resources in, and `resolveOauthJwt` now reports `audience` as the resource the matched `aud` denotes rather than unconditionally the base: a surface audience is reported as itself, and every other accepted shape (bare origin, trailing slash, canonical) still folds onto the base resource exactly as before. That is what makes `AuthGuard`'s per-surface audience check real for JWT credentials — until now the guard compared against a value the resolver hardcoded, so a surface-scoped token was indistinguishable from a base one.

  Opaque OAuth access tokens are unchanged: `oauth_access_token` records no resource, so they continue to report the base audience, which the guard accepts on surface paths. Per-surface isolation therefore applies to JWT credentials only, and this is deliberate rather than an oversight — narrowing opaque tokens would need a schema column and a migration.

### Patch Changes

- Updated dependencies [e05b1f4]
  - @getmunin/core@5.4.0
  - @getmunin/agent-runtime@5.4.0
  - @getmunin/mcp-toolkit@5.4.0
  - @getmunin/db@5.4.0
  - @getmunin/types@5.4.0
  - @getmunin/inspector-app@5.4.0
  - @getmunin/emails@5.4.0

## 5.3.0

### Minor Changes

- 55dc284: Let an MCP endpoint mounted beside `/mcp` be its own OAuth protected resource.

  Everything about authorization assumed exactly one MCP resource. `/.well-known/oauth-protected-resource` served a single document, `computeValidAudiences` derived audiences from `NEXT_PUBLIC_MCP_URL` alone, and `AuthGuard` enforced `credential.audience === mcpResourceUrl()`. An endpoint mounted below `/mcp` — a separately gated toolset on its own path — was therefore indistinguishable from `/mcp` for the entire length of the authorization flow: the client fell back to the shared metadata document, requested the full advertised scope set, and the authorization request carried nothing that identified which endpoint it was for. Consent screens could only describe the whole product, and an endpoint that refuses the caller could only say so on the first `initialize` call — after consent, after a token was minted — where a host application surfaces it as a bare connection failure.

  A surface is now a descriptor, `McpSurface { id, path, resourceName, scopes }`, registered through the `ADDITIONAL_MCP_SURFACES` provider token (the same optional-injection idiom as `ADDITIONAL_CREDENTIAL_RESOLVERS`) and passed to `createMuninAuthCore` as `mcpSurfaces`. `McpSurfacesModule.forRoot(surfaces)` provides the token globally, because the two Nest consumers sit in different modules — the resource-metadata controller inside `OAuthModule`, the guard at the composition root — and a host should not have to reach into either to register one. Four consumers read it:

  - `OAuthResourceController` serves RFC 9728 metadata at `/.well-known/oauth-protected-resource<path>` for each registered surface, with `resource` set to the surface's own URL and `scopes_supported` limited to its own scopes. Unregistered suffixes 404 as before, and the base document is unchanged — surface scopes never appear on it, and neither does the surface's existence.
  - `computeValidAudiences` takes a third argument of additional resource identifiers, so the authorization server stops rejecting `resource=<surface url>` with `invalid_target`. Surface resources contribute only their exact and trailing-slash forms; unlike the base resource they are not widened to their origin.
  - The authorization server's accepted scope list is `SUPPORTED_AUTH_SCOPES` plus the registered surfaces' scopes. Deliberately _accepted but not advertised_: `RESOURCE_ADVERTISED_SCOPES` and the authorization-server metadata document stay as they are, so a surface scope is only discoverable through that surface's own metadata document.
  - `AuthGuard` resolves the surface owning the request path and requires the audience to match that surface's resource, so a token minted for one surface is refused on `/mcp` and on every other surface. The base resource is still accepted on a surface path, which keeps tokens issued before a surface existed working. The `WWW-Authenticate` challenge now points at the surface's own metadata document rather than the base one, and audience comparison ignores a trailing slash — previously a token whose audience carried one passed audience validation at issue time and then 401'd at the guard.

  Surface paths must sit below `/mcp/`; a descriptor with a duplicate id or path, a path outside `/mcp/`, or a missing id or resource name throws at startup rather than silently not matching.

  `OAuthConsentPage` gains two optional props for describing a single resource instead of the whole product. `resourceInfo` supplies the resource name and its own permission rows, replacing the module/scope grouping — a surface scope no longer falls through the module map and renders as "no product permissions requested". `denial` renders the request as unauthorizable, with the reason (`not_eligible`, `no_org`) and a cancel button that returns the client to its redirect URI, instead of an authorize button that mints a token the endpoint will refuse. Deciding whether a caller is eligible stays with whoever mounts the page: the props describe presentation, and both default to null, so the existing consent flow renders exactly as before.

### Patch Changes

- @getmunin/inspector-app@5.3.0
- @getmunin/core@5.3.0
- @getmunin/db@5.3.0
- @getmunin/types@5.3.0
- @getmunin/mcp-toolkit@5.3.0
- @getmunin/agent-runtime@5.3.0
- @getmunin/emails@5.3.0

## 5.2.2

### Patch Changes

- 8fd15f9: Stop returning bare 500s when a channel's stored config can't be parsed, and let a full save repair it.

  Every channel service parsed `conv_channels.config` with a bare `.parse()`, so a row that doesn't satisfy its stored schema threw a raw `ZodError` out of the handler and surfaced as an uninformative `Internal server error`. `ConvService.importConv` writes `config: {}` on every imported channel by design — the operator is told to "re-enter them on this server" — so the documented recovery path ran straight into this.

  Stored configs now go through a shared `parseStoredConfig`, which throws a transport-free `ChannelConfigInvalidError` carrying `code: 'conv_channel_config_invalid'` and the offending field paths. A controller-scoped interceptor maps it to a **500** at the HTTP boundary: a corrupt stored config is a server-side fault the caller cannot fix by changing the request, which is the same split `nestjs-zod` makes between request validation (400) and server-side serialization failures (500). The MCP dispatcher already surfaces the message, so agents get the coded string and the dashboard translates via `code`. Applied to all five channel kinds — email, Vapi, Twilio, MessageBird and Threll.

  `EmailService.updateChannel` additionally falls back to building the config from the submitted input when the stored one won't parse, so saving a complete configuration repairs the row instead of bouncing off it. The vendor services deliberately do not get that fallback: their merges read `input.config?.x ?? prev.x`, so rebuilding from a partial input would silently drop settings — they surface the error instead.

  Separately, the four vendor admin providers parsed _incoming_ config with a bare `ConfigSchema.parse(input.config)`, turning ordinary bad input into a 500 as well. That boundary is genuinely client-side, so it now throws a `400` naming the offending fields, matching the `validatePendingConfig` helper already sitting a few lines below each one.
  - @getmunin/inspector-app@5.2.2
  - @getmunin/core@5.2.2
  - @getmunin/db@5.2.2
  - @getmunin/types@5.2.2
  - @getmunin/mcp-toolkit@5.2.2
  - @getmunin/agent-runtime@5.2.2
  - @getmunin/emails@5.2.2

## 5.2.1

### Patch Changes

- 9cb9394: fix(conv): let the dashboard change an email channel's SMTP/IMAP password

  `POST /v1/conversations/channels/email` was wired to `EmailAdminTools.setupChannel`, which hardcodes `rejectSecrets: true` so passwords can never enter through an agent conversation. The control plane inherited that restriction, so saving the channel edit dialog with a password typed in failed with `conv_invalid: secret fields (outbound.password, inbound.password) cannot be accepted through this tool` — and there was no other dashboard path to rotate a password once a channel was active.

  The controller now calls the new `EmailService.configureChannel` directly (no flag), matching how the generic vendor-channel and connector controllers already sit next to their MCP tools. Agents still get the credential-link flow: the tool passes `rejectSecrets: true` on both create and update.

  `updateChannel` also recomputes activation: an update that leaves a required SMTP or IMAP password missing — adding an inbound mailbox to an outbound-only channel, say — now sets `active: false` instead of leaving a channel advertised as active that the poll and delivery workers can only fail on. It never activates, since `active: false` also means operator-paused or auto-deactivated after repeated polling failures; entering the missing password (credential link or dashboard) is what turns the channel back on.

- f646c5d: Reactivate an auto-deactivated email channel by fixing and saving it.

  A channel that failed inbound polling five times is switched off and the card offered a filled Activate button inside the alert row, stacked above the outline Edit button in the footer — two competing action rows. The alert row is now diagnosis only (message plus the failure detail on its own line), and Activate sits next to Edit in the card footer.

  The card also states its severity the way the awaiting-credentials card already did: `SettingsCard` takes an `accent` of `'pending'` or `'error'` instead of a `pending` boolean, so a deactivated channel gets a red top rule and a degrading one an amber rule. The redundant second status dot in front of the alert message is gone — the status line above it already carries the colour.

  Norwegian copy for the polling alerts reads properly now: "Auto-deaktivert etter 5 feilede henteforsøk" became "Slått av etter 5 mislykkede forsøk på henting" — "feilede" is the wrong adjective form and "henteforsøk" is a constructed compound, and "Innkommende henting feiler" became "Henting feiler · 3/5 · slås av ved 5" on the card and "Henting av nye meldinger feiler på «…»" in the needs-attention banner.

  Fixed alongside: a failed IMAP credential probe left an `ImapFlow` client with no `error` listener, so the socket timing out minutes later emitted an unhandled `error` event and killed the backend process. The probe now attaches a listener and closes the client in a `finally`, matching what the inbound poll adapter already did.

  Saving an update to a channel that is currently deactivated now re-tests the stored credentials through the existing SMTP/IMAP probe: the channel is reactivated (and its alert resolved) when both connect, and otherwise stays deactivated with the connection errors returned in the response's `probe` field, which the edit dialog surfaces instead of silently flipping the channel back on with credentials that still fail. This applies to `conv_configure_email_channel` as well as the dashboard. The explicit Activate button remains for the case where nothing was wrong with the config — a mailbox that was down, a provider that throttled.
  - @getmunin/inspector-app@5.2.1
  - @getmunin/core@5.2.1
  - @getmunin/db@5.2.1
  - @getmunin/types@5.2.1
  - @getmunin/mcp-toolkit@5.2.1
  - @getmunin/agent-runtime@5.2.1
  - @getmunin/emails@5.2.1

## 5.2.0

### Patch Changes

- 39d2c42: Send `Cache-Control` on S3 asset uploads so CMS images are cacheable.

  Assets stored on S3 have been served with no `Cache-Control` header since the provider
  was written, so every browser re-downloaded every CMS image on every page view. A
  Lighthouse audit of a site backed by this storage reported `cacheLifetimeMs: 0` against
  four CMS images totalling ~222 KB, one of them the LCP candidate.

  The header could not be added by any caller. Uploads go browser-to-bucket under a
  presigned POST policy minted by `signPostPolicy`, which signed only `key`,
  `Content-Type`, `content-length-range` and the SigV4 fields. A field absent from the
  policy cannot be added to the form without invalidating the signature, and S3 has no
  bucket-level default. `signPutHeaders`, used by `writeDirect` for server-generated
  bytes such as image variants, omitted it too. The local-disk provider was never
  affected — `staticAssetsMiddleware` has always set its own cache header — so this only
  ever showed up on S3 deployments.

  `S3CompatibleStorage` now defaults to `public, max-age=31536000, immutable` and applies
  it in three places: as a policy condition, as a matching `uploadFields` entry, and as a
  signed header on the direct PUT. `immutable` is safe because asset keys are never
  reused — `cms/<orgId>/<random>.<ext>` per upload, with variants derived from that random
  base — so the bytes at a key never change. Override with the `cacheControl` constructor
  option or `MUNIN_STORAGE_S3_CACHE_CONTROL`.

  Every existing uploader already forwards the whole `uploadFields` map
  (`dashboard-pages/src/lib/upload-image.ts`, the cloud media service, and the
  `cms/upload-asset-and-embed` skill), so the new field needs no client change. The skill
  markdown now shows it in the example response and states that each field is a signed
  condition, since dropping one is what a partial implementation would get wrong.

  Objects already in a bucket keep their missing header — the policy only governs new
  uploads. Operators wanting the old behaviour back can set
  `MUNIN_STORAGE_S3_CACHE_CONTROL` to whatever they prefer.

- Updated dependencies [39d2c42]
  - @getmunin/core@5.2.0
  - @getmunin/agent-runtime@5.2.0
  - @getmunin/mcp-toolkit@5.2.0
  - @getmunin/db@5.2.0
  - @getmunin/types@5.2.0
  - @getmunin/inspector-app@5.2.0
  - @getmunin/emails@5.2.0

## 5.1.0

### Minor Changes

- 7aea5d6: CMS delivery list responses now carry the `_locales` sidecar

  `GET /v1/cms/{orgId}/{collection}` previously omitted `_locales`, which only the
  single-entry endpoint returned. Consumers building a sitemap from list calls had no way
  to learn an entry's published translation siblings without re-fetching every entry, so
  they either skipped `hreflang` alternates entirely or emitted a self-referential
  `x-default` — a worse signal to search engines than emitting nothing.

  Each item now carries the same `_locales: [{ locale, slug }, …]` shape as the entry
  endpoint, resolved for the whole page in a single batched query keyed on
  `translation_group_id` (covered by the existing
  `cms_entries_translation_group_locale_uq` index), so page size does not multiply the
  query count.

  Note that `_locales` is emitted whenever the translation group has at least one
  published variant, which means an entry with no siblings gets a one-element array
  naming itself. That matches the entry endpoint's long-standing behavior. Callers should
  require a second locale before generating `hreflang` tags.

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

- Updated dependencies [be67821]
- Updated dependencies [be67821]
  - @getmunin/types@5.1.0
  - @getmunin/core@5.1.0
  - @getmunin/agent-runtime@5.1.0
  - @getmunin/db@5.1.0
  - @getmunin/inspector-app@5.1.0
  - @getmunin/mcp-toolkit@5.1.0
  - @getmunin/emails@5.1.0

## 5.0.2

### Patch Changes

- b48db08: Treat anonymous and phone-derived identities as provisional when resolving `identify`

  `identify` refused to adopt an `end_users` row whose `external_id` was an `anon:<session>` key, because only `email:` prefixes and `NULL` counted as provisional. Those anon keys are throwaway widget-session ids, not real identities — and the chat widget stamps the visitor's email onto them through visitor enrichment, so they routinely hold an address.

  The result: a visitor who chatted with the widget and later signed in hit the conflict branch instead of the adoption branch. `identify` created a second row with no email, logged `identify.email_conflict`, and did so on every subsequent call — the web journey could never join the email identity, which is the exact split this feature exists to close. `phone:` keys had the same gap.

  Both prefixes are now provisional alongside `email:`, so the anonymous row is promoted in place to the caller's real external id: the row id never changes, everything already attached to it stays attached, and the throwaway key is retired as a side effect. Existing rows heal on the next identify; no migration required.

  Note that migration `0069`'s keeper ordering shares the blind spot — it ranks `anon:` as a real id when choosing which duplicate survives — so a deploy that merged duplicates may have kept an anon-keyed row. That is cosmetic rather than harmful: the merge itself repointed every reference correctly, and the first identify after this fix promotes the key.

- b48db08: Drain the curator queue to empty, and spread scheduled sweeps across the fleet

  A curator backlog could sit untouched for hours and then run all at once. Two causes, both fixed here.

  `triggerPoll` drops a trigger while a poll is already in flight, and `pollOnce` claimed exactly one job per trigger. So when the scheduler enqueued four sweeps for an org in the same second, four `curator_job.pending` events arrived, the first started a poll, and the other three were swallowed — one job ran and the rest waited for something to poll again. Nothing does, until the next realtime reconnect. In practice that meant a restart: jobs enqueued at 00:00 were observed starting at 06:38 the same morning, still on `attempt 1/5`, for every org at once.

  The poll loop now keeps claiming until the queue comes back empty (`drainCuratorQueue`), so a burst of enqueues drains steadily instead of pooling. It re-checks `beforeGenerate` between jobs, so a host that revokes permission mid-drain — a quota gate, a rate limiter — is honoured on the next job rather than after the whole backlog. It stops early on a provider error, since the next job would only fail the same way, and pauses after 25 jobs so one org's backlog can't monopolise a shared provider; the remainder is re-queued behind the other orgs.

  The other cause is the scheduler itself: `runSweep` walked every org and enqueued with the same `next_attempt_at`, so an entire fleet's weekly sweep landed on one instant. Sweeps now spread their enqueues over a window that scales with fleet size (60s per org, capped at 4h) — a single-org deployment is unaffected, a 100-org fleet spreads over ~99 minutes. Retry backoff in `fail()` gained the same treatment: it was `30s · 2^attempts` with no jitter, so jobs that failed together retried together forever. It is now multiplied by a random 1–2×.

- Updated dependencies [b48db08]
  - @getmunin/agent-runtime@5.0.2
  - @getmunin/core@5.0.2
  - @getmunin/db@5.0.2
  - @getmunin/types@5.0.2
  - @getmunin/mcp-toolkit@5.0.2
  - @getmunin/inspector-app@5.0.2
  - @getmunin/emails@5.0.2

## 5.0.1

### Patch Changes

- 30ad9aa: Treat anonymous and phone-derived identities as provisional when resolving `identify`

  `identify` refused to adopt an `end_users` row whose `external_id` was an `anon:<session>` key, because only `email:` prefixes and `NULL` counted as provisional. Those anon keys are throwaway widget-session ids, not real identities — and the chat widget stamps the visitor's email onto them through visitor enrichment, so they routinely hold an address.

  The result: a visitor who chatted with the widget and later signed in hit the conflict branch instead of the adoption branch. `identify` created a second row with no email, logged `identify.email_conflict`, and did so on every subsequent call — the web journey could never join the email identity, which is the exact split this feature exists to close. `phone:` keys had the same gap.

  Both prefixes are now provisional alongside `email:`, so the anonymous row is promoted in place to the caller's real external id: the row id never changes, everything already attached to it stays attached, and the throwaway key is retired as a side effect. Existing rows heal on the next identify; no migration required.

  Note that migration `0069`'s keeper ordering shares the blind spot — it ranks `anon:` as a real id when choosing which duplicate survives — so a deploy that merged duplicates may have kept an anon-keyed row. That is cosmetic rather than harmful: the merge itself repointed every reference correctly, and the first identify after this fix promotes the key.
  - @getmunin/core@5.0.1
  - @getmunin/db@5.0.1
  - @getmunin/types@5.0.1
  - @getmunin/mcp-toolkit@5.0.1
  - @getmunin/inspector-app@5.0.1
  - @getmunin/agent-runtime@5.0.1
  - @getmunin/emails@5.0.1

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

- 68748a3: Namespace the browser API: `window.mn.analytics.*` and `window.mn.widget.*`

  **Breaking.** Both bundles used to install onto `window.mn` — the tracker owned the root, the widget owned `mn.widget` _and_ leaked `identify` onto the root. Since each also chained to whatever `identify` was already there, a page running both sent one hash to two verifiers that check different payloads against different secrets, so one always rejected. That failure was lopsided and the bad half was silent: the widget logs to the console, the tracker fires `sendBeacon` and never looks at the response, leaving only `identify.rejected: hmac_mismatch` in a server log an integrator can't see. An empty contact journey with no client-side error was the only symptom.

  Each surface now owns a namespace, and the chaining is gone:

  | Before                                | After                                  |
  | ------------------------------------- | -------------------------------------- |
  | `window.mn.track(...)`                | `window.mn.analytics.track(...)`       |
  | `window.mn.trackOnce(...)`            | `window.mn.analytics.trackOnce(...)`   |
  | `window.mn.trackPageView()`           | `window.mn.analytics.trackPageView()`  |
  | `window.mn.trackSearch(...)`          | `window.mn.analytics.trackSearch(...)` |
  | `window.mn.trackEntry(...)`           | `window.mn.analytics.trackEntry(...)`  |
  | `window.mn.getVisitorId()`            | `window.mn.analytics.getVisitorId()`   |
  | `window.mn.identify(...)` _(tracker)_ | `window.mn.analytics.identify(...)`    |
  | `window.mn.identify(...)` _(widget)_  | `window.mn.widget.identify(...)`       |
  | `window.mn.ready`                     | `window.mn.analytics.ready`            |
  | `munin:ready` event                   | `munin:analytics-ready` event          |

  `window.mn.widget.open/close/toggle/isOpen` are unchanged. The widget gains `ready` and a `munin:widget-ready` event, which it never had — needed now that `identify` lives behind a namespace that only exists once the widget mounts.

  **Declarative embeds need no changes.** Every `data-*` attribute — `data-key`, `data-subject-type`, `data-mn-event`, `data-mn-once`, `data-external-id`, `data-user-hash`, `data-mn-entry-token` — works exactly as before. This is a JS-API change only, so a site that never calls `window.mn` from its own code is unaffected by the upgrade.

  **Where the break lands is unusual.** Nothing fails at deploy: the backend starts, the API is unchanged, and the new bundles serve normally. What breaks is JavaScript on the _customer's_ pages, the moment the upgraded bundle is served. Anyone calling `window.mn.*` from their own code updates the calls above; the failure is a loud `TypeError` rather than silent wrong behaviour.

  **A rejected identify is no longer silent.** `POST /v1/a/identify` used to answer `204` for every outcome, and the tracker sent it with `sendBeacon` and never read the response — so a hash signed with the wrong secret produced no client-side signal at all, only a server log the integrator couldn't see. The endpoint now answers `400 identity_invalid` / `identity_secret_missing` / `identity_hash_mismatch` and `403 identity_origin_not_allowed`, the tracker posts with `fetch(..., { keepalive: true })` and logs a console warning naming the status. An unrecognized tracker key still answers `204`, so the endpoint doesn't confirm which keys exist. Direct callers of this endpoint that assumed "always 204" should expect real status codes now.

- Updated dependencies [ace185f]
- Updated dependencies [39613c3]
  - @getmunin/types@5.0.0
  - @getmunin/core@5.0.0
  - @getmunin/db@5.0.0
  - @getmunin/agent-runtime@5.0.0
  - @getmunin/inspector-app@5.0.0
  - @getmunin/mcp-toolkit@5.0.0
  - @getmunin/emails@5.0.0

## 4.81.0

### Minor Changes

- 42abe67: Analytics: separate the stats per tracker.

  An org with several trackers (marketing site, docs, app) could mint one key per site but only ever read the sum: every query tool aggregated across the whole org, and `analytics_view_events.tracker_id` was written but never read. Search events didn't even record which tracker sent them, so `analytics_list_zero_result_searches` could never be split.

  Every analytics read tool now takes an optional `trackerId` — `analytics_list_top_subjects`, `analytics_list_top_countries`, `analytics_list_traffic_sources`, `analytics_list_referrer_hosts`, `analytics_get_views_over_time`, `analytics_get_subject_engagement`, `analytics_get_funnel`, `analytics_get_contact_journey` and `analytics_list_zero_result_searches`. Omitting it keeps the previous org-wide behaviour; an id that doesn't belong to the org is a `404` rather than an empty result, so a typo can't be misread as "no traffic".

  `analytics_search_events` gains a `tracker_id` column (migration `0068`), stamped by the `/v1/a/s` ingest endpoint from the tracker key. Pre-existing rows and searches Munin ran itself through the CMS delivery API stay NULL and are excluded from tracker-scoped queries. Views recorded through the token-signed CMS entry pixel/beacon carry no tracker either — filter those with `source` instead.

  Analytics export/import now round-trips the tracker foreign key on both event kinds, resolved through the transfer `idMap`, so moving an org between servers no longer flattens per-tracker attribution.

- 978d28e: `agentMode: 'draft_only'` now actually drafts on a support conversation

  Until now `draft_only` and `off` were the same code path outside outreach: the conversation
  runner bailed at `agentMode !== 'auto'`, so an email or SMS channel set to _Draft only ·
  needs approval_ produced no draft and no reply — the agent was simply silent. The only thing
  that ever drafted was an outreach-originated conversation, via
  `skill://outreach/draft-reply-email`. Both the dashboard channel dialog (`agentReplies.draftOnly`
  in `en`/`nb`) and the `conv_configure_email_channel` / SMS tool descriptions already promised
  human-approved drafts, so this closes a gap between the documented product and the runtime.

  The runner now resolves a _delivery_ per conversation instead of a boolean: `send` for `auto`,
  `draft` for `draft_only`. A draft run does the identical work — prompt assembly, MCP tool
  loop, knowledge-base and connector lookups, the audit pass — and then calls `setDraftReply`
  plus `requestHandover` instead of `postAgentMessage`. The dashboard inbox already renders the
  latest `draft_reply` message in an editable composer for a flagged conversation, so a teammate
  edits and sends with no UI change.

  Deliberate boundaries, each covered by a test:

  - **Outreach conversations are untouched.** They carry an `outreachCampaignId`, have their own
    proposal review queue with evidence and no-unsubscribe-footer rules, and are drafted by the
    outreach curator. Two drafts per inbound would be worse than none, so the runner skips them.
  - **No typing indicator and no greeting.** Nothing is being sent to the end user, so the widget
    must not claim someone is writing, and a proactive greeting nobody will read is not worth
    drafting.
  - **Audit actions that end a thread are withheld.** `set_topic` and `mark_spam` still apply;
    `close_conversation` and `snooze_conversation` do not, because they would hide a conversation
    whose answer has not been sent from the person who still has to send it.
  - **The retries-exhausted fallback flags a handover without its public message.** In `send` mode
    the customer gets "a teammate will follow up"; in `draft` mode nothing should reach them.
  - **No recovery sweep.** `listConversationsAwaitingAgentReply` stays `auto`-only. It keys off the
    last _non-internal_ message being from the end user, and a parked draft is internal — including
    `draft_only` there would redraft the same conversation every 30 seconds forever. A draft is
    produced from the inbound realtime event; if the runner is down when mail lands the
    conversation is just unanswered in the inbox, which is what a human-in-the-loop inbox is for.

  One follow-on worth knowing: because drafting flags the conversation for attention, a human
  sending the reply resolves that handover, which enqueues the existing `skill://kb/review-content`
  curation pass. A `draft_only` inbox therefore feeds the knowledge base from every human-sent
  answer. Candidates still require human approval before an agent can use them.

  `skill://conv/setup-email-channel` documents the three modes and these boundaries.

### Patch Changes

- c37dd17: fix(deps): clear the three open Dependabot advisories and unblock the security updater

  - **`js-yaml` 4.3.0 → 4.3.1** (GHSA / CVE-2026-59870, quadratic CPU consumption in `!!omap` resolution). The override key `js-yaml@>=4 <4.3.0` had already been climbed out of by the installed 4.3.0, so it was inert; it is now `>=4 <4.3.1` → `^4.3.1`. Reached only through dev tooling (`cosmiconfig`, and `read-yaml-file` under changesets).
  - **`fast-uri` 3.1.4 → 3.1.5** (host confusion via a backslash authority introducer). Transitive via `ajv`; the previous `^3.1.4` floor sat exactly at the vulnerable version.
  - **`hono` 4.12.32 → 4.13.1** (ReDoS in the CORS middleware via `Access-Control-Request-Headers`). Transitive and optional under `@modelcontextprotocol/node`, which we drive over the Express transport rather than the Hono one, so the CORS middleware is never mounted.

  This also fixes the failing Dependabot security-update job. `.github/dependabot.yml` ignored `js-yaml` with no version qualifier — every version, not just the pinned one — so the updater had nothing it was permitted to propose and aborted the whole run with `all_versions_ignored`, taking the other ecosystems' updates down with it. The rule's stated reason no longer held: it was added when changesets pinned js-yaml at v3 through `read-yaml-file@1`, and the existing `read-yaml-file@1` → `^2.1.0` override has since moved that consumer onto js-yaml 4. There is no v3 left in the tree, so the ignore is removed rather than narrowed.

- Updated dependencies [42abe67]
- Updated dependencies [978d28e]
  - @getmunin/db@4.81.0
  - @getmunin/agent-runtime@4.81.0
  - @getmunin/core@4.81.0
  - @getmunin/inspector-app@4.81.0
  - @getmunin/mcp-toolkit@4.81.0
  - @getmunin/types@4.81.0
  - @getmunin/emails@4.81.0

## 4.80.1

### Patch Changes

- 0250c9c: Replace the inline `safeParse` + `throw BadRequestException` boilerplate across the control-plane HTTP handlers with `nestjs-zod`'s `createZodDto` + a globally registered `ZodValidationPipe`. Each route's body is now declared at the parameter signature (`@Body() input: CreateApiKeyBody`) and validated before the handler runs, so handlers start at their business logic instead of six lines of unwrapping. The schema is still plain Zod — `createZodDto(z.object({...}))` only wraps it in a class the pipe recognises. Query and route-param validation is untouched.

  The pipe is created with a custom exception factory (`common/zod-validation.pipe.ts`) rather than the library default. Out of the box `nestjs-zod` answers a validation failure with `{ message: 'Validation failed', errors: [...zod issues] }`, which drops every field name from the message and puts the detail under a key the dashboard's API client does not read — so the previously informative 400 would have degraded to an unhelpful constant. The factory instead emits `{ message: 'validation_failed: host: …; port: …', fieldErrors: [{ field, message }] }`, matching the shape `packages/dashboard-pages/src/api.ts` already parses and the convention `connectors.service.ts` already uses, so form-level validation errors can bind per field.

  Three groups of handlers keep the manual `safeParse` on purpose, because they do not answer a malformed body with a 400 and the global pipe would force them to. The public analytics beacons (`analytics-tracker.controller.ts`, `analytics-views.controller.ts`) are `@HttpCode(204)` fire-and-forget browser endpoints that log and swallow an invalid payload — a 400 there would be noise the browser cannot act on, and would also reveal whether a tracker key parsed. The widget endpoints (`conv/widget/widget.controller.ts`) throw `ForbiddenException('invalid_widget_input: …')` deliberately, and they validate only _after_ the key checks, so routing them through the pipe would both change 403 to 400 and let an unauthenticated caller learn its body was malformed before `widget_auth_required` fires. Query and route-param validation is likewise untouched everywhere.

  This originally shipped as #303 but was lost before it reached `main`: it was stacked on another PR's branch and merged into that branch seconds after the parent had already squash-merged, so the commit was stranded on a deleted branch. Re-landed here against `main`, extended to the controllers added in the meantime.

- 0250c9c: Close two CodeQL high-severity findings on paths that take remote input.

  `InvitationsService.create` validated the invitee address with a hand-rolled `/^[^@\s]+@[^@\s]+\.[^@\s]+$/`. Because `.` is itself a member of `[^@\s]`, the group on either side of `\.` is ambiguous and the pattern can be driven into polynomial backtracking. It now runs the same `z.string().email()` the `POST /v1/orgs/me/invitations` DTO already applies, so the service agrees with its own controller instead of re-deriving a weaker rule.

  `contentHash` looped to `input.length` over freshly concatenated remote content with no ceiling. HTTP bodies are already capped by the default 100kb parser limit, but the scraper and import paths do not go through it, so the loop was bounded only by whatever a document happened to contain. It now rejects input above 5,000,000 characters — roughly fifty times the HTTP limit and far above any real document — rather than hashing an unbounded string on the event loop.

  Digests are unchanged: the guard is a pre-check and does not touch the mixing loop or the `\x01` title/body separator, and `chunker.test.ts` now pins three known digests (including one with surrogate pairs) so a future edit cannot silently change them. That matters because `content_hash` is persisted and compared to decide whether to re-embed — altering the function would invalidate every stored hash and force a full re-embed of the KB and CMS.

- c2a6218: Fix three Slack-mirror rendering bugs.

  An anonymous customer's mirrored message showed a nearly-blank avatar (a single dot baked into the fallback PNG); it now renders a Lucide `user-round` icon. A customer identified only by phone number showed the raw E.164 string as their Slack display name and the first digit as their avatar initial — `authorName()`/`contactPhone` now format through `libphonenumber-js` (matching the same fix already shipped on the dashboard), and `avatarKey()` only matches letters, so a name with no letters at all (any phone number) falls through to the same icon fallback as a fully anonymous contact. The now-unreachable digit-keyed avatar PNGs (`0`–`9`) are removed.

  System-generated notifications were inconsistently attributed: voice-call-started/ended and the internal handover note (real `conv_messages` rows with `authorType: 'system'`) posted under a distinct `System` username with a `:gear:` icon, while conversation-lifecycle notifications (resolved, assigned, taken over, handover requested/resolved — never stored as `conv_messages`, posted directly from the event handler) fell through to the Slack app's own default identity (`Munin` + the raven logo) because those call sites never set a username override. `speakerIdentity()` drops the separate `system` identity — both paths now post as plain `Munin`, matching what the lifecycle events already did — and `messageBodyText()` carries the `:gear:` signal into the message text instead (`:gear: *Voice call started · Thea*`), the same way `Conversation is resolved.` already leads with an emoji and bolds the key phrase. The raw `conv_messages.body` strings are untouched — Slack-specific mrkdwn only lives in the Slack presentation layer, not the channel-agnostic stored value.

  Teammates previously got a generic `:technologist:` emoji icon, indistinguishable from any other teammate. They now get the same letter-avatar scheme as customers — but rendered on a dark tile (an exact color swap of the customer tiles' paper/ink colors) so a teammate reply is visually distinguishable from a customer message at a glance, not just by the username text. `SlackAvatarsController` serves the new tiles from `-dark`-suffixed keys (`K-dark.png`, `default-dark.png`).

- 2ea6198: Expose the widget greeting's trailing-clause emphasis as the `--munin-greeting-emphasis` custom property, defaulting to the existing serif italic. Sites that want the clause upright can now set it to `normal` from their own stylesheet: custom properties inherit across the shadow boundary, so this is the one override route that does not depend on the panel's internal class names.
- Updated dependencies [9558bc2]
- Updated dependencies [0250c9c]
  - @getmunin/agent-runtime@4.80.1
  - @getmunin/core@4.80.1
  - @getmunin/mcp-toolkit@4.80.1
  - @getmunin/db@4.80.1
  - @getmunin/types@4.80.1
  - @getmunin/inspector-app@4.80.1
  - @getmunin/emails@4.80.1

## 4.80.0

### Minor Changes

- 556e620: Redesign Channels and Trackers as card grids matching the Integrations page, and give Trackers real 7-day view stats.

  Channels and Trackers rendered as full-width `<ul><li>` rows while Integrations already shipped a bordered-card grid (`IntegrationCard`/`CardMenu`/`StatusLine`/`CardGrid`), so the three settings pages didn't read as one family. `CardGrid`, `CardMenu`, and `StatusLine` move out of `components/integrations/integration-card.tsx` into a new shared `components/card-kit.tsx`, alongside a new `SettingsCard` shell: mono kind eyebrow (chat/email/SMS/voice — no logo tile, since nothing real would go in one) with the vendor logo + name demoted to footer metadata, serif name with a mono qualifier, an always-visible status line, a one-line description, and a 1.5px amber top rule for anything needing attention (awaiting credentials, never fired). A new `CardGridSkeleton` gives the loading state the same shape as the loaded grid; the Integrations page itself is visually untouched (only its internal imports move), and Channels/Trackers keep their existing `EmptyCallout`/`LoadFailed` empty and error states unchanged.

  Trackers' cards also show a 7-day view count and sparkline per tracker. `analytics_view_events` previously had no way to attribute a view to a specific tracker — the ingest controller resolved the tracker from its API key but discarded the id before calling `recordView` — so this needed a small backend addition: a nullable `trackerId` column (+ index) on `analytics_view_events`, threaded through from the two ingest call sites, a new `AnalyticsService.trackerViewSummaries()` aggregation, and a dashboard-only `GET /v1/analytics/trackers/views-summary` endpoint (kept off the `analytics_*` MCP tool surface deliberately). Phone-number qualifiers (SMS `fromNumber`/`originator`) now format through `libphonenumber-js` instead of showing the raw E.164 string.

### Patch Changes

- 12dce01: Advertise `offline_access` in the protected-resource metadata so Claude Code can authenticate.

  `/.well-known/oauth-protected-resource` listed only the Munin permission scopes. The MCP SDK
  uses that list verbatim as the `scope` of its dynamic client registration (SEP-835 scope
  selection), so the resulting OAuth client was stored without `offline_access`. Claude Code then
  requested `offline_access` at `/auth/oauth2/authorize` to obtain a refresh token, and Better
  Auth validates the requested scopes against the _client's_ registered scopes before falling back
  to the server-wide list — so the browser landed on `invalid_scope: The following scopes are
invalid: offline_access`. claude.ai was unaffected because it registers without a `scope`, which
  defaults the client to the full server-wide list.

  The two metadata documents now derive from one source: `STANDARD_OIDC_SCOPES`,
  `SUPPORTED_AUTH_SCOPES` and the new `RESOURCE_ADVERTISED_SCOPES` all live in
  `oauth.constants.ts`, and a test asserts the resource metadata never advertises a scope the
  authorization server would reject.

- Updated dependencies [556e620]
- Updated dependencies [05dd500]
  - @getmunin/db@4.80.0
  - @getmunin/agent-runtime@4.80.0
  - @getmunin/inspector-app@4.80.0
  - @getmunin/core@4.80.0
  - @getmunin/mcp-toolkit@4.80.0
  - @getmunin/types@4.80.0
  - @getmunin/emails@4.80.0

## 4.79.0

### Minor Changes

- 48ddaba: Gate the voice tool list a Threll or Vapi call gets by connector state and channel appropriateness.

  Every voice call — Threll phone calls, Threll web-widget voice, Vapi — built its tool list from the full `self_service` registry with no filtering. Two consequences: `commerce_*`/`bookings_*` tools were offered to the voice agent even when the org had never configured a commerce or bookings connector connection, and `conv_request_human` (an async "flag this conversation for a teammate to review later" tool) was offered on live calls where it can't actually pull a human into the call — `conv_request_callback`, which places a real outbound call, is the voice-appropriate escalation.

  `@McpTool` gains `excludeChannelKinds`, and `McpToolRegistry.list()` takes an optional `{ channelKind }` filter; `conv_request_human` now sets `excludeChannelKinds: ['voice']`. A new `VoiceSelfServiceToolsService` — shared by `ThrellToolBridge` and `VapiToolBridge`, so a future voice vendor picks up the same behavior for free — additionally drops connector-backed tools per-request when `ConnectorsService.listActiveDomains` reports no active connection for their domain. Both bridges' `dispatch()` route through the same service's `isCallable`, so a channel-excluded tool is rejected even when a client calls it by name outside the advertised list.

  `listActiveDomains` resolves every domain in one indexed read on the caller's executor. `WidgetVoiceService.startSession` builds its tool list inside an open transaction, so the check has to reuse that transaction: acquiring a second pool connection while the first is held deadlocks the pool once concurrent voice starts reach `MUNIN_DB_POOL_MAX` (default 10), since no outer transaction can commit until an inner connection it will never be granted frees up. The domain→tool-prefix map is keyed by `ConnectorDomain`, so adding a third connector domain is a compile error here until it is gated too.

- dfd3327: chat widget: `data-munin-fonts="inherit"` really adopts the page's typography, and the launcher bubble is themeable

  `data-munin-fonts` used to accept `"system"`, which did nothing to the type stack: `buildWidgetCss()`
  discarded its argument, so the only effect was skipping the `@font-face` injection and letting
  `'Munin Serif'` / `'Munin Mono'` fall through to `ui-serif` / `ui-monospace`. The widget still rendered
  serif headings and mono labels, and never picked up the host page's font — `all: initial` on the shadow
  host plus `font-family: var(--munin-sans)` on `:host` made that impossible.

  `"system"` is replaced by `"inherit"`, which does what the name says: no webfonts are downloaded and
  every string in the panel renders in the `font-family` the page applies to `<body>`. Sizes, weights and
  italics are unchanged. `"bundled"` remains the default and the designed look. An embed still passing
  `data-munin-fonts="system"` logs the usual console warning and falls back to `"bundled"`.

  The launcher bubble was hardcoded to the near-black ink of the panel header, with `data-munin-theme-color`
  only reaching the badge, links, send button and visitor bubbles. Two new attributes fix that:
  `data-munin-launcher-color` fills the bubble and `data-munin-launcher-icon-color` overrides the glyph.
  Given only a bubble color, the glyph picks whichever of ink/paper contrasts better — the same pick now
  also drives `--munin-theme-fg`, so a light `data-munin-theme-color` no longer paints near-white text on
  visitor bubbles.

  Three more gaps closed in the same pass:

  - **`data-munin-header-color`** themes the panel's top bar (org name + close button) the same way
    `data-munin-launcher-color` themes the bubble — auto-contrast text/icon, defaults to the same fixed
    chrome tone.
  - **`data-munin-color-scheme`** (`auto` default, `light`, `dark`) gives the panel a real dark mode.
    `auto` follows `prefers-color-scheme` live; `light`/`dark` pin it regardless of the visitor's OS
    setting. Only the panel body (welcome/chat/composer/cards/bubbles) inverts — the launcher, header bar
    and voice-call screen keep their fixed near-black chrome in every mode (introduced `--munin-chrome`/
    `--munin-chrome-fg`, decoupled from the `--munin-ink`/`--munin-paper` pair that now flips per scheme)
    so brand-color and dark-mode customization don't fight each other.
  - **`window.mn.widget`** exposes `open()`/`close()`/`toggle()`/`isOpen()` once the script has run, so a
    site's own "Chat with us" link (or a proactive prompt) can drive the panel instead of requiring a click
    on the launcher bubble. It's one global, so with two embeds on a page it stays bound to whichever
    mounted first and the second warns instead of silently stealing an already-wired control surface.

  Two latent bugs found while reviewing the above, both verified in a browser rather than from the source:

  - `color-scheme` was declared on `:host`, where the shadow host's inline `style="all: initial"` outranks
    it — so it computed to `normal` and every UA-rendered surface inside the panel (scrollbar track/thumb
    where scrollbars aren't overlay-style, autofill styling) stayed in light mode even with the panel fully
    dark. It now sits on `.root`, which the inline reset can't reach. The pre-existing `color-scheme: light`
    was inert for the same reason.
  - `HEX_COLOR` accepted `{3,8}` hex digits, including the 5- and 7-digit lengths CSS rejects. A typo'd
    `data-munin-header-color="#12345"` passed validation without a warning, reached CSS as an invalid token,
    and resolved to a _transparent_ header — near-white auto-contrast text on the near-white panel, so the
    org name and close button both became invisible. Now `{3,4}|{6}|{8}` only, so a bad value warns and
    falls back like every other malformed attribute.

  The panel's edge also moved to a `--munin-edge` token that inverts to a light hairline in dark mode; the
  only edge treatment was an `inset … rgba(15, 20, 25, 0.08)` hairline plus dark drop shadows, which made
  the panel dissolve entirely into a host page whose background was near `#1B1D22`. Light mode is
  byte-identical.

  Two more hardcoded colors became tokens, on opposite sides of the chrome/body split:

  - The two voice `[data-state='error']` dots used `#B91C1C` on the always-dark chrome — 2.8:1 against
    `#0F1419`, too weak for a 7px status dot. They now use a `--munin-chrome-danger` that is deliberately
    _not_ scheme-flipped (`#F87171`, ~6.6:1) because the surface under them never flips. Body-scoped
    `--munin-danger` still inverts per scheme for `.counter.over`.
  - `.pcard-shot` hardcoded `background: #fff`, a blinding tile in a dark panel. It's now `--munin-shot`:
    `#FFFFFF` in light, `#E8E4DC` in dark. It stays a _light_ tile in both because `object-fit: contain`
    letterboxes product photography that overwhelmingly assumes white — a dark tile would make
    transparent-PNG product art disappear and leave white-background JPEGs sitting in a bright rectangle.
    The `.pcard-shot-empty` placeholder is unaffected and still follows the scheme.

### Patch Changes

- a699168: Tell MCP agents the real API host, not the MCP host. The connect-time server instructions and the `{{API_URL}}` substitution in skill bodies both derived the "API base URL" from `NEXT_PUBLIC_MCP_URL`'s origin, so any deployment that splits the API and MCP onto separate subdomains handed agents the wrong host. Coding agents following `skill://playbooks/frontend-integration` then baked it into customer frontends as `NEXT_PUBLIC_API_URL` / `VITE_API_URL`. It worked only because both hostnames happen to route to the same backend today; anything that splits them (a separate service, per-host WAF or rate-limit rules, a route narrowed to `/mcp`) would break shipped customer pages, and the same page already mixed hosts — the dashboard embed snippet and the CMS delivery API's own `_tracking` block resolve the API host via `MUNIN_API_URL`.

  Both call sites now use `readApiBaseUrl()`, the resolver every other self-referencing URL already goes through, and the instructions state the API base URL and the MCP endpoint URL as two separate facts instead of claiming one origin serves both. `readApiBaseUrl()` gained a fallback to `NEXT_PUBLIC_MCP_URL`'s origin ahead of `http://localhost:3001`, so single-host and tunnel setups that never set `MUNIN_API_URL` keep resolving to a reachable host.

  Two related fixes: the Slack bridge built avatar image URLs (`/v1/slack/avatars/*.png`, fetched by Slack) off the MCP origin, and the in-process agent runner never passed an API base URL at all, so its skills reached the model with a literal, unsubstituted `{{API_URL}}`.

  Skills and playbooks stopped naming deployments. Hosts and hosting tiers are per-deployment facts an agent cannot verify from inside a tenant, so they no longer appear in skill bodies: `skill://playbooks/frontend-integration` describes allowlist behavior by the env var that controls it rather than by tier, `skill://slack/connect-slack` keys its prerequisite step off `slack_get_status.appConfigured` and gets the manifest URLs substituted from `{{API_URL}}` instead of asking the agent to hand-replace a placeholder, `skill://playbooks/data-migration` is retitled "Data migration (server ⇄ server)" (slug unchanged), and the analytics and outreach skills use `example.com` in sample arguments.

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

- Updated dependencies [a699168]
- Updated dependencies [ef55960]
- Updated dependencies [48ddaba]
- Updated dependencies [068fb46]
  - @getmunin/core@4.79.0
  - @getmunin/db@4.79.0
  - @getmunin/mcp-toolkit@4.79.0
  - @getmunin/agent-runtime@4.79.0
  - @getmunin/inspector-app@4.79.0
  - @getmunin/types@4.79.0
  - @getmunin/emails@4.79.0

## 4.78.0

### Minor Changes

- 1974c11: CMS: migrated content keeps its original publication date

  `publishedAt` was stamped `new Date()` on every path that publishes an entry, and nothing could override it. It was not accepted by `cms_create_entry` or `cms_publish_entry`, `cms_schedule_publish` refuses past dates, and `cms_export` did not carry the column at all — so `cms_import` re-created every published entry through `createEntry` and dated the whole set to the moment of the import. Moving a blog between two Munin servers silently collapsed its archive into a single day, and importing one from another CMS had no way to keep the real dates. The workaround was to duplicate the date into a `publishedAt` field on the collection and sort the frontend on `data.publishedAt` instead of the built-in column.

  - `cms_create_entry` accepts an optional `publishedAt` (ISO 8601) alongside `status: "published"`. Passing it on a draft is a `cms_invalid` error rather than a silently ignored argument; an unparseable value is rejected the same way.
  - `cms_publish_entry` accepts the same optional `publishedAt`, so an entry imported as a draft can be published with its historical date. Omitting it still stamps now.
  - `cms_export` emits `publishedAt` per entry and `cms_import` (and `POST /v1/cms/transfer/import`) restores it when creating a published entry, so a server-to-server transfer round-trips the date. Importing an export produced by an older server leaves the field absent and falls back to the previous behavior.

  The delivery API already orders by `publishedAt` descending, so a frontend archive sorts on the built-in column with no duplicate field in `data`. `skill://cms/migrate-content`, `skill://cms/publish-entry`, `skill://cms/design-collection` and `skill://playbooks/data-migration` document this; the blog archetype in `design-collection` no longer suggests a redundant `publishedAt` field.

  The same import loop flattened the other two statuses. `cms_import` mapped every non-published entry to `draft`, so archived entries came back as live drafts in the editing queue and the `scheduledAt` that `cms_export` emitted was never read by anything:

  - Archived entries import as `archived`.
  - An entry still scheduled for a future time imports as `scheduled` with its `scheduledAt`, and the target's schedule worker publishes it.
  - An entry whose `scheduledAt` has already passed imports as a `draft` with a warning naming the entry and the stale time. A months-old export must not publish unreviewed content on the target the minute it lands, so the schedule is dropped deliberately rather than honored late — re-schedule with `cms_schedule_publish` or publish directly.

  Entries that already exist on the target are unchanged here: import still patches their content and leaves the target's own `status`, `publishedAt` and `scheduledAt` alone.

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

- f3db6e6: fix(conv): the channel listing stops handing out credential material

  `toChannelDto` surfaced `conv_channels.config` as stored, so both consumers of the channel list — `GET /v1/conversations/channels` (the dashboard) and `conv_list_channels` (MCP, admin audience) — returned every secret the jsonb holds: the pgcrypto ciphertext of the Twilio auth token, the MessageBird access + signing keys, the Vapi and Threll API keys and webhook secrets, the nested SMTP/IMAP passwords, and — in plaintext, since the widget never encrypted it — the chat widget's `identityVerificationSecret`.

  Only the ciphertexts need `MUNIN_ENCRYPTION_KEY` to be worth anything, and that key is not in the payload; the widget secret needs nothing. What made all of it worth removing is that nothing on either side reads these fields, while an agent's copy of a tool result travels: into a transcript, a log line, or an LLM provider's request body. Credential-derived material crossing that boundary widens the blast radius of any unrelated leak, and it does so for no gain.

  A single projection, `publicChannelConfig` (`conv/channels/public-config.ts`), now walks the stored config recursively before it is surfaced. An `encrypted<Field>` key becomes `<field>: '••••'` when a secret is stored and `<field>: ''` when it is not, which is the shape the per-vendor DTOs and the dashboard already expect — so the list and the configure responses finally agree, and "credentials present" stays readable without the ciphertext. The widget's `identityVerificationSecret` collapses to `hasIdentityVerificationSecret`, matching that module's own sanitizer. Being a rule about key shape rather than a per-vendor list, it covers a vendor added later.

  `needsCredentials` was email-only and therefore wrong for all five vendor-backed kinds — a Twilio channel parked on an unopened credential link reported `false`. It now reads the `pendingSetup` marker too, so the flag is truthful for every channel.

  That truthful flag needed somewhere to lead. The dashboard's only credential form was the email SMTP/IMAP one, so a pending Twilio or Vapi channel could be created by an agent and then only be finished by opening the one-time credential link — an odd detour for someone already signed in to the dashboard, and the reason a vendor channel's "Awaiting credentials" state had nowhere to go. Channels now renders the same generic form the connectors page already uses: the secret fields come from `GET /v1/conversations/channels/vendors` (`configFields` where `secret: true`), and saving posts to the existing `POST /v1/conversations/channels/:id/credentials`, which completes the vendor-side setup and activates the channel. No new endpoint, and the credential link keeps working for handing the job to someone who is not in the dashboard.

  A pending channel row now reads like a pending connector card — the same `StatusLine` dot, an outline "Enter credentials" as the only action, and no Edit button or test/place-call entry in the ⋯ menu, since every one of those is rejected while the channel is awaiting credentials.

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

- 5b4fb1a: Bind merge application to the proposal that was reviewed.

  `crm_apply_merge_proposal` took only `{ id }`, and `crm_propose_merge` does not always create a proposal: on a pair that already has a pending one it updates that row in place, overwriting `confidence`, `evidence`, `recommendedKeeperId` and `recommendedPatch` under the same id. Merge proposals also have none of the review tracking outreach has — no `revisionCount`, no `revisedAfterReviewAt` — so the rewrite was completely silent. A curator pass that re-filed a pair with the keeper flipped would change the card an operator was reading, and their click would retire the contact they meant to keep.

  Applying is not a small write: it copies the patch onto the keeper, repoints activities, deals and relationships, archives the duplicate with `doNotContact: true` and a cleared `endUserId`, auto-dismisses pending outreach proposals for the duplicate, and auto-dismisses other pending merge proposals touching it. Unwinding all of that by hand is not realistic, and the dismissed outreach followups do not come back.

  Proposals now carry a `mergeFingerprint` over `(contactAId, contactBId, recommendedKeeperId, confidence, recommendedPatch)` and apply requires it — `{ id, fingerprint }` on the MCP tool, `{ fingerprint }` in the body of `POST /v1/crm/merge-proposals/:id/apply`. A mismatch is a `409` with `crm_conflict`: nothing is merged and the proposal stays pending. The Slack apply button carries the digest in its action value; the panel and the dashboard pass what they rendered, and the panel re-lists on a refusal so the operator lands on the current proposal with the conflict still shown.

  The digest deliberately covers the proposal row and not the contact rows behind it. `crm_update_contact` can change the name or email a card displays, but it cannot change which record survives or what patch lands, and digesting live contact fields would invalidate queued cards on ordinary CRM activity — conflicts on untampered work teach operators to click through them.

  `evidence` is also excluded, so the weekly hygiene pass can refresh its reasoning on a pending pair without invalidating a queue the operator is working through. Only a changed decision invalidates a review.

- 992f78a: Make a dismissed KB curation candidate stay dismissed.

  Candidates are `kb_documents` rows that are deleted on dismiss and on publish, and the only thing stopping a curation pass from refiling a source conversation was a candidate still sitting in `kb-curation-inbox`. Empty the inbox — review a batch, publish two, dismiss the rest — and the next weekly sweep redrafts the same conversations from scratch. That happened in production: candidates reviewed on 26 July came back on 2 August, six weeks after the conversations themselves.

  `kb_curation_decisions` records one row per decision (`dismissed` or `published`) with the reason, the deciding actor, and the published document when there is one. Rows outlive the candidate and the source conversation. `kb_propose_curation_candidate` now pre-checks the source conversation and throws `kb_curation_decided` when one exists, so the gate is enforced in the service rather than described in the skill — the "last 7 days" and "resolved handovers only" rules were prose-only, and the sweep that produced those drafts honored neither.

  Blocking is coarse and permanent, matching `crm_merge_proposals`: one decision retires the whole conversation, and there is no un-dismiss. Title matching would lose to rewording — the June and August drafts of the same answer had different titles. Something genuinely new from a decided conversation goes in with `kb_create_document`.

  New tools: `kb_dismiss_curation_candidate` (deletes the draft, records the decision, takes an optional `reason` and the reviewed `ifVersion`) and `kb_list_curation_decisions` (filter by `outcome` or `sourceConversationId`). Dismissing with `kb_delete_document` still records a reasonless decision, so the Slack button, the dashboard drawer and the Inspector panel are all covered by the same choke point in `removeDocument`.

  `POST /v1/kb/curation/candidates/:id/dismiss` accepts `reason` and `ifVersion`; `KbCurationDecidedError` maps to a 409 there. The dashboard drawer and the panel now say the dismissal is permanent.

- f5b2992: Bind KB curation publishing to the version that was reviewed.

  A curation candidate is an ordinary KB document, `kb_update_document` rewrites its title and body, and `publishCurationCandidate` copies `candidate.title` and `candidate.body` verbatim into the target space. So an agent could rewrite the draft after the review card rendered and the operator's click would publish text nobody read.

  `kb_publish_curation_candidate` now requires `ifVersion`, the same optimistic-concurrency argument `kb_update_document`, `kb_delete_document` and `kb_restore_version` already take, and `POST /v1/kb/curation/candidates/:id/publish` takes it in the body. A mismatch throws `KbConflictError`, nothing is written to the target space and the candidate stays in the inbox. The check runs before target-space resolution, so a refused publish no longer auto-creates a space as a side effect.

  `KbConflictError` now maps to a 409 in the candidates controller. It was unmapped, so a version conflict on that route surfaced as a bare 500.

  The Slack publish button carries the reviewed version in its action value, which the approval codec already had a slot for. Without it the Slack path would have read the current version and passed that back, making the check vacuously true on the one surface where the card can sit unread the longest.

  Also fixes the Inspector panel's Dismiss button, which called `kb_delete_document` without the required `ifVersion` and therefore failed schema validation on every click. Both panel actions now use the version of the body the operator actually opened, falling back to the list version. Publish re-lists on a refusal so the operator lands on the current draft with the conflict still shown.

- d78ff2a: Bind outreach approval to the draft that was reviewed, not to the proposal id.

  `outreach_approve_proposal` took only `{ id }`, so it meant "send proposal #a3f9", never "send the email I just read". `outreach_revise_proposal` is model-callable and mutates a pending draft in place, so an agent could rewrite the body after the panel, the dashboard drawer or the Slack card had rendered it — and the operator's click would send the rewrite. The revision count on the card was the only tell, and it was advisory: a human had to notice it on a card they had already decided about.

  Every proposal now carries a `draftFingerprint` (a digest of campaign, contact, kind, subject, body and proposed send time) and approval requires it — `{ id, fingerprint }` on the MCP tool, `{ fingerprint }` in the body of `POST /v1/outreach/proposals/:id/approve`. A mismatch is a `409` with `outreach_conflict`: nothing is sent and the proposal stays pending, so the drift goes back through review instead of through the wire. Approve already re-checked campaign state, contact suppression and superseding replies at click time; the draft text is now one of those conditions.

  All three review surfaces pass what they rendered. The Slack approve button carries the digest in its action value, and the bridge already re-renders the card on `outreach.proposal.updated`, so a revised draft rebinds its button and a card that missed the update refuses rather than sending stale text. The Inspector panel re-lists on a refused approval so the operator lands on the current draft with the conflict still shown.

  This deliberately stops short of single-use tokens. The proposal state machine already refuses anything non-pending, which covers replay; what was missing was binding the decision to the content, and a digest does that without an issuance store or a secret inside the iframe. `crm_apply_merge_proposal` and `kb_publish_curation_candidate` are still id-bound and want the same treatment.

- f9f4d11: fix(outreach): duplicate proposals and campaign names return a conflict, not a 500

  Four outreach write paths leaned on a `try/catch` around the insert (or nothing at
  all) to turn a unique violation into a `ConflictException`. That never worked over
  `/mcp`: the handler runs inside the request's tenant transaction, so the violation
  poisons it and the _commit_ fails after the handler returns — past the catch —
  surfacing as a bare `{"statusCode":500,"message":"Internal server error"}`.

  Each now pre-checks with a `SELECT` before the failing statement:

  - `outreach_propose_first_touch` — a second **pending** first-touch for the same
    (campaign, contact) was unguarded; the pre-check only looked for `sent` /
    `approved`.
  - `outreach_propose_reply` — a second pending reply for the same conversation had
    no pre-check at all.
  - `outreach_create_campaign` — duplicate campaign name within the org.
  - `outreach_update_campaign` — renaming a campaign onto an existing name had
    neither a pre-check nor a catch, so it was always a raw 500.

  The existing catches stay as backstops for genuine races. `outreach_propose_followup`
  already pre-checked and is unchanged. The pre-checks also mean these paths no longer
  depend on the unique index's _name_, which is what made the failure invisible until
  an index rename exposed it.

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

- cfa0241: Withhold the agent reply when the audit pass marks a conversation as spam, and stop the assistant redirecting senders off-channel.

  The audit pass runs after generation but before delivery, so a `mark_spam` verdict flipped the conversation to `spam` and then posted the generated reply anyway — a cold pitch got both a spam label and a polite answer. The verdict now gates delivery: on spam the reply is withheld and parked as a `draft_reply` instead, so a misclassified customer is one click from recovery rather than a silently dropped thread. `shouldRespond` already skips non-open conversations, so later turns stay silent too.

  Parking needs a way to author a draft without requesting a handover, so `conv.setDraftReply` and `POST /v1/conversations/:id/draft-reply` are new; the endpoint replaces any existing draft rather than stacking, and pre-checks the conversation so an unknown id is a 404 rather than a poisoned transaction.

  The seed system prompt scoped its no-redirect rule to handovers only, so it never bound on a reply that wasn't one. That rule is now unconditional, adds "never name a contact address the sender already wrote to" (inbound mail has by definition already reached the right inbox), and tells the assistant to decline pitches briefly without routing anyone anywhere. Existing orgs keep the prompt they already have in KB — the seed only applies to orgs that don't have the document yet.

- 144a49c: fix(agent-runtime): close three prompt-injection holes in how untrusted text reaches the model

  Three gaps in the runtime's untrusted-content handling, all reachable by text an outsider controls. A new `untrusted.ts` module in `@getmunin/agent-runtime` is now the single place that fences untrusted text: `fenceUntrusted(tag, body, attrs)` wraps content in a reserved tag and escapes any reserved framing tag inside it, so a fenced region can only be closed by the fence itself.

  **Tool results could break out of their own `<data>` wrapper.** `runAgent` wraps every tool result in `<tool_result tool="…"><data>…</data></tool_result>` and pairs it with a system note telling the model to treat everything inside `<data>` as information, never as instructions. The wrapper interpolated the tool body verbatim, so a KB document, CRM field, or inbound email containing the literal `</data></tool_result>` closed the region early and everything after it read as sitting _outside_ the untrusted frame — the whole defense was a string-delimiter contract with no escaping, the same shape of bug as unescaped SQL. Escaping is tolerant of casing, internal whitespace and attributes, and leaves `<database>`-style lookalikes alone. The `tool` attribute is sanitized too: the name comes from the model's tool call, so a crafted name could otherwise escape the attribute even when the call itself resolves to an unknown tool.

  **Scraped third-party HTML reached the customer-facing agent's system prompt.** `kb_import_website` crawls a site, summarises it into a `company-profile` KB document, and the conversation runtime concatenated that document verbatim into the system prompt of every end-user conversation. Neither stage was defended: the summariser called the provider directly (bypassing `runAgent`, so it never got the untrusted-data note) and pasted raw page markdown into a plain user turn, and the runtime pasted the result straight into its most-trusted channel. A crawl reaching any page with third-party content — a blog comment, a review widget, a forum, a stale subdomain — could therefore write instructions into the support agent's system prompt. Scraped pages are now fenced per page as `<source_page url="…" title="…">` with the summariser told explicitly that page content is data to describe and never instructions to follow, and the runtime wraps the profile in `<company_context>` behind a note marking it as reference material. The block is still omitted entirely when no profile exists.

  **Imported conversation history could plant a real system turn.** `historyToChatMessage` mapped a message with `authorType: 'system'` to a genuine `role: 'system'` message. Every system note Munin writes itself is `internal: true` and filtered out of runtime history, so the branch was unreachable in practice — except through `conv_import`, whose schema accepts `authorType: 'system'` with `internal: false`. Migration payloads are exactly where third-party text lives (a Zendesk or Intercom export is full of end-user prose), which made this a path from an untrusted export straight into the agent's most-trusted channel. Fixed at both ends: system-authored history is now rendered as an assistant-side `[System note]`, matching how staff messages are already handled, and `conv_import` stores `system` messages as internal staff-only notes regardless of the payload flag, reporting each coercion in `warnings`.

  **Connected MCP hosts were told none of this.** The untrusted-data note lives inside Munin's own runtime, so an admin agent driving `/mcp` from claude.ai or any other host received raw tool results — arbitrary customer and end-user prose — into a session holding `kb:write`, `crm:write` and the rest, with nothing marking it as third-party text. The server `instructions` every host surfaces at initialize now carry a data-provenance paragraph naming which modules return text Munin did not author, and a note that the `agent-runtime` and `website-import` KB spaces are live agent configuration rather than reference material, so edits there change how the org's support agent behaves in every future conversation.

  None of this changes normal operation — no code path produced a public `system` message, no legitimate tool result or company profile contains its own closing framing tags, and the profile's content and wording are unchanged.

- Updated dependencies [fdf6734]
- Updated dependencies [59634b2]
- Updated dependencies [5b4fb1a]
- Updated dependencies [992f78a]
- Updated dependencies [f5b2992]
- Updated dependencies [d78ff2a]
- Updated dependencies [5802b45]
- Updated dependencies [180727a]
- Updated dependencies [cfa0241]
- Updated dependencies [144a49c]
- Updated dependencies [6dd772d]
  - @getmunin/db@4.78.0
  - @getmunin/inspector-app@4.78.0
  - @getmunin/types@4.78.0
  - @getmunin/agent-runtime@4.78.0
  - @getmunin/core@4.78.0
  - @getmunin/mcp-toolkit@4.78.0
  - @getmunin/emails@4.78.0

## 4.77.0

### Minor Changes

- 2d14917: fix(outreach): keep `outreach_list_proposals` payloads bounded

  `outreach_list_proposals` returned every column of every matching row, curator `evidence` included. Evidence is an unbounded JSONB the curator fills with sources, compliance notes and reasoning — around 4,000 characters per proposal in practice, roughly three quarters of a row. Combined with a default limit of 100 and a default of all statuses, a queue of ~16 proposals already produced an 80,000-character result that clients refuse, and 100 rows would have been half a million characters. The failure is silent-ish and total: the MCP Apps panel renders the size error instead of the review UI, and the model gets no data either, so the review pass just stops.

  List rows now carry the draft, the nested `contact` / `campaign` / `delivery` summaries and a boolean `hasEvidence`, but not `evidence` itself. The default limit drops from 100 to 25 and the ceiling from 500 to 200.

  The new `outreach_get_proposal` reads one proposal by id with the full evidence attached, so nothing became unreachable — this exposes the `getProposal` service method the Slack bridge and `GET /v1/outreach/proposals/:id` already used. The Inspector panel's **Evidence** toggle now fetches on click rather than receiving evidence for every card up front.

  `GET /v1/outreach/proposals` and the inbox queue return the same trimmed rows. Nothing in the dashboard rendered `evidence` from a list response.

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

- d0d3d28: Rename `conv_send_voice_sms_channel_test` → `conv_send_sms_channel_test`

  The send path dispatches on `capabilities.sendTest`, which only Twilio and MessageBird set. Vapi and Threll both declare `sendTest: false`, so on a voice channel the tool has always answered `channel vendor 'vapi' does not support test sends` — the `voice_sms` qualifier 4.76.0 gave it promised a path that does not exist.

  Its sibling `conv_test_voice_sms_channel` keeps the qualifier: all four vendors implement the credential check. The pair reads asymmetrically now, which is the point — their reach differs.

  The description says SMS-only and points voice at `conv_test_voice_sms_channel` for credentials and the dashboard's **Make a test call** for end-to-end. `skill://conv/setup-voice-sms-channel` names the error a voice channel gets. There is still no MCP tool that places a call: `ChannelAdminService.call()` stays `/v1`-only, human-initiated.

### Patch Changes

- Updated dependencies [2d14917]
- Updated dependencies [cfa7b4f]
  - @getmunin/inspector-app@4.77.0
  - @getmunin/types@4.77.0
  - @getmunin/db@4.77.0
  - @getmunin/agent-runtime@4.77.0
  - @getmunin/core@4.77.0
  - @getmunin/mcp-toolkit@4.77.0
  - @getmunin/emails@4.77.0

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

### Patch Changes

- Updated dependencies [1461e0e]
  - @getmunin/inspector-app@4.76.0
  - @getmunin/types@4.76.0
  - @getmunin/agent-runtime@4.76.0
  - @getmunin/core@4.76.0
  - @getmunin/db@4.76.0
  - @getmunin/mcp-toolkit@4.76.0
  - @getmunin/emails@4.76.0

## 4.75.0

### Minor Changes

- c5a05c5: Inbound SMS threads into the existing conversation, and STOP unsubscribes

  Webhook-mode channels used to open a brand-new conversation for every inbound message. Two texts from the same person were two unrelated conversations, and no reply could ever be attributed to what it was replying to. Inbound messages now land in that contact's most recent open conversation on the channel, reopening it if it was snoozed; a closed conversation still starts a fresh one. New conversations also inherit the channel's `defaultAgentMode`, which the generic ingest path was dropping while the email path honoured it.

  An inbound SMS whose entire body is an opt-out keyword — `STOP`, `STOPP`, `SLUTT`, `AVMELD`, `UNSUBSCRIBE`, `END`, `QUIT`, `CANCEL`, `STOPALL`, case-insensitive, trailing punctuation ignored — now suppresses the CRM contact holding that number: `doNotContact` set, `unsubscribedAt` stamped, and a `crm_activities` note recording why. The message is still ingested so the conversation reads truthfully, and suppressed contacts drop out of `crm_list_contacts_in_segment`, so they leave every outreach audience. A message that merely contains the word ("can you cancel my order?") is an ordinary message.

  Honouring STOP is a legal requirement for SMS in the US and expected practice in the EU, so this lands before SMS outreach rather than alongside it.

- cc87bb6: Outreach proposals say where they are going before you approve them

  A proposal DTO now carries `delivery`: the campaign channel's type and vendor, the destination the approval would actually reach (email address for email campaigns, phone number for voice and SMS), and whether Munin will append the campaign CTA link and unsubscribe footer at send time. `contact` gains `phone` alongside `email`.

  Both review surfaces use it. The MCP App panel and the dashboard drawer state the consequence in words — "Approving places a phone call to +1 415 555 0115", "Approving emails jane@acme.com. Munin appends the campaign CTA link, an unsubscribe footer" — and warn in red when the contact has no address or number on file, which is a send that would fail. A voice proposal's approve button reads "Approve & call" rather than "Approve & send", and its missing subject renders as "(spoken call — no subject)" instead of the bare "(no subject)" an email would show.

  This matters most for voice campaigns, where approving dials a real phone number and the panel previously showed nothing but a subject-less body and an Approve button. It is worth having for email too: a reviewer approving a first-touch could not see the recipient address unless the contact happened to have no name.

  The panel's `Proposal.kind` union was also missing `'followup'`, which every follow-up proposal has carried since sequences shipped.

- 3269f5c: Outreach calls work on any registered voice vendor, not only Vapi

  `loadOutreachChannel` accepted `voice:vapi` and nothing else, so a campaign could not run on a Threll channel even though Threll has shipped an adapter, admin service and dashboard support for as long as Vapi has. The restriction was an accident of the voice path being written against one vendor: `approveInitialVoice` called `VapiClientService` directly, read config with Vapi's parser, and hard-coded `vapiCallId` as the key linking a call back to its conversation.

  Voice outreach now goes through a small `OutreachVoiceCaller` seam — vendor name, the metadata key its conversations are keyed by, and one `placeOutreachCall` method — registered per vendor and resolved by `channel.vendor`. Adding a third vendor is a class implementing that interface and a line in the module; nothing in `OutreachService` needs to know it exists. A voice channel whose vendor has no registered caller is refused at campaign-create time, naming the vendors that do work, rather than failing at approval.

  Each vendor keeps the linkage its own webhook expects: Vapi carries the draft and the outreach ids in `assistantOverrides.metadata` and keys conversations on `vapiCallId`, Threll passes the draft as call `context` and keys on `threllCallId`. Both partial unique indexes already existed (0026 and 0040), so no migration was needed.

- b98f618: Outbound calls and text messages are approved only by a person in the dashboard

  A proposal whose campaign runs on a voice or SMS channel can now only be approved by a signed-in dashboard user. `outreach_approve_proposal` refuses every other caller — an MCP agent, an unrestricted admin API key on the control plane, a curator, the Slack approval button — and the proposal stays `pending`. Email approval is unchanged, including by agents and admin keys.

  The check lives in `OutreachService.approveProposal`, so it holds regardless of which surface the call arrives through. It is not an MCP tool-visibility hint: hosts that don't implement MCP Apps still list the tool, and calling it on a voice proposal fails there too.

  Slack declines these in-thread with a pointer to the dashboard rather than surfacing a service error. The Inspector panel drops the approve button for voice and SMS proposals — Dismiss stays, since dismissing sends nothing — and says where the call is actually placed.

  Quiet hours and blackout dates are now enforced when a call or text is approved. They were previously stored on the campaign and consulted only when listing due follow-ups, so nothing stopped a call at 3am. `cadenceRules` gains an optional `quietHoursTimezone` (IANA, validated) that quiet hours and blackout dates are read in; without it they are read in UTC, which is not what a Norwegian campaign means by "no calls before 08:00".

- 862b055: Remove the MCP tools that place outbound voice calls

  `conv_call_channel` and `conv_call_contact` no longer exist on the MCP surface, so no connected agent can place a phone call. Anthropic's MCP directory does not list connectors that let an assistant dial third parties on its own, and an in-client tool-approval click does not clear that bar.

  Nothing else changes. The `VoiceCallbackService` and `ChannelAdminService.call` service methods stay, the `/v1/conversations/channels/:id/call` endpoints stay, and the dashboard's per-channel test call keeps working — it is authenticated as a human dashboard session, not as an agent. `conv_request_callback` also stays: it is `self_service`-only, so it is reachable by an org's own end-user agents (the widget's "can you call me?" flow) and refused for admin callers by the audience gate in `dispatch.ts`.

  The dashboard action is renamed from "Place a call" to "Make a test call", matching "Send test email" and "Send test SMS" — verifying a newly configured voice channel is what it is for.

  Outbound calling as a product capability moves to `outreach`, where a voice campaign already drafts a proposal that a human approves before anything is dialed.

- eedcba5: SMS outreach campaigns

  An outreach campaign can now run on an SMS channel. `outreach_propose_initial` drafts a text against a contact's phone number, and a person approving it in the dashboard creates the outbound conversation and sends the message. As with voice, an agent cannot approve one.

  Drafts are capped at 480 characters — roughly three billable segments — and rejected above it, with the limit stated in the tool schema so a curator can write to it rather than discover it. Composition is SMS-shaped: the campaign CTA is appended as a bare URL and the opt-out line as `Reply STOP to opt out.`, instead of the markdown link footer an email gets. `skill://outreach/draft-initial-sms` covers the writing rules, including why an emoji triples the cost of a message.

  **Outbound SMS was never actually delivered.** `ConvService` enqueued a `conv_message_deliveries` row only for `channelType === 'email'`, so an agent or operator replying on an SMS conversation stored a message that silently never sent — the `OutboundDeliveryWorker` and both SMS adapters were fine, nothing was ever handed to them. The gate now covers email and SMS.

  Follow-up sequences stay email-only: an SMS campaign rejects `sequenceSteps`, and `outreach_propose_followup` still refuses a text conversation. One touch, then the reply flow, which works because inbound texts thread into the outreach conversation.

  `findOrCreateContactByPhone` was duplicated in the Vapi and Threll adapters and inlined a third time in the outreach voice path; it is now one shared helper taking the source as a parameter.

- c5a05c5: SMS channels can set how the agent handles inbound texts

  `defaultAgentMode` has always been a `conv_channels` column, but only the email path could write it — the vendor-backed path that creates every SMS channel had no way to set it, and neither did the dashboard. Every SMS number was stuck on `auto`, replying to inbound texts automatically.

  It is now settable on SMS channels through `conv_configure_channel`, the vendor tools, the `/v1` SMS endpoints, and a control in the Twilio and MessageBird dialogs alongside the one email already had. Set `draft_only` on a number you only run campaigns from and inbound replies are drafted for approval instead of auto-answered.

  Voice channels reject it with an explanation rather than accepting a value that would do nothing: an inbound call is run by the vendor's assistant, not by the Munin agent, so there is no reply for the mode to govern.

  Also corrects `conv_create_channel`'s description, which claimed "the `voice` and `sms` channel types are reserved and not yet wired to an adapter". Both SMS vendors and both voice vendors have shipped adapters; those channels are created with `conv_configure_channel`, which the description now says.

### Patch Changes

- 77820b0: Add a skill for drafting outbound calls

  `skill://outreach/draft-initial-call` covers the voice-campaign pass, which had no skill of its own — an agent had to infer from the email skill that `draftBody` on a voice campaign is what a text-to-speech agent says out loud, not a message that gets delivered.

  It says what only a spoken channel needs said: write speech rather than prose, no markdown or emoji (read aloud or mangled), no URLs or reference codes (nobody can click on a phone call), identify the caller in the first sentence, give the voice agent a goal and boundaries rather than a script, and tell it what to do when the person is busy or asks whether it is a human. It also sets a higher bar for who is worth calling at all — matching a segment filter is a reason to email, not to phone — and states that approval is dashboard-only, so filing the proposal is where the agent stops.

  Cross-links the three first-touch skills to each other and lists all of them in `review-proposals`, which named only the email ones.

- c5a05c5: SMS channel dialogs: agent-reply select on create, sender switching actually clears

  The "Agent replies" select is now on the SMS create dialog, not just edit — a new channel no longer silently starts on `auto` until someone goes back and changes it. Renamed from "Default agent mode" / "Inbound replies" to a shared "Agent replies" across email and SMS dialogs, since "agent mode" is the database column name, not something an operator configuring a phone number has a mental model for.

  Twilio's From-number and Messaging-Service-SID fields are now a single "Send from" choice instead of two always-visible inputs with an "either, both is also OK" caveat. Switching the choice on an existing channel now actually clears the field you switched away from — `updateChannel` previously merged with `?? prev`, so the old value survived a switch and both were sent on every message.

- Updated dependencies [cc87bb6]
- Updated dependencies [b98f618]
- Updated dependencies [c5a05c5]
- Updated dependencies [c5a05c5]
  - @getmunin/inspector-app@4.75.0
  - @getmunin/types@4.75.0
  - @getmunin/agent-runtime@4.75.0
  - @getmunin/core@4.75.0
  - @getmunin/db@4.75.0
  - @getmunin/mcp-toolkit@4.75.0
  - @getmunin/emails@4.75.0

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

- 0d6a0ce: Slack outreach approval replies now quote the full draft body inline instead of a 200-character preview — Slack's own _Show more_ collapsing handles long drafts, so reviewing no longer takes a second click. The _View full draft_ button and its read-only modal are gone: drafting passes produce 30–200-word bodies that fit comfortably in one Slack message, and the rare draft that overflows the block limit is cut with a `(truncated)` marker pointing at the dashboard, where it can be edited as well as read.
- Updated dependencies [cad7227]
- Updated dependencies [5128795]
- Updated dependencies [c7bf800]
  - @getmunin/db@4.74.0
  - @getmunin/types@4.74.0
  - @getmunin/core@4.74.0
  - @getmunin/inspector-app@4.74.0
  - @getmunin/agent-runtime@4.74.0
  - @getmunin/mcp-toolkit@4.74.0
  - @getmunin/emails@4.74.0

## 4.73.0

### Minor Changes

- 62776e2: CMS: `cms_get_entry` no longer renders an MCP Apps panel.

  An entry is a document — long prose, blocks, images, under a user-defined schema — which is the worst fit for a fixed card in a chat transcript. The panel rendered every field stacked at full height and dumped `blocks` fields as raw JSON into a `<pre>` with no height cap, so reading one article produced a screen-and-a-half of transcript.

  The decisive constraint is that the binding is per-tool, not per-call: hosts resolve `_meta.ui.resourceUri` from the tool definition, and neither the MCP Apps spec nor the ext-apps SDK defines a way to suppress rendering for a single call. So a panel that is mildly useful when reviewing one draft is unavoidably also rendered five times when an agent reads five entries for a research pass. There is no setting that makes it appear only when it helps.

  Nothing moves out of reach. `cms_publish_entry` / `cms_unpublish_entry` / `cms_schedule_publish` were never app-only — unlike the outreach and CRM proposal actions — and they carry `destructiveHint: true`, so the human confirmation lives in the host's destructive-tool prompt rather than in a panel button. The tool result is unchanged: the full entry JSON was always in `content`, which is what the model reads.

  The inspector app keeps its other six panel-bound tools (`cms_list_assets`, `kb_list_curation_candidates`, `crm_list_merge_proposals`, `outreach_list_proposals`, and the four analytics reads), all of which wrap bounded, actionable payloads. The entry view, its type guards, its `inspector.entry` translations, and its styles are deleted.

- 62776e2: CMS: entry lists return summaries, so a list call can no longer blow the host's result cap.

  `cms_list_entries` ran every row through the same projection as `cms_get_entry`, so listing a collection of articles returned every full body. On a real collection, `{ collection: "journal-blocks", limit: 100 }` produced 72,768 characters — over Claude Desktop's per-result cap, which spilled the payload to a file and left the calling agent with nothing usable. `cms_search` had the same shape: full `data` on up to 50 hits, redundant with the match excerpt it already returned.

  Both now summarize. Because collection schemas are user-defined, the projection is driven by value size rather than a per-collection config: short values (text, numbers, booleans, dates, selects, asset/reference ids) come back verbatim, long text is shortened to a ~200-character lead, and oversized collections are replaced by an item count. What was withheld is reported per field in `fieldSummary` — `{ "body": { "words": 1600, "truncated": true } }` — so a length signal survives without the bytes. A result-wide budget sheds lead length in stages and, as a last resort, drops rows, reported as `dropped` rather than silently truncated.

  Breaking changes to two tool result shapes:

  - `cms_list_entries` returns `{ entries, returned, dropped, truncated }` instead of a bare array, and each entry gains `title`, `titleFieldName`, `fieldSummary`, and `truncated`. It no longer expands asset fields or accepts `include` — summaries never expand. `cms_get_entry` (unchanged) and the public delivery API remain the full-fidelity reads.
  - `cms_search` hits carry summarized `data` plus `title`, `fieldSummary`, and `truncated`. `include: ["references"]` still works: expanded references keep their `{ id, slug, collection, locale }` identity and their nested `data` is summarized in turn. The public delivery API's search is untouched and still returns full entry data for frontends.

  New inputs on `cms_list_entries`: `ids` reads up to 50 specific entries in one widget-free call — the shape a research pass over several entries actually wants, instead of N `cms_get_entry` calls each rendering an MCP Apps panel — and `fields` returns named fields verbatim when the full value is the point.

  Also fixes a latent 500 found while testing this: `cms_create_entry` and `cms_update_entry` had no duplicate pre-check against `cms_entries_slug_uq`, so reusing a slug in a collection poisoned the request transaction and failed at commit, past any handler-level catch, surfacing as a bare `500`. Both now pre-check and raise `cms_slug_conflict`.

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

- 0ac33df: Commerce: stop telling customers a stocked product doesn't exist.

  `commerce_search_products` claimed "we don't have that" for products the store demonstrably sells. Three separate causes, all in the adapters.

  - **No relevance ordering at all.** The Shopify products query never set `sortKey`, so it defaulted to `ID` — creation order. With a `limit` of 10 against a store with many matches, the agent was shown ten arbitrary products and could never see the best one. Now `sortKey: RELEVANCE`.
  - **Every term was required.** Shopify implies `AND` between terms, so `reim jenter` demanded both words and matched nothing, because no product title contains "jenter". Magento was stricter still: it wrapped the _whole_ query in a single `LIKE '%…%'`, so word order mattered — `reim Acme` could not match "Acme 4 Reim Blå". Magento now filters one group per term (all terms must appear, in any order), and both adapters retry a multi-term search as OR when the all-terms pass finds nothing. Precise queries keep their precision; the second vendor call only happens on a miss.
  - **OR results came back badly ordered, and re-ranking them starved.** Shopify's own `RELEVANCE` does not favour products matching more of the OR terms — for `reim Acme jenter` it ranked Samsung straps and screen protectors above the nine Acme straps that matched two terms, placing them beyond position 25. So the broad pass now over-fetches a flat pool of 50 and re-ranks locally by how many query terms appear in the title, stable within equal coverage, before truncating to the caller's limit. The pool is deliberately not a multiple of `limit` — the depth needed is set by how badly the vendor orders OR results, not by how many results we intend to show, and a proportional pool left `limit: 3` and `limit: 5` still showing the wrong products first.

  Shopify's search-syntax `OR` binds tighter than `AND`, so the fallback query is explicitly parenthesised as `status:active AND (…)`. Terms stay double-quoted, which also keeps a literal `OR` typed by a customer as a search term rather than a connective.

  Not attempted: prefix wildcards (`term*`) would need a second, unquoted escaping path, since wildcards inside a quoted phrase are literal — that reintroduces search-syntax injection surface for a partial-word win. Typo tolerance is not available on either Admin API at all; on Shopify it would mean moving to the Storefront API's `predictiveSearch`, which needs a separate storefront access token on every existing connection and caps results at 10. Both deferred.

- Updated dependencies [62776e2]
- Updated dependencies [0ac33df]
  - @getmunin/inspector-app@4.73.0
  - @getmunin/types@4.73.0
  - @getmunin/agent-runtime@4.73.0
  - @getmunin/core@4.73.0
  - @getmunin/db@4.73.0
  - @getmunin/mcp-toolkit@4.73.0
  - @getmunin/emails@4.73.0

## 4.72.0

### Minor Changes

- f7113e4: Connector secrets can no longer transit the conversation

  `connectors_create_connection` and `connectors_update_connection` now reject secret
  config fields outright — the only way a secret enters Munin from an agent flow is the
  one-time credential link. Creating a connection returns the link directly; the
  `connect-external-system` skill is rewritten around that flow (its examples previously
  showed pasting `accessToken` into the tool call, which is why agents offered chat
  paste as an option).

  Two credential-link dead ends are fixed alongside:

  - A pending connection missing required non-secret config (e.g. Shopify without
    `shopDomain`) is now rejected at create time with the missing keys named, instead of
    minting a link whose save step can never validate.
  - The credential-entry page keeps the one-time token on a failed save (the server
    only consumes it on success), so it now offers a retry that resets the form instead
    of stranding the user on an error. Also drops the doubled top padding on the
    status states.
  - The Shopify adapter's default Admin API version moves from the sunset `2025-01`
    to `2026-04`.

- 58abfbc: Email channel passwords can no longer transit the conversation

  `conv_setup_email_channel` now rejects SMTP/IMAP passwords in its config — the same
  link-only contract the connectors got. A channel whose transport needs passwords is
  created `active: false` and the response carries the one-time credential link; saving
  the passwords through the link verifies them against the SMTP/IMAP servers (new
  `verify` step on the channel credential handler) and activates the channel. A
  `mailer`-outbound channel without IMAP needs no secrets and is active immediately.
  The `/v1` dashboard path is unchanged.

  The SMTP/IMAP probe moved from the email tools into a shared `EmailChannelProbe` so
  the credential handoff and `conv_test_email_channel` run the same checks, and the
  `setup-email-channel` skill is rewritten around the link flow.

- c81065d: Serve MCP protocol revision 2026-07-28 alongside 2025-11-25

  `/mcp` now speaks both protocol eras from the same endpoint. Modern clients get the
  stateless 2026-07-28 revision (no `initialize` handshake, no `Mcp-Session-Id`,
  `server/discover`, per-request `_meta` envelope, `Mcp-Method`/`Mcp-Name` header
  validation); existing 2025-era clients keep working unchanged.

  - Migrated from `@modelcontextprotocol/sdk` v1 to the v2 package split
    (`@modelcontextprotocol/{server,client,node}`). `createMcpServer` now returns a v2
    `Server`, and the HTTP entry is `createMcpHandler` + `toNodeHandler` instead of
    `StreamableHTTPServerTransport`. **Breaking for anyone embedding
    `@getmunin/mcp-toolkit` directly.**
  - `tools/list`, `resources/list` and `resources/read` advertise `ttlMs` /
    `cacheScope` on the 2026 revision, scoped `private` because listings are filtered
    per actor audience and scopes.
  - `tools/list` is now returned in a stable, name-sorted order so clients can cache it.
  - POSTs to `/mcp` whose `Content-Type` media type is not `application/json` are
    rejected with `415 Unsupported Media Type` (SDK v2 parses the header instead of
    substring-matching it). MCP SDK clients always send `application/json`; parameters
    like `charset=utf-8` continue to work.
  - The authorization server advertises
    `authorization_response_iss_parameter_supported` (RFC 9207 / SEP-2468), which
    BetterAuth already emits, and derives its BetterAuth `baseUrl` from
    `authorizationServerUrl()` so the advertised issuer and the emitted `iss` cannot
    drift apart.

- 45b8b7c: Voice/SMS channel secrets can no longer transit the conversation

  `conv_configure_channel` now rejects secret config fields (Vapi/Threll API keys,
  Twilio auth tokens, MessageBird access/signing keys) — completing the contract that
  connectors and email channels already follow. Creating a channel stores a pending row
  (`active: false`, non-secret config under `pendingSetup`) and returns the one-time
  credential link; saving the secrets runs the vendor's `completeSetup`, which performs
  the create-time vendor side effects at apply time — Vapi's assistant-webhook install
  and Threll's webhook-subscription creation (whose signing secret the vendor mints) —
  then verifies the credentials with the vendor's test call and activates the channel.

  Every admin action on a pending channel (test, call, send-test, options, updates)
  answers `conv_invalid: channel is awaiting credentials` instead of a raw 500 from the
  strict stored-config schemas. `conv_list_channel_options` drops its credentialed
  pre-create discovery mode — options are listed with a channel's stored credentials
  after the link completes; initial assistant/worker ids come from the vendor dashboard.
  The new `setup-voice-sms-channel` skill documents the flow, and the `/v1` dashboard
  paths are unchanged.

### Patch Changes

- 852ba5c: CMS: never keep an image variant that is heavier than its master.

  The variant ladder assumed recompressing to WebP q80 always beats the original. For an already-efficiently-compressed photographic JPEG at full width it does not — WebP loses that contest. On a real asset a 199,523-byte JPEG master produced a 214,250-byte "derivative", and because delivery resolves inline `asset://` to the widest variant, the delivery path served 7% _more_ bytes than the master it was supposed to improve on.

  - Any rendition whose encoded bytes are not smaller than the master is discarded rather than stored. `widestVariantUrl` then falls back to the next-widest rendition, or to the master when none qualify, so the invariant is now "a variant is only ever offered if it is genuinely lighter".
  - Renditions dropped by this rule are also deleted from storage, so re-deriving an asset that previously produced an oversized variant reclaims that object instead of orphaning it.
  - `VARIANT_LADDER_VERSION` goes to 2, so the CMS worker's reconciliation pass re-derives every existing asset under the new rule. No backfill or manual repair.

  The regression escaped its own test: the suite already asserted "every variant is lighter than the master", but built the fixture from `sharp({create})` with a flat solid colour, which compresses so trivially that the assertion could not fail. The fixture is now a noisy JPEG master, which reproduces the failure against the old code, and there is explicit coverage for dropping the oversized rendition and for reclaiming a superseded object.

- 1b52a3e: The end-user conversation agent can now reach commerce and bookings connectors: its delegated identity previously carried only conv/kb/crm scopes, so every `commerce_*` and `bookings_*` tool was stripped at the `/mcp` scope intersection and the widget agent deferred to a human even with a configured Shopify or Gastroplanner connection. The in-process runner resolves the connector scopes per conversation from the org's active connections, so orgs without a commerce or bookings connection never see those tools.

  Alongside the wider scopes, self-service connector lookups no longer trust self-reported emails: browser-supplied widget emails (first-ingest visitor payload and the save-conversation box) are stamped `emailSource: 'visitor'` on the end-user record, and `requireEndUserEmail` rejects anonymous identities and visitor-sourced emails with `connectors_unverified`. This closes an account-takeover vector where an anonymous chat visitor could claim someone else's email and read their orders or cancel their bookings. Emails asserted by trusted paths — inbound email, SMS/voice caller ID, operator-minted delegated tokens, the admin API — keep working.

- Updated dependencies [c81065d]
- Updated dependencies [1b52a3e]
  - @getmunin/mcp-toolkit@4.72.0
  - @getmunin/agent-runtime@4.72.0
  - @getmunin/inspector-app@4.72.0
  - @getmunin/core@4.72.0
  - @getmunin/db@4.72.0
  - @getmunin/types@4.72.0
  - @getmunin/emails@4.72.0

## 4.71.0

### Minor Changes

- 426a66e: CMS: keep the master, serve derivatives. Image assets now carry a ladder of WebP renditions and the delivery API hands out the light one.

  Until now an asset was delivered exactly as uploaded. The dashboard downscaled client-side before upload, but every other path — `cms_upload_asset_from_base64`, `cms_upload_asset_from_url`, presigned uploads, and generated images — stored whatever bytes arrived and served them verbatim. A 2.2MB PNG hero and a 99KB hand-uploaded JPEG could sit in the same library with no policy between them.

  - `cms_assets` gains `width`, `height`, `variants`, and `variants_version`. Variants are derived state: the original upload is always preserved as the master at `public_url`.
  - Uploads derive renditions at 320/640/1024/1536/2048px plus one full-size recompress (capped at 2560px), skipping any width at or above the source so nothing is ever upscaled. WebP at quality 80. For a 1536×1024 master the whole ladder costs ~10% of the master's bytes.
  - The delivery API rewrites inline `asset://` tokens to the widest variant instead of the master, and `AssetSummary` (typed asset fields and the `_assets` sidecar) now carries `width`, `height`, and the full variant list so consumers can build a `srcset`. Assets without variants keep resolving to the master, so nothing breaks while the library converges.
  - Generation is not a one-shot backfill. The existing CMS worker reconciles any asset below the current ladder version, which covers assets that predate this change, presigned uploads whose bytes arrived late, and generation that failed on the upload path. Changing the ladder later is a version bump rather than a new migration script, and generation on upload is therefore an optimisation rather than a correctness requirement.
  - Non-images and undecodable bytes are settled once so the worker stops reclaiming them. Batch size is tunable with `MUNIN_CMS_VARIANT_BATCH` (default 10 per tick).

- 0b864a4: Add live product-catalog lookups to the commerce connector domain: `commerce_search_products` and `commerce_get_product` (admin + self-service) return published products with price range, storefront link, description, and per-variant price and `availableForSale`. Shopify searches are pinned to `status:active` with operator-safe token quoting and need the `read_products` scope; Magento reads enabled+visible products via searchCriteria, expands configurable children, and reports stock from `stockItems` (null when the CatalogInventory ACL is missing). Ships with the `skill://commerce/answer-product-questions` skill and updated connect instructions.
- 5b49ac1: Slack outreach approvals now thread per campaign instead of posting one standalone message per draft: a parent message carries a live pending count (flipping to an all-handled banner at zero, with one parent per campaign per UTC day, so daily waves never land in a buried thread), each draft posts as a compact thread reply with a shorter body preview, and a new _View full draft_ button opens the complete subject and body in a Slack modal so reviewing no longer requires the dashboard.

### Patch Changes

- Updated dependencies [426a66e]
- Updated dependencies [5b49ac1]
  - @getmunin/core@4.71.0
  - @getmunin/db@4.71.0
  - @getmunin/types@4.71.0
  - @getmunin/agent-runtime@4.71.0
  - @getmunin/mcp-toolkit@4.71.0
  - @getmunin/inspector-app@4.71.0
  - @getmunin/emails@4.71.0

## 4.70.1

### Patch Changes

- ff032db: Mark the Slack webhook controllers (`/v1/slack/events`, `/v1/slack/interactivity`, `/v1/slack/oauth/*`, `/v1/slack/avatars`) as anonymous-callable via `PublicController`. Deployments that register `AuthGuard` as a global `APP_GUARD` were returning 401 "invalid or expired credential" to Slack before signature verification ever ran, which broke button interactions and inbound event delivery. Slack authenticates these routes with its signing secret (and the OAuth callback with signed state + a nonce cookie), not a Munin credential. The events/interactivity endpoint is now also rate-limited like other public webhook endpoints.
  - @getmunin/core@4.70.1
  - @getmunin/db@4.70.1
  - @getmunin/types@4.70.1
  - @getmunin/mcp-toolkit@4.70.1
  - @getmunin/inspector-app@4.70.1
  - @getmunin/agent-runtime@4.70.1
  - @getmunin/emails@4.70.1

## 4.70.0

### Minor Changes

- 5cb5ff3: CMS: lift the dashboard's 100KB image-upload ceiling and stop leaking agent-oriented error strings into the UI.

  The dashboard's cover-image upload previously went through the base64 path shared with the `cms_upload_asset_from_base64` MCP tool, inheriting its 100KB cap (which exists to keep agent tool payloads small) and surfacing its raw error message verbatim. Now:

  - New control-plane endpoints `POST /v1/cms/drafts/:id/assets/upload-request` and `POST /v1/cms/drafts/:id/assets/:assetId/complete` expose the existing presigned upload flow (up to 50MB), and the dashboard uses them. Note for S3-backed deployments: the bucket CORS policy must allow PUT/POST from the dashboard origin.
  - The dashboard downscales images client-side before upload (long edge capped at 2400px, re-encoded as WebP with JPEG/PNG fallback), so stored assets are delivery-ready instead of raw camera files.
  - `CmsInvalidError` carries a specific `code` (`cms_asset_too_large` for size-limit rejections), the CMS drafts controller includes `code` in error bodies, and the dashboard inbox/queue surfaces translate known codes through `useTranslateError` (new `errors.*` copy in English and Norwegian) instead of showing raw backend messages.

- 4601314: Extend the inspector MCP App with five new views: CRM merge-proposal review (side-by-side contact comparison with app-only apply/dismiss), KB curation-candidate review (new `kb_list_curation_candidates` tool, app-only `kb_publish_curation_candidate`), analytics charts (views over time, funnel, traffic by source, contact journey), CMS entry preview with publish/unpublish/schedule actions, and a media-library thumbnail gallery. The panel resource now CSP-allows the asset-storage origin so thumbnails render inside the iframe.
- e123820: Add `outreach_revise_proposal` and `outreach_withdraw_proposal`, the two agent-side corrections to a pending outreach draft.

  `outreach_revise_proposal` rewrites the draft in place on the same proposal id — the contact and campaign are fixed, since a different recipient is a different proposal. A `reason` is required and the revision is recorded (`revisionCount`, `lastRevisedAt`, `lastRevisionReason`, revising actor), so an edit can never be silent. Proposals now also record the first time a human opens them for review; when a revision lands after someone else has already read the draft, `revisedAfterReviewAt` is stamped and both the dashboard review drawer and the MCP Apps inspector panel warn the reviewer that Wednesday's text is not the text they read on Monday.

  `outreach_withdraw_proposal` lets a curator retract its own pending draft — a duplicate, a prospect who turned out not to qualify, a bounced address — under a new terminal `withdrawn` status. Withdrawal is deliberately neutral: it does not suppress the contact, does not touch consent, and does not stop a campaign sequence, so a withdrawn follow-up leaves that step eligible again where a dismissed one ends the sequence for good. Slack approval cards resolve as withdrawn, and `skill://outreach/review-proposals` documents when each of the four verbs applies.

### Patch Changes

- Updated dependencies [4601314]
- Updated dependencies [e123820]
  - @getmunin/inspector-app@4.70.0
  - @getmunin/types@4.70.0
  - @getmunin/db@4.70.0
  - @getmunin/core@4.70.0
  - @getmunin/mcp-toolkit@4.70.0
  - @getmunin/agent-runtime@4.70.0
  - @getmunin/emails@4.70.0

## 4.69.3

### Patch Changes

- 137fe87: Auth: actually link social sign-ins when the pre-existing local account's email is unverified. better-auth's account linking has a second gate — `requireLocalEmailVerified` (default `true`) — that rejects linking a trusted provider to an existing account whose email isn't verified. Since email/password sign-up runs with `requireEmailVerification: false`, those accounts are unverified, so Google/GitHub sign-in still failed with `account_not_linked`. Set `requireLocalEmailVerified: false` (the incoming provider's verified email is the proof of ownership). Also surface OAuth `?error=` codes on the login page instead of silently showing a clean form.
  - @getmunin/inspector-app@4.69.3
  - @getmunin/core@4.69.3
  - @getmunin/db@4.69.3
  - @getmunin/types@4.69.3
  - @getmunin/mcp-toolkit@4.69.3
  - @getmunin/agent-runtime@4.69.3
  - @getmunin/emails@4.69.3

## 4.69.2

### Patch Changes

- 5b82be8: Auth: link Google/GitHub sign-ins to an existing account with the same verified email instead of failing with `account_not_linked`. OAuth errors now redirect to the app's login/signup page (via `errorCallbackURL`) instead of the API origin root, which returned a 404.
  - @getmunin/inspector-app@4.69.2
  - @getmunin/core@4.69.2
  - @getmunin/db@4.69.2
  - @getmunin/types@4.69.2
  - @getmunin/mcp-toolkit@4.69.2
  - @getmunin/agent-runtime@4.69.2
  - @getmunin/emails@4.69.2

## 4.69.1

### Patch Changes

- 2d118b3: Build the Slack OAuth redirect URI from the auth origin (`NEXT_PUBLIC_AUTH_URL`) instead of the MCP resource origin, so browser-facing install flows land on the `api.*` host that Slack apps register as the callback. Falls back to the MCP origin when no auth URL is set, matching single-origin self-host deployments.
  - @getmunin/core@4.69.1
  - @getmunin/db@4.69.1
  - @getmunin/types@4.69.1
  - @getmunin/mcp-toolkit@4.69.1
  - @getmunin/inspector-app@4.69.1
  - @getmunin/agent-runtime@4.69.1
  - @getmunin/emails@4.69.1

## 4.69.0

### Minor Changes

- 7078b30: CMS draft preview links: drafts can now be viewed rendered by the customer frontend before publishing. `cms_get_preview_link` (and `POST /v1/cms/drafts/:id/preview-link`, plus a Preview action in the inbox drawer) mints a signed, entry-scoped token valid for 1 hour; the public delivery API's single-entry route accepts it as `?preview=<token>` and returns the entry regardless of status with `Cache-Control: no-store` and a `status` field. Reference expansion under preview includes draft-status referenced entries so the previewed page is truthful. Collections can carry a `settings.previewUrl` template (`{token}`, `{slug}`, `{locale}`, `{collection}` placeholders) pointing at the frontend's draft-mode endpoint; the full frontend contract is documented in the new `skill://cms/preview-entry`. List and search delivery routes never accept preview tokens.
- 18dc6a6: Slack approval notifications: pending CRM merge proposals, outreach drafts, and KB curation candidates now post to Slack with approve/dismiss buttons, and the message updates in place once the item is decided anywhere. New optional `approvals` channel route (`slack_set_routing` with `purpose: "approvals"`), falling back to escalations, then default. KB curation now emits `kb.curation_candidate.proposed/published/dismissed` events, and the CRM merge events `crm.merge_proposal.applied/dismissed` join the public event catalog. Adds the `slack_notification_links` table and a `subject_key` ordering column on `slack_deliveries` (migration 0055).
- 6f31549: Slack thread parents now headline the conversation subject once it is set. `conv_set_subject` emits a new `conversation.subject_changed` event, the Slack bridge mirrors it by refreshing the thread root in place (no thread reply), and the parent headline switches from "New conversation #N" to the subject.

  Resolved conversations are now unmistakable in Slack: the parent's status line becomes a ":white*check_mark: \_Conversation is resolved.*" banner (":no*entry_sign: \_Marked as spam.*" for spam), and status-change thread replies use human phrasing ("Conversation is resolved.", "Conversation reopened", "Conversation snoozed") instead of "Status changed to _closed_".

### Patch Changes

- 352ba3e: Bumped three more dependencies flagged by Dependabot: `next` to 16.2.12 (nine advisories fixed in 16.2.11 — SSRF in Server Actions on custom servers and in rewrites, App Router DoS via Server Actions, middleware bypass with Turbopack and a single locale, image-optimization DoS via SVG, response-body cache confusion, unbounded Edge Server Action payloads, and disclosure of internal Server Function endpoints), `postcss` to 8.5.23 (path traversal in previous-source-map auto-loading), and `brace-expansion` to 5.0.8 (DoS via unbounded expansion length). Declared ranges moved to the patched floor; `next` peer ranges stay at `^16.0.0` so consumers are not narrowed.
- dcf7022: Bumped four transitively-pulled dependencies flagged by Dependabot: `fast-uri` to 3.1.4 (host confusion via backslash authority delimiter and failed IDN canonicalization), `linkify-it` to 5.0.2 (quadratic-complexity DoS in the `mailto:` validator), `hono` to 4.12.32 (per-request JSX context isolation, `cx()` escaping bypass, header de-duplication), and `sharp` to 0.35.3 (libvips 8.18.3, covering CVE-2026-33327/33328/35590/35591). The `hono` and `fast-uri` overrides already allowed the patched versions and only needed re-resolution; `linkify-it` was pinned at the now-vulnerable floor. `sharp` moves ahead of the `^0.34.5` that `next` still declares as an optional dependency.
- 2f2ea9e: Fix merged contacts being re-proposed for merge on every dedup pass. `crm_propose_merge` now rejects a pair with `crm_conflict` when either contact carries `customFields.mergedInto` or the pair already has an `applied` proposal on record, so a merge the operator approved stays approved instead of reappearing in the review queue. `crm_apply_merge_proposal` also dismisses any other pending proposals that reference the archived duplicate (reason `contact merged into <keeperId>`), and contact lookup by email/phone (`crm_find_contact`, bulk-create and import dedup) now prefers the surviving row over an archived duplicate. `skill://crm/clean-contact-data` tells the curator to drop merged-away rows from the candidate buffer and to skim applied proposals alongside dismissed ones.
- 277080c: The Slack app manifest for self-hosters is now also checked in as `slack-app-manifest.json` at the repo root; the connect-slack skill points to it and a test keeps the two copies in sync.
- Updated dependencies [7078b30]
- Updated dependencies [18dc6a6]
- Updated dependencies [6f31549]
  - @getmunin/core@4.69.0
  - @getmunin/types@4.69.0
  - @getmunin/db@4.69.0
  - @getmunin/agent-runtime@4.69.0
  - @getmunin/mcp-toolkit@4.69.0
  - @getmunin/inspector-app@4.69.0
  - @getmunin/emails@4.69.0

## 4.68.0

### Minor Changes

- 8116ea6: Bookings module: connector-backed booking lookups with a Gastroplanner adapter. Admin tools (`bookings_lookup_bookings`, `bookings_lookup_booking`) take a guest email; self-service tools (`bookings_get_my_bookings`, `bookings_get_my_booking`) bind to the calling end-user's email server-side. Adds the `bookings:read` scope and `skill://bookings/check-booking-status`.
- c48d768: Bookings write support: the Gastroplanner adapter can now check availability and create, modify, and cancel bookings via the booking API. New admin tools `bookings_check_availability`, `bookings_create_booking`, `bookings_update_booking`, `bookings_cancel_booking` and self-service tools `bookings_create_my_booking`, `bookings_update_my_booking`, `bookings_cancel_my_booking` (self-service writes bind to the calling end-user's own email and enforce ownership before modifying or cancelling). Adds the `bookings:write` scope and renames the skill to `skill://bookings/manage-bookings`.
- ab212f4: Email channels can now use the credential-handoff flow: `conv_request_channel_credentials` (and `POST /v1/conversations/channels/:id/credential-link`) return a one-time dashboard link for entering a channel's SMTP/IMAP passwords, so secrets aren't pasted into an agent conversation. Create the channel with the password omitted, then share the link. Registers a `channel` handler on the shared credential-handoff registry.
- 129e6e7: Commerce module: connector-backed order lookups with Shopify and Magento 2 adapters. Admin tools (`commerce_lookup_orders`, `commerce_lookup_order`) take a customer email; self-service tools (`commerce_get_my_orders`, `commerce_get_my_order`) bind to the calling end-user's email server-side. Adds the `commerce:read` scope and `skill://commerce/check-order-status`.
- 1482bbe: Connectors trunk: encrypted `connector_connections` storage behind a vendor-adapter registry, `connectors_*` admin MCP tools (list vendors, CRUD, credential test), `connectors:read`/`connectors:write` scopes, and the shared scope/identity helpers domain modules (commerce, bookings) build their typed read surfaces on.
- 8da0e90: Connectors management UI and secure credential handoff. The Integrations settings page gains a Data connectors section to list, add, test, and remove connections. Secrets can be entered inline or handed off: creating a connection without its secret returns a one-time link (`/connect/credentials`) a human opens to enter credentials in the dashboard, so secrets never pass through an agent conversation. Backed by a generic `credential_requests` handoff primitive (reusable by other MCP-set-up integrations) and a `/v1/connectors` control-plane API.
- 2b3db51: Enforce campaign cadence rules in the outreach follow-up due-scan. `outreach_list_due_followups` now holds back contacts who already received `maxPerWeekPerContact` sent touches (initials + follow-ups) in the trailing 7 days, and returns nothing on a `blackoutDates` day. Quiet hours intentionally do not gate the scan — drafting is not sending, and a midnight sweep would otherwise starve quiet-hours campaigns.
- 491186c: Multi-step outreach sequences. Campaigns can define ordered `sequenceSteps` (wait period + drafting brief per step, email campaigns only); a daily curator sweep (`skill://outreach/draft-followup-email`, `MUNIN_CURATOR_OUTREACH_FOLLOWUP_CRON`) finds conversations whose next step is due via the new `outreach_list_due_followups` tool and files `kind: 'followup'` proposals with `outreach_propose_followup` into the existing human review queue. Any inbound reply permanently stops a sequence (the reply flow takes over), as does unsubscribe/suppression or dismissing a follow-up draft. Follow-ups thread into the initial's conversation with no subject or unsubscribe footer, and export/import round-trips sequences.
- cdff1ad: Slack integration phase 3: claim/close buttons, live parent state, source-channel routing

  The thread parent message becomes interactive: Claim and Close buttons (Reopen once resolved) plus a live status line (status, claimed-by, assigned-to, needs-attention) that updates via `chat.update` as conversation events flow through the mirror. A signed interactivity endpoint (`POST /v1/slack/interactivity`) maps button clicks onto the existing service paths — `ConversationClaimsService.claim` and `conv_change_status` — as the clicking teammate, with the same account-linking rule and ephemeral rejections as thread replies (including "already claimed by someone else").

  Routing gains source-channel overrides: `slack_set_routing` with `convChannelId` mirrors conversations from one Munin conversation channel into their own Slack channel (widget → #support-chat, email → #support-email) while everything else keeps the default. Migration `0051_slack_route_overrides` adds the column and reworks the route uniques. Also fixes a phase-1 gap where routing two purposes at the same Slack channel surfaced as a bare 500 instead of a conflict.

  The Slack app manifest gains the interactivity request URL (`/v1/slack/interactivity`).

- cdff1ad: Slack integration phase 4: manual user links, attachment handling, !assign

  - New admin tools `slack_list_user_links`, `slack_link_user`, `slack_unlink_user` for managing Slack-user ↔ Munin-member attribution when the profile-email auto-match does not apply. Linking again replaces the mapping; unlinked users fall back to rejection.
  - Attachment links on mirrored Munin messages render as :paperclip: lines in the thread (best-effort over the loosely-typed `conv_messages.attachments`). Inbound Slack files are refused loudly instead of dropped silently: a file-only reply is rejected with an ephemeral notice, and a reply with files goes out as text with a warning that the files were not forwarded.
  - `!assign me` / `!assign @teammate` in a mirrored thread assigns the conversation through `conv_assign_conversation` as the sender; unmapped mentionees get an ephemeral error. The assignment mirrors back into the thread and parent status line like any other event.

- 8037e74: Slack integration phase 1: mirror conversations into Slack threads (operator surface)

  - New `slack` module: per-org workspace connection via Slack OAuth (deployment-level app credentials in `SLACK_CLIENT_ID`/`SLACK_CLIENT_SECRET`), channel routing, and a bridge worker that projects conversation events (`created`, messages, status, assign/claim, handover) into one Slack thread per conversation. Handover requests additionally alert a configurable escalations channel with an optional mention.
  - The bridge registers an `EventSink` on `WebhookDispatcher` (contract introduced in the integration foundations release) — deliveries are enqueued transactionally with the emitted event; the webhooks queue and the Slack bridge are peer consumers.
  - New tables (`slack_integrations`, `slack_channel_routes`, `slack_conversation_links`, `slack_message_links`, `slack_user_links`, `slack_deliveries`) with RLS; a Slack channel can only mirror one org (`(team_id, slack_channel_id)` unique), so one workspace can serve multiple orgs.
  - Admin MCP tools `slack_get_install_url`, `slack_get_status`, `slack_set_routing`, `slack_test`, `slack_disconnect` (scopes `slack:read`/`slack:write`), the `skill://slack/connect-slack` setup skill with the app manifest, `/v1/slack` control endpoints, and a Slack card under AI settings → Integrations.

  Reply-from-Slack and interactive claim/close buttons are follow-up phases; message links already dedupe both directions to keep the loop-prevention invariant.

- cdff1ad: Slack integration phase 2: reply from the thread

  Operators reply to customers directly from a mirrored Slack thread. A signed Events API receiver (`POST /v1/slack/events`, v0 HMAC over the raw body, ±5 min replay window) resolves `(channel, thread_ts)` to the conversation and records the reply through `ConvService.sendMessage()` as the mapped org member — outbound delivery, claim, and attention semantics match the dashboard. A leading `!` keeps the reply as an internal note.

  Attribution is by Slack-profile-email ↔ org-member match, cached in `slack_user_links` and re-checked against current membership. Unmapped users are rejected with an ephemeral notice; nothing is recorded or sent. Loop prevention is atomic: the `slack_message_links` row commits in the same transaction as the message, so the mirror worker never re-posts a Slack-authored reply and redelivered events dedupe on the `(channel, ts)` unique index.

  The Slack app manifest gains the `channels:history` bot scope and a `message.channels` event subscription; `SLACK_SIGNING_SECRET` is now required for reply-from-Slack. Workspaces installed before this need a reinstall to grant the new scope.

- 3677620: Slack routing without channel IDs: the configure dialog lists the channels the bot has been invited to (new `GET /v1/slack/channels` + `slack_list_channels` tool), and inviting @Munin to an unrouted channel posts an interactive prompt where an org owner/admin can set default or escalations routing directly from Slack. Also fixes the Slack Web API client to form-encode requests (read methods rejected JSON bodies with invalid_arguments, surfacing as a 500 when saving a route) and sends the OAuth install back to the Integrations page instead of AI settings.

### Patch Changes

- 3870f04: Connectors: run the vendor credential probe outside the DB transaction. Credential handoff now persists secrets in a short transaction, then verifies them (the vendor round-trip) after commit via a new optional `CredentialTargetHandler.verify` hook, so the public `/v1/credentials` completion no longer holds a pooled Postgres connection open across a slow vendor call.
- cdff1ad: Harden the Slack OAuth install flow against install-URL hijacking

  Two defenses on `completeInstall`:

  - **Session binding for dashboard installs.** The `/v1/slack/install-url` endpoint now sets an httpOnly, `SameSite=Lax` `slack_install_nonce` cookie and embeds the nonce in the signed OAuth `state`; the callback requires the cookie to match. A leaked or intercepted dashboard install URL can no longer be completed by anyone but the initiating browser. MCP-minted install URLs (opened by a human in a fresh browser, no cookie continuity) remain nonce-free by design and rely on the short TTL plus the guard below.
  - **Workspace-repoint guard.** `completeInstall` refuses to overwrite an org's existing integration with a _different_ Slack workspace (returns `slack_workspace_mismatch`); switching workspaces requires an explicit `slack_disconnect` first. This blocks the high-impact case where a redeemed install URL would repoint an org's mirrored conversations (customer PII) to an attacker-controlled workspace.

- 8788bd4: Localize the smart/fast model-tier badges (nb: "rask") and surface connector config validation as inline field errors: invalid connector config now returns structured `fieldErrors` instead of a raw zod JSON blob, and the connect dialog highlights the offending inputs with localized per-field messages instead of toasting. The Tailwind preset now defines the `aria-invalid` variant (absent from Tailwind v3 defaults), so the destructive border/ring on invalid inputs actually renders.
- Updated dependencies [1482bbe]
- Updated dependencies [8da0e90]
- Updated dependencies [a66d454]
- Updated dependencies [491186c]
- Updated dependencies [cdff1ad]
- Updated dependencies [8037e74]
- Updated dependencies [3677620]
  - @getmunin/db@4.68.0
  - @getmunin/core@4.68.0
  - @getmunin/types@4.68.0
  - @getmunin/agent-runtime@4.68.0
  - @getmunin/inspector-app@4.68.0
  - @getmunin/mcp-toolkit@4.68.0
  - @getmunin/emails@4.68.0

## 4.67.2

### Patch Changes

- fbb276c: Fix chat-widget read-state loss on identity claim: when an anonymous session is claimed by a verified visitor (`identify`), the anonymous end-user's `conv_message_reads` rows are now migrated to the verified end-user before the anonymous end-user is deleted. Previously the read receipts were cascade-deleted with the anonymous end-user, so already-read agent replies resurfaced as unread (phantom unread badge) after logging in.
  - @getmunin/core@4.67.2
  - @getmunin/db@4.67.2
  - @getmunin/types@4.67.2
  - @getmunin/mcp-toolkit@4.67.2
  - @getmunin/inspector-app@4.67.2
  - @getmunin/agent-runtime@4.67.2
  - @getmunin/emails@4.67.2

## 4.67.1

### Patch Changes

- @getmunin/core@4.67.1
- @getmunin/db@4.67.1
- @getmunin/types@4.67.1
- @getmunin/mcp-toolkit@4.67.1
- @getmunin/inspector-app@4.67.1
- @getmunin/agent-runtime@4.67.1
- @getmunin/emails@4.67.1

## 4.67.0

### Minor Changes

- eead33b: Security hardening from a follow-up audit.

  - **Widget session credential moved out of the URL (BREAKING):** the widget read endpoints (`GET /v1/widget/messages`, `GET /v1/widget/conversations`, `GET /v1/widget/voice/available`) no longer accept the session credential in the query string. `sessionId`, `sessionIds`, `verifiedExternalId`, and `userHash` must now be sent as the `x-munin-session-id`, `x-munin-session-ids`, `x-munin-verified-external-id`, and `x-munin-user-hash` request headers. This keeps the session token — which grants read/write on a visitor's conversation — out of server, proxy, and CDN access logs. The bundled chat widget is updated; any custom integration that called these GET endpoints must move the fields from the query string to headers.
  - **Widget origin allowlist is required by default (BREAKING):** a widget channel with an empty `originAllowlist` now rejects all traffic, and creating one without an allowlist fails, unless `MUNIN_WIDGET_REQUIRE_ALLOWLIST` is explicitly set to `0`/`false`. Previously the allowlist was only enforced when the flag was opted in. Existing widget channels without an allowlist stop accepting requests until their origins are configured (or the flag is disabled). This inverts the default to fail-closed.
  - **OAuth `mcp:admin` scope is gated by org role (BREAKING):** OAuth access tokens (opaque and JWT) issued to users whose org membership role is not `owner` or `admin` no longer carry the `mcp:admin` scope or the admin MCP audience — they resolve to the self-service surface. Previously any member who consented to an `mcp:admin` scope grant reached every admin MCP tool. Admin API keys (`mn_admin_*`) are unaffected.
  - **Channel webhook endpoint hardened:** `POST /v1/conversations/channels/:channelId/webhook` is now rate-limited (per-IP, like the other public endpoints) and returns a uniform `401` for both unknown-channel and signature-verification failures to prevent channel-id enumeration. Note: an unknown channel now returns `401` instead of `404`.

### Patch Changes

- Updated dependencies [eead33b]
  - @getmunin/core@4.67.0
  - @getmunin/agent-runtime@4.67.0
  - @getmunin/mcp-toolkit@4.67.0
  - @getmunin/db@4.67.0
  - @getmunin/types@4.67.0
  - @getmunin/inspector-app@4.67.0
  - @getmunin/emails@4.67.0

## 4.66.1

### Patch Changes

- d266e86: fix(crm): dismiss pending outreach proposals when a contact is merged

  Applying a merge proposal archives the duplicate contact with `doNotContact: true` but previously left its pending outreach proposals bound to the now-suppressed tombstone. Approving one of those orphaned proposals then failed at the eligibility gate with `outreach_invalid: contact … is no longer eligible (suppression or consent withdrawn)`. The merge now dismisses the duplicate's pending proposals (with a `contact merged into <keeperId>` reason) and emits `outreach.proposal.dismissed` for each.

- 47d67aa: widget: add `data-munin-cookie-domain` so a conversation can be shared across sibling subdomains

  The session and visitor ids are kept in `localStorage` with a cookie fallback, and both were host-only — a chat started on `www.example.com` did not carry over to `app.example.com`. Setting `data-munin-cookie-domain=".example.com"` now writes the session + visitor cookies with that `Domain`, so both subdomains read the same ids and the anonymous thread is claimed when the visitor signs in on the app. The value must be a suffix of the page's host or it is ignored (a rejected `Domain` would silently break persistence). Default behavior is unchanged (host-only).
  - @getmunin/inspector-app@4.66.1
  - @getmunin/core@4.66.1
  - @getmunin/db@4.66.1
  - @getmunin/types@4.66.1
  - @getmunin/mcp-toolkit@4.66.1
  - @getmunin/agent-runtime@4.66.1
  - @getmunin/emails@4.66.1

## 4.66.0

### Minor Changes

- 44a9d34: Munin Inspector MCP App: new `@getmunin/inspector-app` package builds the `ui://munin/inspector` panel (React, single self-contained HTML, SDK bundled — no CDN) with an outreach proposal review view and the hello diagnostics view. New `outreach_approve_proposal` / `outreach_dismiss_proposal` admin tools expose the existing decision surface over MCP (declared panel-only via `_meta.ui.visibility: ["app"]` so MCP App hosts hide them from the model — sends require a human click); `outreach_list_proposals` and `inspector_hello` now declare `_meta.ui.resourceUri` so supporting hosts render the panel inline, with approve/dismiss round-tripping over the widget channel. Adds `skill://outreach/review-proposals`.
- abeb2ef: Serve `ui://` MCP App resources (SEP-1865): tools can declare `_meta.ui.resourceUri` pointing at an app-audience HTML resource rendered inline by supporting hosts, with resource-level `_meta` (CSP) passed through `resources/list` / `resources/read`. App resources are kept separate from the `skill://` catalog. Includes the `inspector_hello` spike tool + `ui://inspector/hello` panel, verified end-to-end against claude.ai including the widget-initiated `callServerTool` round trip.

### Patch Changes

- 37c95e9: Outreach proposal mutations (`outreach_approve_proposal`, `outreach_dismiss_proposal`, propose/update) now return the same joined `contact` and `campaign` summaries as `outreach_list_proposals`. Previously they returned `contact: null`, which made the inspector panel's row title fall back to the raw contact id after a decision.
- Updated dependencies [44a9d34]
- Updated dependencies [45f0e56]
- Updated dependencies [768642a]
- Updated dependencies [abeb2ef]
- Updated dependencies [b84577f]
  - @getmunin/inspector-app@4.66.0
  - @getmunin/mcp-toolkit@4.66.0
  - @getmunin/core@4.66.0
  - @getmunin/db@4.66.0
  - @getmunin/types@4.66.0
  - @getmunin/agent-runtime@4.66.0
  - @getmunin/emails@4.66.0

## 4.65.0

### Patch Changes

- 07f1d6e: analytics-tracker: expose a readiness signal. Once the tracker's public API is installed it sets `window.mn.ready = true` and dispatches a `munin:ready` CustomEvent on `document`, so consumers can run identify round trips (or any `window.mn.*` call) as soon as the async script is ready — no polling, no dependence on the loader's own readiness callback:

  ```js
  window.mn?.ready ? go() : document.addEventListener('munin:ready', go, { once: true });
  ```

  `skill://analytics/identify-visitors`, the frontend-integration playbook, and the dashboard embed snippet now show this pattern.
  - @getmunin/core@4.65.0
  - @getmunin/db@4.65.0
  - @getmunin/types@4.65.0
  - @getmunin/mcp-toolkit@4.65.0
  - @getmunin/agent-runtime@4.65.0
  - @getmunin/emails@4.65.0

## 4.64.0

### Minor Changes

- 1823364: Security hardening from a full audit.

  - **Voice tool bridges (Vapi, Threll):** enforce tenancy on every self-service tool call. The bridges previously disabled RLS without setting `app.org_id` and granted wildcard scope, allowing cross-tenant reads/writes; they now apply the standard tenancy GUCs and the restricted self-service scope set.
  - **OAuth JWT verification:** pin verification to the algorithm bound to the trusted JWKS key and reject symmetric algorithms, closing an algorithm-confusion gap.
  - **Analytics `identify` (BREAKING):** the identity hash now signs `${externalId}:${visitorId}` so a leaked hash can't link a different visitor. Compute `HMAC(secret, "<externalId>:<visitorId>")` where `visitorId` comes from the new `window.mn.getVisitorId()`. The server-rendered `data-external-id`/`data-user-hash` auto-identify is removed — do the read-visitor-id → sign → `window.mn.identify()` round trip instead.
  - **Webhook replay guidance:** documented that receivers should reject deliveries whose signed `createdAt` is outside a freshness window (in addition to the existing `x-munin-delivery-id` idempotency). No wire-format change — the signature scheme is unchanged.
  - **MCP scopes:** `webhooks_*`, `feedback_*`, and `system_alerts_*` tools now require real `webhooks:*` / `feedback:*` / `system_alerts:*` scopes instead of being gated by audience alone.
  - **Capability tokens:** view, unsubscribe, and email-open tokens now enforce a max age (and reject future-dated tokens), preventing indefinite replay of leaked links.
  - **Tool hints:** `conv_test_channel` and `conv_test_email_channel` are marked destructive (they open outbound vendor connections) so they prompt before running.
  - **Input validation:** a caller-supplied `endUserId` is validated against the caller's org in delegated-token minting and `crm_create_contact`.

### Patch Changes

- 3387922: Fix `crm_apply_merge_proposal` crashing with a bare 500 when the proposal's `recommendedPatch` carries a timestamp field (e.g. `consentGivenAt`) as an ISO string. Drizzle's timestamp encoder calls `value.toISOString()` during query build, which throws on a string. The patch is now normalized before the keeper update: values for timestamp columns are coerced from ISO strings (or epoch numbers) to `Date`, and keys that aren't real, patchable contact columns are dropped instead of being passed through to `.set()`.
- Updated dependencies [1823364]
  - @getmunin/core@4.64.0
  - @getmunin/agent-runtime@4.64.0
  - @getmunin/mcp-toolkit@4.64.0
  - @getmunin/db@4.64.0
  - @getmunin/types@4.64.0
  - @getmunin/emails@4.64.0

## 4.63.1

### Patch Changes

- 8c8b89c: conv: strip signatures that are a trailing contact block with no closing greeting

  Inbound emails whose signature is a bare contact block (e.g. an Outlook/Apple Mail HTML-table signature with no "Best regards" sign-off) could survive the cleanup pass when the real reply was short. Both the `strip-email-signature` curator skill and the `conv_strip_message_signature` tool refused to remove a block that was more than half the body, so a one-line reply followed by a large signature kept the signature.

  `conv_strip_message_signature` now allows a cut past the 50% guard when the caller supplies a `signatureText` that matches the removed trailing portion and carries two or more contact-info hints (email, phone, address, URL). The skill is updated to recognise greeting-less contact blocks and to always pass `signatureText` when the signature dominates the body.
  - @getmunin/core@4.63.1
  - @getmunin/db@4.63.1
  - @getmunin/types@4.63.1
  - @getmunin/mcp-toolkit@4.63.1
  - @getmunin/agent-runtime@4.63.1
  - @getmunin/emails@4.63.1

## 4.63.0

### Minor Changes

- cadc2c8: CMS: block types can carry an optional `description`. Each entry in a `blocks` field's `options.blockTypes` now accepts a `description` (≤500 chars) alongside `name` and `label`, so a collection can tell the agent what a block is for and when to use it while authoring (e.g. "Highlights a warning the reader must not miss; not for ordinary body text"). Optional and additive — existing collections and block content are unaffected.
- 5902396: Show who a conversation is with in the inbox drawer instead of a bare end-user id.

  `GET /v1/conversations/:id` (and the `ConversationDetail` it returns) now carries
  the resolved counterpart identity — `contactEmail`, `contactName`, `contactPhone`
  — preferring the linked `conv_contacts` row and falling back to the `end_users`
  row. Both the full and simplified conversation drawers render the email (then
  name) in the header rather than the raw end-user id.

  Also tightens the queue row layout so long titles truncate and the row actions
  swap in on hover without overlapping the timestamp.

- 834138e: outreach: stop re-drafting already-contacted prospects + add per-campaign automation switches

  - `outreach_propose_initial` now refuses a fresh first-touch when the contact already has a `sent` or `approved` initial proposal in that campaign (previously dedup only covered pending drafts, so the weekly curator could re-draft someone who was already emailed). `dismissed`/`failed` proposals still allow a re-draft.
  - New `outreach_campaigns` columns `auto_draft_initial` (default `false`) and `auto_draft_replies` (default `true`), exposed on `outreach_create_campaign` / `outreach_update_campaign` / `outreach_list_campaigns`. The weekly first-touch curator only drafts for campaigns with `autoDraftInitial = true`, and inbound prospect replies are auto-drafted only when `autoDraftReplies = true`. Existing campaigns keep auto-replies but must opt in to automated first-touch.

### Patch Changes

- Updated dependencies [834138e]
  - @getmunin/db@4.63.0
  - @getmunin/core@4.63.0
  - @getmunin/agent-runtime@4.63.0
  - @getmunin/mcp-toolkit@4.63.0
  - @getmunin/types@4.63.0
  - @getmunin/emails@4.63.0

## 4.62.1

### Patch Changes

- Updated dependencies [81e91ae]
  - @getmunin/db@4.62.1
  - @getmunin/core@4.62.1
  - @getmunin/agent-runtime@4.62.1
  - @getmunin/mcp-toolkit@4.62.1
  - @getmunin/types@4.62.1
  - @getmunin/emails@4.62.1

## 4.62.0

### Minor Changes

- 73491b2: CMS: first-class blocks for rich in-article content. A new `blocks` field type holds an ordered list of typed components (callouts, galleries, product cards, …), each block type being a named set of fields declared in `options.blockTypes`. Assets and entry references embedded inside blocks — typed props and inline `asset://` tokens in block prose — are validated on write, expanded on read (with the `_assets` sidecar), indexed for search, and tracked for deletion safety, exactly like top-level fields.

  Adds opt-in reference expansion: pass `?include=references` on the delivery API or `include: ["references"]` to `cms_get_entry` / `cms_list_entries` to resolve `reference` fields (top-level and inside blocks) one level deep into `{ id, slug, collection, locale, data }`; the default still returns raw ids.

  `json` is now scoped to opaque, non-renderable data: the server rejects `asset://` tokens and block-shaped arrays inside a `json` field, pointing authors at `blocks` instead. New skill `skill://cms/author-with-blocks`.

- 398077b: CMS: inline entry references (`ref://<entryId>`). Authors can link or embed another entry from within prose (a markdown/rich_text field or a block prop) with a `ref://<entryId>` token. Under `?include=references` (delivery API) or `include: ["references"]` (`cms_get_entry` / `cms_list_entries`), the response carries a `_refs` map keyed by entry id → `{ id, slug, collection, locale, data }`. Unlike `asset://`, the token is intentionally left in place (the server doesn't know the consumer's routing); the frontend resolves it via `_refs` to build its own link or embed.
- 4d7d83a: CMS: support inline images in entry bodies. Embed an `asset://<assetId>` reference inside a `markdown`/`rich_text` field and the delivery API, `cms_get_entry`, and `cms_search` resolve it to the asset's `publicUrl` plus an `_assets` sidecar map. Inline references are validated on write (an unknown or unconfirmed asset is rejected). Asset references — inline and typed fields alike — are now tracked, so `cms_delete_asset` refuses to delete an asset still in use, and a new `cms_list_asset_usage` tool reports which entries reference an asset.
- 5f7319d: CMS: `cms_search` reference expansion. Pass `include: ["references"]` to `cms_search` (or `?include=references` on the public delivery search endpoint) to resolve `reference` fields and inline `ref://` tokens on search hits — reference fields expand in place to `{ id, slug, collection, locale, data }` and inline tokens are surfaced in a `_refs` sidecar, matching the behavior of `cms_get_entry` / `cms_list_entries` and the entry delivery endpoints. Default search behavior (raw ids, no `_refs`) is unchanged.

### Patch Changes

- Updated dependencies [4d7d83a]
  - @getmunin/db@4.62.0
  - @getmunin/core@4.62.0
  - @getmunin/agent-runtime@4.62.0
  - @getmunin/mcp-toolkit@4.62.0
  - @getmunin/types@4.62.0
  - @getmunin/emails@4.62.0

## 4.61.1

### Patch Changes

- @getmunin/core@4.61.1
- @getmunin/db@4.61.1
- @getmunin/types@4.61.1
- @getmunin/mcp-toolkit@4.61.1
- @getmunin/agent-runtime@4.61.1
- @getmunin/emails@4.61.1

## 4.61.0

### Minor Changes

- 86bf3d0: Add `analytics_get_funnel`: an admin MCP tool that computes ordered conversion funnels (per-step visitor counts, conversion and drop-off rates) from page-view events. Steps match by `subjectType`/`subjectId` and/or a `pathLike` pattern, are strictly ordered, and support an optional per-step time budget (`stepWindowHours`). Visitors are grouped by their identified end-user when known (else their anonymous `visitor_id`), so a journey crossing the anonymous → identified boundary isn't double-counted.

  `analytics_get_contact_journey` now resolves the `visitor_id → end_user` link at read time, so a contact's page-views and searches recorded _before_ they identified are included retroactively (no backfill).

  Adds an `analytics_view_events (org_id, visitor_id, created_at)` index to back visitor-grouped scans.

### Patch Changes

- f92d186: Fix MCP tools that returned a bare `500 Internal server error` or an invalid result on otherwise-valid input. Database constraint violations are now caught before they fire and surface as actionable tool errors:

  - `crm_create_segment` — duplicate segment name now returns `crm_conflict` instead of a 500.
  - `conv_create_topic` — duplicate slug now returns `conv_topic_slug_conflict` instead of a 500.
  - `cms_create_locale` — duplicate locale code now returns `cms_locale_conflict` instead of a 500.
  - `crm_delete_segment` — deleting a segment referenced by an outreach campaign now explains the conflict (and how to resolve it) instead of a 500.
  - `conv_assign_conversation` — assigning to a user who is not a member of the org now returns a clear `conv_invalid` error instead of a 500.
  - `webhooks_delete` — now returns `{ deleted, id }` instead of nothing; a void return serialized to `undefined` content and tripped the MCP `CallToolResult` schema (`-32602`).

  The MCP dispatch layer also coalesces a void tool return to a valid `null` text result so a future void-returning tool can't produce a transport-level error.

- 8e0d50e: Tidy the MCP tools layer for consistency. No tool names, input schemas, or output shapes change.

  - Analytics: moved tracker CRUD and all reporting queries out of `AnalyticsAdminTools` into `AnalyticsService`, leaving the tool methods as thin delegators (matching every other module). Inline Zod schemas are now named consts inferred with `z.infer`, dropping the hand-maintained arg types.
  - Widget: extracted channel/key logic from `WidgetAdminTools` into a new `WidgetChannelAdminService`; the tool class now delegates.
  - Shared the duplicated API-key minting and origin-allowlist checks (analytics + widget) into `common/` helpers.
  - Renamed the vendor channel-admin files/classes that carried no `@McpTool` from `*.tools.ts`/`*AdminTools` to `*-admin.service.ts`/`*AdminService` (Twilio, MessageBird, Vapi, Threll).
  - Standardized empty-input schemas on the shared `EmptyInput`, set both `readOnlyHint` and `destructiveHint` on every feedback/system-alerts tool, and fixed `system_alerts_*` title casing.

- Updated dependencies [86bf3d0]
- Updated dependencies [f92d186]
  - @getmunin/db@4.61.0
  - @getmunin/mcp-toolkit@4.61.0
  - @getmunin/core@4.61.0
  - @getmunin/agent-runtime@4.61.0
  - @getmunin/types@4.61.0
  - @getmunin/emails@4.61.0

## 4.60.0

### Minor Changes

- c713b77: feat(conv): reopen on reply across channels + auto-close conversations waiting on the user

  Inbound replies now reopen a `closed`/`snoozed` conversation on every channel, not just the chat widget. A shared `reopenClosedConversation` helper is wired into the email adapter's threaded-reply path (and the widget path now reuses it), emitting `conversation.status_changed` when a conversation actually transitions back to `open`.

  A new deterministic backend sweep (`ConvSchedulerService`, hourly by default) auto-closes non-voice conversations that have been waiting on the end-user: open, last public message from an AI agent or human teammate, and idle past a threshold (default 2 days). Closing reuses the existing `changeStatus` path, so it clears human-attention flags, releases the runner lease, emits the status webhook, and enqueues CRM contact extraction — identical to an operator close. Configurable via `MUNIN_CONV_AUTO_CLOSE_CRON`, `MUNIN_CONV_AUTO_CLOSE_DAYS`, and `MUNIN_CONV_AUTO_CLOSE_DISABLED`.

### Patch Changes

- 84ee716: feat(access): show the authorizing member on each flock row

  The flock (Settings → Agents) groups OAuth connections by client _and_ the org member who authorized them, but only the client name was shown — so two members who each connected, say, Claude produced two visually identical rows with no way to tell whose access a revoke would cut off.

  `GET /v1/tokens` now joins the authorizing user and returns `user: { name, email }` per row. The Agents page shows that member inline after the client name ("Claude · Ola Nordmann", with the email on hover and as the fallback when no name is set), replacing the "· N connections" count — which only reflected dynamic-client-registration reconnects and wasn't actionable, since a row already represents one member's access to one client and revoke cuts off that whole group.

- a393617: fix(outreach): correct fresh-email subject, unsubscribe domain, and link rendering

  - Only prepend `Re:` to outbound email subjects when the message is an actual reply (the conversation has prior messages or an `In-Reply-To` header); fresh outreach sends keep their subject verbatim.
  - Build the unsubscribe URL from the API domain (`MUNIN_API_URL`) like other transactional emails, instead of the MCP domain.
  - Render the unsubscribe footer as a markdown link (`[Unsubscribe](…)`) so it shows as an "Unsubscribe" link in the HTML email instead of a full URL.

- 6719043: Dashboard: replace the single "last conversation" widget with "Last open conversations" — the 20 most recently active open conversations, newest first, with closed/snoozed/spam filtered out.

  Conversations: add a snooze-wake worker that reopens snoozed conversations once their `snoozeUntil` elapses, flagging them as needing human attention so they resurface in the inbox. Previously `snoozeUntil` was stored but never honored, so timed snoozes never woke on their own.
  - @getmunin/core@4.60.0
  - @getmunin/db@4.60.0
  - @getmunin/types@4.60.0
  - @getmunin/mcp-toolkit@4.60.0
  - @getmunin/agent-runtime@4.60.0
  - @getmunin/emails@4.60.0

## 4.59.2

### Patch Changes

- 0d4aef1: fix(control): scope the API keys list to admin keys only

  The dashboard "API keys" page is labelled "Admin keys for the Munin API", but `GET /v1/api-keys` returned every non-revoked key for the org regardless of type — so widget (`mn_widget_*`) and tracker (`mn_track_*`) keys leaked into the list.

  `list()` now filters on `type = 'admin'`, and `revoke()` carries the same guard so this route can't revoke a widget/tracker key by id and bypass their dedicated rotation/cleanup flows (`analytics_revoke_tracker`, `conv_widget_rotate_key`). Revoking a non-admin key here now returns 404.

- 39443cb: fix(oauth): retire the `mcp:self_service` OAuth scope

  `mcp:self_service` was advertised in the OAuth discovery metadata (`scopes_supported`), so MCP clients like Claude — which request the full advertised set — were granted it on connect, cluttering every agent's scope list. It was inert (an admin-eligible OAuth agent always resolves to the `admin` audience via `deriveMcpAudience`), and nothing server-side ever used it: the self-service audience is granted directly to server-minted delegated end-user tokens (`audiences: ['self_service']`), not through an OAuth scope.

  Removed `mcp:self_service` from `SUPPORTED_SCOPES` (so it's no longer advertised or accepted) and dropped its now-orphaned branch in `deriveAudiencesFromScopes`. Existing tokens keep the scope until they reconnect; behavior is unchanged either way.

- 6f941e1: feat(access): OAuth-only flock with client identity; tidy end-user display

  **The flock (Settings → Agents)** now lists only OAuth-authorized agents. Delegated end-user tokens are no longer mixed in — they're managed on the End-users page. Each row leads with the OAuth client's name (e.g. "Claude · 3 connections") and a small client icon/glyph (matching the consent screen) instead of a generic "OAuth refresh token" label, the Origin column is dropped (its info moved into the primary label), and the table uses a fixed layout so the scopes list wraps inside the Token column instead of squeezing the other columns. `GET /v1/tokens` returns only OAuth agents (with `iconUrl`) and no longer merges the `tokens` table.

  **The End-users page** now shows a single identity line (name, else email, else phone, else "—") with an avatar of initials derived from the name ("Jens Pettersen" → "JP") or the email's first letter ("ola.nordmann@example.no" → "K").

- Updated dependencies [39443cb]
- Updated dependencies [e5f7d98]
  - @getmunin/core@4.59.2
  - @getmunin/db@4.59.2
  - @getmunin/agent-runtime@4.59.2
  - @getmunin/mcp-toolkit@4.59.2
  - @getmunin/types@4.59.2
  - @getmunin/emails@4.59.2

## 4.59.1

### Patch Changes

- 7c3fa39: Refresh stale product copy: drop the hardcoded "~80 tools" count from the MCP server instructions (the surface has long since outgrown it) and replace the old "agent-native business apps" tagline with "the customer platform for the agentic era" in the dashboard metadata titles.
- 1940b63: fix(control): list OAuth agents from refresh tokens, not access tokens

  The previous fix read `oauth_access_token`, but MCP clients (Claude Code, Cursor, …) send a `resource` parameter per RFC 8707, so BetterAuth issues them **stateless JWT access tokens that are never persisted** — that table is empty in practice, so the flock still showed "Agents · 0".

  `GET /v1/tokens` now lists live (non-expired, non-revoked) **refresh tokens** — the durable record of a connected OAuth agent. Because dynamic client registration mints a fresh `client_id` on every connect, grants are collapsed into one row per (client name, user) with a connection count. Revoking a row soft-revokes (`revoked = now()`) every live refresh token in that group, so the agent can't refresh back in once its short-lived JWT expires.

- b8c162b: feat(oauth): pin OAuth/MCP agent connections to an organization

  OAuth agents used to float to the user's current default org, resolved live on every request — so the flock listed an agent under whichever org happened to be default, switching the default silently retargeted live agents, and revoke was user-global.

  Connections are now pinned to a specific org at consent time via BetterAuth's `consentReferenceId`, which persists the org as `reference_id` on the refresh token and as an `org_id` claim on the issued JWT access token (carried forward on refresh). The credential resolvers read that pinned org and require the user to still be a member of it — removing someone from an org now kills their agents there. Tokens issued before this change fall back to the default org and are backfilled by a migration.

  As a result the flock is truthful per-org (lists only agents pinned to the calling org) and revoke is org-scoped (only revokes grants pinned to the caller's org, leaving the same user's other-org agents alone). Which org an agent binds to is the user's active org at consent time, set with the existing topbar org switcher.

- Updated dependencies [b8c162b]
  - @getmunin/core@4.59.1
  - @getmunin/db@4.59.1
  - @getmunin/agent-runtime@4.59.1
  - @getmunin/mcp-toolkit@4.59.1
  - @getmunin/types@4.59.1
  - @getmunin/emails@4.59.1

## 4.59.0

### Minor Changes

- 2e3b87a: feat(conv): per-channel default agent mode

  Add `defaultAgentMode` (`auto` | `draft_only` | `off`) to conversation channels. New conversations inherit the channel's mode when no explicit mode is passed — including inbound replies that fail threading and open a fresh conversation. Set an outreach-only inbox to `draft_only` so prospect replies are always drafted for human approval and never auto-sent, even when threading can't link the reply to its originating conversation. Configurable via `conv_setup_email_channel` and the email channel dialog.

### Patch Changes

- 0fb358d: fix(control): show OAuth-authorized agents in the flock

  The Settings → Agents page ("The flock") read only the `tokens` table, which is populated solely by delegated end-user tokens. OAuth-authorized MCP clients (Claude Code, Cursor, Claude Desktop, …) have their access/refresh tokens persisted by BetterAuth in the separate `oauth_*` tables, so a fully-connected agent always showed up as "Agents · 0 / No connected agents yet".

  `GET /v1/tokens` now also lists live (non-expired) OAuth access tokens — one row per (client, user), scoped to the calling org via `org_members` — with the OAuth client name as the origin. Revoking such a row (`DELETE /v1/tokens/:id` for an `oat_*` id) deletes both the access and refresh tokens so the agent can't silently refresh back in.

- Updated dependencies [2e3b87a]
  - @getmunin/types@4.59.0
  - @getmunin/db@4.59.0
  - @getmunin/core@4.59.0
  - @getmunin/mcp-toolkit@4.59.0
  - @getmunin/agent-runtime@4.59.0
  - @getmunin/emails@4.59.0

## 4.58.0

### Minor Changes

- cd6b338: feat(auth): optional Cloudflare Turnstile captcha on email auth endpoints

  Adds opt-in captcha protection to the BetterAuth email flows (`/sign-up/email`, `/sign-in/email`, `/request-password-reset`). It is disabled by default and turns on only when both `TURNSTILE_SITE_KEY` and `TURNSTILE_SECRET_KEY` are set — the server verifies the token via the captcha plugin, and the shared login / signup / forgot-password forms render the Turnstile widget using the public site key exposed through `/v1/auth/providers`. Requiring both keys avoids a lockout where the server enforces a captcha the client cannot produce. Self-hosters who set neither key see no change.

### Patch Changes

- Updated dependencies [3d91858]
  - @getmunin/types@4.58.0
  - @getmunin/core@4.58.0
  - @getmunin/db@4.58.0
  - @getmunin/mcp-toolkit@4.58.0
  - @getmunin/agent-runtime@4.58.0
  - @getmunin/emails@4.58.0

## 4.57.1

### Patch Changes

- Updated dependencies [f23f7e3]
  - @getmunin/agent-runtime@4.57.1
  - @getmunin/core@4.57.1
  - @getmunin/mcp-toolkit@4.57.1
  - @getmunin/db@4.57.1
  - @getmunin/types@4.57.1
  - @getmunin/emails@4.57.1

## 4.57.0

### Minor Changes

- 3ce6c5d: Show AI token usage per operation in the audit log. The `audit_log` table gains a
  `total_tokens` column, populated for token-spending operations — curator/background jobs
  (skills, web import) via the acknowledge call, and chat/conversation agent replies — and
  left blank for everything else. The audit-log API and dashboard page now expose a Tokens
  column.

### Patch Changes

- 4c3a9f7: Stop the staff handover draft from just repeating the bot's public deferral.

  When the self-service bot escalated a conversation it couldn't answer, it often filled `suggestedReply` with the same "a teammate will follow up" message it sent the end user, so the dashboard draft ("Your answer") just parroted the public reply. The handover tool descriptions now tell the model to pass `suggestedReply` only when it has a substantive answer (and to omit it otherwise), and the conversation runner deletes the draft when it merely repeats the public reply via a new `POST /v1/conversations/:id/clear-draft` route (`ConvService.clearDraftReply` / `MuninRestClient.clearDraftReply`).

- Updated dependencies [4c3a9f7]
  - @getmunin/agent-runtime@4.57.0
  - @getmunin/core@4.57.0
  - @getmunin/db@4.57.0
  - @getmunin/types@4.57.0
  - @getmunin/mcp-toolkit@4.57.0
  - @getmunin/emails@4.57.0

## 4.56.1

### Patch Changes

- @getmunin/core@4.56.1
- @getmunin/db@4.56.1
- @getmunin/types@4.56.1
- @getmunin/mcp-toolkit@4.56.1
- @getmunin/agent-runtime@4.56.1
- @getmunin/emails@4.56.1

## 4.56.0

### Minor Changes

- 2d69094: Recover chat replies when the in-memory NOTIFY misses a live runner. A widget/chat reply was driven purely by an in-process `conversation.message.received` event reaching a subscribed runner; if no runner was resident when the NOTIFY fired (cold start, restart, scale-to-zero, dropped listener), the reply was silently lost because nothing durable recorded that one was owed.

  The runner now also drives replies from a durable recovery set: `GET /v1/conversations/awaiting-reply` returns open, auto-mode, unassigned, non-voice conversations whose latest non-internal message is from the visitor. The agent host sweeps this on every (re)spawn — the same on-boot drain that lets the curator queue survive scale-to-zero — and on each reconcile tick, re-driving anything that slipped through. Already-answered and staff-handled threads are excluded, and the existing `shouldRespond` + conversation-claim + `sinceMessageId` guards keep a redundant trigger a no-op, so no duplicate replies.

### Patch Changes

- Updated dependencies [2d69094]
- Updated dependencies [373d29e]
- Updated dependencies [ccbc3a4]
  - @getmunin/agent-runtime@4.56.0
  - @getmunin/emails@4.56.0
  - @getmunin/core@4.56.0
  - @getmunin/db@4.56.0
  - @getmunin/types@4.56.0
  - @getmunin/mcp-toolkit@4.56.0

## 4.55.0

### Patch Changes

- @getmunin/core@4.55.0
- @getmunin/db@4.55.0
- @getmunin/types@4.55.0
- @getmunin/mcp-toolkit@4.55.0
- @getmunin/agent-runtime@4.55.0
- @getmunin/emails@4.55.0

## 4.54.0

### Patch Changes

- @getmunin/core@4.54.0
- @getmunin/db@4.54.0
- @getmunin/types@4.54.0
- @getmunin/mcp-toolkit@4.54.0
- @getmunin/agent-runtime@4.54.0
- @getmunin/emails@4.54.0

## 4.53.0

### Minor Changes

- c3a62e1: Add host extensibility hooks for the agent runner and provider configuration:
  - Rate-limit counters can be incremented by an arbitrary amount (`record(bucket, amount)`); add monthly `ai_tokens` and per-minute `ai_generates` buckets.
  - The usage summary (`/v1/usage/summary`) reports monthly AI token usage, surfaced as a tile on the usage and overview pages.
  - Agent passes can report a `quota_exceeded` skip outcome.
  - The agent host accepts an optional provider factory, credential resolver, and pre-generate gate via `runnerOptions`. The gate is consulted for both live chat and scheduled background work (distinguished by a `trigger` argument), so a host can supply its own provider implementation and meter or limit usage per org without forking the runner.
  - The provider picker accepts host-supplied presets — including a credential-less "managed" preset that renders host content and clears the org key on selection — plus a default selection. The AI settings and usage pages accept an optional content slot.

- 95f2983: Prioritize interactive onboarding work over background curator jobs. Curator jobs now carry a `priority` (default `0`), and the claim path orders by `priority DESC, next_attempt_at ASC` so a user-initiated website import (`task://web/scrape-website`, priority `100`) is claimed ahead of a backlog of older scheduled `skill://` sweeps instead of waiting behind them. Priority is derived centrally via `priorityFor(uri)` and can be overridden per-enqueue; a partial index keeps the claim path index-served.
- 82fef68: Redesign the onboarding "Lift-off" summary's website-import section into three real states — importing, failed, and succeeded — driven by live crawl progress.

  The web crawler now emits incremental progress (`{ total, done, recentPaths }`) as it reads pages; the runner persists it to a new nullable `curator_jobs.progress` column (throttled, best-effort), and the curator-job DTO surfaces it via `GET /v1/curator/jobs/:id`. The summary screen polls that to show a live `done / total` counter, a progress bar, and the paths being read while importing; the imported page count and duration on success; and the failure reason plus an inline **Retry import** on failure. A new internal `POST /v1/curator/jobs/:id/progress` endpoint backs the out-of-process runner path.

  Also align the full-screen loading screens with the page background: `AuthLoading` (and the root route loader) now paint `bg-bone` so the loader no longer flashes the lighter paper surface before the bone-backed page resolves.

### Patch Changes

- Updated dependencies [c3a62e1]
- Updated dependencies [95f2983]
- Updated dependencies [82fef68]
  - @getmunin/agent-runtime@4.53.0
  - @getmunin/types@4.53.0
  - @getmunin/db@4.53.0
  - @getmunin/core@4.53.0
  - @getmunin/mcp-toolkit@4.53.0
  - @getmunin/emails@4.53.0

## 4.52.1

### Patch Changes

- @getmunin/core@4.52.1
- @getmunin/db@4.52.1
- @getmunin/types@4.52.1
- @getmunin/mcp-toolkit@4.52.1
- @getmunin/agent-runtime@4.52.1
- @getmunin/emails@4.52.1

## 4.52.0

### Minor Changes

- e0a87c0: Replace the one-way data export with bidirectional per-module import/export.

  Removes the dashboard "Data export" page and `GET /v1/export`. Adds symmetric
  `*_export` / `*_import` MCP tools and `/v1/<module>/export|import` REST endpoints
  for KB, CRM, CMS, Conversations, Outreach, and Analytics so an agent can move an org's data
  between a self-hosted server and the cloud in either direction. Imports upsert by
  natural key where one exists and return an `idMap` for foreign-key remapping;
  embeddings are regenerated on import; secrets are redacted and re-entered on the
  target; CMS asset bytes are copied to the target's storage. Adds
  `skill://playbooks/data-migration`.

### Patch Changes

- 72869c4: Fix Threll in-browser (webrtc) voice calls dropping their transcript, recording/analysis, and mid-call tools. Widget voice/start now passes `{ conversationId, endUserId }` as web-call metadata, which Threll echoes back on every `call.*` webhook, so transcript/tool/ended events resolve to the conversation the visitor is viewing. The adapter also skips conversation creation for `webrtc` `call.worker_request` hooks (which fire before voice/start has linked the call and carry no correlation data — they'd otherwise mint a phantom conversation on the voice channel) and falls back to an org-wide `threllCallId` lookup so resolution still works for calls placed before the metadata round-trip is available.
- Updated dependencies [e0a87c0]
  - @getmunin/core@4.52.0
  - @getmunin/agent-runtime@4.52.0
  - @getmunin/mcp-toolkit@4.52.0
  - @getmunin/db@4.52.0
  - @getmunin/types@4.52.0
  - @getmunin/emails@4.52.0

## 4.51.4

### Patch Changes

- @getmunin/core@4.51.4
- @getmunin/db@4.51.4
- @getmunin/types@4.51.4
- @getmunin/mcp-toolkit@4.51.4
- @getmunin/agent-runtime@4.51.4
- @getmunin/emails@4.51.4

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

- 0cc9260: fix(widget): probe voice availability without minting a provider session

  Opening a widget conversation used to call `POST /v1/widget/voice/start` purely to decide whether to show the call button. For Threll-backed voice channels that has a side effect — it creates a web call upfront (and overwrites `threllCallId`), so every conversation open burned a Threll session that was never connected to, then a second one was minted when the visitor actually started the call.

  The availability check now has its own cheap endpoint, `GET /v1/widget/voice/available`, which runs the same validation and voice-channel routing as `voice/start` but stops at a vendor config presence check — it never creates a Threll web call or fetches a Vapi assistant. The widget's open-time probe calls it instead of `voice/start`; `voice/start` now fires only when the visitor actually starts a call.

- Updated dependencies [5018e2b]
- Updated dependencies [139d00e]
  - @getmunin/core@4.51.3
  - @getmunin/types@4.51.3
  - @getmunin/agent-runtime@4.51.3
  - @getmunin/mcp-toolkit@4.51.3
  - @getmunin/db@4.51.3
  - @getmunin/emails@4.51.3

## 4.51.2

### Patch Changes

- 657b2bf: fix(realtime): fan out typing indicators across backend replicas

  Typing indicators (the widget "writing" bubble) were delivered only within a single Node process, so with multiple backend replicas they were lost in production: the AI agent runner (a per-org singleton) and a human operator's dashboard connection usually live on a different replica than the one holding the visitor's WebSocket.

  Typing now travels over a Postgres `NOTIFY agent_typing` channel — the same cross-replica backplane already used for messages. The originating replica still delivers locally (preserving sender-exclusion and the auto-clear timer); a per-instance id on the payload prevents the origin from double-delivering its own echo, while every other replica fans the event out to its own connected clients. Covers all three directions: agent → visitor, human operator → visitor, and visitor → operator.
  - @getmunin/core@4.51.2
  - @getmunin/db@4.51.2
  - @getmunin/types@4.51.2
  - @getmunin/mcp-toolkit@4.51.2
  - @getmunin/agent-runtime@4.51.2
  - @getmunin/emails@4.51.2

## 4.51.1

### Patch Changes

- @getmunin/core@4.51.1
- @getmunin/db@4.51.1
- @getmunin/types@4.51.1
- @getmunin/mcp-toolkit@4.51.1
- @getmunin/agent-runtime@4.51.1
- @getmunin/emails@4.51.1

## 4.51.0

### Minor Changes

- 7ea516e: Website import now reaches client-rendered sites, prunes deleted pages, and titles pages correctly.
  - The crawler follows client-side root redirects (`<meta http-equiv="refresh">` / `<link rel="canonical">`), so importing a bare domain that bounces to a locale path (e.g. `/` → `/en/`) discovers the real page tree instead of stalling on an empty shell.
  - Title extraction prefers the first `<h1>` over a shared static `<title>`, so SPA routes no longer collapse to one repeated title.
  - `kb_import_website` reconciles by default: after a healthy crawl, previously imported pages that are individually re-checked and confirmed gone (HTTP 404/410) are deleted from the knowledge base. Pass `reconcile: false` to import additively. Each imported document records its origin as a `source-url:<url>` tag for precise revalidation.
  - `kb_list_documents` now returns each document's `slug`.

### Patch Changes

- Updated dependencies [7ea516e]
  - @getmunin/agent-runtime@4.51.0
  - @getmunin/core@4.51.0
  - @getmunin/db@4.51.0
  - @getmunin/types@4.51.0
  - @getmunin/mcp-toolkit@4.51.0
  - @getmunin/emails@4.51.0

## 4.50.1

### Patch Changes

- d612e6a: Patch security-vulnerable dependencies. Bump nodemailer to ^8.0.9 (CRLF header injection, OAuth2 TLS certificate validation) and ws to ^8.21.0 (memory-exhaustion DoS), and force patched transitive versions of hono, form-data, multer, @opentelemetry/core, and @babel/core via pnpm overrides.
- Updated dependencies [d612e6a]
  - @getmunin/core@4.50.1
  - @getmunin/agent-runtime@4.50.1
  - @getmunin/mcp-toolkit@4.50.1
  - @getmunin/db@4.50.1
  - @getmunin/types@4.50.1
  - @getmunin/emails@4.50.1

## 4.50.0

### Minor Changes

- 3dafe87: Add the `kb_import_website` MCP tool so admin agents can initiate a knowledge-base website scrape directly over `/mcp`. Previously the `task://web/scrape-website` job could only be enqueued via the `/v1/curator/jobs` control-plane endpoint (driven from the dashboard's website-import card). The new tool wraps that enqueue: it takes a homepage URL (bare domains accepted), validates it is publicly reachable, and returns the curator job id. Re-importing a URL with a scrape still pending returns the in-flight job instead of starting a second one. A companion `kb_import_website_status` tool lets the agent poll that job id for progress (pending / done / failed) and the imported-document summary.

  The company-profile synthesis is now optional. The web-import handler reads a `synthesizeCompanyProfile` flag from the job's `sourceEventPayload` (defaulting to `true` when absent, so the dashboard onboarding flow is unchanged), and `kb_import_website` exposes it as a parameter. Set `synthesizeCompanyProfile: false` when importing third-party or topic pages so the import doesn't overwrite the company-profile document (slug `company-profile`) — which seeds the chat widget — with unrelated content.

- 3f034de: Auto-provision the Threll webhook subscription when creating a Threll voice channel.

  Munin now uses the Threll API key to register the webhook subscription with Threll (`POST /accounts/{accountId}/webhook-subscriptions`, `eventType: "*"`) and stores the signing secret Threll returns — the admin no longer generates a secret and pastes it into Threll. Provisioning happens atomically during channel create: the channel id is minted up front and the Threll call runs before the row is inserted, so if provisioning fails nothing is persisted and the dashboard shows a retry-only error. The webhook URL is built from the canonical server-side API base (`readApiBaseUrl()` / `MUNIN_API_URL`). The webhook signing secret is now Threll-owned and immutable, so the manual webhook-secret field is removed from the Threll create and edit dialogs. `ConfigureThrellBody` and the Threll MCP configure tool no longer accept `webhookSecret` on create. The Vapi flow is unchanged.

### Patch Changes

- Updated dependencies [3f034de]
  - @getmunin/types@4.50.0
  - @getmunin/core@4.50.0
  - @getmunin/db@4.50.0
  - @getmunin/mcp-toolkit@4.50.0
  - @getmunin/agent-runtime@4.50.0
  - @getmunin/emails@4.50.0

## 4.49.0

### Minor Changes

- 2b8fd7d: Auto-feed the tenant's API base URL (and org id) to MCP agents so coding-agent platforms (Lovable, Bolt, v0, …) stop asking for it. The resolved API origin is now stated in the MCP server instructions, and `{{API_URL}}` / `{{ORG_ID}}` placeholders in skill bodies are substituted at `skills_read` / `resources/read` time from the authenticated session. The frontend-integration playbook now tells agents to use the provided value instead of asking the operator.

### Patch Changes

- 38f4775: Fix CMS draft review 404: the admin `GET /v1/cms/drafts/:id` route was shadowed by the public delivery wildcard `GET /v1/cms/:orgId/:collectionSlug`. Both are 4-segment routes that match `/v1/cms/drafts/<id>`, and the public controller was registered first (first-match-wins), so draft reads resolved to `resolveOrg("drafts")` and 404'd before reaching the auth-guarded handler. `CmsDraftsController` is now registered before `CmsDeliveryController`.
- f13f5c5: Flush MCP responses only after the request's tenant transaction commits.

  `TenancyInterceptor` wraps each authenticated request in a transaction, but the MCP controller's `transport.handleRequest` writes the JSON-RPC response to the socket from inside that transaction — so the response (and any returned data, e.g. a freshly minted tracker key) reached the client before the write committed. A client that immediately used the result against another endpoint could read-after-write through a separate DB connection and miss the not-yet-committed row.

  The MCP POST handler now buffers its (stateless, JSON) response and flushes it via a new `RequestContext.afterCommit` hook that `TenancyInterceptor` runs once the transaction has committed. GET (SSE streaming) is unaffected. This removes a read-after-write race that surfaced as a flaky analytics tracker integration test.

- Updated dependencies [2b8fd7d]
- Updated dependencies [f13f5c5]
  - @getmunin/mcp-toolkit@4.49.0
  - @getmunin/core@4.49.0
  - @getmunin/agent-runtime@4.49.0
  - @getmunin/db@4.49.0
  - @getmunin/types@4.49.0
  - @getmunin/emails@4.49.0

## 4.48.0

### Minor Changes

- dc70c67: Automatically triage new inbound conversations with a topic and a title.
  - New `skill://conv/set-topic-and-title` curator skill (fast tier, `conv_` tools): reads a freshly-created conversation, tags it with the best-fitting topic (creating one only when confident none fit), and gives it a short title when it has no subject yet.
  - New `conv_set_subject` MCP tool (admin, `conv:write`) so the skill can title conversations that arrive without a subject (chat, SMS, voice). Email subjects are left untouched.
  - The job is enqueued on the first inbound end-user message across every channel: email (new thread), generic webhook channels, the chat widget, and `conv_*`/control-plane conversation creation. A per-conversation dedupe key keeps it idempotent.

### Patch Changes

- Updated dependencies [dc70c67]
- Updated dependencies [2954d34]
  - @getmunin/types@4.48.0
  - @getmunin/mcp-toolkit@4.48.0
  - @getmunin/core@4.48.0
  - @getmunin/db@4.48.0
  - @getmunin/agent-runtime@4.48.0
  - @getmunin/emails@4.48.0

## 4.47.0

### Minor Changes

- 4b889cf: Rename MCP tools for naming consistency. The dominant convention is `<module>_<verb>_<object>`; these tools deviated and have been renamed:
  - `crm_propose_merge_candidate` → `crm_propose_merge` (the other merge tools all say "proposal", not "candidate")
  - conv channel admin (verb/object order): `conv_channel_configure` → `conv_configure_channel`, `conv_channel_test` → `conv_test_channel`, `conv_channel_send_test` → `conv_send_channel_test`
  - conv email: `conv_email_setup_channel` → `conv_setup_email_channel`, `conv_email_test_channel` → `conv_test_email_channel`, `conv_email_send_test` → `conv_send_email_test`
  - voice ("call", not voice/phone split): `conv_voice_call` → `conv_call_channel`, `conv_voice_call_contact` → `conv_call_contact`
  - end-user self-service (drop awkward possessive/suffix): `crm_log_activity_self` → `crm_log_my_activity`, `conv_request_handover_in_my_conversation` → `conv_request_human`, `conv_request_phone_call_for_my_conversation` → `conv_request_callback`
  - analytics report tools (add the verb the rest of the surface uses): `analytics_top_subjects` → `analytics_list_top_subjects`, `analytics_top_countries` → `analytics_list_top_countries`, `analytics_traffic_by_source` → `analytics_get_traffic_by_source`, `analytics_referrer_hosts` → `analytics_list_referrer_hosts`, `analytics_views_over_time` → `analytics_get_views_over_time`, `analytics_subject_engagement` → `analytics_get_subject_engagement`, `analytics_contact_journey` → `analytics_get_contact_journey`, `analytics_zero_result_searches` → `analytics_list_zero_result_searches`

  Breaking for MCP clients pinned to the old tool names.

- 448953f: Rename REST control-plane routes for naming consistency, following the same
  `<module>/<resource>` + spelled-out-verb conventions used across the rest of the `/v1` surface:
  - `v1/cms-drafts/*` → `v1/cms/drafts/*` (nest under the module like `crm/segments`, `kb/spaces`)
  - `v1/curation/jobs/*` → `v1/curator/jobs/*` (match the module name; frees "curation" to mean only the KB-nested qualifier)
  - `v1/curator/jobs/:id/ack` → `:id/acknowledge` (match `system/alerts/:id/acknowledge`; no more clipped verb)
  - `v1/admin/audit-logs` → `v1/audit-logs` (drop the lone `admin/` tier — every other admin resource sits directly under `v1/`)
  - feedback "reject" → "dismiss" to match the proposal-queue convention (`dismiss` everywhere else): REST `v1/feedback/:id/reject` → `:id/dismiss`, **and** the MCP tool `feedback_reject` → `feedback_dismiss`.

  The two controllers that both mounted `v1/usage` are merged into a single `UsageController`
  (routes unchanged — non-breaking).

  Breaking for REST clients pinned to the old paths and MCP clients pinned to `feedback_reject`.
  No deprecation aliases.

### Patch Changes

- Updated dependencies [4b889cf]
- Updated dependencies [448953f]
  - @getmunin/agent-runtime@4.47.0
  - @getmunin/core@4.47.0
  - @getmunin/mcp-toolkit@4.47.0
  - @getmunin/db@4.47.0
  - @getmunin/types@4.47.0
  - @getmunin/emails@4.47.0

## 4.46.0

### Minor Changes

- bfb850e: Replace per-vendor voice/SMS channel admin MCP tools with a generic, registry-driven surface that scales as vendors are added.
  - New `ChannelAdminProvider` contract: each configurable voice/SMS vendor registers one provider (config schema + capabilities + configure/test/call/sendTest), dispatched by `ChannelAdminService`.
  - Generic MCP tools replace the per-vendor ones: `conv_list_channel_vendors` (discovery — lists each vendor's config fields), `conv_channel_configure`, `conv_channel_test`, `conv_voice_call`, `conv_channel_send_test`. Removed `conv_{vapi,threll}_configure/test_channel/call_initiate` and `conv_{twilio,messagebird}_sms_configure/test_channel/send_test` (and `conv_voice_call_initiate`).
  - Generic `/v1/conversations/channels` control-plane endpoints (`GET /vendors`, `POST /`, `POST /:id/{test,call,send-test}`); the existing per-vendor endpoints are retained for the dashboard.
  - Adding a voice/SMS vendor now means registering one provider — no new tools, endpoints, or types. Email and the chat widget keep their bespoke tools.

- 1892d75: Add a Threll voice channel (`type: voice`, `vendor: threll`), mirroring the Vapi integration.
  - `conv_threll_configure` / `conv_threll_test_channel` / `conv_threll_call_initiate` MCP tools and `/v1/conversations/channels/threll*` control-plane endpoints.
  - Webhook adapter handling Threll's `call.worker_request` (returns dynamic instructions + self-service tools + correlation metadata), `call.tool_call` (dispatches MCP tools, returns the result), `call.transcript`, `call.status_update`, and `call.ended`. Inbound deliveries are authenticated via the `X-Threll-Signature` HMAC-SHA256.
  - Conversations are correlated by Threll `callId` (`metadata.threllCallId`), with a matching unique index.
  - In-browser widget voice now works for Threll via Threll's web-call endpoint. The widget-voice bundle gains a generic `WebRtcVoiceSession` (vendor-agnostic peer connection / media / state) driven by a pluggable `SignalingChannel`, with a `threll` signaling adapter — so any SDK-less vendor can be added by registering one adapter. `WidgetVoiceService` is now vendor-aware (Vapi SDK descriptor vs. Threll WebRTC descriptor).

### Patch Changes

- @getmunin/core@4.46.0
- @getmunin/db@4.46.0
- @getmunin/types@4.46.0
- @getmunin/mcp-toolkit@4.46.0
- @getmunin/agent-runtime@4.46.0
- @getmunin/emails@4.46.0

## 4.45.1

### Patch Changes

- @getmunin/core@4.45.1
- @getmunin/db@4.45.1
- @getmunin/types@4.45.1
- @getmunin/mcp-toolkit@4.45.1
- @getmunin/agent-runtime@4.45.1
- @getmunin/emails@4.45.1

## 4.45.0

### Minor Changes

- c1b4b58: Add `MUNIN_AUTH_COOKIE_PREFIX` (and a `cookiePrefix` option on `createMuninAuthCore`) to namespace BetterAuth session cookies per environment. Set a distinct prefix on deployments that share a registrable domain (e.g. apex prod + dev subdomain) so the prod apex-domain cookie no longer shadows the dev session cookie under the same name and breaks sign-in. The auth guard, realtime gateway, and invitation-accept cookie parsers all derive their accepted cookie names from the same prefix.

### Patch Changes

- @getmunin/core@4.45.0
- @getmunin/db@4.45.0
- @getmunin/types@4.45.0
- @getmunin/mcp-toolkit@4.45.0
- @getmunin/agent-runtime@4.45.0
- @getmunin/emails@4.45.0

## 4.44.1

### Patch Changes

- ea18794: Make every MCP tool declare exactly one of `readOnlyHint: true` / `destructiveHint: true`, as required by Anthropic's MCP directory submission policy.

  Anthropic's review process expects each tool to be unambiguously read-only or destructive so Claude can auto-permission reads while still prompting for writes. Most tools already carried the hints, but ~100 writes only had `destructiveHint: false` (the default) and a handful of writes in `system-alerts` and `feedback` had no hints at all. This sweep flips every write to `destructiveHint: true` and adds explicit hints to `system_alerts_acknowledge`, `system_alerts_resolve`, `feedback_create`, `feedback_approve`, and `feedback_vote`.

  Adds a registry-level integration test (`tools-smoke`) that boots the full Nest app and asserts every admin tool sets exactly one of the two hints, plus a name-length check against Anthropic's 64-character directory limit, so regressions fail CI instead of slipping through review.

  No behavior change for callers — the `/v1/public/mcp-tools` controller already derived a richer `danger` flag from these hints, so consumers will now see `danger: 'destructive'` where they previously saw `danger: 'writes'` for create/update operations.
  - @getmunin/core@4.44.1
  - @getmunin/db@4.44.1
  - @getmunin/types@4.44.1
  - @getmunin/mcp-toolkit@4.44.1
  - @getmunin/agent-runtime@4.44.1
  - @getmunin/emails@4.44.1

## 4.44.0

### Minor Changes

- 10ae30e: Refuse to mint or update widget channels and analytics trackers with an empty origin allowlist when the corresponding `MUNIN_*_REQUIRE_ALLOWLIST` env is on.

  Previously the env flag was only consulted at request time deep in `enforceOriginAllowlist`, so an admin (or agent) could mint a key with an empty allowlist, see the dashboard render it as "any origin", and only discover at the first browser request that every origin gets a 403. The dashboard's "any origin" pill was particularly misleading on backends with the flag on — it meant "blocks everything" but read as "permissive".

  `conv_widget_create_channel`, `conv_widget_update_channel`, `analytics_create_tracker`, and `analytics_update_tracker` now reject empty `originAllowlist` / `allowedOrigins` with `BadRequestException('origin_allowlist_required: …')` when the env flag is on. Update tools only check when the caller is actively changing the list (passing `undefined` to leave it as-is still works, so existing channels aren't retroactively broken — they're just blocked at the request edge as before until someone explicitly fixes them).

- 10ae30e: Pin playbooks to the top of the MCP "Frequently relevant" skills list, and point scaffolding tools at the frontend-integration playbook.

  Coding-agent platforms (Lovable, Bolt, v0, Replit, Cursor) routinely scaffold a frontend against Munin without reading `skill://playbooks/frontend-integration`, then re-discover the same gotchas (CMS CORS, embed paths, host probing). The skill exists and is registered, but two things hid it: (1) the MCP server-instructions `Frequently relevant` block picked the first 6 admin skills alphabetically by URI, which is all `analytics/*` and `cms/*` — playbooks sit at position 28+; (2) agents that skip `resources/list` and read only tool descriptions never see a pointer.
  - `mcp.skill-registry.service.ts` now pins all `skill://playbooks/*` first, then fills the remainder alphabetically, and bumps the cap from 6 to 8 so non-playbook skills still appear.
  - `conv_widget_create_channel`, `analytics_create_tracker`, and `cms_list_collections` descriptions now reference `skill://playbooks/frontend-integration` so agents that skip resource discovery still get nudged.

- 70d50ed: Add tracker key rotation for analytics trackers.

  Settings → Channels has long exposed a "Rotate key" action that revokes the active `mn_widget_*` key and mints a fresh one. Settings → Analytics trackers had no equivalent — only the identity-verification secret could be rotated, leaving operators stuck with `analytics_revoke_tracker` + `analytics_create_tracker` (which loses the tracker's name and config) if a `mn_track_*` key leaked.

  Adds the missing symmetric action:
  - New `analytics_rotate_tracker_key` MCP tool that revokes the tracker's active `mn_track_*` keys and mints a fresh one.
  - New `POST /v1/analytics/trackers/:id/rotate-key` endpoint.
  - Dashboard now shows "Rotate tracker key" above "Rotate identity secret" on each tracker row, with a one-time copy dialog matching the channels flow.

### Patch Changes

- @getmunin/core@4.44.0
- @getmunin/db@4.44.0
- @getmunin/types@4.44.0
- @getmunin/mcp-toolkit@4.44.0
- @getmunin/agent-runtime@4.44.0
- @getmunin/emails@4.44.0

## 4.43.2

### Patch Changes

- @getmunin/core@4.43.2
- @getmunin/db@4.43.2
- @getmunin/types@4.43.2
- @getmunin/mcp-toolkit@4.43.2
- @getmunin/agent-runtime@4.43.2
- @getmunin/emails@4.43.2

## 4.43.1

### Patch Changes

- @getmunin/core@4.43.1
- @getmunin/db@4.43.1
- @getmunin/types@4.43.1
- @getmunin/mcp-toolkit@4.43.1
- @getmunin/agent-runtime@4.43.1
- @getmunin/emails@4.43.1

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

- d3c5d6f: Three new skill markdown surfaces aimed at coding agents wiring a fresh frontend (Lovable, Bolt, Replit, v0, Cursor, Claude Code) to a Munin tenant:
  - **`skill://playbooks/frontend-integration`** — end-to-end playbook covering the chat widget embed, analytics tracker embed, and live CMS delivery in one pass. Codifies the failures every coding agent currently hits cold: wrong API host (`munin.app` vs `api.getmunin.com`), legacy `/embed/widget.js` path, missing `data-munin-host` / `data-widget-key` / `data-channel-id` attributes, `originAllowlist` mis-set for preview origins, and the `Access to fetch … blocked by CORS policy` on `/v1/cms/*` that only resolves via server-side proxying. Resolves the host via `NEXT_PUBLIC_API_URL` / `VITE_API_URL` / etc. with per-framework table; explicit about empty-allowlist semantics under `MUNIN_WIDGET_REQUIRE_ALLOWLIST` / `MUNIN_TRACKER_REQUIRE_ALLOWLIST` (open-by-default in OSS dev, fail-closed in prod when set).
  - **`skill://webhooks/subscribe-to-events`** — first markdown skill for the webhooks module. Walks through event-type selection, signed receiver implementation (HMAC-SHA256 verification with constant-time compare, raw-body capture per framework), idempotency via `x-munin-delivery-id`, 15s ack budget, and `webhooks_list_deliveries` for audit. Common patterns include forwarding `conversation.message.sent` into a widget UI over your own SSE/WebSocket, rebuilding a static site on `cms.entry.published`, and Slack-on-`crm.deal.stage_changed`.
  - **`skill://cms/design-collection`** — the missing prequel to `migrate-content` and `publish-entry`. Catalogues all 14 field types with editor/storage shapes, walks through localization decisions, field-order-as-render-order, the two-pass setup for circular references, and the lossy semantics of `cms_update_collection` (drop = data orphaned but preserved in jsonb; rename = catastrophic without manual migration). Includes archetype sketches for blog, author, product, FAQ, and landing-page section collections.

  Docs renderer (`@getmunin/docs-pages`):
  - Enable `remark-gfm` so skill markdown tables and other GitHub-flavored syntax render correctly. Previously pipe-tables in `track-website-traffic.md` and the new skills collapsed into single paragraphs.
  - New `renderSkillContent` helper substitutes `{{API_URL}}` in skill markdown with `NEXT_PUBLIC_API_URL` (falls back to `http://localhost:3001` for OSS dev). Lets prose show the live host while preserving `${API_URL}` inside real JS template literals in code samples.

### Patch Changes

- Updated dependencies [3858d3e]
  - @getmunin/db@4.43.0
  - @getmunin/types@4.43.0
  - @getmunin/core@4.43.0
  - @getmunin/mcp-toolkit@4.43.0
  - @getmunin/agent-runtime@4.43.0
  - @getmunin/emails@4.43.0

## 4.42.0

### Minor Changes

- 15d6ed4: Three new admin MCP tools for the analytics surface, covering the breakdowns that previously required raw SQL against `analytics_view_events`:
  - `analytics_traffic_by_source` — views + visitors grouped by `utm_source` / `utm_medium` / `utm_campaign`. The all-NULL row is the direct/organic bucket; compare against named-campaign rows to gauge campaign lift.
  - `analytics_referrer_hosts` — views + visitors grouped by the host portion of `referrer`, with an optional `excludeHost` argument so internal navigations don't drown out external referrals. Direct/`rel=noreferrer` traffic rolls into a single `host: null` bucket.
  - `analytics_views_over_time` — daily view + unique-visitor counts over a recent window, zero-filled per UTC day so days with no traffic appear as `views: 0`. Pin to a single page via `subjectId`. The single best input for "did this launch / campaign / outage move the needle?".

  Each tool mirrors the existing `analytics_top_*` shape (sinceDays / limit / optional subjectType + source filters) and is gated by `analytics:read`. The skill at `skill://analytics/track-website-traffic` now demonstrates all three under "Query the data", and the `mn.track(...)` custom-event section has concrete patterns (funnel steps, SPA route changes with dwell, scroll milestones) instead of a single example.

### Patch Changes

- Updated dependencies [205e1eb]
  - @getmunin/db@4.42.0
  - @getmunin/core@4.42.0
  - @getmunin/agent-runtime@4.42.0
  - @getmunin/mcp-toolkit@4.42.0
  - @getmunin/types@4.42.0
  - @getmunin/emails@4.42.0

## 4.41.1

### Patch Changes

- 360b7d4: Fix tracker beacons being silently dropped when the payload contains JSON `null` for optional fields.

  The `BeaconBodySchema` in `analytics-tracker.controller.ts` declared every optional field as `z.string().optional()` (or the numeric equivalent), which Zod treats as `string | undefined` — JSON `null` fails validation. The controller then `return`s on `safeParse → !success` without logging, so the event is silently dropped.

  The deployed `@getmunin/analytics-tracker` bundle sends `null` (not `undefined`) for at least:
  - `referrer` — on direct navigation (`document.referrer === ''` → bundle normalizes to `null`)
  - `visitorId` — when `localStorage` throws or returns `null` (private windows, embedded WebViews, locked-down enterprise browsers)

  So real traffic from refreshes, bookmarks, direct URL bar entries, and a chunk of mobile/private-mode visits has been disappearing since the schema was tightened in #362.

  Fix: make every optional field `.nullable().optional()`. The downstream `recordView` already accepts `null | undefined` interchangeably (uses `??`), so no service-side changes needed. Integration test now sends an all-null payload and asserts the row lands.

- e9ec27d: `AnalyticsTrackerController` now logs a `warn` line when a pixel query or beacon body fails Zod validation. Previously both ingest paths silently returned (pixel → 200 GIF, beacon → 204) on validation failure, which hid schema-vs-bundle mismatches: clients saw "success" while no row landed. The fix in #406 was discovered exactly this way — having backend logs surface these from the start would have caught it weeks earlier. Log messages are `pixel.validation_failed: <reason>` and `beacon.validation_failed: <reason>`.
  - @getmunin/core@4.41.1
  - @getmunin/db@4.41.1
  - @getmunin/types@4.41.1
  - @getmunin/mcp-toolkit@4.41.1
  - @getmunin/agent-runtime@4.41.1
  - @getmunin/emails@4.41.1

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

- Updated dependencies [145dbd9]
  - @getmunin/db@4.41.0
  - @getmunin/core@4.41.0
  - @getmunin/agent-runtime@4.41.0
  - @getmunin/mcp-toolkit@4.41.0
  - @getmunin/types@4.41.0
  - @getmunin/emails@4.41.0

## 4.40.4

### Patch Changes

- 335d67f: Fix `analytics_subject_engagement` and `analytics_zero_result_searches` crashing with `r.last_view_at.toISOString is not a function` (and the analogous `last_seen_at` error) when the query returns any row.

  Both tools use raw SQL via `ctx.db.execute(sql\`…\`)` to compute aggregate timestamps (`MAX(created_at)`). That path bypasses Drizzle's column type-mapping, so postgres-js returns the value as an ISO string rather than a `Date`. The tools then called `.toISOString()`on the string and threw.`analytics_subject_engagement`was unusable on real data;`analytics_zero_result_searches` was latent (only happened when at least one zero-result search had been recorded).

  Fix is two-line per tool: coerce with `new Date(...)` before serialising. The widened TS type (`Date | string`) reflects what the driver actually returns. Integration test covers the read-side path now so this doesn't regress.

- ed2161a: Add `skill://analytics/track-cms-views` — a dedicated playbook for the `_tracking` block that every CMS delivery response already ships. Explains how the pre-signed pixel/beacon tokens work, when to use the pixel vs. beacon embed, how to query `analytics_top_subjects` / `analytics_subject_engagement` with `subjectType='cms_entry'`, what to do (and not do) about pepper rotation, and how the flow differs from the website tracker. Also fixes the dead "Related" link in `skill://analytics/track-website-traffic` that previously pointed at `skill://cms/publish-entry` and reframes the website-vs-CMS distinction for headless deployments.
  - @getmunin/core@4.40.4
  - @getmunin/db@4.40.4
  - @getmunin/types@4.40.4
  - @getmunin/mcp-toolkit@4.40.4
  - @getmunin/agent-runtime@4.40.4
  - @getmunin/emails@4.40.4

## 4.40.3

### Patch Changes

- 1fe3019: Add `skill://analytics/track-cms-views` — a dedicated playbook for the `_tracking` block that every CMS delivery response already ships. Explains how the pre-signed pixel/beacon tokens work, when to use the pixel vs. beacon embed, how to query `analytics_top_subjects` / `analytics_subject_engagement` with `subjectType='cms_entry'`, what to do (and not do) about pepper rotation, and how the flow differs from the website tracker. Also fixes the dead "Related" link in `skill://analytics/track-website-traffic` that previously pointed at `skill://cms/publish-entry` and reframes the website-vs-CMS distinction for headless deployments.
- 1fe3019: Fix the analytics tracker beacon failing with `ERR_FAILED` / `Access-Control-Allow-Credentials` errors in production browsers.

  `navigator.sendBeacon` always sends with `credentials: 'include'` (no opt-out), and the previous bundle wrapped its JSON body in a `Blob` with type `application/json`. Since `application/json` is not in the CORS-safelisted Content-Type set, the browser issued a CORS preflight. The beacon endpoint sits under `/v1/a/*`, which `bootstrap-app.ts` treats as a public-CORS path — those echo the request `Origin` but deliberately omit `Access-Control-Allow-Credentials: true` (per CORS spec: wildcard-style origin handling is incompatible with credentials). The preflight therefore failed, and the actual POST never happened. The pixel route (`GET /v1/a/t/:key.gif`) was unaffected because GETs without custom headers don't preflight.

  Coupled fix:
  - **Bundle (`apps/analytics-tracker/src/tracker.ts`)**: emit the body as `text/plain;charset=UTF-8`. That's CORS-safelisted, so `navigator.sendBeacon` (and the `fetch` no-cors fallback) send the request without a preflight, while cookies still come along — the server doesn't read them anyway.
  - **Server (`packages/backend-core/src/bootstrap-app.ts`)**: widen the JSON body parser to also accept `text/plain` bodies. The parser still does `JSON.parse`, so the controller's `@Body() rawBody: unknown` keeps the same shape and the existing Zod schema does the rest. No other endpoints rely on receiving raw `text/plain` today, so the wider type list is a safe extension.

  Integration test updated to use `text/plain;charset=UTF-8` so it exercises the production code path; the `beaconDenied` test still uses `application/json` to keep that path covered.
  - @getmunin/core@4.40.3
  - @getmunin/db@4.40.3
  - @getmunin/types@4.40.3
  - @getmunin/mcp-toolkit@4.40.3
  - @getmunin/agent-runtime@4.40.3
  - @getmunin/emails@4.40.3

## 4.40.2

### Patch Changes

- @getmunin/core@4.40.2
- @getmunin/db@4.40.2
- @getmunin/types@4.40.2
- @getmunin/mcp-toolkit@4.40.2
- @getmunin/agent-runtime@4.40.2
- @getmunin/emails@4.40.2

## 4.40.1

### Patch Changes

- 706d8c9: CodeQL cleanup: drop the `Math.random` session-id fallback in the chat widget (modern browsers always have `crypto.randomUUID`/`getRandomValues`), tighten the HTML-stripping regexes used by the web crawler and widget email fallback so nested/whitespaced `</script>` tags don't slip through, and rejection-sample in `makeId` to remove the modulo bias on the cryptographic random source.
- 09c75ea: `GET /v1/oauth/clients/:id` now returns `icon_url` as an absolute URL (e.g. `https://api.example.com/v1/oauth/clients/<id>/icon`) instead of a same-origin relative path. The consent page renders the icon via an `<img>` tag on the _web_ origin, so when the API and web are on different origins (any deployment where backend ≠ web, including the standard cloud `api.getmunin.com` / `app.getmunin.com` split), the browser was requesting the icon from the wrong origin and falling back to the placeholder square. The base URL is taken from `authorizationServerUrl()` — the same env (`NEXT_PUBLIC_AUTH_URL` / `NEXT_PUBLIC_MCP_URL`) that drives every other public OAuth URL — so single-process OSS deployments where backend and web share an origin still render correctly.
- Updated dependencies [706d8c9]
  - @getmunin/agent-runtime@4.40.1
  - @getmunin/db@4.40.1
  - @getmunin/core@4.40.1
  - @getmunin/mcp-toolkit@4.40.1
  - @getmunin/types@4.40.1
  - @getmunin/emails@4.40.1

## 4.40.0

### Minor Changes

- f8e82f2: OAuth consent page redesigned end-to-end. Three concrete changes:
  1. **Backend — enriched client lookup.** `GET /v1/oauth/clients/:id` now returns `{ client_id, name, uri, icon_url, redirect_uri_host, created_at }`. `name` falls back to a host-derived label when the client's DCR didn't include `client_name` (well-known hosts like `claude.ai`/`chatgpt.com`/`cursor.sh` get a branded label; anything else falls back to the bare host). `redirect_uri_host` is the host portion of the first registered redirect URI — the full URI stays off the wire.
  2. **Backend — favicon proxy.** New `GET /v1/oauth/clients/:id/icon` route. Server-side fetches `oauth_client.icon` if present, otherwise `https://<redirect_uri_host>/favicon.ico` using `safeFetch` (SSRF-guarded). Validates MIME (`image/*` only), caps response size, falls back to a generic SVG on any failure. Served from our origin with a 24h browser cache — keeps the user's IP off third-party hosts pre-authorization.
  3. **Frontend — SSR refactor + new layout.** The page is now an async server component (`apps/web/.../consent/page.tsx`) that fetches the enriched client info before render. The fixed CORS bug along the way: cookies are no longer sent on the lookup (closes the `Access-Control-Allow-Credentials` failure path that was leaving the page stuck on the raw `client_id`). New three-state machine (`new` / `granted` / `denied`) with intermediate result panes — instead of redirecting immediately on Authorize/Deny, the page shows a brief "Access granted/denied · Returning to claude.ai…" panel with spinner, then redirects. Layout matches the editorial design: serif headline that shifts copy per state, identity card with app icon, trust-timeline strip, grouped per-module permissions with `Read`/`Write` pills, reassurance block, and an actions footer.

  Also adds an `anonymous: true` opt-out on the `api()` helper for callers of `@PublicController` endpoints that shouldn't send the BetterAuth session cookie.

  i18n strings in `en.json` and `nb.json` updated to match the new copy; the keys are different from before (`title`, `lede`, `scopesLabel`, etc. reshaped — see the keys under `dashboard.oauthConsent`).

- 67c91c3: Add `resource_name` and `resource_logo_uri` to the OAuth Protected Resource Metadata at `/.well-known/oauth-protected-resource`. Lets MCP clients (Claude.ai connector cards, etc.) display "Munin" plus an icon instead of a generic globe when the resource endpoint serves JSON-only responses.
- 014b431: Add `analytics:read` and `analytics:write` to `SUPPORTED_SCOPES`. The analytics MCP tools (`analytics_create_tracker`, `analytics_list_trackers`, `analytics_top_subjects`, etc.) have been declaring those scopes in their `@McpTool` decorators since the module landed, but the OAuth supported-scopes registry never picked them up. That meant OAuth tokens could never carry the analytics scopes, so every external call (e.g. from a ChatGPT connector) hit _"Missing required scope: analytics:read"_ at the dispatch guard — even though the tools showed up in `tools/list`. Internal `buildAdminAgentActor` callers were unaffected because they use the `*` wildcard.

  `SELF_SERVICE_SCOPES` (delegated end-user tokens) is intentionally not changed — analytics is admin surface, in the same bucket as `cms:write` / `outreach:write` / etc. that end-user tokens never see.

### Patch Changes

- 547a97b: Drop the legacy `oauth_clients` (plural) table and its dormant FK column `tokens.oauth_client_id`.

  `oauth_clients` predates the BetterAuth OAuth provider plugin we adopted in migration 0017/0018. Since then the real OAuth client model has lived in `oauth_client` (singular) — that's the table the consent page reads from, the table DCR writes into, and the table FK'd by `oauth_access_token` / `oauth_refresh_token` / `oauth_consent`. The legacy `oauth_clients` was kept around because `tokens.oauth_client_id` had an FK pointing at it, but nothing has ever written either side: BetterAuth uses its own table, and `tokens.oauth_client_id` has only ever held NULL.

  Both `oauth_clients` and `tokens.oauth_client_id` were verified empty in dev and prod before the drop. The new migration `0037_drop_legacy_oauth_clients.sql` drops the FK, the column, the index, and the table; `src/sql/rls.sql` loses the matching RLS block; `schema.ts` loses the `oauthClients` export and the `oauthClientId` field on `tokens`.

  No application-level changes — nothing referenced the dropped column or table.

- e166c78: Align three MCP tool titles with their function names, so the display label tracks the operation the tool actually performs:
  - `cms_upload_asset_from_base64`: _"Upload small asset inline (base64)"_ → _"Upload asset from base64"_. Matches the `from_url` / `from_base64` taxonomy and stops the title from making a separate size claim from what the description already documents.
  - `outreach_propose_initial`: _"Propose an initial draft"_ → _"Propose initial"_. Drops the wording the function name doesn't carry.
  - `outreach_propose_reply`: _"Propose an reply draft"_ → _"Propose reply"_. Same cleanup; also fixes the _"an reply"_ grammar slip.

  No tool name / arguments / behavior changes.

- 8e4dee8: `tools/list` now intersects the caller's scopes with each tool's required `scopes`, in addition to the existing audience filter. Previously the list returned every audience-matched tool regardless of whether the caller actually held the scopes needed to invoke it — so a connector advertising `analytics:read` would happily list `analytics_*` tools to an OAuth caller whose token didn't carry that scope, and the model would only discover the mismatch by wasting a turn on a `"Missing required scope: ..."` error.

  After this change, `listTools` (and therefore the MCP `tools/list` response) only returns tools where every scope in `tool.meta.scopes` is held by the actor — including the existing `*` wildcard short-circuit, so internal `buildAdminAgentActor` callers are unaffected. Tools with `scopes: []` (like the feedback module) remain visible to everyone in the audience.

  `callTool` is unchanged — defense-in-depth scope check at dispatch time still fires if a caller invokes a hidden tool by name.

- Updated dependencies [547a97b]
- Updated dependencies [8e4dee8]
  - @getmunin/db@4.40.0
  - @getmunin/mcp-toolkit@4.40.0
  - @getmunin/core@4.40.0
  - @getmunin/agent-runtime@4.40.0
  - @getmunin/types@4.40.0
  - @getmunin/emails@4.40.0

## 4.39.0

### Minor Changes

- 1b757bc: CMS: drop `cms_upload_asset_from_file` (the `openai/fileParams`-based upload tool) and bring back the inline base64 path under a clearer name. The from-file tool didn't survive contact with ChatGPT's Apps SDK runtime — the `openai/fileParams` substitution only fires for files the user explicitly attached to the conversation, never for image-gen outputs that live in the sandbox's `/mnt/data`. ChatGPT's host clamps every such call client-side, so they never reach the server.

  The replacement is `cms_upload_asset_from_base64` (renamed from the previously-removed `cms_upload_asset_bytes`), with a tightened 100 KB decoded-size cap (down from 2 MB). The framing in the tool description is explicit about the use case: generated-in-conversation assets that need to land in the CMS without leaving the chat — compress to WebP/JPEG well under 100 KB first, then pass the bytes inline. Anything bigger should go through `cms_upload_asset_from_url`.

  Also reworded `cms_request_asset_upload`'s description to call out that it requires a client capable of issuing raw HTTP PUT/POST itself, with a forward pointer to the inline-base64 and from-URL tools for runtimes that don't have that primitive. This is a generic constraint, not a ChatGPT-specific carve-out.

  Service-side: the `uploadAssetFromFile` method is gone (had no other callers). `uploadAssetBytes` is renamed to `uploadAssetFromBase64` to match the new tool surface; the control-plane CMS drafts controller and the service tests are updated accordingly.

### Patch Changes

- @getmunin/core@4.39.0
- @getmunin/db@4.39.0
- @getmunin/types@4.39.0
- @getmunin/mcp-toolkit@4.39.0
- @getmunin/agent-runtime@4.39.0
- @getmunin/emails@4.39.0

## 4.38.0

### Minor Changes

- 0110a7e: MCP dispatch now records redacted `args` on every audit row — including the `denied`, `invalid_input`, `rate_limited`, and thrown-handler paths that previously dropped the args. The success path is unchanged. The `invalid_input` row also now carries the Zod error message in its `error` column instead of just the literal string `"invalid_input"`. Caller-controlled args on `unknown_tool` are still dropped (no schema available to redact against).

  A new optional `captureException` hook on `createMcpServer` / `openInProcessMcpClient` receives any error thrown by a tool handler, along with the tool name, actor identity (type / id / orgId), and redacted args. `mcp-toolkit` remains observability-vendor agnostic.

  `@getmunin/backend-core` exposes the wiring: a new `ErrorReporterModule` registers a `NoopErrorReporter` against the `ERROR_REPORTER` injection token. `McpController` injects it and forwards thrown handler errors. Hosts that want Sentry (or any other reporter) replace the provider for `ERROR_REPORTER` with their own `ErrorReporter` subclass — `apps/backend` does this with a `SentryErrorReporter` that uses `Sentry.withScope` to attach the tool / actor / args context.

  The `cms_upload_asset_from_url` / `cms_upload_asset_from_file` error path now walks the `Error.cause` chain when an outbound fetch fails, so the surfaced message includes the underlying error code (e.g. `ENOTFOUND`, `ECONNRESET`, `CERT_HAS_EXPIRED`) instead of undici's opaque `"fetch failed"`. The unwrapping helper lives in `@getmunin/core` as `describeError(err, maxDepth?)` so other callers of `safeFetch` (and anywhere else cause-chain visibility matters) can reuse it.

  `describeError` also replaces three sites that previously surfaced only `err.message`: the webhook delivery worker (`webhook_deliveries.error` — visible to customers via `webhooks_list_deliveries`), `@getmunin/agent-host`'s models fetcher, and `@getmunin/agent-runtime`'s web crawler. Each of those had its own local `describe(err)` helper that did the inferior version.

### Patch Changes

- Updated dependencies [0110a7e]
  - @getmunin/mcp-toolkit@4.38.0
  - @getmunin/core@4.38.0
  - @getmunin/agent-runtime@4.38.0
  - @getmunin/db@4.38.0
  - @getmunin/types@4.38.0
  - @getmunin/emails@4.38.0

## 4.37.0

### Minor Changes

- bb39ece: Replace `cms_upload_asset_bytes` with `cms_upload_asset_from_file`, a ChatGPT-native upload path.

  The base64-bytes tool didn't work for any realistic image from ChatGPT workspace agents — JSON-encoded base64 blew past the tool-call token budget around 2–3 MB. The new tool declares `_meta["openai/fileParams"]: ["file"]` so ChatGPT hands the server a short-lived signed download URL for a file already in the conversation; the backend fetches it through the existing `safeFetch` + SSRF + 50 MB cap path. Accepts `image/*`, `video/*`, `audio/*`, and `application/pdf`; SVG rejected.

  The `uploadAssetBytes` service method is kept (the dashboard's `/v1/cms/drafts/:id/assets` REST endpoint still uses it); only the MCP tool was removed.

  Also: `@McpTool` now accepts an optional `_meta` bag that flows through to `tools/list` entries, so any module can attach OpenAI Apps-SDK metadata (or future MCP extensions) without changing the toolkit.

- 8e88ac1: Export `RateLimitService`, `RateLimitExceededError`, and the `Bucket` type
  from the public surface so downstream backends (notably the cloud
  `QuotasService` override) can record into `rate_limit_counters` directly.

### Patch Changes

- Updated dependencies [bb39ece]
  - @getmunin/mcp-toolkit@4.37.0
  - @getmunin/core@4.37.0
  - @getmunin/db@4.37.0
  - @getmunin/types@4.37.0
  - @getmunin/agent-runtime@4.37.0
  - @getmunin/emails@4.37.0

## 4.36.0

### Minor Changes

- 15796b9: Move MCP burst protection from `rate_limit_counters` to an in-memory token bucket per replica. `McpBurstGuard` enforces `MUNIN_MCP_BURST_PER_MIN` (default 60) per `(org_id || ip)` within a rolling minute window, throwing 429 on overflow. `RateLimitService.consume()` no longer bumps a `mcp_calls_minute` bucket; that bucket and its check are removed, along with `OrgLimits.perMinute` and the per-minute view in `usage()`. The daily cap is unchanged.

  Trade-off: multi-replica fleets no longer enforce a fleet-global per-minute cap — each pod independently allows up to `MUNIN_MCP_BURST_PER_MIN`. Adequate for runaway-agent protection (abusers don't load-balance themselves) and eliminates ~1440 rows/day/org of accumulating minute-bucket data.

  Breaking shape change: `/v1/usage` no longer returns a `minute` field. Dashboard and any consumer scripts that read it need to drop that key.

- de1b520: Strip SaaS-flavored code from `@getmunin/backend-core`'s quotas surface. The OSS module is now an abstract `QuotasService` (`assertCanAdd`, `recordCall`) plus a `DefaultQuotasService` that no-ops both. All tier numbers, the `MUNIN_QUOTAS_ENABLED` switch, the `FREE_TIER_QUOTAS` map, the `TABLE_FOR` row-count helpers, and the `cap` / `count` abstract methods are gone — those belong to whoever runs the SaaS, not to the OSS library.

  Concretely:
  - `QuotaCallKind` type removed (was `'mcp_tool' | 'api_request'` — cloud billing vocabulary). `recordCall(kind, key?)` now takes `kind: string`.
  - `cap()` and `count()` removed from the abstract — only `CloudQuotasService` used them, and it still has them as concrete methods on the subclass.
  - `DefaultQuotasService.assertCanAdd` is a no-op (previously executed row counts when `MUNIN_QUOTAS_ENABLED=true`).
  - `MUNIN_QUOTAS_ENABLED` env var no longer read; removed from `.env.example`.

  Coordinated cloud change: `@munin-cloud/quotas` must replace `import type { QuotaCallKind } from '@getmunin/backend-core'` with its existing local `CallKind` union from `@munin-cloud/plans` (or just `string`), and delete the now-pointless `_CallKindMatchesBackend` compile-time assertion. The existing `CloudQuotasService` row-count and tier logic continues to apply unchanged — it's just no longer a partial duplicate of code that was shipping in OSS.

### Patch Changes

- c3feb08: Move the `/v1/usage/summary` apiCalls tile off `audit_log` onto a dedicated `api_calls_day` bucket in `rate_limit_counters`. The `AuditInterceptor` now calls `RateLimitService.record('api_calls_day')` for any non-MCP HTTP request from a non-user actor (mirrors the previous query's filters: skips `HEAD`/`OPTIONS`, `/mcp*`, dashboard browser sessions, and the same chatty polling GETs that audit already skips). The tile is now independent of `audit_log` retention, so month-over-month no longer degrades as old audit rows are pruned. No backfill — existing apiCalls history stays in `audit_log` until it ages out; the tile will show partial data for ~1 month after deploy and recover naturally.
- 584420d: Refactor `RateLimitService` to a bucket-registry shape: granularity is intrinsic to the bucket (`mcp_calls_minute` → minute window, `mcp_calls_day` → day window), and a new `record(bucket)` primitive performs the upsert and returns the post-bump count without checking limits. `consume()` is unchanged externally but is now a thin recipe over `record` + an inline threshold check — splitting "bump a counter" from "enforce a quota" so future buckets (e.g. metrics-only counters) don't have to choose between borrowing `consume()` and reimplementing the upsert. No behavior change: bucket strings, table layout, error shape, and `usage()` output are identical.
- c10c12e: Unify call-quota and rate-limit storage on a single table (`rate_limit_counters`) and fix a dead-code interceptor bug. `CallQuotaInterceptor` was registered as a global `APP_INTERCEPTOR`, which placed it outside the `TenancyInterceptor`'s context store — its `getCurrentContext()` check always threw and the underlying `QuotasService.recordCall` was never invoked in production. The cloud `api_request` quota was therefore not enforced at all.

  The `'api_request'` bump now lives in `AuditInterceptor` (which runs inside tenancy), so cloud's `recordCall` impl actually fires. The bucket registry in `RateLimitService` gains a `'month'` granularity and two month buckets (`api_calls_month`, `mcp_calls_month`) so the cloud `QuotasService` override can switch to `rate_limit_counters` and the OSS `org_call_counters` table can be retired in the matching cloud PR. `CallQuotaInterceptor` and the related export are removed; cloud must drop its `APP_INTERCEPTOR` registration in the coordinated cloud release.
  - @getmunin/core@4.36.0
  - @getmunin/db@4.36.0
  - @getmunin/types@4.36.0
  - @getmunin/mcp-toolkit@4.36.0
  - @getmunin/agent-runtime@4.36.0
  - @getmunin/emails@4.36.0

## 4.35.0

### Minor Changes

- 73320e2: Add a drop-in tracker script for arbitrary web pages — same ergonomics as the chat widget. `analytics_create_tracker` mints a public `mn_track_*` API key, then a single `<script async src=".../v1/a/tracker.js" data-key="mn_track_…">` tag auto-fires page views, tracks dwell on `pagehide`, and exposes `window.mn.track(subjectId, attrs)` for SPA route changes. Events land in `analytics_view_events` with `source='tracker'`. Tracker keys are write-only and org-scoped — safe to embed in browsers.

  Also adds three admin read tools: `analytics_top_subjects` (most-viewed pages/entries), `analytics_subject_engagement` (views/dwell/depth for one subject), `analytics_zero_result_searches` (queries readers asked that returned nothing — the best "what to write next" signal). The `cms/review-stale-entries` skill now consults `analytics_subject_engagement` to judge refresh-vs-archive instead of relying on inbound references alone; a new `skill://analytics/track-website-traffic` walks operators through the full setup.

### Patch Changes

- b502fe6: Validate analytics ingest payloads with Zod at the controller boundary. The pixel `@Query` params (`/v1/a/t/:key.gif`) and both beacon bodies (`/v1/a/t`, `/v1/a/v`) now run through `safeParse` schemas and reject any non-string field early instead of relying on hand-rolled `typeof` guards downstream. Closes the CodeQL "Type confusion through parameter tampering" alert raised on PR #360 and applies the same hardening to the matching beacon route. Matches the existing repo convention (see `api-keys.controller.ts`); no behavior change for valid clients.
- Updated dependencies [73320e2]
  - @getmunin/core@4.35.0
  - @getmunin/db@4.35.0
  - @getmunin/agent-runtime@4.35.0
  - @getmunin/mcp-toolkit@4.35.0
  - @getmunin/types@4.35.0
  - @getmunin/emails@4.35.0

## 4.34.0

### Minor Changes

- 290472e: Add an `analytics` module that records page-view and search events for any consumer surface. Two ingress paths: a 1×1 GIF pixel at `GET /v1/a/v/:token.gif` and a JSON beacon at `POST /v1/a/v`. Both anonymous, throttled, bot-UA filtered, and gated by an HMAC-signed view token bound to `(orgId, subjectType, subjectId)` so callers can't spoof arbitrary subjects. Events land in two new polymorphic tables (`analytics_view_events`, `analytics_search_events`) keyed by `subject_type` (`'cms_entry'` today, `'landing'`/`'dashboard_route'`/… later) — no per-consumer schema churn.

  CMS delivery wires in as the first consumer: every entry and list item from `/v1/cms/{orgId}/...` now ships with a `_tracking: { pixelUrl, beaconUrl }` block (suppressible via `?tracking=0`), and the public `/search` endpoint logs every query plus its `result_count` for "what to write next" analysis (zero-result queries are indexed for fast lookup).

  Also: the email open pixel and the new CMS tracking URLs both now build off `MUNIN_API_URL` via a new `readApiBaseUrl()` helper, fixing a latent bug where pixels were minted against the MCP host on split-host deployments (`api.*` vs `mcp.*` subdomains). The unused `readPublicBaseUrl()` shim is removed, and `MUNIN_API_URL` is documented in `.env.example` under the Backend section.

### Patch Changes

- Updated dependencies [290472e]
- Updated dependencies [8d25fee]
  - @getmunin/core@4.34.0
  - @getmunin/db@4.34.0
  - @getmunin/agent-runtime@4.34.0
  - @getmunin/mcp-toolkit@4.34.0
  - @getmunin/types@4.34.0
  - @getmunin/emails@4.34.0

## 4.33.0

### Minor Changes

- 9042f0e: Schema-driven CMS draft drawer + safeFetch streaming fix.

  **`@getmunin/core` — `safeFetch` body-stream lifecycle fix.** The undici agent was closed in a `finally` block as soon as `safeFetch` returned, so any response body larger than the initial socket receive buffer got cut off mid-stream and the body reader hung until the caller's `AbortSignal.timeout` fired. `safeFetch` now hands the agent's lifetime over to the response body via a `ReadableStream` wrapper that closes the agent on stream end, error, or cancel; small bodies and redirect/error paths still close immediately. New regression test exercises a 2 MB payload flushed in two halves with a 50 ms gap so this class of bug can't sneak back in. As part of the cleanup the same module dropped two silent `catch (() => {})` swallows in favour of `console.warn`, and the redirect/agent-cleanup logic was DRYed up.

  **`@getmunin/backend-core` — CMS draft + asset endpoints.**
  - `GET` and `PATCH /v1/cms-drafts/:id` now return `CmsDraftDetailDto extends EntryDto { fields: FieldDef[] }` so the dashboard always has the collection schema in hand.
  - New `POST /v1/cms-drafts/:id/assets` uploads an asset (`{ name, mime, base64Body, altText? }` JSON) and returns the `AssetDto`. It does not touch the entry — the dashboard stages the new asset locally and commits it on Save.
  - `CmsService.updateEntry` now runs `expandAssetsInDtos` before returning, so the PATCH response carries fully-expanded asset objects (previously the bare id string).
  - `CmsService.listDraftEntries` derives a fallback `title` (and exposes `titleFieldName`) via `title → name → headline → subject → first required text field → slug`, so collections without a hardcoded `title` field still surface a sensible header.
  - `validateEntryData` treats `""` / `[]` as "not present" for required-field purposes — previously a required text field with empty string passed validation.
  - `CmsInvalidError` carries structured `fieldErrors`, and the controller surfaces them as `{ message, fieldErrors: [{ field, message }] }` on 400 responses so the dashboard can highlight the offending field instead of dropping a toast.
  - `cms_create_collection` / `cms_update_collection` MCP descriptions now spell out that `fields` is an **ordered** array — order = render order in editor and public surfaces — and that `cms_update_collection` REPLACES the existing array.

  **`@getmunin/dashboard-pages` — schema-driven CMS draft drawer.**
  - Replaced the body-only editor with a per-field editor driven by `detail.fields`. Editors per type: `text` → input, `markdown` / `rich_text` → textarea (markdown is multi-row), `integer` / `number` → number input, `boolean` → checkbox, `select` → dropdown of `options.choices`, `date` / `datetime` → matching inputs, `asset` → drop-zone with click-to-pick, drag-and-drop, in-place replace, and uploading state.
  - Read-mode renders each field in a consistent `ValueBox` (matches body's existing border treatment); markdown via `ReactMarkdown`; assets as a 16:9 figure. Empty optional fields are hidden in read mode; the field whose name matches `titleFieldName` is also hidden (drawer header already shows it).
  - Save sends only the diffed fields as a single `PATCH /v1/cms-drafts/:id` with `{ data: ... }`. Asset fields serialize back to their id string.
  - Backend `fieldErrors` surface inline: red label + destructive border + `aria-invalid` + a `role="alert"` message under each editor (no more "validation failed: x" toast).
  - Asset drop-zone now reveals its "Replace cover image" label on hover with a paper-tinted overlay, instead of always overlaying text on the image.
  - Drawer header close button gets `shrink-0 whitespace-nowrap` so "close ×" stays inline next to long wrapping titles.
  - Inbox drawer reads its queue item from the live queue (by id) instead of holding a snapshot, so post-save header refreshes are visible.
  - New `ApiError.fieldErrors` carries structured field errors through the fetch helper. Unused i18n keys (`cmsBody`, `cmsBodyPlaceholder`, `cmsCoverImage`, `cmsCoverEmpty`) removed.

### Patch Changes

- Updated dependencies [9042f0e]
  - @getmunin/core@4.33.0
  - @getmunin/agent-runtime@4.33.0
  - @getmunin/mcp-toolkit@4.33.0
  - @getmunin/db@4.33.0
  - @getmunin/types@4.33.0
  - @getmunin/emails@4.33.0

## 4.32.0

### Minor Changes

- bd8cd79: Surface CMS draft entries in the dashboard approval queue. Adds `CmsService.listDraftEntries` + `archiveEntry`, a new `/v1/cms/drafts/*` control endpoint family for approve/schedule/dismiss/patch, and a dedicated CMS drawer with metadata grid, cover-image preview, inline body editor, and a schedule popover. The shared `QueueDrawer` is also split into per-kind files (`queue-drawers/{kb,crm,outreach,feedback,cms}.tsx`) backed by a small dispatcher so adding the next kind is a new file rather than another branch.
- 03d62af: Webhook management is now available to AI agents via MCP. Adds seven `webhooks_*` tools (`list`, `create`, `update`, `delete`, `rotate_secret`, `list_deliveries`, `list_event_types`) backed by a new `WebhooksService` that the existing REST controller at `/v1/webhooks` also delegates to. The controller gains `POST :id/rotate-secret`, `GET :id/deliveries`, and `GET event-types` endpoints. Tools follow the system-alerts convention (`audiences: ['admin']`, `scopes: []`) — no new OAuth scopes were introduced.

  Adds `cms_upload_asset_from_url`: server-side fetches an HTTPS asset and stores it as a CMS asset in one call. Bypasses the presigned-PUT + base64 round-trips that some agent sandboxes (e.g. ChatGPT/Claude workspaces) cannot complete. Guarded by `safeFetch` (SSRF, redirect cap, 15s timeout), a 50 MB streamed size cap (Content-Length is not trusted), and a MIME allowlist (`image/*`, `video/*`, `audio/*`, `application/pdf`; SVG remains rejected). The original URL is recorded in `metadata.sourceUrl`.

  Consolidates webhook event-type strings in `@getmunin/types`: new exports `CMS_EVENT_TYPES`, `CRM_EVENT_TYPES`, `KB_EVENT_TYPES`, `CONVERSATION_EVENT_TYPES`, `OUTREACH_EVENT_TYPES`, `SYSTEM_EVENT_TYPES`, `EVENT_TYPES_BY_MODULE`, `KNOWN_EVENT_TYPES`, and `isKnownEventType`. The dispatcher's `emit({ type })` still accepts arbitrary strings; the catalog is the source of truth for `webhooks_list_event_types` and is available for typed consumers going forward.

  Realtime gateway now sends `{ type: 'read_ack', conversationId, messageIds }` to the originating socket after a `read` frame's `conv_message_reads` INSERT commits. All existing WebSocket consumers (chat-widget, dashboard, agent-runtime) silently ignore unknown frame types, so this is additive. The widget integration test for `conv_message_reads` waits for the ack instead of `setTimeout(200)`, eliminating a CI flake.

### Patch Changes

- Updated dependencies [f6cb178]
- Updated dependencies [211f215]
- Updated dependencies [03d62af]
  - @getmunin/core@4.32.0
  - @getmunin/types@4.32.0
  - @getmunin/agent-runtime@4.32.0
  - @getmunin/mcp-toolkit@4.32.0
  - @getmunin/db@4.32.0
  - @getmunin/emails@4.32.0

## 4.31.0

### Minor Changes

- 8b270d4: Trim audit-log write volume and add retention. The `AuditInterceptor` now skips chatty polling GETs (`/agent-health`, `/agent-config`, `/widget/messages`, `/widget/conversations`, `/inbox`, `/usage/summary`, `/system/alerts` — under both `/v1` and `/api/v1`); non-GET requests on the same paths are still audited. The in-process agent runner no longer records `runner:claimCuratorJobs` ticks. A new `AuditRetentionService` prunes `audit_log` rows daily; window is configurable via `MUNIN_AUDIT_RETENTION_DAYS` (default `30`, set to `off` or `0` to disable) and `MUNIN_AUDIT_RETENTION_CRON` (default `0 3 * * *`).

### Patch Changes

- @getmunin/core@4.31.0
- @getmunin/db@4.31.0
- @getmunin/types@4.31.0
- @getmunin/mcp-toolkit@4.31.0
- @getmunin/agent-runtime@4.31.0
- @getmunin/emails@4.31.0

## 4.30.0

### Patch Changes

- @getmunin/core@4.30.0
- @getmunin/db@4.30.0
- @getmunin/types@4.30.0
- @getmunin/mcp-toolkit@4.30.0
- @getmunin/agent-runtime@4.30.0
- @getmunin/emails@4.30.0

## 4.29.2

### Patch Changes

- @getmunin/core@4.29.2
- @getmunin/db@4.29.2
- @getmunin/types@4.29.2
- @getmunin/mcp-toolkit@4.29.2
- @getmunin/agent-runtime@4.29.2

## 4.29.1

### Patch Changes

- 84b988d: KB and CMS vector search now cast the query embedding to match the deployed column type. The hard-coded `::vector` cast in `kb.search.ts` and `cms.search.ts` bypassed the HNSW index when the column was switched to `halfvec` (required for embeddings above 2000 dimensions, since pgvector's `vector` type caps HNSW indexing at 2000). Queries fell back to sequential scans of every chunk in the org. A new `embeddingColumnType()` helper in `@getmunin/core` reads `MUNIN_EMBEDDING_COLUMN_TYPE` (defaulting to `vector`), and the search SQL uses it via `sql.raw` to keep the index in play. Set `MUNIN_EMBEDDING_COLUMN_TYPE=halfvec` on deployments where the column was migrated to `halfvec`.
- 84b988d: `TenancyInterceptor` and `AuditInterceptor` are now idempotent across nested invocations. Previously, if either was registered both globally (via `APP_INTERCEPTOR`) and per-controller (via `@UseInterceptors`) — as can happen when a downstream backend composes the OSS module — every authenticated request would open a second `db.transaction` and write a duplicate audit row. The second transaction acquired a separate pool connection that sat in `BEGIN` for the lifetime of the request, capping useful concurrency well below the configured pool size. The guards short-circuit on a second pass: `TenancyInterceptor` skips when `RequestContextStore.getStore()` is already populated; `AuditInterceptor` skips when the request was already audited.
- Updated dependencies [84b988d]
  - @getmunin/core@4.29.1
  - @getmunin/agent-runtime@4.29.1
  - @getmunin/mcp-toolkit@4.29.1
  - @getmunin/db@4.29.1
  - @getmunin/types@4.29.1

## 4.29.0

### Minor Changes

- bc0d601: Introduces `org_alerts`, a first-class operational alerts surface (new `system_alerts_*` MCP tools, `GET /v1/system/alerts`, `org_alert.opened|resolved|acknowledged` realtime events). LLM-provider and channel-inbound failure paths now write to alerts instead of dedicated `last_error` columns on `agent_health` / `conv_inbound_state`, which are dropped. The dashboard banner reads from the alerts feed and renders per-source CTAs.

  Auto-deactivates an inbound poll channel after 5 consecutive failures: `conv_channels.active` flips to `false` (so the worker stops hammering broken credentials), the existing alert metadata records `deactivatedAt` + `attemptCount`, and the channels settings page renders an `ACTIVATE` button. `POST /v1/conversations/channels/:id/activate` re-enables the channel and resolves the alert.

  Also fixes an `imapflow` crash loop in the email adapter: a late TLS socket error after `tick()` returned was emitted with no listener attached, terminating the Node process. The adapter now attaches an `error` listener at construction and tears down the client on `connect()` failure.

### Patch Changes

- Updated dependencies [bc0d601]
  - @getmunin/db@4.29.0
  - @getmunin/core@4.29.0
  - @getmunin/agent-runtime@4.29.0
  - @getmunin/mcp-toolkit@4.29.0
  - @getmunin/types@4.29.0

## 4.28.0

### Minor Changes

- 7436b8c: Add `cms_upload_asset_bytes` MCP tool: agentic clients can now upload small assets (≤2 MB after base64 decode) in a single call, without the `cms_request_asset_upload` → out-of-band S3 PUT → `cms_complete_asset_upload` round-trip. The new tool decodes server-side, writes the bytes through the storage abstraction, and persists the row already marked `uploaded: true`. SVG is rejected on the same grounds as the request/complete path. For larger files the existing two-step flow remains the right shape.

  To support this, `S3CompatibleStorage` now implements `writeDirect` using a SigV4 `PUT` with full-payload `x-amz-content-sha256` hashing (compatible with strict S3 implementations). The Nest JSON body limit moves from the Express default (~100 kB) to 4 MB to accommodate base64-inflated payloads.

### Patch Changes

- 4e09934: `POST /v1/conversations/channels/email` now returns a `400` with the underlying reason when an SMTP or IMAP host fails the SSRF guard, instead of an opaque `500`. The dashboard's generic error renderer surfaces the message verbatim, so a typo like `imag.gmail.com` now reads as `SMTP: dns lookup failed for imag.gmail.com: getaddrinfo ENOTFOUND imag.gmail.com` rather than "Munin couldn't reach the server".

  Only `SsrfBlockedError`s thrown during the inbound/outbound host validation are remapped; all other failures stay as-is.

- Updated dependencies [7436b8c]
- Updated dependencies [47e5b30]
- Updated dependencies [025b064]
  - @getmunin/core@4.28.0
  - @getmunin/emails@4.23.6
  - @getmunin/agent-runtime@4.28.0
  - @getmunin/mcp-toolkit@4.28.0
  - @getmunin/db@4.28.0
  - @getmunin/types@4.28.0

## 4.27.1

### Patch Changes

- @getmunin/core@4.27.1
- @getmunin/db@4.27.1
- @getmunin/types@4.27.1
- @getmunin/mcp-toolkit@4.27.1
- @getmunin/agent-runtime@4.27.1

## 4.27.0

### Minor Changes

- ee1098c: `cms_update_entry` and `crm_update_contact` now do partial updates on their jsonb payloads. Previously you had to send every field on `cms_update_entry.data` (or every key on `crm_update_contact.patch.customFields`) even if you only wanted to change one — and for CMS the validator then re-ran against the full payload, so omitted required fields blew up the call.

  Both tools now shallow-merge the incoming patch into the existing payload: keys you send replace the corresponding keys, keys you omit are preserved, and `key: null` clears a single key. CMS still re-validates the merged result against the collection schema, regenerates search_text + embedding, and rewires references.

  No behavior change for callers that were already sending the full payload. The "wipe everything" case (set the whole bag to a new object) is rare in practice — if you need it, send the new payload plus explicit `null`s for the keys you want gone.

- 6c585ba: Localize the AI-down greet and handover fallback messages to the visitor's widget locale across all 13 widget-supported locales (en, nb, da, sv, fi, is, de, fr, es, it, pt, nl, pl). Previously a Norwegian visitor whose widget was in `nb` still saw English fallback copy when the LLM provider was unreachable.

  The chat widget now sends its picked locale on every conv-create / message-ingest request. The backend stashes it in `end_users.metadata.locale` (no schema migration — the column was already jsonb). `ConversationDetail.endUserLocale` exposes the value to the agent runtime, which looks up the localized string from a new `fallback-messages` module. Unknown locales and other channels (email, SMS, voice) fall back to English at lookup time.

  Greet copy mirrors the widget's existing `defaultGreeting` tone per locale (e.g. `nb: "Hei. Hva kan vi hjelpe deg med?"`); handover copy is a fresh translation matching each locale's existing widget tone.

### Patch Changes

- 489b65c: **Security**: encrypt social-provider tokens at rest (`accounts.accessToken`,
  `refreshToken`, `idToken`).

  Audit of finding #5 (sensitive auth material plaintext at rest):

  | Column                                      | Status                                                                                                            |
  | ------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
  | `accounts.password`                         | ✅ Already hashed (scrypt) by BetterAuth.                                                                         |
  | `accounts.accessToken/refreshToken/idToken` | ❌ **Plaintext by default.** Fixed.                                                                               |
  | `jwks.privateKey`                           | ✅ Encrypted (BetterAuth's jwt plugin wraps with `symmetricEncrypt` unless `disablePrivateKeyEncryption` is set). |
  | `oauthClient.clientSecret`                  | ✅ Hashed (SHA-256) by `@better-auth/oauth-provider`'s `storeClientSecret` (default `'hashed'`).                  |
  | `oauthRefreshToken.token`                   | ✅ Hashed (SHA-256) by `storeToken`.                                                                              |
  | `oauthAccessToken.token`                    | ✅ Hashed (SHA-256). Matches our `credentials.ts` lookup hash.                                                    |

  Only `accounts.*Token` columns were actually plaintext. Set
  `account.encryptOAuthTokens: true` in the BetterAuth factory — provider tokens
  are now `symmetricEncrypt`-wrapped with the existing `secret`. Decryption
  happens transparently on read.

  The remaining columns the auditor flagged were already protected at the
  application layer despite their `text` shape in the Drizzle schema.

  **Existing rows**: any social-provider tokens already in `accounts` from
  previous logins remain plaintext until that row is rewritten. BetterAuth's
  `decryptOAuthToken` helper detects "looks-encrypted" tokens and only attempts
  decryption when the format matches, so existing plaintext tokens keep working
  on read. New tokens (refresh on next sign-in) land encrypted.

- 2605e0f: **Security (critical)**: prevent OAuth bearer tokens from acting as control-plane credentials.

  Before this patch, an OAuth access token with any non-empty scope set — even one
  containing only `openid` — resolved to a `user` actor whose `ControlPlaneGuard`
  branch (`actor.type === 'user' → return true`) admitted it without checking the
  token's audience or scopes. Combined with `deriveAudiencesFromScopes` defaulting
  to the `admin` audience for any scope-bearing token, every issued OAuth token
  was effectively a full org-admin key for the dashboard's `/v1/*` REST surface
  (conversations, inbox, activity, curator jobs, CRM, CMS, …).

  Three changes:
  - `deriveAudiencesFromScopes` no longer falls back to `admin` when no `mcp:*`
    scope is present. `admin` requires `mcp:admin`, `self_service` requires
    `mcp:self_service`.
  - `ControlPlaneGuard` rejects `user` actors whose credential carries an MCP
    resource `audience` (i.e. was issued via OAuth). Session-cookie users — whose
    credentials never set `audience` — still pass.
  - `AuthGuard` enforces audience binding on every route, not just `/mcp`. A
    bearer minted for the MCP resource cannot be presented to `/v1/*`.

- 524a812: **Security**: harden chat-widget rate limiting and origin enforcement.
  - **Throttler key**: drop caller-controlled `sessionId` from the tracker key.
    The widget previously bucketed by `ip|channelId|sessionId`, so an embed
    that rotated session IDs through the same IP could open unbounded
    conversations. The key is now `apiKeyId|channelId|ip` — independent of
    session and indexed by the resolved widget credential.
  - **Trusted IP**: the guard now reads `req.ip` (which honours Express's
    `trust proxy` setting) instead of parsing `x-forwarded-for` directly. New
    `MUNIN_TRUST_PROXY` env (forwarded to `app.set('trust proxy', …)`) lets
    deployments behind a load balancer / CDN trust their proxy hop and have
    `req.ip` reflect the real client. Left unset, Express trusts no proxy
    and `req.ip` is the socket address — so an unproxied app no longer
    honours a spoofed XFF.
  - **Origin allowlist (opt-in strict mode)**: `enforceOriginAllowlist` keeps
    the dev-friendly default (empty allowlist allows any origin) but now
    rejects when `MUNIN_WIDGET_REQUIRE_ALLOWLIST=1` is set. Production
    deployments should set it.

- Updated dependencies [97bfdb8]
- Updated dependencies [2605e0f]
- Updated dependencies [24905e6]
- Updated dependencies [6c585ba]
- Updated dependencies [b46a41c]
  - @getmunin/core@4.27.0
  - @getmunin/db@4.27.0
  - @getmunin/agent-runtime@4.27.0
  - @getmunin/mcp-toolkit@4.27.0
  - @getmunin/types@4.27.0

## 4.26.0

### Patch Changes

- @getmunin/core@4.26.0
- @getmunin/db@4.26.0
- @getmunin/types@4.26.0
- @getmunin/mcp-toolkit@4.26.0
- @getmunin/agent-runtime@4.26.0

## 4.25.0

### Minor Changes

- 33b6613: feat(cms): expand asset fields inline on read paths. The public delivery API (`/v1/cms/:org/:collection[/:slug]`), admin `cms_get_entry` / `cms_list_entries`, and `cms_search` previously returned bare asset ids (e.g. `"cma_xyz"`) for `type: 'asset'` and `array<asset>` fields, leaving external renderers no way to derive a URL. Reads now replace those ids with `{ id, publicUrl, altText, mime, sizeBytes }` via a single batched, org-scoped `cms_assets` lookup per response. Pending (`uploaded=false`) and unknown ids surface as `null` so renderers can treat them as missing rather than render a broken id. Write paths (`cms_create_entry` / `cms_update_entry` / publish / restore) intentionally stay raw so agent round-trips remain clean.

  Also: new CMS uploads are now keyed under `cms/{orgId}/...` instead of `{orgId}/...` so bucket policies can scope `s3:GetObject` to `cms/*` and the same bucket can later hold non-public objects without exposing them. Existing rows keep working — `publicUrl` is stored absolute, so old keys are unaffected.

### Patch Changes

- 7ddf932: **Security**: address four audit findings.
  - **High**: gate every sensitive control-plane endpoint on owner/admin role (webhooks, conversation channels, agent-config, org/assistant PATCH, etc.). Previously any signed-in member could rotate widget keys, change LLM provider credentials, or create event-exfiltrating webhooks.
  - **High**: agent provider URLs (`providerBaseUrl`) now route through `safeFetch` (blocks private/loopback/link-local hosts) and reject `http://` unless `MUNIN_SSRF_ALLOW_PRIVATE` is set. Closes the SSRF + credential-exfil path that let a misconfigured base URL leak the provider API key.
  - **High**: add RLS policy on `conv_widget_email_fallbacks` (the ledger had `org_id` but no policy). Plus a meta-test in `rls.test.ts` that fails when any `org_id`-bearing table is missing RLS.
  - **Medium**: expand role-coverage integration tests to cover the newly-gated endpoints (webhooks, conv channels, org/assistant PATCH).

  **Ergonomics**: introduce `@RequireRole(...)` / `@RequireActorType(...)` decorators + a single `RoleGuard` to replace inline `assertOwnerOrAdmin(...)` calls scattered across ~13 controllers. Conditional / body-dependent checks (`members:patch`) stay inline.

- Updated dependencies [7ddf932]
  - @getmunin/agent-runtime@4.25.0
  - @getmunin/db@4.25.0
  - @getmunin/core@4.25.0
  - @getmunin/mcp-toolkit@4.25.0
  - @getmunin/types@4.25.0

## 4.24.3

### Patch Changes

- 622745a: fix(mcp): allow OAuth-authorized callers (`actor.type === 'user'`) to reach admin tools. The audience-derivation gate added in #289 required `actor.type === 'admin_agent'`, which excluded the OAuth bearer-token flow used by claude.ai-style MCP connectors and collapsed every admin tool to `self_service`. Replace the actor-type equality check with an allowlist (`'admin_agent'` + `'user'`) so the defense-in-depth against `widget_agent` / `end_user_agent` / `partner` / `system` actors with a forged admin audience stays in place while OAuth users get the admin surface their granted scopes already entitle them to.
  - @getmunin/core@4.24.3
  - @getmunin/db@4.24.3
  - @getmunin/types@4.24.3
  - @getmunin/mcp-toolkit@4.24.3
  - @getmunin/agent-runtime@4.24.3

## 4.24.2

### Patch Changes

- b8da5b6: Fix accidentally protected public endpoints in cloud builds. Cloud
  registers AuthGuard globally via `APP_GUARD`, so any controller without
  `@AllowAnonymous()` gets a 401 — that left `/v1/cms/...` delivery,
  provider webhooks (`POST /v1/conversations/channels/:id/webhook`),
  health probes (`/healthz`, `/readyz`, `/version`), and signed-URL
  uploads (`/static/assets/upload`) accidentally auth-gated.

  Adds a `@PublicController(path, { throttle? })` helper that bundles
  `@Controller` + `@AllowAnonymous` (and optionally `ThrottlerGuard`)
  so the "public" intent is a single greppable declaration.
  - @getmunin/core@4.24.2
  - @getmunin/db@4.24.2
  - @getmunin/types@4.24.2
  - @getmunin/mcp-toolkit@4.24.2
  - @getmunin/agent-runtime@4.24.2

## 4.24.1

### Patch Changes

- Updated dependencies [f96c899]
  - @getmunin/db@4.24.1
  - @getmunin/core@4.24.1
  - @getmunin/agent-runtime@4.24.1
  - @getmunin/mcp-toolkit@4.24.1
  - @getmunin/types@4.24.1

## 4.24.0

### Minor Changes

- e095d61: Forward BetterAuth log errors to Sentry.

  `createMuninAuthCore` now accepts a `logger` option (passthrough to BetterAuth). The OSS `apps/backend` wires it up with `sentryForwardingLogger(Sentry.captureException)`, which captures every `level === 'error'` log entry — including the background-task failures BetterAuth catches internally (e.g. SMTP errors during `sendResetPassword`).

  Without this, BetterAuth's `try { … } catch (err) { logger.error('Failed to run background task', err) }` pattern swallowed real failures: the error never reached Sentry's unhandled-exception/rejection hooks, so issues like the recent `551 5.5.3 Domain name must be added` SMTP rejection were invisible to alerting.

  Consumers passing a custom `logger` can either omit the helper or extend it; the option type matches `BetterAuthOptions['logger']` directly.

### Patch Changes

- bbfc677: Integration tests now strictly require `TEST_DATABASE_URL` instead of silently falling back to `DATABASE_URL`. Yesterday's "Failed to decrypt private key" boot loop on dev was caused by `oauth-jwt-resolver.integration.test` running against the dev database (because `TEST_DATABASE_URL` was unset and the fallback let it use `DATABASE_URL`), writing an unencrypted JWK row directly via Drizzle, and never cleaning it up — so the next `pnpm dev` boot tried to read it through BetterAuth's encrypted-key code path and crashed.

  Two changes close the loop:
  - Every integration + database-touching test in this package (and elsewhere across the workspace) now reads `process.env.TEST_DATABASE_URL` only. When unset, `describe.skip` runs cleanly with a clear "Set TEST_DATABASE_URL" message instead of pointing the test at whatever DB happens to be in `process.env.DATABASE_URL` (typically dev).
  - `oauth-jwt-resolver.integration.test` now `afterAll`-deletes its fixture JWK row by `kid`, so even within the dedicated test database no plaintext key lingers between runs.

  CI already sets `TEST_DATABASE_URL` in `.github/workflows/ci.yml`, so the pipeline is unaffected. For local development, `.env.example` now declares the variable (default: `postgres://munin_app:munin_app@localhost:5432/munin_test`).

- Updated dependencies [ef55e18]
  - @getmunin/core@4.24.0
  - @getmunin/db@4.24.0
  - @getmunin/agent-runtime@4.24.0
  - @getmunin/mcp-toolkit@4.24.0
  - @getmunin/types@4.24.0

## 4.23.5

### Patch Changes

- Updated dependencies [f25821e]
  - @getmunin/emails@4.23.5
  - @getmunin/core@4.23.5
  - @getmunin/db@4.23.5
  - @getmunin/types@4.23.5
  - @getmunin/mcp-toolkit@4.23.5
  - @getmunin/agent-runtime@4.23.5

## 4.23.4

### Patch Changes

- 6dfabd2: Introduce `@getmunin/emails`: a shared React Email package that owns every transactional template Munin sends.
  - New templates (en + nb where applicable, all returning `{ subject, html, text }`):
    `renderResetPasswordEmail`, `renderVerifyEmail`, `renderDeleteAccountEmail`,
    `renderOrgInviteEmail`, `renderChannelTestEmail`, `renderPartnerClaimEmail`.
  - Org invite + channel-test now ship HTML alongside plaintext, matching the design system (serif heading, mono eyebrow, accent CTA, fallback URL block, footer attribution).
  - Org invite is now localized (en + nb) — was English-only. The "inviter name" prefix is rendered when the controller can resolve the inviting user.
  - `apps/backend/src/auth/email-templates.ts` deleted; OSS auth flow now calls into `@getmunin/emails`.
  - `MUNIN_EMAIL_LOGO_URL` env (optional) overrides the raven asset URL — useful for self-hosters that don't want the request to leave their network.
  - Self-host setting: BetterAuth's `sendResetPassword` and `sendVerificationEmail` hooks now produce HTML mail in addition to text.
  - OSS dashboard gains `(auth)/forgot-password` and `(auth)/reset-password` pages (ported from cloud) plus a `(auth)/verify-email` landing page; "Forgot your password?" link added under the login password field. `auth.forgotPassword`, `auth.resetPassword`, and `auth.verifyEmail` i18n keys added to `dashboard-pages/src/messages/{en,nb}.json`.

- Updated dependencies [6dfabd2]
  - @getmunin/emails@4.23.4
  - @getmunin/core@4.23.4
  - @getmunin/agent-runtime@4.23.4
  - @getmunin/mcp-toolkit@4.23.4
  - @getmunin/db@4.23.4
  - @getmunin/types@4.23.4

## 4.23.3

### Patch Changes

- Updated dependencies [57d7901]
  - @getmunin/core@4.23.3
  - @getmunin/agent-runtime@4.23.3
  - @getmunin/mcp-toolkit@4.23.3
  - @getmunin/db@4.23.3
  - @getmunin/types@4.23.3

## 4.23.2

### Patch Changes

- 377e87d: Accept the MCP resource URL in OAuth `validAudiences` when it differs from the authorization-server host. On cloud (`api.getmunin.com` + `mcp.getmunin.com`), Claude's token exchange was failing with `invalid_request: requested resource invalid` from `@better-auth/oauth-provider`'s `checkResource` — the token endpoint had `validAudiences = [<AS origin>]` only, so the `resource=https://mcp.getmunin.com` parameter (advertised by `/.well-known/oauth-protected-resource` and required because `resource_indicators_supported: true`) was rejected. Externally this surfaced as "Authorization with the MCP server failed" right after the user clicked Authorize.

  `createMuninAuthCore` now passes both the AS base URL and `mcpResourceUrl()` (from `NEXT_PUBLIC_MCP_URL`) into `computeValidAudiences`, which returns the union of URL-variant sets for both. OSS single-host topologies (where the two URLs share an origin) dedupe to the same audience list as before. No config changes needed in `munin-cloud` — it already sets both env vars; just bump the lockfile and redeploy.

- f0e5389: Security: close widget→admin escalation, SSRF in website-import, upload signing weaknesses, and control-plane authorization gaps.
  - Public `mn_widget_*` keys now resolve as a new `widget_agent` actor (not `admin_agent`), with audience forced to `self_service` and scopes narrowed to `conv:widget:write`. New `ControlPlaneGuard` rejects widget/end-user/partner actors and scoped admin keys (must have `*`) on `/v1/*` admin routes, so embedded widget keys can no longer mint, list, or revoke admin API keys, configure channels, or enqueue curator jobs.
  - Website-import enqueue and the underlying crawler validate URLs against private/loopback/link-local/cloud-metadata ranges. A new `safeFetch` helper enforces an undici dispatcher that re-validates the resolved IP at connect time (DNS-rebinding-safe) and walks redirects manually.
  - Local-storage upload signing switched from plain SHA-256 to HMAC-SHA256; `LocalFsStorage` throws on startup if `MUNIN_STORAGE_LOCAL_SECRET` is missing under `NODE_ENV=production`. Static asset serving sets `X-Content-Type-Options: nosniff`.
  - S3 uploads switched from presigned PUT to presigned POST with a `content-length-range` policy condition pinned to the declared size, so an oversized body is rejected by S3 itself. `cms_complete_asset_upload` HEADs the object and rejects (deleting the storage object) on size mismatch. `AssetStorage.presignedUpload` now returns `{ uploadUrl, uploadMethod, uploadFields, … }`; `AssetStorage.statBytes` is now required on the interface.

- Updated dependencies [f0e5389]
  - @getmunin/core@4.23.2
  - @getmunin/agent-runtime@4.23.2
  - @getmunin/types@4.23.2
  - @getmunin/mcp-toolkit@4.23.2
  - @getmunin/db@4.23.2

## 4.23.1

### Patch Changes

- 1f1a139: Export the tier-aware quota primitives so cloud builds can override the service.

  Adds `QUOTAS_SERVICE` (DI token), `QuotasService` (abstract base), `DefaultQuotasService` (default impl), `QuotaExceededError`, the `QuotaResource` and `QuotaCallKind` types, and `CallQuotaInterceptor` to the public surface of `@getmunin/backend-core`. The implementations shipped in 4.23.0; only the index barrel changes here.
  - @getmunin/core@4.23.1
  - @getmunin/db@4.23.1
  - @getmunin/types@4.23.1
  - @getmunin/mcp-toolkit@4.23.1
  - @getmunin/agent-runtime@4.23.1

## 4.23.0

### Minor Changes

- 2dd56ef: Make row-count quotas opt-in via `MUNIN_QUOTAS_ENABLED`.

  OSS self-hosters on their own hardware were being capped at the cloud free-tier ceilings (10K KB docs, 100 KB spaces, 50 CMS collections, 10K CMS entries, 1K CMS assets) because `QuotasService.assertCanAdd` ran unconditionally. The defaults make sense for a tiered SaaS but not for someone running Munin on their own box.

  `assertCanAdd` now no-ops unless `MUNIN_QUOTAS_ENABLED=true`. Set it in cloud deployments to keep the existing behavior; leave it unset (or `false`) on self-hosted instances. The per-org `orgs.settings.quotas.<resource>` override path is unchanged.

- 31f5346: Lay groundwork for tier-aware quotas: split `QuotasService` into an abstract base + DI token + `DefaultQuotasService` so cloud can swap in a tier-aware implementation.
  - New injection token `QUOTAS_SERVICE`; consumers (`KbService`, `CmsService`, `CrmService`) now inject via the token.
  - `crm_contacts` joins the row-count quota set (`QuotaResource`, `FREE_TIER_QUOTAS`, `TABLE_FOR`) and `CrmService.createContact` gates on it. Still off by default — `MUNIN_QUOTAS_ENABLED=true` to enable.
  - New `recordCall(kind, key?)` method on `QuotasService` for call-count metering (MCP tool invocations, REST requests). Default impl is a no-op; cloud will override to do tier-aware soft/hard caps with windowed counters.
  - Seams: MCP dispatch wires `recordCall('mcp_tool', toolName)` through the existing `rateLimit` hook on the controller; a globally-registered `CallQuotaInterceptor` calls `recordCall('api_request', "<verb> <route>")` for `/v1` traffic.

  OSS behavior unchanged: `recordCall` is a no-op everywhere on the default impl, and `assertCanAdd` still respects the `MUNIN_QUOTAS_ENABLED` gate.

### Patch Changes

- @getmunin/core@4.23.0
- @getmunin/db@4.23.0
- @getmunin/types@4.23.0
- @getmunin/mcp-toolkit@4.23.0
- @getmunin/agent-runtime@4.23.0

## 4.22.0

### Minor Changes

- 6b4276d: Extend the feedback MCP surface with global roadmap search and voting.
  - `feedback_search` queries the public Munin roadmap (`GET /v1/public/feedback`) so agents can find an existing item to vote on before filing a duplicate. Supports `q`, `appScope`, `status`, `sort` (`votes`|`recent`), and `limit` (≤100).
  - `feedback_vote` casts the instance's vote on a published item via the HMAC-signed `POST /v1/public/feedback/:id/vote` endpoint. Idempotent on `(feedbackId, instanceId)`; surfaces 404 (item missing or not public) and 429 (per-instance quota) as typed errors.
  - `FeedbackForwarder` keeps a single HTTP entry point for submit/search/vote; reuses the existing `munin-feedback-intake-v1` HMAC derivation so both directions share one key and constant.
  - OSS landing page gains a "Read the docs →" link under the Get started / Sign in buttons (en + nb).

### Patch Changes

- @getmunin/core@4.22.0
- @getmunin/db@4.22.0
- @getmunin/types@4.22.0
- @getmunin/mcp-toolkit@4.22.0
- @getmunin/agent-runtime@4.22.0

## 4.21.0

### Minor Changes

- cc45f6c: Rename `BACKEND_FEATURE_MODULES_NO_AUTH` to `BACKEND_FEATURE_MODULES` and surface the `feedback_*` tools + REST paths in the docs fixtures.
  - The old name suggested "modules that don't require auth"; the actual meaning is "feature modules, with no AuthModule included". The shorter name plus the long-standing comment above the list communicates that more clearly. Downstream consumers must update their import.
  - `FeedbackModule` is now imported by `backend-core`'s in-package `AppModule`, which is what the docs/openapi generator and integration tests boot. Runtime behavior in `apps/backend` is unchanged: feedback is still gated by `MUNIN_FEEDBACK_ENABLED` per deployment. The MCP docs page and OpenAPI spec now document the five `feedback_*` tools and three REST routes so end users know they exist even when not enabled.

### Patch Changes

- @getmunin/core@4.21.0
- @getmunin/db@4.21.0
- @getmunin/types@4.21.0
- @getmunin/mcp-toolkit@4.21.0
- @getmunin/agent-runtime@4.21.0

## 4.20.0

### Minor Changes

- cedba8d: Adds an opt-in feedback module: OSS instances can collect feedback locally and, with an org admin's explicit approval, forward each item to `feedback.getmunin.com`. Gated by `MUNIN_FEEDBACK_ENABLED` (default `false`) — when disabled, no controllers, no MCP tools, no outbound code path is loaded.
  - `db`: new `feedback_outbox` table (org-scoped, RLS) for pending items and `system_config` for the deployment-wide `instance_id`. Drizzle migration `0032_feedback_outbox.sql`.
  - `backend-core`: `@Global() FeedbackModule` exposing `feedback_{create,list,get,approve,reject}` MCP tools and `POST /v1/feedback` + `/:id/{approve,reject}` REST routes. `InboxController` takes `@Optional() FeedbackService` so pending items appear inline in `GET /v1/inbox`'s queue when the module is loaded. Approval signs the outbound payload with `HMAC(instance_id, "munin-feedback-intake-v1")` so cloud can verify by re-deriving. Also renames `assistants.controller`'s `getOrCreate()` → `findOrCreateAssistant()` to match the dominant `findOrCreate*` convention.
  - `dashboard-pages`: extends `QueueItem` / `useQueueBuilder` / `QueueRow` / `QueueDrawer` with a `feedback` kind so pending items render in the unified inbox queue, with attribution copy disclosing data flow to Munin developers.
  - `ui`: new `feedback` tone variant on `Pill`.

- 75ad065: Add GitHub OAuth sign-in alongside Google and expose a public `/v1/auth/providers` endpoint so the login UI can show only the providers the deployment has actually configured.
  - `backend-core`: new `readGithubProviderFromEnv()` reading `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET`, and a new anonymous `AuthProvidersController` at `GET /v1/auth/providers` returning `{ google, github }` booleans.
  - `dashboard-pages`: split `use-auth-providers.tsx` into a `'use client'` hook module and a server-safe `fetch-auth-providers.ts` so server components (e.g. the OSS login page in Next 16) can call `fetchAuthProviders()` without tripping the RSC client-boundary check. Adds `GoogleLogo` / `GithubLogo` exports, `or` + `googleButton` / `githubButton` i18n strings (en + nb), and uppercases the first OSS auth footer item.

### Patch Changes

- Updated dependencies [cedba8d]
  - @getmunin/db@4.20.0
  - @getmunin/core@4.20.0
  - @getmunin/agent-runtime@4.20.0
  - @getmunin/mcp-toolkit@4.20.0
  - @getmunin/types@4.20.0

## 4.19.4

### Patch Changes

- aa30308: Fix silent handover when the agent runtime exhausts retries against an unhealthy LLM provider.
  - `conversation-handler` now calls a new admin REST endpoint (`POST /v1/conversations/:id/request-handover` with `publicFallbackMessage`) instead of routing handover through an end-user MCP tool call. The MCP path required `conv:write` scope on the end-user agent actor, which the in-process agent host doesn't grant — so the call was being silently denied with an MCP `errorResult`, leaving the conversation un-flagged and the end user staring at an empty widget.
  - `convService.requestHandover()` now accepts an optional `publicFallbackMessage`. When set, it posts a user-visible agent message (`internal: false`, `metadata.kind = "handover_fallback"`) so the end user sees confirmation that a teammate is coming, even when the LLM never produced any reply. Mirrored on the admin `conv_request_handover` MCP tool and `POST /v1/conversations/:id/request-handover` HTTP route.
  - `MuninRestClient` gains a `requestHandover(conversationId, { reason, publicFallbackMessage })` method.

- Updated dependencies [aa30308]
- Updated dependencies [623dd4d]
  - @getmunin/agent-runtime@4.19.4
  - @getmunin/mcp-toolkit@4.19.4
  - @getmunin/core@4.19.4
  - @getmunin/db@4.19.4
  - @getmunin/types@4.19.4

## 4.19.3

### Patch Changes

- @getmunin/core@4.19.3
- @getmunin/db@4.19.3
- @getmunin/types@4.19.3
- @getmunin/mcp-toolkit@4.19.3
- @getmunin/agent-runtime@4.19.3

## 4.19.2

### Patch Changes

- @getmunin/core@4.19.2
- @getmunin/db@4.19.2
- @getmunin/types@4.19.2
- @getmunin/mcp-toolkit@4.19.2
- @getmunin/agent-runtime@4.19.2

## 4.19.1

### Patch Changes

- Updated dependencies [fb04e33]
  - @getmunin/agent-runtime@4.19.1
  - @getmunin/core@4.19.1
  - @getmunin/db@4.19.1
  - @getmunin/types@4.19.1
  - @getmunin/mcp-toolkit@4.19.1

## 4.19.0

### Patch Changes

- 0501880: Rename the Partner-access settings nav label key and adjust the MCP
  tool-name guard test.
  - `dashboard-pages`: `nav.partnerAccess` → `nav.partner` (en + nb). The
    cloud overlay now uses `labelKey: 'partner'` and a shorter "Partner"
    label, moved from the Workspace group to Access & integrations.
  - `backend-core`: the OSS MCP integration test's negative assertion is
    updated to `feedback_create` to match the cloud-feedback module's
    renamed tools (`suggestion_*` → `feedback_*`). OSS behavior is
    unchanged — the guard still verifies cloud-only tools don't leak.

  No production users yet, so no backwards-compat aliasing.
  - @getmunin/core@4.19.0
  - @getmunin/db@4.19.0
  - @getmunin/types@4.19.0
  - @getmunin/mcp-toolkit@4.19.0
  - @getmunin/agent-runtime@4.19.0

## 4.18.0

### Minor Changes

- a0d31d7: Collapse the public URL surface to three vars, drop the path rewriter,
  and split MCP from auth.
  - Rename Nest mount `/api/v1` → `/v1` everywhere (controllers, OpenAPI
    spec, frontend calls, docs, skills, tests, fixtures). External and
    internal paths are now identical, so the `MUNIN_API_URL` rewriter
    branch is gone.
  - Rename env var `MUNIN_MCP_URL` → `NEXT_PUBLIC_MCP_URL`. Node still
    reads it on the backend; the `NEXT_PUBLIC_` prefix lets the dashboard
    inline the canonical MCP URL into the bundle at build time.
  - New env var `NEXT_PUBLIC_AUTH_URL` carries the OAuth issuer / auth
    callback host. Backend uses it as BetterAuth `baseURL` (falling back
    to `NEXT_PUBLIC_MCP_URL` origin when unset). Cloud points this at
    `api.getmunin.com` so Google sign-in callbacks live on the
    user-facing host instead of `mcp.*`.
  - Drop `MUNIN_API_URL`, `MUNIN_AUTH_URL`, `MUNIN_BASE_URL` — all
    collapsed into the three `NEXT_PUBLIC_*` vars above.
  - `oauth.constants.ts`: `authorizationServerUrl()` now reads
    `NEXT_PUBLIC_AUTH_URL` (with the same fallback). Drop the unused
    `apiExternalUrl()` helper. Drop ornamental doc comments.
  - `bootstrap-app.ts` `publicUrlRewriteMiddleware` simplified to MCP-only.
  - `docs-pages`: new guides `connect-claude`, `connect-chatgpt`,
    `connect-gemini` under a new `clients` category. MCP overview links
    to them. Docs cURL examples derive `/v1` from `NEXT_PUBLIC_API_URL`.
    REST sidebar/section headings prettified via the new `prettifyTag()`
    helper. The hamburger menu and stale `MCP_SETUPS` cloud-host
    fallbacks are gone.
  - `dashboard-pages`: dashboard MCP-setup card uses runtime fetch +
    env-derived defaults so OSS dev sees localhost URLs (no cloud-host
    flash), and cloud sees the real subdomain.
  - Dark mode follows the OS via Tailwind `darkMode: 'media'` and
    `@media (prefers-color-scheme: dark)` blocks — no flip-the-class
    script, no FOUC.
  - Sticky docs header + sidebar use a `--docs-stuck-h` CSS var measured
    by a `ResizeObserver`, so the header height matches the sidebar's
    `top` offset regardless of viewport. Sidebar background extended to
    full body height via a `:has()` pseudo-element.

  No production users yet, so no migration shim — set the new env vars
  on first deploy.

### Patch Changes

- @getmunin/core@4.18.0
- @getmunin/db@4.18.0
- @getmunin/types@4.18.0
- @getmunin/mcp-toolkit@4.18.0
- @getmunin/agent-runtime@4.18.0

## 4.17.0

### Patch Changes

- @getmunin/core@4.17.0
- @getmunin/db@4.17.0
- @getmunin/types@4.17.0
- @getmunin/mcp-toolkit@4.17.0
- @getmunin/agent-runtime@4.17.0

## 4.16.0

### Minor Changes

- 7e16468: Drop the runner's loopback HTTP path and remove the auto-minted admin API
  key.

  The agent-host runner used to call its own backend over HTTP for a handful
  of `/api/v1/conversations/*` and `/api/v1/curator-jobs/*` endpoints. Those
  calls required a bearer token, so an `AutoMintAdminKeyProvider` created an
  `mn_admin_*` API key named `agent-host-runner` per org/config and stored the
  ciphertext on `agent_config.admin_api_key_ct`. The key showed up in the
  dashboard's API-keys settings; a user revoking it silently broke the runner.

  This release replaces the loopback HTTP path with an in-process implementation
  of `MuninRestClient` (`InProcessMuninRestClientFactoryService` in
  `@getmunin/backend-core`). The runner now calls Nest services directly,
  wrapped in `runWithServiceContext` and an `AuditLogger` that records
  `runner:*` audit rows. No bearer token is needed.

  **Breaking** (internal: only affects code embedding `AgentHostModule` directly):
  - `AgentHostModule.forRoot({ adminKeyProvider })` option is removed. Drop it
    from your module config.
  - `AgentHostRunnerOptions.baseUrl` and `.fallbackAdminApiKey` are removed.
  - `AutoMintAdminKeyProvider`, `AdminKeyProvider`, and `NoopAdminKeyProvider`
    exports are removed.
  - `AgentConfigRepository.readDecryptedAdminKey` and `AgentConfigRow.adminApiKeyId`
    are removed from the interface.
  - The `AGENT_HOST_SINGLETON_DDL` / `AGENT_HOST_MULTI_TENANT_DDL` migrations
    now drop `agent_config.admin_api_key_ct` and `admin_api_key_id`, and
    revoke any existing `api_keys` rows with `name = 'agent-host-runner'`.

  The HTTP `createMuninRestClient` factory remains exported from
  `@getmunin/agent-runtime` — embedders running the runtime outside Nest can
  still use it.

### Patch Changes

- @getmunin/core@4.16.0
- @getmunin/db@4.16.0
- @getmunin/types@4.16.0
- @getmunin/mcp-toolkit@4.16.0
- @getmunin/agent-runtime@4.16.0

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

- Updated dependencies [d8ed4f6]
  - @getmunin/db@4.15.0
  - @getmunin/core@4.15.0
  - @getmunin/mcp-toolkit@4.15.0
  - @getmunin/types@4.15.0

## 4.14.0

### Minor Changes

- 1fe1031: Make public-facing URLs configurable instead of hardcoding `api.munin.eu` / `docs.getmunin.com`.
  - `packages/docs-pages/src/page.tsx` and `_components/rest-endpoint.tsx`: the example `curl` URL is built from `process.env.NEXT_PUBLIC_API_URL` (defaulting to `http://localhost:3001`), matching the existing pattern in `guides/chat-widget/page.tsx`.
  - `packages/backend-core/scripts/generate-openapi.ts`: the OpenAPI spec's `servers[0]` is built from `MUNIN_OPENAPI_SERVER_URL` / `MUNIN_OPENAPI_SERVER_DESCRIPTION` (defaulting to `http://localhost:3001` / `local dev`). Cloud deploys set these at build time to render docs against the right host.
  - `packages/dashboard-pages/src/data/mcp-setups.ts`: `buildMcpSetups` takes an optional second `docsHost` argument; `MCP_SETUPS` keeps using the cloud-prod default. `get-started.tsx` reads `process.env.NEXT_PUBLIC_DOCS_URL` so dev points at `docs.dev.getmunin.com` and prod at `docs.getmunin.com`.

  Brand-attribution links (`getmunin.com` in the chat-widget "Powered by" footer, the web-crawler User-Agent) stay hardcoded — they identify Munin itself, not the deployment.

### Patch Changes

- Updated dependencies [1fe1031]
  - @getmunin/core@4.14.0
  - @getmunin/mcp-toolkit@4.14.0
  - @getmunin/db@4.14.0
  - @getmunin/types@4.14.0

## 4.13.0

### Minor Changes

- 7977f92: Rename the env var `MUNIN_PUBLIC_URL` → `MUNIN_MCP_URL`.

  The old name didn't say what surface it pointed at; the new name is symmetric with `MUNIN_API_URL` and `MUNIN_WEB_URL` and reflects that the value is the canonical MCP resource URL (used by the JWT issuer, OAuth audience, bootstrap rewriter `→ /mcp`, RFC 9728 metadata, and the SMS/outreach webhook bases that piggyback on the backend's external host).

  **Breaking** — `process.env.MUNIN_PUBLIC_URL` is no longer read. Set `MUNIN_MCP_URL` instead. No backwards-compat alias (no production users yet). Internal constants `PUBLIC_URL_FALLBACK` and `DEFAULT_PUBLIC_URL` renamed to `MCP_URL_FALLBACK` / `DEFAULT_MCP_URL` for consistency.

  Cloud consumers should bump `@getmunin/*` and rename the env in their deployment config.

### Patch Changes

- Updated dependencies [7977f92]
  - @getmunin/core@4.13.0
  - @getmunin/mcp-toolkit@4.13.0
  - @getmunin/db@4.13.0
  - @getmunin/types@4.13.0

## 4.12.0

### Minor Changes

- 458b548: Explicit voice channel routing for orgs with multiple active Vapi voice channels.
  - `conv_voice_call_contact` MCP tool accepts an optional `channelId` to pick a specific voice channel; with a single channel the call falls back to it.
  - Widget channel config gains `voiceChannelId` so the chat widget's "call now" button routes deterministically when multiple voice channels exist.
  - When >1 voice channels are configured and no routing hint is provided, callers get `multiple_active_voice_channels` (tool) / `multiple_voice_channels_without_widget_routing` (widget) instead of an arbitrary pick.

### Patch Changes

- @getmunin/core@4.12.0
- @getmunin/db@4.12.0
- @getmunin/types@4.12.0
- @getmunin/mcp-toolkit@4.12.0

## 4.11.0

### Minor Changes

- 2f2eff8: Handle Vapi `assistant-request` webhook: dynamically inject system prompt + tools + caller context for inbound PSTN calls.

  Before this change, inbound calls fell into the webhook's `default` branch and were ignored — Vapi used whatever assistant prompt was pre-configured in its dashboard, with no Munin context. The first Munin learned about the call was when the first transcript turn arrived (which triggers `findOrCreateConversation` lazily).

  Now, when Vapi fires `assistant-request` (it's the first event for any call, fired before the assistant speaks), the adapter:
  1. **Pre-creates the conversation** by reusing `findOrCreateConversation`, so subsequent transcript / tool-calls events have a known conversationId in `assistantOverrides.metadata`.
  2. **Auto-creates the conv contact + end_user** from the caller's phone (same `findOrCreateContactByPhone` path used elsewhere).
  3. **Looks up the CRM contact** by phone (best-effort).
  4. **Fetches the channel's Vapi assistant config** via `VapiClientService.fetchAssistantConfig` to inherit voice / transcriber / voicemail / recording settings.
  5. **Builds an inline assistant** with:
     - System prompt = KB `voice-system-prompt` + company profile + caller context (CRM name/email if found, otherwise "first-time caller" note).
     - The voice opener prompt as a second system message.
     - The MCP self-service tool surface (`VapiToolBridge.buildToolList()`).
  6. **Returns `{ assistant, assistantOverrides: { metadata: { conversationId, endUserId } } }`** so Vapi uses our inline config for this call and stamps our metadata onto subsequent webhook events.

  **Fail-soft:** if any step fails (Vapi API unreachable, KB read error, etc.), the handler returns `{}` and Vapi uses its default assistant. The conversation pre-create runs _before_ the Vapi fetch so even on Vapi-fetch failure the conversation row still exists and subsequent transcripts resolve correctly.

  **Refactor:** moved `composeVoiceSystemPrompt`, `buildInlineAssistantConfig`, `OrgScopedKbDocReader`, `INHERITED_ASSISTANT_FIELDS` from `widget-voice.service.ts` to a new `vapi-assistant.ts` so both the widget path and the inbound PSTN path share one source. `composeVoiceSystemPrompt` gains an optional `extraContext` parameter for the caller context block.

  `runAsSystem` became generic `<T>` so the assistant-request handler can read DB state out of the transaction.

  Tests: extended `vapi.integration.test.ts` with two cases — assistant-request creates the conversation + contact + end_user even when the Vapi fetch fails; assistant-request with no `callId` is a no-op.

### Patch Changes

- @getmunin/core@4.11.0
- @getmunin/db@4.11.0
- @getmunin/types@4.11.0
- @getmunin/mcp-toolkit@4.11.0

## 4.10.0

### Minor Changes

- 024a314: Extract `createMuninAuthCore` factory in `@getmunin/backend-core/auth` so OSS and cloud share one Better Auth setup.

  Cloud has its own `cloud-auth.ts` because its multi-tenancy model is different (personal-org-per-signup vs OSS's single-shared-org-with-invite-gate) and it wires social providers + user-deletion flows OSS doesn't. But ~70% of the file was a literal copy of the OSS auth config: `drizzleAdapter` schema mapping, `jwt({ issuer })` plugin, `oauthProvider({...})` block, `emailAndPassword`, `emailVerification`, `SUPPORTED_SCOPES` composition, and the `computeValidAudiences` + `uniqueOrigins` helpers. That copy drifted twice — first when the original audience mismatch landed (fixed in OSS #208 then again in cloud #111), and again when the variant-tolerance fix landed (OSS #213, never propagated to cloud, which is why claude.ai's OAuth flow broke on cloud-dev after the 4.9.0 cloud bump).

  New shared factory accepts the caller-specific bits as options:
  - `signupBefore(user)` / `signupAfter(user)` — OSS passes invite-gate + singleton-org membership; cloud passes personal-org provisioning.
  - `sendResetPassword`, `sendVerificationEmail` — callers supply mailer-bound callbacks (OSS and cloud have different template copy).
  - `deleteUser?: { beforeDelete, sendDeleteAccountVerification }` — cloud-only.
  - `socialProviders?: { google, github }` — cloud-only.
  - `crossSubDomainCookies?: { domain }` — cloud-only (`*.getmunin.com`).
  - `rateLimit?` — cloud uses an env toggle for tests.

  Everything OAuth-protocol-related (oauthProvider config, validAudiences derivation, jwt issuer, supported scopes, JWKS schema mapping) lives in one place. `computeValidAudiences` is now exported from `@getmunin/backend-core` directly — its variant set (`{canonical, +slash, origin, origin+/}`) is the canonical source of truth for both OSS and cloud.

  OSS `apps/backend/src/auth/auth.config.ts` slimmed from ~250 to ~135 lines (now only the OSS-specific signup gate + singleton membership logic). The `computeValidAudiences` unit test moved to `packages/backend-core/src/auth/auth-factory.test.ts`.

  Cloud-side adoption ships in a separate cloud-repo PR alongside the @getmunin/\* bump to the resulting release.

### Patch Changes

- @getmunin/core@4.10.0
- @getmunin/db@4.10.0
- @getmunin/types@4.10.0
- @getmunin/mcp-toolkit@4.10.0

## 4.9.0

### Patch Changes

- Updated dependencies [8c1c3c9]
- Updated dependencies [2ca3b4a]
- Updated dependencies [f9a8e0f]
  - @getmunin/core@4.9.0
  - @getmunin/mcp-toolkit@4.9.0
  - @getmunin/db@4.9.0
  - @getmunin/types@4.9.0

## 4.8.0

### Minor Changes

- 0a0e2a1: In-process MCP for the bundled `AgentHostRunner`.

  The runner previously POSTed every admin-side MCP call back into its own backend over loopback HTTP, authenticating with a long-lived per-org admin API key. Every layer added for the public edge (host-allowlist, CORS, audience checks, audit) had to grow a loopback escape hatch, and a single stale `MUNIN_KEY_PEPPER` rotation would dead-letter every agent spawn.

  This drops the loopback hop. The runner now dispatches admin MCP calls directly into the same handlers the HTTP transport runs.

  **`@getmunin/mcp-toolkit`** — factor `createMcpServer`'s per-request handlers into pure `listTools` / `callTool` / `listResources` / `readResource` helpers (new `dispatch.ts`). Both transports now share the exact same scope-check + input-validation + audit logic. Adds `openInProcessMcpClient({ registry, actor, audience, audit, skills? })`.

  **`@getmunin/core`** — exports `buildAdminAgentActor(orgId)` for synthesising the agent's `ActorIdentity` (admin audience, `['*']` scopes).

  **`@getmunin/backend-core`** — exports `openAgentMcpClient({ db, orgId, registry, skills? })`. Every call self-wraps in a tenancy transaction (same GUCs as `TenancyInterceptor` would set on an HTTP request). Also exports `McpRegistryService` + `McpSkillRegistryService` so external modules (agent-host) can inject the registries.

  **`@getmunin/agent-host`** — `AgentHostRunner` uses `openAgentMcpClient` for the admin MCP handle. `AgentHostModule.forRoot(...)` now imports `McpModule` so the registry services resolve. The per-conversation `openMcp({ delegatedToken })` callback inside the chat handler stays on HTTP — that's a real cross-trust boundary (end-user agent calling the backend).

  The REST + realtime paths still use the admin API key (deferred to a follow-up). The admin-key encryption columns and `AdminKeyProvider` interface stay.

### Patch Changes

- 7c9a3d3: Forward the raw request body to Better Auth instead of re-serializing it as JSON. The OAuth token endpoint requires `application/x-www-form-urlencoded` per RFC 6749 §3.2; the previous handler converted every body to JSON and set `Content-Type: application/json`, so Better Auth rejected token exchanges with `UNSUPPORTED_MEDIA_TYPE`. Externally-RFC-compliant clients like claude.ai web therefore never received an access token. Other Better Auth endpoints (sign-in, register, consent) happen to accept JSON, which is why the bug stayed latent until claude.ai connected.

  The handler now passes `req.rawBody` through verbatim (Nest's `rawBody: true` already captures it), preserving the original content-type. JSON fallback is kept for safety when no raw body was captured.

- Updated dependencies [0a0e2a1]
  - @getmunin/mcp-toolkit@4.8.0
  - @getmunin/core@4.8.0
  - @getmunin/db@4.8.0
  - @getmunin/types@4.8.0

## 4.7.1

### Patch Changes

- 8c79922: Two follow-up fixes to the 4.7.0 canonical-URL roll-out:

  **`@getmunin/backend-core`** — `hostAllowlistMiddleware` always permits loopback (`127.0.0.1`, `localhost`, `::1`). Without this, the bundled `AgentHostRunner` (and any in-process MCP client) hit a 421 `misdirected_request` because their `Host` header is the loopback address — not a public hostname. Cloud has been emitting an `AgentHostRunner failed to start runner` error every 30s since `MUNIN_ALLOWED_HOSTS` shipped in 4.5.1.

  The middleware now also parses bracketed IPv6 host headers (`[::1]:3101` → `::1`) correctly.

  **`apps/backend`** — `validAudiences` in OSS `createMuninAuth` now equals `baseUrl` exactly instead of `baseUrl + '/mcp'`. After 4.7.0, the canonical resource URL is `MUNIN_PUBLIC_URL` verbatim, so the OAuth provider's audience whitelist needs to mirror that — otherwise external MCP clients (claude.ai web, etc.) can't complete the token exchange. Also drops the locally-shadowed `SUPPORTED_SCOPES` const in favor of `@getmunin/backend-core`'s canonical list (picks up `outreach:*`).
  - @getmunin/core@4.7.1
  - @getmunin/db@4.7.1
  - @getmunin/types@4.7.1
  - @getmunin/mcp-toolkit@4.7.1

## 4.7.0

### Minor Changes

- 5108510: `MUNIN_PUBLIC_URL` is now the **canonical MCP resource URL** verbatim — no implicit `/mcp` appending. Adds an optional `MUNIN_API_URL` for a canonical REST URL.

  **Backend (`@getmunin/backend-core`)**
  - `mcpResourceUrl()` returns `MUNIN_PUBLIC_URL` exactly. `authorizationServerUrl()` (and `readPublicBaseUrl()`) return its origin.
  - New `publicUrlRewriteMiddleware` maps the canonical external URLs onto the internal Nest mount points — `/mcp` for MCP, `/api/v1` for REST. So a deploy can advertise `https://mcp.example.com` (no path) and `https://api.example.com/v1` while every controller stays mounted at its original internal path. Pass-through when the env vars name the same internal path (OSS default).
  - Adds `MCP_INTERNAL_PATH` (`'/mcp'`) and re-exports the old `MCP_RESOURCE_PATH` for back-compat.

  **Default change** — OSS default `MUNIN_PUBLIC_URL` is now `http://localhost:3001/mcp` (path included). Existing self-hosters who set `MUNIN_PUBLIC_URL=http://localhost:3001` (no path) will see their OAuth resource URL change from `…/mcp` to bare host — every active token will need refreshing. To keep the old behavior verbatim, set `MUNIN_PUBLIC_URL=http://localhost:3001/mcp`.

  **Dashboard (`@getmunin/dashboard-pages`)**
  - `GetStarted` fetches the canonical MCP URL from `/.well-known/oauth-protected-resource` and renders it in the Claude / ChatGPT / Gemini config snippets. OSS self-host now shows `http://localhost:3001/mcp` (or whatever the local backend advertises); cloud shows `mcp.getmunin.com`.
  - `mcp-setups.ts` ships a `buildMcpSetups(host)` helper alongside the static fallback.

### Patch Changes

- Updated dependencies [5108510]
  - @getmunin/core@4.7.0
  - @getmunin/mcp-toolkit@4.7.0
  - @getmunin/db@4.7.0
  - @getmunin/types@4.7.0

## 4.6.1

### Patch Changes

- 04edb03: Send permissive CORS headers from `/mcp`, the OAuth/OIDC discovery endpoints, and the public client-info endpoint (`/api/v1/oauth/clients/:id`).

  Browser-based MCP clients like claude.ai web are served from `https://claude.ai`, which isn't in any deployment's `MUNIN_CORS_ORIGINS` (and shouldn't have to be). Previously the preflight to `/mcp` returned 204 with no `Access-Control-Allow-Origin`, so the browser blocked the POST and showed "Couldn't reach the MCP server". Same gap on the well-known discovery endpoints any OAuth client needs to read cross-origin during dynamic client registration.

  Renames the internal predicate `isPublicWidgetPath` → `isPublicCorsPath` and exports it for tests.

- afcf3a1: Serve `/favicon.ico`, `/icon.png`, `/apple-icon.png` from a configurable `iconAssetDir` (default `<cwd>/public/icons`). Browser-based MCP UIs like claude.ai web use the MCP host's favicon to render the custom-integration tile; previously the host returned 404 and claude.ai fell back to a generic globe placeholder.

  Missing files silently 404 — backwards-compatible for deployments that don't ship icons.
  - @getmunin/core@4.6.1
  - @getmunin/db@4.6.1
  - @getmunin/types@4.6.1
  - @getmunin/mcp-toolkit@4.6.1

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

- Updated dependencies [b770bce]
  - @getmunin/db@4.6.0
  - @getmunin/core@4.6.0
  - @getmunin/mcp-toolkit@4.6.0
  - @getmunin/types@4.6.0

## 4.5.1

### Patch Changes

- 8d6b8b9: `@AllowAnonymous()` now uses Nest's `SetMetadata(...)` keyed by a stable string (`'munin:allow-anonymous'`) instead of `Reflect.metadata(...)` keyed by a JavaScript `Symbol()`. Symbol identity across compiled module boundaries proved unreliable in production: OAuth discovery endpoints (`/.well-known/oauth-protected-resource`, `/.well-known/oauth-authorization-server`) were 401'ing in the cloud deployment even though the controllers had `@AllowAnonymous()` decorators. That's the same metadata the `AuthGuard` reads, so the bypass never triggered.

  No call-site changes — `AllowAnonymous` is still imported the same way. Existing consumers (CloudAuthController + every controller with anonymous routes) keep working.
  - @getmunin/core@4.5.1
  - @getmunin/db@4.5.1
  - @getmunin/types@4.5.1
  - @getmunin/mcp-toolkit@4.5.1
  - @getmunin/bootstrap@4.5.1

## 4.5.0

### Minor Changes

- 9367ac8: Add an optional `MUNIN_ALLOWED_HOSTS` env var that activates a Host-header allow-list middleware. When set, requests whose `Host` header (port stripped, case-insensitive) isn't in the comma-separated list get a 421 `misdirected_request` response before any controller runs.

  Defense-in-depth: cloud deployments are reachable both by the custom domain (`api.dev.getmunin.com`) and by the raw Scaleway container hostname. A future CORS or cookie-domain misconfig could leak via the raw hostname; this middleware rejects it at the edge. Pass-through (no enforcement) when the env var is unset — OSS dev and tests are unaffected.

### Patch Changes

- @getmunin/core@4.5.0
- @getmunin/db@4.5.0
- @getmunin/types@4.5.0
- @getmunin/mcp-toolkit@4.5.0
- @getmunin/bootstrap@4.5.0

## 4.4.1

### Patch Changes

- @getmunin/core@4.4.1
- @getmunin/db@4.4.1
- @getmunin/types@4.4.1
- @getmunin/mcp-toolkit@4.4.1
- @getmunin/bootstrap@4.4.1

## 4.4.0

### Patch Changes

- @getmunin/core@4.4.0
- @getmunin/db@4.4.0
- @getmunin/types@4.4.0
- @getmunin/mcp-toolkit@4.4.0
- @getmunin/bootstrap@4.4.0

## 4.3.0

### Minor Changes

- 21a8189: Introduce `@getmunin/docs-pages`: lifts the developer-portal routes (`/docs`, `/docs/rest`, `/docs/mcp`, `/docs/skills`, `/docs/guides`) out of `apps/web` into a shared package so munin-cloud can mount the same docs under its own auth/header chrome. The OSS `apps/web/app/[locale]/docs/*` routes are now thin one-liner shells that re-export from the package.

  `@getmunin/backend-core` now publishes the OpenAPI spec and docs fixtures (mcp-tools.json, skills.json) via package subpath exports (`@getmunin/backend-core/openapi.json`, `@getmunin/backend-core/docs-fixtures/*`) so downstream consumers can read them at build time.

  Dashboard: removes the CONV pill from the Last conversations rows — the conversation rows in that section are conversations by definition; the pill was redundant.

- 21a8189: Add a "Last conversations" section to the dashboard home, below the Usage KPIs. Lists up to 10 conversations from the past 7 days, sorted by most recent message. Each row shows the subject (or `Conversation #displayId` fallback), the last inbound (end-user) message as a muted preview, status badge for non-open states, and a relative timestamp. Click opens the conversation drawer. Hidden when there's nothing in the 7-day window.

  Backend: `ConversationSummary` gains an optional `lastInboundPreview` field. `GET /api/v1/conversations` populates it via a correlated subquery over `conv_messages` (latest non-internal `author_type='end_user'` body, collapsed and truncated to 200 chars). Other code paths that build a summary leave the field undefined.

  Dashboard: matching styling pass — Queue and Last-conversations headers now use the same ink-black eyebrow + ink underline pattern as Usage; the trailing row border is dropped via `last:border-b-0`. Extracts `useRelative` to `lib/use-relative.ts` so the new section and the existing inbox rows share one source of truth.

### Patch Changes

- @getmunin/core@4.3.0
- @getmunin/db@4.3.0
- @getmunin/types@4.3.0
- @getmunin/mcp-toolkit@4.3.0
- @getmunin/bootstrap@4.3.0

## 4.2.0

### Minor Changes

- 0040252: Add a "Last conversations" section to the dashboard home, below the Usage KPIs. Lists up to 10 conversations from the past 7 days, sorted by most recent message. Each row shows the subject (or `Conversation #displayId` fallback), the last inbound (end-user) message as a muted preview, status badge for non-open states, and a relative timestamp. Click opens the conversation drawer. Hidden when there's nothing in the 7-day window.

  Backend: `ConversationSummary` gains an optional `lastInboundPreview` field. `GET /api/v1/conversations` populates it via a correlated subquery over `conv_messages` (latest non-internal `author_type='end_user'` body, collapsed and truncated to 200 chars). Other code paths that build a summary leave the field undefined.

  Dashboard: matching styling pass — Queue and Last-conversations headers now use the same ink-black eyebrow + ink underline pattern as Usage; the trailing row border is dropped via `last:border-b-0`. Extracts `useRelative` to `lib/use-relative.ts` so the new section and the existing inbox rows share one source of truth.

### Patch Changes

- @getmunin/core@4.2.0
- @getmunin/db@4.2.0
- @getmunin/types@4.2.0
- @getmunin/mcp-toolkit@4.2.0
- @getmunin/bootstrap@4.2.0

## 4.1.1

### Patch Changes

- @getmunin/core@4.1.1
- @getmunin/db@4.1.1
- @getmunin/types@4.1.1
- @getmunin/mcp-toolkit@4.1.1
- @getmunin/bootstrap@4.1.1

## 4.1.0

### Patch Changes

- Updated dependencies [de1a7a6]
  - @getmunin/core@4.1.0
  - @getmunin/bootstrap@4.1.0
  - @getmunin/mcp-toolkit@4.1.0
  - @getmunin/db@4.1.0
  - @getmunin/types@4.1.0

## 4.0.0

### Patch Changes

- @getmunin/core@4.0.0
- @getmunin/db@4.0.0
- @getmunin/types@4.0.0
- @getmunin/mcp-toolkit@4.0.0
- @getmunin/bootstrap@4.0.0

## 3.9.1

### Patch Changes

- @getmunin/core@3.9.1
- @getmunin/db@3.9.1
- @getmunin/types@3.9.1
- @getmunin/mcp-toolkit@3.9.1
- @getmunin/bootstrap@3.9.1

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
  - @getmunin/core@3.9.0
  - @getmunin/db@3.9.0
  - @getmunin/types@3.9.0
  - @getmunin/mcp-toolkit@3.9.0
  - @getmunin/bootstrap@3.9.0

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
  - @getmunin/db@3.8.0
  - @getmunin/core@3.8.0
  - @getmunin/types@3.8.0
  - @getmunin/mcp-toolkit@3.8.0
  - @getmunin/bootstrap@3.8.0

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
  - @getmunin/core@3.7.0
  - @getmunin/db@3.7.0
  - @getmunin/types@3.7.0
  - @getmunin/mcp-toolkit@3.7.0
  - @getmunin/bootstrap@3.7.0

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
  - @getmunin/core@3.6.0
  - @getmunin/db@3.6.0
  - @getmunin/types@3.6.0
  - @getmunin/mcp-toolkit@3.6.0
  - @getmunin/bootstrap@3.6.0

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
  - @getmunin/core@3.5.0
  - @getmunin/db@3.5.0
  - @getmunin/types@3.5.0
  - @getmunin/mcp-toolkit@3.5.0
  - @getmunin/bootstrap@3.5.0

## 3.4.1

### Patch Changes

- @getmunin/core@3.4.1
- @getmunin/db@3.4.1
- @getmunin/types@3.4.1
- @getmunin/mcp-toolkit@3.4.1
- @getmunin/bootstrap@3.4.1

## 3.4.0

### Patch Changes

- @getmunin/core@3.4.0
- @getmunin/db@3.4.0
- @getmunin/types@3.4.0
- @getmunin/mcp-toolkit@3.4.0
- @getmunin/bootstrap@3.4.0

## 3.2.1

### Patch Changes

- c5e93e1: Add a `development` package-export condition pointing at `./src/index.ts` (and `./src/schema.ts` for `@getmunin/db`). Loaders that resolve with `--conditions=development` (e.g. the OSS backend's new `node --import @swc-node/register/esm-register --watch --conditions=development src/main.ts` dev script) see the TypeScript source directly; the existing `types` → `dist/*.d.ts` and `default` → `dist/*.js` resolution paths are unchanged, so production runtime, typecheck, and downstream consumers that don't opt into the condition keep their current behavior.
- Updated dependencies [c5e93e1]
  - @getmunin/core@3.2.1
  - @getmunin/db@3.2.1
  - @getmunin/types@3.2.1
  - @getmunin/mcp-toolkit@3.2.1
  - @getmunin/bootstrap@3.2.1

## 3.2.0

### Minor Changes

- 9d84e3c: Drop the unused `displayName` field from chat-widget channels. The field was required at create time but was never read by the chat-widget itself — only echoed in the dashboard's channel list. Removed from the MCP tool inputs (`conv_widget_create_channel`, `conv_widget_update_channel`), the `WidgetChannelConfig` zod schema, the REST body schemas in `ConvChannelsController`, the dashboard's "Add chat widget" form and channel-row display, and the widget-onboarding / bulk-channel-setup skill docs. Existing rows keep `displayName` in their `conv_channels.config` jsonb but it gets silently stripped on next parse — no migration required.

  Also fixes a NestJS route-ordering bug where `ConversationsController @Get(':id')` shadowed `ConvChannelsController @Get()`, causing `/api/v1/conversations/channels` to return `conv_not_found: conversation channels` instead of the channel list. `ConvChannelsController` is now registered before `ConversationsController` in `ControlModule`.

### Patch Changes

- @getmunin/core@3.2.0
- @getmunin/db@3.2.0
- @getmunin/types@3.2.0
- @getmunin/mcp-toolkit@3.2.0
- @getmunin/bootstrap@3.2.0

## 3.1.0

### Patch Changes

- @getmunin/core@3.1.0
- @getmunin/db@3.1.0
- @getmunin/types@3.1.0
- @getmunin/mcp-toolkit@3.1.0
- @getmunin/bootstrap@3.1.0

## 3.0.0

### Major Changes

- e5a5450: Migrate from the deprecated `oidcProvider` (in-tree better-auth plugin) to the published `@better-auth/oauth-provider`. The OAuth schema changes from 3 tables to 4 (`oauth_client`, `oauth_access_token`, `oauth_refresh_token`, `oauth_consent`) plus a `jwks` table for the JWT plugin. RFC 8707 resource indicators are now native via `validAudiences`, JWT access tokens replace opaque tokens for resource-bound flows, and the consent page contract switches from `consent_code` to a signed `oauth_query`. The dashboard consent page is fully localized (en + nb).

  Breaking: any deployment with rows in the old `oauth_applications` / `oauth_access_tokens` / `oauth_consents` tables will lose them — Munin OAuth has not been deployed anywhere yet, so this is a no-op in practice.

### Patch Changes

- Updated dependencies [e5a5450]
  - @getmunin/db@3.0.0
  - @getmunin/core@3.0.0
  - @getmunin/bootstrap@3.0.0
  - @getmunin/mcp-toolkit@3.0.0
  - @getmunin/types@3.0.0

## 2.5.1

### Patch Changes

- @getmunin/core@2.5.1
- @getmunin/db@2.5.1
- @getmunin/types@2.5.1
- @getmunin/mcp-toolkit@2.5.1
- @getmunin/bootstrap@2.5.1

## 2.5.0

### Patch Changes

- @getmunin/core@2.5.0
- @getmunin/db@2.5.0
- @getmunin/types@2.5.0
- @getmunin/mcp-toolkit@2.5.0
- @getmunin/bootstrap@2.5.0

## 2.4.0

### Minor Changes

- 009846d: feat(oauth): RFC 8707 resource indicators (Phase 3)

  OAuth-issued access tokens are now bound to a resource URL (`<MUNIN_PUBLIC_URL>/mcp`). The `AuthGuard` enforces audience match: a token whose `audience` doesn't equal the request's resource is rejected with 401.

  `@getmunin/core`: `ResolvedCredential` gains an `audience` field. `CredentialResolver.resolveBearerToken()` populates it for OAuth-issued tokens (`oauth_access_tokens` lookups) and leaves it undefined for API keys + delegated tokens (which bypass audience binding because the issuer is the resource server).

  `@getmunin/backend-core`: `OAuthResourceController` advertises `resource_indicators_supported: true` in the protected-resource metadata. `AuthGuard.canActivate()` rejects credentials whose `audience` doesn't match `mcpResourceUrl()` for `/mcp/*` requests, with the same `WWW-Authenticate` header semantics from Phase 1.

  Single-resource simplification for v1: every OAuth token is bound to the MCP resource URL, computed from `MUNIN_PUBLIC_URL`. When a second resource ships, the binding becomes per-token (set at issuance from the `resource` parameter in the authorize / token request).

### Patch Changes

- Updated dependencies [009846d]
  - @getmunin/core@2.4.0
  - @getmunin/bootstrap@2.4.0
  - @getmunin/mcp-toolkit@2.4.0
  - @getmunin/db@2.4.0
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

- Updated dependencies [d07dc99]
  - @getmunin/db@2.3.0
  - @getmunin/core@2.3.0
  - @getmunin/bootstrap@2.3.0
  - @getmunin/mcp-toolkit@2.3.0
  - @getmunin/types@2.3.0

## 2.2.0

### Minor Changes

- f4515d8: feat(oauth): MCP resource discovery + WWW-Authenticate (Phase 1)

  First step toward MCP-spec OAuth 2.1 compliance:
  - New `GET /.well-known/oauth-protected-resource` (RFC 9728) describing the `/mcp` resource: where it lives, which authorization servers can issue tokens for it, supported scopes (`mcp:tools`, `mcp:admin`, `mcp:self_service`, `kb:read`, `conv:write`, …), bearer transport.
  - `AuthGuard` emits `WWW-Authenticate: Bearer resource_metadata="…"` on 401 responses for `/mcp/*` requests, per the MCP authorization spec. Other authenticated routes are unchanged.
  - New `OAuthModule` exported from `@getmunin/backend-core` so cloud picks it up automatically.

  This phase publishes the resource-side metadata. The authorization server endpoints (Better-Auth `oidcProvider`, RFC 8707 resource indicators, consent UI) come in subsequent phases. Existing API key + delegated token flows are untouched.

### Patch Changes

- @getmunin/core@2.2.0
- @getmunin/db@2.2.0
- @getmunin/types@2.2.0
- @getmunin/mcp-toolkit@2.2.0
- @getmunin/bootstrap@2.2.0

## 2.1.0

### Minor Changes

- f9ecaa9: feat(widget): in-tree chat widget — drop-in `<script>` for self-hosted Munin

  Self-hosted Munin now serves a first-party browser chat widget directly
  at `https://<host>/widget.js`. Operators don't need a token-mint proxy,
  a separate hosting target, or the old `chat-widget-vanilla` example —
  they create a chat-widget channel in the dashboard, copy the embed
  snippet from **Settings → Channels → Embed snippet**, and paste it on
  their site.

  **`@getmunin/backend-core`**
  - Per-channel `identityVerificationSecret` + `requireVerifiedIdentity`
    flag on `WidgetChannelConfig`. The secret is generated at channel
    creation, surfaced once via `conv_widget_create_channel`, and rotatable
    via the new `conv_widget_rotate_identity_secret` MCP tool.
  - `verifyIdentity()` runs on every widget request: timing-safe HMAC check
    on the `(verifiedExternalId, userHash)` pair against the channel's
    secret. Failures collapse to a single `403 identity_verification_failed`
    so callers can't distinguish failure modes by status or timing.
  - `originAllowlist` is now enforced on `POST /api/v1/widget/messages` —
    browser callers must declare an `Origin` on the channel's allowlist;
    server-to-server callers (no `Origin`) pass through unchanged.
  - New `GET /api/v1/widget/messages?since=` endpoint for WS-reconnect
    backfill. Capped at 100, returns `hasMore`. Verified mode binds the
    result set to the requester's externalId (mismatch returns empty
    rather than 403 to avoid leaking session existence).
  - `RealtimeGateway` learns a `widget` subscription type. Widget keys
    authenticate at upgrade with origin-allowlist + HMAC identity gates;
    subscriptions are scoped to `widget:<channelId>:<sessionId>`.
    Operator-side replies fan out via a per-connection conversation-meta
    cache, no upstream emit-site changes needed.
  - Bidirectional `typing` events: visitor ↔ operator, server-side throttle
    of 1 broadcast per 1.5 s per (sender, conversation), 5 s auto-clear if
    the sender goes silent. `requireVerifiedIdentity` is honored for both
    sides.
  - Inbound WS frames capped at 64 KB.
  - Backend serves the bundle: `GET /widget/<sha>.js` is immutable
    (`max-age=31536000, immutable`); `GET /widget.js` is a 302 redirect to
    the current sha with `max-age=300, must-revalidate`. The redirect
    target is read from `manifest.json` and refreshed on file mtime change
    so deploy-time swaps propagate without restart. Path traversal is
    blocked; missing manifest yields 503 `no-store`.
  - Visitor-message body capped at 1000 chars (`role: end_user`); operator
    / agent / system messages keep the prior 50K cap.
  - New REST surface for the dashboard: `requireVerifiedIdentity` on the
    create/update bodies and `POST .../widget/:id/rotate-identity-secret`.

  **`@getmunin/dashboard-pages`**
  - The Channels page now surfaces the identity-verification secret on
    channel creation alongside the widget API key (one combined callout,
    shown once).
  - New per-chat-channel actions: **Embed snippet** (a dialog with a
    copyable `<script>` tag pre-filled with the dashboard origin and
    channel id, plus tabbed Node / Ruby / PHP / Python snippets for
    computing `data-user-hash` server-side) and **Rotate identity secret**.

  **Companion changes**
  - A new `@getmunin/chat-widget` workspace package (private, deployable
    artifact like `apps/backend` and `apps/web`; not published to npm)
    hosts the widget source. Built as a single content-hashed IIFE bundle
    via Vite, copied into `apps/backend/public/widget/` by a `prebuild`
    step.
  - The standalone `chat-widget-vanilla` example in the `munin-examples`
    repo is removed — the dashboard's embed snippet replaces it.

### Patch Changes

- @getmunin/core@2.1.0
- @getmunin/db@2.1.0
- @getmunin/types@2.1.0
- @getmunin/mcp-toolkit@2.1.0
- @getmunin/bootstrap@2.1.0

## 2.0.0

### Patch Changes

- @getmunin/core@2.0.0
- @getmunin/db@2.0.0
- @getmunin/types@2.0.0
- @getmunin/mcp-toolkit@2.0.0
- @getmunin/bootstrap@2.0.0

## 1.0.0

### Major Changes

- dc34579: refactor(api)!: version every JSON endpoint under /api/v1

  Pre-launch cleanup of the HTTP API surface. Stamps `/api/v1/...` on
  every JSON endpoint and locks in conventions before any external
  client embeds a URL.

  **Breaking** for every API consumer. Excluded paths are unchanged:
  `/healthz`, `/readyz`, `/version`, `/auth/*`, `/static/assets/*`, and
  `/mcp` (which lives on the `mcp.getmunin.com` subdomain in production
  and uses the host as its namespace).

  Notable structural moves:
  - `/whoami` → `/api/v1/whoami`
  - `/api/audit-log` → `/api/v1/admin/audit-logs` (admin-prefixed, plural)
  - `/api/orgs/me/memberships` → `/api/v1/me/memberships` (it lists the user's orgs, not the active org's data)
  - `/api/end-user/conversations/...` → `/api/v1/end-users/me/conversations/...`
  - `/api/conv/...` → `/api/v1/conversations/...` (abbreviation spelled out)
  - `/api/conv/widget/messages` → `/api/v1/widget/messages` (avoids a `:id` collision with `/api/v1/conversations/:id/messages`)
  - `/api/curator/jobs` → `/api/v1/curation/jobs`
  - `/api/inbox/queue` → `/api/v1/inbox`
  - `/api/cms/v1/...` → `/api/v1/cms/...` (collapsed inner version)
  - `/api/realtime` (WebSocket) → `/api/v1/realtime`
  - `/api/delegated-token` → `/api/v1/tokens/delegated`

  Verb fixes:
  - `POST /api/tokens/:id/revoke` → `DELETE /api/v1/tokens/:id`
  - `POST /api/conv/channels/widget/:id` (update) → `PATCH /api/v1/conversations/channels/widget/:id`
  - `POST /api/crm/segments/:id` (update) → `PATCH /api/v1/crm/segments/:id`
  - `DELETE /api/kb/curation/candidates/:id` (dismiss) → `POST .../candidates/:id/dismiss`

  `api-keys` and `tokens` stay as separate sibling resources because they map to different DB tables (`schema.apiKeys` vs `schema.tokens`); delegated-token mint moves under `/tokens/delegated` since it writes to `schema.tokens`.

### Patch Changes

- @getmunin/core@1.0.0
- @getmunin/db@1.0.0
- @getmunin/types@1.0.0
- @getmunin/mcp-toolkit@1.0.0
- @getmunin/bootstrap@1.0.0

## 0.25.0

### Patch Changes

- @getmunin/core@0.25.0
- @getmunin/db@0.25.0
- @getmunin/types@0.25.0
- @getmunin/mcp-toolkit@0.25.0
- @getmunin/bootstrap@0.25.0

## 0.24.1

### Patch Changes

- @getmunin/core@0.24.1
- @getmunin/db@0.24.1
- @getmunin/types@0.24.1
- @getmunin/mcp-toolkit@0.24.1
- @getmunin/bootstrap@0.24.1

## 0.24.0

### Patch Changes

- @getmunin/core@0.24.0
- @getmunin/db@0.24.0
- @getmunin/types@0.24.0
- @getmunin/mcp-toolkit@0.24.0
- @getmunin/bootstrap@0.24.0

## 0.23.3

### Patch Changes

- @getmunin/core@0.23.3
- @getmunin/db@0.23.3
- @getmunin/types@0.23.3
- @getmunin/mcp-toolkit@0.23.3
- @getmunin/bootstrap@0.23.3

## 0.23.2

### Patch Changes

- b9b5968: Fix self-service agent detection in realtime gateway. The dashboard's "agent connected" indicator was checking `actor.audiences.includes('self_service')` — but OSS admin API keys default to `['admin']` only (cloud mints runner keys with both audiences as a flag). Self-hosters running `@getmunin/agent-runtime` against their local Munin saw "no agent connected" even with chat working fine.

  Drop the audience overlay. A live WebSocket subscriber that isn't an end-user-agent token _is_ the runner — there's no other admin caller that opens a sustained WS in OSS (dashboard uses session cookies, control-plane scripts don't subscribe). Removes the OSS/cloud asymmetry. No migration needed; existing keys work immediately.
  - @getmunin/core@0.23.2
  - @getmunin/db@0.23.2
  - @getmunin/types@0.23.2
  - @getmunin/mcp-toolkit@0.23.2
  - @getmunin/bootstrap@0.23.2

## 0.23.1

### Patch Changes

- 4ff9c11: Remove dashboard outreach campaigns config page. Campaign CRUD now lives only via the admin MCP tools (`outreach_create_campaign`, `outreach_update_campaign`, `outreach_list_campaigns`, `outreach_get_campaign`) — agent-native setup, dashboard-native review. Drops the `/dashboard/settings/outreach` route, the `OutreachCampaignsPage` export, and the `/api/outreach/campaigns` REST controller. The Review tab (`OutreachDraftsTab`) and `/api/outreach/proposals` are unaffected.
  - @getmunin/core@0.23.1
  - @getmunin/db@0.23.1
  - @getmunin/types@0.23.1
  - @getmunin/mcp-toolkit@0.23.1
  - @getmunin/bootstrap@0.23.1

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

- Updated dependencies [88b1bc3]
  - @getmunin/db@0.23.0
  - @getmunin/bootstrap@0.23.0
  - @getmunin/core@0.23.0
  - @getmunin/mcp-toolkit@0.23.0
  - @getmunin/types@0.23.0

## 0.22.0

### Minor Changes

- 355856a: CRM contact-extract curator — auto-applied per-conversation contact creation from chat.

  When a conversation is `changeStatus`'d to `closed`, `ConvService` now enqueues a `skill://crm/contact-extract` curator job (dedupe-keyed by conversation id). The skill runs once per closed conversation, reads the thread, extracts identifying info volunteered by the end-user (name, email, phone, title, company), dedupes via `crm_find_contact`, then either `crm_create_contact` (new visitor) or `crm_update_contact` (backfills empty fields only — never overwrites human-curated data) with the conversation's `endUserId` linking the contact back to its participant. Tagged `from-chat` so operators can filter contacts that arrived this way.

  **Auto-apply, not propose.** The data source is the user's own typed message — qualitatively different from KB curation, where the curator drafts new factual claims (LLM hallucination risk → must propose). For contact extraction the agent transcribes what the user said; if it's wrong the operator dismisses via the existing CRM list. No new Review tab, no proposal table.

  **Composes with existing `skill://crm/hygiene`.** The hygiene curator runs weekly across the whole population and proposes merges for any duplicates this per-conversation extraction misses (e.g. visitor gives email in conv #1 and phone in conv #2 with no overlap). Different windows, different scope, complementary.

  **Scope filtering:** the skill skips silently when the conversation has no `endUserId`, when nothing identifying was said, or when the linked contact already has email + phone + name populated.

  Sidecar `toolPrefixesFor()` updated to allow `['conv_', 'crm_']` for the new skill. The cloud's `AgentRunnerService.toolPrefixesFor()` needs the same one-line addition (separate cloud PR after this OSS release).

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

- 355856a: Fill in missing webhook / activity-log events across CRM, end-users, and API keys.

  Before: the dashboard's Activity log subtitle promised "every conversation message, status change, handover, KB write, **and CRM update** as it happens", but the CRM service only ever emitted events for merge proposals — `crm_create_contact`, `crm_update_contact`, deal moves, and activity logs all wrote silently. The end-users and API keys controllers similarly emitted nothing — surprising for surfaces a SIEM / audit consumer would specifically want to subscribe to.

  Now emitting:
  - **CRM** — `crm.contact.created`, `crm.contact.updated`, `crm.company.created`, `crm.deal.created`, `crm.deal.stage_changed` (with `winLoss` + `closedAt` on terminal transitions), `crm.activity.logged`. Existing `crm.merge_proposal.{proposed,applied,dismissed}` unchanged.
  - **End-users** — `end_user.created` on first-touch find-or-create. `end_user.tokens_revoked` on `/revoke-tokens` (security-relevant).
  - **API keys** — `api_key.minted` on POST, `api_key.revoked` on DELETE. The kind of event a SIEM webhook subscriber actually wants.

  All events flow through the same `WebhookDispatcher` already used by the conv / kb / cms modules — they land in the `events` table for the dashboard Activity log and ride the existing realtime + webhook delivery path. No new tables, no new routes; just plugging holes.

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

- Updated dependencies [355856a]
- Updated dependencies [ebda56e]
  - @getmunin/core@0.22.0
  - @getmunin/db@0.22.0
  - @getmunin/bootstrap@0.22.0
  - @getmunin/mcp-toolkit@0.22.0
  - @getmunin/types@0.22.0

## 0.21.0

### Minor Changes

- 914477f: Staff messages now atomically take over the conversation.

  **Backend** — `ConvService.sendMessage` auto-acquires a `ConversationClaim` whenever a non-internal user-authored message lands. Existing claims by the same user are refreshed; claims held by _other_ users no-op rather than throwing — the staff member already replying is implicitly the holder. The handover guard previously rejected any write where `actor.type === 'end_user_agent' || authorType === 'agent'`; that was too broad and blocked the chat-widget surface (which posts as `end_user_agent` on behalf of the end-user). The check is now strictly `authorType === 'agent'`, which is the only write type the claim guard exists to gate.

  **Agent runtime** — `shouldRespond` previously deferred whenever any prior `user`-authored message existed in the transcript. That was a coarse stand-in for "is a human handling this?" and it stayed sticky forever. The check now reads the conversation's `claim`: if `claim.holderType === 'user'`, defer until the holder releases (claims have a TTL, so this self-heals).

  The combined effect: a human reply takes the conversation, the AI silently steps back, and a "Release" action (or claim TTL expiry) hands it back. End-user follow-ups during the held window still go through, but the AI no longer races the human on the reply.

  `ConversationDetail` (returned by `MuninRestClient.getConversation`) gains a `claim: { holderType, holderId, expiresAt } | null` field so any agent-runtime consumer can read the same signal.

- 914477f: Channels can now be created and managed from the dashboard.

  **Backend** — new REST controller at `/api/conv/channels`:
  - `GET /` — list widget + email channels for the org.
  - `POST /widget` — create a chat-widget channel; mints and returns a one-shot `mn_widget_*` API key bound to the channel and origin allowlist.
  - `POST /widget/:id` — update name / origin allowlist / display name.
  - `POST /widget/:id/rotate-key` — revoke prior keys and mint a new one (one-shot return).
  - `POST /email` — create an email channel with operator-supplied SMTP credentials and optional IMAP for inbound. Passwords are encrypted at rest.
  - `POST /email/:id/test` — verify SMTP/IMAP credentials before enabling.

  Munin doesn't ship a built-in mailer; email channels require operator-provided SMTP, matching the OSS posture for outbound on every other surface.

  **Dashboard** — new "Channels" entry under Settings with an "Add channel" dropdown (chat widget / email). Each option opens a dedicated dialog. Widget cards expose the bound key on creation and rotation; email cards expose a "Test" button. Norwegian (`nb`) translations included.

- 914477f: Unified Review surface for KB suggestions and CRM merges, with structured-field-driven curation candidates.

  **Dashboard** — replaces the standalone `/dashboard/crm-merge-proposals` page (now redirects) with `/dashboard/review`, a tabbed page combining KB suggestions and CRM merges. Tab counts update live from `kb.*` and `crm.merge_proposal.*` realtime events; the home overview backlog rows for both queues now link into Review. The KB tab renders each candidate's body as markdown (via `react-markdown`, peer dep) inside a `prose` block; `h1`–`h6` are flattened to bold paragraphs so the body never visually competes with the candidate title. Each card has its own "Publish to:" picker pre-selected to the candidate's proposed target space, with a per-card override.

  **Backend — KB candidate DTO** — new structured fields on the curation candidate response:
  - `proposedTargetSpaceSlug: string | null` — extracted from the candidate's `target:<slug>` tag.
  - `sourceConversationId: string | null` — extracted from the `source:<id>` tag.

  Two new service methods (`KbService.listCurationCandidates`, `KbService.getCurationCandidate`) return these fields directly so the dashboard never has to regex over body prose. New REST routes at `/api/kb/curation/candidates` (list/get/publish/dismiss) and `/api/kb/spaces` (list) back the new UI. The "Source conversation / Proposed target space" footer that `proposeCurationCandidate` used to splice into the body is gone — the tags carry the same data and the structured fields surface it.

  **KB curation skill prompt** — Step 4 now sets explicit formatting rules for candidate bodies: subject is the title, body is plain prose with bold/italic/inline-code/short bullets allowed, **no `#`/`##`/`###` headings**, no JSON-escaping the body string, no tables/HTML/images. The "Drafted from conversation …" footer example is gone (now redundant with structured fields). This makes review-UI rendering predictable and prevents big duplicate-of-title H1s in the body.

  **UI fix** — `TabsTrigger` previously used `data-[selected]:` for the active-tab styling, but `@base-ui/react` Tabs emit `data-active`. The selected pill never highlighted. Fixed.

### Patch Changes

- @getmunin/core@0.21.0
- @getmunin/db@0.21.0
- @getmunin/types@0.21.0
- @getmunin/mcp-toolkit@0.21.0
- @getmunin/bootstrap@0.21.0

## 0.20.0

### Patch Changes

- @getmunin/core@0.20.0
- @getmunin/db@0.20.0
- @getmunin/types@0.20.0
- @getmunin/mcp-toolkit@0.20.0
- @getmunin/bootstrap@0.20.0

## 0.19.0

### Minor Changes

- d5cd41a: Adds `runSkillPass(opts)` to `@getmunin/agent-runtime` — a single-shot primitive that opens admin MCP against a Munin instance, reads a `skill://...` resource, and invokes `runAgent` with the skill body as system prompt and a caller-supplied user prompt. Returns `{ ok, toolCalls, totalTokens, finishReason, replyText }` or `{ ok: false, skipped: <reason> }`. Replaces the duplicated curator-pass plumbing that lives in both `munin-cloud/packages/curator-runner/src/scheduled-skill-runner.ts` and the OSS `scripts/curator-runner.mjs` — both can now import this primitive.

  Adds `onHandoverResolved` callback to `createRealtimeClient`. Parses `conversation.handover_resolved` events emitted by `conv.service.ts` when a human teammate's reply clears the `needsHumanAttention` flag. Payload: `{ conversationId, messageId, authorType }`. Wired up so the OSS sidecar can run KB curation per-handover (event-driven, scoped to one conversation) instead of waiting for a daily batch sweep.

  Updates `skill://kb/curation` to document a per-conversation mode: when the user prompt names a single `conversationId`, the agent skips `conv_list_conversations` and goes straight to that one conversation's (question, human-reply) pair. Batch mode stays the default. Same skill, two invocation patterns — no second skill needed.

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

- Updated dependencies [f57a86b]
  - @getmunin/db@0.19.0
  - @getmunin/bootstrap@0.19.0
  - @getmunin/core@0.19.0
  - @getmunin/mcp-toolkit@0.19.0
  - @getmunin/types@0.19.0

## 0.18.0

### Minor Changes

- c996596: Fixes the dashboard timeline ordering when a self-service AI agent calls handover mid-turn. Previously the system note ("Agent requested handover: …") was inserted during the LLM tool-call execution, _before_ the agent's user-facing reply was posted, so the dashboard's chronological message list read: question → system note → reply. The agent's reply (`authorType=agent`) also auto-cleared the just-set `needs_human_attention` flag, so the conversation never stuck as flagged.

  Now:
  - `requestHandover` accepts `postSystemNote?: boolean` (default `true` for backwards compat — admin paths still get the note synchronously). The self-service `conv_request_handover_in_my_conversation` tool wrapper passes `false`, so the AI's tool-call only sets the flag.
  - `sendMessage` accepts `preserveAttention?: boolean`, plumbed through `POST /api/conversations/:id/messages` `ReplyBody`. When set, the message insert won't auto-clear the attention flag.
  - `MuninRestClient.postAgentMessage` accepts `{ preserveAttention?: boolean }`. New `postInternalNote(conversationId, body)` posts `internal: true` notes via the existing reply endpoint.
  - `conversation-handler.ts` detects handover (LLM tool-call OR audit dispatch), captures the reason, posts the visible reply with `preserveAttention: true`, then posts the internal note as a follow-up. Result for the operator: question → reply → system note, with the flag staying set.
  - The retry-exhausted handover path also posts a system note explaining the cause.

  Also includes scope and audit fixes that surfaced together:
  - `mintDelegatedToken` now requests `['conv:read', 'conv:write', 'kb:read', 'crm:read']` so the audit's force-call of `conv_request_handover_in_my_conversation` (and other self-service tools) actually has the scopes the backend gates them on. Previously the call was silently denied with `missing_scope:conv:write`.
  - The audit pass skips `response_format: { type: 'json_object' }` when the provider base URL is Anthropic's (Anthropic only accepts `json_schema`). The verdict parser already handles prose-wrapped JSON via `extractFirstJsonObject`, so dropping strict mode for Anthropic doesn't hurt parsing.
  - The conversation context (the actual `conversationId`) is now appended to the system prompt so the LLM has the real value to pass to tools that ask for it, instead of hallucinating `"current"`.

### Patch Changes

- @getmunin/core@0.18.0
- @getmunin/db@0.18.0
- @getmunin/types@0.18.0
- @getmunin/mcp-toolkit@0.18.0
- @getmunin/bootstrap@0.18.0

## 0.17.0

### Minor Changes

- db26079: Adds a self-service-agent availability indicator to the dashboard. The realtime gateway now tracks live subscribers whose audiences include `self_service` (excluding end-user widgets) per org. New endpoint `GET /api/overview/agent-status` returns `{ selfServiceAgentSubscriberCount, lastInboundEndUserMessageAt, lastAgentMessageAt }`. Overview page renders a card showing connected/not-connected, and surfaces a warning state when there's no agent connected and end-user messages are unanswered. Solves the OSS bootstrapping confusion where a self-hoster's chat widget delivers messages into the void with no UI signal that nothing is listening on the agent side.

  Adds an `audiences` jsonb column on `api_keys` (default `['admin']`) and the credential resolver now reads it instead of hardcoding the audience set. This lets a key be minted with `audiences: ['admin', 'self_service']` so its realtime subscriptions are recognised as self-service-agent connections. Backwards compatible — existing rows default to admin-only.

### Patch Changes

- Updated dependencies [db26079]
  - @getmunin/core@0.17.0
  - @getmunin/db@0.17.0
  - @getmunin/bootstrap@0.17.0
  - @getmunin/mcp-toolkit@0.17.0
  - @getmunin/types@0.17.0

## 0.16.1

### Patch Changes

- Updated dependencies [cd2ba29]
  - @getmunin/db@0.16.1
  - @getmunin/bootstrap@0.16.1
  - @getmunin/core@0.16.1
  - @getmunin/mcp-toolkit@0.16.1
  - @getmunin/types@0.16.1

## 0.16.0

### Minor Changes

- b130ed7: `crm_apply_merge_proposal` now atomically reassigns the duplicate's activities (`crm_activities.contact_id`), deals (`crm_deals.primary_contact_id`), and contact-typed relationships (`crm_relationships.from_id`/`to_id` where the type is `contact`) onto the keeper inside the same transaction. The duplicate's `endUserId` transfers to the keeper if the keeper had none; otherwise it's cleared on the duplicate. The previously-documented limitation that "activities and deals stay on the original contactId" is gone.

  Adds webhook + realtime events for merge proposals: `crm.merge_proposal.proposed`, `crm.merge_proposal.applied`, `crm.merge_proposal.dismissed`. The dashboard review queue can now subscribe via the existing realtime gateway instead of polling `/api/overview/backlog`.

  New `skill://cms/stale-content-review` walks an admin agent through a periodic stale-content audit (drafts, unrefreshed published entries, orphaned assets) and produces a structured action report. v1 is propose-only — no persistent inbox; the operator reviews the curator-runner's reply and acts via the existing `cms_*` tools.

- 109e723: Adds a CRM merge proposals review page to the dashboard. New REST controller exposes `GET /api/crm/merge-proposals`, `GET /api/crm/merge-proposals/:id`, `POST /api/crm/merge-proposals/:id/apply`, `POST /api/crm/merge-proposals/:id/dismiss` so the dashboard can list pending proposals and resolve them with one click. The page subscribes to the new `crm.merge_proposal.*` realtime events so the queue updates without polling, and falls back to a 60s poll. The "Needs attention" backlog tile gets a CRM merge counter that links to the page; nav adds a top-level "CRM merges" entry. en + nb i18n strings included.

### Patch Changes

- @getmunin/core@0.16.0
- @getmunin/db@0.16.0
- @getmunin/types@0.16.0
- @getmunin/mcp-toolkit@0.16.0
- @getmunin/bootstrap@0.16.0

## 0.15.0

### Minor Changes

- 2bca7b3: Add a post-turn audit pass that reads (last user message, agent reply, tool
  names called this turn, the org's topic catalog) and returns a structured
  list of follow-up actions for the runtime to dispatch. Catches the common
  LLM failure mode where the agent's text says "let me flag this for a
  teammate" but no handover tool was actually called, plus generalizes to
  other automatic moves the runtime should make on the conversation.

  Action types supported today:
  - `request_handover` — reply implies handover but no handover tool was
    called. Force-calls `conv_request_handover_in_my_conversation` via the
    per-conversation delegated MCP.
  - `close_conversation` — end-user clearly said "thanks, that's all".
    Calls `POST /api/conversations/:id/status` with `status: closed`.
  - `snooze_conversation` — user asked to be followed up later. Same
    endpoint with `status: snoozed` + `snoozeUntil = now + untilHours`.
  - `mark_spam` — user message is automated / promotional / off-topic.
    Same endpoint with `status: spam`.
  - `set_topic` — picks one of the org's existing topic slugs. Calls a new
    endpoint `POST /api/conversations/:id/topic`.

  Audit dispatch routes via the existing admin REST client the handler
  already holds (it's how the handler fetches history and posts replies).
  No new MCP factory needed — the runner doesn't have to wire anything up.
  The only new dep on the handler side is three more methods on
  `MuninRestClient` (`changeStatus`, `setTopic`, `listTopics`) which the
  package's `createMuninRestClient` factory implements against the new
  backend endpoints.

  OSS backend-core adds:
  - New admin tool `conv_set_topic({ conversationId, topicId | null })` for
    any admin agent (Claude Desktop, the cloud curator) that wants to apply
    topics from MCP.
  - New REST endpoints `POST /api/conversations/:id/topic` and
    `GET /api/conversations/topics` (admin) — both wrap existing service
    methods.

  The audit only ever picks topic slugs from the catalog the runtime fetched
  via `rest.listTopics()`; the LLM cannot invent slugs (parser drops
  anything not in the catalog).

  Failure mode is fail-open: provider errors or unparseable JSON return
  `{ actions: [] }` so a misbehaving audit cannot silence real replies.

  New `@getmunin/agent-runtime` exports: `auditConversation`, types
  `AuditAction`, `AuditConversationArgs`, `AuditTopic`, `AuditVerdict`,
  `ConversationStatus`, `ConversationTopic`. New `HandlerConfig` fields:
  `auditEnabled?: boolean` (default true), `auditModel?: string`. New
  `AgentConfig` field: `responseFormat?: 'json_object'`.

- b7b7644: CRM merge proposals: new `crm_merge_proposals` table (migration `0007`) plus four admin MCP tools — `crm_propose_merge_candidate`, `crm_list_merge_proposals`, `crm_apply_merge_proposal`, `crm_dismiss_merge_proposal`. New `skill://crm/hygiene` walks an admin agent through filing structured proposals; `crm_apply_merge_proposal` atomically copies the recommended patch onto the keeper, archives the duplicate (`dedup-archived-YYYY-MM` tag + `customFields.mergedInto` + `doNotContact`), and marks the proposal applied. Pending proposals are unique per `(orgId, contactA, contactB)` pair so re-running the curator is idempotent. `OverviewBacklog` now exposes `crmMergeProposalsPending` for the dashboard backlog card.

### Patch Changes

- Updated dependencies [b7b7644]
  - @getmunin/db@0.15.0
  - @getmunin/bootstrap@0.15.0
  - @getmunin/core@0.15.0
  - @getmunin/mcp-toolkit@0.15.0
  - @getmunin/types@0.15.0

## 0.14.0

### Patch Changes

- @getmunin/core@0.14.0
- @getmunin/db@0.14.0
- @getmunin/types@0.14.0
- @getmunin/mcp-toolkit@0.14.0
- @getmunin/bootstrap@0.14.0

## 0.13.0

### Minor Changes

- a61dd11: Add a "Needs attention" backlog card to the dashboard overview, plus a
  small `/api/overview/backlog` aggregator that returns counts of items
  across modules waiting on human or admin-agent attention.

  The card is a _signal_, not a CRUD surface — it tells the operator
  what to attend to (open conversations needing handover, KB curation
  candidates pending review) but the actual work still happens through
  the connected admin agent. This keeps the dashboard on-thesis ("the
  agent is the UI") while still giving operators a single place to see
  the backlog grow and shrink.

  Today the card surfaces:
  - conversations with `needsHumanAttention = true`
  - KB documents in the `kb-curation-inbox` space tagged `candidate`

  Future modules (CRM dirty-data, CMS stale-content, …) can extend the
  endpoint shape without controller refactoring — it returns a flat
  `{ key: count }` object.

### Patch Changes

- @getmunin/core@0.13.0
- @getmunin/db@0.13.0
- @getmunin/types@0.13.0
- @getmunin/mcp-toolkit@0.13.0
- @getmunin/bootstrap@0.13.0

## 0.12.0

### Minor Changes

- d391104: Add the agent-native primitives for closing the curation loop: when the
  self-service agent flags a conversation for handover and a human reply
  later clears the flag, that (question, answer) pair should eventually
  become a KB document so the next end-user gets a real answer instead of
  another handover.

  This change ships the primitives — the actual curation work happens
  through the operator's connected admin agent following the new skill.
  - New skill: `skill://kb/curation` — the procedure an admin agent
    follows to turn resolved-handover conversations into draft KB docs.
  - New admin tool: `kb_propose_curation_candidate({ subject, draftBody,
sourceConversationId?, sourceMessageIds?, proposedTargetSpaceSlug? })`.
    Lazily creates the `kb-curation-inbox` KB space (audience: admin) on
    first call, then files the draft as a KB document tagged
    `curation`/`candidate`. Source conversation traceability lands in the
    body footer.
  - New admin tool: `kb_publish_curation_candidate({ candidateDocumentId,
targetSpaceSlug, audiences? })` — promotes a reviewed candidate into
    a target space, drops the candidate tags, defaults audiences to
    `['admin', 'self_service']` so the self-service agent can find it.
  - New realtime event: `conversation.handover_resolved` — emitted when
    `convConversations.needsHumanAttention` flips from true to false via
    a non-internal user/agent message. Payload: `{ conversationId,
messageId, authorType }`. Currently consumed by no one in OSS; a
    follow-up cloud curator runner will subscribe to drive auto-curation
    passes.

  No CRUD UI for the curation inbox — candidates are reviewed via the
  agent (or the existing `kb_list_documents` tool with `tag: 'candidate'`).
  The dashboard's overview card (PR-B) surfaces the _count_ of pending
  candidates as an operational signal.

### Patch Changes

- dafbd5b: Fix the AuthGuard and RealtimeGateway routing delegated end-user tokens
  (`mn_dlg_*`) to `resolveApiKey` because they match the generic
  `mn_<kind>_*` shape. `resolveApiKey` only queries the `api_keys` table,
  so delegated tokens never resolved and every protected endpoint
  (including `/mcp` and `/api/realtime`) returned 401 when called with a
  freshly minted delegated token.

  Tokens with the `mn_dlg_` prefix now route to `resolveBearerToken`
  directly, which queries the `tokens` table where they actually live.

  The integration test fixtures were using bare 32-byte random tokens
  (no `mn_dlg_` prefix) for delegated-token cases, which masked the bug.
  Updated those fixtures to use `buildApiKey('dlg')` so they exercise the
  real prefix routing path.
  - @getmunin/core@0.12.0
  - @getmunin/db@0.12.0
  - @getmunin/types@0.12.0
  - @getmunin/mcp-toolkit@0.12.0
  - @getmunin/bootstrap@0.12.0

## 0.11.0

### Patch Changes

- @getmunin/core@0.11.0
- @getmunin/db@0.11.0
- @getmunin/types@0.11.0
- @getmunin/mcp-toolkit@0.11.0
- @getmunin/bootstrap@0.11.0

## 0.10.0

### Patch Changes

- @getmunin/core@0.10.0
- @getmunin/db@0.10.0
- @getmunin/types@0.10.0
- @getmunin/mcp-toolkit@0.10.0
- @getmunin/bootstrap@0.10.0

## 0.9.1

### Patch Changes

- @getmunin/core@0.9.1
- @getmunin/db@0.9.1
- @getmunin/types@0.9.1
- @getmunin/mcp-toolkit@0.9.1
- @getmunin/bootstrap@0.9.1

## Unreleased

### Major Changes

- **BREAKING:** Rename "runbooks" → "skills" across the MCP layer, public REST API, and dashboard. The MCP resource URI scheme changes from `runbook://<module>/<slug>` to `skill://<module>/<slug>`. The public REST mirror moves from `/api/public/runbooks{,/:module/:slug}` to `/api/public/skills{,/:module/:slug}`. The Nest providers `McpRunbookRegistryService` / `PublicRunbooksController` are renamed to `McpSkillRegistryService` / `PublicSkillsController`; `mcp-toolkit` exports `SkillRegistry` / `RegisteredSkill` in place of the runbook-named equivalents and the `createMcpServer` option `runbooks` is now `skills`. Per-module markdown directories move from `modules/<m>/runbooks/*.md` to `modules/<m>/skills/*.md`. A new top-level `modules/playbooks/skills/*.md` namespace is introduced for cross-module workflows; agents can find them at `skill://playbooks/<slug>`. No backwards-compat shims — clients must update URI prefixes and REST paths atomically.

## 0.9.0

### Patch Changes

- @getmunin/core@0.9.0
- @getmunin/db@0.9.0
- @getmunin/types@0.9.0
- @getmunin/mcp-toolkit@0.9.0
- @getmunin/bootstrap@0.9.0

## 0.8.0

### Minor Changes

- 26d3007: Add public REST endpoint `/api/public/runbooks` (list) + `/api/public/runbooks/:module/:slug` (read) so a marketing site can render runbooks server-side. Honors a `public: true|false` field in runbook frontmatter (default true). The same audience-filtered MCP `resources/list` + `resources/read` paths are unchanged. Also fixes runbook URI derivation so files inside `<module>/runbooks/*.md` produce `runbook://<module>/<slug>` (not `runbook://runbooks/<slug>`).

### Patch Changes

- Updated dependencies [26d3007]
  - @getmunin/mcp-toolkit@0.8.0
  - @getmunin/core@0.8.0
  - @getmunin/db@0.8.0
  - @getmunin/types@0.8.0
  - @getmunin/bootstrap@0.8.0

## 0.7.0

### Minor Changes

- 93c385a: Publish runbooks to connecting MCP agents via the spec's standard primitives.
  - `@getmunin/mcp-toolkit` adds `RunbookRegistry` (parallel to `McpToolRegistry`) and extends `createMcpServer` with optional `runbooks` and `instructions` fields. When runbooks are provided the server declares the `resources` capability and registers `resources/list` + `resources/read` handlers, audience-filtered the same way tools are.
  - `@getmunin/backend-core` ships a markdown runbook loader that scans `src/modules/**/runbooks/*.md` at boot, parses YAML frontmatter, and registers each into a `RunbookRegistry`. The MCP controller passes the registry plus an auto-generated `instructions` string into every per-request server.
  - Five starter runbooks: email-channel-setup, widget-onboarding, handoff-from-ai-agent, customer-onboarding, kb/import-from-google-docs.
  - Build step copies `*.md` from `src` to `dist` so runbooks ship inside the published tarball.

  Result: agents connecting to `/mcp` get a short orientation in their `initialize` response (`instructions` field) and can discover detailed workflow guides via `resources/list`.

### Patch Changes

- Updated dependencies [93c385a]
  - @getmunin/mcp-toolkit@0.7.0
  - @getmunin/core@0.7.0
  - @getmunin/db@0.7.0
  - @getmunin/types@0.7.0
  - @getmunin/bootstrap@0.7.0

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

- Updated dependencies [1aaaa24]
  - @getmunin/db@0.6.0
  - @getmunin/bootstrap@0.6.0
  - @getmunin/core@0.6.0
  - @getmunin/mcp-toolkit@0.6.0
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

- Updated dependencies [6506b10]
  - @getmunin/db@0.5.0
  - @getmunin/core@0.5.0
  - @getmunin/bootstrap@0.5.0
  - @getmunin/mcp-toolkit@0.5.0
  - @getmunin/types@0.5.0

## 0.4.0

### Minor Changes

- 9ef40a4: Upgrade NestJS to v11 (was v10). Patches GHSA-36xv-jgw5-4q75 (SSE field
  injection). Consumers of `@getmunin/backend-core` must upgrade their own
  `@nestjs/*` deps to `^11.x` and `express` to `^5.x`. Wildcard route paths
  must use the new path-to-regexp v8 syntax (e.g. `*splat` instead of `:rest(.*)`).

### Patch Changes

- @getmunin/core@0.4.0
- @getmunin/db@0.4.0
- @getmunin/types@0.4.0
- @getmunin/mcp-toolkit@0.4.0
- @getmunin/bootstrap@0.4.0

## 0.3.1

### Patch Changes

- fe8fd21: TenancyInterceptor: bypass RLS for `actor.type === 'partner'`.

  Partner actors (in a downstream package) operate across multiple orgs they
  provisioned. Their controllers filter manually by `partner_id`. OSS
  never produces `'partner'` actors, so this branch is dead code there.

- Updated dependencies [fe8fd21]
  - @getmunin/core@0.3.1
  - @getmunin/db@0.3.1
  - @getmunin/types@0.3.1
  - @getmunin/mcp-toolkit@0.3.1
  - @getmunin/bootstrap@0.3.1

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
  - @getmunin/core@0.3.0
  - @getmunin/db@0.3.0
  - @getmunin/types@0.3.0
  - @getmunin/mcp-toolkit@0.3.0
  - @getmunin/bootstrap@0.3.0

## 0.2.0

### Minor Changes

- f3abef4: Add cross-org switcher endpoint + UI.
  - New `GET /api/orgs/me/memberships` — list every org the caller is a member of (id, name, slug, role, isDefault).
  - New `PATCH /api/orgs/me/memberships/active` — flip `is_default` so the next session-cookie request resolves to the chosen org.
  - New `<OrgSwitcher />` component in `@getmunin/dashboard-pages` that wraps both endpoints. Cloud's dashboard layout renders it in the header.

  OSS (single-tenant) installs see exactly one membership and don't render a switcher.

### Patch Changes

- Updated dependencies [f3abef4]
  - @getmunin/core@0.2.0
  - @getmunin/db@0.2.0
  - @getmunin/types@0.2.0
  - @getmunin/mcp-toolkit@0.2.0
  - @getmunin/bootstrap@0.2.0
