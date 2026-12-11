import 'reflect-metadata';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import type { AddressInfo } from 'node:net';
import { WebSocket } from 'ws';
import { buildApiKey, hashSecret, keyPrefix, randomToken } from '@getmunin/core';
import { createDb, runMigrations, schema } from '@getmunin/db';
import { eq, inArray, sql } from 'drizzle-orm';
import { createApp } from '../bootstrap-app.ts';
import { AppModule } from '../app.module.ts';
import { revokeKeysThen } from '../auth/auth-factory.ts';

const TEST_URL = process.env.TEST_DATABASE_URL;
const skipReason = TEST_URL
  ? null
  : 'Set TEST_DATABASE_URL to a Postgres URL to run control-plane controller tests.';

interface OrgFixture {
  id: string;
  adminKey: string;
  adminKeyId: string;
  endUserId: string;
  userId: string;
  sessionToken: string;
}

(skipReason ? describe.skip : describe)('Control plane controllers (HTTP integration)', () => {
  let app: INestApplication;
  let baseUrl: string;
  let db: ReturnType<typeof createDb>;
  let orgA: OrgFixture;
  let orgB: OrgFixture;

  beforeAll(async () => {
    process.env.MUNIN_AUTH_SECRET ??= 'test-secret-do-not-use-in-prod';
    process.env.MUNIN_KEY_PEPPER ??= 'test-pepper';
    process.env.MUNIN_EMBEDDING_PROVIDER = 'stub';
    process.env.MUNIN_MAIL_PROVIDER = 'stub';
    process.env.MUNIN_WEBHOOK_WORKER_DISABLED = '1';
    process.env.MUNIN_CMS_SCHEDULE_WORKER_DISABLED = '1';
    process.env.MUNIN_STORAGE_PROVIDER = 'local';

    await runMigrations(TEST_URL!);

    const appUrl = TEST_URL!.replace(/(postgres(?:ql)?:\/\/)[^:@]+:[^@]+@/, '$1munin_app:munin_app@');
    process.env.DATABASE_URL = appUrl;

    db = createDb(TEST_URL!, { serviceRole: true });
    await db.execute(sql`SELECT set_config('app.bypass_rls', 'on', false)`);

    orgA = await seedOrg('cp-a');
    orgB = await seedOrg('cp-b');

    app = await createApp(AppModule, { logger: false });
    await app.listen(0, '127.0.0.1');
    const server = app.getHttpServer() as { address(): AddressInfo | string | null };
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('expected AddressInfo');
    baseUrl = `http://127.0.0.1:${address.port}`;
  });

  afterAll(async () => {
    if (app) await app.close();
    if (db) {
      await db.execute(sql`SELECT set_config('app.bypass_rls', 'on', false)`);
      if (orgA) await db.delete(schema.orgs).where(eq(schema.orgs.id, orgA.id));
      if (orgB) await db.delete(schema.orgs).where(eq(schema.orgs.id, orgB.id));
    }
  });

  async function seedOrg(prefix: string): Promise<OrgFixture> {
    const ts = Date.now();
    const label = `${prefix}-${ts}-${Math.floor(Math.random() * 1e6)}`;
    const [org] = await db
      .insert(schema.orgs)
      .values({ name: `Org ${label}` })
      .returning();
    const orgId = org!.id;

    const adminKey = buildApiKey('admin');
    const [keyRow] = await db
      .insert(schema.apiKeys)
      .values({
        orgId,
        type: 'admin',
        name: `${prefix}-admin`,
        keyHash: hashSecret(adminKey),
        keyPrefix: keyPrefix(adminKey),
        scopes: ['*'],
      })
      .returning({ id: schema.apiKeys.id });

    const [eu] = await db
      .insert(schema.endUsers)
      .values({ orgId, externalId: `eu-${label}`, name: 'End User One' })
      .returning();

    const [user] = await db
      .insert(schema.users)
      .values({ email: `${label}@example.com`, name: 'Owner User' })
      .returning();
    await db
      .insert(schema.orgMembers)
      .values({ orgId, userId: user!.id, role: 'owner', isDefault: true });

    const sessionToken = randomToken(32);
    await db.insert(schema.sessions).values({
      userId: user!.id,
      token: sessionToken,
      expiresAt: new Date(Date.now() + 60 * 60 * 1000),
    });

    return {
      id: orgId,
      adminKey,
      adminKeyId: keyRow!.id,
      endUserId: eu!.id,
      userId: user!.id,
      sessionToken,
    };
  }

  function authHeaders(key: string): Record<string, string> {
    return { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' };
  }

  function cookieHeaders(token: string): Record<string, string> {
    return {
      Cookie: `better-auth.session_token=${token}.placeholder-sig`,
      'Content-Type': 'application/json',
    };
  }


  describe('POST/GET/DELETE /v1/api-keys', () => {
    it('rejects unauthenticated request with 401', async () => {
      const res = await fetch(`${baseUrl}/v1/api-keys`);
      expect(res.status).toBe(401);
    });

    it('admin can create, list, and revoke keys', async () => {
      const create = await fetch(`${baseUrl}/v1/api-keys`, {
        method: 'POST',
        headers: authHeaders(orgA.adminKey),
        body: JSON.stringify({ name: 'extra-key', scopes: ['kb:read'] }),
      });
      expect(create.status).toBe(201);
      const created = (await create.json()) as { id: string; key: string; prefix: string };
      expect(created.key).toMatch(/^mn_admin_/);

      const list = await fetch(`${baseUrl}/v1/api-keys`, { headers: authHeaders(orgA.adminKey) });
      expect(list.status).toBe(200);
      const items = (await list.json()) as Array<{ id: string }>;
      expect(items.find((k) => k.id === created.id)).toBeTruthy();

      const revoke = await fetch(`${baseUrl}/v1/api-keys/${created.id}`, {
        method: 'DELETE',
        headers: authHeaders(orgA.adminKey),
      });
      expect(revoke.status).toBe(204);

      const afterList = await fetch(`${baseUrl}/v1/api-keys`, {
        headers: authHeaders(orgA.adminKey),
      });
      const afterItems = (await afterList.json()) as Array<{ id: string }>;
      expect(afterItems.find((k) => k.id === created.id)).toBeFalsy();
    });

    it('rejects an unknown scope string with 400', async () => {
      const res = await fetch(`${baseUrl}/v1/api-keys`, {
        method: 'POST',
        headers: authHeaders(orgA.adminKey),
        body: JSON.stringify({ name: 'bad-scope', scopes: ['kb:delete'] }),
      });
      expect(res.status).toBe(400);
    });

    it('accepts "*" alongside the module scopes', async () => {
      const res = await fetch(`${baseUrl}/v1/api-keys`, {
        method: 'POST',
        headers: authHeaders(orgA.adminKey),
        body: JSON.stringify({ name: 'wildcard', scopes: ['*'] }),
      });
      expect(res.status).toBe(201);
      const created = (await res.json()) as { id: string; scopes: string[] };
      expect(created.scopes).toEqual(['*']);
    });

    it('list excludes widget and tracker keys, and they cannot be revoked here', async () => {
      const [channel] = await db
        .insert(schema.convChannels)
        .values({
          orgId: orgA.id,
          type: 'chat',
          vendor: 'munin',
          name: 'cp-list-widget-channel',
        })
        .returning({ id: schema.convChannels.id });
      const widgetKey = buildApiKey('widget');
      const [widgetRow] = await db
        .insert(schema.apiKeys)
        .values({
          orgId: orgA.id,
          type: 'widget',
          name: 'cp-list-widget',
          keyHash: hashSecret(widgetKey),
          keyPrefix: keyPrefix(widgetKey),
          scopes: ['conv:widget:write'],
          channelId: channel!.id,
        })
        .returning({ id: schema.apiKeys.id });
      const [tracker] = await db
        .insert(schema.analyticsTrackers)
        .values({ orgId: orgA.id, name: 'cp-list-tracker-tracker' })
        .returning({ id: schema.analyticsTrackers.id });
      const trackerKey = buildApiKey('track');
      const [trackerRow] = await db
        .insert(schema.apiKeys)
        .values({
          orgId: orgA.id,
          type: 'track',
          name: 'cp-list-tracker',
          keyHash: hashSecret(trackerKey),
          keyPrefix: keyPrefix(trackerKey),
          scopes: ['analytics:track:write'],
          trackerId: tracker!.id,
        })
        .returning({ id: schema.apiKeys.id });

      const list = await fetch(`${baseUrl}/v1/api-keys`, { headers: authHeaders(orgA.adminKey) });
      expect(list.status).toBe(200);
      const items = (await list.json()) as Array<{ id: string }>;
      expect(items.find((k) => k.id === widgetRow!.id)).toBeFalsy();
      expect(items.find((k) => k.id === trackerRow!.id)).toBeFalsy();

      const revokeWidget = await fetch(`${baseUrl}/v1/api-keys/${widgetRow!.id}`, {
        method: 'DELETE',
        headers: authHeaders(orgA.adminKey),
      });
      expect(revokeWidget.status).toBe(404);
    });

    it('cross-org: org A cannot revoke org B\'s key', async () => {
      const res = await fetch(`${baseUrl}/v1/api-keys/${orgB.adminKeyId}`, {
        method: 'DELETE',
        headers: authHeaders(orgA.adminKey),
      });
      expect(res.status).toBe(404);
    });

    it('widget key cannot mint admin API keys', async () => {
      const widgetKey = buildApiKey('widget');
      const [channel] = await db
        .insert(schema.convChannels)
        .values({
          orgId: orgA.id,
          type: 'chat',
          vendor: 'munin',
          name: 'cp-widget-escalation-channel',
        })
        .returning();
      await db.insert(schema.apiKeys).values({
        orgId: orgA.id,
        type: 'widget',
        name: 'cp-widget-escalation-test',
        keyHash: hashSecret(widgetKey),
        keyPrefix: keyPrefix(widgetKey),
        scopes: ['conv:widget:write'],
        channelId: channel!.id,
      });

      const create = await fetch(`${baseUrl}/v1/api-keys`, {
        method: 'POST',
        headers: authHeaders(widgetKey),
        body: JSON.stringify({ name: 'pwned', scopes: ['*'] }),
      });
      expect(create.status).toBe(403);

      const list = await fetch(`${baseUrl}/v1/api-keys`, { headers: authHeaders(widgetKey) });
      expect(list.status).toBe(403);

      const revoke = await fetch(`${baseUrl}/v1/api-keys/${orgA.adminKeyId}`, {
        method: 'DELETE',
        headers: authHeaders(widgetKey),
      });
      expect(revoke.status).toBe(403);
    });

    it('scoped admin key (no "*") cannot mint, list, or revoke', async () => {
      const scopedKey = buildApiKey('admin');
      await db.insert(schema.apiKeys).values({
        orgId: orgA.id,
        type: 'admin',
        name: 'cp-scoped-admin',
        keyHash: hashSecret(scopedKey),
        keyPrefix: keyPrefix(scopedKey),
        scopes: ['kb:read'],
      });
      const create = await fetch(`${baseUrl}/v1/api-keys`, {
        method: 'POST',
        headers: authHeaders(scopedKey),
        body: JSON.stringify({ name: 'escalate', scopes: ['*'] }),
      });
      expect(create.status).toBe(403);
      const list = await fetch(`${baseUrl}/v1/api-keys`, { headers: authHeaders(scopedKey) });
      expect(list.status).toBe(403);
    });
  });

  describe('control-plane guard on other admin routes', () => {
    it('widget key cannot list channels or enqueue curator jobs', async () => {
      const widgetKey = buildApiKey('widget');
      const [channel] = await db
        .insert(schema.convChannels)
        .values({
          orgId: orgA.id,
          type: 'chat',
          vendor: 'munin',
          name: 'cp-widget-cross-route-channel',
        })
        .returning();
      await db.insert(schema.apiKeys).values({
        orgId: orgA.id,
        type: 'widget',
        name: 'cp-widget-cross-route',
        keyHash: hashSecret(widgetKey),
        keyPrefix: keyPrefix(widgetKey),
        scopes: ['conv:widget:write'],
        channelId: channel!.id,
      });
      const channels = await fetch(`${baseUrl}/v1/conversations/channels`, {
        headers: authHeaders(widgetKey),
      });
      expect(channels.status).toBe(403);
      const enq = await fetch(`${baseUrl}/v1/curator/jobs`, {
        method: 'POST',
        headers: authHeaders(widgetKey),
        body: JSON.stringify({ jobUri: 'skill://kb/review-content', userPrompt: 'try' }),
      });
      expect(enq.status).toBe(403);
    });

    it('scoped admin key cannot enqueue curator jobs', async () => {
      const scopedKey = buildApiKey('admin');
      await db.insert(schema.apiKeys).values({
        orgId: orgA.id,
        type: 'admin',
        name: 'cp-scoped-admin-curator',
        keyHash: hashSecret(scopedKey),
        keyPrefix: keyPrefix(scopedKey),
        scopes: ['kb:read'],
      });
      const enq = await fetch(`${baseUrl}/v1/curator/jobs`, {
        method: 'POST',
        headers: authHeaders(scopedKey),
        body: JSON.stringify({ jobUri: 'skill://kb/review-content', userPrompt: 'try' }),
      });
      expect(enq.status).toBe(403);
    });
  });


  describe('transfer endpoints enforce the control-plane guard', () => {
    const EXPORT_GETS = [
      '/v1/kb/export',
      '/v1/crm/export',
      '/v1/cms/transfer/export',
      '/v1/conv/export',
      '/v1/outreach/export',
      '/v1/analytics/export/config',
      '/v1/analytics/export/events',
    ] as const;
    const IMPORT_POSTS = [
      '/v1/kb/import',
      '/v1/crm/import',
      '/v1/cms/transfer/import',
      '/v1/conv/import',
      '/v1/outreach/import',
      '/v1/analytics/import',
    ] as const;

    let widgetKey: string;
    let scopedAdminKey: string;
    let writeScopedAdminKey: string;
    let crossDomainKey: string;

    beforeAll(async () => {
      widgetKey = buildApiKey('widget');
      const [channel] = await db
        .insert(schema.convChannels)
        .values({
          orgId: orgA.id,
          type: 'chat',
          vendor: 'munin',
          name: 'cp-transfer-widget-channel',
        })
        .returning();
      await db.insert(schema.apiKeys).values({
        orgId: orgA.id,
        type: 'widget',
        name: 'cp-transfer-widget',
        keyHash: hashSecret(widgetKey),
        keyPrefix: keyPrefix(widgetKey),
        scopes: ['conv:widget:write'],
        channelId: channel!.id,
      });

      scopedAdminKey = buildApiKey('admin');
      await db.insert(schema.apiKeys).values({
        orgId: orgA.id,
        type: 'admin',
        name: 'cp-transfer-scoped-admin',
        keyHash: hashSecret(scopedAdminKey),
        keyPrefix: keyPrefix(scopedAdminKey),
        scopes: ['kb:read', 'crm:read', 'cms:read', 'conv:read', 'outreach:read', 'analytics:read'],
      });

      writeScopedAdminKey = buildApiKey('admin');
      await db.insert(schema.apiKeys).values({
        orgId: orgA.id,
        type: 'admin',
        name: 'cp-transfer-write-scoped-admin',
        keyHash: hashSecret(writeScopedAdminKey),
        keyPrefix: keyPrefix(writeScopedAdminKey),
        scopes: ['kb:write', 'crm:write', 'cms:write', 'conv:write', 'outreach:write', 'analytics:write'],
      });

      crossDomainKey = buildApiKey('admin');
      await db.insert(schema.apiKeys).values({
        orgId: orgA.id,
        type: 'admin',
        name: 'cp-transfer-cross-domain',
        keyHash: hashSecret(crossDomainKey),
        keyPrefix: keyPrefix(crossDomainKey),
        scopes: ['webhooks:read'],
      });
    });

    for (const path of EXPORT_GETS) {
      it(`GET ${path} is 401 unauthenticated`, async () => {
        const res = await fetch(`${baseUrl}${path}`);
        expect(res.status).toBe(401);
      });

      it(`GET ${path} rejects a widget key (403)`, async () => {
        const res = await fetch(`${baseUrl}${path}`, { headers: authHeaders(widgetKey) });
        expect(res.status).toBe(403);
      });

      it(`GET ${path} rejects an admin key scoped to an unrelated module (403)`, async () => {
        const res = await fetch(`${baseUrl}${path}`, { headers: authHeaders(crossDomainKey) });
        expect(res.status).toBe(403);
      });

      it(`GET ${path} accepts an admin key scoped with the matching ":read" permission`, async () => {
        const res = await fetch(`${baseUrl}${path}`, { headers: authHeaders(scopedAdminKey) });
        expect(res.status).toBe(200);
      });
    }

    for (const path of IMPORT_POSTS) {
      it(`POST ${path} is 401 unauthenticated`, async () => {
        const res = await fetch(`${baseUrl}${path}`, {
          method: 'POST',
          body: JSON.stringify({}),
          headers: { 'Content-Type': 'application/json' },
        });
        expect(res.status).toBe(401);
      });

      it(`POST ${path} rejects a widget key (403)`, async () => {
        const res = await fetch(`${baseUrl}${path}`, {
          method: 'POST',
          headers: authHeaders(widgetKey),
          body: JSON.stringify({}),
        });
        expect(res.status).toBe(403);
      });

      it(`POST ${path} rejects a read-only scoped admin key (403)`, async () => {
        const res = await fetch(`${baseUrl}${path}`, {
          method: 'POST',
          headers: authHeaders(scopedAdminKey),
          body: JSON.stringify({}),
        });
        expect(res.status).toBe(403);
      });

      it(`POST ${path} is let past the guard by the matching ":write" scope (never 403)`, async () => {
        const res = await fetch(`${baseUrl}${path}`, {
          method: 'POST',
          headers: authHeaders(writeScopedAdminKey),
          body: JSON.stringify({}),
        });
        expect(res.status).not.toBe(403);
        expect(res.status).not.toBe(401);
      });
    }
  });


  describe('fine-grained scopes on non-transfer module routes', () => {
    let crmReadKey: string;
    let crmWriteKey: string;
    let kbReadKey: string;

    beforeAll(async () => {
      crmReadKey = buildApiKey('admin');
      await db.insert(schema.apiKeys).values({
        orgId: orgA.id,
        type: 'admin',
        name: 'cp-fine-crm-read',
        keyHash: hashSecret(crmReadKey),
        keyPrefix: keyPrefix(crmReadKey),
        scopes: ['crm:read'],
      });

      crmWriteKey = buildApiKey('admin');
      await db.insert(schema.apiKeys).values({
        orgId: orgA.id,
        type: 'admin',
        name: 'cp-fine-crm-write',
        keyHash: hashSecret(crmWriteKey),
        keyPrefix: keyPrefix(crmWriteKey),
        scopes: ['crm:write'],
      });

      kbReadKey = buildApiKey('admin');
      await db.insert(schema.apiKeys).values({
        orgId: orgA.id,
        type: 'admin',
        name: 'cp-fine-kb-read',
        keyHash: hashSecret(kbReadKey),
        keyPrefix: keyPrefix(kbReadKey),
        scopes: ['kb:read'],
      });
    });

    it('a "crm:read" key can list segments but cannot create one', async () => {
      const list = await fetch(`${baseUrl}/v1/crm/segments`, { headers: authHeaders(crmReadKey) });
      expect(list.status).toBe(200);

      const create = await fetch(`${baseUrl}/v1/crm/segments`, {
        method: 'POST',
        headers: authHeaders(crmReadKey),
        body: JSON.stringify({ name: 'x', filter: {} }),
      });
      expect(create.status).toBe(403);
    });

    it('a "crm:write"-only key cannot list segments (class default is crm:read)', async () => {
      const res = await fetch(`${baseUrl}/v1/crm/segments`, { headers: authHeaders(crmWriteKey) });
      expect(res.status).toBe(403);
    });

    it('a "kb:read" key can list curation candidates and spaces but cannot publish one', async () => {
      const candidates = await fetch(`${baseUrl}/v1/kb/curation/candidates`, {
        headers: authHeaders(kbReadKey),
      });
      expect(candidates.status).toBe(200);
      const spaces = await fetch(`${baseUrl}/v1/kb/spaces`, { headers: authHeaders(kbReadKey) });
      expect(spaces.status).toBe(200);

      const publish = await fetch(`${baseUrl}/v1/kb/curation/candidates/missing/publish`, {
        method: 'POST',
        headers: authHeaders(kbReadKey),
        body: JSON.stringify({ targetSpaceSlug: 'x', ifVersion: 1 }),
      });
      expect(publish.status).toBe(403);
    });

    it('a "conv:read" key can list conversations but cannot assign one (class default is conv:write)', async () => {
      const convReadKey = buildApiKey('admin');
      await db.insert(schema.apiKeys).values({
        orgId: orgA.id,
        type: 'admin',
        name: 'cp-fine-conv-read',
        keyHash: hashSecret(convReadKey),
        keyPrefix: keyPrefix(convReadKey),
        scopes: ['conv:read'],
      });

      const list = await fetch(`${baseUrl}/v1/conversations`, { headers: authHeaders(convReadKey) });
      expect(list.status).toBe(200);

      const assign = await fetch(`${baseUrl}/v1/conversations/missing/assign`, {
        method: 'POST',
        headers: authHeaders(convReadKey),
        body: JSON.stringify({ assigneeUserId: 'usr_missing' }),
      });
      expect(assign.status).toBe(403);
    });

    it('a "conv:write"-only key cannot list conversations (GET overrides the class default down to conv:read)', async () => {
      const convWriteKey = buildApiKey('admin');
      await db.insert(schema.apiKeys).values({
        orgId: orgA.id,
        type: 'admin',
        name: 'cp-fine-conv-write',
        keyHash: hashSecret(convWriteKey),
        keyPrefix: keyPrefix(convWriteKey),
        scopes: ['conv:write'],
      });

      const list = await fetch(`${baseUrl}/v1/conversations`, { headers: authHeaders(convWriteKey) });
      expect(list.status).toBe(403);

      const assign = await fetch(`${baseUrl}/v1/conversations/missing/assign`, {
        method: 'POST',
        headers: authHeaders(convWriteKey),
        body: JSON.stringify({ assigneeUserId: 'usr_missing' }),
      });
      expect(assign.status).not.toBe(403);
      expect(assign.status).not.toBe(401);
    });

    it('a route gated by @RequireRole stays "*"-only no matter which module scopes a key holds (conv:read/:write included)', async () => {
      const convKey = buildApiKey('admin');
      await db.insert(schema.apiKeys).values({
        orgId: orgA.id,
        type: 'admin',
        name: 'cp-fine-conv-role-gated',
        keyHash: hashSecret(convKey),
        keyPrefix: keyPrefix(convKey),
        scopes: ['conv:read', 'conv:write'],
      });
      const list = await fetch(`${baseUrl}/v1/conversations/channels`, { headers: authHeaders(convKey) });
      expect(list.status).toBe(403);
    });

    it('no module scope ever admits /v1/api-keys, /v1/orgs/me/members, or /v1/orgs/me/invitations', async () => {
      const everyModuleScopeKey = buildApiKey('admin');
      await db.insert(schema.apiKeys).values({
        orgId: orgA.id,
        type: 'admin',
        name: 'cp-fine-every-module-scope',
        keyHash: hashSecret(everyModuleScopeKey),
        keyPrefix: keyPrefix(everyModuleScopeKey),
        scopes: [
          'kb:read', 'kb:write', 'conv:read', 'conv:write', 'crm:read', 'crm:write',
          'cms:read', 'cms:write', 'outreach:read', 'outreach:write', 'journeys:read',
          'journeys:write', 'social:read', 'social:write', 'analytics:read', 'analytics:write',
          'connectors:read', 'connectors:write', 'slack:read', 'slack:write', 'teams:read',
          'teams:write', 'webhooks:read',
          'webhooks:write', 'bookings:read', 'bookings:write', 'seo:read', 'seo:write',
          'commerce:read', 'feedback:read', 'feedback:write', 'system_alerts:read',
          'system_alerts:write',
        ],
      });

      const list = await fetch(`${baseUrl}/v1/api-keys`, { headers: authHeaders(everyModuleScopeKey) });
      expect(list.status).toBe(403);
      const create = await fetch(`${baseUrl}/v1/api-keys`, {
        method: 'POST',
        headers: authHeaders(everyModuleScopeKey),
        body: JSON.stringify({ name: 'escalate', scopes: ['*'] }),
      });
      expect(create.status).toBe(403);
      const members = await fetch(`${baseUrl}/v1/orgs/me/members`, {
        headers: authHeaders(everyModuleScopeKey),
      });
      expect(members.status).toBe(403);
      const invitations = await fetch(`${baseUrl}/v1/orgs/me/invitations`, {
        headers: authHeaders(everyModuleScopeKey),
      });
      expect(invitations.status).toBe(403);
    });
  });


  describe('fine-grained scopes on outreach email templates (full read/write round trip)', () => {
    const TEMPLATE = `<mjml>
  <mj-body>
    {{content}}
    <mj-section>
      <mj-column>
        <mj-text>{{org_name}} · <a href="{{unsubscribe_url}}">Unsubscribe</a></mj-text>
      </mj-column>
    </mj-section>
  </mj-body>
</mjml>`;

    let outreachReadKey: string;
    let outreachWriteKey: string;

    beforeAll(async () => {
      outreachReadKey = buildApiKey('admin');
      await db.insert(schema.apiKeys).values({
        orgId: orgA.id,
        type: 'admin',
        name: 'cp-fine-outreach-read',
        keyHash: hashSecret(outreachReadKey),
        keyPrefix: keyPrefix(outreachReadKey),
        scopes: ['outreach:read'],
      });

      outreachWriteKey = buildApiKey('admin');
      await db.insert(schema.apiKeys).values({
        orgId: orgA.id,
        type: 'admin',
        name: 'cp-fine-outreach-write',
        keyHash: hashSecret(outreachWriteKey),
        keyPrefix: keyPrefix(outreachWriteKey),
        scopes: ['outreach:write'],
      });
    });

    it('an "outreach:write"-only key cannot list templates (class default is outreach:read)', async () => {
      const res = await fetch(`${baseUrl}/v1/outreach/email-templates`, {
        headers: authHeaders(outreachWriteKey),
      });
      expect(res.status).toBe(403);
    });

    it('an "outreach:read" key can list templates but cannot create one', async () => {
      const list = await fetch(`${baseUrl}/v1/outreach/email-templates`, {
        headers: authHeaders(outreachReadKey),
      });
      expect(list.status).toBe(200);

      const create = await fetch(`${baseUrl}/v1/outreach/email-templates`, {
        method: 'POST',
        headers: authHeaders(outreachReadKey),
        body: JSON.stringify({ name: 'cp-fine-outreach-read-attempt', mjml: TEMPLATE }),
      });
      expect(create.status).toBe(403);
    });

    it('an "outreach:write" key can create, update, and delete a template', async () => {
      const create = await fetch(`${baseUrl}/v1/outreach/email-templates`, {
        method: 'POST',
        headers: authHeaders(outreachWriteKey),
        body: JSON.stringify({ name: 'cp-fine-outreach-write-template', mjml: TEMPLATE }),
      });
      expect(create.status).toBe(201);
      const created = (await create.json()) as { id: string };

      const update = await fetch(`${baseUrl}/v1/outreach/email-templates/${created.id}`, {
        method: 'PATCH',
        headers: authHeaders(outreachWriteKey),
        body: JSON.stringify({ description: 'updated by a write-scoped key' }),
      });
      expect(update.status).toBe(200);

      const remove = await fetch(`${baseUrl}/v1/outreach/email-templates/${created.id}`, {
        method: 'DELETE',
        headers: authHeaders(outreachWriteKey),
      });
      expect(remove.status).toBe(200);
    });
  });


  describe('GET /v1/tokens, DELETE /v1/tokens/:id', () => {
    it('401 when unauthenticated', async () => {
      const res = await fetch(`${baseUrl}/v1/tokens`);
      expect(res.status).toBe(401);
    });

    it('mints and revokes delegated tokens with org scoping; they stay out of the OAuth-only flock', async () => {
      const mint = await fetch(`${baseUrl}/v1/tokens/delegated`, {
        method: 'POST',
        headers: authHeaders(orgA.adminKey),
        body: JSON.stringify({ endUserId: orgA.endUserId, ttlSeconds: 600, scopes: ['kb:read'] }),
      });
      expect(mint.status).toBe(201);
      const minted = (await mint.json()) as { tokenId: string };

      const list = await fetch(`${baseUrl}/v1/tokens`, { headers: authHeaders(orgA.adminKey) });
      const tokens = (await list.json()) as Array<{ id: string }>;
      expect(tokens.find((t) => t.id === minted.tokenId)).toBeFalsy();

      const rv = await fetch(`${baseUrl}/v1/tokens/${minted.tokenId}`, {
        method: 'DELETE',
        headers: authHeaders(orgA.adminKey),
      });
      expect(rv.status).toBe(204);

      const otherMint = await fetch(`${baseUrl}/v1/tokens/delegated`, {
        method: 'POST',
        headers: authHeaders(orgB.adminKey),
        body: JSON.stringify({ externalId: 'b-eu', ttlSeconds: 300, scopes: ['kb:read'] }),
      });
      const otherTok = (await otherMint.json()) as { tokenId: string };
      const wrongOrg = await fetch(`${baseUrl}/v1/tokens/${otherTok.tokenId}`, {
        method: 'DELETE',
        headers: authHeaders(orgA.adminKey),
      });
      expect(wrongOrg.status).toBe(404);
    });

    it('collapses an OAuth agent into one flock row per org, scoped by pinned reference_id, revokes only the caller org, and revokes rows whose BetterAuth-generated id carries no orft_ prefix', async () => {
      const label = `${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
      const name = `Claude Code ${label}`;
      const clientA = `oauth-client-a-${label}`;
      const clientB = `oauth-client-b-${label}`;
      const clientC = `oauth-client-c-${label}`;
      const allClients = [clientA, clientB, clientC];
      const live = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
      const icon = 'https://example.com/icon.png';
      await db.insert(schema.oauthClient).values(
        allClients.map((clientId) => ({ clientId, name, icon, redirectUris: ['https://example.com/cb'] })),
      );
      const betterAuthId = (slot: string) =>
        `${slot}${label.replace(/-/g, '')}`.padEnd(32, 'Zq0Yx').slice(0, 32);
      const unprefixedIds = ['a', 'b', 'c', 'expired', 'revoked'].map(betterAuthId);
      const [idA, idB, idC, idExpired, idRevoked] = unprefixedIds;
      await db.insert(schema.oauthRefreshToken).values([
        {
          id: idA,
          token: `rt-a-${label}`,
          clientId: clientA,
          userId: orgA.userId,
          referenceId: orgA.id,
          expiresAt: live,
          scopes: ['mcp:admin', 'kb:read'],
        },
        {
          id: idB,
          token: `rt-b-${label}`,
          clientId: clientB,
          userId: orgA.userId,
          referenceId: orgA.id,
          expiresAt: live,
          scopes: ['mcp:admin', 'crm:write'],
        },
        {
          id: idC,
          token: `rt-c-${label}`,
          clientId: clientC,
          userId: orgA.userId,
          referenceId: orgB.id,
          expiresAt: live,
          scopes: ['mcp:admin'],
        },
        {
          id: idExpired,
          token: `rt-expired-${label}`,
          clientId: clientA,
          userId: orgA.userId,
          referenceId: orgA.id,
          expiresAt: new Date(Date.now() - 60 * 1000),
          scopes: ['mcp:admin'],
        },
        {
          id: idRevoked,
          token: `rt-revoked-${label}`,
          clientId: clientA,
          userId: orgA.userId,
          referenceId: orgA.id,
          expiresAt: live,
          revoked: new Date(),
          scopes: ['mcp:admin'],
        },
      ]);

      const list = await fetch(`${baseUrl}/v1/tokens`, { headers: authHeaders(orgA.adminKey) });
      const tokens = (await list.json()) as Array<{
        id: string;
        type: string;
        origin: string | null;
        iconUrl: string | null;
        count: number;
        scopes: string[];
      }>;
      const oauthRows = tokens.filter((t) => t.origin === name);
      expect(oauthRows).toHaveLength(1);
      const agentRow = oauthRows[0]!;
      expect(unprefixedIds).toContain(agentRow.id);
      expect(agentRow.type).toBe('oauth_refresh');
      expect(agentRow.count).toBe(2);
      expect(agentRow.iconUrl).toBe(icon);
      expect(agentRow.scopes.sort()).toEqual(['crm:write', 'kb:read', 'mcp:admin']);

      const listB = await fetch(`${baseUrl}/v1/tokens`, { headers: authHeaders(orgB.adminKey) });
      const tokensB = (await listB.json()) as Array<{ id: string; origin: string | null; count: number }>;
      const oauthRowsB = tokensB.filter((t) => t.origin === name);
      expect(oauthRowsB).toHaveLength(1);
      expect(oauthRowsB[0]!.count).toBe(1);
      expect(tokensB.find((t) => t.id === agentRow.id)).toBeFalsy();
      const wrongOrg = await fetch(`${baseUrl}/v1/tokens/${agentRow.id}`, {
        method: 'DELETE',
        headers: authHeaders(orgB.adminKey),
      });
      expect(wrongOrg.status).toBe(404);

      const rv = await fetch(`${baseUrl}/v1/tokens/${agentRow.id}`, {
        method: 'DELETE',
        headers: authHeaders(orgA.adminKey),
      });
      expect(rv.status).toBe(204);
      const remaining = await db
        .select({
          clientId: schema.oauthRefreshToken.clientId,
          revoked: schema.oauthRefreshToken.revoked,
        })
        .from(schema.oauthRefreshToken)
        .where(inArray(schema.oauthRefreshToken.clientId, allClients));
      const revokedFor = (clientId: string) =>
        remaining.filter((r) => r.clientId === clientId).every((r) => r.revoked !== null);
      expect(revokedFor(clientA)).toBe(true);
      expect(revokedFor(clientB)).toBe(true);
      expect(remaining.find((r) => r.clientId === clientC)!.revoked).toBeNull();

      const afterA = await fetch(`${baseUrl}/v1/tokens`, { headers: authHeaders(orgA.adminKey) });
      const afterTokensA = (await afterA.json()) as Array<{ origin: string | null }>;
      expect(afterTokensA.find((t) => t.origin === name)).toBeFalsy();
      const afterB = await fetch(`${baseUrl}/v1/tokens`, { headers: authHeaders(orgB.adminKey) });
      const afterTokensB = (await afterB.json()) as Array<{ origin: string | null }>;
      expect(afterTokensB.find((t) => t.origin === name)).toBeTruthy();

      await db.delete(schema.oauthRefreshToken).where(inArray(schema.oauthRefreshToken.clientId, allClients));
      await db.delete(schema.oauthClient).where(inArray(schema.oauthClient.clientId, allClients));
    });
  });


  describe('POST /v1/tokens/delegated', () => {
    it('401 when unauthenticated', async () => {
      const res = await fetch(`${baseUrl}/v1/tokens/delegated`, {
        method: 'POST',
        body: JSON.stringify({ externalId: 'x' }),
        headers: { 'Content-Type': 'application/json' },
      });
      expect(res.status).toBe(401);
    });

    it('400 when no end-user identity supplied', async () => {
      const res = await fetch(`${baseUrl}/v1/tokens/delegated`, {
        method: 'POST',
        headers: authHeaders(orgA.adminKey),
        body: JSON.stringify({}),
      });
      expect(res.status).toBe(400);
    });

    it('mints a delegated token with audience+scopes and finds-or-creates an end-user', async () => {
      const res = await fetch(`${baseUrl}/v1/tokens/delegated`, {
        method: 'POST',
        headers: authHeaders(orgA.adminKey),
        body: JSON.stringify({
          externalId: `new-${Date.now()}`,
          name: 'Customer',
          ttlSeconds: 600,
          scopes: ['kb:read'],
          audiences: ['self_service'],
        }),
      });
      expect(res.status).toBe(201);
      const body = (await res.json()) as {
        accessToken: string;
        endUserId: string;
        scopes: string[];
        audiences: string[];
      };
      expect(body.accessToken).toMatch(/^mn_dlg_/);
      expect(body.scopes).toEqual(['kb:read']);
      expect(body.audiences).toEqual(['self_service']);
    });

    async function mintDelegated(body: Record<string, unknown>) {
      return fetch(`${baseUrl}/v1/tokens/delegated`, {
        method: 'POST',
        headers: authHeaders(orgA.adminKey),
        body: JSON.stringify({ ttlSeconds: 600, scopes: ['bookings:write'], ...body }),
      });
    }

    async function tokenMetadata(tokenId: string) {
      const [row] = await db
        .select({ metadata: schema.tokens.metadata })
        .from(schema.tokens)
        .where(eq(schema.tokens.id, tokenId));
      return row!.metadata;
    }

    it('records the minted email as attested on the token and binds it to a new end user', async () => {
      const email = `attest-${Date.now()}@example.test`;
      const res = await mintDelegated({ externalId: `attest-${Date.now()}`, email: email.toUpperCase() });
      expect(res.status).toBe(201);
      const body = (await res.json()) as { tokenId: string; endUserId: string; attestedEmail: string };
      expect(body.attestedEmail).toBe(email);
      expect(await tokenMetadata(body.tokenId)).toEqual({ attestedEmail: email });
      const [endUser] = await db
        .select({ email: schema.endUsers.email, metadata: schema.endUsers.metadata })
        .from(schema.endUsers)
        .where(eq(schema.endUsers.id, body.endUserId));
      expect(endUser!.email).toBe(email);
      expect(endUser!.metadata).toMatchObject({ emailSource: 'org-attested' });
    });

    it('attests nothing when the mint carries no email', async () => {
      const res = await mintDelegated({ endUserId: orgA.endUserId });
      const body = (await res.json()) as { tokenId: string; attestedEmail: string | null };
      expect(body.attestedEmail).toBeNull();
      expect(await tokenMetadata(body.tokenId)).toEqual({});
    });

    it('reuses the end user already holding an email when the mint names only that email', async () => {
      const email = `reuse-${Date.now()}@example.test`;
      const [existing] = await db
        .insert(schema.endUsers)
        .values({
          orgId: orgA.id,
          externalId: `email:${email}`,
          email,
          metadata: { emailSource: 'channel' },
        })
        .returning();

      const res = await mintDelegated({ email });
      expect(res.status).toBe(201);
      const body = (await res.json()) as { endUserId: string };
      expect(body.endUserId).toBe(existing!.id);
    });

    it('400 when the end user already carries a different email', async () => {
      const [existing] = await db
        .insert(schema.endUsers)
        .values({
          orgId: orgA.id,
          externalId: `mismatch-${Date.now()}`,
          email: `on-record-${Date.now()}@example.test`,
          metadata: { emailSource: 'org-attested' },
        })
        .returning();

      const res = await mintDelegated({ endUserId: existing!.id, email: 'kari@example.test' });
      expect(res.status).toBe(400);
      expect(await res.text()).toContain('delegated_email_mismatch');
    });

    it('never adopts an end user whose email was typed by a visitor when minting by email alone', async () => {
      const stamp = Date.now();
      const email = `typed-${stamp}@example.test`;
      const [squatter] = await db
        .insert(schema.endUsers)
        .values({
          orgId: orgA.id,
          externalId: `widget-verified-${stamp}`,
          email,
          metadata: { emailSource: 'visitor' },
        })
        .returning();

      const res = await mintDelegated({ email });
      expect(res.status).toBe(201);
      const body = (await res.json()) as { endUserId: string };
      expect(body.endUserId).not.toBe(squatter!.id);

      const [minted] = await db
        .select({ email: schema.endUsers.email, metadata: schema.endUsers.metadata })
        .from(schema.endUsers)
        .where(eq(schema.endUsers.id, body.endUserId));
      expect(minted!.email).toBe(email);
      expect(minted!.metadata).toMatchObject({ emailSource: 'org-attested' });

      const [released] = await db
        .select({ email: schema.endUsers.email, metadata: schema.endUsers.metadata })
        .from(schema.endUsers)
        .where(eq(schema.endUsers.id, squatter!.id));
      expect(released!.email).toBeNull();
      expect(released!.metadata).not.toHaveProperty('emailSource');
    });

    it('releases an anonymous visitor\'s claim on the email when attesting it for another end user', async () => {
      const stamp = Date.now();
      const email = `anon-claim-${stamp}@example.test`;
      const [visitor] = await db
        .insert(schema.endUsers)
        .values({
          orgId: orgA.id,
          externalId: `anon:${stamp}`,
          email,
          metadata: { anonymous: true, emailSource: 'visitor' },
        })
        .returning();

      const res = await mintDelegated({ externalId: `claimant-anon-${stamp}`, email });
      expect(res.status).toBe(201);
      const body = (await res.json()) as { endUserId: string };
      expect(body.endUserId).not.toBe(visitor!.id);
      const [released] = await db
        .select({ email: schema.endUsers.email, metadata: schema.endUsers.metadata })
        .from(schema.endUsers)
        .where(eq(schema.endUsers.id, visitor!.id));
      expect(released!.email).toBeNull();
      expect(released!.metadata).toMatchObject({ anonymous: true });
    });

    it('replaces a visitor-typed email on the named end user instead of refusing the mint', async () => {
      const stamp = Date.now();
      const [existing] = await db
        .insert(schema.endUsers)
        .values({
          orgId: orgA.id,
          externalId: `typo-${stamp}`,
          email: `typo-${stamp}@example.test`,
          metadata: { emailSource: 'visitor' },
        })
        .returning();
      const attested = `real-${stamp}@example.test`;

      const res = await mintDelegated({ externalId: `typo-${stamp}`, email: attested });
      expect(res.status).toBe(201);
      const body = (await res.json()) as { endUserId: string };
      expect(body.endUserId).toBe(existing!.id);
      const [row] = await db
        .select({ email: schema.endUsers.email, metadata: schema.endUsers.metadata })
        .from(schema.endUsers)
        .where(eq(schema.endUsers.id, existing!.id));
      expect(row!.email).toBe(attested);
      expect(row!.metadata).toMatchObject({ emailSource: 'org-attested' });
    });

    it('409 when another end user already holds the attested email', async () => {
      const email = `held-${Date.now()}@example.test`;
      await db.insert(schema.endUsers).values({
        orgId: orgA.id,
        externalId: `holder-${Date.now()}`,
        email,
        metadata: { emailSource: 'org-attested' },
      });

      const res = await mintDelegated({ externalId: `claimant-${Date.now()}`, email });
      expect(res.status).toBe(409);
      expect(await res.text()).toContain('delegated_email_conflict');
    });
  });


  describe('/v1/end-users', () => {
    it('401 unauthenticated', async () => {
      const res = await fetch(`${baseUrl}/v1/end-users`);
      expect(res.status).toBe(401);
    });

    it('lookup is idempotent (creates first, returns the same row second)', async () => {
      const ext = `eu-look-${Date.now()}`;
      const first = await fetch(`${baseUrl}/v1/end-users/lookup`, {
        method: 'POST',
        headers: authHeaders(orgA.adminKey),
        body: JSON.stringify({ externalId: ext }),
      });
      expect(first.status).toBe(200);
      const a = (await first.json()) as { id: string };
      const second = await fetch(`${baseUrl}/v1/end-users/lookup`, {
        method: 'POST',
        headers: authHeaders(orgA.adminKey),
        body: JSON.stringify({ externalId: ext }),
      });
      const b = (await second.json()) as { id: string };
      expect(a.id).toBe(b.id);
    });

    it('list is org-scoped; cross-org cannot see another org\'s end-users', async () => {
      const list = await fetch(`${baseUrl}/v1/end-users`, { headers: authHeaders(orgA.adminKey) });
      const items = (await list.json()) as Array<{ id: string }>;
      expect(items.find((u) => u.id === orgA.endUserId)).toBeTruthy();
      const cross = await fetch(`${baseUrl}/v1/end-users/${orgA.endUserId}`, {
        headers: authHeaders(orgB.adminKey),
      });
      expect(cross.status).toBe(404);
    });

    it('revoke-tokens revokes all active tokens for an end-user', async () => {
      for (let i = 0; i < 2; i++) {
        await fetch(`${baseUrl}/v1/tokens/delegated`, {
          method: 'POST',
          headers: authHeaders(orgA.adminKey),
          body: JSON.stringify({
            endUserId: orgA.endUserId,
            ttlSeconds: 300,
            scopes: ['kb:read'],
          }),
        });
      }
      const res = await fetch(`${baseUrl}/v1/end-users/${orgA.endUserId}/revoke-tokens`, {
        method: 'POST',
        headers: authHeaders(orgA.adminKey),
      });
      expect(res.status).toBe(200);
      const body = (await res.json()) as { revoked: number };
      expect(body.revoked).toBeGreaterThanOrEqual(2);
    });
  });


  describe('/v1/orgs/me', () => {
    it('401 unauthenticated', async () => {
      const res = await fetch(`${baseUrl}/v1/orgs/me`);
      expect(res.status).toBe(401);
    });

    it('returns the calling org', async () => {
      const res = await fetch(`${baseUrl}/v1/orgs/me`, { headers: authHeaders(orgA.adminKey) });
      expect(res.status).toBe(200);
      const body = (await res.json()) as { id: string };
      expect(body.id).toBe(orgA.id);
    });

    it('updates name and settings', async () => {
      const res = await fetch(`${baseUrl}/v1/orgs/me`, {
        method: 'PATCH',
        headers: authHeaders(orgA.adminKey),
        body: JSON.stringify({ name: 'Updated Org A', settings: { foo: 'bar' } }),
      });
      expect(res.status).toBe(200);
      const body = (await res.json()) as { name: string; settings: Record<string, unknown> };
      expect(body.name).toBe('Updated Org A');
      expect(body.settings).toEqual({ foo: 'bar' });
    });
  });


  describe('/v1/webhooks', () => {
    it('401 unauthenticated', async () => {
      const res = await fetch(`${baseUrl}/v1/webhooks`);
      expect(res.status).toBe(401);
    });

    it('CRUD with cross-org isolation', async () => {
      const create = await fetch(`${baseUrl}/v1/webhooks`, {
        method: 'POST',
        headers: authHeaders(orgA.adminKey),
        body: JSON.stringify({ url: 'https://example.com/hook', events: ['kb.document.created'] }),
      });
      expect(create.status).toBe(201);
      const wh = (await create.json()) as { id: string; secret: string };
      expect(wh.secret).toMatch(/^whsec_/);

      const patch = await fetch(`${baseUrl}/v1/webhooks/${wh.id}`, {
        method: 'PATCH',
        headers: authHeaders(orgA.adminKey),
        body: JSON.stringify({ active: false }),
      });
      expect(patch.status).toBe(200);
      const patched = (await patch.json()) as { active: boolean };
      expect(patched.active).toBe(false);

      const cross = await fetch(`${baseUrl}/v1/webhooks/${wh.id}`, {
        method: 'PATCH',
        headers: authHeaders(orgB.adminKey),
        body: JSON.stringify({ active: true }),
      });
      expect(cross.status).toBe(404);
      const crossDel = await fetch(`${baseUrl}/v1/webhooks/${wh.id}`, {
        method: 'DELETE',
        headers: authHeaders(orgB.adminKey),
      });
      expect(crossDel.status).toBe(404);

      const del = await fetch(`${baseUrl}/v1/webhooks/${wh.id}`, {
        method: 'DELETE',
        headers: authHeaders(orgA.adminKey),
      });
      expect(del.status).toBe(204);
    });
  });


  describe('GET /v1/audit-logs', () => {
    it('401 unauthenticated', async () => {
      const res = await fetch(`${baseUrl}/v1/audit-logs`);
      expect(res.status).toBe(401);
    });

    it('returns paginated audit entries for the calling org', async () => {
      await fetch(`${baseUrl}/v1/orgs/me`, { headers: authHeaders(orgA.adminKey) });
      const res = await fetch(`${baseUrl}/v1/audit-logs?limit=10`, {
        headers: authHeaders(orgA.adminKey),
      });
      expect(res.status).toBe(200);
      const body = (await res.json()) as { items: unknown[]; nextCursor: string | null };
      expect(Array.isArray(body.items)).toBe(true);
    });

    it('carries the oauth client name and icon for entries made by a registered agent', async () => {
      const clientId = `cp-audit-client-${Date.now()}`;
      const icon = 'https://cdn.example.com/claude.png';
      await db.insert(schema.oauthClient).values({
        clientId,
        name: 'Claude',
        icon,
        redirectUris: ['https://claude.ai/api/mcp/auth_callback'],
        referenceId: orgA.id,
      });
      await db.insert(schema.auditLog).values({
        orgId: orgA.id,
        actorType: 'admin_agent',
        clientId,
        tool: 'kb_search',
        result: 'ok',
      });

      const res = await fetch(`${baseUrl}/v1/audit-logs?limit=200`, {
        headers: authHeaders(orgA.adminKey),
      });
      expect(res.status).toBe(200);
      const body = (await res.json()) as {
        items: Array<{ tool: string | null; clientName: string | null; clientIconUrl: string | null }>;
      };
      const entry = body.items.find((i) => i.clientName === 'Claude');
      expect(entry).toBeDefined();
      expect(entry!.clientIconUrl).toBe(icon);

      await db.delete(schema.oauthClient).where(eq(schema.oauthClient.clientId, clientId));
    });

    it('reports a non-dashboard browser caller as browser and names its origin', async () => {
      const correlationId = `cp-audit-origin-${Date.now()}`;
      await db.insert(schema.auditLog).values({
        orgId: orgA.id,
        actorType: 'admin_agent',
        method: 'GET /v1/kb/documents',
        correlationId,
        userAgent:
          'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36',
        origin: 'https://docs.getmunin.com',
        result: 'ok',
      });

      const res = await fetch(`${baseUrl}/v1/audit-logs?limit=200`, {
        headers: authHeaders(orgA.adminKey),
      });
      expect(res.status).toBe(200);
      const body = (await res.json()) as {
        items: Array<{ correlationId: string | null; client: string; origin: string | null }>;
      };
      const entry = body.items.find((i) => i.correlationId === correlationId);
      expect(entry).toBeDefined();
      expect(entry!.client).toBe('browser');
      expect(entry!.origin).toBe('https://docs.getmunin.com');
    });
  });


  describe('GET /v1/usage', () => {
    it('401 unauthenticated', async () => {
      const res = await fetch(`${baseUrl}/v1/usage`);
      expect(res.status).toBe(401);
    });

    it('returns usage payload for the calling org', async () => {
      const res = await fetch(`${baseUrl}/v1/usage`, { headers: authHeaders(orgA.adminKey) });
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body).toBeTypeOf('object');
    });
  });


  describe('/v1/orgs/me/invitations (admin)', () => {
    it('401 unauthenticated', async () => {
      const res = await fetch(`${baseUrl}/v1/orgs/me/invitations`);
      expect(res.status).toBe(401);
    });

    it('admin API key cannot create invitations (owner-user session required)', async () => {
      const res = await fetch(`${baseUrl}/v1/orgs/me/invitations`, {
        method: 'POST',
        headers: authHeaders(orgA.adminKey),
        body: JSON.stringify({ email: `forbidden-${Date.now()}@example.com` }),
      });
      expect(res.status).toBe(403);
    });

    it('owner via session cookie issues, lists, and revokes invitations', async () => {
      const create = await fetch(`${baseUrl}/v1/orgs/me/invitations`, {
        method: 'POST',
        headers: cookieHeaders(orgA.sessionToken),
        body: JSON.stringify({ email: `invitee-${Date.now()}@example.com`, role: 'member' }),
      });
      expect(create.status).toBe(201);
      const inv = (await create.json()) as { id: string; token?: string };

      const list = await fetch(`${baseUrl}/v1/orgs/me/invitations`, {
        headers: cookieHeaders(orgA.sessionToken),
      });
      expect(list.status).toBe(200);
      const items = (await list.json()) as Array<{ id: string }>;
      expect(items.find((i) => i.id === inv.id)).toBeTruthy();

      const revoke = await fetch(`${baseUrl}/v1/orgs/me/invitations/${inv.id}`, {
        method: 'DELETE',
        headers: cookieHeaders(orgA.sessionToken),
      });
      expect(revoke.status).toBe(200);
    });

    it('resending an expired invitation replaces it with a fresh link and expiry', async () => {
      const email = `resend-${Date.now()}@example.com`;
      const create = await fetch(`${baseUrl}/v1/orgs/me/invitations`, {
        method: 'POST',
        headers: cookieHeaders(orgA.sessionToken),
        body: JSON.stringify({ email, role: 'admin' }),
      });
      const old = (await create.json()) as { id: string; token: string };
      await db
        .update(schema.orgInvitations)
        .set({ expiresAt: new Date(Date.now() - 60 * 1000) })
        .where(eq(schema.orgInvitations.id, old.id));

      const resend = await fetch(`${baseUrl}/v1/orgs/me/invitations/${old.id}/resend`, {
        method: 'POST',
        headers: cookieHeaders(orgA.sessionToken),
      });
      expect(resend.status).toBe(201);
      const fresh = (await resend.json()) as {
        id: string;
        token: string;
        email: string;
        role: string;
        expiresAt: string;
      };
      expect(fresh.id).not.toBe(old.id);
      expect(fresh).toMatchObject({ email, role: 'admin' });
      expect(new Date(fresh.expiresAt).getTime()).toBeGreaterThan(Date.now());

      const list = await fetch(`${baseUrl}/v1/orgs/me/invitations`, {
        headers: cookieHeaders(orgA.sessionToken),
      });
      const ids = ((await list.json()) as Array<{ id: string }>).map((i) => i.id);
      expect(ids).toContain(fresh.id);
      expect(ids).not.toContain(old.id);

      const lookup = await fetch(
        `${baseUrl}/v1/invitations/lookup?token=${encodeURIComponent(fresh.token)}`,
      );
      expect(lookup.status).toBe(200);

      const again = await fetch(`${baseUrl}/v1/orgs/me/invitations/${old.id}/resend`, {
        method: 'POST',
        headers: cookieHeaders(orgA.sessionToken),
      });
      expect(again.status).toBe(404);
    });

    it('admin API key cannot resend invitations', async () => {
      const res = await fetch(`${baseUrl}/v1/orgs/me/invitations/inv_missing/resend`, {
        method: 'POST',
        headers: authHeaders(orgA.adminKey),
      });
      expect(res.status).toBe(403);
    });
  });


  describe('/v1/invitations (lookup + accept)', () => {
    it('lookup is anonymous and returns 404 for unknown token', async () => {
      const res = await fetch(`${baseUrl}/v1/invitations/lookup?token=bogus`);
      expect(res.status).toBe(404);
    });

    it('lookup with a valid token returns invitation detail for a new address', async () => {
      const email = `lookup-${Date.now()}@example.com`;
      const create = await fetch(`${baseUrl}/v1/orgs/me/invitations`, {
        method: 'POST',
        headers: cookieHeaders(orgA.sessionToken),
        body: JSON.stringify({ email, role: 'admin' }),
      });
      const inv = (await create.json()) as { id: string; token: string };
      const res = await fetch(
        `${baseUrl}/v1/invitations/lookup?token=${encodeURIComponent(inv.token)}`,
      );
      expect(res.status).toBe(200);
      const body = (await res.json()) as Record<string, unknown>;
      const [org] = await db
        .select({ name: schema.orgs.name })
        .from(schema.orgs)
        .where(eq(schema.orgs.id, orgA.id));
      expect(body).toMatchObject({ email, role: 'admin', orgName: org!.name, hasAccount: false });
    });

    it('lookup reports hasAccount when the invited address already has a user', async () => {
      const email = `lookup-existing-${Date.now()}@example.com`;
      const [user] = await db
        .insert(schema.users)
        .values({ email, name: 'Existing User' })
        .returning({ id: schema.users.id });
      try {
        const create = await fetch(`${baseUrl}/v1/orgs/me/invitations`, {
          method: 'POST',
          headers: cookieHeaders(orgA.sessionToken),
          body: JSON.stringify({ email: email.toUpperCase() }),
        });
        const inv = (await create.json()) as { token: string };
        const res = await fetch(
          `${baseUrl}/v1/invitations/lookup?token=${encodeURIComponent(inv.token)}`,
        );
        expect(res.status).toBe(200);
        const body = (await res.json()) as { hasAccount: boolean };
        expect(body.hasAccount).toBe(true);
      } finally {
        await db.delete(schema.users).where(eq(schema.users.id, user!.id));
      }
    });

    it('lookup returns 404 once the invitation is revoked', async () => {
      const create = await fetch(`${baseUrl}/v1/orgs/me/invitations`, {
        method: 'POST',
        headers: cookieHeaders(orgA.sessionToken),
        body: JSON.stringify({ email: `lookup-revoked-${Date.now()}@example.com` }),
      });
      const inv = (await create.json()) as { id: string; token: string };
      await fetch(`${baseUrl}/v1/orgs/me/invitations/${inv.id}`, {
        method: 'DELETE',
        headers: cookieHeaders(orgA.sessionToken),
      });
      const res = await fetch(
        `${baseUrl}/v1/invitations/lookup?token=${encodeURIComponent(inv.token)}`,
      );
      expect(res.status).toBe(404);
    });

    it('accept without session cookie is forbidden', async () => {
      const res = await fetch(`${baseUrl}/v1/invitations/accept`, {
        method: 'POST',
        body: JSON.stringify({ token: 'whatever' }),
        headers: { 'Content-Type': 'application/json' },
      });
      expect(res.status).toBe(403);
    });
  });


  describe('/v1/orgs/me/members', () => {
    it('401 without credentials', async () => {
      const res = await fetch(`${baseUrl}/v1/orgs/me/members`);
      expect(res.status).toBe(401);
    });

    it('admin API key can list members of its org', async () => {
      const res = await fetch(`${baseUrl}/v1/orgs/me/members`, {
        headers: authHeaders(orgA.adminKey),
      });
      expect(res.status).toBe(200);
      const items = (await res.json()) as Array<{ userId: string }>;
      expect(items.find((m) => m.userId === orgA.userId)).toBeTruthy();
      expect(items.find((m) => m.userId === orgB.userId)).toBeFalsy();
    });

    it('admin API key cannot demote/remove members (owner-user only)', async () => {
      const patch = await fetch(`${baseUrl}/v1/orgs/me/members/${orgA.userId}`, {
        method: 'PATCH',
        headers: authHeaders(orgA.adminKey),
        body: JSON.stringify({ role: 'member' }),
      });
      expect(patch.status).toBe(403);
    });
  });

  describe('API keys act with their creator\'s current role', () => {
    async function seedMember(role: 'owner' | 'admin' | 'member'): Promise<{
      userId: string;
      cookie: Record<string, string>;
    }> {
      const slug = `cp-a-${role}-key-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
      const [user] = await db
        .insert(schema.users)
        .values({ email: `${slug}@example.com`, name: 'Kari Nordmann' })
        .returning();
      await db.insert(schema.orgMembers).values({ orgId: orgA.id, userId: user!.id, role });
      const token = randomToken(32);
      await db.insert(schema.sessions).values({
        userId: user!.id,
        token,
        expiresAt: new Date(Date.now() + 60 * 60 * 1000),
      });
      return { userId: user!.id, cookie: cookieHeaders(token) };
    }

    async function mintKeyAs(cookie: Record<string, string>): Promise<{ id: string; key: string }> {
      const res = await fetch(`${baseUrl}/v1/api-keys`, {
        method: 'POST',
        headers: cookie,
        body: JSON.stringify({ name: `creator-role-${Date.now()}`, scopes: ['*'] }),
      });
      expect(res.status).toBe(201);
      return (await res.json()) as { id: string; key: string };
    }

    async function isMember(userId: string): Promise<boolean> {
      const rows = await db
        .select({ userId: schema.orgMembers.userId })
        .from(schema.orgMembers)
        .where(sql`${schema.orgMembers.orgId} = ${orgA.id} AND ${schema.orgMembers.userId} = ${userId}`);
      return rows.length > 0;
    }

    it('a "*" key minted by an admin cannot perform owner-only member removal', async () => {
      const admin = await seedMember('admin');
      const target = await seedMember('member');
      const { key } = await mintKeyAs(admin.cookie);

      const res = await fetch(`${baseUrl}/v1/orgs/me/members/${target.userId}`, {
        method: 'DELETE',
        headers: authHeaders(key),
      });
      expect(res.status).toBe(403);
      expect(await isMember(target.userId)).toBe(true);

      const list = await fetch(`${baseUrl}/v1/orgs/me/members`, { headers: authHeaders(key) });
      expect(list.status).toBe(200);
    });

    it('a "*" key minted by an owner can perform owner-only member removal', async () => {
      const owner = await seedMember('owner');
      const target = await seedMember('member');
      const { key } = await mintKeyAs(owner.cookie);

      const res = await fetch(`${baseUrl}/v1/orgs/me/members/${target.userId}`, {
        method: 'DELETE',
        headers: authHeaders(key),
      });
      expect(res.status).toBe(204);
      expect(await isMember(target.userId)).toBe(false);
    });

    it('a creatorless "*" key is capped at admin and cannot perform owner-only actions', async () => {
      const target = await seedMember('member');
      const res = await fetch(`${baseUrl}/v1/orgs/me/members/${target.userId}`, {
        method: 'DELETE',
        headers: authHeaders(orgA.adminKey),
      });
      expect(res.status).toBe(403);
      expect(await isMember(target.userId)).toBe(true);
    });

    it('a key loses owner powers as soon as its creator is demoted', async () => {
      const owner = await seedMember('owner');
      const target = await seedMember('member');
      const { key } = await mintKeyAs(owner.cookie);
      await db
        .update(schema.orgMembers)
        .set({ role: 'admin' })
        .where(sql`${schema.orgMembers.orgId} = ${orgA.id} AND ${schema.orgMembers.userId} = ${owner.userId}`);

      const res = await fetch(`${baseUrl}/v1/orgs/me/members/${target.userId}`, {
        method: 'DELETE',
        headers: authHeaders(key),
      });
      expect(res.status).toBe(403);
    });

    it('removing a member revokes their admin keys, which stay dead after a re-invite', async () => {
      const admin = await seedMember('admin');
      const { id, key } = await mintKeyAs(admin.cookie);
      const before = await fetch(`${baseUrl}/v1/orgs/me/members`, { headers: authHeaders(key) });
      expect(before.status).toBe(200);

      const remove = await fetch(`${baseUrl}/v1/orgs/me/members/${admin.userId}`, {
        method: 'DELETE',
        headers: cookieHeaders(orgA.sessionToken),
      });
      expect(remove.status).toBe(204);

      const [row] = await db
        .select({ revokedAt: schema.apiKeys.revokedAt })
        .from(schema.apiKeys)
        .where(eq(schema.apiKeys.id, id));
      expect(row!.revokedAt).not.toBeNull();

      const afterRemoval = await fetch(`${baseUrl}/v1/orgs/me/members`, {
        headers: authHeaders(key),
      });
      expect(afterRemoval.status).toBe(401);

      await db
        .insert(schema.orgMembers)
        .values({ orgId: orgA.id, userId: admin.userId, role: 'admin' });
      const afterReinvite = await fetch(`${baseUrl}/v1/orgs/me/members`, {
        headers: authHeaders(key),
      });
      expect(afterReinvite.status).toBe(401);
    });

    it('demoting an admin to member revokes their admin keys', async () => {
      const admin = await seedMember('admin');
      const { id, key } = await mintKeyAs(admin.cookie);

      const demote = await fetch(`${baseUrl}/v1/orgs/me/members/${admin.userId}`, {
        method: 'PATCH',
        headers: cookieHeaders(orgA.sessionToken),
        body: JSON.stringify({ role: 'member' }),
      });
      expect(demote.status).toBe(200);

      const [row] = await db
        .select({ revokedAt: schema.apiKeys.revokedAt })
        .from(schema.apiKeys)
        .where(eq(schema.apiKeys.id, id));
      expect(row!.revokedAt).not.toBeNull();

      await db
        .update(schema.orgMembers)
        .set({ role: 'admin' })
        .where(sql`${schema.orgMembers.orgId} = ${orgA.id} AND ${schema.orgMembers.userId} = ${admin.userId}`);
      const afterPromotion = await fetch(`${baseUrl}/v1/orgs/me/members`, {
        headers: authHeaders(key),
      });
      expect(afterPromotion.status).toBe(401);
    });

    it('demoting an owner to admin keeps their admin keys', async () => {
      const owner = await seedMember('owner');
      const { id, key } = await mintKeyAs(owner.cookie);

      const demote = await fetch(`${baseUrl}/v1/orgs/me/members/${owner.userId}`, {
        method: 'PATCH',
        headers: cookieHeaders(orgA.sessionToken),
        body: JSON.stringify({ role: 'admin' }),
      });
      expect(demote.status).toBe(200);

      const [row] = await db
        .select({ revokedAt: schema.apiKeys.revokedAt })
        .from(schema.apiKeys)
        .where(eq(schema.apiKeys.id, id));
      expect(row!.revokedAt).toBeNull();
      const res = await fetch(`${baseUrl}/v1/orgs/me/members`, { headers: authHeaders(key) });
      expect(res.status).toBe(200);
    });

    it('a key stops resolving once its creator is a plain member, even if never revoked', async () => {
      const admin = await seedMember('admin');
      const { key } = await mintKeyAs(admin.cookie);
      await db
        .update(schema.orgMembers)
        .set({ role: 'member' })
        .where(sql`${schema.orgMembers.orgId} = ${orgA.id} AND ${schema.orgMembers.userId} = ${admin.userId}`);

      const members = await fetch(`${baseUrl}/v1/orgs/me/members`, { headers: authHeaders(key) });
      expect(members.status).toBe(401);
      const exported = await fetch(`${baseUrl}/v1/crm/export`, { headers: authHeaders(key) });
      expect(exported.status).toBe(401);
    });

    it('a key stops resolving once its creator is no longer a member, even if never revoked', async () => {
      const admin = await seedMember('admin');
      const { id, key } = await mintKeyAs(admin.cookie);
      await db
        .delete(schema.orgMembers)
        .where(sql`${schema.orgMembers.orgId} = ${orgA.id} AND ${schema.orgMembers.userId} = ${admin.userId}`);

      const [row] = await db
        .select({ revokedAt: schema.apiKeys.revokedAt })
        .from(schema.apiKeys)
        .where(eq(schema.apiKeys.id, id));
      expect(row!.revokedAt).toBeNull();

      const res = await fetch(`${baseUrl}/v1/orgs/me/members`, { headers: authHeaders(key) });
      expect(res.status).toBe(401);
    });

    it('account deletion revokes the admin keys the user created before running the deployment hook', async () => {
      const admin = await seedMember('admin');
      const { id } = await mintKeyAs(admin.cookie);
      const seen: string[] = [];
      await revokeKeysThen(db, async (user) => {
        const [row] = await db
          .select({ revokedAt: schema.apiKeys.revokedAt })
          .from(schema.apiKeys)
          .where(eq(schema.apiKeys.id, id));
        seen.push(row!.revokedAt ? `revoked:${user.id}` : 'live');
      })({ id: admin.userId, email: 'placeholder@example.com' });
      expect(seen).toEqual([`revoked:${admin.userId}`]);
    });

    it('widget keys keep working after the member who created them is removed', async () => {
      const admin = await seedMember('admin');
      const [channel] = await db
        .insert(schema.convChannels)
        .values({ orgId: orgA.id, type: 'chat', vendor: 'munin', name: 'creator-removed-channel' })
        .returning({ id: schema.convChannels.id });
      const widgetKey = buildApiKey('widget');
      await db.insert(schema.apiKeys).values({
        channelId: channel!.id,
        orgId: orgA.id,
        type: 'widget',
        name: 'creator-removed-widget',
        keyHash: hashSecret(widgetKey),
        keyPrefix: keyPrefix(widgetKey),
        scopes: ['conv:widget:write'],
        createdByUserId: admin.userId,
      });
      const remove = await fetch(`${baseUrl}/v1/orgs/me/members/${admin.userId}`, {
        method: 'DELETE',
        headers: cookieHeaders(orgA.sessionToken),
      });
      expect(remove.status).toBe(204);

      const res = await fetch(`${baseUrl}/v1/api-keys`, { headers: authHeaders(widgetKey) });
      expect(res.status).toBe(403);
    });
  });


  describe('/v1/me/memberships', () => {
    it('user session can list its memberships', async () => {
      const res = await fetch(`${baseUrl}/v1/me/memberships`, {
        headers: cookieHeaders(orgA.sessionToken),
      });
      expect(res.status).toBe(200);
      const items = (await res.json()) as Array<{ orgId: string }>;
      expect(items.find((m) => m.orgId === orgA.id)).toBeTruthy();
    });

    it('reports no logoUrl for an org without a logo', async () => {
      const res = await fetch(`${baseUrl}/v1/me/memberships`, {
        headers: cookieHeaders(orgA.sessionToken),
      });
      const items = (await res.json()) as Array<{ orgId: string; logoUrl: string | null }>;
      expect(items.find((m) => m.orgId === orgA.id)?.logoUrl).toBeNull();
    });

    it('returns a versioned public logoUrl once the org has a logo', async () => {
      const updatedAt = new Date('2026-09-30T12:00:00Z');
      await db
        .update(schema.orgs)
        .set({
          logoStorageKey: `orgs/${orgA.id}/logo/test.png`,
          logoMime: 'image/png',
          logoUpdatedAt: updatedAt,
        })
        .where(eq(schema.orgs.id, orgA.id));
      try {
        const res = await fetch(`${baseUrl}/v1/me/memberships`, {
          headers: cookieHeaders(orgA.sessionToken),
        });
        const items = (await res.json()) as Array<{ orgId: string; logoUrl: string | null }>;
        expect(items.find((m) => m.orgId === orgA.id)?.logoUrl).toMatch(
          new RegExp(`/v1/public/orgs/${orgA.id}/logo\\?v=${updatedAt.getTime()}$`),
        );
      } finally {
        await db
          .update(schema.orgs)
          .set({ logoStorageKey: null, logoMime: null, logoUpdatedAt: null })
          .where(eq(schema.orgs.id, orgA.id));
      }
    });

    it('admin API key cannot list memberships (user session required)', async () => {
      const res = await fetch(`${baseUrl}/v1/me/memberships`, {
        headers: authHeaders(orgA.adminKey),
      });
      expect(res.status).toBe(403);
    });
  });


  describe('settings endpoints role gating (user session)', () => {
    let memberCookie: Record<string, string>;
    let adminCookie: Record<string, string>;

    beforeAll(async () => {
      const memberSlug = `cp-a-member-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
      const adminSlug = `cp-a-admin-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
      const [member] = await db
        .insert(schema.users)
        .values({ email: `${memberSlug}@example.com`, name: 'Member User' })
        .returning();
      const [admin] = await db
        .insert(schema.users)
        .values({ email: `${adminSlug}@example.com`, name: 'Admin User' })
        .returning();
      await db
        .insert(schema.orgMembers)
        .values({ orgId: orgA.id, userId: member!.id, role: 'member' });
      await db
        .insert(schema.orgMembers)
        .values({ orgId: orgA.id, userId: admin!.id, role: 'admin' });

      const memberToken = randomToken(32);
      const adminToken = randomToken(32);
      await db.insert(schema.sessions).values([
        {
          userId: member!.id,
          token: memberToken,
          expiresAt: new Date(Date.now() + 60 * 60 * 1000),
        },
        {
          userId: admin!.id,
          token: adminToken,
          expiresAt: new Date(Date.now() + 60 * 60 * 1000),
        },
      ]);
      memberCookie = cookieHeaders(memberToken);
      adminCookie = cookieHeaders(adminToken);
    });

    const READ_ENDPOINTS = [
      ['/v1/api-keys', 'GET'],
      ['/v1/audit-logs', 'GET'],
      ['/v1/usage', 'GET'],
      ['/v1/end-users', 'GET'],
      ['/v1/tokens', 'GET'],
      ['/v1/orgs/me/members', 'GET'],
      ['/v1/orgs/me/invitations', 'GET'],
    ] as const;

    for (const [path] of READ_ENDPOINTS) {
      it(`member role is forbidden from GET ${path}`, async () => {
        const res = await fetch(`${baseUrl}${path}`, { headers: memberCookie });
        expect(res.status).toBe(403);
      });

      it(`admin role can GET ${path}`, async () => {
        const res = await fetch(`${baseUrl}${path}`, { headers: adminCookie });
        expect(res.status).toBe(200);
      });
    }

    it('member cannot create API keys (403)', async () => {
      const res = await fetch(`${baseUrl}/v1/api-keys`, {
        method: 'POST',
        headers: memberCookie,
        body: JSON.stringify({ name: 'member-attempt', scopes: [] }),
      });
      expect(res.status).toBe(403);
    });

    it('admin can create API keys (201)', async () => {
      const res = await fetch(`${baseUrl}/v1/api-keys`, {
        method: 'POST',
        headers: adminCookie,
        body: JSON.stringify({ name: `admin-${Date.now()}`, scopes: [] }),
      });
      expect(res.status).toBe(201);
    });

    it('admin cannot invite members (owner-only) — 403', async () => {
      const res = await fetch(`${baseUrl}/v1/orgs/me/invitations`, {
        method: 'POST',
        headers: adminCookie,
        body: JSON.stringify({ email: `admin-cannot-invite-${Date.now()}@example.com` }),
      });
      expect(res.status).toBe(403);
    });

    it('admin cannot change another member\'s role (owner-only) — 403', async () => {
      const res = await fetch(`${baseUrl}/v1/orgs/me/members/${orgA.userId}`, {
        method: 'PATCH',
        headers: adminCookie,
        body: JSON.stringify({ role: 'member' }),
      });
      expect(res.status).toBe(403);
    });

    const WEBHOOK_MEMBER_DENIED = [
      ['GET', '/v1/webhooks', undefined],
      ['POST', '/v1/webhooks', { url: 'https://hook.example/x', events: [] }],
    ] as const;
    for (const [method, path, body] of WEBHOOK_MEMBER_DENIED) {
      it(`member cannot ${method} ${path} (403)`, async () => {
        const res = await fetch(`${baseUrl}${path}`, {
          method,
          headers: memberCookie,
          body: body ? JSON.stringify(body) : undefined,
        });
        expect(res.status).toBe(403);
      });
    }

    it('admin can list /v1/webhooks (200)', async () => {
      const res = await fetch(`${baseUrl}/v1/webhooks`, { headers: adminCookie });
      expect(res.status).toBe(200);
    });

    it('member cannot PATCH /v1/orgs/me (403)', async () => {
      const res = await fetch(`${baseUrl}/v1/orgs/me`, {
        method: 'PATCH',
        headers: memberCookie,
        body: JSON.stringify({ name: 'member-rename' }),
      });
      expect(res.status).toBe(403);
    });

    it('member cannot PATCH /v1/assistants/me (403)', async () => {
      const res = await fetch(`${baseUrl}/v1/assistants/me`, {
        method: 'PATCH',
        headers: memberCookie,
        body: JSON.stringify({ name: 'Hacky Hal' }),
      });
      expect(res.status).toBe(403);
    });

    const CONV_CHANNEL_MEMBER_DENIED = [
      ['POST', '/v1/conversations/channels/widget', { name: 'w' }],
      ['POST', '/v1/conversations/channels/widget/c_x/rotate-key', undefined],
      ['POST', '/v1/conversations/channels/widget/c_x/rotate-identity-secret', undefined],
    ] as const;
    for (const [method, path, body] of CONV_CHANNEL_MEMBER_DENIED) {
      it(`member cannot ${method} ${path} (403)`, async () => {
        const res = await fetch(`${baseUrl}${path}`, {
          method,
          headers: memberCookie,
          body: body ? JSON.stringify(body) : undefined,
        });
        expect(res.status).toBe(403);
      });
    }
  });


  describe('GET /v1/realtime (websocket)', () => {
    function wsUrl(): string {
      return baseUrl.replace(/^http/, 'ws') + '/v1/realtime';
    }

    function awaitOpen(ws: WebSocket): Promise<{ subprotocol: string }> {
      return new Promise((resolve, reject) => {
        const onError = (err: Error): void => {
          ws.removeAllListeners();
          reject(err);
        };
        ws.once('open', () => {
          ws.removeListener('error', onError);
          resolve({ subprotocol: ws.protocol });
        });
        ws.once('error', onError);
        ws.once('unexpected-response', (_req, res) => {
          ws.removeAllListeners();
          reject(new Error(`unexpected ${res.statusCode}`));
        });
      });
    }

    it('accepts the admin API key via Authorization header (existing path)', async () => {
      const ws = new WebSocket(wsUrl(), {
        headers: { authorization: `Bearer ${orgA.adminKey}` },
      });
      const result = await awaitOpen(ws);
      expect(result.subprotocol).toBe('');
      ws.close();
    });

    it('accepts the admin API key via Sec-WebSocket-Protocol (browser path)', async () => {
      const ws = new WebSocket(wsUrl(), ['bearer', orgA.adminKey]);
      const result = await awaitOpen(ws);
      expect(result.subprotocol).toBe('bearer');
      ws.close();
    });

    it('rejects bogus subprotocol token with 401', async () => {
      const ws = new WebSocket(wsUrl(), ['bearer', 'mn_admin_obviouslyfake']);
      await expect(awaitOpen(ws)).rejects.toThrow(/401/);
    });

    it('rejects upgrade with no credentials (401)', async () => {
      const ws = new WebSocket(wsUrl());
      await expect(awaitOpen(ws)).rejects.toThrow(/401/);
    });
  });


  describe('GET /v1/cms/:orgSlug/...', () => {
    it('returns 404 for unknown org id', async () => {
      const res = await fetch(`${baseUrl}/v1/cms/org_no_such/collections`);
      expect(res.status).toBe(404);
    });

    it('returns the org\'s collections without auth (public delivery)', async () => {
      const res = await fetch(`${baseUrl}/v1/cms/${orgA.id}/collections`);
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(Array.isArray(body)).toBe(true);
    });
  });

  describe('channel with an unparseable stored config', () => {
    it('answers 500 with a translatable code, not a bare Internal server error', async () => {
      const [broken] = await db
        .insert(schema.convChannels)
        .values({
          orgId: orgA.id,
          type: 'email',
          vendor: 'smtp',
          name: 'cp-broken-config',
          config: { addressing: { fromAddress: 'broken@example.test' } },
        })
        .returning();

      const res = await fetch(`${baseUrl}/v1/conversations/channels/email/${broken!.id}/test`, {
        method: 'POST',
        headers: authHeaders(orgA.adminKey),
      });

      expect(res.status).toBe(500);
      const body = (await res.json()) as {
        code: string;
        message: string;
        fieldErrors: Array<{ field: string; message: string }>;
      };
      expect(body.code).toBe('conv_channel_config_invalid');
      expect(body.fieldErrors).toEqual([
        expect.objectContaining({ field: 'outbound' }),
      ]);
      expect(body.message).toContain('conv_channel_config_invalid:');
    });
  });

  describe('a member session reaches the inbox and nothing else', () => {
    let memberCookie: Record<string, string>;

    beforeAll(async () => {
      const label = `cp-member-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
      const [user] = await db
        .insert(schema.users)
        .values({ email: `${label}@example.com`, name: 'Member User' })
        .returning();
      await db
        .insert(schema.orgMembers)
        .values({ orgId: orgA.id, userId: user!.id, role: 'member', isDefault: true });
      const token = randomToken(32);
      await db.insert(schema.sessions).values({
        userId: user!.id,
        token,
        expiresAt: new Date(Date.now() + 60 * 60 * 1000),
      });
      memberCookie = cookieHeaders(token);
    });

    const denied = [
      '/v1/crm/export',
      '/v1/kb/export',
      '/v1/conv/export',
      '/v1/outreach/export',
      '/v1/cms/transfer/export',
      '/v1/kb/curation/candidates',
      '/v1/kb/spaces/summary',
      '/v1/kb/documents',
      '/v1/cms/collections',
      '/v1/cms/entries',
      '/v1/cms/assets',
      '/v1/crm/merge-proposals',
      '/v1/crm/contacts',
      '/v1/crm/contacts/cct_missing',
      '/v1/crm/contacts/cct_missing/timeline',
      '/v1/crm/contacts/cct_missing/records',
      '/v1/outreach/proposals',
      '/v1/curator/jobs',
      '/v1/inbox',
      '/v1/overview/backlog',
      '/v1/orgs/me',
      '/v1/orgs/me/roster',
      '/v1/activity',
      '/v1/skills',
    ];

    it.each(denied)('answers 403 with a translatable code on %s', async (path) => {
      const res = await fetch(`${baseUrl}${path}`, { headers: memberCookie });
      expect(res.status).toBe(403);
      const body = (await res.json()) as { code?: string };
      expect(body.code).toBe('member_forbidden');
    });

    it.each(['/v1/conversations/queue', '/v1/me/memberships', '/v1/overview/setup'])(
      'still serves %s',
      async (path) => {
        const res = await fetch(`${baseUrl}${path}`, { headers: memberCookie });
        expect(res.status).toBe(200);
      },
    );

    it('leaves the bulk export open to an owner session', async () => {
      const res = await fetch(`${baseUrl}/v1/crm/export`, {
        headers: cookieHeaders(orgA.sessionToken),
      });
      expect(res.status).toBe(200);
    });

    it('leaves an unrestricted admin key untouched', async () => {
      const res = await fetch(`${baseUrl}/v1/crm/export`, { headers: authHeaders(orgA.adminKey) });
      expect(res.status).toBe(200);
    });
  });
});
