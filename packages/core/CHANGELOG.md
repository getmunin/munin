# @getmunin/core

## 5.68.0

### Patch Changes

- @getmunin/db@5.68.0
  - @getmunin/types@5.68.0

## 5.67.0

### Patch Changes

- @getmunin/db@5.67.0
  - @getmunin/types@5.67.0

## 5.66.0

### Patch Changes

- Updated dependencies [83bda9c]
- Updated dependencies [f4ceaa9]
- Updated dependencies [6efbc5e]
  - @getmunin/types@5.66.0
  - @getmunin/db@5.66.0

## 5.65.0

### Patch Changes

- Updated dependencies [2c9317e]
- Updated dependencies [ba1d85a]
- Updated dependencies [1e1c9e1]
  - @getmunin/types@5.65.0
  - @getmunin/db@5.65.0

## 5.64.0

### Patch Changes

- @getmunin/db@5.64.0
  - @getmunin/types@5.64.0

## 5.63.0

### Patch Changes

- Updated dependencies [4d4105d]
- Updated dependencies [a976e66]
- Updated dependencies [a5724ff]
- Updated dependencies [c47ee86]
  - @getmunin/db@5.63.0
  - @getmunin/types@5.63.0

## 5.62.0

### Patch Changes

- Updated dependencies [3d6459c]
  - @getmunin/db@5.62.0
  - @getmunin/types@5.62.0

## 5.61.1

### Patch Changes

- @getmunin/db@5.61.1
  - @getmunin/types@5.61.1

## 5.61.0

### Patch Changes

- @getmunin/db@5.61.0
  - @getmunin/types@5.61.0

## 5.60.0

### Patch Changes

- @getmunin/db@5.60.0
  - @getmunin/types@5.60.0

## 5.59.0

### Patch Changes

- @getmunin/db@5.59.0
  - @getmunin/types@5.59.0

## 5.58.0

### Patch Changes

- Updated dependencies [bdcee7f]
  - @getmunin/db@5.58.0
  - @getmunin/types@5.58.0

## 5.57.0

### Patch Changes

- @getmunin/db@5.57.0
  - @getmunin/types@5.57.0

## 5.56.1

### Patch Changes

- @getmunin/db@5.56.1
  - @getmunin/types@5.56.1

## 5.56.0

### Patch Changes

- e954c5e: Bump dependencies to their latest minor and patch releases, including better-auth 1.7.28, NestJS 12.6, React 19.3, nodemailer 10.6 and mailparser 3.15. No major versions change. `@nestjs/common` is held at exactly 12.6.0 because 12.6.1 types `applyDecorators` with a return value that TypeScript rejects as a method or class decorator. Norwegian mobile numbers now display as `+47 999 99 999` instead of in pairs, following libphonenumber's updated metadata.
- cc41f5f: The default voice system prompt no longer tells the agent it is continuing a browser chat. Inbound phone calls through Threll or Vapi use the same prompt, so callers who had never opened the chat widget were greeted by an agent that assumed they had. The "same assistant you were chatting with" framing now lives in the continuation opener, which is only used when a widget visitor switches to voice after the agent has already replied in chat.

  Existing organizations keep the copy seeded into their `agent-runtime/voice-system-prompt` document; edit or delete that document to pick up the new default.

  `skill://conv/setup-voice-sms-channel` now explains which `agent-runtime` documents make up the voice agent's instructions, when each opener is used, and that an organization's copies are not updated by a release.

- Updated dependencies [e954c5e]
  - @getmunin/db@5.56.0
  - @getmunin/types@5.56.0

## 5.55.0

### Patch Changes

- @getmunin/db@5.55.0
  - @getmunin/types@5.55.0

## 5.54.2

### Patch Changes

- @getmunin/db@5.54.2
  - @getmunin/types@5.54.2

## 5.54.1

### Patch Changes

- @getmunin/db@5.54.1
  - @getmunin/types@5.54.1

## 5.54.0

### Patch Changes

- @getmunin/db@5.54.0
  - @getmunin/types@5.54.0

## 5.53.0

### Patch Changes

- Updated dependencies [5b5c344]
- Updated dependencies [cf2d407]
- Updated dependencies [ae0ae20]
  - @getmunin/db@5.53.0
  - @getmunin/types@5.53.0

## 5.52.1

### Patch Changes

- @getmunin/db@5.52.1
  - @getmunin/types@5.52.1

## 5.52.0

### Minor Changes

- bfedd0b: Admin API keys can now be scoped to just the modules they need, instead of only ever being minted with full (`*`) access. The dashboard's "Mint API key" dialog gained a "Full access" toggle (on by default) and, when off, a per-module read/write picker reusing the same module list and descriptions as the OAuth consent screen; the key list now shows a scope summary per key.

  The scope check already existed for MCP tool calls (`dispatch.ts`'s `hasScope`); this extends it to direct `/v1` REST calls by annotating each module's controller with `@AdmitAdminKeyScope`, so a scoped key behaves the same whether called over MCP or REST. Org/account-administration routes (API keys themselves, members, invitations, billing, and anything else gated by `@RequireRole`) stay `*`-only regardless of which module scopes a key holds — a scoped key can never mint a more-privileged key or manage the team.

### Patch Changes

- @getmunin/db@5.52.0
  - @getmunin/types@5.52.0

## 5.51.0

### Patch Changes

- Updated dependencies [965df22]
  - @getmunin/types@5.51.0
  - @getmunin/db@5.51.0

## 5.50.0

### Patch Changes

- @getmunin/db@5.50.0
  - @getmunin/types@5.50.0

## 5.49.0

### Minor Changes

- b775772: Journeys can now run. A background worker moves each person through a live journey: event triggers enroll people within the late-event window, segment triggers enroll a segment's eligible contacts on a daily, weekly or one-off schedule, and `journeys_enroll` puts someone in by hand. Waits honour valid days and hours in the contact's time zone, `wait_for` continues on the awaited event or takes its timeout path, branches evaluate contact fields, tags, product events and segments, splits and holdouts use a stable per-person bucket, and CRM and webhook actions retry with back-off before following their on-fail rule.

  Every node visit is recorded once, so a repeated or crashed tick never acts twice; `journeys_get_trace` shows the full step log with the edge taken and why, and `journeys_list_enrollments` and `journeys_eject` manage who is in a journey. Goal events are tracked for everyone, holdout included, and can end the run. Events caused by a journey's own actions never enroll anyone, which keeps journeys from triggering themselves. Event sinks now receive the emitting actor and hop count. Email steps run once sending lands in the next release.

### Patch Changes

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

## 5.48.4

### Patch Changes

- @getmunin/db@5.48.4
  - @getmunin/types@5.48.4

## 5.48.3

### Patch Changes

- 2143742: Upgrade dependencies with published security advisories, including `better-auth` and `@better-auth/oauth-provider` to 1.7.14 (an OAuth state value accepted as a magic-link token, and the OAuth Proxy accepting sign-in state as a provider profile, both allowing sign-in as another user), `@modelcontextprotocol/node` to 2.1.1 (unbounded request bodies and JSON-RPC batches on the HTTP transport), `undici` 7.30.1 and 6.29.1, `nodemailer` 10.2.1, `multer` 2.5.0, `body-parser` 2.4.0, `qs`, `fast-uri` and `postcss-selector-parser`.

  better-auth 1.7.3 reverted the 1.7.0 account identity change: accounts are keyed by `(provider_id, account_id)` again and `issuer` is no longer written. Migration `0121_better_auth_account_provider_key` makes `accounts.issuer` nullable, drops the `(issuer, account_id)` unique index and restores the `(provider_id, account_id)` one. Google sign-ins on 1.7.1–1.7.2 were looked up under `https://accounts.google.com` while existing rows had been backfilled as `local:oauth:google`, so a returning Google user could end up with two linked rows for the same account; the migration keeps the most recently updated one. If a provider account is linked to two different users it stops instead and applies nothing. **Apply migrations before or together with this release** — on 1.7.14 without it, every sign-up and account link fails on the `NOT NULL` column. The column is kept so existing rows still carry their issuer if a deploy rolls back.

- Updated dependencies [2143742]
  - @getmunin/db@5.48.3
  - @getmunin/types@5.48.3

## 5.48.2

### Patch Changes

- b7c5291: Upgrade dependencies with published security advisories: `@modelcontextprotocol/server` and `@modelcontextprotocol/client` to 2.3.0 (cross-client message delivery on shared transports, request-validation memory exhaustion, bearer tokens accepted across audiences, credentials re-sent on cross-origin redirects) and `zod` to 4.6.6 (memory exhaustion on oversized constrained collections). Transitive `ip-address`, `follow-redirects`, `launch-editor`, `shell-quote` and `vite` are pinned past their advisories too.
- Updated dependencies [b7c5291]
  - @getmunin/types@5.48.2
  - @getmunin/db@5.48.2

## 5.48.1

### Patch Changes

- @getmunin/db@5.48.1
  - @getmunin/types@5.48.1

## 5.48.0

### Patch Changes

- 85153b7: fix(security): cap response sizes from org-chosen hosts and IMAP servers

  `safeFetch` now limits how much of a response body it will deliver, counted after decompression: 16 MB by default, adjustable per call with `maxResponseBytes`. A response whose `content-length` already exceeds the limit is refused before its body is read, and a body that grows past it while streaming fails with `ResponseTooLargeError` (`code: 'response_too_large'`). Previously only the destination was checked, so a store, booking system, custom MCP server, LLM provider or webhook receiver configured by any organization could answer with a gzip bomb or an endless body and exhaust the memory of the process every organization shares. Streaming reads, such as provider and MCP event streams, still arrive chunk by chunk. `safeFetchCompat`, which the MCP client uses, goes through the same limit. `findResponseTooLarge(err)` finds the error behind a wrapper.

  Connector calls report an oversized vendor response as `connectors_vendor_error` (and a failed connection test), rather than a 500. Callers that legitimately take more set their own limit: CMS asset upload from a URL (50 MB) and social post media (the platform's video limit). Callers that already enforced a smaller limit pass it through: website import pages (5 MB) and OAuth client icons (256 KB). Webhook deliveries and rate-limited provider retries now discard the response body they never read.

  IMAP connections for email channels, in the poller and in `conv_test_email_channel`, replace the library's gigabyte-scale parser defaults with 1 MB lines, 40 MB literals and 48 MB responses. The poller asks for each new message's size first and downloads at most 64 MB per poll; a message the server reports as larger than 40 MB is skipped and logged instead of downloaded, and the cursor moves past it only once every earlier message has been stored. A server that sends more than it declared fails the poll, which counts toward the channel's failure backoff like any other connection error.

- Updated dependencies [e676699]
  - @getmunin/types@5.48.0
  - @getmunin/db@5.48.0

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

### Patch Changes

- a481097: Demoting an owner or admin to member now revokes the `mn_admin_*` API keys they created, the same way removing them from the organization already did. A revoked key stays dead if the person is promoted again.

  Admin keys also stop resolving as soon as the person who created them is no longer an owner or admin, even if the key was never revoked. This covers keys left over from demotions made before this change: they could still call admin MCP tools and the `/v1` export and import routes.

- 47c7301: A dashboard session can no longer reach `/mcp` by changing the case of the path.

  `/mcp` refuses session cookies so that a signed-in dashboard user can't use the MCP surface, which is restricted to owners and admins, without going through OAuth. That check compared the path case-sensitively, but Express matched routes case-insensitively, so a request to `/MCP` reached the MCP controller with the cookie accepted. A session carries every scope, and it carried the `admin` audience whatever the user's role, so a `member` could call every admin tool this way.

  Three changes close it:

  - `createApp` now builds its Express instance with case-sensitive routing, so `/MCP` is a 404 and every path-prefix check sees the same path the router dispatches on. A deployment that addressed a route with different casing from its declaration will now get a 404 for it.
  - The auth guard's MCP check ignores case as well, for apps that build their Express instance some other way.
  - A session only carries the `admin` audience when the user is an owner or admin of the org it resolved to. Control-plane routes never read the audience for sessions, so the dashboard is unaffected.

- 9e80684: Opening an outreach unsubscribe link no longer unsubscribes anyone by itself. It now shows a confirmation page, and the unsubscribe happens when the recipient presses the button.

  Before this change, `GET /v1/outreach/unsubscribe?token=…` unsubscribed the contact on the spot and answered with raw JSON. Corporate mail security scanners open every link in an incoming email before the recipient sees it, so a scanner could unsubscribe a contact who never clicked anything. The same URL now behaves like this:

  - `GET` renders a small confirmation page in English or Norwegian (picked from `Accept-Language`) that names the organization and changes nothing. A tampered or missing token gets a 400 page that tells the recipient to reply and ask to be removed instead.
  - `POST` performs the unsubscribe and is idempotent. It takes the token from the query string, or from a `token` field in the body. A browser posting the confirmation form gets a page back; any other caller gets `{ ok, alreadyUnsubscribed, contactFound }`. The CRM activity it logs now records whether the request came from the page or from a mail client's one-click button.

  Outreach first-touch emails now carry RFC 8058 one-click unsubscribe headers (`List-Unsubscribe` and `List-Unsubscribe-Post: List-Unsubscribe=One-Click`) pointing at the same URL whenever the campaign requires unsubscribe, so Gmail, Yahoo and Outlook can show their built-in unsubscribe button. They require these headers from bulk senders. The headers are only added when the API base URL is `https`, because the RFC requires an https target. A deployment served over plain http gets the footer link only.

  Unsubscribe tokens no longer expire. They were rejected two years after they were issued, so an old email's opt-out link stopped working. `verifyUnsubscribeToken` still takes an explicit `maxAgeSeconds` for callers that want a limit. Rotating `MUNIN_KEY_PEPPER` still invalidates every unsubscribe link already sent; the page then tells the recipient to reply and ask to be removed.

- 76f98ce: Refuse to boot in production without a real API-key pepper and encryption key.

  `createApp` now checks `MUNIN_KEY_PEPPER` and `MUNIN_ENCRYPTION_KEY` when `NODE_ENV=production`, the way `MUNIN_AUTH_SECRET` was already checked. Startup fails when either is missing, shorter than 16 characters, or looks like a placeholder or dev value (the same patterns the auth secret check uses, including the `.env.example` defaults). An empty pepper used to fall back to `''` silently, which let anyone sign preview, attachment, unsubscribe, email-open and voice-call tokens; `hashSecret` now throws in production when no pepper is set.

  The minimum is 16 characters rather than the auth secret's 32 because neither value can be rotated cheaply: a new pepper invalidates every API key, widget key and signed link, and a new encryption key makes stored channel, connector and LLM secrets unreadable. The error message says so, so an operator sets the existing value instead of generating a new one.

  The Docker image is unaffected: its entrypoint already generates and persists both values when they are unset or left at their placeholders.

  New exports from `@getmunin/core`: `assertProductionKeySecrets`, `assertProductionSecret`, `isPlaceholderSecret`, `readKeyPepper` and `MIN_PRODUCTION_KEY_LENGTH`.

- Updated dependencies [e29ed5c]
- Updated dependencies [9e80684]
- Updated dependencies [9e80684]
- Updated dependencies [36a0190]
  - @getmunin/db@5.47.0
  - @getmunin/types@5.47.0

## 5.46.0

### Patch Changes

- Updated dependencies [51ea7c0]
- Updated dependencies [db1ef83]
  - @getmunin/db@5.46.0
  - @getmunin/types@5.46.0

## 5.45.0

### Patch Changes

- Updated dependencies [c450995]
- Updated dependencies [5260afc]
  - @getmunin/db@5.45.0
  - @getmunin/types@5.45.0

## 5.44.0

### Minor Changes

- 80f946a: The support agent now knows which channel a conversation arrived on. Its system prompt gains a `[Channel]` block naming the channel and its id, placed after the channel-type descriptor. Until now an org with two chat widgets, one per website, gave the agent the same `channel-chat` descriptor for both and no way to tell the sites apart.

  The block also carries a per-channel descriptor when the `agent-runtime` KB space holds one. Its slug is `channel-` followed by the channel id with `_` replaced by `-`, so channel `cch_abc123` reads `channel-cch-abc123`. It adds to the channel-type descriptor rather than replacing it, so it only needs to say what is specific to that channel, such as which site the agent answers for. The runner reads it the first time one of that channel's conversations needs a reply, then follows edits, new documents and deletions as they happen. Unlike the seeded prompts, these per-channel documents can be deleted. `GET /v1/conversations/:id` returns the channel's `channelName`. `skill://conv/serve-multiple-sites` walks through the setup.

### Patch Changes

- 73edcf9: Agent replies written in HTML no longer reach customers as literal tags. Some models answer with `<ul>`, `<li>`, `<strong>` or `<p>` even when asked for Markdown, and every channel escapes raw HTML on purpose, so an approved draft arrived in the customer's inbox or chat widget as visible markup. The agent runtime now converts the HTML models commonly produce (paragraphs, line breaks, ordered and unordered lists including nested ones, bold, italics, headings, links and inline code) into Markdown before a reply is drafted, translated, audited or sent. Text without those tags is left untouched, as is anything inside code spans or fenced code blocks. Links keep only `http`, `https`, `mailto` and `tel` targets, and tags outside that set stay as they are for the channel renderer to escape.

  The default email channel descriptor no longer says the reply "is rendered as HTML", which smaller models read as an invitation to write HTML. It now asks for Markdown and explicitly rules out HTML tags, and the chat descriptor gains the same rule. Organizations keep the descriptor seeded when they were created, so existing ones only pick this up by editing `channel-email` and `channel-chat` in their `agent-runtime` space.

  The read-only draft preview in the inbox now renders Markdown the same way the sent message does, instead of showing the source with its asterisks and list markers.

- Updated dependencies [80f946a]
  - @getmunin/db@5.44.0
  - @getmunin/types@5.44.0

## 5.43.0

### Patch Changes

- Updated dependencies [f336f40]
  - @getmunin/types@5.43.0
  - @getmunin/db@5.43.0

## 5.42.0

### Patch Changes

- @getmunin/db@5.42.0
  - @getmunin/types@5.42.0

## 5.41.0

### Patch Changes

- Updated dependencies [a58e120]
  - @getmunin/db@5.41.0
  - @getmunin/types@5.41.0

## 5.40.0

### Patch Changes

- @getmunin/db@5.40.0
  - @getmunin/types@5.40.0

## 5.39.2

### Patch Changes

- Updated dependencies [481a40e]
  - @getmunin/types@5.39.2
  - @getmunin/db@5.39.2

## 5.39.1

### Patch Changes

- @getmunin/db@5.39.1
  - @getmunin/types@5.39.1

## 5.39.0

### Patch Changes

- Updated dependencies [f5b61a1]
  - @getmunin/types@5.39.0
  - @getmunin/db@5.39.0

## 5.38.1

### Patch Changes

- @getmunin/db@5.38.1
  - @getmunin/types@5.38.1

## 5.38.0

### Patch Changes

- Updated dependencies [55e57fe]
  - @getmunin/types@5.38.0
  - @getmunin/db@5.38.0

## 5.37.0

### Patch Changes

- f01b611: An admin API key now acts with its creator's current org role instead of passing every role gate. A `*` key minted by an admin can do admin work but no longer gets through owner-only routes (removing members, revoking invitations). If the creator is demoted, the key loses those rights on its next request. Keys with no recorded creator, such as ones seeded straight into the database, are treated as admin and never as owner.

  An admin key also stops working as soon as its creator stops being a member of the key's org. Removing a member revokes the admin keys they created in that org, so inviting them back doesn't bring old keys back to life. When account deletion is enabled, deleting an account revokes that user's admin keys in every org before the deployment's own `beforeDelete` hook runs. Widget and tracker keys are not affected.

- 09d81c8: Clear every `pnpm audit` advisory. undici moves to 7.29.1 (TLS validation bypass in `BalancedPool`, WebSocket crash paths, shared-cache cookie disclosure) and nodemailer to 10.0.13 (quadratic backtracking in the address parser, cross-transport TLS server-name reuse, recipient-array stack exhaustion), with mailparser raised to 3.9.32 so inbound parsing and outbound sending share one nodemailer. nodemailer 10 ships its own type declarations, so `@types/nodemailer` is dropped. multer is lifted to 2.4.0 for the aborted-upload disk-write DoS; the remaining advisories were build- and dev-tree only and are pinned through overrides.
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

- Updated dependencies [11d73ca]
- Updated dependencies [f4f514e]
- Updated dependencies [88301e6]
- Updated dependencies [4c333bc]
- Updated dependencies [6fbbe6f]
  - @getmunin/types@5.37.0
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

- @getmunin/db@5.36.0
  - @getmunin/types@5.36.0

## 5.35.0

### Patch Changes

- @getmunin/db@5.35.0
  - @getmunin/types@5.35.0

## 5.34.0

### Patch Changes

- Updated dependencies [f94f4e2]
  - @getmunin/db@5.34.0
  - @getmunin/types@5.34.0

## 5.33.0

### Patch Changes

- Updated dependencies [d8a22c3]
  - @getmunin/db@5.33.0
  - @getmunin/types@5.33.0

## 5.32.0

### Patch Changes

- @getmunin/db@5.32.0
  - @getmunin/types@5.32.0

## 5.31.0

### Patch Changes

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

- Updated dependencies [4bab452]
- Updated dependencies [dc54f0a]
  - @getmunin/types@5.31.0
  - @getmunin/db@5.31.0

## 5.30.1

### Patch Changes

- @getmunin/db@5.30.1
  - @getmunin/types@5.30.1

## 5.30.0

### Patch Changes

- Updated dependencies [fa3e72e]
  - @getmunin/types@5.30.0
  - @getmunin/db@5.30.0

## 5.29.0

### Patch Changes

- @getmunin/db@5.29.0
  - @getmunin/types@5.29.0

## 5.28.0

### Minor Changes

- 533d563: Add national-ID detectors for Norwegian fødselsnummer, Swedish personnummer and Danish CPR.

  Pure detection and redaction helpers, no callers yet. Each detector reports a confidence level rather than a bare boolean, because the three identifiers are not equally verifiable: Norway has two mod-11 check digits over a date, Sweden has one Luhn digit, and Denmark abandoned its modulus-11 check in 2007 when the per-day number pool ran out — so a bare Danish ten-digit run is date-shaped and nothing more. Callers pick a floor with `minConfidence`; the default of `high` keeps the separator-less Swedish and Danish forms out.

  Precision is the whole point, so the detectors are built around what they must _not_ match: Norwegian kontonummer share the second check digit's mod-11 weights, and Swedish organisationsnummer are ten Luhn digits. Requiring both Norwegian check digits, a parseable date, and at most one separator excludes the first; requiring a real month excludes the second.

  Removal markers are written in the language of the identifier's own country, not the reader's locale — the body they land in is quoted back to the customer on reply, and it is one stable string for agents and exports either way.

### Patch Changes

- Updated dependencies [a3881ba]
- Updated dependencies [88588e0]
- Updated dependencies [d948367]
- Updated dependencies [9d68e6d]
- Updated dependencies [bfc4369]
- Updated dependencies [b313935]
- Updated dependencies [bfc4369]
- Updated dependencies [011af1a]
- Updated dependencies [3c732fe]
- Updated dependencies [5104064]
- Updated dependencies [9ef22f0]
  - @getmunin/db@5.28.0
  - @getmunin/types@5.28.0

## 5.27.0

### Patch Changes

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

- Updated dependencies [7572eb4]
- Updated dependencies [8c49080]
  - @getmunin/types@5.26.0
  - @getmunin/db@5.26.0

## 5.25.1

### Patch Changes

- Updated dependencies [2bd3138]
  - @getmunin/db@5.25.1
  - @getmunin/types@5.25.1

## 5.25.0

### Patch Changes

- Updated dependencies [c88c894]
- Updated dependencies [b3339ed]
  - @getmunin/db@5.25.0
  - @getmunin/types@5.25.0

## 5.24.1

### Patch Changes

- Updated dependencies [7db0272]
  - @getmunin/db@5.24.1
  - @getmunin/types@5.24.1

## 5.24.0

### Patch Changes

- Updated dependencies [eed5055]
- Updated dependencies [91179f9]
  - @getmunin/db@5.24.0
  - @getmunin/types@5.24.0

## 5.23.3

### Patch Changes

- 96d2ca2: First-run onboarding now shows the MCP endpoint the running server reports, instead of the one baked into the client bundle at build time.

  `NEXT_PUBLIC_MCP_URL` is read inside `'use client'` components, so its value is inlined when the Next app is compiled — not when the container starts. A deployment that sets the variable only as a runtime container env var (which is how the cloud stack passes it) therefore shipped the local fallback, and every operator opening a fresh dashboard in production was told to point their agent at `http://localhost:3001/mcp`.

  `/v1/overview/setup` now carries `mcpUrl` (the backend's own `mcpResourceBase()`, resolved per request), the setup snapshot threads it through to `SetupSnapshot.mcpUrl`, and the first-run overview and review scenes prefer it, falling back to the build-time constant only when the endpoint could not be read.

- Updated dependencies [9419210]
  - @getmunin/db@5.23.3
  - @getmunin/types@5.23.3

## 5.23.2

### Patch Changes

- Updated dependencies [f24b8a4]
  - @getmunin/db@5.23.2
  - @getmunin/types@5.23.2

## 5.23.1

### Patch Changes

- Updated dependencies [7def0de]
  - @getmunin/db@5.23.1
  - @getmunin/types@5.23.1

## 5.23.0

### Patch Changes

- @getmunin/db@5.23.0
  - @getmunin/types@5.23.0

## 5.22.0

### Patch Changes

- @getmunin/db@5.22.0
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

### Patch Changes

- Updated dependencies [b787e96]
- Updated dependencies [25857bf]
  - @getmunin/types@5.21.0
  - @getmunin/db@5.21.0

## 5.20.0

### Patch Changes

- @getmunin/db@5.20.0
  - @getmunin/types@5.20.0

## 5.19.0

### Patch Changes

- @getmunin/db@5.19.0
  - @getmunin/types@5.19.0

## 5.18.0

### Patch Changes

- @getmunin/db@5.18.0
  - @getmunin/types@5.18.0

## 5.17.0

### Patch Changes

- @getmunin/db@5.17.0
  - @getmunin/types@5.17.0

## 5.16.0

### Patch Changes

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

- Updated dependencies [1378212]
- Updated dependencies [d443f42]
- Updated dependencies [356885c]
- Updated dependencies [f781f5f]
- Updated dependencies [f781f5f]
  - @getmunin/db@5.16.0
  - @getmunin/types@5.16.0

## 5.15.0

### Patch Changes

- 3252cd1: Bump Next.js to 16.3.4 and other dependencies to their latest compatible minor/patch versions.
- Updated dependencies [3252cd1]
  - @getmunin/db@5.15.0
  - @getmunin/types@5.15.0

## 5.14.0

### Minor Changes

- 701413c: Scope a dashboard session's organization per request instead of per account

  The active organization was a single account-wide flag (`org_members.is_default`) that every `/v1/*` request re-read, while the dashboard read the organization name once at page load and cached it. Switching organizations in one tab therefore changed what every other open tab was served, without changing what those tabs displayed — a stale label sitting on top of another organization's data. The same applied to a second browser or device, so no tab-local mechanism could have fixed it.

  Session credentials now accept a requested organization. `CredentialResolver.resolveSessionToken` takes an optional organization id, checks it against the caller's memberships, and refuses with `OrgAccessDeniedError` when it isn't one — it never quietly serves a different organization instead. The control-plane guard reads that id from an `x-munin-org` request header on the session-cookie path only, so API keys and OAuth tokens stay bound to the organization they were issued for, and it maps the refusal to a `403` carrying `code: org_access_denied`. Every authenticated response now echoes the organization that served it in an `x-munin-org` response header (exposed through CORS), and the realtime websocket takes the same id as an `orgId` connect parameter.

  On the client, the dashboard keeps its organization in `sessionStorage`, which is per-tab: a tab pins itself to whichever organization served its first response and stays there, so `is_default` now only decides where a _new_ tab starts. `api()` sends the pin, adopts the served organization when it has none, and — if the pin is refused, which is what a user switching accounts in the same tab looks like — drops it and retries once, so recovery is invisible rather than a wall of errors.

  This is the transport half of the fix. Until the organization also appears in the dashboard URL, server-rendered layouts still read `is_default`, so a tab pinned elsewhere can briefly render the account-wide organization name before the client corrects it.

### Patch Changes

- Updated dependencies [a5acd6c]
- Updated dependencies [80d6f34]
- Updated dependencies [701413c]
  - @getmunin/types@5.14.0
  - @getmunin/db@5.14.0

## 5.13.1

### Patch Changes

- Updated dependencies [447b2b8]
  - @getmunin/db@5.13.1
  - @getmunin/types@5.13.1

## 5.13.0

### Minor Changes

- a990278: A KB document's canonical URL is now a field, `sourceUrl`, instead of a tag only the website importer could read.

  The importer recorded where a page came from as a `source-url:<url>` tag — a convention private to `web-import.handler.ts`. Nothing else could use it: `kb_search` returns no tags at all, so an agent that wanted to link a customer to the page behind an answer had to fetch each cited document separately, and prefix-parsing a jsonb array is not a contract worth teaching a model. `kb_search`, `kb_get_document`, `kb_get_document_by_slug`, `kb_list_documents`, `kb_export` and `kb_import` now all carry `sourceUrl`, and `kb_create_document` / `kb_update_document` accept it — validated as an absolute http(s) URL, capped at 2048 characters. On update, omitting it keeps the current value and `null` clears it. It is provenance rather than content, so it is not versioned: `kb_restore_version` leaves it alone.

  This generalises past website import. A hand-written document can now point at the canonical help-centre page it mirrors, which the tag convention could not express because nothing but the importer read tags.

  The website importer writes the field and stops writing the tag. `candidateUrls` — the re-crawl and prune path — reads the field first and falls back to the tag, so documents imported before this keep revalidating correctly whether or not the backfill has run. Migration `0081_kb_document_source_url` adds the column and lifts existing tags into it (under `app.bypass_rls`, since `kb_documents` is FORCE RLS and the app role is not a superuser). The tag itself is left in place; the next re-import rewrites tags without it.

  The seeded system prompt now tells the agent to link to `sourceUrl` when a document it used has one, and never to assemble a URL itself. Orgs created before this keep the prompt they were seeded with — patch `agent-runtime/system-prompt` per org to pick up the new wording.

### Patch Changes

- Updated dependencies [a990278]
  - @getmunin/db@5.13.0
  - @getmunin/types@5.13.0

## 5.12.0

### Patch Changes

- Updated dependencies [1836666]
  - @getmunin/db@5.12.0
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

- Updated dependencies [2169915]
- Updated dependencies [9991922]
- Updated dependencies [8ebf92a]
  - @getmunin/db@5.11.0
  - @getmunin/types@5.11.0

## 5.10.0

### Minor Changes

- 3136f2b: KB curation now triggers on what a human changed in an agent draft, not on the fact that they sent it.

  In `draft_only` mode the runtime hands over on every turn, so every approved reply resolved a handover and queued a curation pass. The draft had been assembled from the KB by `kb_search`, so the pass kept proposing documents built out of information the KB had just supplied — a near-duplicate of whatever document fed the draft.

  Sending a draft from the dashboard now passes `fromDraftId`. The backend looks that draft up, compares the two bodies itself (whitespace-normalised, so a reflow is not an edit) and stamps `metadata.approvedDraft` — `{ draftMessageId, draftBody, edited, retrievedDocumentIds }` — on the sent message. An unedited approved draft queues no pass at all: it is positive evidence the KB already covered the question. An edited one queues a pass in delta mode, pointed at the draft and the sent message so it curates the change rather than the reply. A human answering without going through a draft is unchanged, and still curates as a gap.

  The draft the human sent is retired to `metadata.kind: 'draft_reply_sent'` with a link to the message it became, instead of being deleted by the next draft — so the before/after pair survives in the thread. The runtime also records which KB documents it retrieved while drafting (`kb_search` hits, capped at 8), which is what lets a later edit be traced back to the document that carried the wrong fact.

  `skill://kb/review-content` gained a delta mode with a classification table: formatting, tone and personalisation edits file nothing; a changed fact, an added caveat or a withdrawn claim file one candidate covering the change alone.

### Patch Changes

- b8690cb: Classify and name API-key callers in the activity feed from the key itself. `actorKind` was guessed from the actor id's prefix, which mapped every `akey_*` caller to `widget` — so admin service keys were reported as widgets on `GET /v1/activity`, and they carried no `actorLabel` at all, leaving the feed to show a truncated raw id. Actor resolution now reads `api_keys`, labels the row with the key's name, and derives the kind from its type (`widget` / `track` → `widget`, everything else → `agent`).

  Drop the dead prefix branches from the same classifier. `usr_` never matched a BetterAuth-created user (those ids resolve through the `users` lookup first anyway) and `agt_` existed only in test fixtures.

  Give the synthetic actors a kind instead of reporting them as `unknown`: the in-process agent runtime (`agent-host:<org>`, `agent-host:<org>:<end user>`) is an `agent`, and the scheduler and read-tracker actors are `system`. The classifier now lives in `@getmunin/types` as `actorKindFromId`, alongside named constants for each synthetic actor id, so the server and the dashboard's realtime fallback cannot drift apart and the code that mints these ids shares the string with the code that reads it. `GET /v1/activity` had no test of its own; it now covers both key kinds, a BetterAuth user id, the runtime actors, the system actors, and an unplaceable id.

- Updated dependencies [3136f2b]
- Updated dependencies [3136f2b]
- Updated dependencies [12d3b36]
- Updated dependencies [b8690cb]
  - @getmunin/types@5.10.0
  - @getmunin/db@5.10.0

## 5.9.0

### Minor Changes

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

- Updated dependencies [2e00517]
- Updated dependencies [974470b]
  - @getmunin/db@5.9.0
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

- Updated dependencies [2c7e3fd]
  - @getmunin/db@5.8.0
  - @getmunin/types@5.8.0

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
- Updated dependencies [233842d]
  - @getmunin/db@5.7.0
  - @getmunin/types@5.7.0

## 5.6.0

### Patch Changes

- @getmunin/db@5.6.0
- @getmunin/types@5.6.0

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

- @getmunin/db@5.5.0
- @getmunin/types@5.5.0

## 5.4.0

### Minor Changes

- e05b1f4: Accept a registered MCP surface as a token audience, and report which resource a JWT was actually issued for.

  Registering a surface made the authorization server issue tokens for `<origin><surface path>`, but nothing downstream would accept one. `acceptedJwtAudiences()` builds a fixed set from `NEXT_PUBLIC_MCP_URL` — the canonical URL, its trailing-slash variant, and the bare origin — so a JWT whose `aud` names a surface failed audience validation and `resolveOauthJwt` returned null. The request came back `401 invalid or expired credential` on the surface's own endpoint, with a `WWW-Authenticate` challenge pointing at metadata the client had already followed correctly. In other words: the moment a host registered a surface, every newly issued token for it was dead on arrival, while tokens issued before the surface existed kept working — a failure that appears only after a deploy, only for new connections, and looks like a credential problem rather than a configuration one.

  Registered surface paths now live in a small module registry in `@getmunin/core` (`registerMcpResourcePaths`, called by `McpSurfacesModule.forRoot` and by `AuthGuard` when surfaces are injected directly, so either wiring path is enough). Paths rather than URLs, resolved against the MCP origin on read, so the accepted set follows `NEXT_PUBLIC_MCP_URL` at call time instead of freezing whatever it was during module construction.

  `acceptedJwtAudiences()` unions those resources in, and `resolveOauthJwt` now reports `audience` as the resource the matched `aud` denotes rather than unconditionally the base: a surface audience is reported as itself, and every other accepted shape (bare origin, trailing slash, canonical) still folds onto the base resource exactly as before. That is what makes `AuthGuard`'s per-surface audience check real for JWT credentials — until now the guard compared against a value the resolver hardcoded, so a surface-scoped token was indistinguishable from a base one.

  Opaque OAuth access tokens are unchanged: `oauth_access_token` records no resource, so they continue to report the base audience, which the guard accepts on surface paths. Per-surface isolation therefore applies to JWT credentials only, and this is deliberate rather than an oversight — narrowing opaque tokens would need a schema column and a migration.

### Patch Changes

- @getmunin/db@5.4.0
- @getmunin/types@5.4.0

## 5.3.0

### Patch Changes

- @getmunin/db@5.3.0
- @getmunin/types@5.3.0

## 5.2.2

### Patch Changes

- @getmunin/db@5.2.2
- @getmunin/types@5.2.2

## 5.2.1

### Patch Changes

- @getmunin/db@5.2.1
- @getmunin/types@5.2.1

## 5.2.0

### Minor Changes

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

### Patch Changes

- @getmunin/db@5.2.0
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
  - @getmunin/db@5.1.0

## 5.0.2

### Patch Changes

- @getmunin/db@5.0.2
- @getmunin/types@5.0.2

## 5.0.1

### Patch Changes

- @getmunin/db@5.0.1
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
- Updated dependencies [39613c3]
  - @getmunin/types@5.0.0
  - @getmunin/db@5.0.0

## 4.81.0

### Patch Changes

- Updated dependencies [42abe67]
  - @getmunin/db@4.81.0
  - @getmunin/types@4.81.0

## 4.80.1

### Patch Changes

- 0250c9c: Close two CodeQL high-severity findings on paths that take remote input.

  `InvitationsService.create` validated the invitee address with a hand-rolled `/^[^@\s]+@[^@\s]+\.[^@\s]+$/`. Because `.` is itself a member of `[^@\s]`, the group on either side of `\.` is ambiguous and the pattern can be driven into polynomial backtracking. It now runs the same `z.string().email()` the `POST /v1/orgs/me/invitations` DTO already applies, so the service agrees with its own controller instead of re-deriving a weaker rule.

  `contentHash` looped to `input.length` over freshly concatenated remote content with no ceiling. HTTP bodies are already capped by the default 100kb parser limit, but the scraper and import paths do not go through it, so the loop was bounded only by whatever a document happened to contain. It now rejects input above 5,000,000 characters — roughly fifty times the HTTP limit and far above any real document — rather than hashing an unbounded string on the event loop.

  Digests are unchanged: the guard is a pre-check and does not touch the mixing loop or the `\x01` title/body separator, and `chunker.test.ts` now pins three known digests (including one with surrogate pairs) so a future edit cannot silently change them. That matters because `content_hash` is persisted and compared to decide whether to re-embed — altering the function would invalidate every stored hash and force a full re-embed of the KB and CMS.
  - @getmunin/db@4.80.1
  - @getmunin/types@4.80.1

## 4.80.0

### Patch Changes

- Updated dependencies [556e620]
  - @getmunin/db@4.80.0
  - @getmunin/types@4.80.0

## 4.79.0

### Patch Changes

- a699168: Tell MCP agents the real API host, not the MCP host. The connect-time server instructions and the `{{API_URL}}` substitution in skill bodies both derived the "API base URL" from `NEXT_PUBLIC_MCP_URL`'s origin, so any deployment that splits the API and MCP onto separate subdomains handed agents the wrong host. Coding agents following `skill://playbooks/frontend-integration` then baked it into customer frontends as `NEXT_PUBLIC_API_URL` / `VITE_API_URL`. It worked only because both hostnames happen to route to the same backend today; anything that splits them (a separate service, per-host WAF or rate-limit rules, a route narrowed to `/mcp`) would break shipped customer pages, and the same page already mixed hosts — the dashboard embed snippet and the CMS delivery API's own `_tracking` block resolve the API host via `MUNIN_API_URL`.

  Both call sites now use `readApiBaseUrl()`, the resolver every other self-referencing URL already goes through, and the instructions state the API base URL and the MCP endpoint URL as two separate facts instead of claiming one origin serves both. `readApiBaseUrl()` gained a fallback to `NEXT_PUBLIC_MCP_URL`'s origin ahead of `http://localhost:3001`, so single-host and tunnel setups that never set `MUNIN_API_URL` keep resolving to a reachable host.

  Two related fixes: the Slack bridge built avatar image URLs (`/v1/slack/avatars/*.png`, fetched by Slack) off the MCP origin, and the in-process agent runner never passed an API base URL at all, so its skills reached the model with a literal, unsubstituted `{{API_URL}}`.

  Skills and playbooks stopped naming deployments. Hosts and hosting tiers are per-deployment facts an agent cannot verify from inside a tenant, so they no longer appear in skill bodies: `skill://playbooks/frontend-integration` describes allowlist behavior by the env var that controls it rather than by tier, `skill://slack/connect-slack` keys its prerequisite step off `slack_get_status.appConfigured` and gets the manifest URLs substituted from `{{API_URL}}` instead of asking the agent to hand-replace a placeholder, `skill://playbooks/data-migration` is retitled "Data migration (server ⇄ server)" (slug unchanged), and the analytics and outreach skills use `example.com` in sample arguments.

- Updated dependencies [ef55960]
- Updated dependencies [068fb46]
  - @getmunin/db@4.79.0
  - @getmunin/types@4.79.0

## 4.78.0

### Patch Changes

- cfa0241: Withhold the agent reply when the audit pass marks a conversation as spam, and stop the assistant redirecting senders off-channel.

  The audit pass runs after generation but before delivery, so a `mark_spam` verdict flipped the conversation to `spam` and then posted the generated reply anyway — a cold pitch got both a spam label and a polite answer. The verdict now gates delivery: on spam the reply is withheld and parked as a `draft_reply` instead, so a misclassified customer is one click from recovery rather than a silently dropped thread. `shouldRespond` already skips non-open conversations, so later turns stay silent too.

  Parking needs a way to author a draft without requesting a handover, so `conv.setDraftReply` and `POST /v1/conversations/:id/draft-reply` are new; the endpoint replaces any existing draft rather than stacking, and pre-checks the conversation so an unknown id is a 404 rather than a poisoned transaction.

  The seed system prompt scoped its no-redirect rule to handovers only, so it never bound on a reply that wasn't one. That rule is now unconditional, adds "never name a contact address the sender already wrote to" (inbound mail has by definition already reached the right inbox), and tells the assistant to decline pitches briefly without routing anyone anywhere. Existing orgs keep the prompt they already have in KB — the seed only applies to orgs that don't have the document yet.

- 6dd772d: fix(deps): clear the eight actionable Dependabot advisories

  Three packages moved, closing eight open alerts. Two were stale-lockfile cases where the declared range already permitted the fix; the third needed a manifest edit to take effect.

  - **`undici` 7.28.0 → 7.29.0** closes five advisories at once, since 7.29.0 is a security release: GHSA-4cwx-7wf7-3272 (high, CVSS 7.4 — cross-user information disclosure and parse-time crash via degenerate `private` cache directives), GHSA-jr45-8vmc-qm54 (cross-user disclosure via whitespace around `=` in `Cache-Control` directives), GHSA-8xcm-r25x-g524 (downstream response desynchronization via the retry interceptor), GHSA-m8rv-5g2x-5cg5 (CRLF injection via a blob-like body's `type` property) and GHSA-v3r7-h72x-cjcm (cookie attribute injection via unsanitized `setCookie` fields). A direct dependency of `@getmunin/core`, where it backs `safe-fetch.ts`, so this is the one bump on a code path we own rather than a transitive refresh. `packages/core/package.json` now declares `^7.29.0` so the patched floor is recorded rather than merely resolved.
  - **`ip-address` 10.2.0 → 10.4.0** (GHSA-4xrf-jv44-h6hh and GHSA-22jq-vg5j-6vgg, both medium — a CIDR suffix suppressing special-use classification, and misclassified IPv4-mapped/NAT64 IPv6 addresses, each able to bypass SSRF and trust-boundary checks). Transitive via `express-rate-limit` and `socks`; it is not the library behind our own SSRF guard, which does its own classification, so the exposure was rate-limit keying rather than outbound request filtering. The override moves to `^10.2.2` to pin the patched floor.
  - **`brace-expansion` 2.1.2 → 2.1.4** (GHSA-mh99-v99m-4gvg, high, CVSS 7.5 — unbounded expansion length causing an OOM process crash).

  The `brace-expansion` override is why this needed a manifest change rather than a lockfile refresh. The existing `brace-expansion@>=2.0.0 <2.1.2` key was added for an earlier advisory and had done its job — the installed 2.1.2 no longer matched its own selector, so `pnpm` had nothing to re-resolve, while the new advisory covers everything below 2.1.3. An override keyed to a range the tree has already climbed out of is inert, and silently so. The key is now `>=2.0.0 <2.1.3` → `^2.1.3`. The sibling `<1.1.16` and `>=5.0.0 <5.0.8` overrides sit outside the advisory range and are untouched.

  Two remaining alerts are deliberately left open, neither exploitable here:

  - **`@hono/node-server` 1.19.14** (GHSA-frvp-7c67-39w9, medium) is transitive via `@modelcontextprotocol/node@2.0.0`, which pins `^1.19.9`; the fix is a 2.x major, so forcing it would push the MCP SDK outside its declared range. The bug is path traversal in `serve-static` on Windows via an encoded backslash — we do not use that middleware and do not deploy on Windows. It clears when the SDK bumps.
  - **`@better-auth/oauth-provider` 1.6.23** (GHSA-p2fr-6hmx-4528, medium) has no stable fix: the advisory states the 1.6.x line is not patched, and the fix lands only in `1.7.0-beta.4`+ as a breaking change requiring a schema migration. The advisory's escalation needs resource servers that make authorization decisions on a client-chosen `aud`. Ours do the opposite: `oauth-jwt.ts` rejects a token whose `aud` is outside the accepted set (so an absent `aud` is a 401) and then stamps the resolved credential's audience to the constant `oauthMcpResourceAudience()` instead of copying the claim, and `ControlPlaneGuard` refuses any OAuth bearer token on `/v1/*` outright. An OAuth token therefore only ever reaches `/mcp`, carrying the scopes the grant actually granted, whatever resource it asked for — there is no second privilege level for a swapped audience to reach. What remains is the spec-compliance gap (the resource is not bound to the grant), which starts to matter only if a second resource server with different privileges is added.

- Updated dependencies [fdf6734]
- Updated dependencies [59634b2]
- Updated dependencies [992f78a]
- Updated dependencies [5802b45]
- Updated dependencies [180727a]
  - @getmunin/db@4.78.0
  - @getmunin/types@4.78.0

## 4.77.0

### Patch Changes

- Updated dependencies [cfa7b4f]
  - @getmunin/types@4.77.0
  - @getmunin/db@4.77.0

## 4.76.0

### Patch Changes

- Updated dependencies [1461e0e]
  - @getmunin/types@4.76.0
  - @getmunin/db@4.76.0

## 4.75.0

### Patch Changes

- Updated dependencies [c5a05c5]
- Updated dependencies [c5a05c5]
  - @getmunin/types@4.75.0
  - @getmunin/db@4.75.0

## 4.74.0

### Patch Changes

- 5128795: Fix the bot user-agent filter missing every crawler whose name ends in "bot".

  `BOT_UA` was `/\b(bot|crawler|spider|…)\b/i`. The leading `\b` requires a non-word character before the token, so `Googlebot/2.1`, `bingbot/2.0`, `GPTBot`, `ClaudeBot`, `Amazonbot`, `AhrefsBot`, `SemrushBot` and `Bytespider` all sailed through — i.e. the naming convention every real crawler uses. Only the separated forms (`compatible; bot`, `Slackbot-LinkExpanding`) were caught, and the full Googlebot UA matched by accident because it contains `/bot.html`.

  Dropping the leading boundary catches suffixed names while the trailing `\b` still rejects words that merely start with a token (`Botanical`). `looksLikeBot` strips known device brands that end in a bot token — currently Cubot phones — before testing, so real Android traffic isn't dropped; a crawler UA that also names such a device is still flagged.

  Affects `/v1/a/t`, `/v1/a/v`, `/v1/a/s` and the email-open pixel. Expect page-view and email-open counts to drop where crawlers and link-preview prefetch were previously being counted as readers. Agents with no matching token at all (`facebookexternalhit`, `WhatsApp`, `meta-externalagent`) are still counted; catching those needs a vendor name list, which this does not add.

- Updated dependencies [cad7227]
  - @getmunin/db@4.74.0
  - @getmunin/types@4.74.0

## 4.73.0

### Patch Changes

- Updated dependencies [0ac33df]
  - @getmunin/types@4.73.0
  - @getmunin/db@4.73.0

## 4.72.0

### Patch Changes

- @getmunin/db@4.72.0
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

- Updated dependencies [426a66e]
- Updated dependencies [5b49ac1]
  - @getmunin/db@4.71.0
  - @getmunin/types@4.71.0

## 4.70.1

### Patch Changes

- @getmunin/db@4.70.1
- @getmunin/types@4.70.1

## 4.70.0

### Patch Changes

- Updated dependencies [e123820]
  - @getmunin/types@4.70.0
  - @getmunin/db@4.70.0

## 4.69.3

### Patch Changes

- @getmunin/db@4.69.3
- @getmunin/types@4.69.3

## 4.69.2

### Patch Changes

- @getmunin/db@4.69.2
- @getmunin/types@4.69.2

## 4.69.1

### Patch Changes

- @getmunin/db@4.69.1
- @getmunin/types@4.69.1

## 4.69.0

### Minor Changes

- 7078b30: CMS draft preview links: drafts can now be viewed rendered by the customer frontend before publishing. `cms_get_preview_link` (and `POST /v1/cms/drafts/:id/preview-link`, plus a Preview action in the inbox drawer) mints a signed, entry-scoped token valid for 1 hour; the public delivery API's single-entry route accepts it as `?preview=<token>` and returns the entry regardless of status with `Cache-Control: no-store` and a `status` field. Reference expansion under preview includes draft-status referenced entries so the previewed page is truthful. Collections can carry a `settings.previewUrl` template (`{token}`, `{slug}`, `{locale}`, `{collection}` placeholders) pointing at the frontend's draft-mode endpoint; the full frontend contract is documented in the new `skill://cms/preview-entry`. List and search delivery routes never accept preview tokens.

### Patch Changes

- Updated dependencies [18dc6a6]
- Updated dependencies [6f31549]
  - @getmunin/types@4.69.0
  - @getmunin/db@4.69.0

## 4.68.0

### Minor Changes

- a66d454: Integration foundations: `EventSink` contract on `WebhookDispatcher` for transactional event fan-out to integration bridges, and the Integrations settings hub page that operator bridges and connectors slot into.

### Patch Changes

- Updated dependencies [1482bbe]
- Updated dependencies [8da0e90]
- Updated dependencies [491186c]
- Updated dependencies [cdff1ad]
- Updated dependencies [8037e74]
  - @getmunin/db@4.68.0
  - @getmunin/types@4.68.0

## 4.67.2

### Patch Changes

- @getmunin/db@4.67.2
- @getmunin/types@4.67.2

## 4.67.1

### Patch Changes

- @getmunin/db@4.67.1
- @getmunin/types@4.67.1

## 4.67.0

### Minor Changes

- eead33b: Security hardening from a follow-up audit.

  - **Widget session credential moved out of the URL (BREAKING):** the widget read endpoints (`GET /v1/widget/messages`, `GET /v1/widget/conversations`, `GET /v1/widget/voice/available`) no longer accept the session credential in the query string. `sessionId`, `sessionIds`, `verifiedExternalId`, and `userHash` must now be sent as the `x-munin-session-id`, `x-munin-session-ids`, `x-munin-verified-external-id`, and `x-munin-user-hash` request headers. This keeps the session token — which grants read/write on a visitor's conversation — out of server, proxy, and CDN access logs. The bundled chat widget is updated; any custom integration that called these GET endpoints must move the fields from the query string to headers.
  - **Widget origin allowlist is required by default (BREAKING):** a widget channel with an empty `originAllowlist` now rejects all traffic, and creating one without an allowlist fails, unless `MUNIN_WIDGET_REQUIRE_ALLOWLIST` is explicitly set to `0`/`false`. Previously the allowlist was only enforced when the flag was opted in. Existing widget channels without an allowlist stop accepting requests until their origins are configured (or the flag is disabled). This inverts the default to fail-closed.
  - **OAuth `mcp:admin` scope is gated by org role (BREAKING):** OAuth access tokens (opaque and JWT) issued to users whose org membership role is not `owner` or `admin` no longer carry the `mcp:admin` scope or the admin MCP audience — they resolve to the self-service surface. Previously any member who consented to an `mcp:admin` scope grant reached every admin MCP tool. Admin API keys (`mn_admin_*`) are unaffected.
  - **Channel webhook endpoint hardened:** `POST /v1/conversations/channels/:channelId/webhook` is now rate-limited (per-IP, like the other public endpoints) and returns a uniform `401` for both unknown-channel and signature-verification failures to prevent channel-id enumeration. Note: an unknown channel now returns `401` instead of `404`.

### Patch Changes

- @getmunin/db@4.67.0
- @getmunin/types@4.67.0

## 4.66.1

### Patch Changes

- @getmunin/db@4.66.1
- @getmunin/types@4.66.1

## 4.66.0

### Patch Changes

- @getmunin/db@4.66.0
- @getmunin/types@4.66.0

## 4.65.0

### Patch Changes

- @getmunin/db@4.65.0
- @getmunin/types@4.65.0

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

- @getmunin/db@4.64.0
- @getmunin/types@4.64.0

## 4.63.1

### Patch Changes

- @getmunin/db@4.63.1
- @getmunin/types@4.63.1

## 4.63.0

### Patch Changes

- Updated dependencies [834138e]
  - @getmunin/db@4.63.0
  - @getmunin/types@4.63.0

## 4.62.1

### Patch Changes

- Updated dependencies [81e91ae]
  - @getmunin/db@4.62.1
  - @getmunin/types@4.62.1

## 4.62.0

### Patch Changes

- Updated dependencies [4d7d83a]
  - @getmunin/db@4.62.0
  - @getmunin/types@4.62.0

## 4.61.1

### Patch Changes

- @getmunin/db@4.61.1
- @getmunin/types@4.61.1

## 4.61.0

### Patch Changes

- Updated dependencies [86bf3d0]
  - @getmunin/db@4.61.0
  - @getmunin/types@4.61.0

## 4.60.0

### Patch Changes

- @getmunin/db@4.60.0
- @getmunin/types@4.60.0

## 4.59.2

### Patch Changes

- 39443cb: fix(oauth): retire the `mcp:self_service` OAuth scope

  `mcp:self_service` was advertised in the OAuth discovery metadata (`scopes_supported`), so MCP clients like Claude — which request the full advertised set — were granted it on connect, cluttering every agent's scope list. It was inert (an admin-eligible OAuth agent always resolves to the `admin` audience via `deriveMcpAudience`), and nothing server-side ever used it: the self-service audience is granted directly to server-minted delegated end-user tokens (`audiences: ['self_service']`), not through an OAuth scope.

  Removed `mcp:self_service` from `SUPPORTED_SCOPES` (so it's no longer advertised or accepted) and dropped its now-orphaned branch in `deriveAudiencesFromScopes`. Existing tokens keep the scope until they reconnect; behavior is unchanged either way.

- Updated dependencies [e5f7d98]
  - @getmunin/db@4.59.2
  - @getmunin/types@4.59.2

## 4.59.1

### Patch Changes

- b8c162b: feat(oauth): pin OAuth/MCP agent connections to an organization

  OAuth agents used to float to the user's current default org, resolved live on every request — so the flock listed an agent under whichever org happened to be default, switching the default silently retargeted live agents, and revoke was user-global.

  Connections are now pinned to a specific org at consent time via BetterAuth's `consentReferenceId`, which persists the org as `reference_id` on the refresh token and as an `org_id` claim on the issued JWT access token (carried forward on refresh). The credential resolvers read that pinned org and require the user to still be a member of it — removing someone from an org now kills their agents there. Tokens issued before this change fall back to the default org and are backfilled by a migration.

  As a result the flock is truthful per-org (lists only agents pinned to the calling org) and revoke is org-scoped (only revokes grants pinned to the caller's org, leaving the same user's other-org agents alone). Which org an agent binds to is the user's active org at consent time, set with the existing topbar org switcher.

- Updated dependencies [b8c162b]
  - @getmunin/db@4.59.1
  - @getmunin/types@4.59.1

## 4.59.0

### Patch Changes

- Updated dependencies [2e3b87a]
  - @getmunin/types@4.59.0
  - @getmunin/db@4.59.0

## 4.58.0

### Patch Changes

- Updated dependencies [3d91858]
  - @getmunin/types@4.58.0
  - @getmunin/db@4.58.0

## 4.57.1

### Patch Changes

- f23f7e3: Stop the self-service bot from mistaking a human teammate's reply for a customer question.

  When a human teammate replied in a conversation, their message was fed to the model as a `user` turn with only a weak `[human teammate]` text prefix — the same role as the end-user — so the model couldn't reliably tell its own colleague from the customer. It would answer a teammate's question to the customer as if it had been asked of the bot. A teammate's message now maps to the `staff` author type in `toRuntimeHistory` and renders as an assistant-side colleague (`role: 'assistant'`, `name: 'teammate'`) in `historyToChatMessage`, and the default system prompt now explains that teammate messages are on the bot's side and never questions for it to answer.
  - @getmunin/db@4.57.1
  - @getmunin/types@4.57.1

## 4.57.0

### Patch Changes

- @getmunin/db@4.57.0
- @getmunin/types@4.57.0

## 4.56.1

### Patch Changes

- @getmunin/db@4.56.1
- @getmunin/types@4.56.1

## 4.56.0

### Patch Changes

- @getmunin/db@4.56.0
- @getmunin/types@4.56.0

## 4.55.0

### Patch Changes

- @getmunin/db@4.55.0
- @getmunin/types@4.55.0

## 4.54.0

### Patch Changes

- @getmunin/db@4.54.0
- @getmunin/types@4.54.0

## 4.53.0

### Patch Changes

- Updated dependencies [95f2983]
- Updated dependencies [82fef68]
  - @getmunin/types@4.53.0
  - @getmunin/db@4.53.0

## 4.52.1

### Patch Changes

- @getmunin/db@4.52.1
- @getmunin/types@4.52.1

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

- @getmunin/db@4.52.0
- @getmunin/types@4.52.0

## 4.51.4

### Patch Changes

- @getmunin/db@4.51.4
- @getmunin/types@4.51.4

## 4.51.3

### Patch Changes

- 5018e2b: feat(prompts): add handover policy to the seeded self-service system prompt

  The default system prompt that new workspaces are seeded with now tells the self-service agent, when it flags a conversation for a human, to let the end-user know a teammate will follow up in the same conversation — and not to redirect them to email/phone/in-person or volunteer the business's contact details unless explicitly asked. This keeps the lead in the thread the human is about to pick up instead of routing it off-channel.

- Updated dependencies [139d00e]
  - @getmunin/types@4.51.3
  - @getmunin/db@4.51.3

## 4.51.2

### Patch Changes

- @getmunin/db@4.51.2
- @getmunin/types@4.51.2

## 4.51.1

### Patch Changes

- @getmunin/db@4.51.1
- @getmunin/types@4.51.1

## 4.51.0

### Patch Changes

- @getmunin/db@4.51.0
- @getmunin/types@4.51.0

## 4.50.1

### Patch Changes

- d612e6a: Patch security-vulnerable dependencies. Bump nodemailer to ^8.0.9 (CRLF header injection, OAuth2 TLS certificate validation) and ws to ^8.21.0 (memory-exhaustion DoS), and force patched transitive versions of hono, form-data, multer, @opentelemetry/core, and @babel/core via pnpm overrides.
  - @getmunin/db@4.50.1
  - @getmunin/types@4.50.1

## 4.50.0

### Patch Changes

- Updated dependencies [3f034de]
  - @getmunin/types@4.50.0
  - @getmunin/db@4.50.0

## 4.49.0

### Patch Changes

- f13f5c5: Flush MCP responses only after the request's tenant transaction commits.

  `TenancyInterceptor` wraps each authenticated request in a transaction, but the MCP controller's `transport.handleRequest` writes the JSON-RPC response to the socket from inside that transaction — so the response (and any returned data, e.g. a freshly minted tracker key) reached the client before the write committed. A client that immediately used the result against another endpoint could read-after-write through a separate DB connection and miss the not-yet-committed row.

  The MCP POST handler now buffers its (stateless, JSON) response and flushes it via a new `RequestContext.afterCommit` hook that `TenancyInterceptor` runs once the transaction has committed. GET (SSE streaming) is unaffected. This removes a read-after-write race that surfaced as a flaky analytics tracker integration test.
  - @getmunin/db@4.49.0
  - @getmunin/types@4.49.0

## 4.48.0

### Patch Changes

- Updated dependencies [dc70c67]
  - @getmunin/types@4.48.0
  - @getmunin/db@4.48.0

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
  - @getmunin/db@4.47.0
  - @getmunin/types@4.47.0

## 4.46.0

### Patch Changes

- @getmunin/db@4.46.0
- @getmunin/types@4.46.0

## 4.45.1

### Patch Changes

- @getmunin/db@4.45.1
- @getmunin/types@4.45.1

## 4.45.0

### Patch Changes

- @getmunin/db@4.45.0
- @getmunin/types@4.45.0

## 4.44.1

### Patch Changes

- @getmunin/db@4.44.1
- @getmunin/types@4.44.1

## 4.44.0

### Patch Changes

- @getmunin/db@4.44.0
- @getmunin/types@4.44.0

## 4.43.2

### Patch Changes

- @getmunin/db@4.43.2
- @getmunin/types@4.43.2

## 4.43.1

### Patch Changes

- @getmunin/db@4.43.1
- @getmunin/types@4.43.1

## 4.43.0

### Patch Changes

- Updated dependencies [3858d3e]
  - @getmunin/db@4.43.0
  - @getmunin/types@4.43.0

## 4.42.0

### Patch Changes

- Updated dependencies [205e1eb]
  - @getmunin/db@4.42.0
  - @getmunin/types@4.42.0

## 4.41.1

### Patch Changes

- @getmunin/db@4.41.1
- @getmunin/types@4.41.1

## 4.41.0

### Patch Changes

- Updated dependencies [145dbd9]
  - @getmunin/db@4.41.0
  - @getmunin/types@4.41.0

## 4.40.4

### Patch Changes

- @getmunin/db@4.40.4
- @getmunin/types@4.40.4

## 4.40.3

### Patch Changes

- @getmunin/db@4.40.3
- @getmunin/types@4.40.3

## 4.40.2

### Patch Changes

- @getmunin/db@4.40.2
- @getmunin/types@4.40.2

## 4.40.1

### Patch Changes

- Updated dependencies [706d8c9]
  - @getmunin/db@4.40.1
  - @getmunin/types@4.40.1

## 4.40.0

### Patch Changes

- Updated dependencies [547a97b]
  - @getmunin/db@4.40.0
  - @getmunin/types@4.40.0

## 4.39.0

### Patch Changes

- @getmunin/db@4.39.0
- @getmunin/types@4.39.0

## 4.38.0

### Minor Changes

- 0110a7e: MCP dispatch now records redacted `args` on every audit row — including the `denied`, `invalid_input`, `rate_limited`, and thrown-handler paths that previously dropped the args. The success path is unchanged. The `invalid_input` row also now carries the Zod error message in its `error` column instead of just the literal string `"invalid_input"`. Caller-controlled args on `unknown_tool` are still dropped (no schema available to redact against).

  A new optional `captureException` hook on `createMcpServer` / `openInProcessMcpClient` receives any error thrown by a tool handler, along with the tool name, actor identity (type / id / orgId), and redacted args. `mcp-toolkit` remains observability-vendor agnostic.

  `@getmunin/backend-core` exposes the wiring: a new `ErrorReporterModule` registers a `NoopErrorReporter` against the `ERROR_REPORTER` injection token. `McpController` injects it and forwards thrown handler errors. Hosts that want Sentry (or any other reporter) replace the provider for `ERROR_REPORTER` with their own `ErrorReporter` subclass — `apps/backend` does this with a `SentryErrorReporter` that uses `Sentry.withScope` to attach the tool / actor / args context.

  The `cms_upload_asset_from_url` / `cms_upload_asset_from_file` error path now walks the `Error.cause` chain when an outbound fetch fails, so the surfaced message includes the underlying error code (e.g. `ENOTFOUND`, `ECONNRESET`, `CERT_HAS_EXPIRED`) instead of undici's opaque `"fetch failed"`. The unwrapping helper lives in `@getmunin/core` as `describeError(err, maxDepth?)` so other callers of `safeFetch` (and anywhere else cause-chain visibility matters) can reuse it.

  `describeError` also replaces three sites that previously surfaced only `err.message`: the webhook delivery worker (`webhook_deliveries.error` — visible to customers via `webhooks_list_deliveries`), `@getmunin/agent-host`'s models fetcher, and `@getmunin/agent-runtime`'s web crawler. Each of those had its own local `describe(err)` helper that did the inferior version.

### Patch Changes

- @getmunin/db@4.38.0
- @getmunin/types@4.38.0

## 4.37.0

### Patch Changes

- @getmunin/db@4.37.0
- @getmunin/types@4.37.0

## 4.36.0

### Patch Changes

- @getmunin/db@4.36.0
- @getmunin/types@4.36.0

## 4.35.0

### Minor Changes

- 73320e2: Add a drop-in tracker script for arbitrary web pages — same ergonomics as the chat widget. `analytics_create_tracker` mints a public `mn_track_*` API key, then a single `<script async src=".../v1/a/tracker.js" data-key="mn_track_…">` tag auto-fires page views, tracks dwell on `pagehide`, and exposes `window.mn.track(subjectId, attrs)` for SPA route changes. Events land in `analytics_view_events` with `source='tracker'`. Tracker keys are write-only and org-scoped — safe to embed in browsers.

  Also adds three admin read tools: `analytics_top_subjects` (most-viewed pages/entries), `analytics_subject_engagement` (views/dwell/depth for one subject), `analytics_zero_result_searches` (queries readers asked that returned nothing — the best "what to write next" signal). The `cms/review-stale-entries` skill now consults `analytics_subject_engagement` to judge refresh-vs-archive instead of relying on inbound references alone; a new `skill://analytics/track-website-traffic` walks operators through the full setup.

### Patch Changes

- Updated dependencies [73320e2]
  - @getmunin/db@4.35.0
  - @getmunin/types@4.35.0

## 4.34.0

### Minor Changes

- 290472e: Add an `analytics` module that records page-view and search events for any consumer surface. Two ingress paths: a 1×1 GIF pixel at `GET /v1/a/v/:token.gif` and a JSON beacon at `POST /v1/a/v`. Both anonymous, throttled, bot-UA filtered, and gated by an HMAC-signed view token bound to `(orgId, subjectType, subjectId)` so callers can't spoof arbitrary subjects. Events land in two new polymorphic tables (`analytics_view_events`, `analytics_search_events`) keyed by `subject_type` (`'cms_entry'` today, `'landing'`/`'dashboard_route'`/… later) — no per-consumer schema churn.

  CMS delivery wires in as the first consumer: every entry and list item from `/v1/cms/{orgId}/...` now ships with a `_tracking: { pixelUrl, beaconUrl }` block (suppressible via `?tracking=0`), and the public `/search` endpoint logs every query plus its `result_count` for "what to write next" analysis (zero-result queries are indexed for fast lookup).

  Also: the email open pixel and the new CMS tracking URLs both now build off `MUNIN_API_URL` via a new `readApiBaseUrl()` helper, fixing a latent bug where pixels were minted against the MCP host on split-host deployments (`api.*` vs `mcp.*` subdomains). The unused `readPublicBaseUrl()` shim is removed, and `MUNIN_API_URL` is documented in `.env.example` under the Backend section.

### Patch Changes

- Updated dependencies [290472e]
- Updated dependencies [8d25fee]
  - @getmunin/db@4.34.0
  - @getmunin/types@4.34.0

## 4.33.0

### Patch Changes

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
  - @getmunin/db@4.33.0
  - @getmunin/types@4.33.0

## 4.32.0

### Minor Changes

- 211f215: feat(core): add shared env-parsing helpers (`parseEnvInt`, `parseEnvBool`, `parseEnvDisableFlag`, `parseEnvCron`) and migrate existing call sites in core, backend-core, agent-host, and apps/backend.

  `Number(process.env.X ?? D)` patterns previously passed NaN through silently when an env var was set to garbage; `parseEnvInt` falls back to the default in that case. `parseEnvDisableFlag` and `parseEnvBool` accept both `'1'` and `'true'` (case-insensitive). `parseEnvCron` returns `null` when the value is `'off'` or `'0'`, so callers can opt out of a cron without an inline guard.

### Patch Changes

- f6cb178: `safeFetch`: factor the agent's connect-time DNS lookup behind a `ConnectLookup` seam and expose it as the optional `__connectLookup` option on `SafeFetchOptions`. Behavior is unchanged when the option is not passed — the default uses `dns.lookup` with `{ all: true, verbatim: true }`. The SSRF DNS-rebinding regression test stops depending on real-world DNS for `127.0.0.1.nip.io` (a flaky source of test timeouts on CI) and uses the seam to deterministically simulate a connect-time DNS that returns a private address.
- Updated dependencies [03d62af]
  - @getmunin/types@4.32.0
  - @getmunin/db@4.32.0

## 4.31.0

### Patch Changes

- @getmunin/db@4.31.0
- @getmunin/types@4.31.0

## 4.30.0

### Patch Changes

- @getmunin/db@4.30.0
- @getmunin/types@4.30.0

## 4.29.2

### Patch Changes

- @getmunin/db@4.29.2
- @getmunin/types@4.29.2

## 4.29.1

### Patch Changes

- 84b988d: KB and CMS vector search now cast the query embedding to match the deployed column type. The hard-coded `::vector` cast in `kb.search.ts` and `cms.search.ts` bypassed the HNSW index when the column was switched to `halfvec` (required for embeddings above 2000 dimensions, since pgvector's `vector` type caps HNSW indexing at 2000). Queries fell back to sequential scans of every chunk in the org. A new `embeddingColumnType()` helper in `@getmunin/core` reads `MUNIN_EMBEDDING_COLUMN_TYPE` (defaulting to `vector`), and the search SQL uses it via `sql.raw` to keep the index in play. Set `MUNIN_EMBEDDING_COLUMN_TYPE=halfvec` on deployments where the column was migrated to `halfvec`.
  - @getmunin/db@4.29.1
  - @getmunin/types@4.29.1

## 4.29.0

### Patch Changes

- Updated dependencies [bc0d601]
  - @getmunin/db@4.29.0
  - @getmunin/types@4.29.0

## 4.28.0

### Minor Changes

- 7436b8c: Add `cms_upload_asset_bytes` MCP tool: agentic clients can now upload small assets (≤2 MB after base64 decode) in a single call, without the `cms_request_asset_upload` → out-of-band S3 PUT → `cms_complete_asset_upload` round-trip. The new tool decodes server-side, writes the bytes through the storage abstraction, and persists the row already marked `uploaded: true`. SVG is rejected on the same grounds as the request/complete path. For larger files the existing two-step flow remains the right shape.

  To support this, `S3CompatibleStorage` now implements `writeDirect` using a SigV4 `PUT` with full-payload `x-amz-content-sha256` hashing (compatible with strict S3 implementations). The Nest JSON body limit moves from the Express default (~100 kB) to 4 MB to accommodate base64-inflated payloads.

### Patch Changes

- 025b064: **Critical fix:** `safeFetch` now returns the array-shaped callback undici expects when it asks for `all: true` resolution.

  Every `safeFetch` call against a non-IP-literal host (i.e. virtually every real-world call) was failing with `TypeError: fetch failed` → `cause: Invalid IP address: undefined` after undici started passing `lookup({ ..., all: true }, cb)`. The custom SSRF agent's `lookup` was forcing `all: false` internally and calling `cb(null, address, family)`. Undici read the wrong shape from that callback, ended up with `undefined` where it expected an IP, and threw inside `node:net`'s `emitLookup`.

  The fix: always resolve with `all: true` (which also lets us SSRF-check every resolved address, not just the first one), then format the callback response to match what undici asked for — array if `all: true`, single string if `all: false`. Adds a regression test that fetches through the DNS path against an `*.nip.io` hostname with `MUNIN_SSRF_ALLOW_PRIVATE` set (existing tests used literal `127.0.0.1`, which short-circuits the lookup callback and didn't exercise this code).

  Impact of the bug while live: AI provider credential validation, model listing, agent-runtime LLM calls, outbound webhook delivery (incl. CMS-content webhooks), and website-import crawls all failed against any real host.
  - @getmunin/db@4.28.0
  - @getmunin/types@4.28.0

## 4.27.1

### Patch Changes

- @getmunin/db@4.27.1
- @getmunin/types@4.27.1

## 4.27.0

### Patch Changes

- 97bfdb8: Drop the misleading `openai` label from embedding-provider output.

  The HTTP embedding provider is OpenAI-protocol compatible but routinely
  points at Scaleway, Ollama, vLLM, etc. — calling its errors and telemetry
  name `openai:…` made production failures look like OpenAI outages when
  they were really upstream IAM/permission errors at the configured base URL.
  - Error on non-2xx response is now `embedding provider request failed: <status> <body> (<name> via <baseUrl>)` instead of `openai embeddings failed: …`. The model name and endpoint are included so the failure is self-diagnosing.
  - `EmbeddingProvider.name` no longer prefixes `openai:`; it's just `<model>` or `<model>@<dimensions>`. Anything consuming this for telemetry/audit will see the bare model identifier.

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

- Updated dependencies [24905e6]
  - @getmunin/db@4.27.0
  - @getmunin/types@4.27.0

## 4.26.0

### Patch Changes

- @getmunin/db@4.26.0
- @getmunin/types@4.26.0

## 4.25.0

### Patch Changes

- Updated dependencies [7ddf932]
  - @getmunin/db@4.25.0
  - @getmunin/types@4.25.0

## 4.24.3

### Patch Changes

- @getmunin/db@4.24.3
- @getmunin/types@4.24.3

## 4.24.2

### Patch Changes

- @getmunin/db@4.24.2
- @getmunin/types@4.24.2

## 4.24.1

### Patch Changes

- Updated dependencies [f96c899]
  - @getmunin/db@4.24.1
  - @getmunin/types@4.24.1

## 4.24.0

### Minor Changes

- ef55e18: Make the embedding vector dimension a deploy-time parameter.

  `OpenAIEmbeddingProvider` now accepts an optional `dimensions` field that is sent in the request body (honored by `text-embedding-3-*` and Scaleway's `qwen3-embedding-8b`) and enforced on the response — Matryoshka-truncated and L2-renormalized if the upstream returns a larger vector. The factory reads `OPENAI_EMBEDDING_DIMENSIONS` and cross-validates against `MUNIN_EMBEDDING_DIMENSIONS` so a mismatched deploy fails at boot rather than corrupting the index.

  `packages/db/src/schema.ts` reads `MUNIN_EMBEDDING_DIMENSIONS` (default 1536, range 32..4000). The embedding column is `vector(dim)` when `dim <= 2000` and `halfvec(dim)` above that, so deployments wanting near-native Qwen3 quality can pick `halfvec(4000)` and still index with HNSW. OSS defaults are unchanged — leaving the env var unset keeps the existing `vector(1536)` schema and 1536-dim provider.

  OSS migrations stay pinned to `vector(1536)`; bumping the dimension requires a fresh database or a deployment-specific ALTER. Self-hosters on the default see no behavior change.

### Patch Changes

- Updated dependencies [ef55e18]
  - @getmunin/db@4.24.0
  - @getmunin/types@4.24.0

## 4.23.5

### Patch Changes

- @getmunin/db@4.23.5
- @getmunin/types@4.23.5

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
  - @getmunin/db@4.23.4
  - @getmunin/types@4.23.4

## 4.23.3

### Patch Changes

- 57d7901: Fix `jwtIssuer()` for split MCP/auth host topologies — verify JWTs against `NEXT_PUBLIC_AUTH_URL`, not the MCP origin.

  `oauth-jwt.ts`'s `jwtIssuer()` derived the expected `iss` claim from `NEXT_PUBLIC_MCP_URL`. After PR #238 split `NEXT_PUBLIC_AUTH_URL` from `NEXT_PUBLIC_MCP_URL`, cloud's `mcp.getmunin.com` no longer matched the actual issuer (`https://api.getmunin.com`, set by `betterAuth({ baseURL: NEXT_PUBLIC_AUTH_URL, ... }).plugins[jwt({ issuer })]`). `jwtVerify(..., { issuer: jwtIssuer() })` rejected every valid Claude-issued token, so the OAuth dance completed cleanly but the first `/mcp` request 401'd. End-user symptom: "Authorization with the MCP server failed" reappearing after consent.

  `jwtIssuer()` now reads `NEXT_PUBLIC_AUTH_URL` (trim trailing slash) when set, falling back to the MCP origin only for OSS single-host deployments where AS and MCP share an origin.
  - @getmunin/db@4.23.3
  - @getmunin/types@4.23.3

## 4.23.2

### Patch Changes

- f0e5389: Security: close widget→admin escalation, SSRF in website-import, upload signing weaknesses, and control-plane authorization gaps.
  - Public `mn_widget_*` keys now resolve as a new `widget_agent` actor (not `admin_agent`), with audience forced to `self_service` and scopes narrowed to `conv:widget:write`. New `ControlPlaneGuard` rejects widget/end-user/partner actors and scoped admin keys (must have `*`) on `/v1/*` admin routes, so embedded widget keys can no longer mint, list, or revoke admin API keys, configure channels, or enqueue curator jobs.
  - Website-import enqueue and the underlying crawler validate URLs against private/loopback/link-local/cloud-metadata ranges. A new `safeFetch` helper enforces an undici dispatcher that re-validates the resolved IP at connect time (DNS-rebinding-safe) and walks redirects manually.
  - Local-storage upload signing switched from plain SHA-256 to HMAC-SHA256; `LocalFsStorage` throws on startup if `MUNIN_STORAGE_LOCAL_SECRET` is missing under `NODE_ENV=production`. Static asset serving sets `X-Content-Type-Options: nosniff`.
  - S3 uploads switched from presigned PUT to presigned POST with a `content-length-range` policy condition pinned to the declared size, so an oversized body is rejected by S3 itself. `cms_complete_asset_upload` HEADs the object and rejects (deleting the storage object) on size mismatch. `AssetStorage.presignedUpload` now returns `{ uploadUrl, uploadMethod, uploadFields, … }`; `AssetStorage.statBytes` is now required on the interface.

- Updated dependencies [f0e5389]
  - @getmunin/types@4.23.2
  - @getmunin/db@4.23.2

## 4.23.1

### Patch Changes

- @getmunin/db@4.23.1
- @getmunin/types@4.23.1

## 4.23.0

### Patch Changes

- @getmunin/db@4.23.0
- @getmunin/types@4.23.0

## 4.22.0

### Patch Changes

- @getmunin/db@4.22.0
- @getmunin/types@4.22.0

## 4.21.0

### Patch Changes

- @getmunin/db@4.21.0
- @getmunin/types@4.21.0

## 4.20.0

### Patch Changes

- Updated dependencies [cedba8d]
  - @getmunin/db@4.20.0
  - @getmunin/types@4.20.0

## 4.19.4

### Patch Changes

- @getmunin/db@4.19.4
- @getmunin/types@4.19.4

## 4.19.3

### Patch Changes

- @getmunin/db@4.19.3
- @getmunin/types@4.19.3

## 4.19.2

### Patch Changes

- @getmunin/db@4.19.2
- @getmunin/types@4.19.2

## 4.19.1

### Patch Changes

- @getmunin/db@4.19.1
- @getmunin/types@4.19.1

## 4.19.0

### Patch Changes

- @getmunin/db@4.19.0
- @getmunin/types@4.19.0

## 4.18.0

### Patch Changes

- @getmunin/db@4.18.0
- @getmunin/types@4.18.0

## 4.17.0

### Patch Changes

- @getmunin/db@4.17.0
- @getmunin/types@4.17.0

## 4.16.0

### Patch Changes

- @getmunin/db@4.16.0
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

- Updated dependencies [d8ed4f6]
  - @getmunin/db@4.15.0
  - @getmunin/types@4.15.0

## 4.14.0

### Minor Changes

- 1fe1031: Make public-facing URLs configurable instead of hardcoding `api.munin.eu` / `docs.getmunin.com`.
  - `packages/docs-pages/src/page.tsx` and `_components/rest-endpoint.tsx`: the example `curl` URL is built from `process.env.NEXT_PUBLIC_API_URL` (defaulting to `http://localhost:3001`), matching the existing pattern in `guides/chat-widget/page.tsx`.
  - `packages/backend-core/scripts/generate-openapi.ts`: the OpenAPI spec's `servers[0]` is built from `MUNIN_OPENAPI_SERVER_URL` / `MUNIN_OPENAPI_SERVER_DESCRIPTION` (defaulting to `http://localhost:3001` / `local dev`). Cloud deploys set these at build time to render docs against the right host.
  - `packages/dashboard-pages/src/data/mcp-setups.ts`: `buildMcpSetups` takes an optional second `docsHost` argument; `MCP_SETUPS` keeps using the cloud-prod default. `get-started.tsx` reads `process.env.NEXT_PUBLIC_DOCS_URL` so dev points at `docs.dev.getmunin.com` and prod at `docs.getmunin.com`.

  Brand-attribution links (`getmunin.com` in the chat-widget "Powered by" footer, the web-crawler User-Agent) stay hardcoded — they identify Munin itself, not the deployment.

### Patch Changes

- @getmunin/db@4.14.0
- @getmunin/types@4.14.0

## 4.13.0

### Minor Changes

- 7977f92: Rename the env var `MUNIN_PUBLIC_URL` → `MUNIN_MCP_URL`.

  The old name didn't say what surface it pointed at; the new name is symmetric with `MUNIN_API_URL` and `MUNIN_WEB_URL` and reflects that the value is the canonical MCP resource URL (used by the JWT issuer, OAuth audience, bootstrap rewriter `→ /mcp`, RFC 9728 metadata, and the SMS/outreach webhook bases that piggyback on the backend's external host).

  **Breaking** — `process.env.MUNIN_PUBLIC_URL` is no longer read. Set `MUNIN_MCP_URL` instead. No backwards-compat alias (no production users yet). Internal constants `PUBLIC_URL_FALLBACK` and `DEFAULT_PUBLIC_URL` renamed to `MCP_URL_FALLBACK` / `DEFAULT_MCP_URL` for consistency.

  Cloud consumers should bump `@getmunin/*` and rename the env in their deployment config.

### Patch Changes

- @getmunin/db@4.13.0
- @getmunin/types@4.13.0

## 4.12.0

### Patch Changes

- @getmunin/db@4.12.0
- @getmunin/types@4.12.0

## 4.11.0

### Patch Changes

- @getmunin/db@4.11.0
- @getmunin/types@4.11.0

## 4.10.0

### Patch Changes

- @getmunin/db@4.10.0
- @getmunin/types@4.10.0

## 4.9.0

### Minor Changes

- 2ca3b4a: AgentHostRunner: realtime + chat MCP + curator workers now run fully in-process. Closes the prod 401-reconnect loop on stale admin API keys.

  **Why.** Prior to this change, the AgentHostRunner subscribed to realtime events over WebSocket (`/api/v1/realtime`) and made chat-side MCP calls over HTTP, both authenticated with a per-org admin API key. When that key drifted (e.g. an org was deleted but its `agent_configs.admin_api_key` row stuck around), the WebSocket 401'd every 30 seconds forever — observed in prod for `org_fgf0a6f1fwu6nfa6aq3xwf` at attempt 411+ before this fix. PR #211 had already moved the prompts/skills loader path in-process, but realtime + chat + curator stayed HTTP and kept burning.

  **What changed.**
  - New `RealtimeEventBus` provider in `@getmunin/backend-core/realtime`. Wraps `DbListenerService` so the same Postgres `NOTIFY munin_events` stream the WS gateway already consumes fans out to in-process subscribers with `{ orgId, endUserId? }` filtering identical to the gateway's. Adds an in-memory `publishConversationTyping` / `subscribeAgentTyping` channel for the runner-emitted typing signal (no DB write — typing is ephemeral). The gateway also subscribes to this and pushes to widget WS clients on the matching conversation channel.
  - New `openEndUserAgentMcpClient(...)` in `@getmunin/backend-core/agent/in-process-context.ts`. Mirrors the existing admin in-process opener but synthesizes an `end_user_agent` actor with `audience='self_service'`, the user's default org membership, and proper `applyTenancyGUCs(actor)` per call — so RLS still enforces end-user scoping even though the auth guard is bypassed.
  - New `buildEndUserAgentActor({ orgId, endUserId, scopes?, audiences? })` in `@getmunin/core`, sibling of `buildAdminAgentActor`.
  - `runner.service.ts`: `createRealtimeClient({ baseUrl, adminApiKey, … })` → `this.eventBus.subscribe({ orgId }, handlers)`. `openMcp: ({ delegatedToken }) => openHttpMcpClient(HTTP)` → `openMcp: ({ endUserId }) => openEndUserAgentMcpClient(IN-PROCESS)`. `realtime.sendConversationTyping(...)` → `eventBus.publishConversationTyping(orgId, ...)`. Curator workers and `runWebImportJob` now receive an in-process `AgentMcpClient` (built from `openAdminAgentMcpClient`) instead of opening their own HTTP MCP.
  - `conversation-handler.ts`: dropped `getDelegatedToken`, `tokenCache`, and the `TOKEN_REFRESH_MARGIN_MS` constant. The chat handler passes `endUserId` directly to `deps.openMcp` — no token mint, no REST round-trip per message. `mintDelegatedToken` REST endpoint stays for external callers (widget).
  - `runSkillPass`: signature dropped `baseUrl`/`adminApiKey`/`clientName`, added `mcp: McpToolHandle` + `skills: SkillReader`. No HTTP MCP connect.
  - `runWebImportJob`: signature dropped `baseUrl`/`adminApiKey`, added `mcp: McpToolHandle`. No HTTP MCP connect.

  **Naming sweep alongside.** The pre-existing public exports were asymmetric (`openAgentMcpClient` paired with the new `openDelegatedMcpClient`, plus a misleadingly-named `openMcpClient` for the HTTP transport). Renamed for clarity:
  - `openAgentMcpClient` → `openAdminAgentMcpClient`
  - `openDelegatedMcpClient` → `openEndUserAgentMcpClient`
  - `openMcpClient` (HTTP) → `openHttpMcpClient`

  Pairs now match `ActorType` and the transport is explicit. No external consumers yet, so safe.

  **What still requires the admin API key.** The REST control plane (`createMuninRestClient`) still goes over HTTP, since lifting Nest controllers in-process is a much larger refactor with low value for low-traffic config reads. The runner still bails if no admin key is configured — but the realtime/MCP/curator paths no longer depend on it.

  **Closes** the prod incident on stale admin keys for both the realtime intake and the per-message chat MCP path.

- f9a8e0f: OAuth bearer-token verification overhaul + MCP tool/skill title prefixes.

  **JWT access tokens.** Better Auth issues a signed JWT (not an opaque token) whenever the token request carries a `resource` indicator and the JWT plugin is enabled — and JWTs are **never** written to `oauth_access_token`; only the refresh token is. `CredentialResolver.resolveBearerToken` now detects the JWT shape, verifies it locally against the JWKS stored in the `jwks` table (per-`kid` in-memory cache), checks the issuer + audience, and builds an `ActorIdentity` from the `sub`, `scope`, and the user's default org membership. claude.ai web's MCP connector now resolves on the first `/mcp` call instead of 401-ing.

  **Audience tolerance.** External MCP clients normalize the resource indicator inconsistently — claude.ai sends `https://<host>/` even when our metadata advertises `https://<host>/mcp`. JWT audience is now matched against the canonical URL plus its trailing-slash, bare-origin, and origin-with-slash variants, so the same backend works for clients that drop the path or fiddle with the slash. The same variant set is applied to Better Auth's `validAudiences` config (`apps/backend/src/auth/auth.config.ts`) so the `/auth/oauth2/token` exchange accepts the same shapes.

  **Opaque-token hash fallback retained.** For installs that disable the JWT plugin (`disableJwtPlugin: true`), the opaque-token path still looks up `oauth_access_token.token` by `SHA-256(token)` (base64url), matching Better Auth's default `storeTokens: "hashed"`. Previously we compared the raw bearer against the column, which always missed.

  **MCP tool/skill titles get module prefixes.** Every `@McpTool({ title })` and every `skill://*` frontmatter title now starts with the module label (`KB:`, `Conv:`, `CRM:`, `CMS:`, `Outreach:`, `Web:`, `Playbook:`). In claude.ai's alphabetical tool picker, all KB tools cluster together, all CRM tools cluster together, etc. Duplicate module words were stripped from the body when the prefix made them redundant ("Read CRM segment" → "CRM: Read segment"). Internal tool _names_ (`kb_*`, `crm_*`, …) and skill URIs are unchanged — only the user-facing display titles moved.

  **Internal refactor.** Split JWT-only logic (JWKS load, key cache, audience variants, JWT verification) out of `credentials.ts` into a sibling `oauth-jwt.ts`. The `CredentialResolver` class stays the public entry point. Exports `oauthMcpResourceAudience` and `deriveAudiencesFromScopes` so the JWT path can reuse them.

  **Side-quests in the same PR.** OSS + cloud sign-in/sign-up pages resume the OAuth authorize flow after auth (so the MCP connector dance survives a fresh signup). The OAuth consent page reads `resp.url` (Better Auth's actual response field) in addition to `resp.redirect_uri`. AgentHostRunner resolves the singleton repository's literal id to a real `org_id` before opening its admin MCP client, so per-org RLS-bound writes don't hit a `kb_spaces_org_id_orgs_id_fk` FK violation.

### Patch Changes

- 8c1c3c9: Fix: `COMPANY_PROFILE_SPACE_SLUG` now matches where the web-import handler actually writes the scraped Company profile doc.

  Two constants pointed at different KB space slugs:
  - `web-import.handler.ts` wrote the "Company profile" doc into space `website-import`.
  - `prompts/index.ts` (`COMPANY_PROFILE_SPACE_SLUG`) looked for it in space `imported-from-website`.

  Same doc slug (`company-profile`), different space. Result: the PromptResolver's cache lookup never resolved the profile, `prompts.companyContext()` always returned `''`, and the `[Company context]\n…` block was never appended to the chat widget agent's system prompt. End-users asking "what does <company> do?" got generic answers because the scraped profile never reached the agent — even though the doc existed in the KB the whole time.

  Aligned `COMPANY_PROFILE_SPACE_SLUG` to `'website-import'` (the value the web-import handler actually uses). No data migration needed.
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

- @getmunin/db@4.8.0
- @getmunin/types@4.8.0

## 4.7.1

### Patch Changes

- @getmunin/db@4.7.1
- @getmunin/types@4.7.1

## 4.7.0

### Patch Changes

- 5108510: `MUNIN_PUBLIC_URL` is now the **canonical MCP resource URL** verbatim — no implicit `/mcp` appending. Adds an optional `MUNIN_API_URL` for a canonical REST URL.

  **Backend (`@getmunin/backend-core`)**
  - `mcpResourceUrl()` returns `MUNIN_PUBLIC_URL` exactly. `authorizationServerUrl()` (and `readPublicBaseUrl()`) return its origin.
  - New `publicUrlRewriteMiddleware` maps the canonical external URLs onto the internal Nest mount points — `/mcp` for MCP, `/api/v1` for REST. So a deploy can advertise `https://mcp.example.com` (no path) and `https://api.example.com/v1` while every controller stays mounted at its original internal path. Pass-through when the env vars name the same internal path (OSS default).
  - Adds `MCP_INTERNAL_PATH` (`'/mcp'`) and re-exports the old `MCP_RESOURCE_PATH` for back-compat.

  **Default change** — OSS default `MUNIN_PUBLIC_URL` is now `http://localhost:3001/mcp` (path included). Existing self-hosters who set `MUNIN_PUBLIC_URL=http://localhost:3001` (no path) will see their OAuth resource URL change from `…/mcp` to bare host — every active token will need refreshing. To keep the old behavior verbatim, set `MUNIN_PUBLIC_URL=http://localhost:3001/mcp`.

  **Dashboard (`@getmunin/dashboard-pages`)**
  - `GetStarted` fetches the canonical MCP URL from `/.well-known/oauth-protected-resource` and renders it in the Claude / ChatGPT / Gemini config snippets. OSS self-host now shows `http://localhost:3001/mcp` (or whatever the local backend advertises); cloud shows `mcp.getmunin.com`.
  - `mcp-setups.ts` ships a `buildMcpSetups(host)` helper alongside the static fallback.
  - @getmunin/db@4.7.0
  - @getmunin/types@4.7.0

## 4.6.1

### Patch Changes

- @getmunin/db@4.6.1
- @getmunin/types@4.6.1

## 4.6.0

### Patch Changes

- Updated dependencies [b770bce]
  - @getmunin/db@4.6.0
  - @getmunin/types@4.6.0

## 4.5.1

### Patch Changes

- @getmunin/db@4.5.1
- @getmunin/types@4.5.1

## 4.5.0

### Patch Changes

- @getmunin/db@4.5.0
- @getmunin/types@4.5.0

## 4.4.1

### Patch Changes

- @getmunin/db@4.4.1
- @getmunin/types@4.4.1

## 4.4.0

### Patch Changes

- @getmunin/db@4.4.0
- @getmunin/types@4.4.0

## 4.3.0

### Patch Changes

- @getmunin/db@4.3.0
- @getmunin/types@4.3.0

## 4.2.0

### Patch Changes

- @getmunin/db@4.2.0
- @getmunin/types@4.2.0

## 4.1.1

### Patch Changes

- @getmunin/db@4.1.1
- @getmunin/types@4.1.1

## 4.1.0

### Patch Changes

- de1a7a6: Load prompt-cache entries serially instead of via `Promise.all`. The previous burst could saturate the in-process MCP transport on cold start (especially when KB seeding is still in flight in the same session) and the parallel reads would all hit the MCP client's 60s timeout in a single instant. Serial load drains one request at a time and adds negligible wall-clock cost (sub-second for a handful of KB doc reads).
  - @getmunin/db@4.1.0
  - @getmunin/types@4.1.0

## 4.0.0

### Patch Changes

- @getmunin/db@4.0.0
- @getmunin/types@4.0.0

## 3.9.1

### Patch Changes

- @getmunin/db@3.9.1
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
  - @getmunin/db@3.9.0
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
  - @getmunin/db@3.8.0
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
  - @getmunin/db@3.7.0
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
  - @getmunin/db@3.6.0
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
  - @getmunin/db@3.5.0
  - @getmunin/types@3.5.0

## 3.4.1

### Patch Changes

- @getmunin/db@3.4.1
- @getmunin/types@3.4.1

## 3.4.0

### Patch Changes

- @getmunin/db@3.4.0
- @getmunin/types@3.4.0

## 3.2.1

### Patch Changes

- c5e93e1: Add a `development` package-export condition pointing at `./src/index.ts` (and `./src/schema.ts` for `@getmunin/db`). Loaders that resolve with `--conditions=development` (e.g. the OSS backend's new `node --import @swc-node/register/esm-register --watch --conditions=development src/main.ts` dev script) see the TypeScript source directly; the existing `types` → `dist/*.d.ts` and `default` → `dist/*.js` resolution paths are unchanged, so production runtime, typecheck, and downstream consumers that don't opt into the condition keep their current behavior.
- Updated dependencies [c5e93e1]
  - @getmunin/db@3.2.1
  - @getmunin/types@3.2.1

## 3.2.0

### Patch Changes

- @getmunin/db@3.2.0
- @getmunin/types@3.2.0

## 3.1.0

### Patch Changes

- @getmunin/db@3.1.0
- @getmunin/types@3.1.0

## 3.0.0

### Major Changes

- e5a5450: Migrate from the deprecated `oidcProvider` (in-tree better-auth plugin) to the published `@better-auth/oauth-provider`. The OAuth schema changes from 3 tables to 4 (`oauth_client`, `oauth_access_token`, `oauth_refresh_token`, `oauth_consent`) plus a `jwks` table for the JWT plugin. RFC 8707 resource indicators are now native via `validAudiences`, JWT access tokens replace opaque tokens for resource-bound flows, and the consent page contract switches from `consent_code` to a signed `oauth_query`. The dashboard consent page is fully localized (en + nb).

  Breaking: any deployment with rows in the old `oauth_applications` / `oauth_access_tokens` / `oauth_consents` tables will lose them — Munin OAuth has not been deployed anywhere yet, so this is a no-op in practice.

### Patch Changes

- Updated dependencies [e5a5450]
  - @getmunin/db@3.0.0
  - @getmunin/types@3.0.0

## 2.5.1

### Patch Changes

- @getmunin/db@2.5.1
- @getmunin/types@2.5.1

## 2.5.0

### Patch Changes

- @getmunin/db@2.5.0
- @getmunin/types@2.5.0

## 2.4.0

### Minor Changes

- 009846d: feat(oauth): RFC 8707 resource indicators (Phase 3)

  OAuth-issued access tokens are now bound to a resource URL (`<MUNIN_PUBLIC_URL>/mcp`). The `AuthGuard` enforces audience match: a token whose `audience` doesn't equal the request's resource is rejected with 401.

  `@getmunin/core`: `ResolvedCredential` gains an `audience` field. `CredentialResolver.resolveBearerToken()` populates it for OAuth-issued tokens (`oauth_access_tokens` lookups) and leaves it undefined for API keys + delegated tokens (which bypass audience binding because the issuer is the resource server).

  `@getmunin/backend-core`: `OAuthResourceController` advertises `resource_indicators_supported: true` in the protected-resource metadata. `AuthGuard.canActivate()` rejects credentials whose `audience` doesn't match `mcpResourceUrl()` for `/mcp/*` requests, with the same `WWW-Authenticate` header semantics from Phase 1.

  Single-resource simplification for v1: every OAuth token is bound to the MCP resource URL, computed from `MUNIN_PUBLIC_URL`. When a second resource ships, the binding becomes per-token (set at issuance from the `resource` parameter in the authorize / token request).

### Patch Changes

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
  - @getmunin/types@2.3.0

## 2.2.0

### Patch Changes

- @getmunin/db@2.2.0
- @getmunin/types@2.2.0

## 2.1.0

### Patch Changes

- @getmunin/db@2.1.0
- @getmunin/types@2.1.0

## 2.0.0

### Patch Changes

- @getmunin/db@2.0.0
- @getmunin/types@2.0.0

## 1.0.0

### Patch Changes

- @getmunin/db@1.0.0
- @getmunin/types@1.0.0

## 0.25.0

### Patch Changes

- @getmunin/db@0.25.0
- @getmunin/types@0.25.0

## 0.24.1

### Patch Changes

- @getmunin/db@0.24.1
- @getmunin/types@0.24.1

## 0.24.0

### Patch Changes

- @getmunin/db@0.24.0
- @getmunin/types@0.24.0

## 0.23.3

### Patch Changes

- @getmunin/db@0.23.3
- @getmunin/types@0.23.3

## 0.23.2

### Patch Changes

- @getmunin/db@0.23.2
- @getmunin/types@0.23.2

## 0.23.1

### Patch Changes

- @getmunin/db@0.23.1
- @getmunin/types@0.23.1

## 0.23.0

### Patch Changes

- Updated dependencies [88b1bc3]
  - @getmunin/db@0.23.0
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

### Patch Changes

- Updated dependencies [355856a]
- Updated dependencies [ebda56e]
  - @getmunin/db@0.22.0
  - @getmunin/types@0.22.0

## 0.21.0

### Patch Changes

- @getmunin/db@0.21.0
- @getmunin/types@0.21.0

## 0.20.0

### Patch Changes

- @getmunin/db@0.20.0
- @getmunin/types@0.20.0

## 0.19.0

### Patch Changes

- Updated dependencies [f57a86b]
  - @getmunin/db@0.19.0
  - @getmunin/types@0.19.0

## 0.18.0

### Patch Changes

- @getmunin/db@0.18.0
- @getmunin/types@0.18.0

## 0.17.0

### Minor Changes

- db26079: Adds a self-service-agent availability indicator to the dashboard. The realtime gateway now tracks live subscribers whose audiences include `self_service` (excluding end-user widgets) per org. New endpoint `GET /api/overview/agent-status` returns `{ selfServiceAgentSubscriberCount, lastInboundEndUserMessageAt, lastAgentMessageAt }`. Overview page renders a card showing connected/not-connected, and surfaces a warning state when there's no agent connected and end-user messages are unanswered. Solves the OSS bootstrapping confusion where a self-hoster's chat widget delivers messages into the void with no UI signal that nothing is listening on the agent side.

  Adds an `audiences` jsonb column on `api_keys` (default `['admin']`) and the credential resolver now reads it instead of hardcoding the audience set. This lets a key be minted with `audiences: ['admin', 'self_service']` so its realtime subscriptions are recognised as self-service-agent connections. Backwards compatible — existing rows default to admin-only.

### Patch Changes

- Updated dependencies [db26079]
  - @getmunin/db@0.17.0
  - @getmunin/types@0.17.0

## 0.16.1

### Patch Changes

- Updated dependencies [cd2ba29]
  - @getmunin/db@0.16.1
  - @getmunin/types@0.16.1

## 0.16.0

### Patch Changes

- @getmunin/db@0.16.0
- @getmunin/types@0.16.0

## 0.15.0

### Patch Changes

- Updated dependencies [b7b7644]
  - @getmunin/db@0.15.0
  - @getmunin/types@0.15.0

## 0.14.0

### Patch Changes

- @getmunin/db@0.14.0
- @getmunin/types@0.14.0

## 0.13.0

### Patch Changes

- @getmunin/db@0.13.0
- @getmunin/types@0.13.0

## 0.12.0

### Patch Changes

- @getmunin/db@0.12.0
- @getmunin/types@0.12.0

## 0.11.0

### Patch Changes

- @getmunin/db@0.11.0
- @getmunin/types@0.11.0

## 0.10.0

### Patch Changes

- @getmunin/db@0.10.0
- @getmunin/types@0.10.0

## 0.9.1

### Patch Changes

- @getmunin/db@0.9.1
- @getmunin/types@0.9.1

## 0.9.0

### Patch Changes

- @getmunin/db@0.9.0
- @getmunin/types@0.9.0

## 0.8.0

### Patch Changes

- @getmunin/db@0.8.0
- @getmunin/types@0.8.0

## 0.7.0

### Patch Changes

- @getmunin/db@0.7.0
- @getmunin/types@0.7.0

## 0.6.0

### Patch Changes

- Updated dependencies [1aaaa24]
  - @getmunin/db@0.6.0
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
  - @getmunin/types@0.5.0

## 0.4.0

### Patch Changes

- @getmunin/db@0.4.0
- @getmunin/types@0.4.0

## 0.3.1

### Patch Changes

- fe8fd21: TenancyInterceptor: bypass RLS for `actor.type === 'partner'`.

  Partner actors (in a downstream package) operate across multiple orgs they
  provisioned. Their controllers filter manually by `partner_id`. OSS
  never produces `'partner'` actors, so this branch is dead code there.

- Updated dependencies [fe8fd21]
  - @getmunin/db@0.3.1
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
  - @getmunin/db@0.3.0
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
  - @getmunin/db@0.2.0
  - @getmunin/types@0.2.0
