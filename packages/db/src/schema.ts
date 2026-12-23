/**
 * Munin platform schema (foundational).
 *
 * Domain modules (kb, desk, crm) will add their own tables in later milestones,
 * but everything in this file is shared infrastructure: tenancy, identity,
 * audit, claims, webhooks.
 *
 * Tenancy: every org-scoped table carries `org_id` and is governed by RLS.
 * RLS policies live in src/sql/rls.sql (applied during migrations).
 */
import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  customType,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  varchar,
  vector,
  type AnyPgColumn,
} from 'drizzle-orm/pg-core';
import type { AssetVariant, WebImportProgress } from '@getmunin/types';
import { parseEnvInt } from './env.ts';
import { makeId } from './id.ts';

export const EMBEDDING_DIMENSIONS =
  parseEnvInt('MUNIN_EMBEDDING_DIMENSIONS', { min: 32, max: 4000 }) ?? 1536;

const halfvec = customType<{ data: number[]; driverData: string; config: { dimensions: number } }>({
  dataType: (config) => `halfvec(${config?.dimensions ?? EMBEDDING_DIMENSIONS})`,
  toDriver: (v) => `[${v.join(',')}]`,
  fromDriver: (v) => JSON.parse(v) as number[],
});

const embeddingColumn = (name: string) =>
  EMBEDDING_DIMENSIONS <= 2000
    ? vector(name, { dimensions: EMBEDDING_DIMENSIONS })
    : halfvec(name, { dimensions: EMBEDDING_DIMENSIONS });

const id = (prefix: string) =>
  text('id')
    .primaryKey()
    .$defaultFn(() => makeId(prefix));

const createdAt = timestamp('created_at', { withTimezone: true }).notNull().defaultNow();
const updatedAt = timestamp('updated_at', { withTimezone: true }).notNull().defaultNow();

// ───────────────────────────── Orgs / Users ──────────────────────────
export const orgs = pgTable('orgs', {
  id: id('org'),
  name: text('name').notNull(),
  settings: jsonb('settings').$type<Record<string, unknown>>().notNull().default({}),
  logoStorageKey: text('logo_storage_key'),
  logoMime: text('logo_mime'),
  logoUpdatedAt: timestamp('logo_updated_at', { withTimezone: true }),
  createdAt,
  updatedAt,
});

export const assistants = pgTable(
  'assistants',
  {
    id: id('ast'),
    orgId: text('org_id')
      .notNull()
      .references((): AnyPgColumn => orgs.id, { onDelete: 'cascade' }),
    name: text('name'),
    greeting: text('greeting'),
    createdAt,
    updatedAt,
  },
  (t) => ({
    orgUnique: uniqueIndex('assistants_org_uq').on(t.orgId),
  }),
);

// Identity tables managed by BetterAuth (email/password + Google OAuth in M0).
// Names match BetterAuth's default schema; the auth adapter is wired in
// apps/backend/src/auth/.
export const users = pgTable('users', {
  id: id('usr'),
  email: text('email').notNull().unique(),
  emailVerified: boolean('email_verified').notNull().default(false),
  name: text('name'),
  image: text('image'),
  createdAt,
  updatedAt,
});

export const sessions = pgTable(
  'sessions',
  {
    id: id('ses'),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    token: text('token').notNull().unique(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    createdAt,
    updatedAt,
  },
  (t) => ({
    userIdx: index('sessions_user_idx').on(t.userId),
  }),
);

export const accounts = pgTable(
  'accounts',
  {
    id: id('acc'),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    accountId: text('account_id').notNull(),
    providerId: text('provider_id').notNull(),
    accessToken: text('access_token'),
    refreshToken: text('refresh_token'),
    idToken: text('id_token'),
    accessTokenExpiresAt: timestamp('access_token_expires_at', { withTimezone: true }),
    refreshTokenExpiresAt: timestamp('refresh_token_expires_at', { withTimezone: true }),
    scope: text('scope'),
    password: text('password'),
    createdAt,
    updatedAt,
  },
  (t) => ({
    userIdx: index('accounts_user_idx').on(t.userId),
    providerIdx: uniqueIndex('accounts_provider_account_uq').on(t.providerId, t.accountId),
  }),
);

export const verifications = pgTable(
  'verifications',
  {
    id: id('ver'),
    identifier: text('identifier').notNull(),
    value: text('value').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt,
    updatedAt,
  },
  (t) => ({
    identifierIdx: index('verifications_identifier_idx').on(t.identifier),
  }),
);

export const jwks = pgTable('jwks', {
  id: id('jwk'),
  publicKey: text('public_key').notNull(),
  privateKey: text('private_key').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  expiresAt: timestamp('expires_at', { withTimezone: true }),
  alg: text('alg'),
  crv: text('crv'),
});

// Membership: which users belong to which orgs. Many-to-many — a user can
// be a member of multiple orgs (their personal org plus any team orgs
// they were invited to). `role` gates membership-management actions: only
// owners can invite, change roles, or remove members.
export const orgMembers = pgTable(
  'org_members',
  {
    orgId: text('org_id')
      .notNull()
      .references(() => orgs.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    role: varchar('role', { length: 32 }).notNull().default('owner'),
    // 'owner' | 'member'
    /** Which membership the dashboard's session-cookie path resolves to. */
    isDefault: boolean('is_default').notNull().default(false),
    createdAt,
  },
  (t) => ({
    pk: primaryKey({ columns: [t.orgId, t.userId] }),
    userIdx: index('org_members_user_idx').on(t.userId),
  }),
);

// Invitations: pending invites to join an org. Token is hashed at rest;
// the plaintext goes out in the invite email so the recipient can claim
// without proving prior knowledge of the org_id.
export const orgInvitations = pgTable(
  'org_invitations',
  {
    id: id('inv'),
    orgId: text('org_id')
      .notNull()
      .references(() => orgs.id, { onDelete: 'cascade' }),
    email: text('email').notNull(),
    role: varchar('role', { length: 32 }).notNull().default('member'),
    tokenHash: text('token_hash').notNull().unique(),
    invitedByUserId: text('invited_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    acceptedAt: timestamp('accepted_at', { withTimezone: true }),
    acceptedByUserId: text('accepted_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    createdAt,
  },
  (t) => ({
    orgIdx: index('org_invitations_org_idx').on(t.orgId),
    emailIdx: index('org_invitations_email_idx').on(t.orgId, t.email),
  }),
);

// ───────────────────────────── End-users ─────────────────────────────
// People that customer-facing agents act on behalf of. One per org-bound identity.
export const endUsers = pgTable(
  'end_users',
  {
    id: id('eu'),
    orgId: text('org_id')
      .notNull()
      .references(() => orgs.id, { onDelete: 'cascade' }),
    externalId: text('external_id'),
    email: text('email'),
    phone: text('phone'),
    name: text('name'),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    createdAt,
    updatedAt,
  },
  (t) => ({
    orgIdx: index('end_users_org_idx').on(t.orgId),
    externalUq: uniqueIndex('end_users_org_external_uq').on(t.orgId, t.externalId),
    emailIdx: index('end_users_email_idx').on(t.orgId, t.email),
    emailUq: uniqueIndex('end_users_org_email_uq')
      .on(t.orgId, sql`lower(${t.email})`)
      .where(sql`${t.email} IS NOT NULL`),
    phoneIdx: index('end_users_phone_idx').on(t.orgId, t.phone),
  }),
);

// ───────────────────────────── OAuth (MCP spec) ──────────────────────
// BetterAuth's `@better-auth/oauth-provider` plugin owns the OAuth client
// model. The plugin runs unmodified and writes into the table below; we
// mirror its expected fields verbatim. Renaming any column requires a
// corresponding `schema:` mapping in the plugin config.
export const oauthClient = pgTable(
  'oauth_client',
  {
    id: id('oclt'),
    clientId: text('client_id').notNull().unique(),
    clientSecret: text('client_secret'),
    disabled: boolean('disabled').notNull().default(false),
    skipConsent: boolean('skip_consent'),
    enableEndSession: boolean('enable_end_session'),
    subjectType: text('subject_type'),
    scopes: text('scopes').array(),
    userId: text('user_id').references(() => users.id, { onDelete: 'cascade' }),
    name: text('name'),
    uri: text('uri'),
    icon: text('icon'),
    contacts: text('contacts').array(),
    tos: text('tos'),
    policy: text('policy'),
    softwareId: text('software_id'),
    softwareVersion: text('software_version'),
    softwareStatement: text('software_statement'),
    redirectUris: text('redirect_uris').array().notNull(),
    postLogoutRedirectUris: text('post_logout_redirect_uris').array(),
    tokenEndpointAuthMethod: text('token_endpoint_auth_method'),
    grantTypes: text('grant_types').array(),
    responseTypes: text('response_types').array(),
    public: boolean('public'),
    type: text('type'),
    requirePKCE: boolean('require_pkce'),
    referenceId: text('reference_id'),
    metadata: jsonb('metadata'),
    clientDiscoveryId: text('client_discovery_id'),
    clientCredentialsScopes: text('client_credentials_scopes').array().default([]),
    backchannelLogoutUri: text('backchannel_logout_uri'),
    backchannelLogoutSessionRequired: boolean('backchannel_logout_session_required'),
    applicationType: text('application_type'),
    jwks: text('jwks'),
    jwksUri: text('jwks_uri'),
    dpopBoundAccessTokens: boolean('dpop_bound_access_tokens').default(false),
    createdAt,
    updatedAt,
  },
  (t) => ({
    userIdx: index('oauth_client_user_idx').on(t.userId),
  }),
);

export const oauthRefreshToken = pgTable(
  'oauth_refresh_token',
  {
    id: id('orft'),
    token: text('token').notNull(),
    clientId: text('client_id')
      .notNull()
      .references(() => oauthClient.clientId, { onDelete: 'cascade' }),
    sessionId: text('session_id').references(() => sessions.id, { onDelete: 'set null' }),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    referenceId: text('reference_id'),
    authorizationCodeId: text('authorization_code_id'),
    resources: text('resources').array(),
    requestedUserInfoClaims: text('requested_user_info_claims').array(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt,
    revoked: timestamp('revoked', { withTimezone: true }),
    rotatedAt: timestamp('rotated_at', { withTimezone: true }),
    rotationReplayResponse: text('rotation_replay_response'),
    rotationReplayExpiresAt: timestamp('rotation_replay_expires_at', { withTimezone: true }),
    authTime: timestamp('auth_time', { withTimezone: true }),
    confirmation: jsonb('confirmation'),
    scopes: text('scopes').array().notNull(),
  },
  (t) => ({
    clientIdx: index('oauth_refresh_token_client_idx').on(t.clientId),
    sessionIdx: index('oauth_refresh_token_session_idx').on(t.sessionId),
    userIdx: index('oauth_refresh_token_user_idx').on(t.userId),
    authorizationCodeIdx: index('oauth_refresh_token_authorization_code_idx').on(
      t.authorizationCodeId,
    ),
  }),
);

export const oauthAccessToken = pgTable(
  'oauth_access_token',
  {
    id: id('oat'),
    token: text('token').notNull().unique(),
    clientId: text('client_id')
      .notNull()
      .references(() => oauthClient.clientId, { onDelete: 'cascade' }),
    sessionId: text('session_id').references(() => sessions.id, { onDelete: 'set null' }),
    userId: text('user_id').references(() => users.id, { onDelete: 'cascade' }),
    referenceId: text('reference_id'),
    refreshId: text('refresh_id').references(() => oauthRefreshToken.id, { onDelete: 'set null' }),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt,
    scopes: text('scopes').array().notNull(),
    authorizationCodeId: text('authorization_code_id'),
    resources: text('resources').array(),
    requestedUserInfoClaims: text('requested_user_info_claims').array(),
    revoked: timestamp('revoked', { withTimezone: true }),
    confirmation: jsonb('confirmation'),
  },
  (t) => ({
    clientIdx: index('oauth_access_token_client_idx').on(t.clientId),
    sessionIdx: index('oauth_access_token_session_idx').on(t.sessionId),
    userIdx: index('oauth_access_token_user_idx').on(t.userId),
    refreshIdx: index('oauth_access_token_refresh_idx').on(t.refreshId),
    authorizationCodeIdx: index('oauth_access_token_authorization_code_idx').on(
      t.authorizationCodeId,
    ),
  }),
);

export const oauthConsent = pgTable(
  'oauth_consent',
  {
    id: id('oco'),
    clientId: text('client_id')
      .notNull()
      .references(() => oauthClient.clientId, { onDelete: 'cascade' }),
    userId: text('user_id').references(() => users.id, { onDelete: 'cascade' }),
    referenceId: text('reference_id'),
    scopes: text('scopes').array().notNull(),
    resources: text('resources').array(),
    requestedUserInfoClaims: text('requested_user_info_claims').array(),
    createdAt,
    updatedAt,
  },
  (t) => ({
    clientUserIdx: index('oauth_consent_client_user_idx').on(t.clientId, t.userId),
  }),
);

export const oauthResource = pgTable('oauth_resource', {
  id: id('ores'),
  identifier: text('identifier').notNull().unique(),
  name: text('name').notNull(),
  accessTokenTtl: integer('access_token_ttl'),
  refreshTokenTtl: integer('refresh_token_ttl'),
  signingAlgorithm: text('signing_algorithm'),
  signingKeyId: text('signing_key_id'),
  allowedScopes: text('allowed_scopes').array(),
  customClaims: jsonb('custom_claims'),
  dpopBoundAccessTokensRequired: boolean('dpop_bound_access_tokens_required').default(false),
  disabled: boolean('disabled').default(false),
  createdAt,
  updatedAt,
  policyVersion: integer('policy_version').default(1),
  metadata: jsonb('metadata'),
});

export const oauthClientResource = pgTable(
  'oauth_client_resource',
  {
    id: id('ocrs'),
    clientId: text('client_id')
      .notNull()
      .references(() => oauthClient.clientId, { onDelete: 'cascade' }),
    resourceId: text('resource_id')
      .notNull()
      .references(() => oauthResource.identifier, { onDelete: 'cascade' }),
    metadata: jsonb('metadata'),
    createdAt,
  },
  (t) => ({
    clientIdx: index('oauth_client_resource_client_idx').on(t.clientId),
    resourceIdx: index('oauth_client_resource_resource_idx').on(t.resourceId),
    clientResourceUq: uniqueIndex('oauth_client_resource_client_resource_uq').on(
      t.clientId,
      t.resourceId,
    ),
  }),
);

export const oauthClientAssertion = pgTable('oauth_client_assertion', {
  id: id('ocas'),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
});

// Tokens issued via OAuth or as delegated end-user JWTs.
export const tokens = pgTable(
  'tokens',
  {
    id: id('tok'),
    orgId: text('org_id')
      .notNull()
      .references(() => orgs.id, { onDelete: 'cascade' }),
    type: varchar('type', { length: 32 }).notNull(),
    // 'oauth_access' | 'oauth_refresh' | 'delegated_end_user' | 'guest'
    tokenHash: text('token_hash').notNull().unique(),
    scopes: jsonb('scopes').$type<string[]>().notNull().default([]),
    audiences: jsonb('audiences').$type<('admin' | 'self_service')[]>().notNull().default([]),
    userId: text('user_id').references(() => users.id, { onDelete: 'cascade' }),
    endUserId: text('end_user_id').references(() => endUsers.id, { onDelete: 'cascade' }),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    lastUsedAt: timestamp('last_used_at', { withTimezone: true }),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    createdAt,
  },
  (t) => ({
    orgIdx: index('tokens_org_idx').on(t.orgId),
    typeIdx: index('tokens_type_idx').on(t.type),
    endUserIdx: index('tokens_end_user_idx').on(t.endUserId),
  }),
);

// Long-lived admin API keys.
export const apiKeys = pgTable(
  'api_keys',
  {
    id: id('akey'),
    orgId: text('org_id').references(() => orgs.id, { onDelete: 'cascade' }),
    type: varchar('type', { length: 32 }).notNull(), // 'admin'
    name: text('name').notNull(),
    keyHash: text('key_hash').notNull().unique(),
    keyPrefix: varchar('key_prefix', { length: 16 }).notNull(),
    scopes: jsonb('scopes').$type<string[]>().notNull().default([]),
    audiences: jsonb('audiences').$type<string[]>().notNull().default(['admin']),
    // Optional channel binding — set on widget keys (mn_widget_*) so the
    // widget controller can resolve channel from the key. NULL on admin /
    // agent / delegate / partner keys.
    channelId: text('channel_id').references((): AnyPgColumn => convChannels.id, {
      onDelete: 'cascade',
    }),
    trackerId: text('tracker_id').references((): AnyPgColumn => analyticsTrackers.id, {
      onDelete: 'cascade',
    }),
    lastUsedAt: timestamp('last_used_at', { withTimezone: true }),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    createdByUserId: text('created_by_user_id').references(() => users.id, { onDelete: 'set null' }),
    createdAt,
  },
  (t) => ({
    orgIdx: index('api_keys_org_idx').on(t.orgId),
    prefixIdx: index('api_keys_prefix_idx').on(t.keyPrefix),
    channelIdx: index('api_keys_channel_idx').on(t.channelId),
    trackerIdx: index('api_keys_tracker_idx').on(t.trackerId),
  }),
);

// ───────────────────────────── Audit & events ────────────────────────
export const auditLog = pgTable(
  'audit_log',
  {
    id: id('aud'),
    orgId: text('org_id')
      .notNull()
      .references(() => orgs.id, { onDelete: 'cascade' }),
    actorType: varchar('actor_type', { length: 32 }).notNull(),
    // 'user' | 'admin_agent' | 'end_user_agent' | 'partner' | 'system'
    actorId: text('actor_id'),
    clientId: text('client_id'),
    tool: text('tool'),
    method: text('method'),
    target: jsonb('target').$type<{ type: string; id: string }>(),
    args: jsonb('args').$type<Record<string, unknown>>(),
    correlationId: text('correlation_id'),
    result: varchar('result', { length: 16 }),
    error: text('error'),
    durationMs: integer('duration_ms'),
    totalTokens: integer('total_tokens'),
    userAgent: text('user_agent'),
    origin: text('origin'),
    createdAt,
  },
  (t) => ({
    orgIdx: index('audit_log_org_idx').on(t.orgId, t.createdAt),
    correlationIdx: index('audit_log_correlation_idx').on(t.correlationId),
    actorIdx: index('audit_log_actor_idx').on(t.actorType, t.actorId),
    clientIdx: index('audit_log_client_idx').on(t.orgId, t.clientId, t.createdAt),
  }),
);

export const events = pgTable(
  'events',
  {
    id: id('evt'),
    orgId: text('org_id')
      .notNull()
      .references(() => orgs.id, { onDelete: 'cascade' }),
    type: text('type').notNull(),
    actorId: text('actor_id'),
    correlationId: text('correlation_id'),
    hopCount: integer('hop_count').notNull().default(0),
    payload: jsonb('payload').$type<Record<string, unknown>>().notNull().default({}),
    createdAt,
  },
  (t) => ({
    orgIdx: index('events_org_idx').on(t.orgId, t.createdAt),
    typeIdx: index('events_type_idx').on(t.type),
    correlationIdx: index('events_correlation_idx').on(t.correlationId),
  }),
);

// ───────────────────────────── Claims ────────────────────────────────
// Soft locks: "actor X is working on entity Y for the next N minutes."
export const claims = pgTable(
  'claims',
  {
    id: id('clm'),
    orgId: text('org_id')
      .notNull()
      .references(() => orgs.id, { onDelete: 'cascade' }),
    entityType: text('entity_type').notNull(),
    entityId: text('entity_id').notNull(),
    userId: text('user_id').references(() => users.id, { onDelete: 'cascade' }),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().default({}),
    createdAt,
  },
  (t) => ({
    entityIdx: index('claims_entity_idx').on(t.orgId, t.entityType, t.entityId),
    expiresIdx: index('claims_expires_idx').on(t.expiresAt),
    userIdx: index('claims_user_idx').on(t.userId),
  }),
);

// ───────────────────────────── Webhooks ──────────────────────────────
export const webhooks = pgTable(
  'webhooks',
  {
    id: id('whk'),
    orgId: text('org_id')
      .notNull()
      .references(() => orgs.id, { onDelete: 'cascade' }),
    url: text('url').notNull(),
    secret: text('secret').notNull(),
    events: jsonb('events').$type<string[]>().notNull().default([]),
    active: boolean('active').notNull().default(true),
    createdAt,
    updatedAt,
  },
  (t) => ({
    orgIdx: index('webhooks_org_idx').on(t.orgId),
  }),
);

export const webhookDeliveries = pgTable(
  'webhook_deliveries',
  {
    id: id('whd'),
    webhookId: text('webhook_id')
      .notNull()
      .references(() => webhooks.id, { onDelete: 'cascade' }),
    eventId: text('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'cascade' }),
    attempt: integer('attempt').notNull().default(0),
    statusCode: integer('status_code'),
    durationMs: integer('duration_ms'),
    error: text('error'),
    deliveredAt: timestamp('delivered_at', { withTimezone: true }),
    nextAttemptAt: timestamp('next_attempt_at', { withTimezone: true }),
    createdAt,
  },
  (t) => ({
    webhookIdx: index('webhook_deliveries_webhook_idx').on(t.webhookId),
    pendingIdx: index('webhook_deliveries_pending_idx').on(t.nextAttemptAt),
  }),
);

// ───────────────────────────── Rate limits ──────────────────────────
// Token-bucket / sliding-window counters per org per token-type.
// Postgres-only impl for v0.4; Redis later if hot.
export const rateLimitCounters = pgTable(
  'rate_limit_counters',
  {
    orgId: text('org_id')
      .notNull()
      .references(() => orgs.id, { onDelete: 'cascade' }),
    bucket: varchar('bucket', { length: 64 }).notNull(),
    windowStart: timestamp('window_start', { withTimezone: true }).notNull(),
    count: bigint('count', { mode: 'number' }).notNull().default(0),
  },
  (t) => ({
    pk: primaryKey({ columns: [t.orgId, t.bucket, t.windowStart] }),
  }),
);

// better-auth's per-endpoint rate limit storage. When the auth factory
// sets `rateLimit.storage = 'database'`, better-auth uses its drizzle
// adapter to read/write this table — making the auth-side rate limit
// shared across replicas instead of in-memory. Fields are dictated by
// `createDatabaseStorageWrapper` in better-auth/dist/api/rate-limiter.
export const authRateLimit = pgTable(
  'auth_rate_limit',
  {
    id: text('id').primaryKey(),
    key: text('key').notNull(),
    count: integer('count').notNull().default(0),
    lastRequest: bigint('last_request', { mode: 'number' }),
  },
  (t) => ({
    keyIdx: index('auth_rate_limit_key_idx').on(t.key),
  }),
);

// ───────────────────────── Knowledge Base (M1) ───────────────────────
// Spaces are KB containers (Engineering, Customer Docs, etc.). Slug is
// unique per org so agents can address them in conversation by slug.
export const kbSpaces = pgTable(
  'kb_spaces',
  {
    id: id('ksp'),
    orgId: text('org_id')
      .notNull()
      .references(() => orgs.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    slug: varchar('slug', { length: 64 }).notNull(),
    description: text('description'),
    settings: jsonb('settings').$type<Record<string, unknown>>().notNull().default({}),
    createdAt,
    updatedAt,
  },
  (t) => ({
    orgIdx: index('kb_spaces_org_idx').on(t.orgId),
    orgSlugUq: uniqueIndex('kb_spaces_org_slug_uq').on(t.orgId, t.slug),
  }),
);

// `version` is the optimistic-concurrency token (clients must pass `if_version`
// on writes). `content_hash` lets us skip re-embedding when the body hasn't
// actually changed (e.g. metadata-only patches).
export const kbDocuments = pgTable(
  'kb_documents',
  {
    id: id('kdoc'),
    orgId: text('org_id')
      .notNull()
      .references(() => orgs.id, { onDelete: 'cascade' }),
    spaceId: text('space_id')
      .notNull()
      .references(() => kbSpaces.id, { onDelete: 'cascade' }),
    slug: varchar('slug', { length: 64 }),
    title: text('title').notNull(),
    body: text('body').notNull(),
    sourceUrl: text('source_url'),
    audiences: jsonb('audiences')
      .$type<('admin' | 'self_service')[]>()
      .notNull()
      .default(['admin']),
    version: integer('version').notNull().default(1),
    contentHash: varchar('content_hash', { length: 64 }).notNull(),
    tags: jsonb('tags').$type<string[]>().notNull().default([]),
    isSystem: boolean('is_system').notNull().default(false),
    createdByType: varchar('created_by_type', { length: 16 }).notNull(),
    // 'agent' | 'user'
    createdById: text('created_by_id').notNull(),
    updatedByType: varchar('updated_by_type', { length: 16 }).notNull(),
    updatedById: text('updated_by_id').notNull(),
    createdAt,
    updatedAt,
  },
  (t) => ({
    orgIdx: index('kb_documents_org_idx').on(t.orgId),
    spaceIdx: index('kb_documents_space_idx').on(t.spaceId),
    audiencesIdx: index('kb_documents_audiences_idx').using('gin', t.audiences),
    spaceSlugUq: uniqueIndex('kb_documents_space_slug_uq')
      .on(t.spaceId, t.slug)
      .where(sql`slug IS NOT NULL`),
  }),
);

// One row per chunk produced by the chunker. Embeddings are populated
// asynchronously after the document write commits — `embedding` is nullable
// so the document is queryable via FTS even before vectors land.
export const kbDocumentChunks = pgTable(
  'kb_document_chunks',
  {
    id: id('kch'),
    orgId: text('org_id')
      .notNull()
      .references(() => orgs.id, { onDelete: 'cascade' }),
    documentId: text('document_id')
      .notNull()
      .references(() => kbDocuments.id, { onDelete: 'cascade' }),
    chunkIndex: integer('chunk_index').notNull(),
    content: text('content').notNull(),
    tokenCount: integer('token_count').notNull(),
    embedding: embeddingColumn('embedding'),
    createdAt,
  },
  (t) => ({
    documentIdx: index('kb_chunks_document_idx').on(t.documentId),
    orgIdx: index('kb_chunks_org_idx').on(t.orgId),
    docOrderUq: uniqueIndex('kb_chunks_doc_order_uq').on(t.documentId, t.chunkIndex),
  }),
);

// Immutable snapshots taken on every successful write so kb_restore_version
// can roll back to any prior state.
export const kbDocumentVersions = pgTable(
  'kb_document_versions',
  {
    id: id('kver'),
    orgId: text('org_id')
      .notNull()
      .references(() => orgs.id, { onDelete: 'cascade' }),
    documentId: text('document_id')
      .notNull()
      .references(() => kbDocuments.id, { onDelete: 'cascade' }),
    version: integer('version').notNull(),
    title: text('title').notNull(),
    body: text('body').notNull(),
    audiences: jsonb('audiences')
      .$type<('admin' | 'self_service')[]>()
      .notNull()
      .default(['admin']),
    tags: jsonb('tags').$type<string[]>().notNull().default([]),
    createdByType: varchar('created_by_type', { length: 16 }).notNull(),
    createdById: text('created_by_id').notNull(),
    createdAt,
  },
  (t) => ({
    docVersionUq: uniqueIndex('kb_versions_doc_version_uq').on(t.documentId, t.version),
    orgIdx: index('kb_versions_org_idx').on(t.orgId),
  }),
);

// Outcome log for curation candidates. Candidates live in kb_documents and are
// deleted on dismiss or publish, so without this table a rejected draft is
// indistinguishable from one that was never filed — and the weekly sweep
// refiles it. Rows outlive both the candidate and its source conversation.
export const kbCurationDecisions = pgTable(
  'kb_curation_decisions',
  {
    id: id('kcd'),
    orgId: text('org_id')
      .notNull()
      .references(() => orgs.id, { onDelete: 'cascade' }),
    sourceConversationId: text('source_conversation_id'),
    sourceMessageId: text('source_message_id'),
    candidateDocumentId: text('candidate_document_id').notNull(),
    title: text('title').notNull(),
    outcome: varchar('outcome', { length: 16 }).notNull(),
    // 'dismissed' | 'published'
    reason: text('reason'),
    publishedDocumentId: text('published_document_id').references(() => kbDocuments.id, {
      onDelete: 'set null',
    }),
    decidedByActorType: varchar('decided_by_actor_type', { length: 16 }).notNull(),
    decidedByActorId: text('decided_by_actor_id').notNull(),
    decidedAt: timestamp('decided_at', { withTimezone: true }).notNull().defaultNow(),
    createdAt,
  },
  (t) => ({
    orgSourceIdx: index('kb_curation_decisions_org_source_idx').on(t.orgId, t.sourceConversationId),
    orgSourceMsgIdx: index('kb_curation_decisions_org_source_msg_idx').on(
      t.orgId,
      t.sourceMessageId,
    ),
    orgOutcomeIdx: index('kb_curation_decisions_org_outcome_idx').on(t.orgId, t.outcome),
  }),
);

// ───────────────────────── Conversations (M3) ────────────────────────
// Multi-channel customer communications — both inbound (support / chat /
// inbound email) and outbound (proactive outreach by phone, email, SMS,
// or AI agent). Same primitives serve support and outreach equally well.

// Channels: where customers reach the org and where the org reaches out
// from. v0.4 ships email + a built-in "chat" channel for self-service;
// voice / sms come later.
export const convChannels = pgTable(
  'conv_channels',
  {
    id: id('cch'),
    orgId: text('org_id')
      .notNull()
      .references(() => orgs.id, { onDelete: 'cascade' }),
    type: varchar('type', { length: 16 }).notNull(),
    vendor: varchar('vendor', { length: 32 }).notNull(),
    name: text('name').notNull(),
    config: jsonb('config').$type<Record<string, unknown>>().notNull().default({}),
    active: boolean('active').notNull().default(true),
    defaultAgentMode: varchar('default_agent_mode', { length: 16 }).notNull().default('auto'),
    archivedAt: timestamp('archived_at', { withTimezone: true }),
    createdAt,
    updatedAt,
  },
  (t) => ({
    orgIdx: index('conv_channels_org_idx').on(t.orgId),
    typeIdx: index('conv_channels_type_idx').on(t.orgId, t.type),
    typeVendorIdx: index('conv_channels_type_vendor_idx').on(t.orgId, t.type, t.vendor),
  }),
);

// Topics: lightweight categorization (Billing, Support, Refunds, Outreach…).
// Slug-unique per org so agents can address them in conversation.
export const convTopics = pgTable(
  'conv_topics',
  {
    id: id('ctp'),
    orgId: text('org_id')
      .notNull()
      .references(() => orgs.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    slug: varchar('slug', { length: 64 }).notNull(),
    description: text('description'),
    color: varchar('color', { length: 16 }),
    agentMode: varchar('agent_mode', { length: 16 }),
    autoPromotedAt: timestamp('auto_promoted_at', { withTimezone: true }),
    promoteThresholdPct: integer('promote_threshold_pct').notNull().default(90),
    createdAt,
    updatedAt,
  },
  (t) => ({
    orgIdx: index('conv_topics_org_idx').on(t.orgId),
    slugUq: uniqueIndex('conv_topics_org_slug_uq').on(t.orgId, t.slug),
  }),
);

// Contacts: conversation-specific view of a person. Links to EndUser when
// one exists (so the same human in CRM, conversations, and KB-self-service
// is visibly the same entity). For pre-EndUser flows (anonymous contact
// form, cold outreach to an unknown email, etc.) the FK is nullable so
// contacts can land first.
export const convContacts = pgTable(
  'conv_contacts',
  {
    id: id('ctc'),
    orgId: text('org_id')
      .notNull()
      .references(() => orgs.id, { onDelete: 'cascade' }),
    endUserId: text('end_user_id').references(() => endUsers.id, { onDelete: 'set null' }),
    name: text('name'),
    email: text('email'),
    phone: text('phone'),
    // Set when a conversation from this sender is marked spam; cleared the
    // moment a human replies to them. Inbound from a stamped contact is
    // settled at ingest instead of costing an agent pass per thread.
    spamMarkedAt: timestamp('spam_marked_at', { withTimezone: true }),
    spamMarkedBy: text('spam_marked_by'),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    createdAt,
    updatedAt,
  },
  (t) => ({
    orgIdx: index('conv_contacts_org_idx').on(t.orgId),
    emailIdx: index('conv_contacts_email_idx').on(t.orgId, t.email),
    emailLowerIdx: index('conv_contacts_email_lower_idx').on(t.orgId, sql`lower(${t.email})`),
    phoneIdx: index('conv_contacts_phone_idx').on(t.orgId, t.phone),
    endUserIdx: index('conv_contacts_end_user_idx').on(t.endUserId),
    spamIdx: index('conv_contacts_spam_idx')
      .on(t.orgId, t.spamMarkedAt)
      .where(sql`spam_marked_at IS NOT NULL`),
  }),
);

// Conversations: the unit of work — a threaded exchange with one contact,
// inbound or outbound. Spans multiple channels in principle; in v0.4 a
// conversation is bound to one channel at creation but threading rules
// (M3+) can span channels via the same contact.
//
// `display_id` is per-org, allocated via the conv_next_display_id helper
// in conv.sql. The unique (org_id, display_id) index detects races; the
// service retries on conflict.
export const convConversations = pgTable(
  'conv_conversations',
  {
    id: id('ccv'),
    orgId: text('org_id')
      .notNull()
      .references(() => orgs.id, { onDelete: 'cascade' }),
    displayId: integer('display_id').notNull(),
    channelId: text('channel_id')
      .notNull()
      .references(() => convChannels.id, { onDelete: 'restrict' }),
    contactId: text('contact_id').references(() => convContacts.id, { onDelete: 'set null' }),
    endUserId: text('end_user_id').references(() => endUsers.id, { onDelete: 'set null' }),
    topicId: text('topic_id').references(() => convTopics.id, { onDelete: 'set null' }),
    assigneeUserId: text('assignee_user_id').references(() => users.id, { onDelete: 'set null' }),
    subject: text('subject'),
    status: varchar('status', { length: 16 }).notNull().default('open'),
    // 'open' | 'snoozed' | 'closed' | 'spam'
    // Why this conversation was settled without an agent pass, when it was:
    // 'auto_reply' | 'bounce' | 'no_reply_address' | 'spam_sender'. NULL means
    // a person opened it. Mirrors the message-level `suppressed` metadata so
    // the inbox can filter on it without reaching into JSONB.
    suppressedReason: varchar('suppressed_reason', { length: 32 }),
    snoozeUntil: timestamp('snooze_until', { withTimezone: true }),
    lastMessageAt: timestamp('last_message_at', { withTimezone: true }),
    needsHumanAttention: boolean('needs_human_attention').notNull().default(false),
    needsHumanAttentionAt: timestamp('needs_human_attention_at', { withTimezone: true }),
    // Stamped when a handover is answered; both attention columns are cleared at
    // that moment, so without this a resolved handover is indistinguishable from
    // a conversation that never needed a human.
    handoverResolvedAt: timestamp('handover_resolved_at', { withTimezone: true }),
    runnerHolder: text('runner_holder'),
    runnerLeaseExpiresAt: timestamp('runner_lease_expires_at', { withTimezone: true }),
    outreachCampaignId: text('outreach_campaign_id').references(
      (): AnyPgColumn => outreachCampaigns.id,
      { onDelete: 'set null' },
    ),
    outreachBroadcastId: text('outreach_broadcast_id').references(
      (): AnyPgColumn => outreachBroadcasts.id,
      { onDelete: 'set null' },
    ),
    agentMode: varchar('agent_mode', { length: 16 }).notNull().default('auto'),
    // 'auto' | 'draft_only' | 'off'
    customerLanguage: varchar('customer_language', { length: 16 }),
    unengaged: boolean('unengaged').notNull().default(false),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    createdAt,
    updatedAt,
  },
  (t) => ({
    orgIdx: index('conv_conversations_org_idx').on(t.orgId),
    statusIdx: index('conv_conversations_status_idx').on(t.orgId, t.status),
    endUserIdx: index('conv_conversations_end_user_idx').on(t.endUserId),
    contactIdx: index('conv_conversations_contact_idx').on(t.contactId),
    displayIdUq: uniqueIndex('conv_conversations_display_uq').on(t.orgId, t.displayId),
    lastMsgIdx: index('conv_conversations_last_msg_idx').on(t.orgId, t.lastMessageAt),
    needsAttentionIdx: index('conv_conversations_needs_attention_idx')
      .on(t.orgId, t.needsHumanAttentionAt)
      .where(sql`needs_human_attention = true`),
    handoverResolvedIdx: index('conv_conversations_handover_resolved_idx')
      .on(t.orgId, t.handoverResolvedAt)
      .where(sql`handover_resolved_at IS NOT NULL`),
    outreachCampaignIdx: index('conv_conversations_outreach_campaign_idx').on(t.outreachCampaignId),
    outreachBroadcastIdx: index('conv_conversations_outreach_broadcast_idx')
      .on(t.outreachBroadcastId)
      .where(sql`outreach_broadcast_id IS NOT NULL`),
    suppressedIdx: index('conv_conversations_suppressed_idx')
      .on(t.orgId, t.suppressedReason)
      .where(sql`suppressed_reason IS NOT NULL`),
    unengagedIdx: index('conv_conversations_unengaged_idx')
      .on(t.orgId, t.lastMessageAt)
      .where(sql`unengaged = true`),
  }),
);

// Messages: posts inside a conversation. `internal=true` is staff-only
// (agent draft, side-comment); end-user audience never sees them. Author
// tags `(author_type, author_id)` so audit trails can name who said what.
export const convMessages = pgTable(
  'conv_messages',
  {
    id: id('cvm'),
    orgId: text('org_id')
      .notNull()
      .references(() => orgs.id, { onDelete: 'cascade' }),
    conversationId: text('conversation_id')
      .notNull()
      .references(() => convConversations.id, { onDelete: 'cascade' }),
    authorType: varchar('author_type', { length: 16 }).notNull(),
    // 'user' | 'agent' | 'end_user' | 'system'
    authorId: text('author_id').notNull(),
    body: text('body').notNull(),
    bodyHtml: text('body_html'),
    internal: boolean('internal').notNull().default(false),
    inReplyToId: text('in_reply_to_id'),
    attachments: jsonb('attachments').$type<unknown[]>().notNull().default([]),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    createdAt,
    ingestedAt: timestamp('ingested_at', { withTimezone: true })
      .notNull()
      .default(sql`clock_timestamp()`),
  },
  (t) => ({
    conversationIdx: index('conv_messages_conv_idx').on(t.conversationId, t.createdAt),
    orgIdx: index('conv_messages_org_idx').on(t.orgId),
    ingestedIdx: index('conv_messages_ingested_idx').on(t.conversationId, t.ingestedAt),
  }),
);

export const convAttachments = pgTable(
  'conv_attachments',
  {
    id: id('cva'),
    orgId: text('org_id')
      .notNull()
      .references(() => orgs.id, { onDelete: 'cascade' }),
    conversationId: text('conversation_id')
      .notNull()
      .references(() => convConversations.id, { onDelete: 'cascade' }),
    messageId: text('message_id').references(() => convMessages.id, { onDelete: 'cascade' }),
    sessionId: text('session_id'),
    name: text('name').notNull(),
    mime: text('mime').notNull(),
    sizeBytes: bigint('size_bytes', { mode: 'number' }).notNull().default(0),
    width: integer('width'),
    height: integer('height'),
    variants: jsonb('variants').$type<AssetVariant[]>().notNull().default([]),
    storageProvider: varchar('storage_provider', { length: 16 }).notNull(),
    storageKey: text('storage_key'),
    inline: boolean('inline').notNull().default(false),
    contentId: text('content_id'),
    uploaded: boolean('uploaded').notNull().default(false),
    createdByType: varchar('created_by_type', { length: 16 }).notNull(),
    createdById: text('created_by_id').notNull(),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    deletedByType: varchar('deleted_by_type', { length: 16 }),
    deletedById: text('deleted_by_id'),
    createdAt,
    updatedAt,
  },
  (t) => ({
    orgIdx: index('conv_attachments_org_idx').on(t.orgId),
    convIdx: index('conv_attachments_conv_idx').on(t.conversationId, t.createdAt),
    msgIdx: index('conv_attachments_msg_idx').on(t.messageId),
    keyUq: uniqueIndex('conv_attachments_key_uq').on(t.storageKey),
    pendingIdx: index('conv_attachments_pending_idx').on(t.uploaded, t.createdAt),
  }),
);

// Outbound delivery bookkeeping for the email channel. One row per
// outbound message that needs to leave the building over SMTP.
// EmailOutboundWorker drains queued rows; updates with sent_at on
// success, bumps attempt + next_attempt_at on failure (5 attempts, then
// status='dead'). `message_id_header` is the RFC-822 Message-ID we
// stamped, used by inbound threading to chain replies back.
export const convMessageDeliveries = pgTable(
  'conv_message_deliveries',
  {
    id: id('cmd'),
    orgId: text('org_id')
      .notNull()
      .references(() => orgs.id, { onDelete: 'cascade' }),
    messageId: text('message_id')
      .notNull()
      .references(() => convMessages.id, { onDelete: 'cascade' }),
    channelId: text('channel_id')
      .notNull()
      .references(() => convChannels.id, { onDelete: 'cascade' }),
    status: varchar('status', { length: 16 }).notNull().default('queued'),
    // 'queued' | 'sent' | 'failed' | 'dead'
    attempt: integer('attempt').notNull().default(0),
    nextAttemptAt: timestamp('next_attempt_at', { withTimezone: true }),
    sentAt: timestamp('sent_at', { withTimezone: true }),
    error: text('error'),
    messageIdHeader: text('message_id_header'),
    inReplyToHeader: text('in_reply_to_header'),
    firstOpenedAt: timestamp('first_opened_at', { withTimezone: true }),
    lastOpenedAt: timestamp('last_opened_at', { withTimezone: true }),
    openCount: integer('open_count').notNull().default(0),
    createdAt,
    updatedAt,
  },
  (t) => ({
    drainIdx: index('conv_message_deliveries_drain_idx').on(t.status, t.nextAttemptAt),
    orgIdx: index('conv_message_deliveries_org_idx').on(t.orgId),
    msgIdx: index('conv_message_deliveries_msg_idx').on(t.messageId),
    msgIdHeaderIdx: index('conv_message_deliveries_msgid_idx').on(t.messageIdHeader),
  }),
);

// Per-end-user "this message was read" stamps. Chat-widget marks agent
// messages as read when they enter the viewport with the panel open; the
// dashboard surfaces these as "Seen at …" badges. One row per
// (message, end_user) — `ON CONFLICT DO NOTHING` on the unique index keeps
// re-emissions idempotent.
export const convMessageTranslations = pgTable(
  'conv_message_translations',
  {
    id: id('cmt'),
    orgId: text('org_id')
      .notNull()
      .references(() => orgs.id, { onDelete: 'cascade' }),
    conversationId: text('conversation_id')
      .notNull()
      .references(() => convConversations.id, { onDelete: 'cascade' }),
    messageId: text('message_id')
      .notNull()
      .references(() => convMessages.id, { onDelete: 'cascade' }),
    targetLanguage: varchar('target_language', { length: 16 }).notNull(),
    body: text('body').notNull(),
    createdAt,
  },
  (t) => ({
    uq: uniqueIndex('conv_message_translations_message_target_uq').on(
      t.messageId,
      t.targetLanguage,
    ),
    convIdx: index('conv_message_translations_conv_idx').on(t.conversationId, t.targetLanguage),
  }),
);

export const convSubjectTranslations = pgTable(
  'conv_subject_translations',
  {
    id: id('csx'),
    orgId: text('org_id')
      .notNull()
      .references(() => orgs.id, { onDelete: 'cascade' }),
    conversationId: text('conversation_id')
      .notNull()
      .references(() => convConversations.id, { onDelete: 'cascade' }),
    targetLanguage: varchar('target_language', { length: 16 }).notNull(),
    sourceSubject: text('source_subject').notNull(),
    body: text('body').notNull(),
    createdAt,
  },
  (t) => ({
    uq: uniqueIndex('conv_subject_translations_conv_target_uq').on(
      t.conversationId,
      t.targetLanguage,
    ),
    orgIdx: index('conv_subject_translations_org_idx').on(t.orgId),
  }),
);

export const convMessageReads = pgTable(
  'conv_message_reads',
  {
    id: id('cvr'),
    orgId: text('org_id')
      .notNull()
      .references(() => orgs.id, { onDelete: 'cascade' }),
    conversationId: text('conversation_id')
      .notNull()
      .references(() => convConversations.id, { onDelete: 'cascade' }),
    messageId: text('message_id')
      .notNull()
      .references(() => convMessages.id, { onDelete: 'cascade' }),
    endUserId: text('end_user_id')
      .notNull()
      .references(() => endUsers.id, { onDelete: 'cascade' }),
    readAt: timestamp('read_at', { withTimezone: true }).notNull().defaultNow(),
    createdAt,
  },
  (t) => ({
    uq: uniqueIndex('conv_message_reads_message_user_uq').on(t.messageId, t.endUserId),
    convIdx: index('conv_message_reads_conv_idx').on(t.orgId, t.conversationId),
    msgIdx: index('conv_message_reads_msg_idx').on(t.messageId),
  }),
);

// Ledger for widget→email fallback sends. When an agent message on a widget
// conversation is unread by the end-user for the fallback threshold, the
// sweeper claims a row here (unique on conversation_id + last_engagement_at,
// so at most one fallback fires per "quiet period"), composes a digest of
// all unread agent messages, and emails it. Replies thread back through
// `conv_message_deliveries.message_id_header` written by the sweeper.
export const convWidgetEmailFallbacks = pgTable(
  'conv_widget_email_fallbacks',
  {
    id: id('cwf'),
    orgId: text('org_id')
      .notNull()
      .references(() => orgs.id, { onDelete: 'cascade' }),
    conversationId: text('conversation_id')
      .notNull()
      .references(() => convConversations.id, { onDelete: 'cascade' }),
    endUserId: text('end_user_id')
      .notNull()
      .references(() => endUsers.id, { onDelete: 'cascade' }),
    emailChannelId: text('email_channel_id')
      .notNull()
      .references(() => convChannels.id, { onDelete: 'cascade' }),
    triggerMessageId: text('trigger_message_id')
      .notNull()
      .references(() => convMessages.id, { onDelete: 'cascade' }),
    lastEngagementAt: timestamp('last_engagement_at', { withTimezone: true }).notNull(),
    messageIdHeader: text('message_id_header'),
    messageCount: integer('message_count').notNull(),
    status: varchar('status', { length: 16 }).notNull().default('queued'),
    // 'queued' | 'sent' | 'failed' | 'cancelled'
    error: text('error'),
    sentAt: timestamp('sent_at', { withTimezone: true }),
    createdAt,
    updatedAt,
  },
  (t) => ({
    convEngagementUq: uniqueIndex('conv_widget_email_fallbacks_conv_engagement_uq').on(
      t.conversationId,
      t.lastEngagementAt,
    ),
    orgIdx: index('conv_widget_email_fallbacks_org_idx').on(t.orgId),
    statusIdx: index('conv_widget_email_fallbacks_status_idx').on(t.status),
  }),
);

// One row per poll-mode channel for inbound bookkeeping. `cursor` is the
// adapter-specific high-water mark (email: { lastUid }; future SMS-poll
// or other adapters use whatever shape they need). RLS inherits from the
// parent channel via a sub-select policy (channels carry org_id).
export const convInboundState = pgTable('conv_inbound_state', {
  channelId: text('channel_id')
    .primaryKey()
    .references(() => convChannels.id, { onDelete: 'cascade' }),
  cursor: jsonb('cursor').$type<Record<string, unknown>>().notNull().default({}),
  lastPolledAt: timestamp('last_polled_at', { withTimezone: true }),
  consecutiveFailures: integer('consecutive_failures').notNull().default(0),
  failingSince: timestamp('failing_since', { withTimezone: true }),
  lastFailureAt: timestamp('last_failure_at', { withTimezone: true }),
  nextPollAt: timestamp('next_poll_at', { withTimezone: true }),
  createdAt,
  updatedAt,
});

// ───────────────────────── CRM (M4) ───────────────────────────────────
// Modern CRM: relationships as a graph, AI-native fields as first-class
// columns (so agents don't pollute description/notes), compliance fields
// (do_not_contact, unsubscribed_at, last_contacted_at) gate outbound.

export const crmCompanies = pgTable(
  'crm_companies',
  {
    id: id('cco'),
    orgId: text('org_id')
      .notNull()
      .references(() => orgs.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    domain: text('domain'),
    registrationCountry: text('registration_country'),
    registrationNumber: text('registration_number'),
    ownerUserId: text('owner_user_id').references(() => users.id, { onDelete: 'set null' }),
    tags: jsonb('tags').$type<string[]>().notNull().default([]),
    customFields: jsonb('custom_fields').$type<Record<string, unknown>>().notNull().default({}),
    aiSummary: text('ai_summary'),
    aiSummaryAt: timestamp('ai_summary_at', { withTimezone: true }),
    aiNextAction: text('ai_next_action'),
    engagementScore: integer('engagement_score').notNull().default(0),
    lastAiTouchAt: timestamp('last_ai_touch_at', { withTimezone: true }),
    createdAt,
    updatedAt,
  },
  (t) => ({
    orgIdx: index('crm_companies_org_idx').on(t.orgId),
    domainIdx: index('crm_companies_domain_idx').on(t.orgId, t.domain),
    registrationUq: uniqueIndex('crm_companies_org_registration_uq')
      .on(t.orgId, t.registrationCountry, t.registrationNumber)
      .where(sql`${t.registrationNumber} IS NOT NULL`),
    ownerIdx: index('crm_companies_org_owner_idx').on(t.orgId, t.ownerUserId),
  }),
);

export const crmContacts = pgTable(
  'crm_contacts',
  {
    id: id('cct'),
    orgId: text('org_id')
      .notNull()
      .references(() => orgs.id, { onDelete: 'cascade' }),
    endUserId: text('end_user_id').references(() => endUsers.id, { onDelete: 'set null' }),
    companyId: text('company_id').references(() => crmCompanies.id, { onDelete: 'set null' }),
    name: text('name'),
    email: text('email'),
    phone: text('phone'),
    title: text('title'),
    address: text('address'),
    ownerUserId: text('owner_user_id').references(() => users.id, { onDelete: 'set null' }),
    tags: jsonb('tags').$type<string[]>().notNull().default([]),
    customFields: jsonb('custom_fields').$type<Record<string, unknown>>().notNull().default({}),
    aiSummary: text('ai_summary'),
    aiSummaryAt: timestamp('ai_summary_at', { withTimezone: true }),
    aiNextAction: text('ai_next_action'),
    engagementScore: integer('engagement_score').notNull().default(0),
    lastAiTouchAt: timestamp('last_ai_touch_at', { withTimezone: true }),
    doNotContact: boolean('do_not_contact').notNull().default(false),
    unsubscribedAt: timestamp('unsubscribed_at', { withTimezone: true }),
    lastContactedAt: timestamp('last_contacted_at', { withTimezone: true }),
    consentLawfulBasis: varchar('consent_lawful_basis', { length: 32 }),
    consentGivenAt: timestamp('consent_given_at', { withTimezone: true }),
    consentSource: text('consent_source'),
    consentEvidence: jsonb('consent_evidence').$type<Record<string, unknown>>(),
    createdAt,
    updatedAt,
  },
  (t) => ({
    orgIdx: index('crm_contacts_org_idx').on(t.orgId),
    emailIdx: index('crm_contacts_email_idx').on(t.orgId, t.email),
    emailLowerIdx: index('crm_contacts_email_lower_idx').on(t.orgId, sql`lower(${t.email})`),
    phoneIdx: index('crm_contacts_phone_idx').on(t.orgId, t.phone),
    endUserIdx: index('crm_contacts_end_user_idx').on(t.endUserId),
    companyIdx: index('crm_contacts_company_idx').on(t.companyId),
  }),
);

// Address deliverability: whether mail can physically arrive at an address,
// tracked separately from consent (crm_contacts.do_not_contact /
// unsubscribed_at). A colleague who changed jobs has not opted out, and a
// corrected address must be reachable again — so the state is keyed by the
// address rather than by the contact, and it is reversible.
export const crmAddressDeliverability = pgTable(
  'crm_address_deliverability',
  {
    id: id('cadr'),
    orgId: text('org_id')
      .notNull()
      .references(() => orgs.id, { onDelete: 'cascade' }),
    address: text('address').notNull(),
    state: varchar('state', { length: 16 }).notNull().default('valid'),
    // 'valid' | 'soft_failing' | 'undeliverable'
    reason: varchar('reason', { length: 32 }),
    evidence: jsonb('evidence').$type<Record<string, unknown>>().notNull().default({}),
    failureCount: integer('failure_count').notNull().default(0),
    firstFailureAt: timestamp('first_failure_at', { withTimezone: true }),
    lastFailureAt: timestamp('last_failure_at', { withTimezone: true }),
    stateChangedAt: timestamp('state_changed_at', { withTimezone: true }).notNull().defaultNow(),
    updatedByActorType: varchar('updated_by_actor_type', { length: 16 }),
    updatedByActorId: text('updated_by_actor_id'),
    createdAt,
    updatedAt,
  },
  (t) => ({
    addressUq: uniqueIndex('crm_address_deliverability_org_address_uq').on(t.orgId, t.address),
    stateIdx: index('crm_address_deliverability_state_idx').on(t.orgId, t.state),
  }),
);

export const crmSegments = pgTable(
  'crm_segments',
  {
    id: id('cseg'),
    orgId: text('org_id')
      .notNull()
      .references(() => orgs.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    description: text('description'),
    filterDefinition: jsonb('filter_definition')
      .$type<{
        tagsAny?: string[];
        tagsAll?: string[];
        companyId?: string;
        searchQuery?: string;
        contactedSince?: string;
        events?: { name: string; occurred: boolean; withinDays?: number; minCount?: number }[];
      }>()
      .notNull()
      .default({}),
    createdByActorType: varchar('created_by_actor_type', { length: 16 }).notNull(),
    createdByActorId: text('created_by_actor_id').notNull(),
    createdAt,
    updatedAt,
  },
  (t) => ({
    orgIdx: index('crm_segments_org_idx').on(t.orgId),
    nameUq: uniqueIndex('crm_segments_org_name_uq').on(t.orgId, t.name),
  }),
);

export const crmPipelines = pgTable(
  'crm_pipelines',
  {
    id: id('cpl'),
    orgId: text('org_id')
      .notNull()
      .references(() => orgs.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    slug: varchar('slug', { length: 64 }).notNull(),
    position: integer('position').notNull().default(0),
    createdAt,
    updatedAt,
  },
  (t) => ({
    slugUq: uniqueIndex('crm_pipelines_slug_uq').on(t.orgId, t.slug),
  }),
);

export const crmStages = pgTable(
  'crm_stages',
  {
    id: id('cst'),
    orgId: text('org_id')
      .notNull()
      .references(() => orgs.id, { onDelete: 'cascade' }),
    pipelineId: text('pipeline_id')
      .notNull()
      .references(() => crmPipelines.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    position: integer('position').notNull().default(0),
    winLoss: varchar('win_loss', { length: 8 }).notNull().default('open'),
    // 'open' | 'won' | 'lost'
    createdAt,
    updatedAt,
  },
  (t) => ({
    pipelineIdx: index('crm_stages_pipeline_idx').on(t.pipelineId, t.position),
  }),
);

export const crmDeals = pgTable(
  'crm_deals',
  {
    id: id('cdl'),
    orgId: text('org_id')
      .notNull()
      .references(() => orgs.id, { onDelete: 'cascade' }),
    pipelineId: text('pipeline_id')
      .notNull()
      .references(() => crmPipelines.id, { onDelete: 'restrict' }),
    stageId: text('stage_id')
      .notNull()
      .references(() => crmStages.id, { onDelete: 'restrict' }),
    name: text('name').notNull(),
    amountCents: bigint('amount_cents', { mode: 'number' }),
    currency: varchar('currency', { length: 8 }),
    primaryContactId: text('primary_contact_id').references(() => crmContacts.id, {
      onDelete: 'set null',
    }),
    companyId: text('company_id').references(() => crmCompanies.id, { onDelete: 'set null' }),
    ownerUserId: text('owner_user_id').references(() => users.id, { onDelete: 'set null' }),
    expectedCloseAt: timestamp('expected_close_at', { withTimezone: true }),
    closedAt: timestamp('closed_at', { withTimezone: true }),
    aiSummary: text('ai_summary'),
    aiSummaryAt: timestamp('ai_summary_at', { withTimezone: true }),
    aiNextAction: text('ai_next_action'),
    engagementScore: integer('engagement_score').notNull().default(0),
    lastAiTouchAt: timestamp('last_ai_touch_at', { withTimezone: true }),
    customFields: jsonb('custom_fields').$type<Record<string, unknown>>().notNull().default({}),
    createdAt,
    updatedAt,
  },
  (t) => ({
    orgIdx: index('crm_deals_org_idx').on(t.orgId),
    pipelineIdx: index('crm_deals_pipeline_idx').on(t.pipelineId),
    stageIdx: index('crm_deals_stage_idx').on(t.stageId),
    contactIdx: index('crm_deals_contact_idx').on(t.primaryContactId),
    companyIdx: index('crm_deals_company_idx').on(t.companyId),
  }),
);

export const crmActivities = pgTable(
  'crm_activities',
  {
    id: id('cac'),
    orgId: text('org_id')
      .notNull()
      .references(() => orgs.id, { onDelete: 'cascade' }),
    type: varchar('type', { length: 16 }).notNull(),
    // 'note' | 'call' | 'email' | 'meeting' | 'task'
    subject: text('subject'),
    body: text('body'),
    contactId: text('contact_id').references(() => crmContacts.id, { onDelete: 'cascade' }),
    companyId: text('company_id').references(() => crmCompanies.id, { onDelete: 'cascade' }),
    dealId: text('deal_id').references(() => crmDeals.id, { onDelete: 'cascade' }),
    endUserId: text('end_user_id').references(() => endUsers.id, { onDelete: 'set null' }),
    actorType: varchar('actor_type', { length: 16 }).notNull(),
    // 'user' | 'agent' | 'end_user' | 'system'
    actorId: text('actor_id').notNull(),
    dueAt: timestamp('due_at', { withTimezone: true }),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    createdAt,
  },
  (t) => ({
    orgIdx: index('crm_activities_org_idx').on(t.orgId, t.createdAt),
    contactIdx: index('crm_activities_contact_idx').on(t.contactId, t.createdAt),
    dealIdx: index('crm_activities_deal_idx').on(t.dealId, t.createdAt),
    endUserIdx: index('crm_activities_end_user_idx').on(t.endUserId),
  }),
);

// Relationships: foundation for graph-y associations (champion / decision-
// maker / blocker on a deal; "introduced by" between contacts; "former
// company" between contact and company). Polymorphic via from_type/to_type
// + from_id/to_id; the service enforces valid (type, id) pairs at write
// time. Time-bounded via started_at / ended_at so historical relationships
// stick around without obscuring current ones.
export const crmRelationships = pgTable(
  'crm_relationships',
  {
    id: id('crl'),
    orgId: text('org_id')
      .notNull()
      .references(() => orgs.id, { onDelete: 'cascade' }),
    fromType: varchar('from_type', { length: 16 }).notNull(),
    fromId: text('from_id').notNull(),
    toType: varchar('to_type', { length: 16 }).notNull(),
    toId: text('to_id').notNull(),
    role: varchar('role', { length: 64 }).notNull(),
    startedAt: timestamp('started_at', { withTimezone: true }),
    endedAt: timestamp('ended_at', { withTimezone: true }),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    createdAt,
  },
  (t) => ({
    orgIdx: index('crm_relationships_org_idx').on(t.orgId),
    fromIdx: index('crm_relationships_from_idx').on(t.fromType, t.fromId),
    toIdx: index('crm_relationships_to_idx').on(t.toType, t.toId),
  }),
);

// Merge proposals: structured "these two contacts look like the same
// person, here's the recommended resolution" rows filed by the CRM
// hygiene curator (or a human spot-checker). Operator reviews via
// `crm_list_merge_proposals` and resolves with `crm_apply_merge_proposal`
// or `crm_dismiss_merge_proposal`. Pair canonicalization (sorted ids) +
// the partial unique index make repeated curator passes idempotent on
// pending pairs without needing UPSERT semantics in the migration.
export const crmMergeProposals = pgTable(
  'crm_merge_proposals',
  {
    id: id('cmp'),
    orgId: text('org_id')
      .notNull()
      .references(() => orgs.id, { onDelete: 'cascade' }),
    contactAId: text('contact_a_id')
      .notNull()
      .references(() => crmContacts.id, { onDelete: 'cascade' }),
    contactBId: text('contact_b_id')
      .notNull()
      .references(() => crmContacts.id, { onDelete: 'cascade' }),
    confidence: varchar('confidence', { length: 8 }).notNull(),
    // 'high' | 'medium'
    evidence: jsonb('evidence').$type<Record<string, unknown>>().notNull().default({}),
    recommendedKeeperId: text('recommended_keeper_id').notNull(),
    recommendedPatch: jsonb('recommended_patch').$type<Record<string, unknown>>().notNull().default({}),
    status: varchar('status', { length: 16 }).notNull().default('pending'),
    // 'pending' | 'applied' | 'dismissed'
    dismissReason: text('dismiss_reason'),
    proposedByActorType: varchar('proposed_by_actor_type', { length: 16 }).notNull(),
    proposedByActorId: text('proposed_by_actor_id').notNull(),
    decidedByActorType: varchar('decided_by_actor_type', { length: 16 }),
    decidedByActorId: text('decided_by_actor_id'),
    decidedAt: timestamp('decided_at', { withTimezone: true }),
    createdAt,
    updatedAt,
  },
  (t) => ({
    orgStatusIdx: index('crm_merge_proposals_org_status_idx').on(t.orgId, t.status),
    contactAIdx: index('crm_merge_proposals_contact_a_idx').on(t.contactAId),
    contactBIdx: index('crm_merge_proposals_contact_b_idx').on(t.contactBId),
    pendingPairUq: uniqueIndex('crm_merge_proposals_pending_pair_uq')
      .on(t.orgId, t.contactAId, t.contactBId)
      .where(sql`status = 'pending'`),
  }),
);

// ───────────────────────── CMS (M6) ───────────────────────────────────
// Headless CMS — schema-on-write: orgs define collections (with custom
// fields) and store entries as JSON keyed by field name. Public delivery
// API serves status='published' rows anonymously through a service-role
// controller; admin MCP tools author drafts, publish, schedule, version.

// Collections: a content type. `fields` is an array of FieldDef objects;
// the service projects entries' jsonb data through this on read.
export const cmsCollections = pgTable(
  'cms_collections',
  {
    id: id('cmc'),
    orgId: text('org_id')
      .notNull()
      .references(() => orgs.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    slug: varchar('slug', { length: 64 }).notNull(),
    description: text('description'),
    fields: jsonb('fields').$type<unknown[]>().notNull().default([]),
    localized: boolean('localized').notNull().default(false),
    settings: jsonb('settings').$type<Record<string, unknown>>().notNull().default({}),
    createdAt,
    updatedAt,
  },
  (t) => ({
    orgIdx: index('cms_collections_org_idx').on(t.orgId),
    slugUq: uniqueIndex('cms_collections_slug_uq').on(t.orgId, t.slug),
  }),
);

// Entries: one row per (collection, slug, locale). `data` jsonb stores
// the user payload keyed by collection field names. `search_text` is a
// flattened concat of searchable fields (populated by CmsService on
// every write); `fts` (added in cms.sql) is a generated tsvector over
// it; `embedding` is the vector for hybrid search.
// `translation_group_id` ties the locale variants of one piece of content
// together so each locale can carry its own slug; siblings share the group
// and at most one row per (group, locale) exists.
export const cmsEntries = pgTable(
  'cms_entries',
  {
    id: id('cme'),
    orgId: text('org_id')
      .notNull()
      .references(() => orgs.id, { onDelete: 'cascade' }),
    collectionId: text('collection_id')
      .notNull()
      .references(() => cmsCollections.id, { onDelete: 'cascade' }),
    slug: varchar('slug', { length: 200 }).notNull(),
    locale: varchar('locale', { length: 16 }).notNull(),
    translationGroupId: text('translation_group_id')
      .notNull()
      .$defaultFn(() => makeId('cmg')),
    status: varchar('status', { length: 16 }).notNull().default('draft'),
    // 'draft' | 'published' | 'scheduled' | 'archived'
    data: jsonb('data').$type<Record<string, unknown>>().notNull().default({}),
    version: integer('version').notNull().default(1),
    contentHash: varchar('content_hash', { length: 64 }).notNull(),
    searchText: text('search_text').notNull().default(''),
    embedding: embeddingColumn('embedding'),
    scheduledAt: timestamp('scheduled_at', { withTimezone: true }),
    publishedAt: timestamp('published_at', { withTimezone: true }),
    archivedAt: timestamp('archived_at', { withTimezone: true }),
    dismissReason: text('dismiss_reason'),
    createdByType: varchar('created_by_type', { length: 16 }).notNull(),
    createdById: text('created_by_id').notNull(),
    updatedByType: varchar('updated_by_type', { length: 16 }).notNull(),
    updatedById: text('updated_by_id').notNull(),
    createdAt,
    updatedAt,
  },
  (t) => ({
    orgIdx: index('cms_entries_org_idx').on(t.orgId),
    collectionIdx: index('cms_entries_collection_idx').on(t.collectionId),
    statusIdx: index('cms_entries_status_idx').on(t.orgId, t.status),
    deliveryIdx: index('cms_entries_delivery_idx').on(
      t.orgId,
      t.collectionId,
      t.status,
      t.locale,
    ),
    scheduledIdx: index('cms_entries_scheduled_idx').on(t.scheduledAt),
    decidedIdx: index('cms_entries_decided_idx').on(
      t.orgId,
      t.status,
      sql`coalesce(published_at, archived_at) desc`,
    ),
    slugUq: uniqueIndex('cms_entries_slug_uq').on(t.orgId, t.collectionId, t.slug, t.locale),
    translationGroupLocaleUq: uniqueIndex('cms_entries_translation_group_locale_uq').on(
      t.orgId,
      t.translationGroupId,
      t.locale,
    ),
  }),
);

// Immutable history snapshots — same pattern as kb_document_versions.
export const cmsEntryVersions = pgTable(
  'cms_entry_versions',
  {
    id: id('cev'),
    orgId: text('org_id')
      .notNull()
      .references(() => orgs.id, { onDelete: 'cascade' }),
    entryId: text('entry_id')
      .notNull()
      .references(() => cmsEntries.id, { onDelete: 'cascade' }),
    version: integer('version').notNull(),
    status: varchar('status', { length: 16 }).notNull(),
    data: jsonb('data').$type<Record<string, unknown>>().notNull().default({}),
    createdByType: varchar('created_by_type', { length: 16 }).notNull(),
    createdById: text('created_by_id').notNull(),
    createdAt,
  },
  (t) => ({
    versionUq: uniqueIndex('cms_versions_entry_version_uq').on(t.entryId, t.version),
    orgIdx: index('cms_versions_org_idx').on(t.orgId),
  }),
);

// Assets: media library. Storage backend (local|s3) + key + publicly-
// accessible URL. CmsService mints the storage_key; the actual upload
// happens out-of-band via a presigned PUT URL (S3) or a POST handler
// (LocalFs) that backs onto the static-assets controller.
export const cmsAssets = pgTable(
  'cms_assets',
  {
    id: id('cma'),
    orgId: text('org_id')
      .notNull()
      .references(() => orgs.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    mime: text('mime').notNull(),
    sizeBytes: bigint('size_bytes', { mode: 'number' }).notNull().default(0),
    width: integer('width'),
    height: integer('height'),
    variants: jsonb('variants').$type<AssetVariant[]>().notNull().default([]),
    variantsVersion: integer('variants_version').notNull().default(0),
    storageProvider: varchar('storage_provider', { length: 16 }).notNull(),
    // 'local' | 's3'
    storageKey: text('storage_key').notNull(),
    publicUrl: text('public_url').notNull(),
    altText: text('alt_text'),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    /** Set true once the upload is confirmed; pending rows are GC-eligible. */
    uploaded: boolean('uploaded').notNull().default(false),
    createdByType: varchar('created_by_type', { length: 16 }).notNull(),
    createdById: text('created_by_id').notNull(),
    createdAt,
    updatedAt,
  },
  (t) => ({
    orgIdx: index('cms_assets_org_idx').on(t.orgId),
    keyUq: uniqueIndex('cms_assets_key_uq').on(t.storageKey),
    variantsVersionIdx: index('cms_assets_variants_version_idx').on(t.variantsVersion),
  }),
);

// Locales: per-org list. is_default flags the org's fallback locale.
export const cmsLocales = pgTable(
  'cms_locales',
  {
    id: id('cml'),
    orgId: text('org_id')
      .notNull()
      .references(() => orgs.id, { onDelete: 'cascade' }),
    code: varchar('code', { length: 16 }).notNull(),
    name: text('name').notNull(),
    isDefault: boolean('is_default').notNull().default(false),
    position: integer('position').notNull().default(0),
    createdAt,
  },
  (t) => ({
    codeUq: uniqueIndex('cms_locales_code_uq').on(t.orgId, t.code),
  }),
);

// References: materialize "entry A links to entry B" edges so "what
// links to this entry" + ?include=author,company joins are cheap. The
// service rewrites this whenever an entry's data changes.
export const cmsReferences = pgTable(
  'cms_references',
  {
    id: id('cmr'),
    orgId: text('org_id')
      .notNull()
      .references(() => orgs.id, { onDelete: 'cascade' }),
    fromEntryId: text('from_entry_id')
      .notNull()
      .references(() => cmsEntries.id, { onDelete: 'cascade' }),
    toEntryId: text('to_entry_id')
      .notNull()
      .references(() => cmsEntries.id, { onDelete: 'cascade' }),
    fieldName: varchar('field_name', { length: 64 }).notNull(),
    position: integer('position').notNull().default(0),
    createdAt,
  },
  (t) => ({
    fromIdx: index('cms_references_from_idx').on(t.fromEntryId),
    toIdx: index('cms_references_to_idx').on(t.toEntryId),
  }),
);

// Asset references: materialize "entry A uses asset X" edges so deleting an
// asset can refuse while it is still referenced, and "what uses this asset"
// is cheap. kind distinguishes a typed asset field from an inline asset://
// token embedded in a markdown / rich_text body.
export const cmsAssetReferences = pgTable(
  'cms_asset_references',
  {
    id: id('cmar'),
    orgId: text('org_id')
      .notNull()
      .references(() => orgs.id, { onDelete: 'cascade' }),
    fromEntryId: text('from_entry_id')
      .notNull()
      .references(() => cmsEntries.id, { onDelete: 'cascade' }),
    assetId: text('asset_id')
      .notNull()
      .references(() => cmsAssets.id, { onDelete: 'cascade' }),
    fieldName: varchar('field_name', { length: 64 }).notNull(),
    kind: varchar('kind', { length: 16 }).notNull(),
    position: integer('position').notNull().default(0),
    createdAt,
  },
  (t) => ({
    fromIdx: index('cms_asset_references_from_idx').on(t.fromEntryId),
    assetIdx: index('cms_asset_references_asset_idx').on(t.assetId),
  }),
);

// ───────────────────────────── Analytics ─────────────────────────────
// Polymorphic page-view and search events. The first consumer is the
// CMS delivery API (subject_type='cms_entry'); landing pages, dashboard
// routes, and other surfaces use their own subject types without
// schema changes. Append-only; aggregation/rollups are deferred.

export const analyticsTrackers = pgTable(
  'analytics_trackers',
  {
    id: id('atr'),
    orgId: text('org_id')
      .notNull()
      .references(() => orgs.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    allowedOrigins: jsonb('allowed_origins').$type<string[]>().notNull().default([]),
    // HMAC secret used by `/v1/a/identify` to verify caller-supplied
    // `userHash` claims. NULL means anonymous-only identify is allowed
    // (and only honored when `requireVerifiedIdentity` is false).
    identityVerificationSecret: text('identity_verification_secret'),
    requireVerifiedIdentity: boolean('require_verified_identity').notNull().default(false),
    canonicalLocales: jsonb('canonical_locales').$type<string[]>().notNull().default([]),
    createdAt,
    updatedAt,
  },
  (t) => ({
    orgIdx: index('analytics_trackers_org_idx').on(t.orgId),
  }),
);

export const analyticsViewEvents = pgTable(
  'analytics_view_events',
  {
    id: id('avw'),
    orgId: text('org_id')
      .notNull()
      .references(() => orgs.id, { onDelete: 'cascade' }),
    subjectType: varchar('subject_type', { length: 32 }).notNull(),
    subjectId: text('subject_id').notNull(),
    trackerId: text('tracker_id').references(() => analyticsTrackers.id, {
      onDelete: 'set null',
    }),
    path: varchar('path', { length: 512 }),
    locale: varchar('locale', { length: 16 }),
    referrer: varchar('referrer', { length: 512 }),
    utmSource: varchar('utm_source', { length: 128 }),
    utmMedium: varchar('utm_medium', { length: 128 }),
    utmCampaign: varchar('utm_campaign', { length: 128 }),
    visitorId: varchar('visitor_id', { length: 64 }),
    // Resolved at ingest from `analytics_visitor_identities` when the
    // visitor has been linked to a known end-user (via widget identify or
    // tracker identify). Always nullable — most rows are anonymous.
    endUserId: text('end_user_id').references(() => endUsers.id, { onDelete: 'set null' }),
    userAgentClass: varchar('user_agent_class', { length: 16 }),
    dwellMs: integer('dwell_ms'),
    readDepth: integer('read_depth'),
    clientViewId: varchar('client_view_id', { length: 64 }),
    source: varchar('source', { length: 8 }).notNull(),
    // ISO 3166-1 alpha-2 country code, derived server-side from the client
    // IP via a local MaxMind-format GeoIP DB. Always nullable: ingest works
    // without a configured DB (column stays NULL), and bot/private/unknown
    // IPs also resolve to NULL.
    country: varchar('country', { length: 2 }),
    metadata: jsonb('metadata').$type<Record<string, unknown>>(),
    createdAt,
  },
  (t) => ({
    orgIdx: index('analytics_view_events_org_idx').on(t.orgId, t.createdAt),
    subjectIdx: index('analytics_view_events_subject_idx').on(
      t.orgId,
      t.subjectType,
      t.subjectId,
      t.createdAt,
    ),
    typeIdx: index('analytics_view_events_type_idx').on(
      t.orgId,
      t.subjectType,
      t.createdAt,
    ),
    trackerIdx: index('analytics_view_events_tracker_idx').on(
      t.orgId,
      t.trackerId,
      t.createdAt,
    ),
    endUserIdx: index('analytics_view_events_end_user_idx').on(
      t.orgId,
      t.endUserId,
      t.createdAt,
    ),
    visitorIdx: index('analytics_view_events_visitor_idx').on(
      t.orgId,
      t.visitorId,
      t.createdAt,
    ),
    clientViewUq: uniqueIndex('analytics_view_events_client_view_uq')
      .on(t.orgId, t.clientViewId)
      .where(sql`client_view_id IS NOT NULL`),
  }),
);

export const analyticsSearchEvents = pgTable(
  'analytics_search_events',
  {
    id: id('asr'),
    orgId: text('org_id')
      .notNull()
      .references(() => orgs.id, { onDelete: 'cascade' }),
    subjectType: varchar('subject_type', { length: 32 }).notNull(),
    query: varchar('query', { length: 256 }).notNull(),
    trackerId: text('tracker_id').references(() => analyticsTrackers.id, {
      onDelete: 'set null',
    }),
    locale: varchar('locale', { length: 16 }),
    resultCount: integer('result_count').notNull(),
    visitorId: varchar('visitor_id', { length: 64 }),
    endUserId: text('end_user_id').references(() => endUsers.id, { onDelete: 'set null' }),
    createdAt,
  },
  (t) => ({
    zeroResultIdx: index('analytics_search_events_zero_idx').on(
      t.orgId,
      t.subjectType,
      t.resultCount,
      t.createdAt,
    ),
    trackerIdx: index('analytics_search_events_tracker_idx').on(
      t.orgId,
      t.trackerId,
      t.createdAt,
    ),
    orgIdx: index('analytics_search_events_org_idx').on(t.orgId, t.createdAt),
    endUserIdx: index('analytics_search_events_end_user_idx').on(
      t.orgId,
      t.endUserId,
      t.createdAt,
    ),
    visitorIdx: index('analytics_search_events_visitor_idx').on(
      t.orgId,
      t.visitorId,
      t.createdAt,
    ),
  }),
);

// Bridge table: maps an opaque analytics `visitor_id` (localStorage cookie
// minted by `apps/analytics-tracker`) to an `end_users` row once a visitor
// has been linked to a known identity. Written by the widget ingest path
// (when a chat session resolves an end-user with a visitorId) and by the
// `/v1/a/identify` endpoint. Read on every analytics ingest to stamp
// `end_user_id` on new event rows.
export const analyticsVisitorIdentities = pgTable(
  'analytics_visitor_identities',
  {
    id: id('avi'),
    orgId: text('org_id')
      .notNull()
      .references(() => orgs.id, { onDelete: 'cascade' }),
    visitorId: varchar('visitor_id', { length: 64 }).notNull(),
    endUserId: text('end_user_id')
      .notNull()
      .references(() => endUsers.id, { onDelete: 'cascade' }),
    createdAt,
    updatedAt,
  },
  (t) => ({
    visitorUq: uniqueIndex('analytics_visitor_identities_visitor_uq').on(t.orgId, t.visitorId),
    endUserIdx: index('analytics_visitor_identities_end_user_idx').on(t.orgId, t.endUserId),
  }),
);

// Server-side product events (`trial.started`, `teammate.invited`, …) sent
// by the org's own backend through `POST /v1/events`. Unlike view/search
// events they are trusted (admin key), idempotent on the caller's event id,
// and emitted onto the event stream so segments and journeys can react.
export const analyticsProductEvents = pgTable(
  'analytics_product_events',
  {
    id: id('ape'),
    orgId: text('org_id')
      .notNull()
      .references(() => orgs.id, { onDelete: 'cascade' }),
    externalEventId: varchar('external_event_id', { length: 128 }).notNull(),
    name: varchar('name', { length: 64 }).notNull(),
    endUserId: text('end_user_id').references(() => endUsers.id, { onDelete: 'set null' }),
    contactId: text('contact_id').references(() => crmContacts.id, { onDelete: 'set null' }),
    properties: jsonb('properties').$type<Record<string, unknown>>().notNull().default({}),
    occurredAt: timestamp('occurred_at', { withTimezone: true }).notNull(),
    receivedAt: timestamp('received_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    externalUq: uniqueIndex('analytics_product_events_external_uq').on(t.orgId, t.externalEventId),
    nameIdx: index('analytics_product_events_name_idx').on(t.orgId, t.name, t.occurredAt),
    contactIdx: index('analytics_product_events_contact_idx').on(t.contactId, t.name, t.occurredAt),
    endUserIdx: index('analytics_product_events_end_user_idx').on(t.endUserId, t.name, t.occurredAt),
  }),
);

// ───────────────────────────── Curator jobs ──────────────────────────
// Persistent queue for curator background jobs. The bundled in-process
// runner (or any admin-authenticated runner) claims pending rows via
// SELECT … FOR UPDATE SKIP LOCKED, runs the job, and acks/fails.
// `job_uri` is the dispatch key — `skill://...` for LLM-driven
// markdown skills, `task://...` for code-defined deterministic tasks.
export const curatorJobs = pgTable(
  'curator_jobs',
  {
    id: id('cjob'),
    orgId: text('org_id')
      .notNull()
      .references(() => orgs.id, { onDelete: 'cascade' }),
    jobUri: text('job_uri').notNull(),
    userPrompt: text('user_prompt').notNull(),
    sourceEventType: text('source_event_type'),
    sourceEventPayload: jsonb('source_event_payload'),
    dedupeKey: text('dedupe_key'),
    status: varchar('status', { length: 32 }).notNull().default('pending'),
    priority: integer('priority').notNull().default(0),
    attempts: integer('attempts').notNull().default(0),
    maxAttempts: integer('max_attempts').notNull().default(5),
    nextAttemptAt: timestamp('next_attempt_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    leaseExpiresAt: timestamp('lease_expires_at', { withTimezone: true }),
    leaseHolder: text('lease_holder'),
    lastError: text('last_error'),
    lastErrorCode: varchar('last_error_code', { length: 64 }),
    failedStep: varchar('failed_step', { length: 64 }),
    providerFailures: integer('provider_failures').notNull().default(0),
    lastReplyText: text('last_reply_text'),
    lastToolCalls: integer('last_tool_calls'),
    lastTotalTokens: integer('last_total_tokens'),
    spentTokens: integer('spent_tokens').notNull().default(0),
    progress: jsonb('progress').$type<WebImportProgress>(),
    createdAt,
    updatedAt,
    doneAt: timestamp('done_at', { withTimezone: true }),
  },
  (t) => ({
    orgStatusIdx: index('curator_jobs_org_status_idx').on(t.orgId, t.status),
    pendingIdx: index('curator_jobs_pending_idx').on(t.nextAttemptAt),
    claimIdx: index('curator_jobs_claim_idx')
      .on(t.orgId, t.priority.desc(), t.nextAttemptAt)
      .where(sql`status = 'pending'`),
    dedupeUq: uniqueIndex('curator_jobs_dedupe_uq')
      .on(t.orgId, t.dedupeKey)
      .where(sql`dedupe_key IS NOT NULL AND status = 'pending'`),
    failedRetryableIdx: index('curator_jobs_failed_retryable_idx')
      .on(t.orgId)
      .where(sql`status = 'failed_retryable'`),
  }),
);

// ─────────────────────────────── Outreach ────────────────────────────
// Operator-defined campaigns (segment + brief + email channel + cadence)
// and the per-contact proposal queue. The contact-extract / hygiene
// curators pre-populate `crm_contacts`; the outreach curator drafts
// initials per (campaign, contact) → review → approve → send via the
// existing email channel. Replies thread into normal conversations
// (reply attribution via `conv_conversations.outreach_campaign_id`).
// Campaigns may define `sequence_steps` (waitDays + brief per step); a
// scheduled curator drafts `kind='followup'` proposals for silent
// threads — stopped by any inbound reply, unsubscribe, or dismissal.
export const outreachCampaigns = pgTable(
  'outreach_campaigns',
  {
    id: id('ocmp'),
    orgId: text('org_id')
      .notNull()
      .references(() => orgs.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    brief: text('brief').notNull(),
    segmentId: text('segment_id').references(() => crmSegments.id, { onDelete: 'restrict' }),
    channelId: text('channel_id')
      .notNull()
      .references(() => convChannels.id, { onDelete: 'restrict' }),
    cadenceRules: jsonb('cadence_rules')
      .$type<{
        maxPerWeekPerContact?: number;
        quietHoursStart?: string;
        quietHoursEnd?: string;
        blackoutDates?: string[];
      }>()
      .notNull()
      .default({}),
    sequenceSteps: jsonb('sequence_steps')
      .$type<{ waitDays: number; brief: string }[]>()
      .notNull()
      .default([]),
    extractionSchema: jsonb('extraction_schema')
      .$type<
        {
          key: string;
          label: string;
          type: 'string' | 'number' | 'date' | 'boolean' | 'enum';
          description: string;
          options?: string[];
          tagPrefix?: string;
        }[]
      >()
      .notNull()
      .default([]),
    ctaUrl: text('cta_url'),
    enabled: boolean('enabled').notNull().default(false),
    autoDraftFirstTouch: boolean('auto_draft_first_touch').notNull().default(false),
    autoDraftReplies: boolean('auto_draft_replies').notNull().default(true),
    autoCurateEdits: boolean('auto_curate_edits').notNull().default(false),
    unsubscribeRequired: boolean('unsubscribe_required').notNull().default(true),
    createdByActorType: varchar('created_by_actor_type', { length: 16 }).notNull(),
    createdByActorId: text('created_by_actor_id').notNull(),
    createdAt,
    updatedAt,
  },
  (t) => ({
    orgIdx: index('outreach_campaigns_org_idx').on(t.orgId),
    nameUq: uniqueIndex('outreach_campaigns_org_name_uq').on(t.orgId, t.name),
    enabledIdx: index('outreach_campaigns_enabled_idx')
      .on(t.orgId, t.enabled)
      .where(sql`enabled = true`),
  }),
);

export const outreachProposals = pgTable(
  'outreach_proposals',
  {
    id: id('oprp'),
    orgId: text('org_id')
      .notNull()
      .references(() => orgs.id, { onDelete: 'cascade' }),
    campaignId: text('campaign_id').references(() => outreachCampaigns.id, { onDelete: 'cascade' }),
    journeyId: text('journey_id').references((): AnyPgColumn => journeys.id, { onDelete: 'cascade' }),
    contactId: text('contact_id')
      .notNull()
      .references(() => crmContacts.id, { onDelete: 'cascade' }),
    conversationId: text('conversation_id').references(() => convConversations.id, {
      onDelete: 'set null',
    }),
    kind: varchar('kind', { length: 16 }).notNull(),
    // 'initial' | 'reply' | 'followup'
    sequenceStep: integer('sequence_step'),
    journeyEnrollmentId: text('journey_enrollment_id'),
    journeyStepRunId: text('journey_step_run_id'),
    journeyDelivery: jsonb('journey_delivery').$type<Record<string, unknown>>(),
    channelId: text('channel_id').references(() => convChannels.id, { onDelete: 'set null' }),
    draftSubject: text('draft_subject'),
    draftBody: text('draft_body').notNull(),
    originalDraftBody: text('original_draft_body'),
    evidence: jsonb('evidence').$type<Record<string, unknown>>().notNull().default({}),
    proposedSendAt: timestamp('proposed_send_at', { withTimezone: true }),
    scheduledSendAt: timestamp('scheduled_send_at', { withTimezone: true }),
    sendAttempts: integer('send_attempts').notNull().default(0),
    status: varchar('status', { length: 16 }).notNull().default('pending'),
    // 'pending' | 'approved' | 'sent' | 'failed' | 'dismissed' | 'withdrawn'
    proposedByActorType: varchar('proposed_by_actor_type', { length: 16 }).notNull(),
    proposedByActorId: text('proposed_by_actor_id').notNull(),
    decidedByActorType: varchar('decided_by_actor_type', { length: 16 }),
    decidedByActorId: text('decided_by_actor_id'),
    decidedAt: timestamp('decided_at', { withTimezone: true }),
    firstViewedAt: timestamp('first_viewed_at', { withTimezone: true }),
    viewedByActorType: varchar('viewed_by_actor_type', { length: 16 }),
    viewedByActorId: text('viewed_by_actor_id'),
    revisionCount: integer('revision_count').notNull().default(0),
    lastRevisedAt: timestamp('last_revised_at', { withTimezone: true }),
    lastRevisionReason: text('last_revision_reason'),
    revisedByActorType: varchar('revised_by_actor_type', { length: 16 }),
    revisedByActorId: text('revised_by_actor_id'),
    revisedAfterReviewAt: timestamp('revised_after_review_at', { withTimezone: true }),
    sentAt: timestamp('sent_at', { withTimezone: true }),
    sentMessageId: text('sent_message_id').references(() => convMessages.id, {
      onDelete: 'set null',
    }),
    failureReason: text('failure_reason'),
    dismissReason: text('dismiss_reason'),
    withdrawReason: text('withdraw_reason'),
    createdAt,
    updatedAt,
  },
  (t) => ({
    orgStatusIdx: index('outreach_proposals_org_status_idx').on(t.orgId, t.status),
    campaignIdx: index('outreach_proposals_campaign_idx').on(t.campaignId),
    journeyIdx: index('outreach_proposals_journey_idx').on(t.journeyId),
    contactIdx: index('outreach_proposals_contact_idx').on(t.contactId),
    conversationIdx: index('outreach_proposals_conversation_idx').on(t.conversationId),
    scheduledSendIdx: index('outreach_proposals_scheduled_send_idx')
      .on(t.scheduledSendAt)
      .where(sql`status = 'approved'`),
    openPairUq: uniqueIndex('outreach_proposals_open_pair_uq')
      .on(t.campaignId, t.contactId, t.kind)
      .where(sql`status IN ('pending', 'approved') AND kind <> 'journey'`),
    journeyStepUq: uniqueIndex('outreach_proposals_journey_step_contact_uq')
      .on(t.journeyStepRunId, t.contactId)
      .where(sql`journey_step_run_id IS NOT NULL`),
  }),
);

// Journeys: a versioned graph (triggers, waits, branches, messages, goals)
// that wraps one outreach campaign. The campaign keeps the channel, brief,
// cadence and extraction schema; `journey_versions.spec` holds the graph.
// A version is a draft until a signed-in person confirms publish, after
// which its spec never changes — edits always start a new draft version.
export const journeys = pgTable(
  'journeys',
  {
    id: id('jrn'),
    orgId: text('org_id')
      .notNull()
      .references(() => orgs.id, { onDelete: 'cascade' }),
    outreachCampaignId: text('outreach_campaign_id').references(() => outreachCampaigns.id, { onDelete: 'restrict' }),
    senderChannelId: text('sender_channel_id').references(() => convChannels.id, { onDelete: 'set null' }),
    name: text('name').notNull(),
    description: text('description'),
    status: varchar('status', { length: 16 }).notNull().default('draft'),
    liveVersion: integer('live_version'),
    nextEntryAt: timestamp('next_entry_at', { withTimezone: true }),
    entryCursor: text('entry_cursor'),
    guardrailResets: jsonb('guardrail_resets').$type<Record<string, string>>().notNull().default({}),
    pausedNodes: jsonb('paused_nodes')
      .$type<Record<string, { reason: string; pausedAt: string; by: string; metric?: string; rate?: number }>>()
      .notNull()
      .default({}),
    createdByActorType: varchar('created_by_actor_type', { length: 16 }).notNull(),
    createdByActorId: text('created_by_actor_id').notNull(),
    archivedAt: timestamp('archived_at', { withTimezone: true }),
    createdAt,
    updatedAt,
  },
  (t) => ({
    nameUq: uniqueIndex('journeys_org_name_uq').on(t.orgId, t.name),
    campaignUq: uniqueIndex('journeys_campaign_uq')
      .on(t.outreachCampaignId)
      .where(sql`status <> 'archived'`),
    nextEntryIdx: index('journeys_next_entry_idx')
      .on(t.nextEntryAt)
      .where(sql`status = 'live'`),
  }),
);

export const journeyVersions = pgTable(
  'journey_versions',
  {
    id: id('jrv'),
    orgId: text('org_id')
      .notNull()
      .references(() => orgs.id, { onDelete: 'cascade' }),
    journeyId: text('journey_id')
      .notNull()
      .references(() => journeys.id, { onDelete: 'cascade' }),
    number: integer('number').notNull(),
    spec: jsonb('spec').$type<Record<string, unknown>>().notNull(),
    specHash: varchar('spec_hash', { length: 64 }).notNull(),
    parentVersion: integer('parent_version'),
    changeSummary: text('change_summary'),
    proposal: jsonb('proposal').$type<Record<string, unknown>>(),
    pinnedTemplates: jsonb('pinned_templates').$type<Record<string, string>>().notNull().default({}),
    validation: jsonb('validation').$type<Record<string, unknown>>(),
    createdByActorType: varchar('created_by_actor_type', { length: 16 }).notNull(),
    createdByActorId: text('created_by_actor_id').notNull(),
    publishFingerprint: varchar('publish_fingerprint', { length: 64 }),
    publishRequestedAt: timestamp('publish_requested_at', { withTimezone: true }),
    publishRequestedByActorType: varchar('publish_requested_by_actor_type', { length: 16 }),
    publishRequestedByActorId: text('publish_requested_by_actor_id'),
    publishedAt: timestamp('published_at', { withTimezone: true }),
    publishedByActorId: text('published_by_actor_id'),
    createdAt,
    updatedAt,
  },
  (t) => ({
    numberUq: uniqueIndex('journey_versions_number_uq').on(t.journeyId, t.number),
    orgIdx: index('journey_versions_org_idx').on(t.orgId),
  }),
);

// One person's run through one journey version. Keyed on the CRM contact
// when known, else the identity end user, so anonymous-to-identified
// visitors can enter too. `subject_key` is `c:<contactId>` or `eu:<endUserId>`.
export const journeyEnrollments = pgTable(
  'journey_enrollments',
  {
    id: id('jen'),
    orgId: text('org_id')
      .notNull()
      .references(() => orgs.id, { onDelete: 'cascade' }),
    journeyId: text('journey_id')
      .notNull()
      .references(() => journeys.id, { onDelete: 'cascade' }),
    version: integer('version').notNull(),
    contactId: text('contact_id').references(() => crmContacts.id, { onDelete: 'set null' }),
    endUserId: text('end_user_id').references(() => endUsers.id, { onDelete: 'set null' }),
    companyId: text('company_id').references(() => crmCompanies.id, { onDelete: 'set null' }),
    subjectKey: varchar('subject_key', { length: 80 }).notNull(),
    entryKey: text('entry_key').notNull().default(''),
    state: varchar('state', { length: 16 }).notNull().default('active'),
    currentNode: varchar('current_node', { length: 48 }),
    visits: jsonb('visits').$type<Record<string, number>>().notNull().default({}),
    context: jsonb('context').$type<Record<string, unknown>>().notNull().default({}),
    conversationId: text('conversation_id'),
    holdout: boolean('holdout').notNull().default(false),
    source: jsonb('source').$type<Record<string, unknown>>().notNull().default({}),
    enteredAt: timestamp('entered_at', { withTimezone: true }).notNull().defaultNow(),
    nextRunAt: timestamp('next_run_at', { withTimezone: true }),
    idleDeadlineAt: timestamp('idle_deadline_at', { withTimezone: true }),
    goalReachedAt: timestamp('goal_reached_at', { withTimezone: true }),
    exitedAt: timestamp('exited_at', { withTimezone: true }),
    exitReason: varchar('exit_reason', { length: 48 }),
    stepErrors: integer('step_errors').notNull().default(0),
    lastError: text('last_error'),
    createdAt,
    updatedAt,
  },
  (t) => ({
    openSubjectUq: uniqueIndex('journey_enrollments_open_subject_uq')
      .on(t.journeyId, t.subjectKey, t.entryKey)
      .where(sql`state IN ('active', 'waiting')`),
    claimIdx: index('journey_enrollments_claim_idx')
      .on(t.nextRunAt)
      .where(sql`state = 'active'`),
    journeyIdx: index('journey_enrollments_journey_idx').on(t.journeyId, t.state),
    contactIdx: index('journey_enrollments_contact_idx').on(t.contactId),
    endUserIdx: index('journey_enrollments_end_user_idx').on(t.endUserId),
    companyIdx: index('journey_enrollments_company_idx').on(t.companyId),
  }),
);

// The explanation trail: one row per node visit. (enrollment, node, visit)
// is the idempotency key, so a re-run after a crash reuses the stored
// outcome instead of acting twice.
export const journeyStepRuns = pgTable(
  'journey_step_runs',
  {
    id: id('jsr'),
    orgId: text('org_id')
      .notNull()
      .references(() => orgs.id, { onDelete: 'cascade' }),
    enrollmentId: text('enrollment_id')
      .notNull()
      .references(() => journeyEnrollments.id, { onDelete: 'cascade' }),
    nodeId: varchar('node_id', { length: 48 }).notNull(),
    nodeType: varchar('node_type', { length: 16 }).notNull(),
    version: integer('version'),
    visit: integer('visit').notNull(),
    attempt: integer('attempt').notNull().default(1),
    status: varchar('status', { length: 16 }).notNull(),
    input: jsonb('input').$type<Record<string, unknown>>().notNull().default({}),
    output: jsonb('output').$type<Record<string, unknown>>().notNull().default({}),
    edgeTaken: varchar('edge_taken', { length: 64 }),
    reason: text('reason'),
    proposalId: text('proposal_id'),
    startedAt: timestamp('started_at', { withTimezone: true }).notNull().defaultNow(),
    finishedAt: timestamp('finished_at', { withTimezone: true }),
  },
  (t) => ({
    visitUq: uniqueIndex('journey_step_runs_visit_uq').on(t.enrollmentId, t.nodeId, t.visit),
    enrollmentIdx: index('journey_step_runs_enrollment_idx').on(t.enrollmentId, t.startedAt),
  }),
);

export const journeyWaits = pgTable(
  'journey_waits',
  {
    id: id('jwt'),
    orgId: text('org_id')
      .notNull()
      .references(() => orgs.id, { onDelete: 'cascade' }),
    enrollmentId: text('enrollment_id')
      .notNull()
      .references(() => journeyEnrollments.id, { onDelete: 'cascade' }),
    stepRunId: text('step_run_id')
      .notNull()
      .references(() => journeyStepRuns.id, { onDelete: 'cascade' }),
    kind: varchar('kind', { length: 24 }).notNull(),
    wakeAt: timestamp('wake_at', { withTimezone: true }),
    eventKey: varchar('event_key', { length: 96 }),
    match: jsonb('match').$type<Record<string, unknown>>().notNull().default({}),
    timeoutAt: timestamp('timeout_at', { withTimezone: true }),
    resolvedAt: timestamp('resolved_at', { withTimezone: true }),
    resolution: varchar('resolution', { length: 24 }),
    createdAt,
  },
  (t) => ({
    wakeIdx: index('journey_waits_wake_idx')
      .on(t.wakeAt)
      .where(sql`resolved_at IS NULL`),
    timeoutIdx: index('journey_waits_timeout_idx')
      .on(t.timeoutAt)
      .where(sql`resolved_at IS NULL`),
    eventIdx: index('journey_waits_event_idx')
      .on(t.orgId, t.eventKey)
      .where(sql`resolved_at IS NULL`),
    enrollmentIdx: index('journey_waits_enrollment_idx').on(t.enrollmentId),
  }),
);

// Events copied in by JourneyEventSink inside the emitting transaction and
// drained by the runtime worker, so no event is lost to a missed NOTIFY.
// Org-only RLS (no end-user clause) because the sink also runs inside
// end-user self-service requests.
export const journeyEventInbox = pgTable(
  'journey_event_inbox',
  {
    id: id('jei'),
    orgId: text('org_id')
      .notNull()
      .references(() => orgs.id, { onDelete: 'cascade' }),
    eventId: text('event_id').notNull(),
    type: varchar('type', { length: 96 }).notNull(),
    actorId: text('actor_id'),
    hopCount: integer('hop_count').notNull().default(0),
    payload: jsonb('payload').$type<Record<string, unknown>>().notNull().default({}),
    processedAt: timestamp('processed_at', { withTimezone: true }),
    attempts: integer('attempts').notNull().default(0),
    nextAttemptAt: timestamp('next_attempt_at', { withTimezone: true }),
    lastError: text('last_error'),
    createdAt,
  },
  (t) => ({
    pendingIdx: index('journey_event_inbox_pending_idx')
      .on(t.createdAt)
      .where(sql`processed_at IS NULL`),
  }),
);

// Org-saved journey templates: a parameterised spec (`{{param:key}}`
// placeholders) the Architect instantiates from a brief. Built-in starter
// templates live in code; these are the org's own, saved from a journey.
export const journeyTemplates = pgTable(
  'journey_templates',
  {
    id: id('jtpl'),
    orgId: text('org_id')
      .notNull()
      .references(() => orgs.id, { onDelete: 'cascade' }),
    slug: varchar('slug', { length: 64 }).notNull(),
    locale: varchar('locale', { length: 10 }).notNull(),
    title: text('title').notNull(),
    description: text('description').notNull(),
    tags: jsonb('tags').$type<string[]>().notNull().default([]),
    params: jsonb('params').$type<{ key: string; description: string; required: boolean }[]>().notNull().default([]),
    spec: jsonb('spec').$type<Record<string, unknown>>().notNull(),
    createdByActorType: varchar('created_by_actor_type', { length: 16 }).notNull(),
    createdByActorId: text('created_by_actor_id').notNull(),
    createdAt,
    updatedAt,
  },
  (t) => ({
    slugUq: uniqueIndex('journey_templates_slug_uq').on(t.orgId, t.slug, t.locale),
  }),
);

export const journeyApprovals = pgTable(
  'journey_approvals',
  {
    id: id('japr'),
    orgId: text('org_id')
      .notNull()
      .references(() => orgs.id, { onDelete: 'cascade' }),
    journeyId: text('journey_id')
      .notNull()
      .references(() => journeys.id, { onDelete: 'cascade' }),
    enrollmentId: text('enrollment_id')
      .notNull()
      .references(() => journeyEnrollments.id, { onDelete: 'cascade' }),
    stepRunId: text('step_run_id').notNull(),
    nodeId: varchar('node_id', { length: 48 }).notNull(),
    contactId: text('contact_id'),
    title: text('title').notNull(),
    instructions: text('instructions'),
    status: varchar('status', { length: 16 }).notNull().default('pending'),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    decidedByActorId: text('decided_by_actor_id'),
    decidedAt: timestamp('decided_at', { withTimezone: true }),
    note: text('note'),
    createdAt,
    updatedAt,
  },
  (t) => ({
    stepRunUq: uniqueIndex('journey_approvals_step_run_uq').on(t.stepRunId),
    pendingIdx: index('journey_approvals_pending_idx').on(t.orgId, t.status),
  }),
);

export const outreachEmailTemplates = pgTable(
  'outreach_email_templates',
  {
    id: id('oetp'),
    orgId: text('org_id')
      .notNull()
      .references(() => orgs.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    description: text('description'),
    mjml: text('mjml').notNull(),
    isDefault: boolean('is_default').notNull().default(false),
    createdByActorType: varchar('created_by_actor_type', { length: 16 }).notNull(),
    createdByActorId: text('created_by_actor_id').notNull(),
    updatedByActorType: varchar('updated_by_actor_type', { length: 16 }),
    updatedByActorId: text('updated_by_actor_id'),
    createdAt,
    updatedAt,
  },
  (t) => ({
    orgIdx: index('outreach_email_templates_org_idx').on(t.orgId),
    nameUq: uniqueIndex('outreach_email_templates_org_name_uq').on(t.orgId, t.name),
    defaultUq: uniqueIndex('outreach_email_templates_org_default_uq')
      .on(t.orgId)
      .where(sql`is_default = true`),
  }),
);

export const outreachBroadcasts = pgTable(
  'outreach_broadcasts',
  {
    id: id('obc'),
    orgId: text('org_id')
      .notNull()
      .references(() => orgs.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    segmentId: text('segment_id')
      .notNull()
      .references(() => crmSegments.id, { onDelete: 'restrict' }),
    channelId: text('channel_id')
      .notNull()
      .references(() => convChannels.id, { onDelete: 'restrict' }),
    emailTemplateId: text('email_template_id').references(() => outreachEmailTemplates.id, {
      onDelete: 'restrict',
    }),
    subject: text('subject').notNull(),
    preheader: text('preheader'),
    contentFormat: varchar('content_format', { length: 16 }).notNull(),
    body: text('body').notNull(),
    status: varchar('status', { length: 16 }).notNull().default('pending'),
    scheduledSendAt: timestamp('scheduled_send_at', { withTimezone: true }),
    maxPerHour: integer('max_per_hour'),
    approvedHtml: text('approved_html'),
    approvedFingerprint: varchar('approved_fingerprint', { length: 64 }),
    approvedAudienceCount: integer('approved_audience_count'),
    proposedByActorType: varchar('proposed_by_actor_type', { length: 16 }).notNull(),
    proposedByActorId: text('proposed_by_actor_id').notNull(),
    decidedByActorType: varchar('decided_by_actor_type', { length: 16 }),
    decidedByActorId: text('decided_by_actor_id'),
    decidedAt: timestamp('decided_at', { withTimezone: true }),
    startedAt: timestamp('started_at', { withTimezone: true }),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    dismissReason: text('dismiss_reason'),
    cancelReason: text('cancel_reason'),
    failureReason: text('failure_reason'),
    createdAt,
    updatedAt,
  },
  (t) => ({
    orgStatusIdx: index('outreach_broadcasts_org_status_idx').on(t.orgId, t.status),
    nameUq: uniqueIndex('outreach_broadcasts_org_name_uq').on(t.orgId, t.name),
    dueIdx: index('outreach_broadcasts_due_idx')
      .on(t.scheduledSendAt)
      .where(sql`status IN ('approved', 'sending')`),
  }),
);

export const outreachBroadcastRecipients = pgTable(
  'outreach_broadcast_recipients',
  {
    id: id('obr'),
    orgId: text('org_id')
      .notNull()
      .references(() => orgs.id, { onDelete: 'cascade' }),
    broadcastId: text('broadcast_id')
      .notNull()
      .references(() => outreachBroadcasts.id, { onDelete: 'cascade' }),
    contactId: text('contact_id').references(() => crmContacts.id, { onDelete: 'set null' }),
    address: text('address').notNull(),
    status: varchar('status', { length: 16 }).notNull().default('queued'),
    skipReason: varchar('skip_reason', { length: 32 }),
    failureReason: text('failure_reason'),
    attempts: integer('attempts').notNull().default(0),
    messageIdHeader: text('message_id_header'),
    sentAt: timestamp('sent_at', { withTimezone: true }),
    conversationId: text('conversation_id').references(() => convConversations.id, {
      onDelete: 'set null',
    }),
    repliedAt: timestamp('replied_at', { withTimezone: true }),
    unsubscribedAt: timestamp('unsubscribed_at', { withTimezone: true }),
    notBefore: timestamp('not_before', { withTimezone: true }),
    createdAt,
    updatedAt,
  },
  (t) => ({
    broadcastAddressUq: uniqueIndex('outreach_broadcast_recipients_address_uq').on(
      t.broadcastId,
      t.address,
    ),
    broadcastStatusIdx: index('outreach_broadcast_recipients_status_idx').on(
      t.broadcastId,
      t.status,
    ),
    messageIdIdx: index('outreach_broadcast_recipients_message_id_idx')
      .on(t.orgId, t.messageIdHeader)
      .where(sql`message_id_header IS NOT NULL`),
    contactIdx: index('outreach_broadcast_recipients_contact_idx').on(t.contactId),
  }),
);

// Deployment-wide singleton config. Not org-scoped: rows here describe the
// Munin install itself (e.g. `instance_id`, future phone-home flags). Access
// goes through the bypass-RLS path; never accessed in tenant-scoped requests.
export const systemConfig = pgTable('system_config', {
  key: text('key').primaryKey(),
  value: jsonb('value').notNull().$type<unknown>(),
  createdAt,
  updatedAt,
});

// Feedback items submitted by org members, awaiting admin approval to
// forward to Munin's cloud roadmap. Approval POSTs to MUNIN_FEEDBACK_INTAKE_URL
// and deletes the row on success. Rejection just deletes. The module is
// gated by MUNIN_FEEDBACK_ENABLED (default false on OSS, true on cloud).
export const feedbackOutbox = pgTable(
  'feedback_outbox',
  {
    id: id('fb'),
    orgId: text('org_id')
      .notNull()
      .references((): AnyPgColumn => orgs.id, { onDelete: 'cascade' }),
    submittedByUserId: text('submitted_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    title: text('title').notNull(),
    body: text('body').notNull(),
    appScope: varchar('app_scope', { length: 32 }),
    includeOrgName: boolean('include_org_name').notNull().default(false),
    includeUserName: boolean('include_user_name').notNull().default(false),
    status: varchar('status', { length: 16 }).notNull().default('pending'),
    // 'pending' | 'approved' | 'dismissed'
    approvedAt: timestamp('approved_at', { withTimezone: true }),
    sentAt: timestamp('sent_at', { withTimezone: true }),
    forwardError: text('forward_error'),
    dismissReason: text('dismiss_reason'),
    decidedByActorType: varchar('decided_by_actor_type', { length: 16 }),
    decidedByActorId: text('decided_by_actor_id'),
    decidedAt: timestamp('decided_at', { withTimezone: true }),
    createdAt,
    updatedAt,
  },
  (t) => ({
    orgIdx: index('feedback_outbox_org_idx').on(t.orgId, t.createdAt),
    orgStatusIdx: index('feedback_outbox_org_status_idx').on(t.orgId, t.status, t.decidedAt),
  }),
);

// Org-scoped operational alerts. First member of the `system_*` MCP/REST
// namespace for platform-health surfaces. Lifecycle: open → (ack) → resolved.
// One open alert per (org, source, subject) is enforced by a partial unique
// index defined in the migration (uses COALESCE on subject_id so NULL-subject
// alerts dedupe correctly).
export const orgAlerts = pgTable(
  'org_alerts',
  {
    id: id('alr'),
    orgId: text('org_id')
      .notNull()
      .references((): AnyPgColumn => orgs.id, { onDelete: 'cascade' }),
    source: varchar('source', { length: 32 }).notNull(),
    subjectId: text('subject_id'),
    userId: text('user_id').references(() => users.id, { onDelete: 'cascade' }),
    severity: varchar('severity', { length: 16 }).notNull(),
    title: text('title').notNull(),
    detail: text('detail'),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    ctaHref: text('cta_href'),
    ctaLabelKey: text('cta_label_key'),
    openedAt: timestamp('opened_at', { withTimezone: true }).notNull().defaultNow(),
    lastSeenAt: timestamp('last_seen_at', { withTimezone: true }).notNull().defaultNow(),
    occurrenceCount: integer('occurrence_count').notNull().default(1),
    acknowledgedAt: timestamp('acknowledged_at', { withTimezone: true }),
    acknowledgedBy: text('acknowledged_by'),
    resolvedAt: timestamp('resolved_at', { withTimezone: true }),
    createdAt,
    updatedAt,
  },
  (t) => ({
    orgOpenIdx: index('org_alerts_org_resolved_idx').on(t.orgId, t.resolvedAt),
    orgOpenedIdx: index('org_alerts_org_opened_idx').on(t.orgId, t.openedAt),
    userOpenIdx: index('org_alerts_user_open_idx').on(t.orgId, t.userId, t.resolvedAt),
  }),
);

export const alertNotifications = pgTable(
  'alert_notifications',
  {
    id: id('alnf'),
    orgId: text('org_id')
      .notNull()
      .references((): AnyPgColumn => orgs.id, { onDelete: 'cascade' }),
    alertId: text('alert_id')
      .notNull()
      .references(() => orgAlerts.id, { onDelete: 'cascade' }),
    recipientUserId: text('recipient_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    email: text('email').notNull(),
    attempt: integer('attempt').notNull().default(0),
    error: text('error'),
    deliveredAt: timestamp('delivered_at', { withTimezone: true }),
    nextAttemptAt: timestamp('next_attempt_at', { withTimezone: true }).notNull().defaultNow(),
    createdAt,
  },
  (t) => ({
    recipientUq: uniqueIndex('alert_notifications_alert_recipient_uq').on(
      t.alertId,
      t.recipientUserId,
    ),
    pendingIdx: index('alert_notifications_pending_idx').on(t.nextAttemptAt),
    orgIdx: index('alert_notifications_org_idx').on(t.orgId),
  }),
);

export const pushDevices = pgTable(
  'push_devices',
  {
    id: id('pdv'),
    orgId: text('org_id')
      .notNull()
      .references((): AnyPgColumn => orgs.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    platform: varchar('platform', { length: 16 }).notNull().default('ios'),
    token: text('token').notNull(),
    environment: varchar('environment', { length: 16 }).notNull(),
    kinds: text('kinds').array().notNull(),
    lastSeenAt: timestamp('last_seen_at', { withTimezone: true }).notNull().defaultNow(),
    createdAt,
  },
  (t) => ({
    tokenUq: uniqueIndex('push_devices_org_token_uq').on(t.orgId, t.token),
    userIdx: index('push_devices_user_idx').on(t.userId),
  }),
);

export const pushDeliveries = pgTable(
  'push_deliveries',
  {
    id: id('pdl'),
    orgId: text('org_id')
      .notNull()
      .references((): AnyPgColumn => orgs.id, { onDelete: 'cascade' }),
    deviceId: text('device_id')
      .notNull()
      .references(() => pushDevices.id, { onDelete: 'cascade' }),
    kind: varchar('kind', { length: 16 }).notNull(),
    conversationId: text('conversation_id').references(() => convConversations.id, {
      onDelete: 'cascade',
    }),
    subjectKey: text('subject_key').notNull(),
    attempt: integer('attempt').notNull().default(0),
    error: text('error'),
    finishedAt: timestamp('finished_at', { withTimezone: true }),
    nextAttemptAt: timestamp('next_attempt_at', { withTimezone: true }).notNull().defaultNow(),
    createdAt,
  },
  (t) => ({
    pendingUq: uniqueIndex('push_deliveries_pending_uq')
      .on(t.deviceId, t.subjectKey)
      .where(sql`finished_at IS NULL`),
    dueIdx: index('push_deliveries_due_idx')
      .on(t.nextAttemptAt)
      .where(sql`finished_at IS NULL`),
    finishedIdx: index('push_deliveries_finished_idx').on(t.finishedAt),
    orgIdx: index('push_deliveries_org_idx').on(t.orgId),
    conversationIdx: index('push_deliveries_conversation_idx').on(t.conversationId),
  }),
);

export const socialPostDrafts = pgTable(
  'social_post_drafts',
  {
    id: id('spd'),
    orgId: text('org_id')
      .notNull()
      .references((): AnyPgColumn => orgs.id, { onDelete: 'cascade' }),
    platform: varchar('platform', { length: 16 }).notNull(),
    setId: text('set_id').notNull(),
    variantLabel: varchar('variant_label', { length: 32 }).notNull(),
    body: text('body').notNull(),
    linkUrl: text('link_url'),
    linkUtm: jsonb('link_utm').$type<Record<string, string>>().notNull().default({}),
    linkPlacement: varchar('link_placement', { length: 8 }).notNull().default('body'),
    linkCommentText: text('link_comment_text'),
    mediaUrl: text('media_url'),
    mediaKind: varchar('media_kind', { length: 8 }),
    mediaAltText: text('media_alt_text'),
    sourceRef: jsonb('source_ref').$type<Record<string, unknown>>().notNull().default({}),
    status: varchar('status', { length: 24 }).notNull().default('pending'),
    proposedByActorType: varchar('proposed_by_actor_type', { length: 16 }).notNull(),
    proposedByActorId: text('proposed_by_actor_id').notNull(),
    decidedByActorType: varchar('decided_by_actor_type', { length: 16 }),
    decidedByActorId: text('decided_by_actor_id'),
    decidedAt: timestamp('decided_at', { withTimezone: true }),
    publishedAt: timestamp('published_at', { withTimezone: true }),
    externalPostId: text('external_post_id'),
    permalink: text('permalink'),
    commentExternalId: text('comment_external_id'),
    commentError: text('comment_error'),
    dismissReason: text('dismiss_reason'),
    lastError: text('last_error'),
    createdAt,
    updatedAt,
  },
  (t) => ({
    orgSetIdx: index('social_post_drafts_org_set_idx').on(t.orgId, t.setId),
    orgStatusIdx: index('social_post_drafts_org_status_idx').on(t.orgId, t.status, t.createdAt),
    orgCreatedIdx: index('social_post_drafts_org_created_idx').on(t.orgId, t.createdAt),
  }),
);

export const socialPlatformApps = pgTable(
  'social_platform_apps',
  {
    id: id('spa'),
    orgId: text('org_id')
      .notNull()
      .references((): AnyPgColumn => orgs.id, { onDelete: 'cascade' }),
    platform: varchar('platform', { length: 16 }).notNull(),
    clientId: text('client_id').notNull(),
    encryptedClientSecret: text('encrypted_client_secret').notNull(),
    clientSecretSetAt: timestamp('client_secret_set_at', { withTimezone: true }),
    createdAt,
    updatedAt,
  },
  (t) => ({
    orgPlatformUq: uniqueIndex('social_platform_apps_org_platform_uq').on(t.orgId, t.platform),
  }),
);

export const socialAccounts = pgTable(
  'social_accounts',
  {
    id: id('sac'),
    orgId: text('org_id')
      .notNull()
      .references((): AnyPgColumn => orgs.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    platform: varchar('platform', { length: 16 }).notNull(),
    authorKind: varchar('author_kind', { length: 16 }).notNull().default('member'),
    externalAccountId: text('external_account_id').notNull(),
    displayName: text('display_name'),
    encryptedAccessToken: text('encrypted_access_token').notNull(),
    accessTokenExpiresAt: timestamp('access_token_expires_at', { withTimezone: true }),
    encryptedRefreshToken: text('encrypted_refresh_token'),
    refreshTokenExpiresAt: timestamp('refresh_token_expires_at', { withTimezone: true }),
    scopes: jsonb('scopes').$type<string[]>().notNull().default([]),
    status: varchar('status', { length: 16 }).notNull().default('active'),
    lastError: text('last_error'),
    connectedAt: timestamp('connected_at', { withTimezone: true }).notNull().defaultNow(),
    createdAt,
    updatedAt,
  },
  (t) => ({
    orgUserPlatformUq: uniqueIndex('social_accounts_org_user_platform_uq').on(
      t.orgId,
      t.userId,
      t.platform,
    ),
    orgPlatformExternalUq: uniqueIndex('social_accounts_org_platform_external_uq')
      .on(t.orgId, t.platform, t.externalAccountId)
      .where(sql`author_kind = 'member'`),
    orgStatusIdx: index('social_accounts_org_status_idx').on(t.orgId, t.platform, t.status),
    expiryIdx: index('social_accounts_expiry_idx').on(t.status, t.accessTokenExpiresAt),
  }),
);

export const socialPendingGrants = pgTable(
  'social_pending_grants',
  {
    id: id('spg'),
    orgId: text('org_id')
      .notNull()
      .references((): AnyPgColumn => orgs.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    platform: varchar('platform', { length: 16 }).notNull(),
    encryptedOwnerToken: text('encrypted_owner_token').notNull(),
    ownerTokenExpiresAt: timestamp('owner_token_expires_at', { withTimezone: true }),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt,
  },
  (t) => ({
    orgUserPlatformUq: uniqueIndex('social_pending_grants_org_user_platform_uq').on(
      t.orgId,
      t.userId,
      t.platform,
    ),
    expiresIdx: index('social_pending_grants_expires_idx').on(t.expiresAt),
  }),
);

// ───────────────────────── Slack operator bridge ─────────────────────
// Slack as an operator surface layered on existing conversations: each
// conversation mirrors into one Slack thread; operators triage and (later
// phases) reply from Slack. NOT a customer channel — the conversation's
// original channel keeps handling the customer transport.

// One row per (org, workspace) install. The Slack app itself is
// deployment-level (SLACK_CLIENT_ID / SLACK_CLIENT_SECRET /
// SLACK_SIGNING_SECRET env); only the per-workspace bot token lives here,
// pgcrypto-encrypted. `team_id` is deliberately NOT unique — one workspace
// may serve several orgs; inbound routing resolves by channel, not team.
export const slackIntegrations = pgTable(
  'slack_integrations',
  {
    id: id('slk'),
    orgId: text('org_id')
      .notNull()
      .references(() => orgs.id, { onDelete: 'cascade' }),
    teamId: text('team_id').notNull(),
    teamName: text('team_name'),
    encryptedBotToken: text('encrypted_bot_token').notNull(),
    botUserId: text('bot_user_id'),
    appId: text('app_id'),
    installedByUserId: text('installed_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    active: boolean('active').notNull().default(true),
    createdAt,
    updatedAt,
  },
  (t) => ({
    orgUq: uniqueIndex('slack_integrations_org_uq').on(t.orgId),
    teamIdx: index('slack_integrations_team_idx').on(t.teamId),
  }),
);

// Which Slack channel an org's conversations mirror into. Several orgs may
// share one Slack channel — inbound events resolve their org through the
// thread link or the button's subject, never the channel alone — but within
// an org (integration) a channel serves exactly one route. A non-null
// conv_channel_id makes the row a source-channel override: conversations
// arriving on that conv channel mirror there instead of the default.
export const slackChannelRoutes = pgTable(
  'slack_channel_routes',
  {
    id: id('slr'),
    orgId: text('org_id')
      .notNull()
      .references(() => orgs.id, { onDelete: 'cascade' }),
    integrationId: text('integration_id')
      .notNull()
      .references(() => slackIntegrations.id, { onDelete: 'cascade' }),
    teamId: text('team_id').notNull(),
    slackChannelId: text('slack_channel_id').notNull(),
    slackChannelName: text('slack_channel_name'),
    purpose: varchar('purpose', { length: 16 }).notNull().default('default'),
    // 'default' | 'escalations' | 'approvals'
    convChannelId: text('conv_channel_id').references(() => convChannels.id, {
      onDelete: 'cascade',
    }),
    /** Rendered verbatim in escalation alerts, e.g. `<!subteam^S123>` or `<!here>`. */
    mention: text('mention'),
    createdAt,
    updatedAt,
  },
  (t) => ({
    integrationChannelUq: uniqueIndex('slack_channel_routes_integration_channel_uq').on(
      t.integrationId,
      t.slackChannelId,
    ),
    teamChannelIdx: index('slack_channel_routes_team_channel_idx').on(
      t.teamId,
      t.slackChannelId,
    ),
    purposeUq: uniqueIndex('slack_channel_routes_purpose_uq')
      .on(t.integrationId, t.purpose)
      .where(sql`conv_channel_id IS NULL`),
    convChannelUq: uniqueIndex('slack_channel_routes_conv_channel_uq')
      .on(t.integrationId, t.convChannelId)
      .where(sql`conv_channel_id IS NOT NULL`),
    orgIdx: index('slack_channel_routes_org_idx').on(t.orgId),
  }),
);

// One Slack thread = one conversation. Created lazily by the bridge worker
// on the first mirrored event for a conversation (the parent message's `ts`
// becomes the thread anchor). Resolves both directions.
export const slackConversationLinks = pgTable(
  'slack_conversation_links',
  {
    id: id('scl'),
    orgId: text('org_id')
      .notNull()
      .references(() => orgs.id, { onDelete: 'cascade' }),
    integrationId: text('integration_id')
      .notNull()
      .references(() => slackIntegrations.id, { onDelete: 'cascade' }),
    conversationId: text('conversation_id')
      .notNull()
      .references(() => convConversations.id, { onDelete: 'cascade' }),
    slackChannelId: text('slack_channel_id').notNull(),
    slackThreadTs: text('slack_thread_ts').notNull(),
    createdAt,
  },
  (t) => ({
    conversationUq: uniqueIndex('slack_conversation_links_conversation_uq').on(t.conversationId),
    threadUq: uniqueIndex('slack_conversation_links_thread_uq').on(
      t.slackChannelId,
      t.slackThreadTs,
    ),
    orgIdx: index('slack_conversation_links_org_idx').on(t.orgId),
  }),
);

// Message ↔ Slack ts mapping. Loop prevention in both directions: outbound
// mirroring records the posted ts; inbound (phase 2) pre-records the link so
// the resulting conversation.message.sent event is not re-mirrored, and
// drops Slack events whose ts is already linked.
export const slackMessageLinks = pgTable(
  'slack_message_links',
  {
    id: id('sml'),
    orgId: text('org_id')
      .notNull()
      .references(() => orgs.id, { onDelete: 'cascade' }),
    conversationId: text('conversation_id')
      .notNull()
      .references(() => convConversations.id, { onDelete: 'cascade' }),
    messageId: text('message_id')
      .notNull()
      .references(() => convMessages.id, { onDelete: 'cascade' }),
    slackChannelId: text('slack_channel_id').notNull(),
    slackTs: text('slack_ts').notNull(),
    origin: varchar('origin', { length: 16 }).notNull(),
    // 'mirrored' (Munin → Slack) | 'slack' (operator reply from Slack)
    authorLabeled: boolean('author_labeled').notNull().default(false),
    createdAt,
  },
  (t) => ({
    messageUq: uniqueIndex('slack_message_links_message_uq').on(t.messageId),
    tsUq: uniqueIndex('slack_message_links_ts_uq').on(t.slackChannelId, t.slackTs),
    orgIdx: index('slack_message_links_org_idx').on(t.orgId),
  }),
);

// Slack user → Munin user mapping for reply attribution (phase 2). Rows are
// created by email auto-match (`users.info` → org member email) or manual
// linking; replies from unmapped Slack users are rejected.
export const slackUserLinks = pgTable(
  'slack_user_links',
  {
    id: id('sul'),
    orgId: text('org_id')
      .notNull()
      .references(() => orgs.id, { onDelete: 'cascade' }),
    integrationId: text('integration_id')
      .notNull()
      .references(() => slackIntegrations.id, { onDelete: 'cascade' }),
    slackUserId: text('slack_user_id').notNull(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt,
    updatedAt,
  },
  (t) => ({
    slackUserUq: uniqueIndex('slack_user_links_slack_user_uq').on(t.integrationId, t.slackUserId),
    orgIdx: index('slack_user_links_org_idx').on(t.orgId),
  }),
);

// Durable queue feeding the Slack bridge worker. Populated at
// WebhookDispatcher.emit() time (in the request transaction) via the
// registered event sink; drained out-of-band like webhook_deliveries.
// `conversation_id` is denormalized so the worker can keep per-conversation
// ordering (head-of-line: a due row waits while an earlier undelivered row
// for the same conversation is still retrying).
// Slack threads are append-only, so the drain order *is* the rendered order.
// `order_at` / `order_seq` carry the mirrored message's own position rather
// than the enqueue time, because webhook arrival order is not turn order for
// voice transcripts (a caller turn finalizes after the agent turn that
// answers it). `order_at` is the message's created_at, `order_seq` its
// metadata voiceTurnIndex; rows that mirror no message keep created_at and
// -1, so lifecycle events stay where they happened in real time.
export const slackDeliveries = pgTable(
  'slack_deliveries',
  {
    id: id('sld'),
    orgId: text('org_id')
      .notNull()
      .references(() => orgs.id, { onDelete: 'cascade' }),
    integrationId: text('integration_id')
      .notNull()
      .references(() => slackIntegrations.id, { onDelete: 'cascade' }),
    eventId: text('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'cascade' }),
    eventType: text('event_type').notNull(),
    conversationId: text('conversation_id').references(() => convConversations.id, {
      onDelete: 'cascade',
    }),
    // Serializes approval-notification rows the same way conversation_id
    // serializes mirror rows (head-of-line per subject); null for both on the
    // other kind of row. Format: '<subject_type>:<subject_id>'.
    subjectKey: text('subject_key'),
    attempt: integer('attempt').notNull().default(0),
    error: text('error'),
    deliveredAt: timestamp('delivered_at', { withTimezone: true }),
    nextAttemptAt: timestamp('next_attempt_at', { withTimezone: true }),
    orderAt: timestamp('order_at', { withTimezone: true }).notNull().defaultNow(),
    orderSeq: integer('order_seq').notNull().default(-1),
    createdAt,
  },
  (t) => ({
    pendingIdx: index('slack_deliveries_pending_idx').on(t.nextAttemptAt),
    convIdx: index('slack_deliveries_conv_idx').on(
      t.conversationId,
      t.orderAt,
      t.orderSeq,
      t.createdAt,
    ),
    subjectIdx: index('slack_deliveries_subject_idx').on(
      t.subjectKey,
      t.orderAt,
      t.orderSeq,
      t.createdAt,
    ),
    orgIdx: index('slack_deliveries_org_idx').on(t.orgId),
  }),
);

// One Slack message = one approval item (CRM merge proposal, outreach
// proposal, KB curation candidate). Created by the bridge worker when the
// pending notification posts; resolution events chat.update the same message
// and stamp resolved_at so late or duplicate resolutions are no-ops.
// Outreach proposals also get a per-campaign thread parent row (subject_type
// 'outreach_campaign'); a resolved parent, or one from a previous UTC day, is
// reused for the next wave by pointing the row at a freshly posted message.
// CMS publish announcements reuse the same shape (subject_type
// 'cms_translation_group', no buttons and never resolved) so the locales of one
// article thread under whichever locale published first.
export const slackNotificationLinks = pgTable(
  'slack_notification_links',
  {
    id: id('snl'),
    orgId: text('org_id')
      .notNull()
      .references(() => orgs.id, { onDelete: 'cascade' }),
    integrationId: text('integration_id')
      .notNull()
      .references(() => slackIntegrations.id, { onDelete: 'cascade' }),
    subjectType: varchar('subject_type', { length: 32 }).notNull(),
    // 'crm_merge_proposal' | 'outreach_proposal' | 'kb_curation_candidate'
    // | 'outreach_campaign' | 'cms_translation_group'
    subjectId: text('subject_id').notNull(),
    slackChannelId: text('slack_channel_id').notNull(),
    slackTs: text('slack_ts').notNull(),
    slackThreadTs: text('slack_thread_ts'),
    resolvedAt: timestamp('resolved_at', { withTimezone: true }),
    createdAt,
  },
  (t) => ({
    subjectUq: uniqueIndex('slack_notification_links_subject_uq').on(
      t.integrationId,
      t.subjectType,
      t.subjectId,
    ),
    orgIdx: index('slack_notification_links_org_idx').on(t.orgId),
  }),
);

export const teamsIntegrations = pgTable(
  'teams_integrations',
  {
    id: id('tms'),
    orgId: text('org_id')
      .notNull()
      .references(() => orgs.id, { onDelete: 'cascade' }),
    appId: text('app_id').notNull(),
    botTenantId: text('bot_tenant_id').notNull(),
    encryptedAppSecret: text('encrypted_app_secret'),
    installedByUserId: text('installed_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    active: boolean('active').notNull().default(true),
    createdAt,
    updatedAt,
  },
  (t) => ({
    orgUq: uniqueIndex('teams_integrations_org_uq').on(t.orgId),
    appUq: uniqueIndex('teams_integrations_app_uq')
      .on(t.appId)
      .where(sql`encrypted_app_secret IS NOT NULL`),
  }),
);

export const teamsInstalledTeams = pgTable(
  'teams_installed_teams',
  {
    id: id('tmt'),
    orgId: text('org_id')
      .notNull()
      .references(() => orgs.id, { onDelete: 'cascade' }),
    integrationId: text('integration_id')
      .notNull()
      .references(() => teamsIntegrations.id, { onDelete: 'cascade' }),
    teamId: text('team_id').notNull(),
    teamName: text('team_name'),
    tenantId: text('tenant_id').notNull(),
    serviceUrl: text('service_url').notNull(),
    installed: boolean('installed').notNull().default(true),
    createdAt,
    updatedAt,
  },
  (t) => ({
    teamUq: uniqueIndex('teams_installed_teams_team_uq').on(t.integrationId, t.teamId),
    orgIdx: index('teams_installed_teams_org_idx').on(t.orgId),
  }),
);

export const teamsChannelRoutes = pgTable(
  'teams_channel_routes',
  {
    id: id('tmr'),
    orgId: text('org_id')
      .notNull()
      .references(() => orgs.id, { onDelete: 'cascade' }),
    integrationId: text('integration_id')
      .notNull()
      .references(() => teamsIntegrations.id, { onDelete: 'cascade' }),
    installedTeamId: text('installed_team_id')
      .notNull()
      .references(() => teamsInstalledTeams.id, { onDelete: 'cascade' }),
    teamsChannelId: text('teams_channel_id').notNull(),
    teamsChannelName: text('teams_channel_name'),
    purpose: varchar('purpose', { length: 16 }).notNull().default('default'),
    mentions: jsonb('mentions')
      .$type<Array<{ id: string; aadObjectId: string; name: string }>>()
      .notNull()
      .default([]),
    convChannelId: text('conv_channel_id').references(() => convChannels.id, {
      onDelete: 'cascade',
    }),
    createdAt,
    updatedAt,
  },
  (t) => ({
    channelUq: uniqueIndex('teams_channel_routes_channel_uq').on(
      t.integrationId,
      t.teamsChannelId,
    ),
    purposeUq: uniqueIndex('teams_channel_routes_purpose_uq')
      .on(t.integrationId, t.purpose)
      .where(sql`conv_channel_id IS NULL`),
    convChannelUq: uniqueIndex('teams_channel_routes_conv_channel_uq')
      .on(t.integrationId, t.convChannelId)
      .where(sql`conv_channel_id IS NOT NULL`),
    orgIdx: index('teams_channel_routes_org_idx').on(t.orgId),
  }),
);

export const teamsConversationLinks = pgTable(
  'teams_conversation_links',
  {
    id: id('tcl'),
    orgId: text('org_id')
      .notNull()
      .references(() => orgs.id, { onDelete: 'cascade' }),
    integrationId: text('integration_id')
      .notNull()
      .references(() => teamsIntegrations.id, { onDelete: 'cascade' }),
    conversationId: text('conversation_id')
      .notNull()
      .references(() => convConversations.id, { onDelete: 'cascade' }),
    teamsChannelId: text('teams_channel_id').notNull(),
    rootActivityId: text('root_activity_id').notNull(),
    serviceUrl: text('service_url').notNull(),
    createdAt,
  },
  (t) => ({
    conversationUq: uniqueIndex('teams_conversation_links_conversation_uq').on(t.conversationId),
    threadUq: uniqueIndex('teams_conversation_links_thread_uq').on(
      t.teamsChannelId,
      t.rootActivityId,
    ),
    orgIdx: index('teams_conversation_links_org_idx').on(t.orgId),
  }),
);

export const teamsMessageLinks = pgTable(
  'teams_message_links',
  {
    id: id('tml'),
    orgId: text('org_id')
      .notNull()
      .references(() => orgs.id, { onDelete: 'cascade' }),
    conversationId: text('conversation_id')
      .notNull()
      .references(() => convConversations.id, { onDelete: 'cascade' }),
    messageId: text('message_id')
      .notNull()
      .references(() => convMessages.id, { onDelete: 'cascade' }),
    teamsChannelId: text('teams_channel_id').notNull(),
    activityId: text('activity_id').notNull(),
    origin: varchar('origin', { length: 16 }).notNull(),
    createdAt,
  },
  (t) => ({
    messageUq: uniqueIndex('teams_message_links_message_uq').on(t.messageId),
    activityUq: uniqueIndex('teams_message_links_activity_uq').on(
      t.teamsChannelId,
      t.activityId,
    ),
    orgIdx: index('teams_message_links_org_idx').on(t.orgId),
  }),
);

export const teamsUserLinks = pgTable(
  'teams_user_links',
  {
    id: id('tul'),
    orgId: text('org_id')
      .notNull()
      .references(() => orgs.id, { onDelete: 'cascade' }),
    integrationId: text('integration_id')
      .notNull()
      .references(() => teamsIntegrations.id, { onDelete: 'cascade' }),
    aadObjectId: text('aad_object_id').notNull(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt,
    updatedAt,
  },
  (t) => ({
    aadUserUq: uniqueIndex('teams_user_links_aad_user_uq').on(t.integrationId, t.aadObjectId),
    orgIdx: index('teams_user_links_org_idx').on(t.orgId),
  }),
);

export const teamsDeliveries = pgTable(
  'teams_deliveries',
  {
    id: id('tmd'),
    orgId: text('org_id')
      .notNull()
      .references(() => orgs.id, { onDelete: 'cascade' }),
    integrationId: text('integration_id')
      .notNull()
      .references(() => teamsIntegrations.id, { onDelete: 'cascade' }),
    eventId: text('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'cascade' }),
    eventType: text('event_type').notNull(),
    conversationId: text('conversation_id').references(() => convConversations.id, {
      onDelete: 'cascade',
    }),
    subjectKey: text('subject_key'),
    attempt: integer('attempt').notNull().default(0),
    error: text('error'),
    deliveredAt: timestamp('delivered_at', { withTimezone: true }),
    nextAttemptAt: timestamp('next_attempt_at', { withTimezone: true }),
    orderAt: timestamp('order_at', { withTimezone: true }).notNull().defaultNow(),
    orderSeq: integer('order_seq').notNull().default(-1),
    createdAt,
  },
  (t) => ({
    pendingIdx: index('teams_deliveries_pending_idx').on(t.nextAttemptAt),
    convIdx: index('teams_deliveries_conv_idx').on(
      t.conversationId,
      t.orderAt,
      t.orderSeq,
      t.createdAt,
    ),
    subjectIdx: index('teams_deliveries_subject_idx').on(
      t.subjectKey,
      t.orderAt,
      t.orderSeq,
      t.createdAt,
    ),
    orgIdx: index('teams_deliveries_org_idx').on(t.orgId),
  }),
);

export const teamsNotificationLinks = pgTable(
  'teams_notification_links',
  {
    id: id('tnl'),
    orgId: text('org_id')
      .notNull()
      .references(() => orgs.id, { onDelete: 'cascade' }),
    integrationId: text('integration_id')
      .notNull()
      .references(() => teamsIntegrations.id, { onDelete: 'cascade' }),
    subjectType: varchar('subject_type', { length: 32 }).notNull(),
    subjectId: text('subject_id').notNull(),
    teamsChannelId: text('teams_channel_id').notNull(),
    rootActivityId: text('root_activity_id').notNull(),
    activityId: text('activity_id').notNull(),
    serviceUrl: text('service_url').notNull(),
    resolvedAt: timestamp('resolved_at', { withTimezone: true }),
    createdAt,
  },
  (t) => ({
    subjectUq: uniqueIndex('teams_notification_links_subject_uq').on(
      t.integrationId,
      t.subjectType,
      t.subjectId,
    ),
    orgIdx: index('teams_notification_links_org_idx').on(t.orgId),
  }),
);

// Connector connections: per-org credentials for third-party systems,
// one row per connected vendor account. `domain` names the product surface
// the connector feeds (commerce → orders, bookings → reservations); it is
// derived from the vendor's adapter at create time. `config` is
// vendor-shaped JSONB with pgcrypto-encrypted secrets — never returned raw
// by MCP tools. Self-service lookup tools read these rows through the
// service layer, so RLS permits end-user reads but blocks end-user writes.
export const connectorConnections = pgTable(
  'connector_connections',
  {
    id: id('cnc'),
    orgId: text('org_id')
      .notNull()
      .references((): AnyPgColumn => orgs.id, { onDelete: 'cascade' }),
    vendor: varchar('vendor', { length: 32 }).notNull(),
    domain: varchar('domain', { length: 32 }).notNull(),
    name: text('name').notNull(),
    config: jsonb('config').$type<Record<string, unknown>>().notNull().default({}),
    active: boolean('active').notNull().default(true),
    credentialState: varchar('credential_state', { length: 16 }).notNull().default('active'),
    lastTestedAt: timestamp('last_tested_at', { withTimezone: true }),
    lastTestError: text('last_test_error'),
    createdAt,
    updatedAt,
  },
  (t) => ({
    orgIdx: index('connector_connections_org_idx').on(t.orgId, t.domain),
    orgNameUq: uniqueIndex('connector_connections_org_name_uq').on(t.orgId, t.name),
  }),
);

export const convChannelKbSpaces = pgTable(
  'conv_channel_kb_spaces',
  {
    orgId: text('org_id')
      .notNull()
      .references(() => orgs.id, { onDelete: 'cascade' }),
    channelId: text('channel_id')
      .notNull()
      .references(() => convChannels.id, { onDelete: 'cascade' }),
    spaceId: text('space_id')
      .notNull()
      .references(() => kbSpaces.id, { onDelete: 'cascade' }),
    createdAt,
  },
  (t) => ({
    pk: primaryKey({ columns: [t.channelId, t.spaceId] }),
    orgIdx: index('conv_channel_kb_spaces_org_idx').on(t.orgId),
  }),
);

export const convChannelConnections = pgTable(
  'conv_channel_connections',
  {
    orgId: text('org_id')
      .notNull()
      .references(() => orgs.id, { onDelete: 'cascade' }),
    channelId: text('channel_id')
      .notNull()
      .references(() => convChannels.id, { onDelete: 'cascade' }),
    connectionId: text('connection_id')
      .notNull()
      .references(() => connectorConnections.id),
    domain: varchar('domain', { length: 32 }).notNull(),
    createdAt,
  },
  (t) => ({
    pk: primaryKey({ columns: [t.channelId, t.connectionId] }),
    channelDomainUq: uniqueIndex('conv_channel_connections_channel_domain_uq').on(
      t.channelId,
      t.domain,
    ),
    connectionIdx: index('conv_channel_connections_connection_idx').on(t.connectionId),
    orgIdx: index('conv_channel_connections_org_idx').on(t.orgId),
  }),
);

// One-time links for entering an integration's secret credentials out-of-band
// (a dashboard form) instead of pasting them into an agent conversation.
// target_type routes completion to the owning module's handler (connector,
// channel, …); link_hash is the peppered hash of the returned token.
export const credentialRequests = pgTable(
  'credential_requests',
  {
    id: id('crq'),
    orgId: text('org_id')
      .notNull()
      .references((): AnyPgColumn => orgs.id, { onDelete: 'cascade' }),
    targetType: varchar('target_type', { length: 32 }).notNull(),
    targetId: text('target_id').notNull(),
    linkHash: text('link_hash').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    createdAt,
  },
  (t) => ({
    linkIdx: index('credential_requests_link_idx').on(t.linkHash),
    targetIdx: index('credential_requests_target_idx').on(t.targetType, t.targetId),
  }),
);

export const bookingsGuestBookings = pgTable(
  'bookings_guest_bookings',
  {
    orgId: text('org_id')
      .notNull()
      .references(() => orgs.id, { onDelete: 'cascade' }),
    conversationId: text('conversation_id')
      .notNull()
      .references(() => convConversations.id, { onDelete: 'cascade' }),
    connectionId: text('connection_id')
      .notNull()
      .references(() => connectorConnections.id, { onDelete: 'cascade' }),
    bookingRef: text('booking_ref').notNull(),
    email: text('email').notNull(),
    createdAt,
  },
  (t) => ({
    pk: primaryKey({
      name: 'bookings_guest_bookings_pk',
      columns: [t.conversationId, t.connectionId, t.bookingRef],
    }),
    orgIdx: index('bookings_guest_bookings_org_idx').on(t.orgId),
    connectionIdx: index('bookings_guest_bookings_connection_idx').on(t.connectionId),
  }),
);

export const connectorSigningKeys = pgTable(
  'connector_signing_keys',
  {
    id: id('csk'),
    orgId: text('org_id')
      .notNull()
      .references((): AnyPgColumn => orgs.id, { onDelete: 'cascade' }),
    publicJwk: jsonb('public_jwk').$type<Record<string, unknown>>().notNull(),
    privateKeyPem: text('private_key_pem').notNull(),
    createdAt,
  },
  (t) => ({
    orgUq: uniqueIndex('connector_signing_keys_org_uq').on(t.orgId),
  }),
);

// All the tables exported as a single namespace for convenience:
export const allTables = {
  orgs,
  users,
  sessions,
  accounts,
  verifications,
  orgMembers,
  orgInvitations,
  endUsers,
  oauthClient,
  oauthAccessToken,
  oauthRefreshToken,
  oauthConsent,
  oauthResource,
  oauthClientResource,
  oauthClientAssertion,
  jwks,
  tokens,
  apiKeys,
  auditLog,
  events,
  claims,
  webhooks,
  webhookDeliveries,
  rateLimitCounters,
  authRateLimit,
  kbSpaces,
  kbDocuments,
  kbDocumentChunks,
  kbDocumentVersions,
  convChannels,
  convTopics,
  convContacts,
  convConversations,
  convMessages,
  convMessageDeliveries,
  convMessageReads,
  convWidgetEmailFallbacks,
  convInboundState,
  crmCompanies,
  crmContacts,
  crmPipelines,
  crmStages,
  crmDeals,
  crmActivities,
  crmRelationships,
  crmMergeProposals,
  crmSegments,
  outreachCampaigns,
  outreachProposals,
  cmsCollections,
  cmsEntries,
  cmsEntryVersions,
  cmsAssets,
  cmsLocales,
  cmsReferences,
  cmsAssetReferences,
  analyticsTrackers,
  analyticsViewEvents,
  analyticsSearchEvents,
  analyticsVisitorIdentities,
  curatorJobs,
  systemConfig,
  feedbackOutbox,
  orgAlerts,
  alertNotifications,
  socialPostDrafts,
  socialPlatformApps,
  socialAccounts,
  slackIntegrations,
  slackChannelRoutes,
  slackConversationLinks,
  slackMessageLinks,
  slackUserLinks,
  slackDeliveries,
  teamsIntegrations,
  teamsInstalledTeams,
  teamsChannelRoutes,
  teamsConversationLinks,
  teamsMessageLinks,
  teamsUserLinks,
  teamsDeliveries,
  teamsNotificationLinks,
  connectorConnections,
  connectorSigningKeys,
};

export type AllTables = typeof allTables;
export { sql };
