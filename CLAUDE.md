# Munin — agent guide

MCP-first customer platform made for the agentic era (KB, Conversations, CRM, CMS, Outreach, Journeys). The agent is the primary UI: agents act through MCP tools served at `/mcp`. The dashboard at `apps/web` is a thin shell over the `/v1/*` control plane; `/v1` controllers and MCP tools must both stay thin wrappers over the same service methods — logic lives in the service, never in a controller or tool handler.

## Repository layout

Monorepo on pnpm + Turborepo.

- `apps/backend` — NestJS entry that composes `@getmunin/backend-core` with single-tenant `AuthModule`. Port 3001. Exposes `/mcp`, `/auth/*`, `/.well-known/oauth-*`, and the `/v1/*` control plane.
- `apps/web` — Next.js 15 dashboard + landing. Port 3000. Calls `apps/backend` via `/v1/*`.
- `apps/chat-widget` — embeddable browser bundle consumed via `mn_widget_*` keys.
- `packages/backend-core` — shared NestJS modules. Where business logic lives.
- `packages/dashboard-pages` — React pages reused by OSS and cloud webs.
- `packages/{core,db,types,sdk,mcp-toolkit,ui}` — non-Nest building blocks.
- `packages/{agent-host,agent-runtime}` — durable per-org LLM runner that drains the curator queue.
- `packages/widget-voice` — Vapi voice glue.

## Module map (`packages/backend-core/src/modules/`)

| Module | Tools prefix | Notes |
|---|---|---|
| `kb` | `kb_*` | Documents, spaces, hybrid search (BM25 + pgvector), curation candidates. |
| `conv` | `conv_*` | Email / SMS / voice / widget channels via the channel-adapter contract (`packages/backend-core/src/modules/conv/CLAUDE.md`). |
| `crm` | `crm_*` | Contacts, companies, deals, pipelines, segments, merge proposals. |
| `cms` | `cms_*` | Collections, entries, locales, assets, scheduled publishing, public delivery API. |
| `outreach` | `outreach_*` | Propose-only outbound campaigns. Never auto-sends, except journey emails a person set to `auto` when publishing the journey. The org's send rules (`send-rules.ts`, `orgs.settings['outreach.sendRules']`) are the timing floor for every marketing send — campaigns, broadcasts and journeys; journeys and campaigns may only tighten them, replies and transactional messages are exempt. |
| `journeys` | `journeys_*` | Versioned journey graphs that replace campaign follow-up sequences. A journey sends from its own email channel (`journeys.sender_channel_id`) through the outreach outbox, with no campaign: its proposals carry `journey_id` and a null `campaign_id`. Only a journey converted with `journeys_create_from_campaign` keeps a campaign link, and outreach tools can't reconfigure that campaign while it lasts. Replies on a journey's threads belong to the journey. Agents draft, validate and answer agent steps; publishing and approval steps need a signed-in person. |
| `slack` | `slack_*` | Operator bridge: mirrors conversations into Slack threads via a `WebhookDispatcher` sink + `slack_deliveries` queue. Not a `ChannelAdapter`. |
| `teams` | `teams_*` | Operator bridge for Microsoft Teams, same shape as `slack` (sink + `teams_deliveries` queue + worker). Each org brings its own single-tenant bot; inbound activities are Bot Framework JWT-verified. Vendor-neutral bridge pieces live in `modules/operator-bridge/`. |
| `connectors` | `connectors_*` | Plumbing trunk for customer-facing data connectors: encrypted connection storage, vendor-adapter registry, credential testing. Domain modules register adapters here and own the typed read surfaces; live reads only, no vendor data persisted. |
| `commerce` | `commerce_*` | Connector-backed order lookups (Shopify, Magento 2): admin tools take an email; self-service tools bind to the calling end-user's email server-side. |
| `bookings` | `bookings_*` | Connector-backed bookings (Gastroplanner): read + write (availability, create/modify/cancel). Admin tools take an email; self-service tools bind to the calling end-user and enforce per-booking ownership. |
| `seo` | `seo_*` | Connector-backed search-console reads (Bing Webmaster Tools, Google Search Console) plus URL submission where the engine offers it, and BYOK keyword research (DataForSEO). Admin-only — the one connector domain with no self-service half. |
| `curator` | — | Background job queue (`curator_jobs`) running `skill://*` and `task://*` URIs. |
| `web` | — | Website scraper (single `task://web/scrape-website`). |
| `playbooks` | — | Cross-module packaged workflows (skill markdown only, no tools). |

Each module typically has `<mod>.module.ts`, `<mod>.service.ts`, `<mod>.tools.ts`, and a `skills/` directory of markdown procedures.

## Integration architecture

Three integration categories, three homes. Route new "integrate with X" work by asking what X is:

- **Messaging channel** — a surface customers write to us on (email, SMS, voice, widget). Implement a channel adapter in `conv` (contract: `packages/backend-core/src/modules/conv/CLAUDE.md`).
- **Operator bridge** — where our team works (Slack, Microsoft Teams). One root module per vendor. Bridges subscribe to domain events by registering an `EventSink` on `WebhookDispatcher` (`packages/core/src/webhooks.ts`); sinks run inside the emitting transaction and must only enqueue durable work — external I/O belongs in the module's own out-of-band worker. Inbound vendor webhooks are signature-verified public controllers, and inbound actions run through existing module services as the mapped org member. What is not vendor-shaped — the mirrored event list, conversation/parent-state loading, snapshot types, member matching by email — lives in `modules/operator-bridge/` so a new bridge reuses it instead of importing from another vendor's module.

  Teams differs from Slack in where the app lives. Slack is one deployment-level app installed per workspace over OAuth. Azure stopped creating multi-tenant bots after 2025-07-31, so every org registers its own single-tenant bot and Munin stores its app id, Entra tenant and client secret (entered through the credential handoff, never in chat). Consequences worth knowing before touching it:

  - **Inbound auth is a JWT, not an HMAC.** `teams-auth.ts` checks the Bot Connector signature, issuer, `msteams` key endorsement, that the audience is a connected bot (that is how the org is resolved), that the activity's tenant is the bot's own tenant (an activity with no tenant is dropped), and that the token's `serviceurl` claim equals the activity's. A bot only counts as connected once its client secret has been verified against Microsoft and stored: `teams_integrations.app_id` is unique among those rows only (`teams_integrations_app_uq` is a partial index), so an org that types in another org's bot id without its secret cannot claim that bot's traffic.
  - **Outbound calls carry the bot's bearer token to the activity's `serviceUrl`**, so a `serviceUrl` is only ever used after JWT verification *and* against the host allow-list in `teams.constants.ts`. Never call a URL taken from an unverified body.
  - **Thread replies need resource-specific consent.** Without `ChannelMessage.Read.Group` in the manifest (Munin generates the app package) a bot in a channel only sees @mentions.
  - **Rate limits are per channel and shared by all its threads** (roughly 7/s, 8/2 s, 60/30 s, 1 800/h per bot). `TeamsApiClient` paces sends per channel just under each window and the worker defers throttled rows without spending an attempt. A message is capped by its escaped byte length, well under Teams' 100 KB activity limit, and a `413` is terminal so one oversized message cannot stall the conversation's queue.
  - **Email auto-linking is limited to the bot's own tenant.** `teams-user-mapping.service.ts` links a sender to an org member by email or UPN only when the member lookup returns the bot's tenant, a non-guest role and the sender's own Entra object id. Anyone else is told their reply was not sent, with the object id an admin needs for `teams_link_user`.
  - **Card clicks must be answered within Teams' invoke deadline.** `withInvokeDeadline` in `teams-messages.controller.ts` replies "still working" after 20 s and lets the action finish in the background.
  - No per-message author name/icon and no ephemeral messages: mirrored messages name the author in the body, and notices to a sender are visible thread replies with an @mention; card-click refusals answer only the clicker through the invoke response.
- **Connector** — a customer's system of record we answer questions from (Shopify, Magento, Gastroplanner, Bing Webmaster Tools, Google Search Console, DataForSEO). Plumbing lives in the `connectors` trunk module (connection storage, credential encryption, vendor registry, `connectors_*` admin tools); typed read surfaces live in domain modules (`commerce`, `bookings`, `seo`) whose vendor adapters register into the trunk registry. A domain module is a distinct noun with its own contract (orders, bookings, search performance) — never a vendor. Connector data is live: nothing is persisted in Munin. Most domains are read-only; `bookings` also writes (availability + create/modify/cancel) and `seo` submits URLs for recrawl, both directly to the vendor.

  Domains are **not** uniformly customer-facing. `commerce` and `bookings` exist because an end user in a chat widget has a personal stake in them, and both ship a `*.self-service.tools.ts`. `seo` is operator-facing and admin-only: no end user asks about impressions or average position. So `ConnectorDomain` is the storage and registry discriminator, not a promise of a self-service half — which is why the voice self-service gate in `conv/channels/voice-self-service-tools.service.ts` keys off its own map of self-service domains rather than the full union, and why `seo:*` scopes are absent from `SELF_SERVICE_SCOPES` and `CONNECTOR_DOMAIN_SCOPES`.

  `seo` carries two contracts under one domain: `SeoConsoleAdapter` (Bing, Google Search Console — reports on the org's own verified property) and `SeoResearchAdapter` (DataForSEO — paid market data about any keyword or domain, billed to the org's own account). The adapters' `seoRole` tells them apart, and each service passes a `ConnectorCapabilityFilter` (`SEO_CONSOLE` / `SEO_RESEARCH`) to `resolveScope`, so an org with both a console connection and a research connection never hits "multiple active seo connections" on either tool family. Research tools estimate a worst-case cost from the adapter's pricing table and refuse before any HTTP call when it exceeds `maxCostUsd`. Every research result reports `cost.estimatedUsd` and `cost.actualUsd`.

  A domain module normalizes across engines, and where a vendor cannot do something the interface method is *optional* rather than faked: `SeoConsoleAdapter.submitUrls` exists on Bing and not on Google Search Console, and the service reports that plainly instead of pretending. Fields work the same way — `seo_inspect_url` returns nulls for what an engine doesn't expose.

  Credentials come in two shapes. Most vendors are static (an API key or token pasted through the `/connect/credentials` handoff). A vendor that authorizes by redirect instead declares an optional `oauth` capability on its adapter (`ConnectorOAuth`: `authorizeUrl` / `exchangeCode` / `refresh` / `revoke`) and the trunk drives the flow — `connectors_get_authorize_url` mints an HMAC-signed state, `/v1/connectors/oauth/callback` exchanges the code, and `ConnectorOAuthService` owns the tokens.

  Three rules the OAuth path depends on:

  - **`config.oauth` is reserved for the trunk.** Adapters must never read or write it. `buildStoredConfig` returns a whole new config, so the trunk re-attaches the grant afterwards; `publicConfig` is an allow-list, which is what keeps token ciphertext out of DTOs.
  - **A token refresh is a write on a read path.** It runs in its own root-db transaction under `SELECT … FOR UPDATE` on the connection row, re-reading inside the lock so a parallel instance that already refreshed wins, plus an in-process single-flight map. Crucially, marking a connection `expired` must happen in a *separate committed* transaction — doing it inside the transaction you then throw out of rolls the marker back with the error.
  - **An OAuth connection is `pending` until the grant lands**, even when its client secret is already stored, because a client secret alone cannot call the vendor. `credentialState` therefore spans `active | pending | expired | revoked`.

  Self-hosters cannot use Munin's OAuth client, so client id and secret are per-connection config fields rather than deployment env vars. Google Search Console additionally needs `webmasters.readonly`, a sensitive scope: an org's own OAuth client works unverified for accounts it owns, but distributing one to customers requires Google app verification (CASA assessment, privacy policy, demo video).

Operator bridges and connectors both surface in the dashboard on the single Integrations page (`packages/dashboard-pages/src/pages/integrations.tsx`), one section per category, cards under `packages/dashboard-pages/src/components/integrations/`.

## MCP surface

- `@McpTool({ name, audiences, scopes, … })` decorator on Nest provider methods registers the tool. `audiences` gates by caller (admin vs end-user), `scopes` gates by OAuth scope (`kb:read`, `crm:write`, etc.).
- Skill markdown under `<module>/skills/<slug>.md` is auto-loaded by `skill-loader.ts` and surfaced as MCP `resources/list` URIs (`skill://<module>/<slug>`).
- Tool + skill enforcement lives in `packages/mcp-toolkit/src/server.ts`. Scopes are intersected against `actor.scopes` at call time.
- The same `/mcp` serves admin agents (OAuth-authorized) and end-user agents (delegated tokens minted via `delegated-token.controller.ts`).
- **Most tool results are third-party text.** Conversation bodies, CRM fields, imported KB docs and connector records are written by people outside the org, so anything that feeds them to a model must fence them as data. In-house runners use `fenceUntrusted()` from `@getmunin/agent-runtime` (`untrusted.ts` — it escapes the reserved tags so content can't close its own fence); external hosts get the provenance paragraph in the server `instructions` built by `mcp.skill-registry.service.ts`. Capability containment is still the real defense — RLS, the audience gate, and per-skill tool allow-lists — the framing only keeps injected text out of instruction position.
- **The public catalog is deliberately the full surface.** `/v1/public/mcp-tools` and `/v1/public/skills` (and the `docs-fixtures/*.json` behind the docs site) are anonymous and list *every* tool and skill an authenticated admin agent could call, admin/setup ones included. That is the product pitch — customers evaluate what their agents can do before signing up. A review finding that "admin tools are publicly listed" is applying an internal-admin-panel threat model that doesn't fit; push back rather than adding an audience filter. A skill with genuinely sensitive content opts out with `public: false` in its frontmatter; the default stays opt-out, never opt-in.

### Adding a new MCP tool — checklist

Tools are a public product surface and are reviewed for the Anthropic Software Directory (reviewers call every tool with valid params and scan its metadata). Keep new tools correct *and* compliant:

- **Pre-check DB constraints — don't rely on `try/catch`.** A handler runs inside the request's outer tenant transaction, so a unique/FK violation poisons that transaction and the *commit* fails **after** your handler returns — past any in-handler catch — surfacing as a bare `500`. Guard *before* the failing statement: `SELECT` for an existing row (unique), check referencing rows before a delete (FK `restrict`), confirm an FK target exists before insert/update — then `throw new ConflictException('<module>_conflict: …')` / `BadRequestException(...)`. Pattern: `crm_create_pipeline` (unique), `crm_delete_segment` (FK), `conv_assign_conversation` (FK target). Never return a generic 500 — reviewers reject them.
- **Never return `void`/`undefined` from a handler.** `JSON.stringify(undefined)` is `undefined`, which fails the MCP `CallToolResult` schema (`-32602`). Return a small object, e.g. `{ deleted: true, id }`. (Dispatch coalesces void → `null` as a backstop, but return something meaningful.)
- **Annotations are required:** `title` plus exactly one hint — `readOnlyHint: true` for reads, `destructiveHint: true` for anything that writes/updates/deletes (read-only tools auto-run; destructive tools always prompt). Tool `name` ≤ 64 chars.
- **Split read and write.** No tool that both reads and mutates, and no catch-all `method`-style param; keep `create` / `update` / `delete` as separate tools. One deliberate exception, and the verb is what marks it: a `<module>_configure_*` tool creates *or* updates in one call, keyed by an optional id (`conv_configure_email_channel`, `conv_configure_voice_sms_channel`). Only reach for it when create and update really are the same write, and never when create produces something unrepeatable — a tool that mints a one-time secret stays its own `create` (`conv_create_widget_channel`), because otherwise the return shape changes depending on whether an argument was passed, and a re-call is ambiguous about whether to rotate the secret.
- **Description = what it does and when to use it**, matching actual behavior. Don't tell Claude how to behave, don't direct it to call other tools, no hidden/encoded instructions — those are auto-rejected as prompt-injection.
- **Zod input schema** for every input (drives validation + the published JSON schema); set `audiences` (admin vs end-user) and `scopes` (`<module>:read` / `<module>:write`).
- **DB touch?** migration + RLS policy + per-module SQL (see Conventions).
- **Test the conflict/validation paths, not just the happy path** (`*.test.ts` / `*.integration.test.ts`). To exercise the whole surface locally, drive `/mcp` with an admin key (`mn_admin_*`) over JSON-RPC and assert no `500`/`-32602`.

## Persistence

- Postgres + pgvector. Schema in `packages/db/src/schema.ts`, migrations in `packages/db/drizzle/`. RLS policies in `packages/db/src/sql/rls.sql` (one policy per table, gated by the `app.org_id` and `app.bypass_rls` GUCs that `TenancyInterceptor` sets per request).
- Application connects as the non-superuser `munin_app` role so RLS actually applies; superusers bypass RLS.
- All writes flow through the tenancy interceptor — never set GUCs by hand.

## Auth + tenancy

- BetterAuth for sessions + sign-in. OAuth 2.1 dynamic client registration via `@better-auth/oauth-provider`, MCP discovery via `OAuthResourceController` + the `/.well-known/oauth-*` endpoints.
- API keys (`mn_*`) for service-to-service and widget callers; their hashing is peppered by `MUNIN_KEY_PEPPER`.
- Secrets at rest (LLM API keys, IMAP/SMTP passwords, etc.) are pgcrypto-encrypted using `MUNIN_ENCRYPTION_KEY`. Encrypt/decrypt SQL lives in `@getmunin/core` (`encryptSecretSql` / `decryptSecretSql`).

## Conventions

- TypeScript strict everywhere. Path-style absolute imports inside packages.
- Branch names: `<type>/<kebab-summary>`, where `type` is one of `feat|fix|chore|docs|refactor|test|ci|perf|build|revert` (same set as Conventional Commits) — e.g. `feat/website-import-reconcile`, `fix/redos-tag-strip`, `chore/bump-getmunin-4.51.0`. Branch from `main`. Tool-generated branches (`changeset-release/main`) are exempt. Enforced by the `.husky/pre-push` hook.
- **Fixture data must never identify a real person.** Fixtures, changesets, commit messages and PR bodies are published surfaces — they reach tarballs, changelogs, release notes and pull request descriptions, and not all of those can be retracted later. Email addresses use a reserved domain (`.test`, `.example`, `.invalid`, or `example.com`/`example.no`); names use obvious placeholders (`Ola Nordmann`, `Kari Nordmann`, `Acme`, `Globex`); hostnames follow the same rule, because a customer's own domain names them just as surely as their address does. Phone numbers must come from a block no operator can assign: a national number starting `0` (most plans strip the trunk prefix, so `+4712345678` is safe while `+4791234567` may be someone real), NANP `555-0100`–`555-0199`, or the Ofcom drama ranges for `+44`.

  One detector in `scripts/lib/pii.mjs` backs four gates, so a rule fixed once is fixed everywhere: `scripts/check-fixture-pii.mjs` over tracked files (pre-commit + CI), `scripts/check-pii-text.mjs` over the commit message (`.husky/commit-msg`) and over the PR title and body (CI), and `scripts/claude-pii-hook.mjs` as a `PreToolUse` hook wired in `.claude/settings.json`. The hook is the one that fires *first* — it inspects what an agent is about to write before the write happens, covering `Write`, `Edit`, and the `Bash` commands that write repo files or publish (`git commit`, `gh pr create`). Reads are deliberately untouched: querying real data to diagnose something is the point, and only the flow back into the repo is blocked. Its three allow-lists (`ALLOWED_DOMAINS`, `ALLOWED_HOSTS`, `ALLOWED_REAL_SHAPED_PHONES`) are the review checkpoint — adding an entry should be a deliberate decision with a stated reason.

  What it cannot see: a person's name, a phone number written without its `+`, prose describing a real account, and anything inside an image. Data pulled from a live tenant is context to read and reason about, not content to paste — restate findings in your own words with placeholder values, and the checks stay a backstop rather than the only defence.
- **No new comments in TS/JS.** Not JSDoc, not a one-liner above a tricky branch, not in tests — "but this explains a non-obvious *why*" is not an exception. Put the why in the changeset, the PR body, or a test name that encodes the invariant. Comments the repo already has stay; the rule is about comments you add. `packages/db/src/sql/*.sql` and migrations are the one exception — they keep their section headers and policy rationale.
- No `as unknown as` double casts. When a class only needs one or two methods of a dependency, declare a narrow interface, type the constructor param as that interface (the concrete class satisfies it structurally, the `@Inject` token stays the class), and type test stubs as the interface too.
- Zod schemas for all MCP tool inputs and external boundaries.
- **A thrown error is only translatable if its body carries a `code`.** `packages/dashboard-pages/src/api.ts` reads a top-level `code` off the JSON error body and `i18n/translate-error.ts` looks it up under `errors.<code>`, falling back to the raw English `message`. So `throw new BadRequestException('<module>_invalid: …')` reaches the dashboard untranslated, while `throw new BadRequestException({ message: '<module>_invalid: …', code: '<module>_invalid' })` reaches it translated (pattern: `control/cms-drafts.controller.ts`). Add the `code` **and** an `errors.<code>` entry to both `messages/en.json` and `messages/nb.json` only when a dashboard user can actually trigger the error — an upload over the size cap, a concurrent edit, a stale option in a select. Agent- and API-facing validation stays a plain string throw; most of the ~25 code-shaped messages in `backend-core` deliberately have no i18n key. Either way keep the `<code>: …` prefix in the message so agents and direct API callers get a machine-readable string.
- Tests live alongside source (`*.test.ts`, `*.integration.test.ts`). Integration tests gate on `TEST_DATABASE_URL`.
- **Dashboard layout rules (Threll 2.0).** Settings pages pick their width by content: data people scan across columns (members, keys, logs, usage) is a `SettingsTable` in `SettingsColumn full`; forms and rows of settings stay in the default 680px `SettingsColumn`. Collections of things you connect and configure one by one — channels and integrations — are a `SettingsCards` grid of `SettingsCard`s (grey `bg-card` fill, icon on a white tile) in `SettingsColumn full`, auto-filling columns of at least 18rem so wide screens show more cards, with the same text-link actions as a row. Row interactions follow one rule: a row that opens a page of its own is clickable across its whole width with a grey hover fill, its name kept as a real link (journeys, inbox, review); a row with actions in place uses quiet text links (`SettingsRowAction`, `tone="destructive"` for removals) at its right end, in tables as well as rows. Outline and filled buttons belong in section headers, dialog footers and forms, never inside a row. Copy is plain and to the point — no raven metaphors or wordplay. A settings page's title is its nav label (`Kanaler`), and the eyebrow above it names only the group (`Arbeidsområde`, `Tilgang`, `Overvåking`) so the two never repeat; the description is one sentence saying what the page controls, with warnings left to the dialog where they apply. The work lists (Conversations, Review) are the exception: their list column has no hero at all, because the top bar already names the page and every pixel above the first row is a row not seen. `ConsoleListHeader` renders only a screen-reader `h1` and the list's tools (search, filters, the pill tabs, and a sort order you click to reverse: `ConsoleSortToggle` in `ConsolePillTabs` `aside`); the title and the explanation live in the empty state instead (`ConsoleListEmpty tone="welcome"`), where there is room to read them. Cards and notes never get a coloured left border — use a grey sunken tile (`bg-paper-deep`) with an icon. Mono is for figures and machine identifiers (counts, percentages, latency, key prefixes, ids, model names); dates, times, email addresses and labels are sans — `SettingsTableCell tone="meta"` for a quiet date column, `ContactLine` for a name and address, and `Figure` when a mono number carries a unit (`62 %`, `16 ms`) so the unit sits tight in sans.
- **React component tests are `*.test.tsx` in `packages/dashboard-pages`.** Its `vitest.config.ts` runs two projects: `logic` (`*.test.ts`, node environment) and `components` (`*.test.tsx`, happy-dom) — the split exists because `setup-gate.test.ts` and `type-floor.test.ts` break under a DOM global. `src/test/render.tsx` wraps a component in `StrictMode` + `NextIntlClientProvider` (the real `messages/en.json`) + `ConfirmDialogProvider`; `src/test/inbox-fixtures.ts` builds `ConversationDetail` / `QueueItemDto` and a full `QueueController` stub. StrictMode is deliberate: double-invoked effects are what turn a render-time state mirror (`replyRef.current = reply` in `conversation-pane.tsx`) into a test failure instead of a customer-visible one. Reach for a component test only where commit ordering or effect interaction *is* the logic — presentational `.tsx` stays untested on purpose, and anything expressible as a pure helper still belongs in a helper with a `*.test.ts`.
- **A `loading.tsx` above a page that calls `notFound()` turns its 404 into a 200.** Rendering a Suspense fallback commits the response to `200 OK` before the page resolves, so a `notFound()` fired below the boundary can no longer set a status — Next only injects `<meta name="robots" content="noindex">` into the already-streaming HTML. `apps/web/app/[locale]/loading.tsx` did this to `/docs/skills/[...slug]`, which answered 200 with "This page could not be found" until it was removed; the trees that actually need a route-transition fallback keep their own (`(auth)/`, `dashboard/`, `dashboard/settings/`), and the segments left under the root boundary render synchronously or are client components with their own spinner. Before adding a `loading.tsx`, check that nothing under it calls `notFound()`; before adding a `notFound()`, check for a `loading.tsx` above it. `apps/web/e2e/not-found.spec.ts` guards the docs-skills case.
- **Formatting is `eslint --fix`, not Prettier.** There's a `.prettierrc`, but nothing enforces it: `packages/eslint-config` uses `eslint-config-prettier` (which only disables conflicting rules) and `lint-staged.config.mjs` runs `eslint --fix` per package. Don't run `prettier --write` to tidy an edit — it reformats already-committed lines and buries the real change in churn. Match the surrounding style instead.
- New features that touch DB → migration + RLS policy + per-module SQL in `packages/db/src/sql/<module>.sql`.
- Migrations: `drizzle-kit generate` assigns a random `NNNN_adjective_noun` name — always rename the `.sql` file (and its `meta/NNNN_snapshot.json` + the `_journal.json` tag) to a meaningful `NNNN_<what_it_does>.sql`, e.g. `0048_cms_asset_references.sql`.
- Always smoke-test a migration against a throwaway local DB before opening the PR — especially any data backfill. Create a scratch DB on the local Postgres (`docker-postgres-1`), `MUNIN_MIGRATE_URL=… pnpm -F @getmunin/db db:migrate`, seed representative pre-existing rows, run the backfill, and assert the result. A backfill that only ran against an empty DB is untested. Smoke-test against a DB **already at the previous migration**, not a fresh one — the failure below only shows up on an existing deploy. Note: data migrations that read FORCE-RLS tables must `set_config('app.bypass_rls','on',true)` — verify by querying as the non-superuser `munin_app` role (a superuser connection bypasses RLS and hides the bug).
- **The `_journal.json` `when` timestamp must strictly increase with `idx`.** Drizzle applies a migration only if its `when` beats the newest one already recorded in the target DB, so a migration whose `when` is *lower* than its predecessor's is silently skipped on every DB past that point — while a fresh CI database applies everything in `idx` order and looks green. Renaming or regenerating a migration is exactly when a bad timestamp sneaks in. This shipped once (0048 `cms_asset_references`) and killed the 4.62.0 deploy with `relation … does not exist`. `packages/db/src/migrations-journal.test.ts` now guards it; also write migrations idempotently (`CREATE … IF NOT EXISTS`, backfill only when empty) so a corrected timestamp can re-run harmlessly.
- Changesets: `.changeset/config.json` ignores `@getmunin/{backend,web,eslint-config,tsconfig}` — they ship from the release tag, not the registry. **One changeset file may not list an ignored package alongside a published one**; `changeset version` fails with "Mixed changesets that contain both ignored and not ignored packages are not allowed". Touching both `apps/web` and a published package? Declare only the published ones — the app's changes still ship with the commit, they just don't earn a version bump.
- Lockfile change (even a devDep) → the pre-commit hook regenerates `THIRD_PARTY_LICENSES.md`, and CI's `license policy` job byte-compares a fresh generation. Regenerate from a clean `pnpm install --frozen-lockfile`; a dev-polluted `node_modules` produces "_No LICENSE file shipped_" placeholders that diverge from CI. The check prints its diff — read it before assuming the file is stale.

## Common dev commands

```sh
pnpm install                                # workspace install
docker compose up                           # full stack (db + backend + web; agent runner runs in-process in backend)
pnpm dev                                    # run backend + web in dev mode
pnpm typecheck                              # workspace typecheck
pnpm -F @getmunin/backend-core test         # backend-core test suite (needs TEST_DATABASE_URL)
pnpm test:coverage                          # aggregated v8 coverage across all packages (needs TEST_DATABASE_URL); scope with a name, e.g. test:coverage backend-core
pnpm -F @getmunin/backend-core docs:generate # regen openapi.json + docs-fixtures
pnpm changeset                              # author a changeset before merging
```

## Testing /mcp against claude.ai (local server as a custom connector)

claude.ai custom connectors need OAuth discovery (`/.well-known/oauth-*`), dynamic client registration, the `/mcp` endpoint, and the login/consent pages all on **one public https origin**. Locally that means a path-routing proxy in front of backend (3001) + web (3000), exposed through a tunnel:

```sh
pnpm dev                                            # backend :3001 + web :3000
node scripts/claude-connector-proxy.mjs             # single origin on :8088
cloudflared tunnel --url http://localhost:8088      # prints https://<name>.trycloudflare.com
```

Then set in `.env` and restart the backend (it re-reads `.env` on every `--watch` restart; real env vars win over the file):

- `MUNIN_PUBLIC_URL=https://<tunnel>`
- `NEXT_PUBLIC_MCP_URL=https://<tunnel>/mcp` — drives the OAuth discovery documents.
- `NEXT_PUBLIC_AUTH_URL=https://<tunnel>` — **required, no path**. BetterAuth's baseUrl falls back to `NEXT_PUBLIC_MCP_URL`, and the `/mcp` path segment breaks its route matching: every `/auth/*` route 404s and claude.ai reports "Couldn't register with …'s sign-in service".
- `MUNIN_AUTH_TRUSTED_ORIGINS=…,https://<tunnel>`
- `MUNIN_WEB_URL=https://<tunnel>` — **required, and easy to miss.** BetterAuth builds the login and consent page URLs from `webBaseUrl ?? trustedOrigins[0] ?? baseUrl` (`packages/backend-core/src/auth/auth-factory.ts`). Leave it unset and `/auth/oauth2/authorize` redirects the OAuth flow to `http://localhost:3000/login`, so the connector's sign-in step lands on the Next dev server directly (locale-negotiated, e.g. `/nb/login`) instead of coming back through the tunnel. Everything else — discovery, registration, `/mcp` — looks perfectly healthy. Also feeds Slack links, invitation emails and credential handoff.
- `MUNIN_STORAGE_LOCAL_BASE_URL=https://<tunnel>/static/assets` if you exercise CMS assets on local disk storage; it defaults to `http://localhost:3001/static/assets`, which an https page won't load.
- `MUNIN_INBOUND_POLL_WORKER_DISABLED=1` if you seed email channels without a real mailbox — the poll worker auto-deactivates channels after repeated failures, which then fails outreach approvals with `channel … is not active`.

**`apps/web` never sees the workspace-root `.env`.** Next only reads `.env*` from its own project directory and there is none, so `NEXT_PUBLIC_API_URL` falls back to `http://localhost:3001` (`packages/dashboard-pages/src/api.ts`, `auth-client.ts`) — an https page calling http, which the browser blocks. The login form then reports "Couldn't reach the server" while the backend is perfectly healthy and `/auth/sign-in/email` answers fine through the proxy. Write `apps/web/.env.local` (gitignored) with `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_AUTH_URL` and `NEXT_PUBLIC_MCP_URL` pointed at the tunnel, and/or export them in the shell that runs `pnpm dev`; setting them only in the root `.env` fixes the backend and silently leaves the browser on localhost. Restart web after changing them — the values are inlined at compile time. Don't try to confirm the baked value by grepping the login HTML: `NEXT_PUBLIC_*` lands in Turbopack's lazily-served JS chunks, not the server-rendered markup.

Two more local-rig facts:

- The dev database is `munin_dev`, not `munin`. After switching branches run `MUNIN_MIGRATE_URL=postgres://munin:munin@localhost:5432/munin_dev pnpm -F @getmunin/db db:migrate`, or the backend crash-loops on missing tables and the tunnel serves 502s that look like proxy faults.
- Any `MUNIN_PUBLIC_URL` / `NEXT_PUBLIC_*_URL` in the root `.env` — tunnel values *or plain localhost* — makes ~9 `src/oauth/*` tests fail locally with `ERR_JWT_CLAIM_VALIDATION_FAILED` and metadata mismatches. `packages/backend-core/test-env.ts` loads the file and its values win over what the tests set themselves. Not a regression, and CI is clean: `mv .env .env.bak` for the run.

In claude.ai: Settings → Connectors → Add custom connector → `https://<tunnel>/mcp`, then sign in through the local dashboard when prompted. For headless smoke tests skip OAuth entirely: create an admin key (`mn_admin_*`) and drive `/mcp` over JSON-RPC with `Authorization: Bearer`.

MCP Apps (`ui://` panels) specifics:

- Hosts cache `ui://` resources **per URI** and tell the model "the widget rendered" even when the iframe stays blank — serve panels under content-addressed URIs (see `inspector.resource.ts`) so rebuilds bust the cache.
- An app that never completes `App.connect()` renders nothing, silently. Don't import the ext-apps SDK from esm.sh (its `zod/v4` shim drops named exports and the SDK throws at import time inside the iframe); bundle the SDK, or use jsdelivr `+esm` for inline spikes.
- Tool results over ~150k characters abort widget rendering — keep list-tool payloads bounded.
- **The panel can't know which tool produced its result** — `@modelcontextprotocol/ext-apps` delivers the content and the arguments, never the tool name — so `packages/inspector-app/src/app.tsx` routes to views by payload *shape*, using the guards in `types.ts`. A new view therefore needs a shape-distinguishable payload (a key no other tool returns, like `proposedTargetSpaceSlug` or `utmSource`) and a guard that stays mutually exclusive with the others. Every list guard requires a non-empty array: `[]` is ambiguous across every list tool, so it renders the neutral empty state instead of guessing.
- Tools can declare `_meta: { ui: { visibility: ['app'] } }` to be callable **only from the panel** — Apps-capable hosts hide them from the model, so the action requires a human click (e.g. `outreach_approve_proposal`). This is host-enforced: hosts without MCP Apps still expose the tool normally, so keep `destructiveHint`, scopes, and service-level state checks as the real backstops. The panel and the model share one credential per session — scopes cannot separate them.

## Skill and task URI naming

Conventions for `skill://*` markdown under `packages/backend-core/src/modules/*/skills/` and `task://*` URIs in `packages/types/src/job-catalog.ts`.

A feature an agent operates isn't done until a skill describes it. The skill markdown *is* the agent-facing UI here, so treat adding or extending one as a first-class deliverable of the feature — not a follow-up — and regenerate fixtures with `pnpm -F @getmunin/backend-core docs:generate`.

Because a tool name in a skill is a promise an agent will try to keep, `scripts/check-skill-tool-refs.mjs` (pre-commit + CI) fails on a prefixed snake_case name that matches no `@McpTool` and appears nowhere in non-test source — which is what tells a renamed tool apart from an error code or a table name. A name in a `"name": "…"` call position must be a real tool, full stop. Its two allow-lists are keyed by reason: `ALLOWED_MISSING_TOOLS` for a tool a skill names *to say it doesn't exist*, `NOT_TOOL_NAMES` for prefixed identifiers that were never tools. Renaming a tool means grepping the skills, not just the code.

### Slug

- **verb-object[-qualifier]**, lowercase, hyphen-separated.
- Imperative: `setup-email-channel`, `import-and-score-leads`, `publish-entry`, `escalate-to-human`.
- No vague nouns: `hygiene`, `curation`, `workflow`, `draft`, `onboarding` (use `clean-contact-data`, `review-content`, `publish-entry`, `draft-initial-email`, `create-first-space`).
- No module name in the slug — the path already namespaces it (`kb/curation` was redundant; `kb/review-content` is enough).
- Filename = `<slug>.md` and **must match** the URI segment. The loader derives the URI from the path: `<module>/skills/<slug>.md` → `skill://<module>/<slug>`.

### Title (frontmatter `title:`)

- Plain-English, task-shaped: "Set up an email channel", "Import and score leads", "Publish a CMS entry".
- Don't repeat the product name (`Munin`, `CMS`, `KB`, `CRM`) unless it disambiguates against a generic word ("Set up a chat widget" is fine; "CMS entry publish workflow" is not).
- Sentence-case, no trailing period.
- First H1 inside the body should match the title.

### Exception — `playbooks/*`

Playbooks are intentionally noun-led ("Customer acquisition", "Support desk launch", "Publish and distribute") — they name a packaged workflow rather than a single action. Keep that style.

### Renaming a slug

Code consumers of skill URIs live in:

- `packages/types/src/job-catalog.ts` — `KNOWN_SKILL_URIS`, `TIER_BY_URI`, `TOOLS_BY_URI`, and `WEB_SCRAPE_SITE_TASK_URI`.
- `packages/backend-core/src/modules/curator/curator-scheduler.service.ts` — scheduled `jobUri` constants.
- `packages/backend-core/src/modules/conv/conv.service.ts` — dispatch sites for draft / curation / extraction jobs.
- `packages/backend-core/src/modules/{kb,crm}/*.tools.ts` — `skill://...` references inside MCP tool descriptions.
- `packages/dashboard-pages/src/pages/ai-settings.tsx` and `packages/dashboard-pages/src/components/agent-config/website-import-card.tsx` — UI references.
- `packages/agent-runtime/src/*.test.ts` — fixtures.
- Cross-references in other `skills/*.md` files (`skill://<module>/<old-slug>` body links).

Persisted `curator_jobs.job_uri` rows need a `UPDATE … WHERE job_uri = '<old>'` migration alongside.

After renaming, regenerate fixtures with `pnpm -F @getmunin/backend-core docs:generate`.
