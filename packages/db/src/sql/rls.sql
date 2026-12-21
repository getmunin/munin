-- ============================================================================
-- Munin RLS policies (dual-scope: org_id always, end_user_id when delegated).
-- Applied during migrations (M0.3) by the migrate runner, after Drizzle's
-- schema migration.
--
-- Defense-in-depth: app-layer Drizzle queries also filter by org_id and (when
-- relevant) end_user_id; these policies are the second line of defense.
--
-- Activation pattern (NestJS TenancyInterceptor, per request):
--   BEGIN;
--     SELECT set_config('app.org_id',      '<org_xxx>', true);
--     SELECT set_config('app.end_user_id', '<eu_xxx>',  true);  -- delegated only
--     ... query ...
--   COMMIT;
--
-- Critical pooler note: when running behind a transaction-mode connection
-- pooler (PgBouncer in transaction mode, etc.), the third arg `true`
-- (transaction-local) is required so the GUCs scope to the request.
--
-- This file is idempotent — every CREATE OR REPLACE / DROP IF EXISTS — so
-- re-running it on an upgrade does not error.
-- ============================================================================

-- ───────────────────────── helper functions ────────────────────────────────

CREATE OR REPLACE FUNCTION app_org_id() RETURNS text
  LANGUAGE sql STABLE PARALLEL SAFE
  AS $$ SELECT COALESCE(current_setting('app.org_id', true), ''); $$;

CREATE OR REPLACE FUNCTION app_end_user_id() RETURNS text
  LANGUAGE sql STABLE PARALLEL SAFE
  AS $$ SELECT COALESCE(current_setting('app.end_user_id', true), ''); $$;

CREATE OR REPLACE FUNCTION app_bypass_rls() RETURNS bool
  LANGUAGE sql STABLE PARALLEL SAFE
  AS $$ SELECT COALESCE(current_setting('app.bypass_rls', true), 'off') = 'on'; $$;

-- KB spaces the current end-user caller is confined to, from the channel its
-- conversation arrived on (conv_channel_kb_spaces). NULL means unrestricted —
-- the GUC is unset, or the channel has no space bindings.
CREATE OR REPLACE FUNCTION app_kb_space_ids() RETURNS text[]
  LANGUAGE sql STABLE PARALLEL SAFE
  AS $$ SELECT string_to_array(NULLIF(current_setting('app.kb_space_ids', true), ''), ','); $$;

-- ───────────────────────── policy template ─────────────────────────────────
--
-- For org-scoped tables: tenant_isolation policy
--   - allow when bypass_rls is on (admin / migration / job)
--   - else require org_id matches the GUC
--
-- For tables that ALSO carry end_user_id (e.g. tokens, conversations, messages):
--   tenant_and_end_user_isolation policy
--   - same as above, plus when app_end_user_id is non-empty,
--     require end_user_id matches
--
-- We re-create policies after dropping any existing ones with the same name
-- so this script is idempotent across upgrades.
-- ───────────────────────────────────────────────────────────────────────────

-- ───────────────────────── orgs ────────────────────────────────────────────
ALTER TABLE orgs ENABLE ROW LEVEL SECURITY;
ALTER TABLE orgs FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON orgs;
CREATE POLICY tenant_isolation ON orgs
  USING (app_bypass_rls() OR id = app_org_id())
  WITH CHECK (app_bypass_rls() OR id = app_org_id());

-- ───────────────────────── end_users ───────────────────────────────────────
ALTER TABLE end_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE end_users FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON end_users;
CREATE POLICY tenant_isolation ON end_users
  USING (
    app_bypass_rls()
    OR (
      org_id = app_org_id()
      AND (app_end_user_id() = '' OR id = app_end_user_id())
    )
  )
  WITH CHECK (app_bypass_rls() OR org_id = app_org_id());

-- ───────────────────────── assistants ──────────────────────────────────────
ALTER TABLE assistants ENABLE ROW LEVEL SECURITY;
ALTER TABLE assistants FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON assistants;
CREATE POLICY tenant_isolation ON assistants
  USING (app_bypass_rls() OR org_id = app_org_id())
  WITH CHECK (app_bypass_rls() OR org_id = app_org_id());

-- ───────────────────────── tokens ──────────────────────────────────────────
-- Tokens carry both org_id and (sometimes) end_user_id. End-user agents can
-- only see their own token row.
ALTER TABLE tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE tokens FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON tokens;
CREATE POLICY tenant_isolation ON tokens
  USING (
    app_bypass_rls()
    OR (
      org_id = app_org_id()
      AND (app_end_user_id() = '' OR end_user_id = app_end_user_id())
    )
  )
  WITH CHECK (app_bypass_rls() OR org_id = app_org_id());

-- ───────────────────────── api_keys ────────────────────────────────────────
-- Admin API keys are org-scoped: visible to the org they belong to.
ALTER TABLE api_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE api_keys FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON api_keys;
CREATE POLICY tenant_isolation ON api_keys
  USING (app_bypass_rls() OR (org_id IS NOT NULL AND org_id = app_org_id()))
  WITH CHECK (app_bypass_rls() OR (org_id IS NOT NULL AND org_id = app_org_id()));

-- ───────────────────────── audit_log ───────────────────────────────────────
ALTER TABLE audit_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_log FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON audit_log;
CREATE POLICY tenant_isolation ON audit_log
  USING (app_bypass_rls() OR org_id = app_org_id())
  WITH CHECK (app_bypass_rls() OR org_id = app_org_id());

-- ───────────────────────── events ──────────────────────────────────────────
ALTER TABLE events ENABLE ROW LEVEL SECURITY;
ALTER TABLE events FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON events;
CREATE POLICY tenant_isolation ON events
  USING (app_bypass_rls() OR org_id = app_org_id())
  WITH CHECK (app_bypass_rls() OR org_id = app_org_id());

-- ───────────────────────── claims ──────────────────────────────────────────
ALTER TABLE claims ENABLE ROW LEVEL SECURITY;
ALTER TABLE claims FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON claims;
CREATE POLICY tenant_isolation ON claims
  USING (app_bypass_rls() OR org_id = app_org_id())
  WITH CHECK (app_bypass_rls() OR org_id = app_org_id());

-- ───────────────────────── webhooks ────────────────────────────────────────
ALTER TABLE webhooks ENABLE ROW LEVEL SECURITY;
ALTER TABLE webhooks FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON webhooks;
CREATE POLICY tenant_isolation ON webhooks
  USING (app_bypass_rls() OR org_id = app_org_id())
  WITH CHECK (app_bypass_rls() OR org_id = app_org_id());

-- ───────────────────────── webhook_deliveries ──────────────────────────────
-- No org_id column; constrained transitively via webhook_id.
-- We use a sub-select policy so deliveries inherit their webhook's tenancy.
ALTER TABLE webhook_deliveries ENABLE ROW LEVEL SECURITY;
ALTER TABLE webhook_deliveries FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON webhook_deliveries;
CREATE POLICY tenant_isolation ON webhook_deliveries
  USING (
    app_bypass_rls()
    OR EXISTS (
      SELECT 1 FROM webhooks w
      WHERE w.id = webhook_deliveries.webhook_id
        AND w.org_id = app_org_id()
    )
  );

-- ───────────────────────── rate_limit_counters ─────────────────────────────
ALTER TABLE rate_limit_counters ENABLE ROW LEVEL SECURITY;
ALTER TABLE rate_limit_counters FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON rate_limit_counters;
CREATE POLICY tenant_isolation ON rate_limit_counters
  USING (app_bypass_rls() OR org_id = app_org_id())
  WITH CHECK (app_bypass_rls() OR org_id = app_org_id());

-- ───────────────────────── org_invitations ─────────────────────────────────
-- Members-management surface; org-scoped, admin-only. The accept-invite
-- endpoint reads via service-role bypass since the invitee isn't yet a
-- member of the target org and can't satisfy the GUC.
ALTER TABLE org_invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE org_invitations FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON org_invitations;
CREATE POLICY tenant_isolation ON org_invitations
  USING (app_bypass_rls() OR org_id = app_org_id())
  WITH CHECK (app_bypass_rls() OR org_id = app_org_id());

-- ───────────────────────── curator_jobs ───────────────────────────────────
-- Org-scoped queue rows. Admin-only surface. End-user contexts (which set
-- app.end_user_id) must NOT see queue rows even though they share the org.
ALTER TABLE curator_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE curator_jobs FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON curator_jobs;
CREATE POLICY tenant_isolation ON curator_jobs
  USING (
    app_bypass_rls()
    OR (org_id = app_org_id() AND app_end_user_id() = '')
  )
  WITH CHECK (app_bypass_rls() OR org_id = app_org_id());

-- ───────────────────────── feedback_outbox ─────────────────────────────────
-- Feedback items, gated by org admin approval before forwarding to Munin's
-- cloud roadmap. Decided items stay as the record behind the console's Decided
-- tab. Org-scoped, no end-user delegation.
ALTER TABLE feedback_outbox ENABLE ROW LEVEL SECURITY;
ALTER TABLE feedback_outbox FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON feedback_outbox;
CREATE POLICY tenant_isolation ON feedback_outbox
  USING (app_bypass_rls() OR org_id = app_org_id())
  WITH CHECK (app_bypass_rls() OR org_id = app_org_id());

-- ───────────────────────── org_alerts ──────────────────────────────────────
-- Org-scoped operational alerts. Admin-only (no end-user audience). Writers
-- across modules call AlertsService which sets tenancy GUCs before insert.
--
-- `user_id` (nullable; NULL = org-scoped) narrows an alert to a single org
-- member — used by integrations whose credentials are per-person, where only
-- that member can act on the failure. RLS deliberately does NOT enforce that
-- narrowing: the GUCs carry org and end-user identity, and an end user is a
-- customer, not an org member, so there is no member identity to key a policy
-- on. Per-member visibility is filtered in AlertsService against
-- actor.userId. Tenant isolation below remains the boundary RLS defends.
ALTER TABLE org_alerts ENABLE ROW LEVEL SECURITY;
ALTER TABLE org_alerts FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON org_alerts;
CREATE POLICY tenant_isolation ON org_alerts
  USING (app_bypass_rls() OR org_id = app_org_id())
  WITH CHECK (app_bypass_rls() OR org_id = app_org_id());

-- ───────────────────────── social_post_drafts ──────────────────────────────
-- Social post drafts awaiting a human decision. Admin-only: an end user has no
-- business reading what the org is about to publish about itself, so delegated
-- end-user sessions are excluded even when the org matches.
ALTER TABLE social_post_drafts ENABLE ROW LEVEL SECURITY;
ALTER TABLE social_post_drafts FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON social_post_drafts;
CREATE POLICY tenant_isolation ON social_post_drafts
  USING (app_bypass_rls() OR (org_id = app_org_id() AND app_end_user_id() = ''))
  WITH CHECK (app_bypass_rls() OR (org_id = app_org_id() AND app_end_user_id() = ''));

-- ───────────────────────── social_platform_apps ────────────────────────────
-- The org's OAuth client for a social platform. Admin-only on both sides: the
-- client secret is pgcrypto-encrypted, but an end-user session has no reason
-- to see even the client id.
ALTER TABLE social_platform_apps ENABLE ROW LEVEL SECURITY;
ALTER TABLE social_platform_apps FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON social_platform_apps;
CREATE POLICY tenant_isolation ON social_platform_apps
  USING (app_bypass_rls() OR (org_id = app_org_id() AND app_end_user_id() = ''))
  WITH CHECK (app_bypass_rls() OR (org_id = app_org_id() AND app_end_user_id() = ''));

-- ───────────────────────── social_accounts ─────────────────────────────────
-- A member's grant on a social platform. Org-scoped rather than user-scoped:
-- colleagues need to see who in the org can post so a draft can be routed to
-- them, and the review queue shows that list. The tokens are encrypted and the
-- service never returns them in a DTO, so org-wide visibility of the row does
-- not mean org-wide use of the grant — publishing checks the acting user.
--
-- The OAuth callback and the expiry sweep both run under app_bypass_rls on a
-- service-role connection, so this policy governs the dashboard read paths.
ALTER TABLE social_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE social_accounts FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON social_accounts;
CREATE POLICY tenant_isolation ON social_accounts
  USING (app_bypass_rls() OR (org_id = app_org_id() AND app_end_user_id() = ''))
  WITH CHECK (app_bypass_rls() OR (org_id = app_org_id() AND app_end_user_id() = ''));

-- ───────────────────────── social_pending_grants ───────────────────────────
-- An authorization that has landed but has not yet been bound to a Page. Holds
-- the encrypted owner token only, for the minutes between the OAuth callback
-- and the person picking which Page to post as.
--
-- Scoped org-wide like social_accounts because there is no user-id GUC to
-- narrow it with; the service filters by user_id on every read, and a row is
-- useless to a colleague anyway -- the token is never returned in a DTO, and
-- selecting a Page writes an account row owned by the person who authorized.
-- End-user sessions are excluded outright.
ALTER TABLE social_pending_grants ENABLE ROW LEVEL SECURITY;
ALTER TABLE social_pending_grants FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON social_pending_grants;
CREATE POLICY tenant_isolation ON social_pending_grants
  USING (app_bypass_rls() OR (org_id = app_org_id() AND app_end_user_id() = ''))
  WITH CHECK (app_bypass_rls() OR (org_id = app_org_id() AND app_end_user_id() = ''));
-- ───────────────────────── alert_notifications ─────────────────────────────
-- Queue of alert emails awaiting delivery. Org-scoped like the alerts it
-- references. The drain worker connects with the service role (bypass_rls is
-- set at the pool level), so this policy governs the enqueue path inside the
-- emitting request transaction rather than the worker's own reads.
ALTER TABLE alert_notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE alert_notifications FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON alert_notifications;
CREATE POLICY tenant_isolation ON alert_notifications
  USING (app_bypass_rls() OR org_id = app_org_id())
  WITH CHECK (app_bypass_rls() OR org_id = app_org_id());

-- ───────────────────────── push_devices / push_deliveries ─────────────────
-- Phones that asked for notifications, and the queue of notifications to send
-- them. A signed-in member registers a phone inside their own org. End users
-- never see either table. The worker drains the queue with the service role.
ALTER TABLE push_devices ENABLE ROW LEVEL SECURITY;
ALTER TABLE push_devices FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON push_devices;
CREATE POLICY tenant_isolation ON push_devices
  USING (app_bypass_rls() OR org_id = app_org_id())
  WITH CHECK (app_bypass_rls() OR org_id = app_org_id());
ALTER TABLE push_deliveries ENABLE ROW LEVEL SECURITY;
ALTER TABLE push_deliveries FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON push_deliveries;
CREATE POLICY tenant_isolation ON push_deliveries
  USING (app_bypass_rls() OR org_id = app_org_id())
  WITH CHECK (app_bypass_rls() OR org_id = app_org_id());

-- ───────────────────────── org_members ─────────────────────────────────────
-- Membership rows. Tenant-scoped by `org_id`. Some legitimate code paths read
-- across orgs:
--   - credential resolvers pick the user's default org *before* TenancyInterceptor
--     sets app.org_id, so they have to query by user_id with bypass_rls.
--   - /v1/me/memberships lists every org the signed-in user belongs to so the
--     dashboard can render the org switcher; this also runs under bypass_rls.
--   - signup creates the very first membership row before a tenancy context
--     exists.
-- All three paths explicitly opt into bypass_rls and the app-layer queries
-- filter by user_id. A future "missed filter" inside an org-scoped controller
-- is what RLS catches.
ALTER TABLE org_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE org_members FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON org_members;
CREATE POLICY tenant_isolation ON org_members
  USING (app_bypass_rls() OR org_id = app_org_id())
  WITH CHECK (app_bypass_rls() OR org_id = app_org_id());

-- ───────────────────────── tables intentionally WITHOUT RLS ────────────────
-- These are accessed only by the service role / migrations:
--   users          (BetterAuth-managed; tenant scoping via org_members)
--   system_config  (deployment-wide singleton; no org_id; read through
--                   InstanceIdService which sets app.bypass_rls explicitly)
