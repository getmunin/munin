# @getmunin/sdk

## 5.68.0

No changes in this release.

## 5.67.0

No changes in this release.

## 5.66.0

No changes in this release.

## 5.65.0

No changes in this release.

## 5.64.0

No changes in this release.

## 5.63.0

No changes in this release.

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

## 5.52.1

## 5.52.0

## 5.51.0

## 5.50.0

## 5.49.0

## 5.48.4

## 5.48.3

## 5.48.2

### Patch Changes

- b7c5291: Upgrade dependencies with published security advisories: `@modelcontextprotocol/server` and `@modelcontextprotocol/client` to 2.3.0 (cross-client message delivery on shared transports, request-validation memory exhaustion, bearer tokens accepted across audiences, credentials re-sent on cross-origin redirects) and `zod` to 4.6.6 (memory exhaustion on oversized constrained collections). Transitive `ip-address`, `follow-redirects`, `launch-editor`, `shell-quote` and `vite` are pinned past their advisories too.

## 5.48.1

## 5.48.0

## 5.47.0

## 5.46.0

## 5.45.0

## 5.44.0

## 5.43.0

## 5.42.0

## 5.41.0

## 5.40.0

## 5.39.2

## 5.39.1

## 5.39.0

## 5.38.1

## 5.38.0

## 5.37.0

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

## 5.35.0

## 5.34.0

## 5.33.0

## 5.32.0

## 5.31.0

## 5.30.1

## 5.30.0

## 5.29.0

## 5.28.0

## 5.27.0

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

## 5.20.0

## 5.19.0

## 5.18.0

## 5.17.0

## 5.16.0

## 5.15.0

### Patch Changes

- 3252cd1: Bump Next.js to 16.3.4 and other dependencies to their latest compatible minor/patch versions.

## 5.14.0

## 5.13.1

## 5.13.0

## 5.12.0

## 5.11.0

## 5.10.0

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

## 4.81.0

## 4.80.1

## 4.80.0

## 4.79.0

## 4.78.0

## 4.77.0

## 4.76.0

## 4.75.0

## 4.74.0

## 4.73.0

## 4.72.0

## 4.71.0

## 4.70.1

## 4.70.0

## 4.69.3

## 4.69.2

## 4.69.1

## 4.69.0

## 4.68.0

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

## 4.58.0

## 4.57.1

## 4.57.0

## 4.56.1

## 4.56.0

## 4.55.0

## 4.54.0

## 4.53.0

## 4.52.1

## 4.52.0

## 4.51.4

## 4.51.3

## 4.51.2

## 4.51.1

## 4.51.0

## 4.50.1

## 4.50.0

## 4.49.0

## 4.48.0

## 4.47.0

## 4.46.0

## 4.45.1

## 4.45.0

## 4.44.1

## 4.44.0

## 4.43.2

## 4.43.1

## 4.43.0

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
