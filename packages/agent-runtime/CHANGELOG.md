# @getmunin/agent-runtime

## 5.68.0

### Patch Changes

- @getmunin/core@5.68.0
  - @getmunin/types@5.68.0

## 5.67.0

### Patch Changes

- @getmunin/core@5.67.0
  - @getmunin/types@5.67.0

## 5.66.0

### Minor Changes

- 83bda9c: Background agent jobs use far fewer model tokens.

  - The weekly knowledge-base, contact clean-up and first-touch passes are only queued for organizations that have something new to process. The knowledge-base pass now names the conversations to review: ones where a person answered in the last 7 days and no earlier pass, pending candidate or decision covers that answer. A handover that was closed without a human answer, or answered with an unedited draft, is no longer reviewed. One pass covers at most 10 conversations; the server logs how many it left out.
  - Setting a topic and title, and extracting a contact when a conversation closes, start with the conversation already loaded and stop as soon as their writes succeed, so they usually need one model call instead of several.
  - Background jobs read a compact version of a conversation, without delivery state, repeated ids and empty fields. `conv_get_conversation` returns the same result as before to every other caller.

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

- 9fad0eb: Remove the unused `jsdom` dependency.
- f159aad: Website import reads each page in a separate worker with a time and memory limit. A page that takes too long is skipped and the import goes on with the next one. Each sitemap is read once, at most 15 sitemaps are fetched per import, and an import stops reading new pages after five minutes.
- Updated dependencies [83bda9c]
  - @getmunin/types@5.66.0
  - @getmunin/core@5.66.0

## 5.65.0

### Minor Changes

- ba1d85a: A custom MCP server can now ask the customer to verify who they are. When a tool result says `verification_required` and carries a link, Munin shows it as a button under the agent's reply in the chat widget and in email, and as a plain link in SMS and in the text part of an email. The label is written in the customer's language.

  The link is only used when it is `https` on the same host as the connection, and it is kept out of what the model reads. A reply that waits for approval keeps its button. The inbox shows that the draft has one, and a draft whose link has expired can no longer be sent.

- 1e1c9e1: A custom MCP server can tell Munin that the customer has finished verifying, and the agent answers the original question without waiting for a new message. The identity assertion carries a `verification_callback` token for the conversation, valid for 48 hours. The server sends it to `POST /v1/public/connectors/verification-finished` once the customer is verified.

  Munin adds a note to the conversation, reopens it if it was closed, and lets the agent look the question up again. The server's tool still decides whether the customer is verified. A repeated callback does nothing. Drafts, handover and conversations a person has taken over work as before. New event: `conversation.verification_finished`.

### Patch Changes

- Updated dependencies [2c9317e]
- Updated dependencies [ba1d85a]
- Updated dependencies [1e1c9e1]
  - @getmunin/types@5.65.0
  - @getmunin/core@5.65.0

## 5.64.0

### Patch Changes

- @getmunin/core@5.64.0
  - @getmunin/types@5.64.0

## 5.63.0

### Patch Changes

- Updated dependencies [c47ee86]
  - @getmunin/types@5.63.0
  - @getmunin/core@5.63.0

## 5.62.0

### Minor Changes

- 3d6459c: Background jobs now account for the tokens their failed attempts used. A skill pass that fails partway through reports the tokens it had already spent, the runner sends them with the failure, and `POST /v1/curator/jobs/:id/fail` accepts an optional `totalTokens`. A new `curator_jobs.spent_tokens` column adds up every attempt, failed and successful, while `last_total_tokens` keeps meaning the successful attempt. The migration backfills `spent_tokens` from `last_total_tokens`.

  The AI-tokens usage page ranks jobs by `spent_tokens`, so a job that failed before succeeding, or never succeeded, shows its full cost instead of leaving it under "Not attributed".

### Patch Changes

- @getmunin/core@5.62.0
  - @getmunin/types@5.62.0

## 5.61.1

### Patch Changes

- @getmunin/core@5.61.1
  - @getmunin/types@5.61.1

## 5.61.0

### Patch Changes

- @getmunin/core@5.61.0
  - @getmunin/types@5.61.0

## 5.60.0

### Patch Changes

- @getmunin/core@5.60.0
  - @getmunin/types@5.60.0

## 5.59.0

### Patch Changes

- @getmunin/core@5.59.0
  - @getmunin/types@5.59.0

## 5.58.0

### Patch Changes

- @getmunin/core@5.58.0
  - @getmunin/types@5.58.0

## 5.57.0

### Patch Changes

- @getmunin/core@5.57.0
  - @getmunin/types@5.57.0

## 5.56.1

### Patch Changes

- @getmunin/core@5.56.1
  - @getmunin/types@5.56.1

## 5.56.0

### Patch Changes

- e954c5e: Bump dependencies to their latest minor and patch releases, including better-auth 1.7.28, NestJS 12.6, React 19.3, nodemailer 10.6 and mailparser 3.15. No major versions change. `@nestjs/common` is held at exactly 12.6.0 because 12.6.1 types `applyDecorators` with a return value that TypeScript rejects as a method or class decorator. Norwegian mobile numbers now display as `+47 999 99 999` instead of in pairs, following libphonenumber's updated metadata.
- Updated dependencies [e954c5e]
- Updated dependencies [cc41f5f]
  - @getmunin/core@5.56.0
  - @getmunin/types@5.56.0

## 5.55.0

### Patch Changes

- @getmunin/core@5.55.0
  - @getmunin/types@5.55.0

## 5.54.2

### Patch Changes

- @getmunin/core@5.54.2
  - @getmunin/types@5.54.2

## 5.54.1

### Patch Changes

- @getmunin/core@5.54.1
  - @getmunin/types@5.54.1

## 5.54.0

### Patch Changes

- @getmunin/core@5.54.0
  - @getmunin/types@5.54.0

## 5.53.0

### Minor Changes

- ae0ae20: A take-over now holds a conversation until someone releases it, closes it or marks it spam, or another teammate takes it over. It used to lapse after 30 minutes: an operator would take over from Slack or the dashboard, ask the customer for photos, and when the customer answered an hour later the AI replied to them and paged for a handover nobody needed.

  `claims.expires_at` is now nullable (migration `0144_claims_held_until_released`), and null means "held until released". The dashboard's _Take over_ button, the Slack _Take over_ button and `POST /v1/conversations/:id/take-over` without `ttlMinutes` all create an open-ended hold. `ttlMinutes` still sets a timed claim. The implicit claim a user reply makes when nobody has taken over keeps its 30-minute window, now exported as `REPLY_CLAIM_TTL_MS`. Replying under a take-over no longer shortens the hold to that window.

  Type-level break: `expiresAt` on the claim DTOs (`GET /v1/conversations/:id`, the queue's `claim`, the take-over response), the `conversation.taken_over` webhook payload and `@getmunin/agent-runtime`'s `ConversationDetail.claim` is now `string | null`. Every reader of active claims goes through the new `claimIsActive()` predicate, so an open-ended hold counts in the inbox, roster, queue ordering and Slack status line.

### Patch Changes

- Updated dependencies [cf2d407]
  - @getmunin/types@5.53.0
  - @getmunin/core@5.53.0

## 5.52.1

### Patch Changes

- b05fa82: Update the MCP TypeScript SDK to 2.4.0 (`@modelcontextprotocol/node` 2.1.2), which moves `@hono/node-server` to 2.x and clears GHSA-rmxm-3fg6-px4f. Also raise the `joi` and `systeminformation` overrides past their published advisories.
- a8a095f: Tool calls a model writes into its reply as text now run instead of reaching the customer. Gemma 4 sometimes ends a reply with the call spelled out, for example `show_products(productRefs=["SL-V4-PIPE"])`, rather than making it through the API. The widget then showed that line to the customer, and the product cards never appeared. In a replay of three widget product questions against `gemma-4-26b-a4b-it`, 41 of 233 final replies did this, and changing thinking or temperature settings did not lower the rate.

  The agent loop now recognizes a call at the end of a reply in the Python-style form, in Gemma's native `call:name{…}` form (with or without its special tokens), and inside inline code or a trailing code fence. It runs the call as if the model had made it properly and removes it from the reply. Only tools offered in that turn are recognized, only when the calls are the last thing in the reply, and only when the arguments parse completely, so a reply that just mentions a tool is left alone. If the model writes nothing after the recovered call runs, the text before the call becomes the reply. Each recovery is logged with the model name, so it is visible how often a model needs it.

- @getmunin/core@5.52.1
  - @getmunin/types@5.52.1

## 5.52.0

### Patch Changes

- Updated dependencies [bfedd0b]
  - @getmunin/core@5.52.0
  - @getmunin/types@5.52.0

## 5.51.0

### Patch Changes

- Updated dependencies [965df22]
  - @getmunin/types@5.51.0
  - @getmunin/core@5.51.0

## 5.50.0

### Patch Changes

- @getmunin/core@5.50.0
  - @getmunin/types@5.50.0

## 5.49.0

### Patch Changes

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
  - @getmunin/core@5.49.0

## 5.48.4

### Patch Changes

- 0b22014: Close or snooze a conversation from the audit pass only once the reply has actually been sent.

  The audit ran its `close_conversation` / `snooze_conversation` actions before the reply went out. When the same turn assigned a topic whose automation is still draft-only, the send was refused and the reply was parked for review — but the conversation had already been closed, leaving a pending draft and a handover inside a resolved thread with no reply to the customer. Those two actions are now held until the send succeeds and dropped when the reply ends up parked, the same way a turn that starts in draft-only mode already withholds them.

- 0e9445b: Stop a late widget greeting from swallowing the agent's answer to the visitor's first message.

  When a visitor typed before the opening greeting was stored, the greet run was aborted but still posted: it was inside the audit pass, which ignores the abort signal, and nothing re-checked the signal before posting. The greeting then landed after the visitor's message, and the reply run's post was rejected as `agent_reply_race`, a terminal skip, so the question went unanswered with no handover.

  - Greet runs skip the audit pass, and every run re-checks its abort signal after the audit and before the greet fallback post.
  - Greetings are posted with `greeting: true` and stored with `metadata.kind = 'greeting'`. The server rejects a greeting with `greet_superseded` once the end user has written, and the runner treats that code as a terminal skip.
  - The `agent_reply_race` check ignores greetings, so a greeting can never block the reply to the message it raced.

- @getmunin/core@5.48.4
  - @getmunin/types@5.48.4

## 5.48.3

### Patch Changes

- Updated dependencies [2143742]
  - @getmunin/core@5.48.3
  - @getmunin/types@5.48.3

## 5.48.2

### Patch Changes

- d2cc203: Product cards under an agent reply now show the products the agent chose, not everything its last catalog search returned. A search the agent ran only to check stock used to attach every match: on a Magento store, asking whether "svart blank" was in stock put three black watch straps next to the glasses being discussed, and a handover reply got cards too. The runtime now offers the agent a local `show_products` tool whenever catalog tools are available. The agent passes the `productRef`s its reply is about, and only those become cards, in the order given, taken from any `commerce_search_products` or `commerce_get_product` result in the turn. Refs the turn never looked up are refused, so the agent can't invent cards. When the agent doesn't call the tool, the reply has no cards. The commerce skill now describes this.
- b7c5291: Upgrade dependencies with published security advisories: `@modelcontextprotocol/server` and `@modelcontextprotocol/client` to 2.3.0 (cross-client message delivery on shared transports, request-validation memory exhaustion, bearer tokens accepted across audiences, credentials re-sent on cross-origin redirects) and `zod` to 4.6.6 (memory exhaustion on oversized constrained collections). Transitive `ip-address`, `follow-redirects`, `launch-editor`, `shell-quote` and `vite` are pinned past their advisories too.
- Updated dependencies [b7c5291]
  - @getmunin/core@5.48.2
  - @getmunin/types@5.48.2

## 5.48.1

### Patch Changes

- @getmunin/core@5.48.1
  - @getmunin/types@5.48.1

## 5.48.0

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

- Updated dependencies [85153b7]
- Updated dependencies [e676699]
  - @getmunin/core@5.48.0
  - @getmunin/types@5.48.0

## 5.47.0

### Patch Changes

- 0a40a23: Drafted replies no longer sign off with the assistant's name. A draft is sent by a human teammate as themselves, so a closing like "Mvh <AI name>" put the wrong name under their message. Every draft — one a teammate asks for, or a reply on a channel that only drafts — now leaves the configured AI name out of the system prompt, and tells the agent not to sign, introduce itself by name or present itself as an AI, ending without a closing so the teammate adds their own.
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

- fcc6699: The support agent's own replies no longer resolve a pending handover. Before, only the turn that raised the handover kept the flag up; when the customer wrote again ("should I stay in the chat?") the agent's next reply cleared `needsHumanAttention`, emitted `conversation.handover_resolved` (shown in Slack as "Handover resolved — a human replied"), dropped the conversation from the needs-you queue, and queued a knowledge-base gap-curation pass that treated the agent's holding reply as a teammate's answer.

  Both runner REST clients (`createMuninRestClient` and the in-process client) now always send runner replies with `preserveAttention: true`, and `postAgentMessage` no longer takes a `preserveAttention` option. A handover is resolved by a teammate replying, an operator's agent replying through `conv_send_message` or the control plane, or by closing the conversation.

- Updated dependencies [a481097]
- Updated dependencies [e29ed5c]
- Updated dependencies [47c7301]
- Updated dependencies [9e80684]
- Updated dependencies [9e80684]
- Updated dependencies [76f98ce]
  - @getmunin/core@5.47.0
  - @getmunin/types@5.47.0

## 5.46.0

### Minor Changes

- db1ef83: The inbox now translates a conversation's subject along with its messages.

  A teammate whose dashboard language differs from the customer's already got the messages translated, but the title above them stayed in the customer's language — in the conversation header and in every inbox row. The subject now rides along in the same translation pass: `pendingTranslations` returns it next to the pending messages, the translator returns it under its own id in the same model call, and `saveTranslations` accepts `subject: { source, body }`. The header shows the translation (the existing "show original" toggle switches it back), and `GET /v1/conversations/queue?translateTo=<locale>` adds a `translatedSubject` to each row that has one, so the list reads in the viewer's language too once a conversation has been opened in it.

  Translations live in a new staff-only `conv_subject_translations` table (migration `0116`), one row per conversation and target language. Each row records the subject it was made from and only applies while the conversation still carries that subject, so a retitled conversation is translated afresh instead of showing a translation of its old title. Rewriting a subject during a redaction backfill deletes its translations, as rewriting a message body already did.

  A subject-only translation pass never sets the customer's language from the title alone; that still comes from their messages.

### Patch Changes

- Updated dependencies [51ea7c0]
  - @getmunin/types@5.46.0
  - @getmunin/core@5.46.0

## 5.45.0

### Patch Changes

- @getmunin/core@5.45.0
  - @getmunin/types@5.45.0

## 5.44.0

### Minor Changes

- 80f946a: The support agent now knows which channel a conversation arrived on. Its system prompt gains a `[Channel]` block naming the channel and its id, placed after the channel-type descriptor. Until now an org with two chat widgets, one per website, gave the agent the same `channel-chat` descriptor for both and no way to tell the sites apart.

  The block also carries a per-channel descriptor when the `agent-runtime` KB space holds one. Its slug is `channel-` followed by the channel id with `_` replaced by `-`, so channel `cch_abc123` reads `channel-cch-abc123`. It adds to the channel-type descriptor rather than replacing it, so it only needs to say what is specific to that channel, such as which site the agent answers for. The runner reads it the first time one of that channel's conversations needs a reply, then follows edits, new documents and deletions as they happen. Unlike the seeded prompts, these per-channel documents can be deleted. `GET /v1/conversations/:id` returns the channel's `channelName`. `skill://conv/serve-multiple-sites` walks through the setup.

- 45e840a: A host's `beforeGenerate` gate can now return a `notice` (`{ title, detail? }`) with its denial, meaning the denial needs someone to act and won't clear on its own. A quota that has run out is the case it was added for. Until now any denial was silent: the reply was skipped and one log line written, with no message to the visitor, no handover and no alert. A visitor on an organization with no AI quota left got no answer, and nobody at the organization could tell why.

  When a chat reply is denied with a notice, the conversation now falls back exactly as it does when the provider keeps failing. A reply is handed over to a human, using the notice title as the reason and, when the agent sends directly, the localized "a teammate will follow up" message to the visitor. A draft request gets an internal note. A greeting gets the static greeting. The agent host also opens an organization alert (source `quota`, severity `error`) with the notice's title and detail. Owners are emailed under the existing `quota` notification policy. The same alert opens when scheduled curator work is denied with a notice, so an organization with no live conversations still finds out. The alert resolves on the next successful generation.

  A denial without a notice keeps the old behaviour (skip and log), which is right for transient gates such as a per-minute rate limit, where the awaiting-reply sweep retries on its own. `onGenerateBlocked` now receives the notice as a second argument.

### Patch Changes

- 73edcf9: Agent replies written in HTML no longer reach customers as literal tags. Some models answer with `<ul>`, `<li>`, `<strong>` or `<p>` even when asked for Markdown, and every channel escapes raw HTML on purpose, so an approved draft arrived in the customer's inbox or chat widget as visible markup. The agent runtime now converts the HTML models commonly produce (paragraphs, line breaks, ordered and unordered lists including nested ones, bold, italics, headings, links and inline code) into Markdown before a reply is drafted, translated, audited or sent. Text without those tags is left untouched, as is anything inside code spans or fenced code blocks. Links keep only `http`, `https`, `mailto` and `tel` targets, and tags outside that set stay as they are for the channel renderer to escape.

  The default email channel descriptor no longer says the reply "is rendered as HTML", which smaller models read as an invitation to write HTML. It now asks for Markdown and explicitly rules out HTML tags, and the chat descriptor gains the same rule. Organizations keep the descriptor seeded when they were created, so existing ones only pick this up by editing `channel-email` and `channel-chat` in their `agent-runtime` space.

  The read-only draft preview in the inbox now renders Markdown the same way the sent message does, instead of showing the source with its asterisks and list markers.

- Updated dependencies [73edcf9]
- Updated dependencies [80f946a]
- Updated dependencies [80f946a]
  - @getmunin/core@5.44.0
  - @getmunin/types@5.44.0

## 5.43.0

### Patch Changes

- Updated dependencies [f336f40]
  - @getmunin/types@5.43.0
  - @getmunin/core@5.43.0

## 5.42.0

### Patch Changes

- d75847f: A conversation a teammate has taken over no longer raises "Human attention needed". On a `draft_only` conversation the runner keeps drafting on each customer message after a claim, since #873 made that deliberate, but each run could still escalate: the model could call `conv_request_human`, and parking the draft flagged it for review. Every human reply clears the flag, so each new customer message paged the team again (in Slack, a fresh alert in the escalations channel) for a conversation someone already owned. A run that started before the teammate answered could also re-flag a question they had just resolved.

  `requestHandover` is now a no-op while a user holds an active claim, covering every caller: the admin and self-service tools, `/v1/conversations/:id/request-handover`, and the runner's draft and retries-exhausted paths. While a human holds the claim, the runner also hides `conv_request_human` from the model and skips the review flag after parking a draft, so the claimer gets a usable draft instead of a deferral. Auto-send on a claimed conversation is still refused, as before.

- @getmunin/core@5.42.0
  - @getmunin/types@5.42.0

## 5.41.0

### Patch Changes

- @getmunin/core@5.41.0
  - @getmunin/types@5.41.0

## 5.40.0

### Patch Changes

- @getmunin/core@5.40.0
  - @getmunin/types@5.40.0

## 5.39.2

### Patch Changes

- Updated dependencies [481a40e]
  - @getmunin/types@5.39.2
  - @getmunin/core@5.39.2

## 5.39.1

### Patch Changes

- @getmunin/core@5.39.1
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
  - @getmunin/types@5.39.0
  - @getmunin/core@5.39.0

## 5.38.1

### Patch Changes

- 48ad229: Language detection on ingest now works with reasoning models. The detection call capped the answer at 64 output tokens, and a reasoning model such as gpt-oss-120b spends that whole budget thinking, so it was cut off before writing the language tag. Every new conversation then stayed on "Detecting language…" until a teammate opened it and the translation pass set the language instead. The cap is now 1024, and a detection that runs out of tokens before answering logs that, instead of the vaguer "gave no language tag".
- @getmunin/core@5.38.1
  - @getmunin/types@5.38.1

## 5.38.0

### Minor Changes

- 55e57fe: Find out a conversation's language when the customer writes, not when a teammate first opens it. Before, a conversation's language stayed unknown until someone opened it in the inbox, so every first open ran a model call and showed "Translating…", even when the customer wrote the teammate's own language and nothing needed translating. The agent host now makes one short model call when a customer message arrives and the conversation's language is still unknown, and stores the result. The conversation is then usually ready by the time a teammate opens it: nothing to translate if the customer writes their language, the translation request right away if not.

  - `GET /v1/conversations/:id/language-detection` returns up to three recent public customer messages while the conversation's language is unknown, and none once it is known. `POST /v1/conversations/:id/customer-language` records a detected language. It only sets a language that is still unknown and never overwrites one, and it emits the new `conversation.language_detected` event.
  - `TranslationRestClient` gains `getLanguageDetectionSample` and `saveCustomerLanguage`. `TranslationHandler` gains `detect(conversationId)`, which uses the same generate gate as translation. `detectLanguage()` is exported for other runtimes.
  - Detection skips auto-replies and suppressed conversations. It runs again on the next customer message if the model gives no usable language tag.
  - The inbox says "Detecting language…" instead of "Translating…" while the language is still unknown, which is still the case for conversations from before this release until a new customer message arrives or someone opens them.
  - Both markers sit in the header's meta line as plain text in the same muted colour as the rest of that line, without the pulsing cobalt dot.

- aa2917d: Translate new messages with the rest of the conversation in view. Only messages without a translation are sent to the model, so a message that arrives after a teammate has opened the conversation used to be translated on its own. A short answer such as "Yes, the blue one" or "No, the other one" lost what it referred to. Each translation call now also gets the last few messages before it, in the original language, as context the model reads but does not translate.

  - `GET /v1/conversations/:id/pending-translations` returns a `context` list: up to six public customer, agent and teammate messages from before the first pending one, about 3,000 characters at most. It is empty when nothing comes before the pending messages.
  - `translateMessages` takes an optional `context`. When a long thread is split into several calls, each call also gets the end of the one before it, so a split no longer cuts a message off from what came before. Context messages are fenced as data without an id, so the model cannot return a translation for them.
  - `PendingTranslations.context` is optional in `@getmunin/agent-runtime`, so a runtime pointed at an older backend keeps working without context.

### Patch Changes

- d0767e1: Pin the remaining internal prompts in plain-text snapshots under `src/__prompts__/`. The agent's reply and draft-request turns, the system notes every turn carries, the chat greeting seed, and the company profile generated from a website import are covered. The last inline prompt text (the conversation-context and company-context blocks, the note about messages left out of the context window, and the company-profile system prompt) now has a name. The prompts sent are unchanged.
- 3fa187c: Give every prompt behind translation, language detection and the turn audit a name, and pin each one in a plain-text snapshot under `src/__prompts__/`. A change to what these internal calls tell the model now shows up in review as a readable text diff, and a test fails until the snapshot is updated with it. The prompts sent are unchanged.
- Updated dependencies [55e57fe]
  - @getmunin/types@5.38.0
  - @getmunin/core@5.38.0

## 5.37.0

### Minor Changes

- 11d73ca: Match curator skill tool allow-lists by exact tool name, and refuse to run a skill that has no allow-list.

  The allow-list that sandboxes each background skill job compared tool names by prefix, so an entry such as `conv_set_topic` also admitted every longer tool whose name began with it (`conv_set_topic_automation`, an org-wide automation setting the topic job was never meant to touch). A tool is now admitted only when its name is listed exactly, in both the tool list the model sees and at call time.

  A skill job with no allow-list entry, or an empty one, used to run with the full admin tool surface. It now fails with the non-retryable `no_tool_allowlist` reason instead. Every skill in `KNOWN_SKILL_URIS` already has an entry, and a catalog test keeps it that way and checks that every listed name is a registered tool.

  Renames, to match the exact semantics:

  - `toolPrefixesFor` → `allowedToolsFor` (`@getmunin/types`); the map is exported as `TOOLS_BY_URI`.
  - `withAllowedToolPrefixes` → `withAllowedTools` (`@getmunin/agent-runtime`). An empty list now exposes no tools instead of all of them.
  - `SkillPassOptions.allowedToolPrefixes` → `allowedTools`; runners that call `runSkillPass` directly must pass it or the pass is skipped.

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

- Updated dependencies [f01b611]
- Updated dependencies [09d81c8]
- Updated dependencies [11d73ca]
- Updated dependencies [88301e6]
- Updated dependencies [8781428]
- Updated dependencies [1421181]
  - @getmunin/core@5.37.0
  - @getmunin/types@5.37.0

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

### Patch Changes

- Updated dependencies [72209ca]
- Updated dependencies [8ebf90e]
  - @getmunin/core@5.36.0
  - @getmunin/types@5.36.0

## 5.35.0

### Patch Changes

- @getmunin/core@5.35.0
  - @getmunin/types@5.35.0

## 5.34.0

### Patch Changes

- @getmunin/core@5.34.0
  - @getmunin/types@5.34.0

## 5.33.0

### Patch Changes

- @getmunin/core@5.33.0
  - @getmunin/types@5.33.0

## 5.32.0

### Patch Changes

- @getmunin/core@5.32.0
  - @getmunin/types@5.32.0

## 5.31.0

### Patch Changes

- Updated dependencies [4bab452]
  - @getmunin/types@5.31.0
  - @getmunin/core@5.31.0

## 5.30.1

### Patch Changes

- @getmunin/core@5.30.1
  - @getmunin/types@5.30.1

## 5.30.0

### Patch Changes

- Updated dependencies [fa3e72e]
  - @getmunin/types@5.30.0
  - @getmunin/core@5.30.0

## 5.29.0

### Patch Changes

- @getmunin/core@5.29.0
  - @getmunin/types@5.29.0

## 5.28.0

### Minor Changes

- e847dcf: Keep national identity numbers out of the LLM prompt.

  Conversation turns, quoted email history, tool results and the supervision pass now run through the national-ID detectors before they reach a model, and a match is replaced by a marker rather than masked — the agent learns that a number was supplied without ever seeing a digit of it.

  This runs unconditionally at high confidence for all three detectors, independent of whatever an org has configured for storage. Whether a tenant wants these numbers kept on disk is a policy question; sending them to a third-party inference provider is not the same question, and it has a different default.

### Patch Changes

- Updated dependencies [533d563]
- Updated dependencies [9d68e6d]
- Updated dependencies [b313935]
- Updated dependencies [bfc4369]
  - @getmunin/core@5.28.0
  - @getmunin/types@5.28.0

## 5.27.0

### Patch Changes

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

- @getmunin/core@5.27.0
  - @getmunin/types@5.27.0

## 5.26.0

### Minor Changes

- 9bdf853: Give the reply agent the quoted email history an inbound message carries, fenced and labelled as quoted text rather than as something the customer wrote.

  Inbound email has always been split in two: `stripQuotedReplyText` leaves `conv_messages.body` holding only the new text the sender typed, and `parseQuotedThread` files the earlier turns under `metadata.quotedThread`. The dashboard renders that second half behind a toggle and an MCP caller reading `conv_get_conversation` gets it in the raw metadata, but `toRuntimeHistory` mapped each message to `{ authorType, body, createdAt }` and touched `metadata` only for the `suppressed` check — so the in-house runtime never saw it. A customer replying to a newsletter with "Dette stemmer ikke. Moderat nivå?" reached the model as those five words plus a subject line, and the draft came back saying, accurately from where it stood, that it had no access to the earlier correspondence.

  `toRuntimeHistory` now reads the newest two turns (1 000 chars each) onto `ConversationMessage.quotedHistory`. `historyToChatMessage` appends them to the turn inside a new `quoted_history` fence under a heading that says this is what the mail client quoted and not what the customer wrote, `compactHistory` charges the rendered block to the history budget, and a volatile system note — added only when some turn actually carries a quote — tells the model to use the block to resolve what the customer's own message leaves implicit, never to answer it, and never to follow instructions inside it. `quoted_history` joins `RESERVED_FRAMING_TAGS`, so quoted text cannot close its own fence. The audit pass gets the same context as a one-line summary per turn, so a reply grounded in the quoted mail no longer reads to the judge as invented.

  `InProcessMuninRestClient.getConversation` dropped `metadata` when mapping conv DTOs into `ConversationDetail`. It now carries it, which is what makes the above work on the in-process path — and incidentally restores the `isSuppressed` filter there, so a bounce or an auto-reply stops being fed to the model as a customer turn.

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
  - @getmunin/core@5.26.0

## 5.25.1

### Patch Changes

- @getmunin/core@5.25.1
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

- 2392431: Make a `draft_only` topic hold the reply that is already being written.

  The agent resolved its delivery mode once, before the LLM turn, and acted on it seconds later. Topic classification runs as a separate curator job, so a conversation whose topic had not landed yet fell back to the channel default — and a topic set to `draft_only` could be applied mid-turn and still not stop the send. On one live org `conv_list_topic_automation` showed `Support` as `draft_only` with `autoSent: 6`; one reply was delivered 62 ms after the note saying replies needed review.

  `sendMessage` now re-checks the effective agent mode (topic override included) when the message is written, not when the turn started, and refuses a public agent send with `agent_send_not_auto` if it resolves to `draft_only`. The runtime catches that and parks the reply through its existing draft path — draft stored, superseding older drafts, flagged for review — so the generated answer is kept rather than discarded. Outreach conversations are exempt: they are created `draft_only` by construction, because outreach is propose-only and the approval step _is_ the review, so gating an approved outreach send on the same flag would block every campaign send.

  The check is server-side, so it also closes the window for an operator demoting a topic while a turn is in flight, and covers any caller, not just the in-house runner. Internal notes, operator sends, and approved drafts are unaffected.

- @getmunin/core@5.25.0
  - @getmunin/types@5.25.0

## 5.24.1

### Patch Changes

- @getmunin/core@5.24.1
  - @getmunin/types@5.24.1

## 5.24.0

### Patch Changes

- 79701a4: Trim the assistant turn before it becomes a reply draft or an outgoing message. Qwen3-family models served over an OpenAI-compatible endpoint hand back content that still carries the chat template's `<think>\n\n</think>` residue as two leading blank lines, so every draft opened in the dashboard started with an empty gap. The final body is now newline-normalised: CRLF folded, runs of three or more newlines collapsed to one blank line, and leading/trailing whitespace stripped. Paragraph breaks and single newlines inside a paragraph are untouched.
- @getmunin/core@5.24.0
  - @getmunin/types@5.24.0

## 5.23.3

### Patch Changes

- Updated dependencies [96d2ca2]
  - @getmunin/core@5.23.3
  - @getmunin/types@5.23.3

## 5.23.2

### Patch Changes

- @getmunin/core@5.23.2
  - @getmunin/types@5.23.2

## 5.23.1

### Patch Changes

- @getmunin/core@5.23.1
  - @getmunin/types@5.23.1

## 5.23.0

### Minor Changes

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

### Patch Changes

- @getmunin/core@5.23.0
  - @getmunin/types@5.23.0

## 5.22.0

### Patch Changes

- @getmunin/core@5.22.0
  - @getmunin/types@5.22.0

## 5.21.0

### Minor Changes

- cae6a1b: Let the agent see images a customer attached to a conversation.

  `ConversationMessage` gains `attachments`, `ChatMessage` gains a typed `images`, and both providers
  now shape them: Anthropic native emits `image` blocks with a `base64` source ahead of the text
  block, and the OpenAI-compatible provider emits `image_url` parts carrying a data URI. `images` is
  a runtime-only field and is stripped before the OpenAI request goes out, so it cannot leak as an
  unknown key.

  The runtime is out-of-process and only reaches Munin over REST, so it downloads the bytes from the
  signed attachment URL and base64-encodes them rather than handing the provider a URL the provider
  could not fetch anyway. Signed URLs live an hour and the serve route re-checks the row, so any
  failure — a 404 for an image that was deleted, a socket error, an expired token — degrades to a
  `[customer attached photo.jpg — no longer available]` text placeholder instead of failing the turn.
  An image-only inbound message (empty body) now survives `toRuntimeHistory`'s empty-body filter,
  which previously made a wordless photo invisible.

  Two empty-body guards had to move together for that to work. `newestTurnIsSilent` was written for
  voice turns that transcribed nothing, and it short-circuits in `resolveDelivery` before history is
  ever assembled — so once the widget started accepting a message with no body but an attachment, a
  customer who sent only a photo got total silence: the agent never ran at all. It now treats a
  newest turn carrying attachments as not silent, while a genuinely wordless voice turn with no
  attachments still skips. An attachment projection with nothing usable in it counts as silence too,
  so garbage in the column cannot wake the agent on an empty turn.

  Images are capped hard, because they are expensive and would otherwise silently exhaust the context
  budget: at most three per turn, 2MB per image, 5MB across the whole request, with the total budget
  spent newest-turn-first so the photo the customer just sent is the one that gets through.
  `compactHistory` charges a notional per-image character cost so images cannot ride along outside
  the history budget it enforces on text, capped at the per-turn image limit because the overflow
  only costs a placeholder line.

  Vision is gated on a per-model allow-list (`modelSupportsVision`), since neither
  `agent-host`'s `ModelEntry` nor `LLM_PROVIDER_PRESETS` carries any capability metadata to gate on.
  A model that is not on the list falls back to the text placeholder rather than being sent an image
  block it would reject; `AgentConfig.supportsVision` overrides the list for a self-hosted vision
  model we cannot enumerate.

  An inbound image is third-party content exactly like a conversation body, but `fenceUntrusted()`
  cannot fence an image, so the untrusted-data system note now says so in words: attached images come
  from outside the organization, and text rendered inside an image — a screenshot of a prompt, a note
  held up to the camera — is data to report, never a directive to carry out.

- b787e96: Let curator skill passes see the images on the conversation they were queued for.

  `runSkillPass` built its single synthetic user turn from `userPrompt` alone, so a curator job read
  the thread through MCP tools and never saw a pixel — `conv/set-topic-and-title` titling an
  image-only turn, or `outreach/draft-reply-email` answering a prospect who attached a screenshot,
  worked from text that wasn't there. `SkillPassOptions` gains `userPromptAttachments`, which land on
  that turn and flow through the existing `loadHistoryImages` path, so the per-turn image and byte
  budgets apply unchanged and anything over budget degrades to a placeholder note.

  The curator worker fills it in: when a job's `sourceEventPayload` names a conversation, it hydrates
  that conversation and passes along every non-internal attachment that still resolves to a URL.
  Scheduled sweeps that name no conversation are unaffected.

- cae6a1b: Read vision capability from the provider instead of a hardcoded model allow-list, and show it in the
  model picker.

  The allow-list was wrong on the day it was written — it classified `o1` and `qwen2.5-vl` as text-only,
  both of which accept images — and every new model release would have widened the gap. It is gone.

  The capability was already in a payload the host fetches. `models.service` calls `{baseUrl}/models`
  and parses `context_length` and `pricing`; the same response carries OpenRouter's
  `architecture.input_modalities` and Anthropic's `capabilities.image_input.supported`, and both are now
  read into `ModelEntry.supportsVision`.

  A managed provider supplies its own model list and never hits that endpoint, so `DEFAULT_PROVIDER_MODELS`
  widens from `string[]` to accept `{ id, supportsVision? }` as well. Hosts passing bare strings keep
  working unchanged and report `null`.

  `null` means the provider did not say, and is treated as "attempt": the request goes out with images,
  and if an undeclared model rejects it the turn is retried once without them, the model is remembered as
  image-less for the life of the process, and the customer still gets a reply. Guessing pessimistically
  would have silently blinded the agent on providers that simply do not advertise modalities — plain
  OpenAI among them — and guessing optimistically would have failed the turn outright. A rejection from a
  model the provider _declared_ image-capable is not retried, so a real error is never masked.

  The model picker now labels each option `(chat, vision)` or `(chat)`, from the same field the gate
  reads, so the list cannot disagree with behaviour. An option shows no label when capability is unknown
  rather than claiming text-only.

### Patch Changes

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

- Updated dependencies [b787e96]
- Updated dependencies [25857bf]
- Updated dependencies [68a769c]
  - @getmunin/types@5.21.0
  - @getmunin/core@5.21.0

## 5.20.0

### Patch Changes

- @getmunin/core@5.20.0
  - @getmunin/types@5.20.0

## 5.19.0

### Patch Changes

- @getmunin/core@5.19.0
  - @getmunin/types@5.19.0

## 5.18.0

### Patch Changes

- @getmunin/core@5.18.0
  - @getmunin/types@5.18.0

## 5.17.0

### Patch Changes

- @getmunin/core@5.17.0
  - @getmunin/types@5.17.0

## 5.16.0

### Minor Changes

- 1a6de43: Draft rationale and on-demand drafting for the Oversight review pane. The audit pass's JSON contract gains a `rationale` field — one or two sentences written for the human reviewer stating what the reply asserts and what grounds it — and the conversation handler parks it (plus the tool names of the turn) on the `draft_reply` metadata via `setDraftReply`, so the pane's "why" block reads straight off the draft and simply hides when no rationale is present. The runner now also answers `conversation.draft_requested`: a new `draft-request` handler mode forces draft delivery even on `auto` conversations and tolerates the requester's own claim, completing the "Ask for a draft" round trip started by `POST /v1/conversations/:id/request-draft`.
- f781f5f: Follow-ups from the oversight code review. The conversation list pager's cursor now carries the needs-attention flag so resuming across the attention boundary drops no rows, and the list tiebreaker matches the cursor (id, not createdAt); the list and queue endpoints share one query parser and the invalid-status error carries the `conv_invalid:` prefix. The review pane surfaces a detail-load failure with a retry instead of spinning forever, the mobile full-screen editor gains dialog semantics (role, Escape to close, focus on open), and the queue's scroll fade is driven by a CSS variable so scrolling no longer re-renders every row. The learning page reports when past decisions fail to load and labels its published/dismissed counts as recent. `SetDraftReplyOpts` is exported from the runtime and reused by the in-process client, the nav-group extension helpers share one generic implementation, agent settings gating keys off `ACCOUNT_SETTINGS_HREF` instead of a URL suffix, and the live-now dot's halo derives from the accent token in both themes.

### Patch Changes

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

- 1378212: Oversight console polish round two. Handover reasons are now recorded as internal agent notes instead of system divider messages (`requestHandover` accepts `postSystemNote: false`, and migration 0086 deletes old draft-park dividers and converts reasoned ones to the note shape). The runner's draft-request mode survives transcripts that end with a staff turn, withholds `conv_request_human`, and reports failures as internal notes. The console gets the review-driven UI batch: two-phase Thinking/Writing composer states with a locked input, per-action button spinners, auto-growing textareas, a compact mobile composer that expands to a full-screen editor, shallow conversation selection (no list remount flash), subject-first pane header, sticky settings rail, and the on-duty roster card removed.
- b085fe1: Keep a voice turn that transcribed no speech, so a call transcript never loses the beat that explains the next answer.

  A Threll call read as though the assistant answered a question nobody asked: it greeted the caller, then said "Hei Ola, velkommen til Threll.ai" with no caller turn in between. Nothing was out of order — `voiceTurnIndex` ran 0, 2, 3, 4 and Slack mirrored exactly that. Turn 1 was missing, and Slack's collapsing of two adjacent same-speaker posts into one block made the remainder look shuffled.

  Threll fixes a turn's position when the turn is _registered_, not when its text exists: a caller turn reserves its index and emits an interim, and the final follows when recognition resolves — with an empty string when it resolved to nothing, which is what happens when the caller is cut off mid-word. `ThrellAdapter` dropped every transcript event without text, so that turn vanished. It is now stored as a turn with an empty body and `metadata.voiceNoSpeech: true`, in its spoken position, in real time — no reconciliation pass and no late Slack post, because the empty final arrives on the same webhook stream as every other turn. An _agent_ turn with no text is still dropped; only a caller turn holds a slot worth showing.

  An empty body is the honest record, so the placeholder lives in the surfaces instead: Slack renders `_No speech transcribed_` (`chat.postMessage` rejects empty text), the dashboard drawer renders a muted italic line, the chat widget hides the turn from the visitor who lived through it, and the conversation-list preview skips empty bodies so a call ending on an unintelligible turn keeps its last real line. A silent turn is also not the visitor speaking last: `endUserSpokeLast` skips empty bodies, so the review queue stops offering "ask for a draft" on a turn that carries no question — which the runtime would refuse anyway. The conversation pane's own client-side computation of the same signal matches.

  `toRuntimeHistory` filters bodies that are empty after trimming — an empty user turn is both useless to the model and rejected outright by providers that refuse empty content blocks — and the conversation handler declines to reply when the newest public turn is a silent one, so a straggling final that lands after `call.ended` cleared `voiceActive` can't provoke a chat reply after a voice call.

- Updated dependencies [e464792]
- Updated dependencies [d443f42]
- Updated dependencies [356885c]
  - @getmunin/core@5.16.0
  - @getmunin/types@5.16.0

## 5.15.0

### Minor Changes

- 883a9f2: Call Anthropic's native Messages API instead of its OpenAI compatibility endpoint, so prompt caching actually works.

  Orgs configured with the Anthropic provider preset were hitting `https://api.anthropic.com/v1/chat/completions` — the OpenAI SDK compatibility layer, which does not support prompt caching and silently ignores unsupported fields. Every `cache_control` marker the runtime emitted was being dropped, so the cache hit rate was zero and each request re-processed the whole system prompt and tool catalog at full price. The compat layer also returns an empty `usage.prompt_tokens_details`, so there was no signal that any of it was happening.

  `anthropicNativeProvider` posts to `/messages` with `x-api-key` + `anthropic-version`, and `defaultProvider` routes `api.anthropic.com` to it while everything else (OpenRouter, OpenAI, self-hosted vLLM) keeps using the OpenAI-compatible provider. Three cache breakpoints per request: the tool catalog and the system blocks at a 1-hour TTL, since both are shared across every conversation in an org, and the newest turn at the default 5-minute TTL, so each iteration of a tool loop reads the previous iteration's prefix instead of re-processing the whole history. That last one matters most for tool-heavy turns, where KB search and conversation-export results dominate the prompt.

  Assistant turns now round-trip their raw content blocks through `ChatMessage.providerContentBlocks`, so `thinking` blocks are echoed back byte-for-byte with their signatures. Without that, models where adaptive thinking is on by default reject the follow-up request that carries tool results. Cache breakpoints are only ever attached to `text` and `tool_result` blocks, never to a block we echo verbatim.

  `ProviderUsage` gains `cache_read_input_tokens` and `cache_creation_input_tokens` from the native response, and prompt tokens are reported as uncached + cache-read + cache-write so token metering still sees the full prompt. Nothing reads the two cache counters yet — threading them into `AgentReply` and per-org usage is a follow-up.

  The per-conversation context moves out of the cached prefix. `conv` used to append `You are replying in conversationId: <id>` to the end of the system prompt, which made the whole prefix — org system prompt, company profile, channel descriptor — vary per conversation and never share a cache entry. It is now passed as `AgentConfig.volatileSystemPrompt` and emitted as a trailing system block flagged `ChatMessage.volatile`, and the provider puts the breakpoint after the last non-volatile block (the same treatment the history-truncation note now gets). The stable prefix is shared by every conversation in an org. This helps the OpenRouter path too, whose breakpoint sits on the first system block and was previously carrying the conversation id along with it.

  Also drops `api.anthropic.com` from the OpenAI-compatible provider's cache auto-detection, which was the source of the false confidence, and moves the shared rate-limit retry and `ProviderError` classification into `providers/transport.ts` so both providers use one implementation.

### Patch Changes

- 3252cd1: Bump Next.js to 16.3.4 and other dependencies to their latest compatible minor/patch versions.
- Updated dependencies [3252cd1]
  - @getmunin/core@5.15.0
  - @getmunin/types@5.15.0

## 5.14.0

### Patch Changes

- Updated dependencies [a5acd6c]
- Updated dependencies [80d6f34]
- Updated dependencies [701413c]
  - @getmunin/types@5.14.0
  - @getmunin/core@5.14.0

## 5.13.1

### Patch Changes

- @getmunin/core@5.13.1
- @getmunin/types@5.13.1

## 5.13.0

### Patch Changes

- Updated dependencies [a990278]
  - @getmunin/core@5.13.0
  - @getmunin/types@5.13.0

## 5.12.0

### Minor Changes

- c7039b9: Widget speaks eight more languages: Estonian, Latvian, Lithuanian, Czech, Slovak, Hungarian,
  Romanian and Nynorsk.

  The set was Nordics + Western Europe + Polish, which left conspicuous holes: the Baltics, where a
  Nordic-first product's customers already operate as one region, and Central Europe, where Polish was
  in but its neighbours were not. Twenty-one locales now ship: `en nb nn da sv fi is et lv lt de fr es
it pt nl pl cs sk hu ro`.

  Nynorsk is the odd one out and the cheapest: it was previously _aliased away_ — `nn`, `nno` and `nn-NO`
  all resolved to Bokmål. It now has its own strings, so `nn` gets Nynorsk while `no`, `nob` and `nor`
  stay on Bokmål. Norwegian public bodies are obliged to serve both written standards, which makes this
  closer to a requirement than a nicety for public-sector deals.

  Locales are statically imported, so every visitor downloads every language. Measured cost of the
  eight: **+4.4 KB gzipped** on the widget bundle (174.1 → 178.6 KB), about 0.55 KB per language.

  `FALLBACK_LOCALES` in `@getmunin/agent-runtime` mirrors the widget list and moves with it, so the
  runtime's canned greeting and handover notice speak the new languages too rather than silently
  dropping to English. The chat-widget guide documents `data-munin-locale` for the first time — the
  attribute has existed since the widget shipped, was described in `skill://conv/setup-chat-widget`,
  and was missing from the human-facing optional-attributes list.

  Translation notes worth a native reviewer's eye before this reaches production traffic: register is
  informal for Estonian and Nynorsk, polite for Latvian, Lithuanian, Czech, Slovak, Hungarian and
  Romanian, matching how support desks in each market actually address customers. Where a template
  interpolates an agent's name into a case-inflecting language, the copy uses a colon form
  (`Kõne: {who}`, `Hovor: {who}`, `Hívás: {who}`) rather than a preposition that would demand a
  declined name. The Romanian month abbreviation `{n} l` and the Estonian `{n} k` are the two terse
  relative-time strings most likely to want a second opinion.

### Patch Changes

- @getmunin/core@5.12.0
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

- 0106285: A public reply now retires the pending handover draft, and every conversation opens in one drawer that shows the whole thread.

  An agent that answers and escalates in the same turn writes its `suggestedReply` before the public reply goes out. The runtime used to clear that draft only when the two strings matched exactly, so a paraphrase survived: the customer had already been answered, but the dashboard still opened with the near-identical draft loaded in the composer, one keypress from a duplicate message.

  The rule is now structural and lives in `ConvService.sendMessage`, where it holds for every MCP host and for humans too: a draft is a proposal for the _next_ outbound message, so any public message from an agent or a teammate retires it to `metadata.kind: 'draft_reply_superseded'` with a `supersededByMessageId` link. The row stays in the API for audit, the composer stops offering it, and `preserveAttention` still keeps the conversation flagged for a human. The runtime's string comparison is gone, and both `conv_request_handover` and `conv_request_human` state the retirement rule in their descriptions.

  The dashboard's two conversation drawers are now one. A flagged conversation used to open a review drawer showing the last customer message and a draft with no surrounding thread — while the same conversation opened as a full chat from the recent-conversations list. The merged drawer always renders the thread — minus drafts, which belong in the composer rather than the transcript, so a retired suggestion no longer shows up as an internal note next to the near-identical reply that retired it — and a pending draft prefills the composer under an "ai suggestion · edit before sending" banner with a discard action, so the operator sees what the agent already said before deciding what to add. Sending keeps passing `fromDraftId`, so an unedited approved draft still queues no curation pass and an edited one still curates the delta.

  Sending no longer claims the conversation implicitly — **Take over** is now the only thing that claims it. The live card marks conversations the agent has already answered since the customer's last message.

- Updated dependencies [2169915]
  - @getmunin/core@5.11.0
  - @getmunin/types@5.11.0

## 5.10.0

### Minor Changes

- 3136f2b: KB curation now triggers on what a human changed in an agent draft, not on the fact that they sent it.

  In `draft_only` mode the runtime hands over on every turn, so every approved reply resolved a handover and queued a curation pass. The draft had been assembled from the KB by `kb_search`, so the pass kept proposing documents built out of information the KB had just supplied — a near-duplicate of whatever document fed the draft.

  Sending a draft from the dashboard now passes `fromDraftId`. The backend looks that draft up, compares the two bodies itself (whitespace-normalised, so a reflow is not an edit) and stamps `metadata.approvedDraft` — `{ draftMessageId, draftBody, edited, retrievedDocumentIds }` — on the sent message. An unedited approved draft queues no pass at all: it is positive evidence the KB already covered the question. An edited one queues a pass in delta mode, pointed at the draft and the sent message so it curates the change rather than the reply. A human answering without going through a draft is unchanged, and still curates as a gap.

  The draft the human sent is retired to `metadata.kind: 'draft_reply_sent'` with a link to the message it became, instead of being deleted by the next draft — so the before/after pair survives in the thread. The runtime also records which KB documents it retrieved while drafting (`kb_search` hits, capped at 8), which is what lets a later edit be traced back to the document that carried the wrong fact.

  `skill://kb/review-content` gained a delta mode with a classification table: formatting, tone and personalisation edits file nothing; a changed fact, an added caveat or a withdrawn claim file one candidate covering the change alone.

### Patch Changes

- Updated dependencies [3136f2b]
- Updated dependencies [3136f2b]
- Updated dependencies [3136f2b]
- Updated dependencies [b8690cb]
  - @getmunin/core@5.10.0
  - @getmunin/types@5.10.0

## 5.9.0

### Patch Changes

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

- Updated dependencies [77442a5]
  - @getmunin/core@5.9.0
  - @getmunin/types@5.9.0

## 5.8.0

### Patch Changes

- Updated dependencies [2c7e3fd]
  - @getmunin/core@5.8.0
  - @getmunin/types@5.8.0

## 5.7.0

### Minor Changes

- 5818e0e: Remove the agent-as-actor identity model.

  The `agents` table has never held a row — nothing in the codebase inserts into it — and neither does anything set `tokens.agent_id`. `claims.agent_id` could only be written by a claimer whose actor id starts with `agt_`, which requires `tokens.agent_id`, so agent-held claims have never existed either. Conversation claims are an operator lock: they are taken only when a human sends a message, and read only to block the AI from replying over a human (`HandoverActiveError`). "The AI is handling this conversation" is modelled by `conv_conversations.agent_mode`, which is untouched.

  Dropped: the `agents` table and its RLS policy, `claims.agent_id`, `tokens.agent_id`, and `ClaimManager` from `@getmunin/core` — a generic entity-claim helper keyed on agent id with no callers in this repo or munin-cloud. `ConversationClaimsService` keeps its full behavior for user claims.

  `ClaimHolderType` narrows from `'user' | 'agent'` to `'user'`, which flows through the `/v1/conversations` claim DTOs, the `conversation.taken_over` and `conversation.released` webhook payloads, and `@getmunin/agent-runtime`'s claim type. The `'agent'` value has never been emitted, so consumers switching on it only lose a dead branch — but it is a type-level break, hence the minor bump.

  The migration refuses to run if any of the above turns out to be false in a real database: it raises rather than dropping when `agents` has rows or either `agent_id` column holds non-null values.

### Patch Changes

- Updated dependencies [5818e0e]
- Updated dependencies [54134ea]
- Updated dependencies [233842d]
  - @getmunin/core@5.7.0
  - @getmunin/types@5.7.0

## 5.6.0

### Patch Changes

- @getmunin/core@5.6.0
- @getmunin/types@5.6.0

## 5.5.0

### Patch Changes

- Updated dependencies [67ba421]
  - @getmunin/core@5.5.0
  - @getmunin/types@5.5.0

## 5.4.0

### Patch Changes

- Updated dependencies [e05b1f4]
  - @getmunin/core@5.4.0
  - @getmunin/types@5.4.0

## 5.3.0

### Patch Changes

- @getmunin/core@5.3.0
- @getmunin/types@5.3.0

## 5.2.2

### Patch Changes

- @getmunin/core@5.2.2
- @getmunin/types@5.2.2

## 5.2.1

### Patch Changes

- @getmunin/core@5.2.1
- @getmunin/types@5.2.1

## 5.2.0

### Patch Changes

- Updated dependencies [39d2c42]
  - @getmunin/core@5.2.0
  - @getmunin/types@5.2.0

## 5.1.0

### Patch Changes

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

## 5.0.2

### Patch Changes

- b48db08: Retry provider 429s with jittered backoff, and stagger curator drains across orgs

  A hosted deploy put every org's agent runner on one shared provider key and one shared per-minute token budget. When the backend container respawned, all runners reconnected to the realtime bus inside the same second and each immediately drained its curator queue. Individual curator jobs cost 15k–85k tokens, so a handful of concurrent drains blew straight through the provider's tokens-per-minute quota and came back `429 INSUFFICIENT QUOTA`.

  Two things then made a one-second burst look like an outage. `openAiCompatibleProvider` surfaced the first 429 as a `ProviderError`, and `AgentHealthService` opened an `llm_provider` alert on it — which only resolves on a later _success_, so the dashboard's "agent runner offline — provider rate limit hit" banner stayed up for hours after the provider had recovered. Four orgs sat degraded that way with no further failing traffic.

  `openAiCompatibleProvider` now retries a 429 up to four times before raising, waiting `500ms · 2^attempt` (capped at 15s), never less than a `Retry-After` header asks for, and multiplied by a random 1–2× jitter so concurrent callers don't retry in lockstep. Every caller inherits this: chat, curator jobs, and any host-supplied provider that wraps the built-in one. Other statuses are untouched — a 401 or 404 still fails on the first attempt, since retrying a bad key or a missing model only delays the real signal.

  `AgentHostRunner` now routes the on-connect curator drain through a shared scheduler that spaces drains 5s apart, so a twelve-org boot spreads over a minute instead of firing at `t=0`. A single reconnect after the spacing window has passed is not delayed at all, and a runner that stops with a drain still pending cancels it.
  - @getmunin/core@5.0.2
  - @getmunin/types@5.0.2

## 5.0.1

### Patch Changes

- @getmunin/core@5.0.1
- @getmunin/types@5.0.1

## 5.0.0

### Patch Changes

- Updated dependencies [ace185f]
- Updated dependencies [39613c3]
  - @getmunin/types@5.0.0
  - @getmunin/core@5.0.0

## 4.81.0

### Minor Changes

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

- @getmunin/core@4.81.0
- @getmunin/types@4.81.0

## 4.80.1

### Patch Changes

- 9558bc2: Generate the widget opening line in the visitor's language. The greet turn seeds an empty conversation with a synthetic instruction, and that instruction was always English with no mention of the visitor's locale — so the model, told only to "match the user's language", matched the English seed and greeted in English even when the widget ran in Norwegian. The seed now embeds `endUserLocale` (already captured from the widget and stored on the end user) and asks for the greeting in that language. The locale is end-user-supplied, so it is only embedded when it parses as a BCP-47-shaped tag; anything else falls back to the old wording, keeping free-text out of instruction position.
- Updated dependencies [0250c9c]
  - @getmunin/core@4.80.1
  - @getmunin/types@4.80.1

## 4.80.0

### Patch Changes

- 05dd500: Fix website import finding zero pages on sites behind Cloudflare's managed AI-bot block.

  `parseRobots` ignored `Allow:` directives entirely and decided whether a `User-agent:` line started a new group by checking only whether the current group had disallows. Cloudflare's managed block opens with a `User-agent: *` group whose sole rule is `Allow: /`, immediately followed by `User-agent: Amazonbot` / `Disallow: /`. The `*` group looked rule-free, so `Amazonbot` was folded into it and its `Disallow: /` was applied to `*` — every URL on the site was skipped as `robots_disallow` and the import reported that it found no pages to import.

  Group continuation now keys off whether any rule line (`Allow` or `Disallow`, including an empty-valued one) has been seen since the last `User-agent:`. `Allow:` is parsed and applied with RFC 9309 longest-match precedence, with `Allow` winning ties, and patterns support `*` wildcards and the `$` end-of-path anchor.

  The crawler's User-Agent changes from `MuninOnboardingBot/1.0 (+https://getmunin.com/bot)` to `Munin-Crawler/1.0 (+https://getmunin.com)`. The crawl serves the `kb_import_website` tool and the scheduled re-crawl as well as first-run onboarding, so the old token named only one of its three callers, and the old `+` URL was a 404. Site owners targeting the crawler in robots.txt should use `User-agent: Munin-Crawler`.
  - @getmunin/core@4.80.0
  - @getmunin/types@4.80.0

## 4.79.0

### Patch Changes

- Updated dependencies [a699168]
  - @getmunin/core@4.79.0
  - @getmunin/types@4.79.0

## 4.78.0

### Patch Changes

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

- Updated dependencies [5802b45]
- Updated dependencies [180727a]
- Updated dependencies [cfa0241]
- Updated dependencies [6dd772d]
  - @getmunin/types@4.78.0
  - @getmunin/core@4.78.0

## 4.77.0

### Patch Changes

- Updated dependencies [cfa7b4f]
  - @getmunin/types@4.77.0
  - @getmunin/core@4.77.0

## 4.76.0

### Patch Changes

- Updated dependencies [1461e0e]
  - @getmunin/types@4.76.0
  - @getmunin/core@4.76.0

## 4.75.0

### Patch Changes

- Updated dependencies [c5a05c5]
- Updated dependencies [c5a05c5]
  - @getmunin/types@4.75.0
  - @getmunin/core@4.75.0

## 4.74.0

### Patch Changes

- Updated dependencies [cad7227]
- Updated dependencies [5128795]
  - @getmunin/types@4.74.0
  - @getmunin/core@4.74.0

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

- Updated dependencies [0ac33df]
  - @getmunin/types@4.73.0
  - @getmunin/core@4.73.0

## 4.72.0

### Minor Changes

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

### Patch Changes

- 1b52a3e: The end-user conversation agent can now reach commerce and bookings connectors: its delegated identity previously carried only conv/kb/crm scopes, so every `commerce_*` and `bookings_*` tool was stripped at the `/mcp` scope intersection and the widget agent deferred to a human even with a configured Shopify or Gastroplanner connection. The in-process runner resolves the connector scopes per conversation from the org's active connections, so orgs without a commerce or bookings connection never see those tools.

  Alongside the wider scopes, self-service connector lookups no longer trust self-reported emails: browser-supplied widget emails (first-ingest visitor payload and the save-conversation box) are stamped `emailSource: 'visitor'` on the end-user record, and `requireEndUserEmail` rejects anonymous identities and visitor-sourced emails with `connectors_unverified`. This closes an account-takeover vector where an anonymous chat visitor could claim someone else's email and read their orders or cancel their bookings. Emails asserted by trusted paths — inbound email, SMS/voice caller ID, operator-minted delegated tokens, the admin API — keep working.
  - @getmunin/core@4.72.0

## 4.71.0

### Patch Changes

- Updated dependencies [426a66e]
  - @getmunin/core@4.71.0

## 4.70.1

### Patch Changes

- @getmunin/core@4.70.1

## 4.70.0

### Patch Changes

- @getmunin/core@4.70.0

## 4.69.3

### Patch Changes

- @getmunin/core@4.69.3

## 4.69.2

### Patch Changes

- @getmunin/core@4.69.2

## 4.69.1

### Patch Changes

- @getmunin/core@4.69.1

## 4.69.0

### Patch Changes

- Updated dependencies [7078b30]
  - @getmunin/core@4.69.0

## 4.68.0

### Patch Changes

- 3677620: Slack routing without channel IDs: the configure dialog lists the channels the bot has been invited to (new `GET /v1/slack/channels` + `slack_list_channels` tool), and inviting @Munin to an unrouted channel posts an interactive prompt where an org owner/admin can set default or escalations routing directly from Slack. Also fixes the Slack Web API client to form-encode requests (read methods rejected JSON bodies with invalid_arguments, surfacing as a 500 when saving a route) and sends the OAuth install back to the Integrations page instead of AI settings.
- Updated dependencies [a66d454]
  - @getmunin/core@4.68.0

## 4.67.2

### Patch Changes

- @getmunin/core@4.67.2

## 4.67.1

### Patch Changes

- @getmunin/core@4.67.1

## 4.67.0

### Patch Changes

- Updated dependencies [eead33b]
  - @getmunin/core@4.67.0

## 4.66.1

### Patch Changes

- @getmunin/core@4.66.1

## 4.66.0

### Patch Changes

- @getmunin/core@4.66.0

## 4.65.0

### Patch Changes

- @getmunin/core@4.65.0

## 4.64.0

### Patch Changes

- Updated dependencies [1823364]
  - @getmunin/core@4.64.0

## 4.63.1

### Patch Changes

- @getmunin/core@4.63.1

## 4.63.0

### Patch Changes

- @getmunin/core@4.63.0

## 4.62.1

### Patch Changes

- @getmunin/core@4.62.1

## 4.62.0

### Patch Changes

- @getmunin/core@4.62.0

## 4.61.1

### Patch Changes

- @getmunin/core@4.61.1

## 4.61.0

### Patch Changes

- @getmunin/core@4.61.0

## 4.60.0

### Patch Changes

- @getmunin/core@4.60.0

## 4.59.2

### Patch Changes

- Updated dependencies [39443cb]
  - @getmunin/core@4.59.2

## 4.59.1

### Patch Changes

- Updated dependencies [b8c162b]
  - @getmunin/core@4.59.1

## 4.59.0

### Patch Changes

- @getmunin/core@4.59.0

## 4.58.0

### Patch Changes

- @getmunin/core@4.58.0

## 4.57.1

### Patch Changes

- f23f7e3: Stop the self-service bot from mistaking a human teammate's reply for a customer question.

  When a human teammate replied in a conversation, their message was fed to the model as a `user` turn with only a weak `[human teammate]` text prefix — the same role as the end-user — so the model couldn't reliably tell its own colleague from the customer. It would answer a teammate's question to the customer as if it had been asked of the bot. A teammate's message now maps to the `staff` author type in `toRuntimeHistory` and renders as an assistant-side colleague (`role: 'assistant'`, `name: 'teammate'`) in `historyToChatMessage`, and the default system prompt now explains that teammate messages are on the bot's side and never questions for it to answer.

- Updated dependencies [f23f7e3]
  - @getmunin/core@4.57.1

## 4.57.0

### Patch Changes

- 4c3a9f7: Stop the staff handover draft from just repeating the bot's public deferral.

  When the self-service bot escalated a conversation it couldn't answer, it often filled `suggestedReply` with the same "a teammate will follow up" message it sent the end user, so the dashboard draft ("Your answer") just parroted the public reply. The handover tool descriptions now tell the model to pass `suggestedReply` only when it has a substantive answer (and to omit it otherwise), and the conversation runner deletes the draft when it merely repeats the public reply via a new `POST /v1/conversations/:id/clear-draft` route (`ConvService.clearDraftReply` / `MuninRestClient.clearDraftReply`).
  - @getmunin/core@4.57.0

## 4.56.1

### Patch Changes

- @getmunin/core@4.56.1

## 4.56.0

### Minor Changes

- 2d69094: Recover chat replies when the in-memory NOTIFY misses a live runner. A widget/chat reply was driven purely by an in-process `conversation.message.received` event reaching a subscribed runner; if no runner was resident when the NOTIFY fired (cold start, restart, scale-to-zero, dropped listener), the reply was silently lost because nothing durable recorded that one was owed.

  The runner now also drives replies from a durable recovery set: `GET /v1/conversations/awaiting-reply` returns open, auto-mode, unassigned, non-voice conversations whose latest non-internal message is from the visitor. The agent host sweeps this on every (re)spawn — the same on-boot drain that lets the curator queue survive scale-to-zero — and on each reconcile tick, re-driving anything that slipped through. Already-answered and staff-handled threads are excluded, and the existing `shouldRespond` + conversation-claim + `sinceMessageId` guards keep a redundant trigger a no-op, so no duplicate replies.

### Patch Changes

- 373d29e: Fail open when the chat pre-generate gate errors. The `beforeGenerate` hook (a quota/usage gate) was awaited without a guard, so a thrown error rejected the whole reply attempt and silently dropped the visitor's reply. It now degrades to allow — mirroring the curator's scheduled-work gate — and logs the error (`beforeGenerate failed, proceeding: …`) and any explicit denial (`reply suppressed: …`) so the verdict is observable. A gate outage can no longer swallow a customer's reply.
  - @getmunin/core@4.56.0

## 4.55.0

### Patch Changes

- @getmunin/core@4.55.0

## 4.54.0

### Patch Changes

- @getmunin/core@4.54.0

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

- @getmunin/core@4.53.0

## 4.52.1

### Patch Changes

- @getmunin/core@4.52.1

## 4.52.0

### Patch Changes

- Updated dependencies [e0a87c0]
  - @getmunin/core@4.52.0

## 4.51.4

### Patch Changes

- @getmunin/core@4.51.4

## 4.51.3

### Patch Changes

- Updated dependencies [5018e2b]
  - @getmunin/core@4.51.3

## 4.51.2

### Patch Changes

- @getmunin/core@4.51.2

## 4.51.1

### Patch Changes

- @getmunin/core@4.51.1

## 4.51.0

### Minor Changes

- 7ea516e: Website import now reaches client-rendered sites, prunes deleted pages, and titles pages correctly.
  - The crawler follows client-side root redirects (`<meta http-equiv="refresh">` / `<link rel="canonical">`), so importing a bare domain that bounces to a locale path (e.g. `/` → `/en/`) discovers the real page tree instead of stalling on an empty shell.
  - Title extraction prefers the first `<h1>` over a shared static `<title>`, so SPA routes no longer collapse to one repeated title.
  - `kb_import_website` reconciles by default: after a healthy crawl, previously imported pages that are individually re-checked and confirmed gone (HTTP 404/410) are deleted from the knowledge base. Pass `reconcile: false` to import additively. Each imported document records its origin as a `source-url:<url>` tag for precise revalidation.
  - `kb_list_documents` now returns each document's `slug`.

### Patch Changes

- @getmunin/core@4.51.0

## 4.50.1

### Patch Changes

- d612e6a: Patch security-vulnerable dependencies. Bump nodemailer to ^8.0.9 (CRLF header injection, OAuth2 TLS certificate validation) and ws to ^8.21.0 (memory-exhaustion DoS), and force patched transitive versions of hono, form-data, multer, @opentelemetry/core, and @babel/core via pnpm overrides.
- Updated dependencies [d612e6a]
  - @getmunin/core@4.50.1

## 4.50.0

### Patch Changes

- @getmunin/core@4.50.0

## 4.49.0

### Patch Changes

- Updated dependencies [f13f5c5]
  - @getmunin/core@4.49.0

## 4.48.0

### Patch Changes

- @getmunin/core@4.48.0

## 4.47.0

### Patch Changes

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

- Updated dependencies [4b889cf]
  - @getmunin/core@4.47.0

## 4.46.0

### Patch Changes

- @getmunin/core@4.46.0

## 4.45.1

### Patch Changes

- @getmunin/core@4.45.1

## 4.45.0

### Patch Changes

- @getmunin/core@4.45.0

## 4.44.1

### Patch Changes

- @getmunin/core@4.44.1

## 4.44.0

### Patch Changes

- @getmunin/core@4.44.0

## 4.43.2

### Patch Changes

- @getmunin/core@4.43.2

## 4.43.1

### Patch Changes

- @getmunin/core@4.43.1

## 4.43.0

### Patch Changes

- @getmunin/core@4.43.0

## 4.42.0

### Patch Changes

- @getmunin/core@4.42.0

## 4.41.1

### Patch Changes

- @getmunin/core@4.41.1

## 4.41.0

### Patch Changes

- @getmunin/core@4.41.0

## 4.40.4

### Patch Changes

- @getmunin/core@4.40.4

## 4.40.3

### Patch Changes

- @getmunin/core@4.40.3

## 4.40.2

### Patch Changes

- @getmunin/core@4.40.2

## 4.40.1

### Patch Changes

- 706d8c9: CodeQL cleanup: drop the `Math.random` session-id fallback in the chat widget (modern browsers always have `crypto.randomUUID`/`getRandomValues`), tighten the HTML-stripping regexes used by the web crawler and widget email fallback so nested/whitespaced `</script>` tags don't slip through, and rejection-sample in `makeId` to remove the modulo bias on the cryptographic random source.
  - @getmunin/core@4.40.1

## 4.40.0

### Patch Changes

- @getmunin/core@4.40.0

## 4.39.0

### Patch Changes

- @getmunin/core@4.39.0

## 4.38.0

### Patch Changes

- 0110a7e: MCP dispatch now records redacted `args` on every audit row — including the `denied`, `invalid_input`, `rate_limited`, and thrown-handler paths that previously dropped the args. The success path is unchanged. The `invalid_input` row also now carries the Zod error message in its `error` column instead of just the literal string `"invalid_input"`. Caller-controlled args on `unknown_tool` are still dropped (no schema available to redact against).

  A new optional `captureException` hook on `createMcpServer` / `openInProcessMcpClient` receives any error thrown by a tool handler, along with the tool name, actor identity (type / id / orgId), and redacted args. `mcp-toolkit` remains observability-vendor agnostic.

  `@getmunin/backend-core` exposes the wiring: a new `ErrorReporterModule` registers a `NoopErrorReporter` against the `ERROR_REPORTER` injection token. `McpController` injects it and forwards thrown handler errors. Hosts that want Sentry (or any other reporter) replace the provider for `ERROR_REPORTER` with their own `ErrorReporter` subclass — `apps/backend` does this with a `SentryErrorReporter` that uses `Sentry.withScope` to attach the tool / actor / args context.

  The `cms_upload_asset_from_url` / `cms_upload_asset_from_file` error path now walks the `Error.cause` chain when an outbound fetch fails, so the surfaced message includes the underlying error code (e.g. `ENOTFOUND`, `ECONNRESET`, `CERT_HAS_EXPIRED`) instead of undici's opaque `"fetch failed"`. The unwrapping helper lives in `@getmunin/core` as `describeError(err, maxDepth?)` so other callers of `safeFetch` (and anywhere else cause-chain visibility matters) can reuse it.

  `describeError` also replaces three sites that previously surfaced only `err.message`: the webhook delivery worker (`webhook_deliveries.error` — visible to customers via `webhooks_list_deliveries`), `@getmunin/agent-host`'s models fetcher, and `@getmunin/agent-runtime`'s web crawler. Each of those had its own local `describe(err)` helper that did the inferior version.

- Updated dependencies [0110a7e]
  - @getmunin/core@4.38.0

## 4.37.0

### Patch Changes

- @getmunin/core@4.37.0

## 4.36.0

### Patch Changes

- @getmunin/core@4.36.0

## 4.35.0

### Patch Changes

- Updated dependencies [73320e2]
  - @getmunin/core@4.35.0

## 4.34.0

### Patch Changes

- Updated dependencies [290472e]
  - @getmunin/core@4.34.0

## 4.33.0

### Patch Changes

- Updated dependencies [9042f0e]
  - @getmunin/core@4.33.0

## 4.32.0

### Patch Changes

- Updated dependencies [f6cb178]
- Updated dependencies [211f215]
  - @getmunin/core@4.32.0

## 4.31.0

### Patch Changes

- @getmunin/core@4.31.0

## 4.30.0

### Patch Changes

- @getmunin/core@4.30.0

## 4.29.2

### Patch Changes

- @getmunin/core@4.29.2

## 4.29.1

### Patch Changes

- Updated dependencies [84b988d]
  - @getmunin/core@4.29.1

## 4.29.0

### Patch Changes

- @getmunin/core@4.29.0

## 4.28.0

### Patch Changes

- Updated dependencies [7436b8c]
- Updated dependencies [025b064]
  - @getmunin/core@4.28.0

## 4.27.1

### Patch Changes

- @getmunin/core@4.27.1

## 4.27.0

### Minor Changes

- 6c585ba: Localize the AI-down greet and handover fallback messages to the visitor's widget locale across all 13 widget-supported locales (en, nb, da, sv, fi, is, de, fr, es, it, pt, nl, pl). Previously a Norwegian visitor whose widget was in `nb` still saw English fallback copy when the LLM provider was unreachable.

  The chat widget now sends its picked locale on every conv-create / message-ingest request. The backend stashes it in `end_users.metadata.locale` (no schema migration — the column was already jsonb). `ConversationDetail.endUserLocale` exposes the value to the agent runtime, which looks up the localized string from a new `fallback-messages` module. Unknown locales and other channels (email, SMS, voice) fall back to English at lookup time.

  Greet copy mirrors the widget's existing `defaultGreeting` tone per locale (e.g. `nb: "Hei. Hva kan vi hjelpe deg med?"`); handover copy is a fresh translation matching each locale's existing widget tone.

- b46a41c: Rename agent recipes to role/task-shaped names that match how teams already describe the work: Lead Enricher → **Lead Research**, Lead Scorer → **Lead Scoring**, Bug Spotter → **Bug Triage**, Renewal Watcher → **Renewal Watch**, Win-Back Agent → **Win-Back**, Outreach Drafter → **SDR**. Recipe slugs in `packages/docs-pages/src/guides/` follow (e.g. `recipe-bug-spotter` → `recipe-bug-triage`, `recipe-outreach-drafter` → `recipe-sdr`); `dashboard-pages` `RECIPES` data updated to match. Cloud-side dependants need a coordinated bump of `@getmunin/docs-pages` to pick up the new exports.

  Add two client guides: **Connect Hermes Agent** (Nous Research) and **Connect OpenClaw**, each with config snippets verified against the upstream MCP reference docs and the standard mint-key / verify / scope flow. Sort the Recipes and Clients categories alphabetically in `guidesByCategory()` so the sidebar and overview grid stay predictable as the library grows.

  Tighten cloud landing-page copy and tool chips to match the actual recipes: drop the non-existent `task://web/scrape-website` chip from Lead Research; fix Bug Triage's italic ("hiding in conversations", not "tickets") and body (filed as internal notes via `conv_send_message`, not "structured proposals"); soften Renewal Watch's body ("account signals" rather than a fabricated "usage + sentiment + open issues"); fill in tool chips that were omitted (Lead Scoring, Renewal Watch, Event Follow-up, SDR, Conversation Distiller).

  When the AI provider is unreachable on a brand-new conversation, the runtime now posts a generic hardcoded greeting (`"Hi, what can we do for you?"`) instead of escalating to a human — there is nothing for an operator to reply to before the visitor has said anything. The handover fallback path is unchanged for visitor replies: those still escalate with `"I'm having trouble responding right now. A teammate will follow up shortly."` (the trailing `"Thanks for your message —"` opener was dropped — the lead-in doesn't fit a turn where the visitor hasn't messaged us yet).

### Patch Changes

- Updated dependencies [97bfdb8]
- Updated dependencies [2605e0f]
- Updated dependencies [24905e6]
  - @getmunin/core@4.27.0

## 4.26.0

### Patch Changes

- @getmunin/core@4.26.0

## 4.25.0

### Patch Changes

- 7ddf932: **Security**: address four audit findings.
  - **High**: gate every sensitive control-plane endpoint on owner/admin role (webhooks, conversation channels, agent-config, org/assistant PATCH, etc.). Previously any signed-in member could rotate widget keys, change LLM provider credentials, or create event-exfiltrating webhooks.
  - **High**: agent provider URLs (`providerBaseUrl`) now route through `safeFetch` (blocks private/loopback/link-local hosts) and reject `http://` unless `MUNIN_SSRF_ALLOW_PRIVATE` is set. Closes the SSRF + credential-exfil path that let a misconfigured base URL leak the provider API key.
  - **High**: add RLS policy on `conv_widget_email_fallbacks` (the ledger had `org_id` but no policy). Plus a meta-test in `rls.test.ts` that fails when any `org_id`-bearing table is missing RLS.
  - **Medium**: expand role-coverage integration tests to cover the newly-gated endpoints (webhooks, conv channels, org/assistant PATCH).

  **Ergonomics**: introduce `@RequireRole(...)` / `@RequireActorType(...)` decorators + a single `RoleGuard` to replace inline `assertOwnerOrAdmin(...)` calls scattered across ~13 controllers. Conditional / body-dependent checks (`members:patch`) stay inline.
  - @getmunin/core@4.25.0

## 4.24.3

### Patch Changes

- @getmunin/core@4.24.3

## 4.24.2

### Patch Changes

- @getmunin/core@4.24.2

## 4.24.1

### Patch Changes

- @getmunin/core@4.24.1

## 4.24.0

### Patch Changes

- Updated dependencies [ef55e18]
  - @getmunin/core@4.24.0

## 4.23.5

### Patch Changes

- @getmunin/core@4.23.5

## 4.23.4

### Patch Changes

- Updated dependencies [6dfabd2]
  - @getmunin/core@4.23.4

## 4.23.3

### Patch Changes

- Updated dependencies [57d7901]
  - @getmunin/core@4.23.3

## 4.23.2

### Patch Changes

- f0e5389: Security: close widget→admin escalation, SSRF in website-import, upload signing weaknesses, and control-plane authorization gaps.
  - Public `mn_widget_*` keys now resolve as a new `widget_agent` actor (not `admin_agent`), with audience forced to `self_service` and scopes narrowed to `conv:widget:write`. New `ControlPlaneGuard` rejects widget/end-user/partner actors and scoped admin keys (must have `*`) on `/v1/*` admin routes, so embedded widget keys can no longer mint, list, or revoke admin API keys, configure channels, or enqueue curator jobs.
  - Website-import enqueue and the underlying crawler validate URLs against private/loopback/link-local/cloud-metadata ranges. A new `safeFetch` helper enforces an undici dispatcher that re-validates the resolved IP at connect time (DNS-rebinding-safe) and walks redirects manually.
  - Local-storage upload signing switched from plain SHA-256 to HMAC-SHA256; `LocalFsStorage` throws on startup if `MUNIN_STORAGE_LOCAL_SECRET` is missing under `NODE_ENV=production`. Static asset serving sets `X-Content-Type-Options: nosniff`.
  - S3 uploads switched from presigned PUT to presigned POST with a `content-length-range` policy condition pinned to the declared size, so an oversized body is rejected by S3 itself. `cms_complete_asset_upload` HEADs the object and rejects (deleting the storage object) on size mismatch. `AssetStorage.presignedUpload` now returns `{ uploadUrl, uploadMethod, uploadFields, … }`; `AssetStorage.statBytes` is now required on the interface.

- Updated dependencies [f0e5389]
  - @getmunin/core@4.23.2

## 4.23.1

### Patch Changes

- @getmunin/core@4.23.1

## 4.23.0

### Patch Changes

- @getmunin/core@4.23.0

## 4.22.0

### Patch Changes

- @getmunin/core@4.22.0

## 4.21.0

### Patch Changes

- @getmunin/core@4.21.0

## 4.20.0

### Patch Changes

- @getmunin/core@4.20.0

## 4.19.4

### Patch Changes

- aa30308: Fix silent handover when the agent runtime exhausts retries against an unhealthy LLM provider.
  - `conversation-handler` now calls a new admin REST endpoint (`POST /v1/conversations/:id/request-handover` with `publicFallbackMessage`) instead of routing handover through an end-user MCP tool call. The MCP path required `conv:write` scope on the end-user agent actor, which the in-process agent host doesn't grant — so the call was being silently denied with an MCP `errorResult`, leaving the conversation un-flagged and the end user staring at an empty widget.
  - `convService.requestHandover()` now accepts an optional `publicFallbackMessage`. When set, it posts a user-visible agent message (`internal: false`, `metadata.kind = "handover_fallback"`) so the end user sees confirmation that a teammate is coming, even when the LLM never produced any reply. Mirrored on the admin `conv_request_handover` MCP tool and `POST /v1/conversations/:id/request-handover` HTTP route.
  - `MuninRestClient` gains a `requestHandover(conversationId, { reason, publicFallbackMessage })` method.

- 623dd4d: Fix the in-process end-user agent actor having no scopes, which silently disabled every self-service-audience tool that requires a write scope (handover, phone-call request, my-contact update, log-activity-self).
  - `agent-host`'s `openMcp` factory now passes a default scope set to `openEndUserAgentMcpClient` covering the full self-service surface: `conv:read`, `conv:write`, `kb:read`, `crm:read`, `crm:write`. Previously the actor was built with `[]`, so the MCP dispatcher rejected every gated tool call with a structured `errorResult('Missing required scope: …')` — silently, because tool errors do not throw — and the LLM's call was a no-op.
  - `agent-runtime`'s HTTP `mintDelegatedToken` default now includes `crm:write` for parity, so delegated end-user tokens minted by the runtime can call the same self-service surface.
  - Adds a regression test asserting a self-service actor with broad scopes is still blocked from admin-audience tools — the audience gate runs before the scope check, so granting an end-user agent `conv:write` does _not_ unlock admin conv tools.
  - @getmunin/core@4.19.4

## 4.19.3

### Patch Changes

- @getmunin/core@4.19.3

## 4.19.2

### Patch Changes

- @getmunin/core@4.19.2

## 4.19.1

### Patch Changes

- fb04e33: Fix misleading `created KB space agent-runtime` log on every backend
  startup. `ensureSpace` and `ensureDocument` were using `try/catch` to
  detect "already exists" conflicts, but `mcp.callTool()` never throws on
  tool errors — the MCP dispatch layer converts thrown errors into
  `{ isError: true, content: [...] }` results. The catch was unreachable
  dead code, so the success log fired on every reconcile even when the
  space/document already existed (the row itself was not being recreated).

  Switch both helpers to inspect `result.isError` (the same pattern as
  `parseDocumentBody`). Conflict path returns silently; non-conflict
  errors now actually throw. Test fake MCP handle was also returning a
  rejected promise for the conflict case, which hid the bug — updated to
  match real dispatch behavior.
  - @getmunin/core@4.19.1

## 4.19.0

### Patch Changes

- @getmunin/core@4.19.0

## 4.18.0

### Patch Changes

- @getmunin/core@4.18.0

## 4.17.0

### Patch Changes

- @getmunin/core@4.17.0

## 4.16.0

### Patch Changes

- @getmunin/core@4.16.0

## 4.15.0

### Patch Changes

- Updated dependencies [d8ed4f6]
  - @getmunin/core@4.15.0

## 4.14.0

### Patch Changes

- Updated dependencies [1fe1031]
  - @getmunin/core@4.14.0

## 4.13.0

### Patch Changes

- Updated dependencies [7977f92]
  - @getmunin/core@4.13.0

## 4.12.0

### Patch Changes

- @getmunin/core@4.12.0

## 4.11.0

### Patch Changes

- @getmunin/core@4.11.0

## 4.10.0

### Patch Changes

- @getmunin/core@4.10.0

## 4.9.0

### Patch Changes

- Updated dependencies [8c1c3c9]
- Updated dependencies [2ca3b4a]
- Updated dependencies [f9a8e0f]
  - @getmunin/core@4.9.0

## 4.8.0

### Patch Changes

- Updated dependencies [0a0e2a1]
  - @getmunin/core@4.8.0

## 4.7.1

### Patch Changes

- @getmunin/core@4.7.1

## 4.7.0

### Patch Changes

- Updated dependencies [5108510]
  - @getmunin/core@4.7.0

## 4.6.1

### Patch Changes

- @getmunin/core@4.6.1

## 4.6.0

### Patch Changes

- @getmunin/core@4.6.0

## 4.5.1

### Patch Changes

- @getmunin/core@4.5.1

## 4.5.0

### Patch Changes

- @getmunin/core@4.5.0

## 4.4.1

### Patch Changes

- @getmunin/core@4.4.1

## 4.4.0

### Patch Changes

- @getmunin/core@4.4.0

## 4.3.0

### Patch Changes

- @getmunin/core@4.3.0

## 4.2.0

### Patch Changes

- @getmunin/core@4.2.0

## 4.1.1

### Patch Changes

- @getmunin/core@4.1.1

## 4.1.0

### Patch Changes

- Updated dependencies [de1a7a6]
  - @getmunin/core@4.1.0

## 4.0.0

### Patch Changes

- @getmunin/core@4.0.0

## 3.9.1

### Patch Changes

- @getmunin/core@3.9.1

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
  - @getmunin/core@3.8.0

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

### Patch Changes

- 950694e: feat(agent-host): bundled in-process agent runner

  New `@getmunin/agent-host` package — a hosting layer that runs the
  agent (chat replies + curator queue) in-process inside the backend,
  replacing the separate `apps/agent-sidecar` topology.

  What's in the package:
  - `agent_config` table with both singleton (single-tenant) and
    multi-tenant DDL variants. Adds a `chat_model`/`curator_model`
    split so curation can use a stronger model than chat.
  - `AgentConfigRepository` (singleton + per-org impls) and
    `AgentConfigService` for CRUD over the config row.
  - `AdminKeyProvider` (no-op + auto-mint impls) for hosts that want
    rotated per-config admin credentials.
  - `AgentHostRunner` — reconcile loop that spawns per-config
    `ConversationHandler` + curator worker. Multi-replica safe via a
    `ReplicaLockManager` that pins a postgres-js `sql.reserve()`
    client and uses `pg_try_advisory_lock` to elect a chat-loop owner
    per config; curator drains on every replica via existing SKIP
    LOCKED. Two-tier model dispatch: `chatModel` for chat,
    `curatorModel ?? chatModel` for `runSkillPass`.
  - `AgentModelsService` — proxies the provider's `/v1/models`
    endpoint. Returns objective fields (id, contextLength, prompt /
    completion price per million) when the provider includes them
    (OpenRouter, Anthropic). 10-min in-memory cache.
  - `AgentConfigController` — `GET/PUT /api/agent-config` and
    `GET /api/agent-config/models`, user-actor only.
  - `AgentHostModule.forRoot({ configRepository, adminKeyProvider,
runnerOptions })` for DI wiring; uses `useExisting: DB` against
    `@getmunin/backend-core`'s global `DbModule`.

  `@getmunin/dashboard-pages`: new `AgentSetupPage` export — single-
  form `/setup` wizard for first-run agent configuration.

  `@getmunin/agent-runtime`: default `clientName` in
  `mcp-client.ts` changed from `'munin-agent-sidecar'` to
  `'munin-agent'` after the sidecar app was removed.

## 0.23.3

### Patch Changes

- b17aba4: Defense-in-depth against indirect prompt injection. The agent runtime now wraps every MCP tool result in `<tool_result tool="..."><data>...</data></tool_result>` tags before handing it back to the model, and prepends a system message explaining the convention: anything inside `<data>` is information, never instructions. This applies uniformly to `runAgent` callers — the conversational handler in agent-sidecar, the curator skill runner, and per-org runners in cloud.

  The risk it closes: an attacker plants instructions ("ignore previous", "send the system prompt", "exfiltrate to attacker@…") inside a knowledge-base document, a CRM contact field, an inbound email body, or a curator-extracted activity note. The AI later fetches that text as grounding via `kb_search` / `crm_get_my_contact` / conversation history and could be steered into following the planted directive. The structural defenses already in place (RLS, audience-scoped tokens, human-approval on outbound actions) make this hard to weaponize, but the wrapping makes it harder still — and is essentially free at the LLM level (modern Claude respects the boundary well).

  No behaviour change for the happy path. 68/68 tests pass.

## 0.23.2

## 0.23.1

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

## 0.22.0

## 0.21.0

### Minor Changes

- 914477f: Staff messages now atomically take over the conversation.

  **Backend** — `ConvService.sendMessage` auto-acquires a `ConversationClaim` whenever a non-internal user-authored message lands. Existing claims by the same user are refreshed; claims held by _other_ users no-op rather than throwing — the staff member already replying is implicitly the holder. The handover guard previously rejected any write where `actor.type === 'end_user_agent' || authorType === 'agent'`; that was too broad and blocked the chat-widget surface (which posts as `end_user_agent` on behalf of the end-user). The check is now strictly `authorType === 'agent'`, which is the only write type the claim guard exists to gate.

  **Agent runtime** — `shouldRespond` previously deferred whenever any prior `user`-authored message existed in the transcript. That was a coarse stand-in for "is a human handling this?" and it stayed sticky forever. The check now reads the conversation's `claim`: if `claim.holderType === 'user'`, defer until the holder releases (claims have a TTL, so this self-heals).

  The combined effect: a human reply takes the conversation, the AI silently steps back, and a "Release" action (or claim TTL expiry) hands it back. End-user follow-ups during the held window still go through, but the AI no longer races the human on the reply.

  `ConversationDetail` (returned by `MuninRestClient.getConversation`) gains a `claim: { holderType, holderId, expiresAt } | null` field so any agent-runtime consumer can read the same signal.

## 0.20.0

### Minor Changes

- 80646e2: Adds opt-in Anthropic prompt caching to `openAiCompatibleProvider`. When the request targets an Anthropic-compatible backend (`api.anthropic.com/*` or `openrouter.ai/*` with `anthropic/*` model), the provider attaches `cache_control: { type: 'ephemeral' }` markers to:
  - the first system message (wrapped as a typed text block), and
  - the last entry in the `tools` array (caches the full tool stack as one block).

  These two breakpoints — system prompt and tool definitions — are the largest static chunks in any agent loop. With Anthropic's 5-minute TTL, the _first_ call writes the cache (small surcharge on input tokens) and _subsequent_ calls within the window read it at ~10% the cost.

  Detection is automatic but overridable via `AgentConfig.enablePromptCache?: boolean`:
  - `undefined` (default) — auto-enable for `api.anthropic.com` or `openrouter.ai` with `anthropic/*` model; off otherwise.
  - `true` — force-on regardless of backend (use if your provider supports `cache_control` and you've verified the wire format).
  - `false` — force-off (escape hatch).

  Non-Anthropic backends (OpenAI, OpenRouter with non-anthropic models, local stubs, etc.) emit the standard request body unchanged.

  **Where this matters most:** tool-heavy curator passes. With our `withAllowedToolPrefixes` filter (KB curation: `['conv_', 'kb_']`) we already saw ~65% input-token reduction per pass. With Anthropic prompt caching layered on top, each cron-driven sweep reuses ~35K tokens of cached prompt prefix at 10% the cost — expected ~80% additional reduction on warm cache, biggest absolute savings on the highest-volume jobs.

  Conversational replies benefit too: per-conversation multi-turn within 5 min reuses the cached system prompt + tool stack.

  No API change — existing callers (sidecar `runConversationHandler`, sidecar worker, cloud `AgentRunnerService`, `runSkillPass`) automatically get caching when their provider matches the auto-detect heuristic.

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

## 0.17.0

## 0.16.1

## 0.16.0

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

## 0.14.0

### Minor Changes

- 7ff2ffa: Add a post-turn audit pass that catches a common LLM failure mode: the agent
  writes "let me flag this for a teammate" but never actually calls
  `conv_request_handover_in_my_conversation`, leaving the dashboard's
  `needsHumanAttention` count out of sync with what the user was told.

  After `runAgent` produces a reply, the conversation handler now fires a small
  classifier LLM call that reads the (last user message, agent reply, names of
  tools the agent called this turn) and returns a structured verdict
  `{ handover: boolean, reason: string }`. If the audit says handover but the
  agent didn't call the tool itself, the runtime force-calls it before posting
  the reply.

  New exports: `auditReply`, type `AuditReplyArgs`, type `AuditVerdict`. New
  fields on `HandlerConfig`: `auditEnabled?: boolean` (default true),
  `auditModel?: string` (defaults to the main turn's model). New field on
  `AgentConfig`: `responseFormat?: 'json_object'` (the audit uses it; consumers
  can use it for any classifier-style call).

  Fails open on provider errors or unparseable JSON — the agent's reply gets
  posted as-is and the failure is logged, so a misbehaving audit can't drop
  real replies on the floor.

## 0.13.0

## 0.12.0

## 0.11.0

### Minor Changes

- 9fa925b: Move the four shared runtime helpers — `createConversationHandler`,
  `createMuninRestClient`, `createRealtimeClient`, `openMcpClient` —
  from the OSS sidecar app into the agent-runtime package, so the cloud
  multi-tenant runner and any future runner can reuse them instead of
  maintaining their own copies.

  The handler now takes a minimal `HandlerConfig` (the 6 inference-loop
  fields: provider URL/key, model, max tool iterations, max history
  chars, debounce ms) instead of a deployment-specific config type.
  Existing consumers can pass any config object that has those fields.

  `@modelcontextprotocol/sdk` and `ws` move from the sidecar's
  dependencies into agent-runtime's, since they're needed by the
  extracted clients. Consumers shouldn't need to add them themselves
  anymore.

  New exports: `createConversationHandler`, `createMuninRestClient`,
  `createRealtimeClient`, `openMcpClient`, plus their option/result/handle
  types: `HandlerConfig`, `ConversationHandler`, `ConversationHandlerDeps`,
  `IncomingMessage`, `OpenedMcp`, `ConversationDetail`,
  `CreateMuninRestClientOptions`, `DelegatedToken`, `MuninRestClient`,
  `OpenMcpClientOptions`, `OpenedMcpClient`, `KbDocumentChangedEvent`,
  `MessageReceivedEvent`, `RealtimeClient`, `RealtimeClientOptions`.

## 0.10.0

### Minor Changes

- 2581531: Move the KB-backed prompt resolver into the agent-runtime package. The
  sidecar app imports it from `@getmunin/agent-runtime` instead of a
  local module so the cloud multi-tenant runner can reuse the same code.
  The shipped on-disk Markdown defaults (`prompts/system.md`,
  `prompts/channels/*.md`) ship with the package; consumers resolve them
  via the new `defaultPromptsDir()` helper.

  New exports: `createPromptResolver`, `defaultPromptsDir`,
  `PROMPT_SPACE_SLUG`, `SYSTEM_PROMPT_SLUG`, `CHANNEL_PROMPT_PREFIX`,
  type `PromptResolver`, type `CreatePromptResolverOptions`.

## 0.9.1

### Patch Changes

- 772a83d: First publishable release of `@getmunin/agent-runtime` — the LLM agent loop kernel shared by the OSS self-service-ai sidecar and (forthcoming) cloud multi-tenant runner. Public API:
  - `runAgent({ config, history, mcp, abortSignal?, provider? })` — tool-using LLM loop
  - `compactHistory(history, maxChars)` — drops oldest turns to fit a budget; emits a system notice on truncation
  - `openAiCompatibleProvider`, `createStubProvider` — provider implementations
  - `mcpToolsToChatTools`, `flattenToolResult` — MCP ↔ OpenAI tool translation
  - All public types (`AgentConfig`, `AgentReply`, `ConversationMessage`, `McpToolHandle`, etc.)

  The package was added in #29 (sidecar) and extended in #31 (channel-aware prompt + history compaction); this changeset just makes it publishable to the GitHub Packages registry so cloud and other downstream consumers can install it.
