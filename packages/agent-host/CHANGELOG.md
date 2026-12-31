# @getmunin/agent-host

## 5.68.0

### Patch Changes

- Updated dependencies [886720b]
  - @getmunin/backend-core@5.68.0
  - @getmunin/agent-runtime@5.68.0
  - @getmunin/core@5.68.0
  - @getmunin/db@5.68.0
  - @getmunin/types@5.68.0

## 5.67.0

### Patch Changes

- Updated dependencies [b866554]
  - @getmunin/backend-core@5.67.0
  - @getmunin/agent-runtime@5.67.0
  - @getmunin/core@5.67.0
  - @getmunin/db@5.67.0
  - @getmunin/types@5.67.0

## 5.66.0

### Minor Changes

- 83bda9c: Background agent jobs use far fewer model tokens.

  - The weekly knowledge-base, contact clean-up and first-touch passes are only queued for organizations that have something new to process. The knowledge-base pass now names the conversations to review: ones where a person answered in the last 7 days and no earlier pass, pending candidate or decision covers that answer. A handover that was closed without a human answer, or answered with an unedited draft, is no longer reviewed. One pass covers at most 10 conversations; the server logs how many it left out.
  - Setting a topic and title, and extracting a contact when a conversation closes, start with the conversation already loaded and stop as soon as their writes succeed, so they usually need one model call instead of several.
  - Background jobs read a compact version of a conversation, without delivery state, repeated ids and empty fields. `conv_get_conversation` returns the same result as before to every other caller.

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

- a8ae9e2: Checking an AI provider's address and key now stops after eight seconds, and so does fetching its model list. Only one provider change is checked at a time for each organization. A second one sent meanwhile gets a message asking to try again.
- Updated dependencies [83bda9c]
- Updated dependencies [f4ceaa9]
- Updated dependencies [992ff6c]
- Updated dependencies [d6c9131]
- Updated dependencies [24a61ca]
- Updated dependencies [cc1bb10]
- Updated dependencies [9fad0eb]
- Updated dependencies [6efbc5e]
- Updated dependencies [f159aad]
- Updated dependencies [6e79684]
  - @getmunin/types@5.66.0
  - @getmunin/agent-runtime@5.66.0
  - @getmunin/backend-core@5.66.0
  - @getmunin/db@5.66.0
  - @getmunin/core@5.66.0

## 5.65.0

### Minor Changes

- ba1d85a: A custom MCP server can now ask the customer to verify who they are. When a tool result says `verification_required` and carries a link, Munin shows it as a button under the agent's reply in the chat widget and in email, and as a plain link in SMS and in the text part of an email. The label is written in the customer's language.

  The link is only used when it is `https` on the same host as the connection, and it is kept out of what the model reads. A reply that waits for approval keeps its button. The inbox shows that the draft has one, and a draft whose link has expired can no longer be sent.

- 1e1c9e1: A custom MCP server can tell Munin that the customer has finished verifying, and the agent answers the original question without waiting for a new message. The identity assertion carries a `verification_callback` token for the conversation, valid for 48 hours. The server sends it to `POST /v1/public/connectors/verification-finished` once the customer is verified.

  Munin adds a note to the conversation, reopens it if it was closed, and lets the agent look the question up again. The server's tool still decides whether the customer is verified. A repeated callback does nothing. Drafts, handover and conversations a person has taken over work as before. New event: `conversation.verification_finished`.

### Patch Changes

- Updated dependencies [1852da4]
- Updated dependencies [2c9317e]
- Updated dependencies [ba1d85a]
- Updated dependencies [1e1c9e1]
  - @getmunin/backend-core@5.65.0
  - @getmunin/types@5.65.0
  - @getmunin/agent-runtime@5.65.0
  - @getmunin/core@5.65.0
  - @getmunin/db@5.65.0

## 5.64.0

### Patch Changes

- Updated dependencies [de1f6a6]
- Updated dependencies [44ad268]
  - @getmunin/backend-core@5.64.0
  - @getmunin/agent-runtime@5.64.0
  - @getmunin/core@5.64.0
  - @getmunin/db@5.64.0
  - @getmunin/types@5.64.0

## 5.63.0

### Patch Changes

- 3577e3f: Stop the built-in agent from greeting or replying several times in one chat.

  After a database outage, the agent host's 30-second reconcile kept firing while the first one was still waiting on the database. Once the database came back, every queued reconcile started a runner for the same organization, and a runner that was replaced was never unsubscribed. Each copy shares the replica's runner identity, so all of them passed the conversation claim and answered: a widget visitor saw the opening greeting up to five times, and sometimes two answers to one question.

  - Reconcile runs one at a time; a tick that arrives while one is still running is skipped.
  - Starting, restarting and stopping an organization's runner go through one per-organization queue, and a runner is always torn down before another takes its place.
  - Sending an agent reply now locks the conversation before checking for a newer reply, so two replies racing to answer the same message can no longer both be stored.
  - A conversation keeps at most one opening greeting: a second one is refused with `greet_superseded`, which the agent already treats as a silent skip.
  - Runner start-up now looks up whether the chat model accepts images inside the organization's context; it used to fail on every start and treat every model as text-only.

- Updated dependencies [3577e3f]
- Updated dependencies [f3cec3e]
- Updated dependencies [db37327]
- Updated dependencies [4d4105d]
- Updated dependencies [abfd6de]
- Updated dependencies [a976e66]
- Updated dependencies [a5724ff]
- Updated dependencies [c47ee86]
  - @getmunin/backend-core@5.63.0
  - @getmunin/db@5.63.0
  - @getmunin/types@5.63.0
  - @getmunin/core@5.63.0
  - @getmunin/agent-runtime@5.63.0

## 5.62.0

### Minor Changes

- 3d6459c: Background jobs now account for the tokens their failed attempts used. A skill pass that fails partway through reports the tokens it had already spent, the runner sends them with the failure, and `POST /v1/curator/jobs/:id/fail` accepts an optional `totalTokens`. A new `curator_jobs.spent_tokens` column adds up every attempt, failed and successful, while `last_total_tokens` keeps meaning the successful attempt. The migration backfills `spent_tokens` from `last_total_tokens`.

  The AI-tokens usage page ranks jobs by `spent_tokens`, so a job that failed before succeeding, or never succeeded, shows its full cost instead of leaving it under "Not attributed".

### Patch Changes

- Updated dependencies [3d6459c]
- Updated dependencies [3d6459c]
  - @getmunin/agent-runtime@5.62.0
  - @getmunin/backend-core@5.62.0
  - @getmunin/db@5.62.0
  - @getmunin/core@5.62.0
  - @getmunin/types@5.62.0

## 5.61.1

### Patch Changes

- Updated dependencies [c39f142]
- Updated dependencies [1049a05]
  - @getmunin/backend-core@5.61.1
  - @getmunin/agent-runtime@5.61.1
  - @getmunin/core@5.61.1
  - @getmunin/db@5.61.1
  - @getmunin/types@5.61.1

## 5.61.0

### Patch Changes

- @getmunin/backend-core@5.61.0
  - @getmunin/agent-runtime@5.61.0
  - @getmunin/core@5.61.0
  - @getmunin/db@5.61.0
  - @getmunin/types@5.61.0

## 5.60.0

### Patch Changes

- @getmunin/agent-runtime@5.60.0
  - @getmunin/backend-core@5.60.0
  - @getmunin/core@5.60.0
  - @getmunin/db@5.60.0
  - @getmunin/types@5.60.0

## 5.59.0

### Patch Changes

- Updated dependencies [4d5de58]
  - @getmunin/backend-core@5.59.0
  - @getmunin/agent-runtime@5.59.0
  - @getmunin/core@5.59.0
  - @getmunin/db@5.59.0
  - @getmunin/types@5.59.0

## 5.58.0

### Patch Changes

- Updated dependencies [bdcee7f]
- Updated dependencies [84d088b]
- Updated dependencies [3d24455]
- Updated dependencies [7ec58cd]
- Updated dependencies [20214ac]
  - @getmunin/backend-core@5.58.0
  - @getmunin/db@5.58.0
  - @getmunin/core@5.58.0
  - @getmunin/agent-runtime@5.58.0
  - @getmunin/types@5.58.0

## 5.57.0

### Patch Changes

- Updated dependencies [14f8c49]
- Updated dependencies [c8630e2]
  - @getmunin/backend-core@5.57.0
  - @getmunin/agent-runtime@5.57.0
  - @getmunin/core@5.57.0
  - @getmunin/db@5.57.0
  - @getmunin/types@5.57.0

## 5.56.1

### Patch Changes

- Updated dependencies [f13b9d1]
  - @getmunin/backend-core@5.56.1
  - @getmunin/agent-runtime@5.56.1
  - @getmunin/core@5.56.1
  - @getmunin/db@5.56.1
  - @getmunin/types@5.56.1

## 5.56.0

### Patch Changes

- e954c5e: Bump dependencies to their latest minor and patch releases, including better-auth 1.7.28, NestJS 12.6, React 19.3, nodemailer 10.6 and mailparser 3.15. No major versions change. `@nestjs/common` is held at exactly 12.6.0 because 12.6.1 types `applyDecorators` with a return value that TypeScript rejects as a method or class decorator. Norwegian mobile numbers now display as `+47 999 99 999` instead of in pairs, following libphonenumber's updated metadata.
- Updated dependencies [e954c5e]
- Updated dependencies [5361aab]
- Updated dependencies [343ad7d]
- Updated dependencies [3cab42c]
- Updated dependencies [cc41f5f]
  - @getmunin/agent-runtime@5.56.0
  - @getmunin/backend-core@5.56.0
  - @getmunin/core@5.56.0
  - @getmunin/db@5.56.0
  - @getmunin/types@5.56.0

## 5.55.0

### Patch Changes

- Updated dependencies [be3ae49]
  - @getmunin/backend-core@5.55.0
  - @getmunin/agent-runtime@5.55.0
  - @getmunin/core@5.55.0
  - @getmunin/db@5.55.0
  - @getmunin/types@5.55.0

## 5.54.2

### Patch Changes

- @getmunin/backend-core@5.54.2
  - @getmunin/agent-runtime@5.54.2
  - @getmunin/core@5.54.2
  - @getmunin/db@5.54.2
  - @getmunin/types@5.54.2

## 5.54.1

### Patch Changes

- Updated dependencies [eb2c801]
- Updated dependencies [3231fb6]
  - @getmunin/backend-core@5.54.1
  - @getmunin/agent-runtime@5.54.1
  - @getmunin/core@5.54.1
  - @getmunin/db@5.54.1
  - @getmunin/types@5.54.1

## 5.54.0

### Patch Changes

- Updated dependencies [3f1fad2]
- Updated dependencies [07e6d79]
  - @getmunin/backend-core@5.54.0
  - @getmunin/agent-runtime@5.54.0
  - @getmunin/core@5.54.0
  - @getmunin/db@5.54.0
  - @getmunin/types@5.54.0

## 5.53.0

### Patch Changes

- Updated dependencies [5b5c344]
- Updated dependencies [a473a7d]
- Updated dependencies [cf2d407]
- Updated dependencies [99eb7fd]
- Updated dependencies [1f25916]
- Updated dependencies [b6067b8]
- Updated dependencies [5dbb12a]
- Updated dependencies [ae0ae20]
  - @getmunin/db@5.53.0
  - @getmunin/backend-core@5.53.0
  - @getmunin/types@5.53.0
  - @getmunin/agent-runtime@5.53.0
  - @getmunin/core@5.53.0

## 5.52.1

### Patch Changes

- Updated dependencies [b05fa82]
- Updated dependencies [a8a095f]
  - @getmunin/backend-core@5.52.1
  - @getmunin/agent-runtime@5.52.1
  - @getmunin/core@5.52.1
  - @getmunin/db@5.52.1
  - @getmunin/types@5.52.1

## 5.52.0

### Patch Changes

- Updated dependencies [bfedd0b]
- Updated dependencies [51a0423]
- Updated dependencies [f049b3c]
  - @getmunin/backend-core@5.52.0
  - @getmunin/core@5.52.0
  - @getmunin/agent-runtime@5.52.0
  - @getmunin/db@5.52.0
  - @getmunin/types@5.52.0

## 5.51.0

### Patch Changes

- Updated dependencies [965df22]
  - @getmunin/backend-core@5.51.0
  - @getmunin/types@5.51.0
  - @getmunin/agent-runtime@5.51.0
  - @getmunin/core@5.51.0
  - @getmunin/db@5.51.0

## 5.50.0

### Patch Changes

- Updated dependencies [7e18952]
  - @getmunin/backend-core@5.50.0
  - @getmunin/agent-runtime@5.50.0
  - @getmunin/core@5.50.0
  - @getmunin/db@5.50.0
  - @getmunin/types@5.50.0

## 5.49.0

### Minor Changes

- 82430d1: New events for journeys and webhooks: `crm.contact.unsubscribed` when a contact follows an outreach or broadcast unsubscribe link, `conversation.message.bounced` when a hard bounce notice arrives, and `outreach.outcome.recorded` when outcome extraction writes `outreachOutcome` to a contact. System alerts gain a `journeys` source. Journey validation now warns about agent steps when the org has no LLM provider configured: agent-host provides an `LLM_AVAILABILITY` port that backend-core reads without depending on agent-host, and `AgentHostModule` is now global so the port reaches feature modules.

### Patch Changes

- 853391a: Journey fixes from review of the closed loop: `outreach.outcome.recorded` fires only when the outcome is new, and a call step waits for the outcome of its own call; resuming a step or journey the monitor paused restarts its guardrail measurement instead of re-pausing on the same data; step runs record their version so moving runs or deleting old traces no longer distorts split samples and results, and retention keeps split steps; moving runs re-checks each run under a lock; an approval is decided once; `journeys_propose_change` refuses an invalid spec without opening a draft and serialises with other proposals; the LLM availability port comes from a small global module instead of making all of agent-host global, and runs in a savepoint; Slack journey labels stay inside the org; the Shopify webhook answers unknown and unsigned calls the same way and ignores unreadable dates.
- Updated dependencies [188f43b]
- Updated dependencies [f854002]
- Updated dependencies [1ea7795]
- Updated dependencies [ffdfdf2]
- Updated dependencies [e9e172b]
- Updated dependencies [0510ace]
- Updated dependencies [131c31e]
- Updated dependencies [0dad486]
- Updated dependencies [17ee11f]
- Updated dependencies [ea4a2c8]
- Updated dependencies [7fcea45]
- Updated dependencies [109a97f]
- Updated dependencies [9bb0e17]
- Updated dependencies [07b8cec]
- Updated dependencies [d67a2db]
- Updated dependencies [7b6a351]
- Updated dependencies [8d5a43c]
- Updated dependencies [2e84199]
- Updated dependencies [008a9a3]
- Updated dependencies [69e88f8]
- Updated dependencies [c07c18a]
- Updated dependencies [9b266c6]
- Updated dependencies [7714bc9]
- Updated dependencies [6a2de58]
- Updated dependencies [3af36fe]
- Updated dependencies [2309f29]
- Updated dependencies [819a5c7]
- Updated dependencies [188f43b]
- Updated dependencies [853391a]
- Updated dependencies [853391a]
- Updated dependencies [853391a]
- Updated dependencies [853391a]
- Updated dependencies [18b266f]
- Updated dependencies [b775772]
- Updated dependencies [dddac05]
- Updated dependencies [82430d1]
- Updated dependencies [e32a230]
- Updated dependencies [910e921]
- Updated dependencies [8f3e2b5]
- Updated dependencies [bccea5a]
- Updated dependencies [ca5f1c7]
- Updated dependencies [1abd29e]
- Updated dependencies [4152b48]
- Updated dependencies [5331110]
- Updated dependencies [82d0987]
- Updated dependencies [f8732c6]
- Updated dependencies [e8a1b2f]
- Updated dependencies [91d8afb]
  - @getmunin/backend-core@5.49.0
  - @getmunin/db@5.49.0
  - @getmunin/types@5.49.0
  - @getmunin/core@5.49.0
  - @getmunin/agent-runtime@5.49.0

## 5.48.4

### Patch Changes

- Updated dependencies [0b22014]
- Updated dependencies [0e9445b]
  - @getmunin/agent-runtime@5.48.4
  - @getmunin/backend-core@5.48.4
  - @getmunin/core@5.48.4
  - @getmunin/db@5.48.4
  - @getmunin/types@5.48.4

## 5.48.3

### Patch Changes

- Updated dependencies [2143742]
  - @getmunin/backend-core@5.48.3
  - @getmunin/core@5.48.3
  - @getmunin/db@5.48.3
  - @getmunin/agent-runtime@5.48.3
  - @getmunin/types@5.48.3

## 5.48.2

### Patch Changes

- b7c5291: Upgrade dependencies with published security advisories: `@modelcontextprotocol/server` and `@modelcontextprotocol/client` to 2.3.0 (cross-client message delivery on shared transports, request-validation memory exhaustion, bearer tokens accepted across audiences, credentials re-sent on cross-origin redirects) and `zod` to 4.6.6 (memory exhaustion on oversized constrained collections). Transitive `ip-address`, `follow-redirects`, `launch-editor`, `shell-quote` and `vite` are pinned past their advisories too.
- Updated dependencies [d2cc203]
- Updated dependencies [b7c5291]
  - @getmunin/agent-runtime@5.48.2
  - @getmunin/backend-core@5.48.2
  - @getmunin/core@5.48.2
  - @getmunin/types@5.48.2
  - @getmunin/db@5.48.2

## 5.48.1

### Patch Changes

- Updated dependencies [a27703a]
  - @getmunin/backend-core@5.48.1
  - @getmunin/agent-runtime@5.48.1
  - @getmunin/core@5.48.1
  - @getmunin/db@5.48.1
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

- bb78813: Custom MCP servers no longer receive a customer's identity when the email that prompted the reply may be forged. If the latest customer message on an email conversation failed its DMARC check or was forwarded, the signed `X-Munin-Identity` assertion now leaves out `sub`, `email`, `phone`, `name` and their provenance, and carries an `identity_withheld` claim (`sender_auth_failed` or `sender_forwarded`) instead. A spoofed `From:` address could previously reach the org's own server as `channel_asserted` and let a personal tool act as that customer; servers that gate on `email` and its provenance, as the reference implementation does, now refuse with no change on their side. This matches the refusal Munin's own order, booking and contact self-service tools already apply. The custom MCP connector skill and the "Connect your own system" guide describe the withheld assertion.
- Updated dependencies [85153b7]
- Updated dependencies [e676699]
- Updated dependencies [bb78813]
- Updated dependencies [f9f30fc]
- Updated dependencies [cdb062c]
- Updated dependencies [3576592]
- Updated dependencies [9e2c63e]
  - @getmunin/core@5.48.0
  - @getmunin/backend-core@5.48.0
  - @getmunin/agent-runtime@5.48.0
  - @getmunin/types@5.48.0
  - @getmunin/db@5.48.0

## 5.47.0

### Patch Changes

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

- a481097: A stored connector secret, mail password or LLM provider key is no longer sent to a host it was not entered for. Before, an update that changed a connection's address kept the stored secret, so the next call sent it to the new host. That turned "agents never see credentials" into two tool calls for a prompt-injected agent.

  - `connectors_update_connection` and `PATCH /v1/connectors/:id` refuse a change that moves a connection to a different origin unless the secret is supplied in the same change. The error is `connectors_secret_required`. This covers a custom MCP `url`, Magento and Gastroplanner `baseUrl`, and Shopify `shopDomain`. Adapters mark these fields with the new `endpoint` flag on `ConnectorConfigFieldInfo`, which `/v1/connectors/vendors` now returns. A different path or letter case on the same origin keeps the secret.
  - `conv_configure_email_channel` refuses a changed SMTP or IMAP `host` unless that transport's password comes with the change. The error is `conv_secret_required`.
  - `PUT /v1/agent-config` refuses a `providerBaseUrl` on a different origin when an org key is stored and no new `providerApiKey` comes with it. The error is `agent_config_key_required`. The check runs before the key is decrypted, so neither the credential probe nor the model list ever reaches the new host. A path change on the same origin keeps the key, and an org with no stored key, or one clearing its key in the same change, can change the URL freely. Before, switching provider presets re-sent the old key to the new provider to validate it.
  - The dashboard asks for the secret again once the address changes: in the connector dialog, the email channel dialog, and the AI provider card on the setup wizard and AI settings page. All three error codes have English and Norwegian messages.

  The agent path is unchanged in one respect: secrets are still rejected there. An agent moves a connection by deleting it and creating it again, which returns a fresh credential link, or leaves the change to a person in the dashboard.

  `ResolvedProviderAuth` is now a union: a `managed: true` result must carry its own `baseUrl`. The runner no longer falls back to the org's `providerBaseUrl` for a managed key. If a host's `resolveProviderAuth` returns a managed key without a base URL, the runner logs an error and does not start, instead of sending a deployment-supplied key to an address the tenant chose. **Hosts that pass `resolveProviderAuth`** must include `baseUrl` on every managed result. TypeScript callers get a compile error until they do.

- Updated dependencies [a481097]
- Updated dependencies [0a40a23]
- Updated dependencies [47c7301]
- Updated dependencies [e29ed5c]
- Updated dependencies [76f98ce]
- Updated dependencies [773fa18]
- Updated dependencies [47c7301]
- Updated dependencies [9e80684]
- Updated dependencies [9e80684]
- Updated dependencies [9e80684]
- Updated dependencies [76f98ce]
- Updated dependencies [fcc6699]
- Updated dependencies [47c7301]
- Updated dependencies [a481097]
- Updated dependencies [36a0190]
- Updated dependencies [fdc79d3]
- Updated dependencies [2e47422]
  - @getmunin/backend-core@5.47.0
  - @getmunin/core@5.47.0
  - @getmunin/agent-runtime@5.47.0
  - @getmunin/db@5.47.0
  - @getmunin/types@5.47.0

## 5.46.0

### Patch Changes

- Updated dependencies [3a9d690]
- Updated dependencies [51ea7c0]
- Updated dependencies [db1ef83]
  - @getmunin/backend-core@5.46.0
  - @getmunin/db@5.46.0
  - @getmunin/types@5.46.0
  - @getmunin/agent-runtime@5.46.0
  - @getmunin/core@5.46.0

## 5.45.0

### Patch Changes

- Updated dependencies [c450995]
- Updated dependencies [99eb704]
- Updated dependencies [c40a8e7]
- Updated dependencies [c533e86]
- Updated dependencies [65f3da3]
- Updated dependencies [5260afc]
- Updated dependencies [75fff57]
- Updated dependencies [4c1c679]
- Updated dependencies [2f8ba18]
  - @getmunin/backend-core@5.45.0
  - @getmunin/db@5.45.0
  - @getmunin/core@5.45.0
  - @getmunin/agent-runtime@5.45.0
  - @getmunin/types@5.45.0

## 5.44.0

### Minor Changes

- 80f946a: The support agent now knows which channel a conversation arrived on. Its system prompt gains a `[Channel]` block naming the channel and its id, placed after the channel-type descriptor. Until now an org with two chat widgets, one per website, gave the agent the same `channel-chat` descriptor for both and no way to tell the sites apart.

  The block also carries a per-channel descriptor when the `agent-runtime` KB space holds one. Its slug is `channel-` followed by the channel id with `_` replaced by `-`, so channel `cch_abc123` reads `channel-cch-abc123`. It adds to the channel-type descriptor rather than replacing it, so it only needs to say what is specific to that channel, such as which site the agent answers for. The runner reads it the first time one of that channel's conversations needs a reply, then follows edits, new documents and deletions as they happen. Unlike the seeded prompts, these per-channel documents can be deleted. `GET /v1/conversations/:id` returns the channel's `channelName`. `skill://conv/serve-multiple-sites` walks through the setup.

- 45e840a: A host's `beforeGenerate` gate can now return a `notice` (`{ title, detail? }`) with its denial, meaning the denial needs someone to act and won't clear on its own. A quota that has run out is the case it was added for. Until now any denial was silent: the reply was skipped and one log line written, with no message to the visitor, no handover and no alert. A visitor on an organization with no AI quota left got no answer, and nobody at the organization could tell why.

  When a chat reply is denied with a notice, the conversation now falls back exactly as it does when the provider keeps failing. A reply is handed over to a human, using the notice title as the reason and, when the agent sends directly, the localized "a teammate will follow up" message to the visitor. A draft request gets an internal note. A greeting gets the static greeting. The agent host also opens an organization alert (source `quota`, severity `error`) with the notice's title and detail. Owners are emailed under the existing `quota` notification policy. The same alert opens when scheduled curator work is denied with a notice, so an organization with no live conversations still finds out. The alert resolves on the next successful generation.

  A denial without a notice keeps the old behaviour (skip and log), which is right for transient gates such as a per-minute rate limit, where the awaiting-reply sweep retries on its own. `onGenerateBlocked` now receives the notice as a second argument.

### Patch Changes

- Updated dependencies [73edcf9]
- Updated dependencies [80f946a]
- Updated dependencies [80f946a]
- Updated dependencies [80f946a]
- Updated dependencies [45e840a]
  - @getmunin/agent-runtime@5.44.0
  - @getmunin/core@5.44.0
  - @getmunin/backend-core@5.44.0
  - @getmunin/db@5.44.0
  - @getmunin/types@5.44.0

## 5.43.0

### Patch Changes

- Updated dependencies [327cfcd]
- Updated dependencies [f336f40]
  - @getmunin/backend-core@5.43.0
  - @getmunin/types@5.43.0
  - @getmunin/agent-runtime@5.43.0
  - @getmunin/core@5.43.0
  - @getmunin/db@5.43.0

## 5.42.0

### Patch Changes

- Updated dependencies [d75847f]
- Updated dependencies [2647f25]
- Updated dependencies [f22be10]
- Updated dependencies [2d52fe3]
  - @getmunin/backend-core@5.42.0
  - @getmunin/agent-runtime@5.42.0
  - @getmunin/core@5.42.0
  - @getmunin/db@5.42.0
  - @getmunin/types@5.42.0

## 5.41.0

### Patch Changes

- Updated dependencies [32f3356]
- Updated dependencies [32f3356]
- Updated dependencies [186b3c6]
- Updated dependencies [a58e120]
- Updated dependencies [bd86dd9]
  - @getmunin/backend-core@5.41.0
  - @getmunin/db@5.41.0
  - @getmunin/core@5.41.0
  - @getmunin/agent-runtime@5.41.0
  - @getmunin/types@5.41.0

## 5.40.0

### Patch Changes

- Updated dependencies [c333e4c]
  - @getmunin/backend-core@5.40.0
  - @getmunin/agent-runtime@5.40.0
  - @getmunin/core@5.40.0
  - @getmunin/db@5.40.0
  - @getmunin/types@5.40.0

## 5.39.2

### Patch Changes

- Updated dependencies [481a40e]
  - @getmunin/backend-core@5.39.2
  - @getmunin/types@5.39.2
  - @getmunin/agent-runtime@5.39.2
  - @getmunin/core@5.39.2
  - @getmunin/db@5.39.2

## 5.39.1

### Patch Changes

- @getmunin/backend-core@5.39.1
  - @getmunin/agent-runtime@5.39.1
  - @getmunin/core@5.39.1
  - @getmunin/db@5.39.1
  - @getmunin/types@5.39.1

## 5.39.0

### Patch Changes

- f5b61a1: The monthly CMS stale-content curator sweep is gone, and an agent run that outgrows the model's context window no longer reports the AI provider as down.

  **CMS stale-content sweep removed.** `curator-cms-stale` enqueued `skill://cms/review-stale-entries` for every org on the 1st of each month, but its report was written to `curator_jobs.last_reply_text` and shown nowhere, so nobody could act on it. The skill stays and is now written for an on-demand review: an admin agent runs it when the operator asks and acts only on the items they confirm. `MUNIN_CURATOR_CMS_STALE_CRON` is no longer read, the skill is no longer a known curator job, and any such job still queued fails without retrying.

  **`cms_list_versions` returns summaries.** It used to return every version of an entry with its full data and no size limit, so a few long, often-edited entries could fill a 128k-token context window by themselves. Versions now come back newest first with long text shortened to a lead and a word count in `fieldSummary`, under the same 30k-character budget as `cms_list_entries`, with `limit` (default 50, max 200) and `dropped` for versions left out. The new `cms_get_version` reads one version in full.

  **Tool results are bounded inside an agent run.** A single tool result over 60k characters is truncated with a note telling the model to narrow the request. Once all tool results in a run add up to more than 160k characters, the oldest ones are replaced with a short placeholder (the newest is always kept whole), so a long tool loop can't push the prompt past the context window.

  **A context-window overflow is a failure of that request, not of the provider.** A 400/413/422 whose message says the input exceeds the context length is classified as `provider_context_length`. It does not open the "AI provider error" alert, does not stop the curator queue, and is not retried, since the same input would overflow again. A conversation reply hands over after the first attempt instead of retrying three times, and an image turn that overflows no longer marks the model as unable to read images.

- Updated dependencies [f5b61a1]
  - @getmunin/agent-runtime@5.39.0
  - @getmunin/backend-core@5.39.0
  - @getmunin/types@5.39.0
  - @getmunin/core@5.39.0
  - @getmunin/db@5.39.0

## 5.38.1

### Patch Changes

- Updated dependencies [48ad229]
  - @getmunin/agent-runtime@5.38.1
  - @getmunin/backend-core@5.38.1
  - @getmunin/core@5.38.1
  - @getmunin/db@5.38.1
  - @getmunin/types@5.38.1

## 5.38.0

### Minor Changes

- 55e57fe: Find out a conversation's language when the customer writes, not when a teammate first opens it. Before, a conversation's language stayed unknown until someone opened it in the inbox, so every first open ran a model call and showed "Translating…", even when the customer wrote the teammate's own language and nothing needed translating. The agent host now makes one short model call when a customer message arrives and the conversation's language is still unknown, and stores the result. The conversation is then usually ready by the time a teammate opens it: nothing to translate if the customer writes their language, the translation request right away if not.

  - `GET /v1/conversations/:id/language-detection` returns up to three recent public customer messages while the conversation's language is unknown, and none once it is known. `POST /v1/conversations/:id/customer-language` records a detected language. It only sets a language that is still unknown and never overwrites one, and it emits the new `conversation.language_detected` event.
  - `TranslationRestClient` gains `getLanguageDetectionSample` and `saveCustomerLanguage`. `TranslationHandler` gains `detect(conversationId)`, which uses the same generate gate as translation. `detectLanguage()` is exported for other runtimes.
  - Detection skips auto-replies and suppressed conversations. It runs again on the next customer message if the model gives no usable language tag.
  - The inbox says "Detecting language…" instead of "Translating…" while the language is still unknown, which is still the case for conversations from before this release until a new customer message arrives or someone opens them.
  - Both markers sit in the header's meta line as plain text in the same muted colour as the rest of that line, without the pulsing cobalt dot.

### Patch Changes

- d0767e1: Pin the remaining internal prompts in plain-text snapshots under `src/__prompts__/`. The agent's reply and draft-request turns, the system notes every turn carries, the chat greeting seed, and the company profile generated from a website import are covered. The last inline prompt text (the conversation-context and company-context blocks, the note about messages left out of the context window, and the company-profile system prompt) now has a name. The prompts sent are unchanged.
- Updated dependencies [55e57fe]
- Updated dependencies [8ea998d]
- Updated dependencies [d0767e1]
- Updated dependencies [3fa187c]
- Updated dependencies [aa2917d]
  - @getmunin/backend-core@5.38.0
  - @getmunin/agent-runtime@5.38.0
  - @getmunin/types@5.38.0
  - @getmunin/core@5.38.0
  - @getmunin/db@5.38.0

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

- df70b38: Reply in your own language, and the customer gets it in theirs. In a conversation whose customer writes another language, the composer shows a "Translate to <language>" checkbox, on by default. You write and edit in your own language. On send, the reply is translated and the translation goes out, while what you wrote is kept as that message's translation, so the thread shows your own words and "Show original" shows what the customer received. Untick the box to send as typed; the button then says "Send in <your language>".

  - `POST /v1/conversations/:id/messages` takes `translateFrom`, the language the teammate wrote in. The reply is translated into the conversation's `customerLanguage` before it is stored and delivered. If translation fails, nothing is sent (`conv_translation_failed`). If the customer's language is not known yet, the reply is refused (`conv_translation_unavailable`). Draft slots and the edited-draft stamp are checked against what the teammate wrote, not the translation. Only teammates can use it: an agent writes the customer's language itself.
  - backend-core gains `MessageTranslatorRegistry`, a hook the in-process agent host fills in. It translates on the fast model, under the same metering and generate gate as chat replies.
  - `POST /v1/conversations/:id/request-draft` takes `language`, which rides on `conversation.draft_requested`. The agent then drafts in that language instead of the customer's, so a draft asked for with translation on arrives in the teammate's language, ready to edit.
  - A draft asked for in a given language is checked once more after the agent writes it. A cheap pass on the audit model rewrites it into that language when the agent slipped into the customer's, and answers `OK` (a few tokens) when it is already right. The audit is told the language is intentional, so it no longer flags a Norwegian draft to a Spanish customer as a mismatch.
  - The composer shows what the agent is doing in the reply box itself, on the agent's cool tint. While it writes, the box carries "Writing draft" (or "Writing draft from your notes", with the notes folded behind Show) over three skeleton lines, then the text as it streams in. A finished draft is labelled "Draft · Reject" and stays tinted and editable; once edited, the tint goes and the label reads "Edited draft · Discard", which brings the agent's version back. Teammates who don't hold the conversation see the same skeleton, then the draft labelled "Draft · Preview". Reject and Restore move out of the actions menu into the label, and "Release" becomes "Release conversation".
  - Clicking another composer action while one is in flight no longer briefly disables the rest, and a draft seen first on a phone-width window no longer shows an empty box after widening to desktop.

### Patch Changes

- Updated dependencies [b6bbdd7]
- Updated dependencies [f01b611]
- Updated dependencies [09d81c8]
- Updated dependencies [2b2d59a]
- Updated dependencies [11d73ca]
- Updated dependencies [692bdbe]
- Updated dependencies [1e6b073]
- Updated dependencies [4b1378b]
- Updated dependencies [8c3ceb9]
- Updated dependencies [f4f514e]
- Updated dependencies [88301e6]
- Updated dependencies [126b291]
- Updated dependencies [afaf944]
- Updated dependencies [4c333bc]
- Updated dependencies [6fbbe6f]
- Updated dependencies [dd19a4a]
- Updated dependencies [b9ed9d5]
- Updated dependencies [9fb0ec4]
- Updated dependencies [8b218f0]
- Updated dependencies [8781428]
- Updated dependencies [022b4ed]
- Updated dependencies [df70b38]
- Updated dependencies [1421181]
- Updated dependencies [0ea66cf]
  - @getmunin/backend-core@5.37.0
  - @getmunin/core@5.37.0
  - @getmunin/types@5.37.0
  - @getmunin/agent-runtime@5.37.0
  - @getmunin/db@5.37.0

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

- Updated dependencies [cc68c99]
- Updated dependencies [72209ca]
- Updated dependencies [26413c0]
- Updated dependencies [8ebf90e]
  - @getmunin/backend-core@5.36.0
  - @getmunin/core@5.36.0
  - @getmunin/agent-runtime@5.36.0
  - @getmunin/db@5.36.0
  - @getmunin/types@5.36.0

## 5.35.0

### Patch Changes

- Updated dependencies [c351bfa]
- Updated dependencies [c351bfa]
  - @getmunin/backend-core@5.35.0
  - @getmunin/agent-runtime@5.35.0
  - @getmunin/core@5.35.0
  - @getmunin/db@5.35.0
  - @getmunin/types@5.35.0

## 5.34.0

### Patch Changes

- Updated dependencies [b3103d8]
- Updated dependencies [f94f4e2]
  - @getmunin/backend-core@5.34.0
  - @getmunin/db@5.34.0
  - @getmunin/core@5.34.0
  - @getmunin/agent-runtime@5.34.0
  - @getmunin/types@5.34.0

## 5.33.0

### Patch Changes

- Updated dependencies [bb4fa0d]
- Updated dependencies [3c570fe]
- Updated dependencies [96529f3]
- Updated dependencies [d8a22c3]
  - @getmunin/backend-core@5.33.0
  - @getmunin/db@5.33.0
  - @getmunin/core@5.33.0
  - @getmunin/agent-runtime@5.33.0
  - @getmunin/types@5.33.0

## 5.32.0

### Patch Changes

- Updated dependencies [2b7d025]
- Updated dependencies [2e3c303]
  - @getmunin/backend-core@5.32.0
  - @getmunin/agent-runtime@5.32.0
  - @getmunin/core@5.32.0
  - @getmunin/db@5.32.0
  - @getmunin/types@5.32.0

## 5.31.0

### Patch Changes

- Updated dependencies [4bab452]
- Updated dependencies [dc54f0a]
  - @getmunin/backend-core@5.31.0
  - @getmunin/types@5.31.0
  - @getmunin/core@5.31.0
  - @getmunin/db@5.31.0
  - @getmunin/agent-runtime@5.31.0

## 5.30.1

### Patch Changes

- Updated dependencies [2633f68]
- Updated dependencies [2633f68]
  - @getmunin/backend-core@5.30.1
  - @getmunin/agent-runtime@5.30.1
  - @getmunin/core@5.30.1
  - @getmunin/db@5.30.1
  - @getmunin/types@5.30.1

## 5.30.0

### Patch Changes

- Updated dependencies [fa3e72e]
- Updated dependencies [d6fa084]
  - @getmunin/backend-core@5.30.0
  - @getmunin/types@5.30.0
  - @getmunin/agent-runtime@5.30.0
  - @getmunin/core@5.30.0
  - @getmunin/db@5.30.0

## 5.29.0

### Patch Changes

- @getmunin/backend-core@5.29.0
  - @getmunin/agent-runtime@5.29.0
  - @getmunin/core@5.29.0
  - @getmunin/db@5.29.0
  - @getmunin/types@5.29.0

## 5.28.0

### Patch Changes

- Updated dependencies [e847dcf]
- Updated dependencies [a3881ba]
- Updated dependencies [88588e0]
- Updated dependencies [bfc4369]
- Updated dependencies [efc2d61]
- Updated dependencies [cb89e7f]
- Updated dependencies [d948367]
- Updated dependencies [68828d0]
- Updated dependencies [533d563]
- Updated dependencies [c7c43da]
- Updated dependencies [9d68e6d]
- Updated dependencies [cb89e7f]
- Updated dependencies [bfc4369]
- Updated dependencies [b313935]
- Updated dependencies [bfc4369]
- Updated dependencies [011af1a]
- Updated dependencies [3c732fe]
- Updated dependencies [5104064]
- Updated dependencies [9ef22f0]
  - @getmunin/agent-runtime@5.28.0
  - @getmunin/backend-core@5.28.0
  - @getmunin/db@5.28.0
  - @getmunin/core@5.28.0
  - @getmunin/types@5.28.0

## 5.27.0

### Patch Changes

- Updated dependencies [5c38fab]
- Updated dependencies [dad4ff1]
- Updated dependencies [551dce9]
  - @getmunin/backend-core@5.27.0
  - @getmunin/agent-runtime@5.27.0
  - @getmunin/core@5.27.0
  - @getmunin/db@5.27.0
  - @getmunin/types@5.27.0

## 5.26.0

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

- Updated dependencies [9bdf853]
- Updated dependencies [7572eb4]
- Updated dependencies [ed50fb4]
- Updated dependencies [8322ecb]
- Updated dependencies [e98febb]
- Updated dependencies [8c49080]
- Updated dependencies [f42363f]
- Updated dependencies [570e387]
- Updated dependencies [ff02e59]
  - @getmunin/agent-runtime@5.26.0
  - @getmunin/backend-core@5.26.0
  - @getmunin/types@5.26.0
  - @getmunin/core@5.26.0
  - @getmunin/db@5.26.0

## 5.25.1

### Patch Changes

- Updated dependencies [2bd3138]
  - @getmunin/db@5.25.1
  - @getmunin/backend-core@5.25.1
  - @getmunin/core@5.25.1
  - @getmunin/agent-runtime@5.25.1
  - @getmunin/types@5.25.1

## 5.25.0

### Patch Changes

- Updated dependencies [2b00a18]
- Updated dependencies [c88c894]
- Updated dependencies [b3339ed]
- Updated dependencies [95a5426]
- Updated dependencies [2392431]
- Updated dependencies [2bf9032]
- Updated dependencies [0ab35ca]
- Updated dependencies [7127c88]
- Updated dependencies [0dbd9a6]
  - @getmunin/backend-core@5.25.0
  - @getmunin/db@5.25.0
  - @getmunin/agent-runtime@5.25.0
  - @getmunin/core@5.25.0
  - @getmunin/types@5.25.0

## 5.24.1

### Patch Changes

- Updated dependencies [7db0272]
- Updated dependencies [2125993]
  - @getmunin/backend-core@5.24.1
  - @getmunin/db@5.24.1
  - @getmunin/core@5.24.1
  - @getmunin/agent-runtime@5.24.1
  - @getmunin/types@5.24.1

## 5.24.0

### Patch Changes

- eed5055: Remember a junk sender, so their next thread costs nothing.

  A spammer does not send one message — they send eight, each in its own thread with its own subject. `mark_spam` (the runtime audit action) and an operator's own mark both wrote `conv_conversations.status` and nothing else, so the judgment died with the thread: the same sender was re-judged eight times, each at the cost of a knowledge-base search, a drafted reply and an audit pass, and each of those drafts then sat in the review queue waiting for a human to delete it. `resolveDelivery` only ever checked the status of the conversation in front of it.

  Marking a conversation spam now stamps its contact (`conv_contacts.spam_marked_at` / `spam_marked_by`). Inbound from a stamped contact is settled during ingest — the conversation is created `spam`, no handover is raised, no curator job is enqueued, and the realtime event carries the suppression so the runner returns before it fetches anything. No model runs at all. An existing open thread from a flagged sender is settled the same way when their next message lands.

  The flag comes off through ordinary operator actions rather than a special tool: reopening any of that sender's conversations clears it, and so does a teammate posting a public reply on one — a person choosing to answer someone is proof they are not junk. A mistaken mark repairs itself the moment anyone engages.

  `conv_conversations.suppressed_reason` is new alongside it: `auto_reply`, `bounce`, `no_reply_address` or `spam_sender` when ingest settled a conversation on its own, `null` when a person opened it (including when an operator marked it spam by hand — the status already records that judgment). The same fact was already on the first inbound message's metadata, but JSONB is not something the inbox can index, and an operator auditing what got suppressed needs exactly this column. `conv_list_conversations` and `GET /v1/conversations{,/queue}` take `suppressedReason` (a reason, `any`, or `none`) and `channelType` filters, and `since` now reaches the control plane too.

  Migration `0094_conv_spam_sender_memory` backfills all three: existing suppressed conversations get their reason lifted off the message metadata, contacts who already own a spam-marked conversation are stamped, and their unanswered open threads are settled — a thread a teammate has already replied to keeps its status whatever the sender's reputation.

  `skill://conv/stop-junk-senders` documents the whole lifecycle, including when _not_ to mark spam: a terse message, an empty body with the detail in an attachment, or a real question in broken English are all normal shapes for genuine mail.

- Updated dependencies [9f28c8a]
- Updated dependencies [9f28c8a]
- Updated dependencies [c7997e2]
- Updated dependencies [5187e80]
- Updated dependencies [19da6d9]
- Updated dependencies [79701a4]
- Updated dependencies [eed5055]
- Updated dependencies [0075b67]
- Updated dependencies [a2b6100]
- Updated dependencies [91179f9]
  - @getmunin/backend-core@5.24.0
  - @getmunin/agent-runtime@5.24.0
  - @getmunin/db@5.24.0
  - @getmunin/core@5.24.0
  - @getmunin/types@5.24.0

## 5.23.3

### Patch Changes

- Updated dependencies [96d2ca2]
- Updated dependencies [6640bb1]
- Updated dependencies [9419210]
- Updated dependencies [c73c424]
  - @getmunin/backend-core@5.23.3
  - @getmunin/core@5.23.3
  - @getmunin/db@5.23.3
  - @getmunin/agent-runtime@5.23.3
  - @getmunin/types@5.23.3

## 5.23.2

### Patch Changes

- Updated dependencies [f24b8a4]
  - @getmunin/backend-core@5.23.2
  - @getmunin/db@5.23.2
  - @getmunin/core@5.23.2
  - @getmunin/agent-runtime@5.23.2
  - @getmunin/types@5.23.2

## 5.23.1

### Patch Changes

- Updated dependencies [7def0de]
- Updated dependencies [7def0de]
  - @getmunin/backend-core@5.23.1
  - @getmunin/db@5.23.1
  - @getmunin/core@5.23.1
  - @getmunin/agent-runtime@5.23.1
  - @getmunin/types@5.23.1

## 5.23.0

### Patch Changes

- Updated dependencies [c1ca0d2]
- Updated dependencies [c1ca0d2]
- Updated dependencies [c1ca0d2]
- Updated dependencies [c8d437d]
  - @getmunin/backend-core@5.23.0
  - @getmunin/agent-runtime@5.23.0
  - @getmunin/core@5.23.0
  - @getmunin/db@5.23.0
  - @getmunin/types@5.23.0

## 5.22.0

### Minor Changes

- ba7c5ac: Show a model's name in the picker, not just its id.

  The picker rendered the raw model id, so a deployment offering built-in models could only
  present them as `gpt-oss-120b` and `qwen3.5-397b-a17b` — accurate, and unreadable to the
  person choosing. `ModelEntry` gains a `label`, and `formatModel` uses it as the head of the
  option while pushing the id into the detail line beside context length and pricing, so the
  list reads `GPT-OSS 120B (chat) · gpt-oss-120b · 128k ctx`. The id stays visible on purpose:
  it is what actually goes to the provider, and it is what an operator matches against the
  provider's own catalogue.

  Two sources fill it, mirroring how `supportsVision` is resolved:

  - **The host**, through `AgentHostModule`'s `defaultProviderModels`: `ProviderModelOffer`
    gains an optional `label`, so `{ id: 'gpt-oss-120b', label: 'GPT-OSS 120B' }` names a
    managed model. Bare strings keep working and report `null`.
  - **The provider's own `/models` payload**, which already carried the name the host was
    hardcoding. OpenRouter returns `name` ("Anthropic: Claude Haiku 4.5") and Anthropic
    returns `display_name`; `readModelLabel` reads either. Plain OpenAI returns neither, so
    those entries keep showing the id — which is what its own docs call them anyway.

  The picker's sort moves from the id to the displayed name (`modelSortKey`), because a list
  labelled with names but ordered by hidden ids looks arbitrary. `value` on each option is
  still the id, so nothing about what gets saved or sent changes.

### Patch Changes

- @getmunin/backend-core@5.22.0
  - @getmunin/agent-runtime@5.22.0
  - @getmunin/core@5.22.0
  - @getmunin/db@5.22.0
  - @getmunin/types@5.22.0

## 5.21.0

### Minor Changes

- e07fa6c: feat(agent-host): let a managed provider offer several models instead of pinning one

  A deployment can supply the LLM itself, so an org never has to bring its own key. That
  managed provider resolved the model through `ResolvedProviderAuth.model`, and the runner
  applied that one value to **both** tiers: `auth.model ?? config.fastModel` and
  `auth.model ?? config.smartModel ?? …`. So an org on the managed provider could pick a
  model in the dashboard, the write would persist, and generation would silently ignore it.
  Offering a second managed model was impossible without changing this line.

  **Breaking for hosts that pass `resolveProviderAuth`:** `model` is replaced by `models`,
  the list of models that provider offers, first entry the default. A single-element list
  is the old pinning behaviour exactly, so `model: 'x'` becomes `models: ['x']`. The two
  fields together would have allowed a default outside its own allow-list — one more state
  to define and test for nothing, since ordering already expresses which is the default.
  Dropping `model` also makes the migration a compile error rather than a silently ignored
  property. Display order is unaffected: the dashboard sorts models by id.

  `resolveModelTiers` reads the org's own `fastModel` / `smartModel` whenever they appear
  in the list, falling back to the first entry for a choice the provider no longer offers.
  Hosts that pass no `models` (every org on its own key) keep reading the org's config as
  before.

  Two consequences of the old shape are fixed with it:

  - **An org on the managed provider could persist a model that does not exist.**
    `resolveModels` bailed on `!apiKey` before validating, because validation meant asking
    the org's provider for its `/models`. It now validates against the managed list when
    the org has no key of its own, throwing the same `agent_config_invalid_model` the
    bring-your-own-key path throws — the dashboard's existing
    `errors.agent_config_invalid_model` copy already reads correctly for it. With no
    managed list configured the early return stands, so deployments without one behave
    exactly as before.
  - **`GET /v1/agent-config/models` answered `supported: false` for those orgs**, leaving a
    host no way to publish its managed models other than hardcoding them into its provider
    preset. It now serves them, and switching a provider card to the managed preset reads
    the endpoint when the preset carries no list of its own, so the model picker fills in
    without a reload. A preset that does list models still wins. `listForCurrentActor` also
    stops reading the config row before it knows whether there is a key to use it with.

  The list reaches both through `AgentHostModule.forRoot{,Async}({ defaultProviderModels })`,
  normalized (trimmed, blanks dropped, deduped, configured order kept) into the new
  `DEFAULT_PROVIDER_MODELS` token.

  Note for whoever wires a second model up: token quotas are counted per token with no
  regard for which model produced them, so a frontier-priced model shares the cap of a
  cheap one until the host weights it.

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

- Updated dependencies [cae6a1b]
- Updated dependencies [b787e96]
- Updated dependencies [b787e96]
- Updated dependencies [25857bf]
- Updated dependencies [727e2a3]
- Updated dependencies [68a769c]
- Updated dependencies [0817af4]
- Updated dependencies [b787e96]
- Updated dependencies [b787e96]
- Updated dependencies [8ddf18f]
- Updated dependencies [cae6a1b]
- Updated dependencies [9b48cf5]
  - @getmunin/agent-runtime@5.21.0
  - @getmunin/types@5.21.0
  - @getmunin/backend-core@5.21.0
  - @getmunin/core@5.21.0
  - @getmunin/db@5.21.0

## 5.20.0

### Patch Changes

- Updated dependencies [0f80a64]
  - @getmunin/backend-core@5.20.0
  - @getmunin/agent-runtime@5.20.0
  - @getmunin/core@5.20.0
  - @getmunin/db@5.20.0
  - @getmunin/types@5.20.0

## 5.19.0

### Patch Changes

- Updated dependencies [f46a162]
  - @getmunin/backend-core@5.19.0
  - @getmunin/agent-runtime@5.19.0
  - @getmunin/core@5.19.0
  - @getmunin/db@5.19.0
  - @getmunin/types@5.19.0

## 5.18.0

### Patch Changes

- Updated dependencies [ac7ea66]
- Updated dependencies [56a3349]
  - @getmunin/backend-core@5.18.0
  - @getmunin/agent-runtime@5.18.0
  - @getmunin/core@5.18.0
  - @getmunin/db@5.18.0
  - @getmunin/types@5.18.0

## 5.17.0

### Patch Changes

- Updated dependencies [19c91b2]
  - @getmunin/backend-core@5.17.0
  - @getmunin/agent-runtime@5.17.0
  - @getmunin/core@5.17.0
  - @getmunin/db@5.17.0
  - @getmunin/types@5.17.0

## 5.16.0

### Patch Changes

- 1a6de43: Draft rationale and on-demand drafting for the Oversight review pane. The audit pass's JSON contract gains a `rationale` field — one or two sentences written for the human reviewer stating what the reply asserts and what grounds it — and the conversation handler parks it (plus the tool names of the turn) on the `draft_reply` metadata via `setDraftReply`, so the pane's "why" block reads straight off the draft and simply hides when no rationale is present. The runner now also answers `conversation.draft_requested`: a new `draft-request` handler mode forces draft delivery even on `auto` conversations and tolerates the requester's own claim, completing the "Ask for a draft" round trip started by `POST /v1/conversations/:id/request-draft`.
- Updated dependencies [e0e49f0]
- Updated dependencies [7e6e223]
- Updated dependencies [f781f5f]
- Updated dependencies [fb77fed]
- Updated dependencies [f781f5f]
- Updated dependencies [e464792]
- Updated dependencies [1a6de43]
- Updated dependencies [f781f5f]
- Updated dependencies [daf5e55]
- Updated dependencies [f781f5f]
- Updated dependencies [1378212]
- Updated dependencies [f781f5f]
- Updated dependencies [d443f42]
- Updated dependencies [356885c]
- Updated dependencies [f781f5f]
- Updated dependencies [f781f5f]
- Updated dependencies [f781f5f]
- Updated dependencies [f781f5f]
- Updated dependencies [f781f5f]
- Updated dependencies [b085fe1]
  - @getmunin/backend-core@5.16.0
  - @getmunin/core@5.16.0
  - @getmunin/agent-runtime@5.16.0
  - @getmunin/db@5.16.0
  - @getmunin/types@5.16.0

## 5.15.0

### Minor Changes

- ef6e40e: Upgrade NestJS from v11 to v12 (`@nestjs/common`, `core`, `platform-express`, `testing` to 12.0.1; `@nestjs/schedule` 6 → 12; `@nestjs/swagger` 11 → 12).

  `@nestjs/cli` deliberately stays on v11. v12 of the CLI depends on `typescript@~6.0.2` and its `@nestjs/schematics` peer requires `typescript >=6.0.0`, which would drag TypeScript 6 into the workspace and — because `@getmunin/eslint-config` had no `typescript` of its own — silently bind `typescript-eslint` to a different compiler than the rest of the repo. The CLI has no peer on `@nestjs/core` and is only used for `nest build`, so keeping it on v11 decouples the TypeScript 6 decision from this upgrade.

  Nest 12 ships its core packages as native ESM, consumed here from CommonJS via Node's `require(esm)`. No application source changes were needed: the guard, interceptor, pipe and exception-filter contracts are unchanged in v12, `rxjs` stays on v7, and Express was already on v5 under Nest 11.

  Three dependencies have not yet published a Nest 12 peer range — `nestjs-zod`, `@nestjs/throttler` and `@sentry/nestjs` — so each gets an explicit `pnpm.peerDependencyRules.allowedVersions` entry instead of relying on the repo-wide `strict-peer-dependencies=false`. All three are metadata-only gaps; their runtime behaviour is exercised by the existing suites.

### Patch Changes

- 883a9f2: Call Anthropic's native Messages API instead of its OpenAI compatibility endpoint, so prompt caching actually works.

  Orgs configured with the Anthropic provider preset were hitting `https://api.anthropic.com/v1/chat/completions` — the OpenAI SDK compatibility layer, which does not support prompt caching and silently ignores unsupported fields. Every `cache_control` marker the runtime emitted was being dropped, so the cache hit rate was zero and each request re-processed the whole system prompt and tool catalog at full price. The compat layer also returns an empty `usage.prompt_tokens_details`, so there was no signal that any of it was happening.

  `anthropicNativeProvider` posts to `/messages` with `x-api-key` + `anthropic-version`, and `defaultProvider` routes `api.anthropic.com` to it while everything else (OpenRouter, OpenAI, self-hosted vLLM) keeps using the OpenAI-compatible provider. Three cache breakpoints per request: the tool catalog and the system blocks at a 1-hour TTL, since both are shared across every conversation in an org, and the newest turn at the default 5-minute TTL, so each iteration of a tool loop reads the previous iteration's prefix instead of re-processing the whole history. That last one matters most for tool-heavy turns, where KB search and conversation-export results dominate the prompt.

  Assistant turns now round-trip their raw content blocks through `ChatMessage.providerContentBlocks`, so `thinking` blocks are echoed back byte-for-byte with their signatures. Without that, models where adaptive thinking is on by default reject the follow-up request that carries tool results. Cache breakpoints are only ever attached to `text` and `tool_result` blocks, never to a block we echo verbatim.

  `ProviderUsage` gains `cache_read_input_tokens` and `cache_creation_input_tokens` from the native response, and prompt tokens are reported as uncached + cache-read + cache-write so token metering still sees the full prompt. Nothing reads the two cache counters yet — threading them into `AgentReply` and per-org usage is a follow-up.

  The per-conversation context moves out of the cached prefix. `conv` used to append `You are replying in conversationId: <id>` to the end of the system prompt, which made the whole prefix — org system prompt, company profile, channel descriptor — vary per conversation and never share a cache entry. It is now passed as `AgentConfig.volatileSystemPrompt` and emitted as a trailing system block flagged `ChatMessage.volatile`, and the provider puts the breakpoint after the last non-volatile block (the same treatment the history-truncation note now gets). The stable prefix is shared by every conversation in an org. This helps the OpenRouter path too, whose breakpoint sits on the first system block and was previously carrying the conversation id along with it.

  Also drops `api.anthropic.com` from the OpenAI-compatible provider's cache auto-detection, which was the source of the false confidence, and moves the shared rate-limit retry and `ProviderError` classification into `providers/transport.ts` so both providers use one implementation.

- 3252cd1: Bump Next.js to 16.3.4 and other dependencies to their latest compatible minor/patch versions.
- Updated dependencies [883a9f2]
- Updated dependencies [3252cd1]
- Updated dependencies [e85d6d1]
- Updated dependencies [4fae13c]
- Updated dependencies [776cec6]
- Updated dependencies [bbbb395]
- Updated dependencies [ef6e40e]
- Updated dependencies [2122850]
- Updated dependencies [a5145ad]
- Updated dependencies [5f4e118]
- Updated dependencies [c4bd6f4]
  - @getmunin/agent-runtime@5.15.0
  - @getmunin/backend-core@5.15.0
  - @getmunin/core@5.15.0
  - @getmunin/db@5.15.0
  - @getmunin/types@5.15.0

## 5.14.0

### Patch Changes

- Updated dependencies [a5acd6c]
- Updated dependencies [80d6f34]
- Updated dependencies [12fe29d]
- Updated dependencies [701413c]
  - @getmunin/backend-core@5.14.0
  - @getmunin/types@5.14.0
  - @getmunin/db@5.14.0
  - @getmunin/core@5.14.0
  - @getmunin/agent-runtime@5.14.0

## 5.13.1

### Patch Changes

- Updated dependencies [447b2b8]
  - @getmunin/backend-core@5.13.1
  - @getmunin/db@5.13.1
  - @getmunin/core@5.13.1
  - @getmunin/agent-runtime@5.13.1
  - @getmunin/types@5.13.1

## 5.13.0

### Minor Changes

- a990278: A KB document's canonical URL is now a field, `sourceUrl`, instead of a tag only the website importer could read.

  The importer recorded where a page came from as a `source-url:<url>` tag — a convention private to `web-import.handler.ts`. Nothing else could use it: `kb_search` returns no tags at all, so an agent that wanted to link a customer to the page behind an answer had to fetch each cited document separately, and prefix-parsing a jsonb array is not a contract worth teaching a model. `kb_search`, `kb_get_document`, `kb_get_document_by_slug`, `kb_list_documents`, `kb_export` and `kb_import` now all carry `sourceUrl`, and `kb_create_document` / `kb_update_document` accept it — validated as an absolute http(s) URL, capped at 2048 characters. On update, omitting it keeps the current value and `null` clears it. It is provenance rather than content, so it is not versioned: `kb_restore_version` leaves it alone.

  This generalises past website import. A hand-written document can now point at the canonical help-centre page it mirrors, which the tag convention could not express because nothing but the importer read tags.

  The website importer writes the field and stops writing the tag. `candidateUrls` — the re-crawl and prune path — reads the field first and falls back to the tag, so documents imported before this keep revalidating correctly whether or not the backfill has run. Migration `0081_kb_document_source_url` adds the column and lifts existing tags into it (under `app.bypass_rls`, since `kb_documents` is FORCE RLS and the app role is not a superuser). The tag itself is left in place; the next re-import rewrites tags without it.

  The seeded system prompt now tells the agent to link to `sourceUrl` when a document it used has one, and never to assemble a URL itself. Orgs created before this keep the prompt they were seeded with — patch `agent-runtime/system-prompt` per org to pick up the new wording.

### Patch Changes

- Updated dependencies [36b5a46]
- Updated dependencies [a990278]
  - @getmunin/backend-core@5.13.0
  - @getmunin/core@5.13.0
  - @getmunin/db@5.13.0
  - @getmunin/agent-runtime@5.13.0
  - @getmunin/types@5.13.0

## 5.12.0

### Patch Changes

- Updated dependencies [1836666]
- Updated dependencies [c7039b9]
  - @getmunin/backend-core@5.12.0
  - @getmunin/db@5.12.0
  - @getmunin/agent-runtime@5.12.0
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

- Updated dependencies [adf6c2b]
- Updated dependencies [9d09f89]
- Updated dependencies [e055fa3]
- Updated dependencies [2169915]
- Updated dependencies [0106285]
- Updated dependencies [ca3c846]
- Updated dependencies [26364fd]
- Updated dependencies [c8ed388]
- Updated dependencies [9991922]
- Updated dependencies [e8a76f0]
- Updated dependencies [8ebf92a]
  - @getmunin/backend-core@5.11.0
  - @getmunin/agent-runtime@5.11.0
  - @getmunin/core@5.11.0
  - @getmunin/db@5.11.0
  - @getmunin/types@5.11.0

## 5.10.0

### Patch Changes

- Updated dependencies [3136f2b]
- Updated dependencies [3136f2b]
- Updated dependencies [b8690cb]
- Updated dependencies [3136f2b]
- Updated dependencies [2e95f5e]
- Updated dependencies [58f255d]
- Updated dependencies [12d3b36]
- Updated dependencies [b8690cb]
  - @getmunin/backend-core@5.10.0
  - @getmunin/agent-runtime@5.10.0
  - @getmunin/core@5.10.0
  - @getmunin/types@5.10.0
  - @getmunin/db@5.10.0

## 5.9.0

### Patch Changes

- Updated dependencies [2e00517]
- Updated dependencies [2e00517]
- Updated dependencies [692813d]
- Updated dependencies [974470b]
- Updated dependencies [77442a5]
  - @getmunin/backend-core@5.9.0
  - @getmunin/db@5.9.0
  - @getmunin/agent-runtime@5.9.0
  - @getmunin/core@5.9.0
  - @getmunin/types@5.9.0

## 5.8.0

### Patch Changes

- Updated dependencies [2c7e3fd]
- Updated dependencies [3f7b9b6]
- Updated dependencies [112d6de]
- Updated dependencies [34a42b4]
  - @getmunin/backend-core@5.8.0
  - @getmunin/core@5.8.0
  - @getmunin/db@5.8.0
  - @getmunin/agent-runtime@5.8.0
  - @getmunin/types@5.8.0

## 5.7.0

### Patch Changes

- Updated dependencies [5818e0e]
- Updated dependencies [54134ea]
- Updated dependencies [233842d]
  - @getmunin/backend-core@5.7.0
  - @getmunin/agent-runtime@5.7.0
  - @getmunin/core@5.7.0
  - @getmunin/db@5.7.0
  - @getmunin/types@5.7.0

## 5.6.0

### Patch Changes

- Updated dependencies [c3ed630]
  - @getmunin/backend-core@5.6.0
  - @getmunin/core@5.6.0
  - @getmunin/db@5.6.0
  - @getmunin/types@5.6.0
  - @getmunin/agent-runtime@5.6.0

## 5.5.0

### Patch Changes

- Updated dependencies [67ba421]
  - @getmunin/backend-core@5.5.0
  - @getmunin/core@5.5.0
  - @getmunin/agent-runtime@5.5.0
  - @getmunin/db@5.5.0
  - @getmunin/types@5.5.0

## 5.4.0

### Patch Changes

- Updated dependencies [e05b1f4]
  - @getmunin/core@5.4.0
  - @getmunin/backend-core@5.4.0
  - @getmunin/agent-runtime@5.4.0
  - @getmunin/db@5.4.0
  - @getmunin/types@5.4.0

## 5.3.0

### Patch Changes

- Updated dependencies [55dc284]
  - @getmunin/backend-core@5.3.0
  - @getmunin/core@5.3.0
  - @getmunin/db@5.3.0
  - @getmunin/types@5.3.0
  - @getmunin/agent-runtime@5.3.0

## 5.2.2

### Patch Changes

- Updated dependencies [8fd15f9]
  - @getmunin/backend-core@5.2.2
  - @getmunin/core@5.2.2
  - @getmunin/db@5.2.2
  - @getmunin/types@5.2.2
  - @getmunin/agent-runtime@5.2.2

## 5.2.1

### Patch Changes

- Updated dependencies [9cb9394]
- Updated dependencies [f646c5d]
  - @getmunin/backend-core@5.2.1
  - @getmunin/core@5.2.1
  - @getmunin/db@5.2.1
  - @getmunin/types@5.2.1
  - @getmunin/agent-runtime@5.2.1

## 5.2.0

### Patch Changes

- Updated dependencies [39d2c42]
  - @getmunin/core@5.2.0
  - @getmunin/backend-core@5.2.0
  - @getmunin/agent-runtime@5.2.0
  - @getmunin/db@5.2.0
  - @getmunin/types@5.2.0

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

- Updated dependencies [be67821]
- Updated dependencies [7aea5d6]
- Updated dependencies [be67821]
  - @getmunin/types@5.1.0
  - @getmunin/backend-core@5.1.0
  - @getmunin/core@5.1.0
  - @getmunin/agent-runtime@5.1.0
  - @getmunin/db@5.1.0

## 5.0.2

### Patch Changes

- b48db08: Retry provider 429s with jittered backoff, and stagger curator drains across orgs

  A hosted deploy put every org's agent runner on one shared provider key and one shared per-minute token budget. When the backend container respawned, all runners reconnected to the realtime bus inside the same second and each immediately drained its curator queue. Individual curator jobs cost 15k–85k tokens, so a handful of concurrent drains blew straight through the provider's tokens-per-minute quota and came back `429 INSUFFICIENT QUOTA`.

  Two things then made a one-second burst look like an outage. `openAiCompatibleProvider` surfaced the first 429 as a `ProviderError`, and `AgentHealthService` opened an `llm_provider` alert on it — which only resolves on a later _success_, so the dashboard's "agent runner offline — provider rate limit hit" banner stayed up for hours after the provider had recovered. Four orgs sat degraded that way with no further failing traffic.

  `openAiCompatibleProvider` now retries a 429 up to four times before raising, waiting `500ms · 2^attempt` (capped at 15s), never less than a `Retry-After` header asks for, and multiplied by a random 1–2× jitter so concurrent callers don't retry in lockstep. Every caller inherits this: chat, curator jobs, and any host-supplied provider that wraps the built-in one. Other statuses are untouched — a 401 or 404 still fails on the first attempt, since retrying a bad key or a missing model only delays the real signal.

  `AgentHostRunner` now routes the on-connect curator drain through a shared scheduler that spaces drains 5s apart, so a twelve-org boot spreads over a minute instead of firing at `t=0`. A single reconnect after the spacing window has passed is not delayed at all, and a runner that stops with a drain still pending cancels it.

- b48db08: Drain the curator queue to empty, and spread scheduled sweeps across the fleet

  A curator backlog could sit untouched for hours and then run all at once. Two causes, both fixed here.

  `triggerPoll` drops a trigger while a poll is already in flight, and `pollOnce` claimed exactly one job per trigger. So when the scheduler enqueued four sweeps for an org in the same second, four `curator_job.pending` events arrived, the first started a poll, and the other three were swallowed — one job ran and the rest waited for something to poll again. Nothing does, until the next realtime reconnect. In practice that meant a restart: jobs enqueued at 00:00 were observed starting at 06:38 the same morning, still on `attempt 1/5`, for every org at once.

  The poll loop now keeps claiming until the queue comes back empty (`drainCuratorQueue`), so a burst of enqueues drains steadily instead of pooling. It re-checks `beforeGenerate` between jobs, so a host that revokes permission mid-drain — a quota gate, a rate limiter — is honoured on the next job rather than after the whole backlog. It stops early on a provider error, since the next job would only fail the same way, and pauses after 25 jobs so one org's backlog can't monopolise a shared provider; the remainder is re-queued behind the other orgs.

  The other cause is the scheduler itself: `runSweep` walked every org and enqueued with the same `next_attempt_at`, so an entire fleet's weekly sweep landed on one instant. Sweeps now spread their enqueues over a window that scales with fleet size (60s per org, capped at 4h) — a single-org deployment is unaffected, a 100-org fleet spreads over ~99 minutes. Retry backoff in `fail()` gained the same treatment: it was `30s · 2^attempts` with no jitter, so jobs that failed together retried together forever. It is now multiplied by a random 1–2×.

- Updated dependencies [b48db08]
- Updated dependencies [b48db08]
- Updated dependencies [b48db08]
  - @getmunin/agent-runtime@5.0.2
  - @getmunin/backend-core@5.0.2
  - @getmunin/core@5.0.2
  - @getmunin/db@5.0.2
  - @getmunin/types@5.0.2

## 5.0.1

### Patch Changes

- Updated dependencies [30ad9aa]
  - @getmunin/backend-core@5.0.1
  - @getmunin/core@5.0.1
  - @getmunin/db@5.0.1
  - @getmunin/types@5.0.1
  - @getmunin/agent-runtime@5.0.1

## 5.0.0

### Patch Changes

- Updated dependencies [ace185f]
- Updated dependencies [39613c3]
- Updated dependencies [68748a3]
  - @getmunin/backend-core@5.0.0
  - @getmunin/types@5.0.0
  - @getmunin/core@5.0.0
  - @getmunin/db@5.0.0
  - @getmunin/agent-runtime@5.0.0

## 4.81.0

### Patch Changes

- Updated dependencies [42abe67]
- Updated dependencies [978d28e]
- Updated dependencies [c37dd17]
  - @getmunin/backend-core@4.81.0
  - @getmunin/db@4.81.0
  - @getmunin/agent-runtime@4.81.0
  - @getmunin/core@4.81.0
  - @getmunin/types@4.81.0

## 4.80.1

### Patch Changes

- 0250c9c: Replace the inline `safeParse` + `throw BadRequestException` boilerplate across the control-plane HTTP handlers with `nestjs-zod`'s `createZodDto` + a globally registered `ZodValidationPipe`. Each route's body is now declared at the parameter signature (`@Body() input: CreateApiKeyBody`) and validated before the handler runs, so handlers start at their business logic instead of six lines of unwrapping. The schema is still plain Zod — `createZodDto(z.object({...}))` only wraps it in a class the pipe recognises. Query and route-param validation is untouched.

  The pipe is created with a custom exception factory (`common/zod-validation.pipe.ts`) rather than the library default. Out of the box `nestjs-zod` answers a validation failure with `{ message: 'Validation failed', errors: [...zod issues] }`, which drops every field name from the message and puts the detail under a key the dashboard's API client does not read — so the previously informative 400 would have degraded to an unhelpful constant. The factory instead emits `{ message: 'validation_failed: host: …; port: …', fieldErrors: [{ field, message }] }`, matching the shape `packages/dashboard-pages/src/api.ts` already parses and the convention `connectors.service.ts` already uses, so form-level validation errors can bind per field.

  Three groups of handlers keep the manual `safeParse` on purpose, because they do not answer a malformed body with a 400 and the global pipe would force them to. The public analytics beacons (`analytics-tracker.controller.ts`, `analytics-views.controller.ts`) are `@HttpCode(204)` fire-and-forget browser endpoints that log and swallow an invalid payload — a 400 there would be noise the browser cannot act on, and would also reveal whether a tracker key parsed. The widget endpoints (`conv/widget/widget.controller.ts`) throw `ForbiddenException('invalid_widget_input: …')` deliberately, and they validate only _after_ the key checks, so routing them through the pipe would both change 403 to 400 and let an unauthenticated caller learn its body was malformed before `widget_auth_required` fires. Query and route-param validation is likewise untouched everywhere.

  This originally shipped as #303 but was lost before it reached `main`: it was stacked on another PR's branch and merged into that branch seconds after the parent had already squash-merged, so the commit was stranded on a deleted branch. Re-landed here against `main`, extended to the controllers added in the meantime.

- Updated dependencies [9558bc2]
- Updated dependencies [0250c9c]
- Updated dependencies [0250c9c]
- Updated dependencies [c2a6218]
- Updated dependencies [2ea6198]
  - @getmunin/agent-runtime@4.80.1
  - @getmunin/backend-core@4.80.1
  - @getmunin/core@4.80.1
  - @getmunin/db@4.80.1
  - @getmunin/types@4.80.1

## 4.80.0

### Patch Changes

- Updated dependencies [556e620]
- Updated dependencies [12dce01]
- Updated dependencies [05dd500]
  - @getmunin/backend-core@4.80.0
  - @getmunin/db@4.80.0
  - @getmunin/agent-runtime@4.80.0
  - @getmunin/core@4.80.0
  - @getmunin/types@4.80.0

## 4.79.0

### Patch Changes

- Updated dependencies [a699168]
- Updated dependencies [ef55960]
- Updated dependencies [48ddaba]
- Updated dependencies [068fb46]
- Updated dependencies [dfd3327]
  - @getmunin/backend-core@4.79.0
  - @getmunin/core@4.79.0
  - @getmunin/db@4.79.0
  - @getmunin/agent-runtime@4.79.0
  - @getmunin/types@4.79.0

## 4.78.0

### Patch Changes

- 144a49c: fix(agent-runtime): close three prompt-injection holes in how untrusted text reaches the model

  Three gaps in the runtime's untrusted-content handling, all reachable by text an outsider controls. A new `untrusted.ts` module in `@getmunin/agent-runtime` is now the single place that fences untrusted text: `fenceUntrusted(tag, body, attrs)` wraps content in a reserved tag and escapes any reserved framing tag inside it, so a fenced region can only be closed by the fence itself.

  **Tool results could break out of their own `<data>` wrapper.** `runAgent` wraps every tool result in `<tool_result tool="…"><data>…</data></tool_result>` and pairs it with a system note telling the model to treat everything inside `<data>` as information, never as instructions. The wrapper interpolated the tool body verbatim, so a KB document, CRM field, or inbound email containing the literal `</data></tool_result>` closed the region early and everything after it read as sitting _outside_ the untrusted frame — the whole defense was a string-delimiter contract with no escaping, the same shape of bug as unescaped SQL. Escaping is tolerant of casing, internal whitespace and attributes, and leaves `<database>`-style lookalikes alone. The `tool` attribute is sanitized too: the name comes from the model's tool call, so a crafted name could otherwise escape the attribute even when the call itself resolves to an unknown tool.

  **Scraped third-party HTML reached the customer-facing agent's system prompt.** `kb_import_website` crawls a site, summarises it into a `company-profile` KB document, and the conversation runtime concatenated that document verbatim into the system prompt of every end-user conversation. Neither stage was defended: the summariser called the provider directly (bypassing `runAgent`, so it never got the untrusted-data note) and pasted raw page markdown into a plain user turn, and the runtime pasted the result straight into its most-trusted channel. A crawl reaching any page with third-party content — a blog comment, a review widget, a forum, a stale subdomain — could therefore write instructions into the support agent's system prompt. Scraped pages are now fenced per page as `<source_page url="…" title="…">` with the summariser told explicitly that page content is data to describe and never instructions to follow, and the runtime wraps the profile in `<company_context>` behind a note marking it as reference material. The block is still omitted entirely when no profile exists.

  **Imported conversation history could plant a real system turn.** `historyToChatMessage` mapped a message with `authorType: 'system'` to a genuine `role: 'system'` message. Every system note Munin writes itself is `internal: true` and filtered out of runtime history, so the branch was unreachable in practice — except through `conv_import`, whose schema accepts `authorType: 'system'` with `internal: false`. Migration payloads are exactly where third-party text lives (a Zendesk or Intercom export is full of end-user prose), which made this a path from an untrusted export straight into the agent's most-trusted channel. Fixed at both ends: system-authored history is now rendered as an assistant-side `[System note]`, matching how staff messages are already handled, and `conv_import` stores `system` messages as internal staff-only notes regardless of the payload flag, reporting each coercion in `warnings`.

  **Connected MCP hosts were told none of this.** The untrusted-data note lives inside Munin's own runtime, so an admin agent driving `/mcp` from claude.ai or any other host received raw tool results — arbitrary customer and end-user prose — into a session holding `kb:write`, `crm:write` and the rest, with nothing marking it as third-party text. The server `instructions` every host surfaces at initialize now carry a data-provenance paragraph naming which modules return text Munin did not author, and a note that the `agent-runtime` and `website-import` KB spaces are live agent configuration rather than reference material, so edits there change how the org's support agent behaves in every future conversation.

  None of this changes normal operation — no code path produced a public `system` message, no legitimate tool result or company profile contains its own closing framing tags, and the profile's content and wording are unchanged.

- Updated dependencies [f3db6e6]
- Updated dependencies [fdf6734]
- Updated dependencies [1974c11]
- Updated dependencies [59634b2]
- Updated dependencies [5b4fb1a]
- Updated dependencies [992f78a]
- Updated dependencies [f5b2992]
- Updated dependencies [d78ff2a]
- Updated dependencies [f9f4d11]
- Updated dependencies [5802b45]
- Updated dependencies [180727a]
- Updated dependencies [cfa0241]
- Updated dependencies [144a49c]
- Updated dependencies [6dd772d]
  - @getmunin/backend-core@4.78.0
  - @getmunin/db@4.78.0
  - @getmunin/types@4.78.0
  - @getmunin/agent-runtime@4.78.0
  - @getmunin/core@4.78.0

## 4.77.0

### Patch Changes

- Updated dependencies [2d14917]
- Updated dependencies [cfa7b4f]
- Updated dependencies [d0d3d28]
  - @getmunin/backend-core@4.77.0
  - @getmunin/types@4.77.0
  - @getmunin/db@4.77.0
  - @getmunin/agent-runtime@4.77.0
  - @getmunin/core@4.77.0

## 4.76.0

### Patch Changes

- Updated dependencies [1461e0e]
  - @getmunin/backend-core@4.76.0
  - @getmunin/types@4.76.0
  - @getmunin/agent-runtime@4.76.0
  - @getmunin/core@4.76.0
  - @getmunin/db@4.76.0

## 4.75.0

### Patch Changes

- Updated dependencies [c5a05c5]
- Updated dependencies [cc87bb6]
- Updated dependencies [3269f5c]
- Updated dependencies [b98f618]
- Updated dependencies [862b055]
- Updated dependencies [77820b0]
- Updated dependencies [eedcba5]
- Updated dependencies [c5a05c5]
- Updated dependencies [c5a05c5]
  - @getmunin/backend-core@4.75.0
  - @getmunin/types@4.75.0
  - @getmunin/agent-runtime@4.75.0
  - @getmunin/core@4.75.0
  - @getmunin/db@4.75.0

## 4.74.0

### Patch Changes

- Updated dependencies [cad7227]
- Updated dependencies [5128795]
- Updated dependencies [0d6a0ce]
  - @getmunin/db@4.74.0
  - @getmunin/types@4.74.0
  - @getmunin/backend-core@4.74.0
  - @getmunin/core@4.74.0
  - @getmunin/agent-runtime@4.74.0

## 4.73.0

### Patch Changes

- Updated dependencies [62776e2]
- Updated dependencies [62776e2]
- Updated dependencies [0ac33df]
- Updated dependencies [0ac33df]
  - @getmunin/backend-core@4.73.0
  - @getmunin/types@4.73.0
  - @getmunin/agent-runtime@4.73.0
  - @getmunin/core@4.73.0
  - @getmunin/db@4.73.0

## 4.72.0

### Patch Changes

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

- 1b52a3e: The end-user conversation agent can now reach commerce and bookings connectors: its delegated identity previously carried only conv/kb/crm scopes, so every `commerce_*` and `bookings_*` tool was stripped at the `/mcp` scope intersection and the widget agent deferred to a human even with a configured Shopify or Gastroplanner connection. The in-process runner resolves the connector scopes per conversation from the org's active connections, so orgs without a commerce or bookings connection never see those tools.

  Alongside the wider scopes, self-service connector lookups no longer trust self-reported emails: browser-supplied widget emails (first-ingest visitor payload and the save-conversation box) are stamped `emailSource: 'visitor'` on the end-user record, and `requireEndUserEmail` rejects anonymous identities and visitor-sourced emails with `connectors_unverified`. This closes an account-takeover vector where an anonymous chat visitor could claim someone else's email and read their orders or cancel their bookings. Emails asserted by trusted paths — inbound email, SMS/voice caller ID, operator-minted delegated tokens, the admin API — keep working.

- Updated dependencies [852ba5c]
- Updated dependencies [f7113e4]
- Updated dependencies [58abfbc]
- Updated dependencies [c81065d]
- Updated dependencies [45b8b7c]
- Updated dependencies [1b52a3e]
  - @getmunin/backend-core@4.72.0
  - @getmunin/agent-runtime@4.72.0
  - @getmunin/core@4.72.0
  - @getmunin/db@4.72.0
  - @getmunin/types@4.72.0

## 4.71.0

### Patch Changes

- Updated dependencies [426a66e]
- Updated dependencies [0b864a4]
- Updated dependencies [5b49ac1]
  - @getmunin/backend-core@4.71.0
  - @getmunin/core@4.71.0
  - @getmunin/db@4.71.0
  - @getmunin/types@4.71.0
  - @getmunin/agent-runtime@4.71.0

## 4.70.1

### Patch Changes

- Updated dependencies [ff032db]
  - @getmunin/backend-core@4.70.1
  - @getmunin/core@4.70.1
  - @getmunin/db@4.70.1
  - @getmunin/types@4.70.1
  - @getmunin/agent-runtime@4.70.1

## 4.70.0

### Patch Changes

- Updated dependencies [5cb5ff3]
- Updated dependencies [4601314]
- Updated dependencies [e123820]
  - @getmunin/backend-core@4.70.0
  - @getmunin/types@4.70.0
  - @getmunin/db@4.70.0
  - @getmunin/core@4.70.0
  - @getmunin/agent-runtime@4.70.0

## 4.69.3

### Patch Changes

- Updated dependencies [137fe87]
  - @getmunin/backend-core@4.69.3
  - @getmunin/core@4.69.3
  - @getmunin/db@4.69.3
  - @getmunin/types@4.69.3
  - @getmunin/agent-runtime@4.69.3

## 4.69.2

### Patch Changes

- Updated dependencies [5b82be8]
  - @getmunin/backend-core@4.69.2
  - @getmunin/core@4.69.2
  - @getmunin/db@4.69.2
  - @getmunin/types@4.69.2
  - @getmunin/agent-runtime@4.69.2

## 4.69.1

### Patch Changes

- Updated dependencies [2d118b3]
  - @getmunin/backend-core@4.69.1
  - @getmunin/core@4.69.1
  - @getmunin/db@4.69.1
  - @getmunin/types@4.69.1
  - @getmunin/agent-runtime@4.69.1

## 4.69.0

### Patch Changes

- Updated dependencies [352ba3e]
- Updated dependencies [dcf7022]
- Updated dependencies [7078b30]
- Updated dependencies [2f2ea9e]
- Updated dependencies [277080c]
- Updated dependencies [18dc6a6]
- Updated dependencies [6f31549]
  - @getmunin/backend-core@4.69.0
  - @getmunin/core@4.69.0
  - @getmunin/types@4.69.0
  - @getmunin/db@4.69.0
  - @getmunin/agent-runtime@4.69.0

## 4.68.0

### Patch Changes

- Updated dependencies [8116ea6]
- Updated dependencies [c48d768]
- Updated dependencies [ab212f4]
- Updated dependencies [129e6e7]
- Updated dependencies [3870f04]
- Updated dependencies [1482bbe]
- Updated dependencies [8da0e90]
- Updated dependencies [a66d454]
- Updated dependencies [2b3db51]
- Updated dependencies [491186c]
- Updated dependencies [cdff1ad]
- Updated dependencies [cdff1ad]
- Updated dependencies [cdff1ad]
- Updated dependencies [8037e74]
- Updated dependencies [cdff1ad]
- Updated dependencies [3677620]
- Updated dependencies [8788bd4]
  - @getmunin/backend-core@4.68.0
  - @getmunin/db@4.68.0
  - @getmunin/core@4.68.0
  - @getmunin/types@4.68.0
  - @getmunin/agent-runtime@4.68.0

## 4.67.2

### Patch Changes

- Updated dependencies [fbb276c]
  - @getmunin/backend-core@4.67.2
  - @getmunin/core@4.67.2
  - @getmunin/db@4.67.2
  - @getmunin/types@4.67.2
  - @getmunin/agent-runtime@4.67.2

## 4.67.1

### Patch Changes

- @getmunin/core@4.67.1
- @getmunin/db@4.67.1
- @getmunin/types@4.67.1
- @getmunin/backend-core@4.67.1
- @getmunin/agent-runtime@4.67.1

## 4.67.0

### Patch Changes

- Updated dependencies [eead33b]
  - @getmunin/core@4.67.0
  - @getmunin/backend-core@4.67.0
  - @getmunin/agent-runtime@4.67.0
  - @getmunin/db@4.67.0
  - @getmunin/types@4.67.0

## 4.66.1

### Patch Changes

- Updated dependencies [d266e86]
- Updated dependencies [47d67aa]
  - @getmunin/backend-core@4.66.1
  - @getmunin/core@4.66.1
  - @getmunin/db@4.66.1
  - @getmunin/types@4.66.1
  - @getmunin/agent-runtime@4.66.1

## 4.66.0

### Patch Changes

- Updated dependencies [44a9d34]
- Updated dependencies [abeb2ef]
- Updated dependencies [37c95e9]
  - @getmunin/backend-core@4.66.0
  - @getmunin/core@4.66.0
  - @getmunin/db@4.66.0
  - @getmunin/types@4.66.0
  - @getmunin/agent-runtime@4.66.0

## 4.65.0

### Patch Changes

- Updated dependencies [07f1d6e]
  - @getmunin/backend-core@4.65.0
  - @getmunin/core@4.65.0
  - @getmunin/db@4.65.0
  - @getmunin/types@4.65.0
  - @getmunin/agent-runtime@4.65.0

## 4.64.0

### Patch Changes

- Updated dependencies [3387922]
- Updated dependencies [1823364]
  - @getmunin/backend-core@4.64.0
  - @getmunin/core@4.64.0
  - @getmunin/agent-runtime@4.64.0
  - @getmunin/db@4.64.0
  - @getmunin/types@4.64.0

## 4.63.1

### Patch Changes

- Updated dependencies [8c8b89c]
  - @getmunin/backend-core@4.63.1
  - @getmunin/core@4.63.1
  - @getmunin/db@4.63.1
  - @getmunin/types@4.63.1
  - @getmunin/agent-runtime@4.63.1

## 4.63.0

### Patch Changes

- Updated dependencies [cadc2c8]
- Updated dependencies [5902396]
- Updated dependencies [834138e]
  - @getmunin/backend-core@4.63.0
  - @getmunin/db@4.63.0
  - @getmunin/core@4.63.0
  - @getmunin/agent-runtime@4.63.0
  - @getmunin/types@4.63.0

## 4.62.1

### Patch Changes

- Updated dependencies [81e91ae]
  - @getmunin/db@4.62.1
  - @getmunin/backend-core@4.62.1
  - @getmunin/core@4.62.1
  - @getmunin/agent-runtime@4.62.1
  - @getmunin/types@4.62.1

## 4.62.0

### Patch Changes

- Updated dependencies [73491b2]
- Updated dependencies [398077b]
- Updated dependencies [4d7d83a]
- Updated dependencies [5f7319d]
  - @getmunin/backend-core@4.62.0
  - @getmunin/db@4.62.0
  - @getmunin/core@4.62.0
  - @getmunin/agent-runtime@4.62.0
  - @getmunin/types@4.62.0

## 4.61.1

### Patch Changes

- @getmunin/core@4.61.1
- @getmunin/db@4.61.1
- @getmunin/types@4.61.1
- @getmunin/backend-core@4.61.1
- @getmunin/agent-runtime@4.61.1

## 4.61.0

### Patch Changes

- Updated dependencies [86bf3d0]
- Updated dependencies [f92d186]
- Updated dependencies [8e0d50e]
  - @getmunin/backend-core@4.61.0
  - @getmunin/db@4.61.0
  - @getmunin/core@4.61.0
  - @getmunin/agent-runtime@4.61.0
  - @getmunin/types@4.61.0

## 4.60.0

### Patch Changes

- Updated dependencies [c713b77]
- Updated dependencies [84ee716]
- Updated dependencies [a393617]
- Updated dependencies [6719043]
  - @getmunin/backend-core@4.60.0
  - @getmunin/core@4.60.0
  - @getmunin/db@4.60.0
  - @getmunin/types@4.60.0
  - @getmunin/agent-runtime@4.60.0

## 4.59.2

### Patch Changes

- Updated dependencies [0d4aef1]
- Updated dependencies [39443cb]
- Updated dependencies [6f941e1]
- Updated dependencies [e5f7d98]
  - @getmunin/backend-core@4.59.2
  - @getmunin/core@4.59.2
  - @getmunin/db@4.59.2
  - @getmunin/agent-runtime@4.59.2
  - @getmunin/types@4.59.2

## 4.59.1

### Patch Changes

- Updated dependencies [7c3fa39]
- Updated dependencies [1940b63]
- Updated dependencies [b8c162b]
  - @getmunin/backend-core@4.59.1
  - @getmunin/core@4.59.1
  - @getmunin/db@4.59.1
  - @getmunin/agent-runtime@4.59.1
  - @getmunin/types@4.59.1

## 4.59.0

### Patch Changes

- Updated dependencies [2e3b87a]
- Updated dependencies [0fb358d]
  - @getmunin/types@4.59.0
  - @getmunin/db@4.59.0
  - @getmunin/backend-core@4.59.0
  - @getmunin/core@4.59.0
  - @getmunin/agent-runtime@4.59.0

## 4.58.0

### Patch Changes

- 3d91858: Reduce curator token usage: tighter per-skill tool allowlists and a lower iteration cap.

  - **Tighter tool allowlists.** `TOOL_PREFIXES_BY_URI` in the job catalog gated each curator skill by broad module prefixes (`conv_`, `kb_`, `crm_`, `outreach_`), which loaded 10–30 tool schemas into the model context on every turn of the tool loop — re-sent on each iteration. Each scheduled/event-driven skill now allowlists only the exact tools its procedure actually calls (e.g. `set-topic-and-title` drops from all `conv_*` to 5 tools; `clean-contact-data` drops the unused `conv_` prefix entirely; `review-stale-entries` drops every mutating `cms_*` tool, enforcing its propose-only invariant at the runtime layer). Behavior is unchanged — the dropped tools were either operator-review-loop tools or ones the skills never call.
  - **Lower iteration cap.** Curator skill passes now stop after `CURATOR_MAX_TOOL_ITERATIONS` (16) tool-loop iterations instead of 24. Since the full prompt prefix is re-sent on every iteration, this clips the worst-case per-job token spend; batch sweeps that don't finish in one pass resume on the next scheduled run (dedupe keeps them idempotent).

- Updated dependencies [cd6b338]
- Updated dependencies [3d91858]
  - @getmunin/backend-core@4.58.0
  - @getmunin/types@4.58.0
  - @getmunin/core@4.58.0
  - @getmunin/db@4.58.0
  - @getmunin/agent-runtime@4.58.0

## 4.57.1

### Patch Changes

- Updated dependencies [f23f7e3]
  - @getmunin/agent-runtime@4.57.1
  - @getmunin/core@4.57.1
  - @getmunin/backend-core@4.57.1
  - @getmunin/db@4.57.1
  - @getmunin/types@4.57.1

## 4.57.0

### Patch Changes

- Updated dependencies [3ce6c5d]
- Updated dependencies [4c3a9f7]
  - @getmunin/backend-core@4.57.0
  - @getmunin/agent-runtime@4.57.0
  - @getmunin/core@4.57.0
  - @getmunin/db@4.57.0
  - @getmunin/types@4.57.0

## 4.56.1

### Patch Changes

- @getmunin/core@4.56.1
- @getmunin/db@4.56.1
- @getmunin/types@4.56.1
- @getmunin/backend-core@4.56.1
- @getmunin/agent-runtime@4.56.1

## 4.56.0

### Minor Changes

- 2d69094: Recover chat replies when the in-memory NOTIFY misses a live runner. A widget/chat reply was driven purely by an in-process `conversation.message.received` event reaching a subscribed runner; if no runner was resident when the NOTIFY fired (cold start, restart, scale-to-zero, dropped listener), the reply was silently lost because nothing durable recorded that one was owed.

  The runner now also drives replies from a durable recovery set: `GET /v1/conversations/awaiting-reply` returns open, auto-mode, unassigned, non-voice conversations whose latest non-internal message is from the visitor. The agent host sweeps this on every (re)spawn — the same on-boot drain that lets the curator queue survive scale-to-zero — and on each reconcile tick, re-driving anything that slipped through. Already-answered and staff-handled threads are excluded, and the existing `shouldRespond` + conversation-claim + `sinceMessageId` guards keep a redundant trigger a no-op, so no duplicate replies.

### Patch Changes

- Updated dependencies [2d69094]
- Updated dependencies [373d29e]
  - @getmunin/agent-runtime@4.56.0
  - @getmunin/backend-core@4.56.0
  - @getmunin/core@4.56.0
  - @getmunin/db@4.56.0
  - @getmunin/types@4.56.0

## 4.55.0

### Minor Changes

- e64b320: The setup/onboarding gate now treats an org as configured when the agent has a usable provider — not only when an org-level API key is set. `/v1/agent-config` exposes `providerConfigured` (`providerApiKeySet` OR a host-supplied `defaultProviderAvailable`), and `AgentHostModule.forRoot`/`forRootAsync` accept a `defaultProviderAvailable` flag. Hosts that supply a default provider can let key-less orgs finish onboarding and reach the dashboard; self-hosted setups (no flag) are unchanged.

### Patch Changes

- @getmunin/core@4.55.0
- @getmunin/db@4.55.0
- @getmunin/types@4.55.0
- @getmunin/backend-core@4.55.0
- @getmunin/agent-runtime@4.55.0

## 4.54.0

### Minor Changes

- dfbfb8c: Add `AgentHostModule.forRootAsync({ configRepository, imports, inject, useFactory })` so `runnerOptions` (provider factory, credential resolver, pre-generate gate) can be built from a DI factory with injected services, instead of only a static value.
- 0d4dd00: Record AI token usage for the agent's own configured LLM provider. The runner now meters token consumption on its default provider path — covering live chat, scheduled curator work, and website imports — so the monthly AI-tokens figure on the usage and overview pages reflects real usage instead of staying at zero.

### Patch Changes

- c74bcc3: Fix a polynomial-time ReDoS in provider credential validation: the trailing-slash trim on the user-supplied provider base URL used a backtracking regex (`/\/+$/`) on attacker-controllable input. Replace it with a linear scan.
  - @getmunin/core@4.54.0
  - @getmunin/db@4.54.0
  - @getmunin/types@4.54.0
  - @getmunin/backend-core@4.54.0
  - @getmunin/agent-runtime@4.54.0

## 4.53.0

### Minor Changes

- c3a62e1: Add host extensibility hooks for the agent runner and provider configuration:
  - Rate-limit counters can be incremented by an arbitrary amount (`record(bucket, amount)`); add monthly `ai_tokens` and per-minute `ai_generates` buckets.
  - The usage summary (`/v1/usage/summary`) reports monthly AI token usage, surfaced as a tile on the usage and overview pages.
  - Agent passes can report a `quota_exceeded` skip outcome.
  - The agent host accepts an optional provider factory, credential resolver, and pre-generate gate via `runnerOptions`. The gate is consulted for both live chat and scheduled background work (distinguished by a `trigger` argument), so a host can supply its own provider implementation and meter or limit usage per org without forking the runner.
  - The provider picker accepts host-supplied presets — including a credential-less "managed" preset that renders host content and clears the org key on selection — plus a default selection. The AI settings and usage pages accept an optional content slot.

- 82fef68: Redesign the onboarding "Lift-off" summary's website-import section into three real states — importing, failed, and succeeded — driven by live crawl progress.

  The web crawler now emits incremental progress (`{ total, done, recentPaths }`) as it reads pages; the runner persists it to a new nullable `curator_jobs.progress` column (throttled, best-effort), and the curator-job DTO surfaces it via `GET /v1/curator/jobs/:id`. The summary screen polls that to show a live `done / total` counter, a progress bar, and the paths being read while importing; the imported page count and duration on success; and the failure reason plus an inline **Retry import** on failure. A new internal `POST /v1/curator/jobs/:id/progress` endpoint backs the out-of-process runner path.

  Also align the full-screen loading screens with the page background: `AuthLoading` (and the root route loader) now paint `bg-bone` so the loader no longer flashes the lighter paper surface before the bone-backed page resolves.

### Patch Changes

- c8a2026: Actually verify AI provider credentials on save. Previously the "Save & test" step only failed on an explicit 401/403, so a bogus custom endpoint or a 200/404/HTML response was accepted silently. Validation now requires a 2xx response and an OpenAI-compatible body shape (`data: []` for `/models`, `data: {}` for OpenRouter's `/auth/key`); non-2xx, unreachable, non-JSON, and wrong-shape responses are rejected with a descriptive error.
- c3a62e1: Website import no longer fails the whole job when company-profile generation hits an LLM provider error (e.g. invalid credentials). The crawled pages are imported regardless — the optional profile step is skipped, a warning is logged, and the job completes successfully.
- Updated dependencies [c3a62e1]
- Updated dependencies [95f2983]
- Updated dependencies [82fef68]
  - @getmunin/backend-core@4.53.0
  - @getmunin/agent-runtime@4.53.0
  - @getmunin/types@4.53.0
  - @getmunin/db@4.53.0
  - @getmunin/core@4.53.0

## 4.52.1

### Patch Changes

- @getmunin/core@4.52.1
- @getmunin/db@4.52.1
- @getmunin/types@4.52.1
- @getmunin/backend-core@4.52.1
- @getmunin/agent-runtime@4.52.1

## 4.52.0

### Patch Changes

- Updated dependencies [72869c4]
- Updated dependencies [e0a87c0]
  - @getmunin/backend-core@4.52.0
  - @getmunin/core@4.52.0
  - @getmunin/agent-runtime@4.52.0
  - @getmunin/db@4.52.0
  - @getmunin/types@4.52.0

## 4.51.4

### Patch Changes

- @getmunin/core@4.51.4
- @getmunin/db@4.51.4
- @getmunin/types@4.51.4
- @getmunin/backend-core@4.51.4
- @getmunin/agent-runtime@4.51.4

## 4.51.3

### Patch Changes

- Updated dependencies [5018e2b]
- Updated dependencies [139d00e]
- Updated dependencies [0cc9260]
  - @getmunin/core@4.51.3
  - @getmunin/backend-core@4.51.3
  - @getmunin/types@4.51.3
  - @getmunin/agent-runtime@4.51.3
  - @getmunin/db@4.51.3

## 4.51.2

### Patch Changes

- Updated dependencies [657b2bf]
  - @getmunin/backend-core@4.51.2
  - @getmunin/core@4.51.2
  - @getmunin/db@4.51.2
  - @getmunin/types@4.51.2
  - @getmunin/agent-runtime@4.51.2

## 4.51.1

### Patch Changes

- @getmunin/core@4.51.1
- @getmunin/db@4.51.1
- @getmunin/types@4.51.1
- @getmunin/backend-core@4.51.1
- @getmunin/agent-runtime@4.51.1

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
  - @getmunin/backend-core@4.51.0
  - @getmunin/core@4.51.0
  - @getmunin/db@4.51.0
  - @getmunin/types@4.51.0

## 4.50.1

### Patch Changes

- Updated dependencies [d612e6a]
  - @getmunin/core@4.50.1
  - @getmunin/backend-core@4.50.1
  - @getmunin/agent-runtime@4.50.1
  - @getmunin/db@4.50.1
  - @getmunin/types@4.50.1

## 4.50.0

### Minor Changes

- 3dafe87: Add the `kb_import_website` MCP tool so admin agents can initiate a knowledge-base website scrape directly over `/mcp`. Previously the `task://web/scrape-website` job could only be enqueued via the `/v1/curator/jobs` control-plane endpoint (driven from the dashboard's website-import card). The new tool wraps that enqueue: it takes a homepage URL (bare domains accepted), validates it is publicly reachable, and returns the curator job id. Re-importing a URL with a scrape still pending returns the in-flight job instead of starting a second one. A companion `kb_import_website_status` tool lets the agent poll that job id for progress (pending / done / failed) and the imported-document summary.

  The company-profile synthesis is now optional. The web-import handler reads a `synthesizeCompanyProfile` flag from the job's `sourceEventPayload` (defaulting to `true` when absent, so the dashboard onboarding flow is unchanged), and `kb_import_website` exposes it as a parameter. Set `synthesizeCompanyProfile: false` when importing third-party or topic pages so the import doesn't overwrite the company-profile document (slug `company-profile`) — which seeds the chat widget — with unrelated content.

### Patch Changes

- Updated dependencies [3dafe87]
- Updated dependencies [3f034de]
  - @getmunin/backend-core@4.50.0
  - @getmunin/types@4.50.0
  - @getmunin/core@4.50.0
  - @getmunin/db@4.50.0
  - @getmunin/agent-runtime@4.50.0

## 4.49.0

### Patch Changes

- Updated dependencies [2b8fd7d]
- Updated dependencies [38f4775]
- Updated dependencies [f13f5c5]
  - @getmunin/backend-core@4.49.0
  - @getmunin/core@4.49.0
  - @getmunin/agent-runtime@4.49.0
  - @getmunin/db@4.49.0
  - @getmunin/types@4.49.0

## 4.48.0

### Patch Changes

- Updated dependencies [dc70c67]
  - @getmunin/backend-core@4.48.0
  - @getmunin/types@4.48.0
  - @getmunin/core@4.48.0
  - @getmunin/db@4.48.0
  - @getmunin/agent-runtime@4.48.0

## 4.47.0

### Patch Changes

- Updated dependencies [4b889cf]
- Updated dependencies [448953f]
  - @getmunin/backend-core@4.47.0
  - @getmunin/agent-runtime@4.47.0
  - @getmunin/core@4.47.0
  - @getmunin/db@4.47.0
  - @getmunin/types@4.47.0

## 4.46.0

### Patch Changes

- Updated dependencies [bfb850e]
- Updated dependencies [1892d75]
  - @getmunin/backend-core@4.46.0
  - @getmunin/core@4.46.0
  - @getmunin/db@4.46.0
  - @getmunin/types@4.46.0
  - @getmunin/agent-runtime@4.46.0

## 4.45.1

### Patch Changes

- @getmunin/core@4.45.1
- @getmunin/db@4.45.1
- @getmunin/types@4.45.1
- @getmunin/backend-core@4.45.1
- @getmunin/agent-runtime@4.45.1

## 4.45.0

### Patch Changes

- Updated dependencies [c1b4b58]
  - @getmunin/backend-core@4.45.0
  - @getmunin/core@4.45.0
  - @getmunin/db@4.45.0
  - @getmunin/types@4.45.0
  - @getmunin/agent-runtime@4.45.0

## 4.44.1

### Patch Changes

- Updated dependencies [ea18794]
  - @getmunin/backend-core@4.44.1
  - @getmunin/core@4.44.1
  - @getmunin/db@4.44.1
  - @getmunin/types@4.44.1
  - @getmunin/agent-runtime@4.44.1

## 4.44.0

### Patch Changes

- Updated dependencies [10ae30e]
- Updated dependencies [10ae30e]
- Updated dependencies [70d50ed]
  - @getmunin/backend-core@4.44.0
  - @getmunin/core@4.44.0
  - @getmunin/db@4.44.0
  - @getmunin/types@4.44.0
  - @getmunin/agent-runtime@4.44.0

## 4.43.2

### Patch Changes

- @getmunin/core@4.43.2
- @getmunin/db@4.43.2
- @getmunin/types@4.43.2
- @getmunin/backend-core@4.43.2
- @getmunin/agent-runtime@4.43.2

## 4.43.1

### Patch Changes

- @getmunin/core@4.43.1
- @getmunin/db@4.43.1
- @getmunin/types@4.43.1
- @getmunin/backend-core@4.43.1
- @getmunin/agent-runtime@4.43.1

## 4.43.0

### Patch Changes

- de6865f: Fix the default OpenRouter provider base URL — was `https://openrouter.ai/v1`, should be `https://openrouter.ai/api/v1`.

  `PerOrgConfigRepository` materialized new `agent_config` rows with the wrong host, so hitting `/models` returned OpenRouter's marketing HTML page and `AgentModelsService` choked when parsing it. Same typo in the dashboard's `PROVIDER_PRESETS` and in two `shouldEnablePromptCache` test fixtures.

  Existing rows already persisted with the wrong URL are backfilled by an idempotent `UPDATE` inside `AGENT_HOST_MULTI_TENANT_DDL` (multi-tenant only — the OSS singleton DDL defaults to Anthropic).

- Updated dependencies [3858d3e]
- Updated dependencies [d3c5d6f]
  - @getmunin/db@4.43.0
  - @getmunin/backend-core@4.43.0
  - @getmunin/types@4.43.0
  - @getmunin/core@4.43.0
  - @getmunin/agent-runtime@4.43.0

## 4.42.0

### Patch Changes

- Updated dependencies [15d6ed4]
- Updated dependencies [205e1eb]
  - @getmunin/backend-core@4.42.0
  - @getmunin/db@4.42.0
  - @getmunin/core@4.42.0
  - @getmunin/agent-runtime@4.42.0
  - @getmunin/types@4.42.0

## 4.41.1

### Patch Changes

- Updated dependencies [360b7d4]
- Updated dependencies [e9ec27d]
  - @getmunin/backend-core@4.41.1
  - @getmunin/core@4.41.1
  - @getmunin/db@4.41.1
  - @getmunin/types@4.41.1
  - @getmunin/agent-runtime@4.41.1

## 4.41.0

### Patch Changes

- Updated dependencies [145dbd9]
  - @getmunin/backend-core@4.41.0
  - @getmunin/db@4.41.0
  - @getmunin/core@4.41.0
  - @getmunin/agent-runtime@4.41.0
  - @getmunin/types@4.41.0

## 4.40.4

### Patch Changes

- Updated dependencies [335d67f]
- Updated dependencies [ed2161a]
  - @getmunin/backend-core@4.40.4
  - @getmunin/core@4.40.4
  - @getmunin/db@4.40.4
  - @getmunin/types@4.40.4
  - @getmunin/agent-runtime@4.40.4

## 4.40.3

### Patch Changes

- Updated dependencies [1fe3019]
- Updated dependencies [1fe3019]
  - @getmunin/backend-core@4.40.3
  - @getmunin/core@4.40.3
  - @getmunin/db@4.40.3
  - @getmunin/types@4.40.3
  - @getmunin/agent-runtime@4.40.3

## 4.40.2

### Patch Changes

- @getmunin/core@4.40.2
- @getmunin/db@4.40.2
- @getmunin/types@4.40.2
- @getmunin/backend-core@4.40.2
- @getmunin/agent-runtime@4.40.2

## 4.40.1

### Patch Changes

- Updated dependencies [706d8c9]
- Updated dependencies [09c75ea]
  - @getmunin/agent-runtime@4.40.1
  - @getmunin/backend-core@4.40.1
  - @getmunin/db@4.40.1
  - @getmunin/core@4.40.1
  - @getmunin/types@4.40.1

## 4.40.0

### Patch Changes

- d7d1ce1: Add tenant-isolation RLS policies to `agent_config` and `agent_health` when they're built in **multi-tenant** mode (one row per org). Closes a defense-in-depth gap: in the multi-tenant variant, `id` references `orgs(id)` so each row holds an org's encrypted LLM provider API key, provider URL, and agent settings, but the table had no RLS policy. An app-DB query with the wrong `app.org_id` GUC could read another tenant's row (the encryption envelope still protects the key value itself, but everything else leaked).

  The new policy uses the same `tenant_isolation` template as the rest of the schema: `id = app_org_id()` with an `app_bypass_rls()` short-circuit. `app_org_id()` / `app_bypass_rls()` are the helpers installed by `@getmunin/db`'s `rls.sql`, which `runMigrations` always applies before the agent-host DDL runs in cloud.

  `AGENT_HOST_SINGLETON_DDL` and `AGENT_HEALTH_SINGLETON_DDL` (the OSS one-row variants) are **intentionally untouched** — RLS on a one-row, no-org-GUC table would just lock out the singleton fetch.

  DDL is idempotent (`ALTER TABLE … ENABLE`, `DROP POLICY IF EXISTS`, `CREATE POLICY`) so re-applying on every cloud boot is safe.

- Updated dependencies [547a97b]
- Updated dependencies [e166c78]
- Updated dependencies [8e4dee8]
- Updated dependencies [f8e82f2]
- Updated dependencies [67c91c3]
- Updated dependencies [014b431]
  - @getmunin/db@4.40.0
  - @getmunin/backend-core@4.40.0
  - @getmunin/core@4.40.0
  - @getmunin/agent-runtime@4.40.0
  - @getmunin/types@4.40.0

## 4.39.0

### Patch Changes

- Updated dependencies [1b757bc]
  - @getmunin/backend-core@4.39.0
  - @getmunin/core@4.39.0
  - @getmunin/db@4.39.0
  - @getmunin/types@4.39.0
  - @getmunin/agent-runtime@4.39.0

## 4.38.0

### Patch Changes

- 0110a7e: MCP dispatch now records redacted `args` on every audit row — including the `denied`, `invalid_input`, `rate_limited`, and thrown-handler paths that previously dropped the args. The success path is unchanged. The `invalid_input` row also now carries the Zod error message in its `error` column instead of just the literal string `"invalid_input"`. Caller-controlled args on `unknown_tool` are still dropped (no schema available to redact against).

  A new optional `captureException` hook on `createMcpServer` / `openInProcessMcpClient` receives any error thrown by a tool handler, along with the tool name, actor identity (type / id / orgId), and redacted args. `mcp-toolkit` remains observability-vendor agnostic.

  `@getmunin/backend-core` exposes the wiring: a new `ErrorReporterModule` registers a `NoopErrorReporter` against the `ERROR_REPORTER` injection token. `McpController` injects it and forwards thrown handler errors. Hosts that want Sentry (or any other reporter) replace the provider for `ERROR_REPORTER` with their own `ErrorReporter` subclass — `apps/backend` does this with a `SentryErrorReporter` that uses `Sentry.withScope` to attach the tool / actor / args context.

  The `cms_upload_asset_from_url` / `cms_upload_asset_from_file` error path now walks the `Error.cause` chain when an outbound fetch fails, so the surfaced message includes the underlying error code (e.g. `ENOTFOUND`, `ECONNRESET`, `CERT_HAS_EXPIRED`) instead of undici's opaque `"fetch failed"`. The unwrapping helper lives in `@getmunin/core` as `describeError(err, maxDepth?)` so other callers of `safeFetch` (and anywhere else cause-chain visibility matters) can reuse it.

  `describeError` also replaces three sites that previously surfaced only `err.message`: the webhook delivery worker (`webhook_deliveries.error` — visible to customers via `webhooks_list_deliveries`), `@getmunin/agent-host`'s models fetcher, and `@getmunin/agent-runtime`'s web crawler. Each of those had its own local `describe(err)` helper that did the inferior version.

- Updated dependencies [0110a7e]
  - @getmunin/backend-core@4.38.0
  - @getmunin/core@4.38.0
  - @getmunin/agent-runtime@4.38.0
  - @getmunin/db@4.38.0
  - @getmunin/types@4.38.0

## 4.37.0

### Patch Changes

- Updated dependencies [bb39ece]
- Updated dependencies [8e88ac1]
  - @getmunin/backend-core@4.37.0
  - @getmunin/core@4.37.0
  - @getmunin/db@4.37.0
  - @getmunin/types@4.37.0
  - @getmunin/agent-runtime@4.37.0

## 4.36.0

### Patch Changes

- Updated dependencies [c3feb08]
- Updated dependencies [15796b9]
- Updated dependencies [584420d]
- Updated dependencies [c10c12e]
- Updated dependencies [de1b520]
  - @getmunin/backend-core@4.36.0
  - @getmunin/core@4.36.0
  - @getmunin/db@4.36.0
  - @getmunin/types@4.36.0
  - @getmunin/agent-runtime@4.36.0

## 4.35.0

### Patch Changes

- Updated dependencies [73320e2]
- Updated dependencies [b502fe6]
  - @getmunin/backend-core@4.35.0
  - @getmunin/core@4.35.0
  - @getmunin/db@4.35.0
  - @getmunin/agent-runtime@4.35.0
  - @getmunin/types@4.35.0

## 4.34.0

### Patch Changes

- Updated dependencies [290472e]
- Updated dependencies [8d25fee]
  - @getmunin/backend-core@4.34.0
  - @getmunin/core@4.34.0
  - @getmunin/db@4.34.0
  - @getmunin/agent-runtime@4.34.0
  - @getmunin/types@4.34.0

## 4.33.0

### Patch Changes

- Updated dependencies [9042f0e]
  - @getmunin/backend-core@4.33.0
  - @getmunin/core@4.33.0
  - @getmunin/agent-runtime@4.33.0
  - @getmunin/db@4.33.0
  - @getmunin/types@4.33.0

## 4.32.0

### Patch Changes

- 7ed04f9: Fix `org_alerts` insert failure when the agent-host records a provider outage in singleton mode. `runWithServiceContext` was seeding the actor's `orgId` from the config id (`'singleton'`), which violates the `org_alerts.org_id` → `orgs.id` foreign key. The function now accepts an explicit `{ orgId }` override, and the four alert-touching call sites in `AgentHostRunner` (`onProviderError`, `onProviderSuccess`, and the curator worker's success/failure paths) thread through the resolved org id. Also fixes the symmetric latent bug where `recordSuccess` never auto-resolved the alert because `resolveAlert` was scoped to `org='singleton'` and found nothing.
- Updated dependencies [bd8cd79]
- Updated dependencies [f6cb178]
- Updated dependencies [211f215]
- Updated dependencies [03d62af]
  - @getmunin/backend-core@4.32.0
  - @getmunin/core@4.32.0
  - @getmunin/types@4.32.0
  - @getmunin/agent-runtime@4.32.0
  - @getmunin/db@4.32.0

## 4.31.0

### Patch Changes

- Updated dependencies [8b270d4]
  - @getmunin/backend-core@4.31.0
  - @getmunin/core@4.31.0
  - @getmunin/db@4.31.0
  - @getmunin/types@4.31.0
  - @getmunin/agent-runtime@4.31.0

## 4.30.0

### Patch Changes

- @getmunin/core@4.30.0
- @getmunin/db@4.30.0
- @getmunin/types@4.30.0
- @getmunin/backend-core@4.30.0
- @getmunin/agent-runtime@4.30.0

## 4.29.2

### Patch Changes

- @getmunin/core@4.29.2
- @getmunin/db@4.29.2
- @getmunin/types@4.29.2
- @getmunin/backend-core@4.29.2
- @getmunin/agent-runtime@4.29.2

## 4.29.1

### Patch Changes

- Updated dependencies [84b988d]
- Updated dependencies [84b988d]
  - @getmunin/core@4.29.1
  - @getmunin/backend-core@4.29.1
  - @getmunin/agent-runtime@4.29.1
  - @getmunin/db@4.29.1
  - @getmunin/types@4.29.1

## 4.29.0

### Minor Changes

- bc0d601: Introduces `org_alerts`, a first-class operational alerts surface (new `system_alerts_*` MCP tools, `GET /v1/system/alerts`, `org_alert.opened|resolved|acknowledged` realtime events). LLM-provider and channel-inbound failure paths now write to alerts instead of dedicated `last_error` columns on `agent_health` / `conv_inbound_state`, which are dropped. The dashboard banner reads from the alerts feed and renders per-source CTAs.

  Auto-deactivates an inbound poll channel after 5 consecutive failures: `conv_channels.active` flips to `false` (so the worker stops hammering broken credentials), the existing alert metadata records `deactivatedAt` + `attemptCount`, and the channels settings page renders an `ACTIVATE` button. `POST /v1/conversations/channels/:id/activate` re-enables the channel and resolves the alert.

  Also fixes an `imapflow` crash loop in the email adapter: a late TLS socket error after `tick()` returned was emitted with no listener attached, terminating the Node process. The adapter now attaches an `error` listener at construction and tears down the client on `connect()` failure.

### Patch Changes

- 320ae7d: Saving a new fast or smart model in the agent config now calls `agent_health.recordSuccess`, the same recovery path that already runs after a successful API-key validation. If the agent was degraded with `model_not_found` (or any other model-level error), the admin can recover it by picking a different model — previously only an API-key edit cleared the degraded status. Same-value patches don't trigger the call, so a noop save still won't fake-recover a truly broken agent.
- Updated dependencies [bc0d601]
  - @getmunin/backend-core@4.29.0
  - @getmunin/db@4.29.0
  - @getmunin/core@4.29.0
  - @getmunin/agent-runtime@4.29.0
  - @getmunin/types@4.29.0

## 4.28.0

### Patch Changes

- Updated dependencies [7436b8c]
- Updated dependencies [4e09934]
- Updated dependencies [025b064]
  - @getmunin/backend-core@4.28.0
  - @getmunin/core@4.28.0
  - @getmunin/agent-runtime@4.28.0
  - @getmunin/db@4.28.0
  - @getmunin/types@4.28.0

## 4.27.1

### Patch Changes

- @getmunin/core@4.27.1
- @getmunin/db@4.27.1
- @getmunin/types@4.27.1
- @getmunin/backend-core@4.27.1
- @getmunin/agent-runtime@4.27.1

## 4.27.0

### Patch Changes

- Updated dependencies [ee1098c]
- Updated dependencies [97bfdb8]
- Updated dependencies [489b65c]
- Updated dependencies [2605e0f]
- Updated dependencies [24905e6]
- Updated dependencies [524a812]
- Updated dependencies [6c585ba]
- Updated dependencies [b46a41c]
  - @getmunin/backend-core@4.27.0
  - @getmunin/core@4.27.0
  - @getmunin/db@4.27.0
  - @getmunin/agent-runtime@4.27.0
  - @getmunin/types@4.27.0

## 4.26.0

### Patch Changes

- @getmunin/core@4.26.0
- @getmunin/db@4.26.0
- @getmunin/types@4.26.0
- @getmunin/backend-core@4.26.0
- @getmunin/agent-runtime@4.26.0

## 4.25.0

### Patch Changes

- 7ddf932: **Security**: address four audit findings.
  - **High**: gate every sensitive control-plane endpoint on owner/admin role (webhooks, conversation channels, agent-config, org/assistant PATCH, etc.). Previously any signed-in member could rotate widget keys, change LLM provider credentials, or create event-exfiltrating webhooks.
  - **High**: agent provider URLs (`providerBaseUrl`) now route through `safeFetch` (blocks private/loopback/link-local hosts) and reject `http://` unless `MUNIN_SSRF_ALLOW_PRIVATE` is set. Closes the SSRF + credential-exfil path that let a misconfigured base URL leak the provider API key.
  - **High**: add RLS policy on `conv_widget_email_fallbacks` (the ledger had `org_id` but no policy). Plus a meta-test in `rls.test.ts` that fails when any `org_id`-bearing table is missing RLS.
  - **Medium**: expand role-coverage integration tests to cover the newly-gated endpoints (webhooks, conv channels, org/assistant PATCH).

  **Ergonomics**: introduce `@RequireRole(...)` / `@RequireActorType(...)` decorators + a single `RoleGuard` to replace inline `assertOwnerOrAdmin(...)` calls scattered across ~13 controllers. Conditional / body-dependent checks (`members:patch`) stay inline.

- Updated dependencies [33b6613]
- Updated dependencies [7ddf932]
  - @getmunin/backend-core@4.25.0
  - @getmunin/agent-runtime@4.25.0
  - @getmunin/db@4.25.0
  - @getmunin/core@4.25.0
  - @getmunin/types@4.25.0

## 4.24.3

### Patch Changes

- Updated dependencies [622745a]
  - @getmunin/backend-core@4.24.3
  - @getmunin/core@4.24.3
  - @getmunin/db@4.24.3
  - @getmunin/types@4.24.3
  - @getmunin/agent-runtime@4.24.3

## 4.24.2

### Patch Changes

- Updated dependencies [b8da5b6]
  - @getmunin/backend-core@4.24.2
  - @getmunin/core@4.24.2
  - @getmunin/db@4.24.2
  - @getmunin/types@4.24.2
  - @getmunin/agent-runtime@4.24.2

## 4.24.1

### Patch Changes

- Updated dependencies [f96c899]
  - @getmunin/db@4.24.1
  - @getmunin/backend-core@4.24.1
  - @getmunin/core@4.24.1
  - @getmunin/agent-runtime@4.24.1
  - @getmunin/types@4.24.1

## 4.24.0

### Patch Changes

- Updated dependencies [e095d61]
- Updated dependencies [ef55e18]
- Updated dependencies [bbfc677]
  - @getmunin/backend-core@4.24.0
  - @getmunin/core@4.24.0
  - @getmunin/db@4.24.0
  - @getmunin/agent-runtime@4.24.0
  - @getmunin/types@4.24.0

## 4.23.5

### Patch Changes

- @getmunin/backend-core@4.23.5
- @getmunin/core@4.23.5
- @getmunin/db@4.23.5
- @getmunin/types@4.23.5
- @getmunin/agent-runtime@4.23.5

## 4.23.4

### Patch Changes

- Updated dependencies [6dfabd2]
  - @getmunin/core@4.23.4
  - @getmunin/backend-core@4.23.4
  - @getmunin/agent-runtime@4.23.4
  - @getmunin/db@4.23.4
  - @getmunin/types@4.23.4

## 4.23.3

### Patch Changes

- Updated dependencies [57d7901]
  - @getmunin/core@4.23.3
  - @getmunin/agent-runtime@4.23.3
  - @getmunin/backend-core@4.23.3
  - @getmunin/db@4.23.3
  - @getmunin/types@4.23.3

## 4.23.2

### Patch Changes

- Updated dependencies [377e87d]
- Updated dependencies [f0e5389]
  - @getmunin/backend-core@4.23.2
  - @getmunin/core@4.23.2
  - @getmunin/agent-runtime@4.23.2
  - @getmunin/types@4.23.2
  - @getmunin/db@4.23.2

## 4.23.1

### Patch Changes

- Updated dependencies [1f1a139]
  - @getmunin/backend-core@4.23.1
  - @getmunin/core@4.23.1
  - @getmunin/db@4.23.1
  - @getmunin/types@4.23.1
  - @getmunin/agent-runtime@4.23.1

## 4.23.0

### Patch Changes

- Updated dependencies [2dd56ef]
- Updated dependencies [31f5346]
  - @getmunin/backend-core@4.23.0
  - @getmunin/core@4.23.0
  - @getmunin/db@4.23.0
  - @getmunin/types@4.23.0
  - @getmunin/agent-runtime@4.23.0

## 4.22.0

### Patch Changes

- Updated dependencies [6b4276d]
  - @getmunin/backend-core@4.22.0
  - @getmunin/core@4.22.0
  - @getmunin/db@4.22.0
  - @getmunin/types@4.22.0
  - @getmunin/agent-runtime@4.22.0

## 4.21.0

### Patch Changes

- Updated dependencies [cc45f6c]
  - @getmunin/backend-core@4.21.0
  - @getmunin/core@4.21.0
  - @getmunin/db@4.21.0
  - @getmunin/types@4.21.0
  - @getmunin/agent-runtime@4.21.0

## 4.20.0

### Patch Changes

- Updated dependencies [cedba8d]
- Updated dependencies [75ad065]
  - @getmunin/backend-core@4.20.0
  - @getmunin/db@4.20.0
  - @getmunin/core@4.20.0
  - @getmunin/agent-runtime@4.20.0
  - @getmunin/types@4.20.0

## 4.19.4

### Patch Changes

- 623dd4d: Fix the in-process end-user agent actor having no scopes, which silently disabled every self-service-audience tool that requires a write scope (handover, phone-call request, my-contact update, log-activity-self).
  - `agent-host`'s `openMcp` factory now passes a default scope set to `openEndUserAgentMcpClient` covering the full self-service surface: `conv:read`, `conv:write`, `kb:read`, `crm:read`, `crm:write`. Previously the actor was built with `[]`, so the MCP dispatcher rejected every gated tool call with a structured `errorResult('Missing required scope: …')` — silently, because tool errors do not throw — and the LLM's call was a no-op.
  - `agent-runtime`'s HTTP `mintDelegatedToken` default now includes `crm:write` for parity, so delegated end-user tokens minted by the runtime can call the same self-service surface.
  - Adds a regression test asserting a self-service actor with broad scopes is still blocked from admin-audience tools — the audience gate runs before the scope check, so granting an end-user agent `conv:write` does _not_ unlock admin conv tools.

- Updated dependencies [aa30308]
- Updated dependencies [623dd4d]
  - @getmunin/backend-core@4.19.4
  - @getmunin/agent-runtime@4.19.4
  - @getmunin/core@4.19.4
  - @getmunin/db@4.19.4
  - @getmunin/types@4.19.4

## 4.19.3

### Patch Changes

- @getmunin/core@4.19.3
- @getmunin/db@4.19.3
- @getmunin/types@4.19.3
- @getmunin/backend-core@4.19.3
- @getmunin/agent-runtime@4.19.3

## 4.19.2

### Patch Changes

- @getmunin/core@4.19.2
- @getmunin/db@4.19.2
- @getmunin/types@4.19.2
- @getmunin/backend-core@4.19.2
- @getmunin/agent-runtime@4.19.2

## 4.19.1

### Patch Changes

- Updated dependencies [fb04e33]
  - @getmunin/agent-runtime@4.19.1
  - @getmunin/backend-core@4.19.1
  - @getmunin/core@4.19.1
  - @getmunin/db@4.19.1
  - @getmunin/types@4.19.1

## 4.19.0

### Patch Changes

- Updated dependencies [0501880]
  - @getmunin/backend-core@4.19.0
  - @getmunin/core@4.19.0
  - @getmunin/db@4.19.0
  - @getmunin/types@4.19.0
  - @getmunin/agent-runtime@4.19.0

## 4.18.0

### Patch Changes

- Updated dependencies [a0d31d7]
  - @getmunin/backend-core@4.18.0
  - @getmunin/core@4.18.0
  - @getmunin/db@4.18.0
  - @getmunin/types@4.18.0
  - @getmunin/agent-runtime@4.18.0

## 4.17.0

### Patch Changes

- @getmunin/core@4.17.0
- @getmunin/db@4.17.0
- @getmunin/types@4.17.0
- @getmunin/backend-core@4.17.0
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

- Updated dependencies [7e16468]
  - @getmunin/backend-core@4.16.0
  - @getmunin/core@4.16.0
  - @getmunin/db@4.16.0
  - @getmunin/types@4.16.0
  - @getmunin/agent-runtime@4.16.0

## 4.15.0

### Patch Changes

- Updated dependencies [d8ed4f6]
  - @getmunin/backend-core@4.15.0
  - @getmunin/db@4.15.0
  - @getmunin/core@4.15.0
  - @getmunin/agent-runtime@4.15.0
  - @getmunin/types@4.15.0

## 4.14.0

### Patch Changes

- Updated dependencies [1fe1031]
  - @getmunin/backend-core@4.14.0
  - @getmunin/core@4.14.0
  - @getmunin/agent-runtime@4.14.0
  - @getmunin/db@4.14.0
  - @getmunin/types@4.14.0

## 4.13.0

### Patch Changes

- Updated dependencies [7977f92]
  - @getmunin/backend-core@4.13.0
  - @getmunin/core@4.13.0
  - @getmunin/agent-runtime@4.13.0
  - @getmunin/db@4.13.0
  - @getmunin/types@4.13.0

## 4.12.0

### Patch Changes

- Updated dependencies [458b548]
  - @getmunin/backend-core@4.12.0
  - @getmunin/core@4.12.0
  - @getmunin/db@4.12.0
  - @getmunin/types@4.12.0
  - @getmunin/agent-runtime@4.12.0

## 4.11.0

### Patch Changes

- Updated dependencies [2f2eff8]
  - @getmunin/backend-core@4.11.0
  - @getmunin/core@4.11.0
  - @getmunin/db@4.11.0
  - @getmunin/types@4.11.0
  - @getmunin/agent-runtime@4.11.0

## 4.10.0

### Patch Changes

- Updated dependencies [024a314]
  - @getmunin/backend-core@4.10.0
  - @getmunin/core@4.10.0
  - @getmunin/db@4.10.0
  - @getmunin/types@4.10.0
  - @getmunin/agent-runtime@4.10.0

## 4.9.0

### Patch Changes

- Updated dependencies [8c1c3c9]
- Updated dependencies [2ca3b4a]
- Updated dependencies [f9a8e0f]
  - @getmunin/core@4.9.0
  - @getmunin/agent-runtime@4.9.0
  - @getmunin/backend-core@4.9.0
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

- Updated dependencies [7c9a3d3]
- Updated dependencies [0a0e2a1]
  - @getmunin/backend-core@4.8.0
  - @getmunin/core@4.8.0
  - @getmunin/agent-runtime@4.8.0
  - @getmunin/db@4.8.0
  - @getmunin/types@4.8.0

## 4.7.1

### Patch Changes

- Updated dependencies [8c79922]
  - @getmunin/backend-core@4.7.1
  - @getmunin/core@4.7.1
  - @getmunin/db@4.7.1
  - @getmunin/types@4.7.1
  - @getmunin/agent-runtime@4.7.1

## 4.7.0

### Patch Changes

- Updated dependencies [5108510]
  - @getmunin/backend-core@4.7.0
  - @getmunin/core@4.7.0
  - @getmunin/agent-runtime@4.7.0
  - @getmunin/db@4.7.0
  - @getmunin/types@4.7.0

## 4.6.1

### Patch Changes

- Updated dependencies [04edb03]
- Updated dependencies [afcf3a1]
  - @getmunin/backend-core@4.6.1
  - @getmunin/core@4.6.1
  - @getmunin/db@4.6.1
  - @getmunin/types@4.6.1
  - @getmunin/agent-runtime@4.6.1

## 4.6.0

### Patch Changes

- Updated dependencies [b770bce]
  - @getmunin/backend-core@4.6.0
  - @getmunin/db@4.6.0
  - @getmunin/core@4.6.0
  - @getmunin/agent-runtime@4.6.0
  - @getmunin/types@4.6.0

## 4.5.1

### Patch Changes

- Updated dependencies [8d6b8b9]
  - @getmunin/backend-core@4.5.1
  - @getmunin/core@4.5.1
  - @getmunin/db@4.5.1
  - @getmunin/types@4.5.1
  - @getmunin/agent-runtime@4.5.1

## 4.5.0

### Patch Changes

- Updated dependencies [9367ac8]
  - @getmunin/backend-core@4.5.0
  - @getmunin/core@4.5.0
  - @getmunin/db@4.5.0
  - @getmunin/types@4.5.0
  - @getmunin/agent-runtime@4.5.0

## 4.4.1

### Patch Changes

- @getmunin/core@4.4.1
- @getmunin/db@4.4.1
- @getmunin/types@4.4.1
- @getmunin/backend-core@4.4.1
- @getmunin/agent-runtime@4.4.1

## 4.4.0

### Patch Changes

- @getmunin/core@4.4.0
- @getmunin/db@4.4.0
- @getmunin/types@4.4.0
- @getmunin/backend-core@4.4.0
- @getmunin/agent-runtime@4.4.0

## 4.3.0

### Patch Changes

- Updated dependencies [21a8189]
- Updated dependencies [21a8189]
  - @getmunin/backend-core@4.3.0
  - @getmunin/core@4.3.0
  - @getmunin/db@4.3.0
  - @getmunin/types@4.3.0
  - @getmunin/agent-runtime@4.3.0

## 4.2.0

### Patch Changes

- Updated dependencies [0040252]
  - @getmunin/backend-core@4.2.0
  - @getmunin/core@4.2.0
  - @getmunin/db@4.2.0
  - @getmunin/types@4.2.0
  - @getmunin/agent-runtime@4.2.0

## 4.1.1

### Patch Changes

- @getmunin/core@4.1.1
- @getmunin/db@4.1.1
- @getmunin/types@4.1.1
- @getmunin/backend-core@4.1.1
- @getmunin/agent-runtime@4.1.1

## 4.1.0

### Patch Changes

- Updated dependencies [de1a7a6]
  - @getmunin/core@4.1.0
  - @getmunin/agent-runtime@4.1.0
  - @getmunin/backend-core@4.1.0
  - @getmunin/db@4.1.0
  - @getmunin/types@4.1.0

## 4.0.0

### Patch Changes

- @getmunin/core@4.0.0
- @getmunin/db@4.0.0
- @getmunin/types@4.0.0
- @getmunin/backend-core@4.0.0
- @getmunin/agent-runtime@4.0.0

## 3.9.1

### Patch Changes

- @getmunin/core@3.9.1
- @getmunin/db@3.9.1
- @getmunin/types@3.9.1
- @getmunin/backend-core@3.9.1
- @getmunin/agent-runtime@3.9.1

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
  - @getmunin/backend-core@3.9.0
  - @getmunin/agent-runtime@3.9.0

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
  - @getmunin/agent-runtime@3.8.0
  - @getmunin/backend-core@3.8.0
  - @getmunin/db@3.8.0
  - @getmunin/core@3.8.0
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
  - @getmunin/core@3.7.0
  - @getmunin/db@3.7.0
  - @getmunin/types@3.7.0
  - @getmunin/backend-core@3.7.0
  - @getmunin/agent-runtime@3.7.0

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
  - @getmunin/backend-core@3.6.0
  - @getmunin/agent-runtime@3.6.0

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
  - @getmunin/backend-core@3.5.0
  - @getmunin/agent-runtime@3.5.0

## 3.4.1

### Patch Changes

- @getmunin/core@3.4.1
- @getmunin/db@3.4.1
- @getmunin/backend-core@3.4.1
- @getmunin/agent-runtime@3.4.1

## 3.4.0

### Patch Changes

- @getmunin/core@3.4.0
- @getmunin/db@3.4.0
- @getmunin/backend-core@3.4.0
- @getmunin/agent-runtime@3.4.0

## 3.2.1

### Patch Changes

- c5e93e1: Add a `development` package-export condition pointing at `./src/index.ts` (and `./src/schema.ts` for `@getmunin/db`). Loaders that resolve with `--conditions=development` (e.g. the OSS backend's new `node --import @swc-node/register/esm-register --watch --conditions=development src/main.ts` dev script) see the TypeScript source directly; the existing `types` → `dist/*.d.ts` and `default` → `dist/*.js` resolution paths are unchanged, so production runtime, typecheck, and downstream consumers that don't opt into the condition keep their current behavior.
- Updated dependencies [c5e93e1]
  - @getmunin/core@3.2.1
  - @getmunin/db@3.2.1
  - @getmunin/backend-core@3.2.1
  - @getmunin/agent-runtime@3.2.1

## 3.2.0

### Patch Changes

- Updated dependencies [9d84e3c]
  - @getmunin/backend-core@3.2.0
  - @getmunin/core@3.2.0
  - @getmunin/db@3.2.0
  - @getmunin/agent-runtime@3.2.0

## 3.1.0

### Patch Changes

- @getmunin/core@3.1.0
- @getmunin/db@3.1.0
- @getmunin/backend-core@3.1.0
- @getmunin/agent-runtime@3.1.0

## 3.0.0

### Patch Changes

- Updated dependencies [e5a5450]
  - @getmunin/db@3.0.0
  - @getmunin/core@3.0.0
  - @getmunin/backend-core@3.0.0
  - @getmunin/agent-runtime@3.0.0

## 2.5.1

### Patch Changes

- 169f71c: fix(agent-host): dedupe runner-spawn-failure logs

  The runner reconcile loop attempts to spawn a runner for every provisioned `agent_config` row every 30 seconds. When the admin API key in `agent_config.admin_api_key_ct` doesn't resolve to a live `api_keys` row (e.g. after a partial DB reset), every spawn attempt logs an `ERROR` — N error lines per minute, indefinitely.

  Now the same `(config_id, error_message)` is only logged at ERROR level once per 10 minutes. Subsequent identical failures during the cooldown emit at DEBUG level. A successful spawn (or a different error) resets the dedup state so the next failure is reported promptly.

  The underlying credential mismatch is still surfaced — just not as a stuck error stream that drowns out everything else.
  - @getmunin/core@2.5.1
  - @getmunin/db@2.5.1
  - @getmunin/backend-core@2.5.1
  - @getmunin/agent-runtime@2.5.1

## 2.5.0

### Patch Changes

- @getmunin/core@2.5.0
- @getmunin/db@2.5.0
- @getmunin/backend-core@2.5.0
- @getmunin/agent-runtime@2.5.0

## 2.4.0

### Patch Changes

- Updated dependencies [009846d]
  - @getmunin/core@2.4.0
  - @getmunin/backend-core@2.4.0
  - @getmunin/db@2.4.0
  - @getmunin/agent-runtime@2.4.0

## 2.3.0

### Patch Changes

- Updated dependencies [d07dc99]
  - @getmunin/db@2.3.0
  - @getmunin/core@2.3.0
  - @getmunin/backend-core@2.3.0
  - @getmunin/agent-runtime@2.3.0

## 2.2.0

### Patch Changes

- Updated dependencies [f4515d8]
  - @getmunin/backend-core@2.2.0
  - @getmunin/core@2.2.0
  - @getmunin/db@2.2.0
  - @getmunin/agent-runtime@2.2.0

## 2.1.0

### Patch Changes

- Updated dependencies [f9ecaa9]
  - @getmunin/backend-core@2.1.0
  - @getmunin/core@2.1.0
  - @getmunin/db@2.1.0
  - @getmunin/agent-runtime@2.1.0

## 2.0.0

### Patch Changes

- @getmunin/core@2.0.0
- @getmunin/db@2.0.0
- @getmunin/backend-core@2.0.0
- @getmunin/agent-runtime@2.0.0

## 1.0.0

### Patch Changes

- Updated dependencies [dc34579]
  - @getmunin/backend-core@1.0.0
  - @getmunin/core@1.0.0
  - @getmunin/db@1.0.0
  - @getmunin/agent-runtime@1.0.0

## 0.25.0

### Minor Changes

- 8b15805: feat(agent-host): derive runner activation from provider key presence

  The `enabled` column on `agent_config` is gone — having a provider
  API key set is the activation signal. This removes a confusing
  toggle (a "configured but disabled" state nobody actually wanted)
  and makes the wizard simpler: paste a key and the runner starts.

  Behavior changes for upgraders:
  - Schema: `enabled` column dropped from `agent_config` via
    `ALTER TABLE ... DROP COLUMN IF EXISTS enabled` baked into both
    `AGENT_HOST_SINGLETON_DDL` and `AGENT_HOST_MULTI_TENANT_DDL`.
  - Existing rows with `enabled=false AND provider_api_key_ct IS NOT NULL`
    now become active. Operators that explicitly disabled an
    agent-with-creds should clear the provider key instead.
  - `AgentConfigRepository.listEnabledIds()` → `listProvisionedIds()`,
    filtering on `provider_api_key_ct IS NOT NULL`.
  - `AgentConfigPatch.enabled` and `AgentConfigDto.enabled` removed.
  - AdminKeyProvider hook signal: mint fires whenever the admin key
    id is missing while a provider key is set (enables auto-recovery
    for rows where the auto-mint never ran), revoke fires when the
    provider key is cleared.

### Patch Changes

- 8b15805: fix(agent-host): set app.crypt_key in service-role context + use actor orgId for auto-minted keys

  Two bugs surfaced while smoke-testing the bundled runner end-to-end:
  1. `runWithServiceContext` set `app.bypass_rls` but not
     `app.crypt_key`, so the runner's reconcile path crashed when
     trying to decrypt the provider API key (`unrecognized configuration
parameter "app.crypt_key"`). Now reads `MUNIN_ENCRYPTION_KEY` and
     sets the GUC alongside `bypass_rls`.
  2. `AutoMintAdminKeyProvider.mint` inserted into `api_keys` with
     `orgId: configId`. That worked for cloud (configId === orgId) but
     broke for OSS singleton (configId === 'singleton', not a real
     org). Now resolves orgId from the actor on the request context.
  - @getmunin/core@0.25.0
  - @getmunin/db@0.25.0
  - @getmunin/backend-core@0.25.0
  - @getmunin/agent-runtime@0.25.0

## 0.24.1

### Patch Changes

- 89cfd8e: fix(agent-host): use native auth for Anthropic /v1/models

  Anthropic's OAI-compat shim accepts `Authorization: Bearer ...` for
  `/v1/chat/completions` but not for `/v1/models` — that endpoint
  requires the native `x-api-key` + `anthropic-version` headers.

  `AgentModelsService.fetchModels` now picks headers based on the
  provider URL: `x-api-key` + `anthropic-version: 2023-06-01` when the
  URL is `api.anthropic.com`, Bearer otherwise (OpenRouter, OpenAI,
  custom OAI-compat endpoints).

- e8fe8b4: fix(agent-host): inline DEFAULT literals in singleton DDL

  The drizzle `sql` template was interpolating two string constants
  (`DEFAULT_CHAT_MODEL`, `DEFAULT_PROVIDER_BASE_URL`) as parameters
  ($1, $2). Postgres rejects parameter binding in `DEFAULT` clauses
  on `CREATE TABLE` with syntax error 42601, so `pnpm --filter
@getmunin/backend migrate` failed on a fresh database. Inline the
  literal values directly into the SQL.

  Multi-tenant DDL was unaffected (no DEFAULTs).
  - @getmunin/core@0.24.1
  - @getmunin/db@0.24.1
  - @getmunin/backend-core@0.24.1
  - @getmunin/agent-runtime@0.24.1

## 0.24.0

### Minor Changes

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

### Patch Changes

- Updated dependencies [950694e]
  - @getmunin/agent-runtime@0.24.0
  - @getmunin/core@0.24.0
  - @getmunin/db@0.24.0
  - @getmunin/backend-core@0.24.0
