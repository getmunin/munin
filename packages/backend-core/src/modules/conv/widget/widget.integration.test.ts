import 'reflect-metadata';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import type { AddressInfo } from 'node:net';
import { mkdtempSync, writeFileSync, rmSync, unlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import {
  ActorIdentity,
  buildApiKey,
  hashSecret,
  keyPrefix,
  signHmac,
  widgetIdentityHashPayload,
  withContext,
} from '@getmunin/core';
import { randomUUID } from 'node:crypto';
import { ConvService } from '../conv.service.ts';
import { createDb, runMigrations, schema } from '@getmunin/db';
import { sql, eq, and, desc } from 'drizzle-orm';
import { AppModule } from '../../../app.module.ts';
import { createApp } from '../../../bootstrap-app.ts';

const TEST_URL = process.env.TEST_DATABASE_URL;
const skipReason = TEST_URL
  ? null
  : 'Set TEST_DATABASE_URL to a Postgres URL to run widget integration tests.';

(skipReason ? describe.skip : describe)('Chat-widget channel integration', () => {
  let app: INestApplication;
  let baseUrl: string;
  let db: ReturnType<typeof createDb>;
  let orgId: string;
  let adminKey: string;
  let widgetKey: string;
  let channelId: string;
  let identityVerificationSecret: string;
  let widgetAssetDir: string;
  const FIXTURE_SHA = 'abcdef012345';
  const FIXTURE_BUNDLE = `widget.${FIXTURE_SHA}.js`;
  const FIXTURE_BUNDLE_BODY = '/* munin widget test fixture */ console.log("fixture");';

  beforeAll(async () => {
    process.env.MUNIN_AUTH_SECRET ??= 'test-secret-do-not-use-in-prod-it-must-be-32-chars';
    process.env.MUNIN_KEY_PEPPER ??= 'test-pepper';
    process.env.MUNIN_EMBEDDING_PROVIDER = 'stub';
    process.env.MUNIN_MAIL_PROVIDER = 'stub';
    process.env.MUNIN_STORAGE_PROVIDER = 'local';
    process.env.MUNIN_STORAGE_LOCAL_PATH = '/tmp/munin-widget-test';
    process.env.MUNIN_STORAGE_LOCAL_BASE_URL = 'http://127.0.0.1:0/static/assets';
    process.env.MUNIN_WEBHOOK_WORKER_DISABLED = '1';
    process.env.MUNIN_CMS_SCHEDULE_WORKER_DISABLED = '1';

    await runMigrations(TEST_URL!);
    const appUrl = TEST_URL!.replace(/(postgres(?:ql)?:\/\/)[^:@]+:[^@]+@/, '$1munin_app:munin_app@');
    process.env.DATABASE_URL = appUrl;

    db = createDb(TEST_URL!, { serviceRole: true });
    await db.execute(sql`SELECT set_config('app.bypass_rls', 'on', false)`);

    const [org] = await db
      .insert(schema.orgs)
      .values({ name: 'Widget IT Org' })
      .returning();
    orgId = org!.id;

    adminKey = buildApiKey('admin');
    await db.insert(schema.apiKeys).values({
      orgId,
      type: 'admin',
      name: 'widget-it-admin',
      keyHash: hashSecret(adminKey),
      keyPrefix: keyPrefix(adminKey),
      scopes: ['*'],
    });

    widgetAssetDir = mkdtempSync(join(tmpdir(), 'munin-widget-asset-'));
    writeFileSync(join(widgetAssetDir, FIXTURE_BUNDLE), FIXTURE_BUNDLE_BODY);
    writeFileSync(
      join(widgetAssetDir, `${FIXTURE_BUNDLE}.map`),
      JSON.stringify({ version: 3, sources: ['fixture.ts'] }),
    );
    writeFileSync(
      join(widgetAssetDir, 'manifest.json'),
      JSON.stringify({ current: FIXTURE_BUNDLE, sha: FIXTURE_SHA, builtAt: new Date().toISOString() }),
    );

    app = await createApp(AppModule, { logger: false, widgetAssetDir });
    await app.listen(0, '127.0.0.1');
    const server = app.getHttpServer() as { address(): AddressInfo | string | null };
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('expected AddressInfo');
    baseUrl = `http://127.0.0.1:${address.port}`;

    const created = await withClient(adminKey, async (c) => {
      return parseToolResult<{
        id: string;
        widgetKey: string;
        identityVerificationSecret: string;
        config: { hasIdentityVerificationSecret: boolean; requireVerifiedIdentity: boolean };
      }>(
        await c.callTool({
          name: 'conv_create_widget_channel',
          arguments: {
            defaultAgentMode: 'auto',
            name: 'storefront-bot',
            originAllowlist: ['https://customer.example'],
          },
        }),
      );
    });
    channelId = created.id;
    widgetKey = created.widgetKey;
    identityVerificationSecret = created.identityVerificationSecret;
  });

  afterAll(async () => {
    if (app) await app.close();
    if (db) {
      await db.execute(sql`SELECT set_config('app.bypass_rls', 'on', false)`);
      await db.delete(schema.orgs).where(sql`id = ${orgId}`);
    }
    if (widgetAssetDir) {
      rmSync(widgetAssetDir, { recursive: true, force: true });
    }
  });

  async function withClient<T>(token: string, fn: (c: Client) => Promise<T>): Promise<T> {
    const transport = new StreamableHTTPClientTransport(new URL(`${baseUrl}/mcp`), {
      requestInit: { headers: { Authorization: `Bearer ${token}` } },
    });
    const c = new Client({ name: 'munin-widget-it', version: '0.0.0' });
    await c.connect(transport);
    try {
      return await fn(c);
    } finally {
      await transport.close();
      await c.close();
    }
  }

  async function call(
    method: 'POST' | 'GET' | 'PATCH',
    path: string,
    token: string | null,
    body?: unknown,
    extraHeaders: Record<string, string> = {},
  ): Promise<{ status: number; json: unknown }> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Origin: 'https://customer.example',
      ...extraHeaders,
    };
    if (headers.Origin === '') delete headers.Origin;
    if (token) headers.Authorization = `Bearer ${token}`;
    let finalPath = path;
    if (method === 'GET') {
      const url = new URL(path, baseUrl);
      const sessionHeaderMap: Record<string, string> = {
        sessionId: 'x-munin-session-id',
        sessionIds: 'x-munin-session-ids',
        verifiedExternalId: 'x-munin-verified-external-id',
        userHash: 'x-munin-user-hash',
        verifiedEmail: 'x-munin-verified-email',
      };
      for (const [param, header] of Object.entries(sessionHeaderMap)) {
        const value = url.searchParams.get(param);
        if (value !== null && headers[header] === undefined) {
          headers[header] = value;
          url.searchParams.delete(param);
        }
      }
      finalPath = url.pathname + url.search;
    }
    const res = await fetch(`${baseUrl}${finalPath}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await res.text();
    let json: unknown = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      json = text;
    }
    return { status: res.status, json };
  }

  async function insertAgentMessage(
    conversationId: string,
    body: string,
    sessionId?: string,
    providerMessageId?: string,
    extra: Partial<typeof schema.convMessages.$inferInsert> = {},
  ): Promise<string> {
    await db.execute(sql`SELECT set_config('app.bypass_rls', 'on', false)`);
    const meta: Record<string, unknown> = {};
    if (sessionId) meta.sessionId = sessionId;
    if (providerMessageId) meta.providerMessageId = providerMessageId;
    const [row] = await db
      .insert(schema.convMessages)
      .values({
        orgId,
        conversationId,
        authorType: 'agent',
        authorId: 'widget-agent',
        body,
        internal: false,
        metadata: meta,
        ...extra,
      })
      .returning({ id: schema.convMessages.id });
    return row!.id;
  }

  it('mints a widget key bound to a chat channel', async () => {
    expect(widgetKey).toMatch(/^mn_widget_/);
    await waitFor(async () => {
      await db.execute(sql`SELECT set_config('app.bypass_rls', 'on', false)`);
      const rows = await db
        .select()
        .from(schema.apiKeys)
        .where(and(eq(schema.apiKeys.channelId, channelId), eq(schema.apiKeys.type, 'widget')));
      return rows.length === 1;
    });
    await db.execute(sql`SELECT set_config('app.bypass_rls', 'on', false)`);
    const rows = await db
      .select()
      .from(schema.apiKeys)
      .where(and(eq(schema.apiKeys.channelId, channelId), eq(schema.apiKeys.type, 'widget')));
    expect(rows).toHaveLength(1);
    expect(rows[0]!.scopes).toContain('conv:widget:write');
  });

  it('ingests a transcript and creates a conversation + contact + messages', async () => {
    const sessionId = 'vis_happy_path';
    const res = await call('POST', '/v1/widget/messages', widgetKey, {
      channelId,
      sessionId,
      visitor: { name: 'Vita', email: 'vita@example.com' },
      messages: [
        { role: 'end_user', body: 'Where is my order?', providerMessageId: 'evt_1' },
      ],
    });
    expect(res.status).toBe(201);
    const out = res.json as { conversationId: string; inserted: number; skipped: number };
    expect(out.inserted).toBe(1);
    expect(out.skipped).toBe(0);

    await insertAgentMessage(out.conversationId, 'Let me check…', sessionId, 'evt_2');

    await waitFor(async () => {
      await db.execute(sql`SELECT set_config('app.bypass_rls', 'on', false)`);
      const rows = await db
        .select()
        .from(schema.convMessages)
        .where(eq(schema.convMessages.conversationId, out.conversationId));
      return rows.length === 2;
    });
    await db.execute(sql`SELECT set_config('app.bypass_rls', 'on', false)`);
    const messages = await db
      .select()
      .from(schema.convMessages)
      .where(eq(schema.convMessages.conversationId, out.conversationId));
    expect(messages).toHaveLength(2);
    expect(messages.map((m) => m.authorType).sort()).toEqual(['agent', 'end_user']);
    const first = messages.find((m) => m.authorType === 'end_user')!;
    expect((first.metadata).sessionId).toBe(sessionId);
    expect((first.metadata).providerMessageId).toBe('evt_1');

    const endUsers = await db
      .select({ email: schema.endUsers.email, metadata: schema.endUsers.metadata })
      .from(schema.endUsers)
      .where(
        and(eq(schema.endUsers.orgId, orgId), eq(schema.endUsers.externalId, `anon:${sessionId}`)),
      );
    expect(endUsers[0]?.email).toBe('vita@example.com');
    expect(endUsers[0]?.metadata).toMatchObject({ anonymous: true, emailSource: 'visitor' });
  });

  it('persists locale into end_users.metadata on first ingest', async () => {
    const sessionId = 'vis_locale_nb';
    const res = await call('POST', '/v1/widget/messages', widgetKey, {
      channelId,
      sessionId,
      locale: 'nb',
      messages: [{ role: 'end_user', body: 'Hei!', providerMessageId: 'loc_1' }],
    });
    expect(res.status).toBe(201);

    await db.execute(sql`SELECT set_config('app.bypass_rls', 'on', false)`);
    const rows = await db
      .select({ metadata: schema.endUsers.metadata })
      .from(schema.endUsers)
      .where(
        and(
          eq(schema.endUsers.orgId, orgId),
          eq(schema.endUsers.externalId, `anon:${sessionId}`),
        ),
      );
    expect(rows).toHaveLength(1);
    expect((rows[0]!.metadata as { locale?: string }).locale).toBe('nb');
  });

  it('updates end_users.metadata.locale on subsequent ingest when locale changes', async () => {
    const sessionId = 'vis_locale_update';
    await call('POST', '/v1/widget/messages', widgetKey, {
      channelId,
      sessionId,
      locale: 'en',
      messages: [{ role: 'end_user', body: 'Hi', providerMessageId: 'upd_1' }],
    });
    await call('POST', '/v1/widget/messages', widgetKey, {
      channelId,
      sessionId,
      locale: 'nb',
      messages: [{ role: 'end_user', body: 'Hei', providerMessageId: 'upd_2' }],
    });

    await db.execute(sql`SELECT set_config('app.bypass_rls', 'on', false)`);
    const rows = await db
      .select({ metadata: schema.endUsers.metadata })
      .from(schema.endUsers)
      .where(
        and(
          eq(schema.endUsers.orgId, orgId),
          eq(schema.endUsers.externalId, `anon:${sessionId}`),
        ),
      );
    expect(rows).toHaveLength(1);
    const meta = rows[0]!.metadata as { locale?: string; sessionId?: string };
    expect(meta.locale).toBe('nb');
    expect(meta.sessionId).toBe(sessionId);
  });

  it('omits locale from end_users.metadata when not supplied', async () => {
    const sessionId = 'vis_no_locale';
    const res = await call('POST', '/v1/widget/messages', widgetKey, {
      channelId,
      sessionId,
      messages: [{ role: 'end_user', body: 'Hi!', providerMessageId: 'nol_1' }],
    });
    expect(res.status).toBe(201);

    await db.execute(sql`SELECT set_config('app.bypass_rls', 'on', false)`);
    const rows = await db
      .select({ metadata: schema.endUsers.metadata })
      .from(schema.endUsers)
      .where(
        and(
          eq(schema.endUsers.orgId, orgId),
          eq(schema.endUsers.externalId, `anon:${sessionId}`),
        ),
      );
    expect(rows).toHaveLength(1);
    expect((rows[0]!.metadata).locale).toBeUndefined();
  });

  it('exposes message components to the widget and nothing else from metadata', async () => {
    const sessionId = 'vis_components';
    const res = await call('POST', '/v1/widget/messages', widgetKey, {
      channelId,
      sessionId,
      messages: [{ role: 'end_user', body: 'Rain jacket under 2000 kr?', providerMessageId: 'cmp_1' }],
    });
    expect(res.status).toBe(201);
    const { conversationId } = res.json as { conversationId: string };

    const components = [
      {
        type: 'product_list',
        source: { connectionId: 'conn_1', vendor: 'shopify', label: 'Nordic Supply' },
        items: [
          {
            productRef: 'p1',
            title: 'Fjell Shell 3L',
            imageUrl: 'https://cdn.shopify.com/fjell.jpg',
            url: 'https://nordicsupply.test/p/fjell',
            currency: 'NOK',
            priceMin: '1890',
            priceMax: '1890',
          },
        ],
      },
    ];
    await insertAgentMessage(conversationId, 'Three in that range:', sessionId, 'cmp_2', {
      metadata: { sessionId, providerMessageId: 'cmp_2', components, runnerHolderId: 'secret-holder' },
    });

    const listed = await call('GET', `/v1/widget/messages?${qs({ channelId, sessionId })}`, widgetKey);
    expect(listed.status).toBe(200);
    const messages = (listed.json as { messages: Array<Record<string, unknown>> }).messages;
    const agentMessage = messages.find((m) => m.role === 'agent')!;
    expect(agentMessage.components).toEqual(components);
    expect(Object.keys(agentMessage)).not.toContain('metadata');
    expect(JSON.stringify(listed.json)).not.toContain('secret-holder');

    const endUserMessage = messages.find((m) => m.role === 'end_user')!;
    expect(endUserMessage.components).toBeUndefined();
  });

  it('omits malformed components rather than shipping them to the widget', async () => {
    const sessionId = 'vis_components_bad';
    const res = await call('POST', '/v1/widget/messages', widgetKey, {
      channelId,
      sessionId,
      messages: [{ role: 'end_user', body: 'hi', providerMessageId: 'cmpbad_1' }],
    });
    const { conversationId } = res.json as { conversationId: string };

    await insertAgentMessage(conversationId, 'here you go', sessionId, 'cmpbad_2', {
      metadata: {
        components: [
          {
            type: 'product_list',
            source: { connectionId: 'conn_1', vendor: 'shopify', label: 'Nordic Supply' },
            items: [
              {
                productRef: 'p1',
                title: 'Sketchy',
                imageUrl: 'http://insecure.test/a.jpg',
                url: null,
                currency: 'NOK',
                priceMin: '10',
                priceMax: '10',
              },
            ],
          },
        ],
      },
    });

    const listed = await call('GET', `/v1/widget/messages?${qs({ channelId, sessionId })}`, widgetKey);
    const messages = (listed.json as { messages: Array<Record<string, unknown>> }).messages;
    expect(messages.find((m) => m.role === 'agent')!.components).toBeUndefined();
  });

  it('is idempotent on providerMessageId', async () => {
    const sessionId = 'vis_idempotent';
    const body = {
      channelId,
      sessionId,
      messages: [{ role: 'end_user', body: 'first', providerMessageId: 'idem_1' }],
    };
    const first = await call('POST', '/v1/widget/messages', widgetKey, body);
    expect(first.status).toBe(201);
    expect((first.json as { inserted: number }).inserted).toBe(1);

    const second = await call('POST', '/v1/widget/messages', widgetKey, body);
    expect(second.status).toBe(201);
    expect((second.json as { inserted: number; skipped: number }).inserted).toBe(0);
    expect((second.json as { skipped: number }).skipped).toBe(1);
  });

  it('separates conversations across sessionIds on the same channel', async () => {
    const a = await call('POST', '/v1/widget/messages', widgetKey, {
      channelId,
      sessionId: 'vis_multi_a',
      messages: [{ role: 'end_user', body: 'session A' }],
    });
    const b = await call('POST', '/v1/widget/messages', widgetKey, {
      channelId,
      sessionId: 'vis_multi_b',
      messages: [{ role: 'end_user', body: 'session B' }],
    });
    expect(a.status).toBe(201);
    expect(b.status).toBe(201);
    const aId = (a.json as { conversationId: string }).conversationId;
    const bId = (b.json as { conversationId: string }).conversationId;
    expect(aId).not.toEqual(bId);
  });

  it('rejects a body whose channelId does not match the bound key', async () => {
    const res = await call('POST', '/v1/widget/messages', widgetKey, {
      channelId: 'cch_nonexistent',
      sessionId: 'vis_mismatch',
      messages: [{ role: 'end_user', body: 'should be rejected' }],
    });
    expect(res.status).toBe(403);
  });

  it('rejects an admin key with no channel binding', async () => {
    const res = await call('POST', '/v1/widget/messages', adminKey, {
      channelId,
      sessionId: 'vis_admin_attempt',
      messages: [{ role: 'end_user', body: 'admin should not ingest' }],
    });
    expect(res.status).toBe(403);
  });

  it('rejects unauthenticated requests', async () => {
    const res = await call('POST', '/v1/widget/messages', null, {
      channelId,
      sessionId: 'vis_no_auth',
      messages: [{ role: 'end_user', body: 'no key' }],
    });
    expect(res.status).toBe(401);
  });

  it('rotates the widget key', async () => {
    const oldKey = widgetKey;
    const rotated = await withClient(adminKey, async (c) => {
      return parseToolResult<{ widgetKey: string }>(
        await c.callTool({
          name: 'conv_rotate_widget_key',
          arguments: { channelId },
        }),
      );
    });
    expect(rotated.widgetKey).toMatch(/^mn_widget_/);
    expect(rotated.widgetKey).not.toEqual(oldKey);

    let staleStatus = 0;
    await waitFor(async () => {
      const r = await call('POST', '/v1/widget/messages', oldKey, {
        channelId,
        sessionId: 'vis_post_rotation',
        messages: [{ role: 'end_user', body: 'old key should fail' }],
      });
      staleStatus = r.status;
      return r.status === 401;
    });
    expect(staleStatus).toBe(401);

    const fresh = await call('POST', '/v1/widget/messages', rotated.widgetKey, {
      channelId,
      sessionId: 'vis_post_rotation',
      messages: [{ role: 'end_user', body: 'new key should pass' }],
    });
    expect(fresh.status).toBe(201);
    widgetKey = rotated.widgetKey;
  });

  it('returns an identity-verification secret on create and never re-surfaces it', async () => {
    expect(identityVerificationSecret).toBeTruthy();
    expect(identityVerificationSecret.length).toBeGreaterThanOrEqual(32);

    await waitFor(async () => {
      await db.execute(sql`SELECT set_config('app.bypass_rls', 'on', false)`);
      const rows = await db
        .select({ config: schema.convChannels.config })
        .from(schema.convChannels)
        .where(eq(schema.convChannels.id, channelId));
      const c = rows[0]!.config as {
        identityVerificationSecret?: string;
        requireVerifiedIdentity?: boolean;
      };
      return (
        c.identityVerificationSecret === identityVerificationSecret &&
        c.requireVerifiedIdentity === false
      );
    });

    const updated = await withClient(adminKey, async (c) => {
      return parseToolResult<{
        config: Record<string, unknown> & { hasIdentityVerificationSecret: boolean };
      }>(
        await c.callTool({
          name: 'conv_update_widget_channel',
          arguments: { channelId, originAllowlist: ['https://customer.example/v2'] },
        }),
      );
    });
    expect(updated.config.hasIdentityVerificationSecret).toBe(true);
    expect(updated.config).not.toHaveProperty('identityVerificationSecret');
  });

  it('toggles requireVerifiedIdentity via update', async () => {
    const enabled = await withClient(adminKey, async (c) => {
      return parseToolResult<{ config: { requireVerifiedIdentity: boolean } }>(
        await c.callTool({
          name: 'conv_update_widget_channel',
          arguments: { channelId, requireVerifiedIdentity: true },
        }),
      );
    });
    expect(enabled.config.requireVerifiedIdentity).toBe(true);

    const disabled = await withClient(adminKey, async (c) => {
      return parseToolResult<{ config: { requireVerifiedIdentity: boolean } }>(
        await c.callTool({
          name: 'conv_update_widget_channel',
          arguments: { channelId, requireVerifiedIdentity: false },
        }),
      );
    });
    expect(disabled.config.requireVerifiedIdentity).toBe(false);
  });

  it('renames a widget channel via update without touching its key or identity secret', async () => {
    const renamed = await withClient(adminKey, async (c) => {
      return parseToolResult<{
        name: string;
        config: { hasIdentityVerificationSecret: boolean };
      }>(
        await c.callTool({
          name: 'conv_update_widget_channel',
          arguments: { channelId, name: 'renamed-widget (new)' },
        }),
      );
    });
    expect(renamed.name).toBe('renamed-widget (new)');
    expect(renamed.config.hasIdentityVerificationSecret).toBe(true);
  });

  it('refuses to create a widget until someone has chosen how the agent replies', async () => {
    const result = await withClient(adminKey, (c) =>
      c.callTool({
        name: 'conv_create_widget_channel',
        arguments: { name: 'undecided-widget', originAllowlist: ['https://customer.example'] },
      }),
    );
    expect((result as { isError?: boolean }).isError).toBe(true);
    expect(JSON.stringify(result)).toContain('defaultAgentMode');
  });

  it('opens new widget conversations in the reply mode the channel was given', async () => {
    const drafted = await withClient(adminKey, async (c) =>
      parseToolResult<{ defaultAgentMode: string }>(
        await c.callTool({
          name: 'conv_update_widget_channel',
          arguments: { channelId, defaultAgentMode: 'draft_only' },
        }),
      ),
    );
    expect(drafted.defaultAgentMode).toBe('draft_only');

    try {
      const res = await call('POST', '/v1/widget/messages', widgetKey, {
        channelId,
        sessionId: 'vis_draft_mode',
        messages: [
          { role: 'end_user', body: 'Do you deliver on Sundays?', providerMessageId: 'evt_dm1' },
        ],
      });
      expect(res.status).toBe(201);
      const { conversationId } = res.json as { conversationId: string };

      await db.execute(sql`SELECT set_config('app.bypass_rls', 'on', false)`);
      const [conv] = await db
        .select({ agentMode: schema.convConversations.agentMode })
        .from(schema.convConversations)
        .where(eq(schema.convConversations.id, conversationId));
      expect(conv!.agentMode).toBe('draft_only');
    } finally {
      await withClient(adminKey, (c) =>
        c.callTool({
          name: 'conv_update_widget_channel',
          arguments: { channelId, defaultAgentMode: 'auto' },
        }),
      );
    }
  });

  it('rotates the identity secret to a fresh distinct value', async () => {
    const oldSecret = identityVerificationSecret;
    const rotated = await withClient(adminKey, async (c) => {
      return parseToolResult<{ channelId: string; identityVerificationSecret: string }>(
        await c.callTool({
          name: 'conv_rotate_widget_identity_secret',
          arguments: { channelId },
        }),
      );
    });
    expect(rotated.channelId).toBe(channelId);
    expect(rotated.identityVerificationSecret).toBeTruthy();
    expect(rotated.identityVerificationSecret.length).toBeGreaterThanOrEqual(32);
    expect(rotated.identityVerificationSecret).not.toEqual(oldSecret);

    identityVerificationSecret = rotated.identityVerificationSecret;
    await waitFor(async () => {
      await db.execute(sql`SELECT set_config('app.bypass_rls', 'on', false)`);
      const rows = await db
        .select({ config: schema.convChannels.config })
        .from(schema.convChannels)
        .where(eq(schema.convChannels.id, channelId));
      const config = rows[0]!.config as { identityVerificationSecret?: string };
      return config.identityVerificationSecret === rotated.identityVerificationSecret;
    });
  });

  it('rejects identity rotation across tenants', async () => {
    await db.execute(sql`SELECT set_config('app.bypass_rls', 'on', false)`);
    const [otherOrg] = await db
      .insert(schema.orgs)
      .values({ name: 'Widget IT Org B' })
      .returning();
    const otherAdminKey = buildApiKey('admin');
    await db.insert(schema.apiKeys).values({
      orgId: otherOrg!.id,
      type: 'admin',
      name: 'widget-it-admin-b',
      keyHash: hashSecret(otherAdminKey),
      keyPrefix: keyPrefix(otherAdminKey),
      scopes: ['*'],
    });

    let threw: unknown = null;
    try {
      await withClient(otherAdminKey, async (c) => {
        return parseToolResult(
          await c.callTool({
            name: 'conv_rotate_widget_identity_secret',
            arguments: { channelId },
          }),
        );
      });
    } catch (err) {
      threw = err;
    }
    expect(threw).toBeTruthy();
    expect(String(threw)).toMatch(/not found|tool error/i);

    await db.execute(sql`SELECT set_config('app.bypass_rls', 'on', false)`);
    const rows = await db
      .select({ config: schema.convChannels.config })
      .from(schema.convChannels)
      .where(eq(schema.convChannels.id, channelId));
    const config = rows[0]!.config as { identityVerificationSecret?: string };
    expect(config.identityVerificationSecret).toEqual(identityVerificationSecret);

    await db.delete(schema.orgs).where(sql`id = ${otherOrg!.id}`);
  });

  describe('voice channel routing', () => {
    let vapiVoiceId: string;
    let threllVoiceId: string;
    let smsChannelId: string;
    let archivedVoiceId: string;
    let otherOrgId: string;
    let otherOrgVoiceId: string;

    async function insertChannel(values: {
      orgId: string;
      type: string;
      vendor: string;
      name: string;
      archivedAt?: Date;
    }): Promise<string> {
      await db.execute(sql`SELECT set_config('app.bypass_rls', 'on', false)`);
      const [row] = await db
        .insert(schema.convChannels)
        .values({ ...values, active: true, config: {} })
        .returning({ id: schema.convChannels.id });
      return row!.id;
    }

    async function storedVoiceChannelId(id: string): Promise<string | undefined> {
      await db.execute(sql`SELECT set_config('app.bypass_rls', 'on', false)`);
      const rows = await db
        .select({ config: schema.convChannels.config })
        .from(schema.convChannels)
        .where(eq(schema.convChannels.id, id));
      return (rows[0]!.config as { voiceChannelId?: string }).voiceChannelId;
    }

    async function updateWidget(args: Record<string, unknown>) {
      return withClient(adminKey, (c) =>
        c.callTool({ name: 'conv_update_widget_channel', arguments: { channelId, ...args } }),
      );
    }

    beforeAll(async () => {
      vapiVoiceId = await insertChannel({ orgId, type: 'voice', vendor: 'vapi', name: 'vapi-line' });
      threllVoiceId = await insertChannel({
        orgId,
        type: 'voice',
        vendor: 'threll',
        name: 'threll-line',
      });
      smsChannelId = await insertChannel({ orgId, type: 'sms', vendor: 'twilio', name: 'sms-line' });
      archivedVoiceId = await insertChannel({
        orgId,
        type: 'voice',
        vendor: 'vapi',
        name: 'old-line',
        archivedAt: new Date(),
      });
      const [otherOrg] = await db
        .insert(schema.orgs)
        .values({ name: 'Widget IT Voice Org B' })
        .returning();
      otherOrgId = otherOrg!.id;
      otherOrgVoiceId = await insertChannel({
        orgId: otherOrgId,
        type: 'voice',
        vendor: 'vapi',
        name: 'foreign-line',
      });
    });

    afterAll(async () => {
      await updateWidget({ voiceChannelId: null });
      await db.execute(sql`SELECT set_config('app.bypass_rls', 'on', false)`);
      await db.delete(schema.orgs).where(eq(schema.orgs.id, otherOrgId));
      await db
        .delete(schema.convChannels)
        .where(
          sql`${schema.convChannels.id} IN (${vapiVoiceId}, ${threllVoiceId}, ${smsChannelId}, ${archivedVoiceId})`,
        );
    });

    it('links a voice channel and keeps the link across unrelated updates', async () => {
      const linked = parseToolResult<{ config: { voiceChannelId?: string } }>(
        await updateWidget({ voiceChannelId: vapiVoiceId }),
      );
      expect(linked.config.voiceChannelId).toBe(vapiVoiceId);

      parseToolResult(await updateWidget({ requireVerifiedIdentity: false }));
      parseToolResult(await updateWidget({ originAllowlist: ['https://customer.example'] }));
      expect(await storedVoiceChannelId(channelId)).toBe(vapiVoiceId);

      const unlinked = parseToolResult<{ config: { voiceChannelId?: string } }>(
        await updateWidget({ voiceChannelId: null }),
      );
      expect(unlinked.config.voiceChannelId).toBeUndefined();
      expect(await storedVoiceChannelId(channelId)).toBeUndefined();
    });

    it('rejects linking a channel that cannot take widget calls and keeps the current link', async () => {
      parseToolResult(await updateWidget({ voiceChannelId: threllVoiceId }));

      for (const candidate of [
        smsChannelId,
        archivedVoiceId,
        otherOrgVoiceId,
        channelId,
        'cch_does_not_exist',
      ]) {
        const result = (await updateWidget({ voiceChannelId: candidate })) as {
          isError?: boolean;
          content?: Array<{ text?: string }>;
        };
        expect(result.isError).toBe(true);
        expect(result.content?.[0]?.text).toMatch(/conv_widget_voice_channel_invalid/);
      }
      expect(await storedVoiceChannelId(channelId)).toBe(threllVoiceId);
    });

    it('links a voice channel through the control plane', async () => {
      const res = await call(
        'PATCH',
        `/v1/conversations/channels/widget/${channelId}`,
        adminKey,
        { voiceChannelId: vapiVoiceId },
      );
      expect(res.status).toBe(200);
      expect((res.json as { config: { voiceChannelId?: string } }).config.voiceChannelId).toBe(
        vapiVoiceId,
      );

      const bad = await call(
        'PATCH',
        `/v1/conversations/channels/widget/${channelId}`,
        adminKey,
        { voiceChannelId: smsChannelId },
      );
      expect(bad.status).toBe(400);
      expect((bad.json as { code?: string }).code).toBe('conv_widget_voice_channel_invalid');
      expect(await storedVoiceChannelId(channelId)).toBe(vapiVoiceId);
    });

    it('creates a widget channel already linked to a voice channel', async () => {
      const created = parseToolResult<{ id: string; config: { voiceChannelId?: string } }>(
        await withClient(adminKey, (c) =>
          c.callTool({
            name: 'conv_create_widget_channel',
            arguments: {
              defaultAgentMode: 'auto',
              name: 'voice-linked-widget',
              originAllowlist: ['https://customer.example'],
              voiceChannelId: threllVoiceId,
            },
          }),
        ),
      );
      expect(created.config.voiceChannelId).toBe(threllVoiceId);
      expect(await storedVoiceChannelId(created.id)).toBe(threllVoiceId);

      const rejected = (await withClient(adminKey, (c) =>
        c.callTool({
          name: 'conv_create_widget_channel',
          arguments: {
            defaultAgentMode: 'auto',
            name: 'bad-voice-widget',
            originAllowlist: ['https://customer.example'],
            voiceChannelId: smsChannelId,
          },
        }),
      )) as { isError?: boolean };
      expect(rejected.isError).toBe(true);
      await db.execute(sql`SELECT set_config('app.bypass_rls', 'on', false)`);
      const leftovers = await db
        .select({ id: schema.convChannels.id })
        .from(schema.convChannels)
        .where(
          and(eq(schema.convChannels.orgId, orgId), eq(schema.convChannels.name, 'bad-voice-widget')),
        );
      expect(leftovers).toHaveLength(0);
    });
  });

  it('accepts a verified visitor and binds the contact to externalId', async () => {
    const externalId = 'user_42';
    const userHash = signHmac(externalId, identityVerificationSecret);
    const res = await call(
      'POST',
      '/v1/widget/messages',
      widgetKey,
      {
        channelId,
        sessionId: 'vis_verified_a',
        verifiedExternalId: externalId,
        userHash,
        visitor: { name: 'Ada' },
        messages: [{ role: 'end_user', body: 'verified hello' }],
      },
      { Origin: 'https://customer.example' },
    );
    expect(res.status).toBe(201);

    await db.execute(sql`SELECT set_config('app.bypass_rls', 'on', false)`);
    const contacts = await db
      .select()
      .from(schema.convContacts)
      .where(
        and(
          eq(schema.convContacts.orgId, orgId),
          sql`${schema.convContacts.metadata}->>'externalId' = ${externalId}`,
        ),
      );
    expect(contacts).toHaveLength(1);
    expect(contacts[0]!.name).toBe('Ada');
  });

  it('collapses one externalId across multiple sessions to a single contact', async () => {
    const externalId = 'user_multi_sess';
    const userHash = signHmac(externalId, identityVerificationSecret);

    const r1 = await call('POST', '/v1/widget/messages', widgetKey, {
      channelId,
      sessionId: 'vis_multi_a',
      verifiedExternalId: externalId,
      userHash,
      messages: [{ role: 'end_user', body: 'hi from device A' }],
    });
    const r2 = await call('POST', '/v1/widget/messages', widgetKey, {
      channelId,
      sessionId: 'vis_multi_b',
      verifiedExternalId: externalId,
      userHash,
      messages: [{ role: 'end_user', body: 'hi from device B' }],
    });
    expect(r1.status).toBe(201);
    expect(r2.status).toBe(201);
    const r1Body = r1.json as { contactId: string; conversationId: string };
    const r2Body = r2.json as { contactId: string; conversationId: string };
    expect(r1Body.contactId).toBe(r2Body.contactId);
    expect(r1Body.conversationId).not.toBe(r2Body.conversationId);
  });

  it('rejects a tampered userHash with 403', async () => {
    const externalId = 'user_tamper';
    const good = signHmac(externalId, identityVerificationSecret);
    const last = good[good.length - 1]!;
    const flipped = last === 'a' ? 'b' : 'a';
    const tampered = good.slice(0, -1) + flipped;
    const res = await call('POST', '/v1/widget/messages', widgetKey, {
      channelId,
      sessionId: 'vis_tampered',
      verifiedExternalId: externalId,
      userHash: tampered,
      messages: [{ role: 'end_user', body: 'should not land' }],
    });
    expect(res.status).toBe(403);
  });

  it('rejects a userHash signed with a different channels secret (cross-channel replay)', async () => {
    const second = await withClient(adminKey, async (c) => {
      return parseToolResult<{
        id: string;
        widgetKey: string;
        identityVerificationSecret: string;
      }>(
        await c.callTool({
          name: 'conv_create_widget_channel',
          arguments: {
            defaultAgentMode: 'auto',
            name: 'storefront-bot-2',
            originAllowlist: ['https://customer.example'],
          },
        }),
      );
    });
    const externalId = 'user_replay';
    const cross = signHmac(externalId, second.identityVerificationSecret);
    const res = await call('POST', '/v1/widget/messages', widgetKey, {
      channelId,
      sessionId: 'vis_cross',
      verifiedExternalId: externalId,
      userHash: cross,
      messages: [{ role: 'end_user', body: 'should not land' }],
    });
    expect(res.status).toBe(403);
  });

  it('claimAnonymousIdentity: migrates anon session to verified end-user', async () => {
    const sessionId = 'vis_claim_session';
    const visitorId = 'vis_claim_visitor';
    const externalId = 'user_claim_42';

    const anon = await call('POST', '/v1/widget/messages', widgetKey, {
      channelId,
      sessionId,
      visitorId,
      messages: [{ role: 'end_user', body: 'anonymous hello' }],
    });
    expect(anon.status).toBe(201);
    const anonBody = anon.json as { contactId: string; conversationId: string };

    await db.execute(sql`SELECT set_config('app.bypass_rls', 'on', false)`);
    const anonContact = (
      await db
        .select()
        .from(schema.convContacts)
        .where(eq(schema.convContacts.id, anonBody.contactId))
    )[0]!;
    const anonExternalIdBefore = (anonContact.metadata as { externalId?: string } | null)
      ?.externalId;
    expect(anonExternalIdBefore == null || anonExternalIdBefore.startsWith('anon:')).toBe(true);
    const anonEndUserId = anonContact.endUserId!;

    const userHash = signHmac(externalId, identityVerificationSecret);
    const identifyRes = await call('POST', '/v1/widget/identify', widgetKey, {
      channelId,
      sessionId,
      visitorId,
      verifiedExternalId: externalId,
      userHash,
    });
    expect(identifyRes.status).toBe(201);
    const identifyBody = identifyRes.json as { endUserId: string; contactId: string | null };
    expect(identifyBody.endUserId).toBeTruthy();
    expect(identifyBody.contactId).toBe(anonBody.contactId);
    expect(identifyBody.endUserId).not.toBe(anonEndUserId);

    await db.execute(sql`SELECT set_config('app.bypass_rls', 'on', false)`);
    const migratedContact = (
      await db
        .select()
        .from(schema.convContacts)
        .where(eq(schema.convContacts.id, anonBody.contactId))
    )[0]!;
    expect((migratedContact.metadata as { externalId?: string }).externalId).toBe(externalId);
    expect(migratedContact.endUserId).toBe(identifyBody.endUserId);

    const migratedConv = (
      await db
        .select({ endUserId: schema.convConversations.endUserId })
        .from(schema.convConversations)
        .where(eq(schema.convConversations.id, anonBody.conversationId))
    )[0]!;
    expect(migratedConv.endUserId).toBe(identifyBody.endUserId);

    const verifiedEndUser = (
      await db
        .select()
        .from(schema.endUsers)
        .where(eq(schema.endUsers.id, identifyBody.endUserId))
    )[0]!;
    expect(verifiedEndUser.externalId).toBe(externalId);

    const oldEndUser = await db
      .select()
      .from(schema.endUsers)
      .where(eq(schema.endUsers.id, anonEndUserId));
    expect(oldEndUser).toHaveLength(0);

    const bridge = await db
      .select({ endUserId: schema.analyticsVisitorIdentities.endUserId })
      .from(schema.analyticsVisitorIdentities)
      .where(
        and(
          eq(schema.analyticsVisitorIdentities.orgId, orgId),
          eq(schema.analyticsVisitorIdentities.visitorId, visitorId),
        ),
      );
    expect(bridge[0]?.endUserId).toBe(identifyBody.endUserId);

    const followup = await call('POST', '/v1/widget/messages', widgetKey, {
      channelId,
      sessionId,
      visitorId,
      verifiedExternalId: externalId,
      userHash,
      messages: [{ role: 'end_user', body: 'after identify' }],
    });
    expect(followup.status).toBe(201);
    expect((followup.json as { contactId: string }).contactId).toBe(anonBody.contactId);
  });

  it('verified GET surfaces an anonymous session only after identify claims it', async () => {
    const sessionId = `vis_carryover_${Date.now()}`;
    const externalId = 'user_carryover_7';
    const userHash = signHmac(externalId, identityVerificationSecret);

    await call('POST', '/v1/widget/messages', widgetKey, {
      channelId,
      sessionId,
      messages: [{ role: 'end_user', body: 'started on marketing' }],
    });

    const before = await call(
      'GET',
      `/v1/widget/messages?${qs({ channelId, sessionId, verifiedExternalId: externalId, userHash })}`,
      widgetKey,
    );
    expect(before.status).toBe(200);
    expect((before.json as { messages: unknown[] }).messages).toEqual([]);

    await call('POST', '/v1/widget/identify', widgetKey, {
      channelId,
      sessionId,
      verifiedExternalId: externalId,
      userHash,
    });

    const after = await call(
      'GET',
      `/v1/widget/messages?${qs({ channelId, sessionId, verifiedExternalId: externalId, userHash })}`,
      widgetKey,
    );
    expect(after.status).toBe(200);
    expect((after.json as { messages: Array<{ body: string }> }).messages.map((m) => m.body)).toContain(
      'started on marketing',
    );

    const convs = await call(
      'GET',
      `/v1/widget/conversations?${qs({ channelId, sessionIds: sessionId, verifiedExternalId: externalId, userHash })}`,
      widgetKey,
    );
    expect(convs.status).toBe(200);
    expect(
      (convs.json as { conversations: Array<{ sessionId: string }> }).conversations.map(
        (c) => c.sessionId,
      ),
    ).toContain(sessionId);
  });

  it('carries read-state from the anonymous session to the verified caller on identify', async () => {
    const sessionId = `vis_read_carryover_${Date.now()}`;
    const externalId = 'user_read_carryover';
    const userHash = signHmac(externalId, identityVerificationSecret);

    const posted = await call('POST', '/v1/widget/messages', widgetKey, {
      channelId,
      sessionId,
      messages: [{ role: 'end_user', body: 'anon question' }],
    });
    const conversationId = (posted.json as { conversationId: string }).conversationId;
    const agentMessageId = await insertAgentMessage(conversationId, 'agent answer', sessionId);

    const anonConv = (
      await db
        .select({ endUserId: schema.convConversations.endUserId })
        .from(schema.convConversations)
        .where(eq(schema.convConversations.id, conversationId))
        .limit(1)
    )[0]!;
    await db.insert(schema.convMessageReads).values({
      orgId,
      conversationId,
      messageId: agentMessageId,
      endUserId: anonConv.endUserId!,
    });

    await call('POST', '/v1/widget/identify', widgetKey, {
      channelId,
      sessionId,
      verifiedExternalId: externalId,
      userHash,
    });

    const res = await call(
      'GET',
      `/v1/widget/messages?${qs({ channelId, sessionId, verifiedExternalId: externalId, userHash })}`,
      widgetKey,
    );
    expect(res.status).toBe(200);
    const agent = (res.json as { messages: Array<{ id: string; readAt: string | null }> }).messages.find(
      (m) => m.id === agentMessageId,
    )!;
    expect(agent).toBeDefined();
    expect(agent.readAt).not.toBeNull();
  });

  it('a verified ingest lands the visitor name and email on the end-user identity', async () => {
    const externalId = 'user_eu_backfill';
    const userHash = signHmac(externalId, identityVerificationSecret);
    const res = await call('POST', '/v1/widget/messages', widgetKey, {
      channelId,
      sessionId: 'vis_eu_backfill',
      verifiedExternalId: externalId,
      userHash,
      visitor: { name: 'Grace Hopper', email: 'grace.eu@example.com' },
      messages: [{ role: 'end_user', body: 'hello' }],
    });
    expect(res.status).toBe(201);

    await db.execute(sql`SELECT set_config('app.bypass_rls', 'on', false)`);
    const [endUser] = await db
      .select({
        name: schema.endUsers.name,
        email: schema.endUsers.email,
        metadata: schema.endUsers.metadata,
      })
      .from(schema.endUsers)
      .where(and(eq(schema.endUsers.orgId, orgId), eq(schema.endUsers.externalId, externalId)));
    expect(endUser?.name).toBe('Grace Hopper');
    expect(endUser?.email).toBe('grace.eu@example.com');
    expect((endUser?.metadata as { emailSource?: string }).emailSource).toBe('visitor');
  });

  it('a verified ingest leaves the identity email alone when another end user already holds it', async () => {
    const taken = 'shared.inbox@example.com';
    await call('POST', '/v1/widget/messages', widgetKey, {
      channelId,
      sessionId: 'vis_collide_first',
      verifiedExternalId: 'user_collide_a',
      userHash: signHmac('user_collide_a', identityVerificationSecret),
      visitor: { email: taken },
      messages: [{ role: 'end_user', body: 'first' }],
    });

    const res = await call('POST', '/v1/widget/messages', widgetKey, {
      channelId,
      sessionId: 'vis_collide_second',
      verifiedExternalId: 'user_collide_b',
      userHash: signHmac('user_collide_b', identityVerificationSecret),
      visitor: { email: taken },
      messages: [{ role: 'end_user', body: 'second' }],
    });
    expect(res.status).toBe(201);

    await db.execute(sql`SELECT set_config('app.bypass_rls', 'on', false)`);
    const [second] = await db
      .select({ email: schema.endUsers.email })
      .from(schema.endUsers)
      .where(
        and(eq(schema.endUsers.orgId, orgId), eq(schema.endUsers.externalId, 'user_collide_b')),
      );
    expect(second?.email).toBeNull();
  });

  describe('signed email on the widget identity', () => {
    let signed: { id: string; widgetKey: string; identityVerificationSecret: string };

    beforeAll(async () => {
      signed = await withClient(adminKey, async (c) =>
        parseToolResult<{ id: string; widgetKey: string; identityVerificationSecret: string }>(
          await c.callTool({
            name: 'conv_create_widget_channel',
            arguments: { defaultAgentMode: 'auto',name: 'storefront-signed-email', originAllowlist: ['https://customer.example'] },
          }),
        ),
      );
    });

    async function latestEndUserMessageMetadata(externalId: string) {
      await db.execute(sql`SELECT set_config('app.bypass_rls', 'on', false)`);
      const [row] = await db
        .select({ metadata: schema.convMessages.metadata })
        .from(schema.convMessages)
        .innerJoin(
          schema.convConversations,
          eq(schema.convConversations.id, schema.convMessages.conversationId),
        )
        .innerJoin(schema.endUsers, eq(schema.endUsers.id, schema.convConversations.endUserId))
        .where(
          and(
            eq(schema.endUsers.orgId, orgId),
            eq(schema.endUsers.externalId, externalId),
            eq(schema.convMessages.authorType, 'end_user'),
          ),
        )
        .orderBy(desc(schema.convMessages.createdAt))
        .limit(1);
      return row?.metadata ?? {};
    }

    function signedEmailHash(externalId: string, email: string) {
      return signHmac(widgetIdentityHashPayload({ externalId, email }), signed.identityVerificationSecret);
    }

    it('stamps a message proven when the identity hash signs the email, and binds it to the end user', async () => {
      const externalId = 'user_signed_email_1';
      const res = await call('POST', '/v1/widget/messages', signed.widgetKey, {
        channelId: signed.id,
        sessionId: 'vis_signed_email_1',
        verifiedExternalId: externalId,
        verifiedEmail: 'Kari.Signed@example.test',
        userHash: signedEmailHash(externalId, 'kari.signed@example.test'),
        messages: [{ role: 'end_user', body: 'cancel my table please' }],
      });
      expect(res.status).toBe(201);

      expect(await latestEndUserMessageMetadata(externalId)).toMatchObject({
        senderAuth: 'pass',
        provenEmail: 'kari.signed@example.test',
      });
      const [endUser] = await db
        .select({ email: schema.endUsers.email, metadata: schema.endUsers.metadata })
        .from(schema.endUsers)
        .where(and(eq(schema.endUsers.orgId, orgId), eq(schema.endUsers.externalId, externalId)));
      expect(endUser?.email).toBe('kari.signed@example.test');
      expect(endUser?.metadata).toMatchObject({ emailSource: 'org-attested' });
    });

    it('links the CRM contact holding the signed email when the visitor signs in', async () => {
      const externalId = 'user_signed_email_crm';
      const [contact] = await db
        .insert(schema.crmContacts)
        .values({ orgId, name: 'Kari Nordmann', email: 'Kari.Crm@example.test' })
        .returning({ id: schema.crmContacts.id });
      const res = await call('POST', '/v1/widget/identify', signed.widgetKey, {
        channelId: signed.id,
        sessionId: 'vis_signed_email_crm',
        verifiedExternalId: externalId,
        verifiedEmail: 'kari.crm@example.test',
        userHash: signedEmailHash(externalId, 'kari.crm@example.test'),
      });
      expect(res.status).toBe(201);
      const { endUserId } = res.json as { endUserId: string };
      const [linked] = await db
        .select({ endUserId: schema.crmContacts.endUserId })
        .from(schema.crmContacts)
        .where(eq(schema.crmContacts.id, contact!.id));
      expect(linked!.endUserId).toBe(endUserId);
    });

    it('replaces a visitor-typed email with the signed one', async () => {
      const externalId = 'user_signed_email_2';
      await call('POST', '/v1/widget/messages', signed.widgetKey, {
        channelId: signed.id,
        sessionId: 'vis_signed_email_2',
        verifiedExternalId: externalId,
        userHash: signHmac(externalId, signed.identityVerificationSecret),
        visitor: { email: 'typed.first@example.test' },
        messages: [{ role: 'end_user', body: 'hi' }],
      });
      await call('POST', '/v1/widget/messages', signed.widgetKey, {
        channelId: signed.id,
        sessionId: 'vis_signed_email_2',
        verifiedExternalId: externalId,
        verifiedEmail: 'signed.later@example.test',
        userHash: signedEmailHash(externalId, 'signed.later@example.test'),
        messages: [{ role: 'end_user', body: 'now signed' }],
      });

      const [endUser] = await db
        .select({ email: schema.endUsers.email })
        .from(schema.endUsers)
        .where(and(eq(schema.endUsers.orgId, orgId), eq(schema.endUsers.externalId, externalId)));
      expect(endUser?.email).toBe('signed.later@example.test');
      expect(await latestEndUserMessageMetadata(externalId)).toMatchObject({
        provenEmail: 'signed.later@example.test',
      });
    });

    it('does not stamp a message whose identity hash signs only the external id', async () => {
      const externalId = 'user_unsigned_email_3';
      await call('POST', '/v1/widget/messages', signed.widgetKey, {
        channelId: signed.id,
        sessionId: 'vis_unsigned_email_3',
        verifiedExternalId: externalId,
        userHash: signHmac(externalId, signed.identityVerificationSecret),
        visitor: { email: 'typed@example.test' },
        messages: [{ role: 'end_user', body: 'hi' }],
      });

      const meta = await latestEndUserMessageMetadata(externalId);
      expect(meta).not.toHaveProperty('senderAuth');
      expect(meta).not.toHaveProperty('provenEmail');
    });

    it('rejects an email appended to a hash that signed only the external id', async () => {
      const externalId = 'user_appended_email_4';
      const res = await call('POST', '/v1/widget/messages', signed.widgetKey, {
        channelId: signed.id,
        sessionId: 'vis_appended_email_4',
        verifiedExternalId: externalId,
        verifiedEmail: 'someone.else@example.test',
        userHash: signHmac(externalId, signed.identityVerificationSecret),
        messages: [{ role: 'end_user', body: 'cancel their booking' }],
      });
      expect(res.status).toBe(403);
    });

    it('rejects a signed email that does not match the one in the hash', async () => {
      const externalId = 'user_swapped_email_5';
      const res = await call('POST', '/v1/widget/messages', signed.widgetKey, {
        channelId: signed.id,
        sessionId: 'vis_swapped_email_5',
        verifiedExternalId: externalId,
        verifiedEmail: 'someone.else@example.test',
        userHash: signedEmailHash(externalId, 'mine@example.test'),
        messages: [{ role: 'end_user', body: 'cancel their booking' }],
      });
      expect(res.status).toBe(403);
    });

    it('does not stamp a signed email that another end user already holds', async () => {
      const taken = 'signed.taken@example.test';
      await db.insert(schema.endUsers).values({
        orgId,
        externalId: `email:${taken}`,
        email: taken,
        metadata: { emailSource: 'channel' },
      });
      const externalId = 'user_signed_taken_6';
      const res = await call('POST', '/v1/widget/messages', signed.widgetKey, {
        channelId: signed.id,
        sessionId: 'vis_signed_taken_6',
        verifiedExternalId: externalId,
        verifiedEmail: taken,
        userHash: signedEmailHash(externalId, taken),
        messages: [{ role: 'end_user', body: 'hi' }],
      });
      expect(res.status).toBe(201);

      expect(await latestEndUserMessageMetadata(externalId)).not.toHaveProperty('provenEmail');
    });

    it('takes a signed email back from an end user who only typed it as a visitor', async () => {
      const typed = 'signed.typed@example.test';
      const [squatter] = await db
        .insert(schema.endUsers)
        .values({
          orgId,
          externalId: 'user_typed_squatter_6b',
          email: typed,
          metadata: { emailSource: 'visitor' },
        })
        .returning();
      const externalId = 'user_signed_owner_6b';
      const res = await call('POST', '/v1/widget/messages', signed.widgetKey, {
        channelId: signed.id,
        sessionId: 'vis_signed_owner_6b',
        verifiedExternalId: externalId,
        verifiedEmail: typed,
        userHash: signedEmailHash(externalId, typed),
        messages: [{ role: 'end_user', body: 'hi' }],
      });
      expect(res.status).toBe(201);

      const [owner] = await db
        .select({ email: schema.endUsers.email, metadata: schema.endUsers.metadata })
        .from(schema.endUsers)
        .where(and(eq(schema.endUsers.orgId, orgId), eq(schema.endUsers.externalId, externalId)));
      expect(owner!.email).toBe(typed);
      expect(owner!.metadata).toMatchObject({ emailSource: 'org-attested' });
      const [released] = await db
        .select({ email: schema.endUsers.email })
        .from(schema.endUsers)
        .where(eq(schema.endUsers.id, squatter!.id));
      expect(released!.email).toBeNull();
    });
  });

  it('identify backfills name and email onto the claimed contact from the verified identity', async () => {
    const externalId = 'user_backfill_7';
    const userHash = signHmac(externalId, identityVerificationSecret);

    await call('POST', '/v1/widget/messages', widgetKey, {
      channelId,
      sessionId: 'vis_backfill_known',
      verifiedExternalId: externalId,
      userHash,
      visitor: { name: 'Ada Lovelace', email: 'ada.backfill@example.com' },
      messages: [{ role: 'end_user', body: 'signed in elsewhere' }],
    });

    const anon = await call('POST', '/v1/widget/messages', widgetKey, {
      channelId,
      sessionId: 'vis_backfill_anon',
      messages: [{ role: 'end_user', body: 'anonymous hello' }],
    });
    const anonContactId = (anon.json as { contactId: string }).contactId;

    await db.execute(sql`SELECT set_config('app.bypass_rls', 'on', false)`);
    const before = (
      await db
        .select({ name: schema.convContacts.name, email: schema.convContacts.email })
        .from(schema.convContacts)
        .where(eq(schema.convContacts.id, anonContactId))
    )[0]!;
    expect(before.name).toBeNull();
    expect(before.email).toBeNull();

    const res = await call('POST', '/v1/widget/identify', widgetKey, {
      channelId,
      sessionId: 'vis_backfill_anon',
      verifiedExternalId: externalId,
      userHash,
    });
    expect(res.status).toBe(201);

    await db.execute(sql`SELECT set_config('app.bypass_rls', 'on', false)`);
    const after = (
      await db
        .select({ name: schema.convContacts.name, email: schema.convContacts.email })
        .from(schema.convContacts)
        .where(eq(schema.convContacts.id, anonContactId))
    )[0]!;
    expect(after.name).toBe('Ada Lovelace');
    expect(after.email).toBe('ada.backfill@example.com');
  });

  it('identify never overwrites a name the contact already carries', async () => {
    const externalId = 'user_backfill_keep';
    const userHash = signHmac(externalId, identityVerificationSecret);

    await call('POST', '/v1/widget/messages', widgetKey, {
      channelId,
      sessionId: 'vis_keep_known',
      verifiedExternalId: externalId,
      userHash,
      visitor: { name: 'Identity Name', email: 'identity.keep@example.com' },
      messages: [{ role: 'end_user', body: 'signed in elsewhere' }],
    });

    const anon = await call('POST', '/v1/widget/messages', widgetKey, {
      channelId,
      sessionId: 'vis_keep_anon',
      visitor: { name: 'Session Name' },
      messages: [{ role: 'end_user', body: 'anonymous hello' }],
    });
    const anonContactId = (anon.json as { contactId: string }).contactId;

    await call('POST', '/v1/widget/identify', widgetKey, {
      channelId,
      sessionId: 'vis_keep_anon',
      verifiedExternalId: externalId,
      userHash,
    });

    await db.execute(sql`SELECT set_config('app.bypass_rls', 'on', false)`);
    const after = (
      await db
        .select({ name: schema.convContacts.name, email: schema.convContacts.email })
        .from(schema.convContacts)
        .where(eq(schema.convContacts.id, anonContactId))
    )[0]!;
    expect(after.name).toBe('Session Name');
    expect(after.email).toBe('identity.keep@example.com');
  });

  it('identify is idempotent: re-claiming the same session returns the same refs', async () => {
    const sessionId = 'vis_claim_idem';
    const externalId = 'user_idem_99';
    await call('POST', '/v1/widget/messages', widgetKey, {
      channelId,
      sessionId,
      messages: [{ role: 'end_user', body: 'anon' }],
    });
    const userHash = signHmac(externalId, identityVerificationSecret);
    const first = await call('POST', '/v1/widget/identify', widgetKey, {
      channelId,
      sessionId,
      verifiedExternalId: externalId,
      userHash,
    });
    const second = await call('POST', '/v1/widget/identify', widgetKey, {
      channelId,
      sessionId,
      verifiedExternalId: externalId,
      userHash,
    });
    expect(first.status).toBe(201);
    expect(second.status).toBe(201);
    const a = first.json as { endUserId: string; contactId: string | null };
    const b = second.json as { endUserId: string; contactId: string | null };
    expect(a.endUserId).toBe(b.endUserId);
    expect(a.contactId).toBe(b.contactId);
  });

  it('identify rejects a tampered userHash with 403', async () => {
    const sessionId = 'vis_claim_tampered';
    await call('POST', '/v1/widget/messages', widgetKey, {
      channelId,
      sessionId,
      messages: [{ role: 'end_user', body: 'anon' }],
    });
    const res = await call('POST', '/v1/widget/identify', widgetKey, {
      channelId,
      sessionId,
      verifiedExternalId: 'user_tampered',
      userHash: '0'.repeat(64),
    });
    expect(res.status).toBe(403);
  });

  it('identify rejects re-claiming with a different externalId', async () => {
    const sessionId = 'vis_claim_swap';
    const firstExt = 'user_swap_a';
    const secondExt = 'user_swap_b';
    await call('POST', '/v1/widget/messages', widgetKey, {
      channelId,
      sessionId,
      messages: [{ role: 'end_user', body: 'anon' }],
    });
    const ok = await call('POST', '/v1/widget/identify', widgetKey, {
      channelId,
      sessionId,
      verifiedExternalId: firstExt,
      userHash: signHmac(firstExt, identityVerificationSecret),
    });
    expect(ok.status).toBe(201);
    const swap = await call('POST', '/v1/widget/identify', widgetKey, {
      channelId,
      sessionId,
      verifiedExternalId: secondExt,
      userHash: signHmac(secondExt, identityVerificationSecret),
    });
    expect(swap.status).toBe(403);
  });

  it('rejects partial identity attributes (one without the other)', async () => {
    const onlyExt = await call('POST', '/v1/widget/messages', widgetKey, {
      channelId,
      sessionId: 'vis_partial_a',
      verifiedExternalId: 'user_partial',
      messages: [{ role: 'end_user', body: 'no hash' }],
    });
    expect(onlyExt.status).toBe(403);

    const onlyHash = await call('POST', '/v1/widget/messages', widgetKey, {
      channelId,
      sessionId: 'vis_partial_b',
      userHash: '0'.repeat(64),
      messages: [{ role: 'end_user', body: 'no externalId' }],
    });
    expect(onlyHash.status).toBe(403);
  });

  it('rejects anonymous when requireVerifiedIdentity is on; verified passes', async () => {
    await withClient(adminKey, async (c) => {
      await c.callTool({
        name: 'conv_update_widget_channel',
        arguments: { channelId, requireVerifiedIdentity: true },
      });
    });
    await waitFor(async () => {
      await db.execute(sql`SELECT set_config('app.bypass_rls', 'on', false)`);
      const rows = await db
        .select({ config: schema.convChannels.config })
        .from(schema.convChannels)
        .where(eq(schema.convChannels.id, channelId));
      const c = rows[0]!.config as { requireVerifiedIdentity?: boolean };
      return c.requireVerifiedIdentity === true;
    });
    try {
      const anon = await call('POST', '/v1/widget/messages', widgetKey, {
        channelId,
        sessionId: 'vis_required_anon',
        messages: [{ role: 'end_user', body: 'anon should fail' }],
      });
      expect(anon.status).toBe(403);

      const externalId = 'user_required';
      const userHash = signHmac(externalId, identityVerificationSecret);
      const verified = await call('POST', '/v1/widget/messages', widgetKey, {
        channelId,
        sessionId: 'vis_required_ok',
        verifiedExternalId: externalId,
        userHash,
        messages: [{ role: 'end_user', body: 'verified ok' }],
      });
      expect(verified.status).toBe(201);
    } finally {
      await withClient(adminKey, async (c) => {
        await c.callTool({
          name: 'conv_update_widget_channel',
          arguments: { channelId, requireVerifiedIdentity: false },
        });
      });
      await waitFor(async () => {
        await db.execute(sql`SELECT set_config('app.bypass_rls', 'on', false)`);
        const rows = await db
          .select({ config: schema.convChannels.config })
          .from(schema.convChannels)
          .where(eq(schema.convChannels.id, channelId));
        const c = rows[0]!.config as { requireVerifiedIdentity?: boolean };
        return c.requireVerifiedIdentity === false;
      });
    }
  });

  it('rejects requests with a non-allowlisted Origin and accepts allowlisted ones', async () => {
    const denied = await call(
      'POST',
      '/v1/widget/messages',
      widgetKey,
      {
        channelId,
        sessionId: 'vis_origin_bad',
        messages: [{ role: 'end_user', body: 'bad origin' }],
      },
      { Origin: 'https://attacker.example' },
    );
    expect(denied.status).toBe(403);

    const allowed = await call(
      'POST',
      '/v1/widget/messages',
      widgetKey,
      {
        channelId,
        sessionId: 'vis_origin_ok',
        messages: [{ role: 'end_user', body: 'allowlisted origin' }],
      },
      { Origin: 'https://customer.example' },
    );
    expect(allowed.status).toBe(201);

    const noOrigin = await call(
      'POST',
      '/v1/widget/messages',
      widgetKey,
      {
        channelId,
        sessionId: 'vis_origin_none',
        messages: [{ role: 'end_user', body: 'no origin' }],
      },
      { Origin: '' },
    );
    expect(noOrigin.status).toBe(403);
  });

  it('lists messages ordered ascending and filters by since', async () => {
    const sessionId = 'vis_list_basic';
    const first = await call('POST', '/v1/widget/messages', widgetKey, {
      channelId,
      sessionId,
      messages: [{ role: 'end_user', body: 'one' }],
    });
    expect(first.status).toBe(201);
    const conversationId = (first.json as { conversationId: string }).conversationId;
    await insertAgentMessage(conversationId, 'two', sessionId);
    const third = await call('POST', '/v1/widget/messages', widgetKey, {
      channelId,
      sessionId,
      messages: [{ role: 'end_user', body: 'three' }],
    });
    expect(third.status).toBe(201);

    const all = await call(
      'GET',
      `/v1/widget/messages?${qs({ channelId, sessionId })}`,
      widgetKey,
    );
    expect(all.status).toBe(200);
    const allBody = all.json as {
      messages: Array<{ body: string; role: string; at: string }>;
      hasMore: boolean;
      cursor: string | null;
    };
    expect(allBody.hasMore).toBe(false);
    expect(allBody.messages.map((m) => m.body)).toEqual(['one', 'two', 'three']);
    expect(allBody.messages.map((m) => m.role)).toEqual(['end_user', 'agent', 'end_user']);
    const times = allBody.messages.map((m) => Date.parse(m.at));
    for (let i = 1; i < times.length; i++) {
      expect(times[i]).toBeGreaterThanOrEqual(times[i - 1]!);
    }

    const after = await call(
      'GET',
      `/v1/widget/messages?${qs({ channelId, sessionId, since: allBody.cursor! })}`,
      widgetKey,
    );
    expect(after.status).toBe(200);
    const afterBody = after.json as { messages: Array<{ body: string }> };
    expect(afterBody.messages).toHaveLength(0);
  });

  it('hides a voice turn that transcribed no speech from the visitor', async () => {
    const sessionId = 'vis_no_speech';
    const first = await call('POST', '/v1/widget/messages', widgetKey, {
      channelId,
      sessionId,
      messages: [{ role: 'end_user', body: 'before the call' }],
    });
    expect(first.status).toBe(201);
    const conversationId = (first.json as { conversationId: string }).conversationId;

    await db.insert(schema.convMessages).values({
      orgId,
      conversationId,
      authorType: 'end_user',
      authorId: 'voice-user',
      body: '',
      internal: false,
      metadata: { threllCallId: 'call_widget_no_speech', voiceTurnIndex: 1, voiceNoSpeech: true },
    });

    const listed = await call(
      'GET',
      `/v1/widget/messages?${qs({ channelId, sessionId })}`,
      widgetKey,
    );
    expect(listed.status).toBe(200);
    const body = listed.json as { messages: Array<{ body: string }> };
    expect(body.messages.map((m) => m.body)).toEqual(['before the call']);
  });

  it('hides a voice turn still awaiting transcription and delivers it past the cursor once revised', async () => {
    const sessionId = 'vis_voice_pending';
    const first = await call('POST', '/v1/widget/messages', widgetKey, {
      channelId,
      sessionId,
      messages: [{ role: 'end_user', body: 'before the call' }],
    });
    expect(first.status).toBe(201);
    const conversationId = (first.json as { conversationId: string }).conversationId;

    const [pending] = await db
      .insert(schema.convMessages)
      .values({
        orgId,
        conversationId,
        authorType: 'end_user',
        authorId: 'voice-user',
        body: '',
        internal: false,
        metadata: { threllCallId: 'call_widget_pending', voiceTurnIndex: 1, voicePending: true },
      })
      .returning();

    const listed = await call(
      'GET',
      `/v1/widget/messages?${qs({ channelId, sessionId })}`,
      widgetKey,
    );
    expect(listed.status).toBe(200);
    const listedBody = listed.json as { messages: Array<{ body: string }>; cursor: string };
    expect(listedBody.messages.map((m) => m.body)).toEqual(['before the call']);

    await db
      .update(schema.convMessages)
      .set({
        body: 'I want to check my order.',
        metadata: { threllCallId: 'call_widget_pending', voiceTurnIndex: 1 },
        ingestedAt: sql`clock_timestamp()`,
      })
      .where(eq(schema.convMessages.id, pending!.id));

    const after = await call(
      'GET',
      `/v1/widget/messages?${qs({ channelId, sessionId, since: listedBody.cursor })}`,
      widgetKey,
    );
    expect(after.status).toBe(200);
    const afterBody = after.json as { messages: Array<{ id: string; body: string }> };
    expect(afterBody.messages.map((m) => [m.id, m.body])).toEqual([
      [pending!.id, 'I want to check my order.'],
    ]);
  });

  it('delivers a backdated message the cursor has already passed and sorts it by spoken time', async () => {
    const sessionId = 'vis_backdated';
    const first = await call('POST', '/v1/widget/messages', widgetKey, {
      channelId,
      sessionId,
      messages: [{ role: 'end_user', body: 'before the call' }],
    });
    expect(first.status).toBe(201);
    const conversationId = (first.json as { conversationId: string }).conversationId;

    const opened = await call(
      'GET',
      `/v1/widget/messages?${qs({ channelId, sessionId })}`,
      widgetKey,
    );
    const cursor = (opened.json as { cursor: string | null }).cursor!;

    const backdated = new Date(Date.parse(cursor) - 60_000);
    await db.insert(schema.convMessages).values({
      orgId,
      conversationId,
      authorType: 'agent',
      authorId: 'threll',
      body: 'spoken before the cursor',
      internal: false,
      createdAt: backdated,
    });

    const after = await call(
      'GET',
      `/v1/widget/messages?${qs({ channelId, sessionId, since: cursor })}`,
      widgetKey,
    );
    expect(after.status).toBe(200);
    const afterBody = after.json as { messages: Array<{ body: string }>; cursor: string | null };
    expect(afterBody.messages.map((m) => m.body)).toEqual(['spoken before the cursor']);
    expect(Date.parse(afterBody.cursor!)).toBeGreaterThan(Date.parse(cursor));

    const reloaded = await call(
      'GET',
      `/v1/widget/messages?${qs({ channelId, sessionId })}`,
      widgetKey,
    );
    const reloadedBody = reloaded.json as { messages: Array<{ body: string }> };
    expect(reloadedBody.messages.map((m) => m.body)).toEqual([
      'spoken before the cursor',
      'before the call',
    ]);
  });

  it('returns hasMore: true when the conversation has > 100 messages', async () => {
    const sessionId = 'vis_list_hasmore';
    const batch = Array.from({ length: 50 }, (_, i) => ({
      role: 'end_user' as const,
      body: `m${i}`,
    }));
    await call('POST', '/v1/widget/messages', widgetKey, {
      channelId,
      sessionId,
      messages: batch,
    });
    await call('POST', '/v1/widget/messages', widgetKey, {
      channelId,
      sessionId,
      messages: batch,
    });
    await call('POST', '/v1/widget/messages', widgetKey, {
      channelId,
      sessionId,
      messages: [{ role: 'end_user', body: 'final' }],
    });

    const res = await call(
      'GET',
      `/v1/widget/messages?${qs({ channelId, sessionId })}`,
      widgetKey,
    );
    expect(res.status).toBe(200);
    const body = res.json as { messages: unknown[]; hasMore: boolean };
    expect(body.messages).toHaveLength(100);
    expect(body.hasMore).toBe(true);
  });

  it('isolates GET responses by sessionId', async () => {
    const a = 'vis_list_isolate_a';
    const b = 'vis_list_isolate_b';
    await call('POST', '/v1/widget/messages', widgetKey, {
      channelId,
      sessionId: a,
      messages: [{ role: 'end_user', body: 'a-only' }],
    });
    await call('POST', '/v1/widget/messages', widgetKey, {
      channelId,
      sessionId: b,
      messages: [{ role: 'end_user', body: 'b-only' }],
    });
    const resA = await call(
      'GET',
      `/v1/widget/messages?${qs({ channelId, sessionId: a })}`,
      widgetKey,
    );
    const bodyA = resA.json as { messages: Array<{ body: string }> };
    expect(bodyA.messages.map((m) => m.body)).not.toContain('b-only');
    expect(bodyA.messages.map((m) => m.body)).toContain('a-only');
  });

  it('does not accept a sessionId supplied only in the query string', async () => {
    const sessionId = 'vis_query_only';
    await call('POST', '/v1/widget/messages', widgetKey, {
      channelId,
      sessionId,
      messages: [{ role: 'end_user', body: 'query-only-secret' }],
    });

    const queryOnly = await fetch(
      `${baseUrl}/v1/widget/messages?${qs({ channelId, sessionId })}`,
      {
        method: 'GET',
        headers: {
          Origin: 'https://customer.example',
          Authorization: `Bearer ${widgetKey}`,
        },
      },
    );
    const queryOnlyText = await queryOnly.text();
    expect(queryOnly.status).toBe(403);
    expect(queryOnlyText).not.toContain('query-only-secret');

    const viaHeader = await fetch(`${baseUrl}/v1/widget/messages?${qs({ channelId })}`, {
      method: 'GET',
      headers: {
        Origin: 'https://customer.example',
        Authorization: `Bearer ${widgetKey}`,
        'x-munin-session-id': sessionId,
      },
    });
    expect(viaHeader.status).toBe(200);
    const body = (await viaHeader.json()) as { messages: Array<{ body: string }> };
    expect(body.messages.map((m) => m.body)).toContain('query-only-secret');
  });

  it('returns empty when GET is verified but the contact is bound to a different externalId', async () => {
    const sessionId = 'vis_list_verified_mismatch';
    const otherExt = 'user_other';
    const otherHash = signHmac(otherExt, identityVerificationSecret);

    await call('POST', '/v1/widget/messages', widgetKey, {
      channelId,
      sessionId,
      verifiedExternalId: otherExt,
      userHash: otherHash,
      messages: [{ role: 'end_user', body: 'belongs to other' }],
    });

    const requesterExt = 'user_requester';
    const requesterHash = signHmac(requesterExt, identityVerificationSecret);
    const res = await call(
      'GET',
      `/v1/widget/messages?${qs({
        channelId,
        sessionId,
        verifiedExternalId: requesterExt,
        userHash: requesterHash,
      })}`,
      widgetKey,
    );
    expect(res.status).toBe(200);
    const body = res.json as { messages: unknown[] };
    expect(body.messages).toEqual([]);
  });

  it('rejects GET on partial / tampered identity attributes', async () => {
    const sessionId = 'vis_list_identity_bad';
    const partial = await call(
      'GET',
      `/v1/widget/messages?${qs({
        channelId,
        sessionId,
        verifiedExternalId: 'user_x',
      })}`,
      widgetKey,
    );
    expect(partial.status).toBe(403);

    const tampered = await call(
      'GET',
      `/v1/widget/messages?${qs({
        channelId,
        sessionId,
        verifiedExternalId: 'user_x',
        userHash: '0'.repeat(64),
      })}`,
      widgetKey,
    );
    expect(tampered.status).toBe(403);
  });

  it('rejects GET with a non-allowlisted Origin', async () => {
    const res = await call(
      'GET',
      `/v1/widget/messages?${qs({ channelId, sessionId: 'vis_list_origin_bad' })}`,
      widgetKey,
      undefined,
      { Origin: 'https://attacker.example' },
    );
    expect(res.status).toBe(403);
  });

  it('rejects GET when channelId in query does not match the widget keys binding', async () => {
    const second = await withClient(adminKey, async (c) => {
      return parseToolResult<{ id: string; widgetKey: string }>(
        await c.callTool({
          name: 'conv_create_widget_channel',
          arguments: {
            defaultAgentMode: 'auto',
            name: 'storefront-bot-list-other',
            originAllowlist: ['https://customer.example'],
          },
        }),
      );
    });
    const res = await call(
      'GET',
      `/v1/widget/messages?${qs({ channelId: second.id, sessionId: 'vis_other' })}`,
      widgetKey,
    );
    expect(res.status).toBe(403);
  });

  it('rejects GET with no auth or with admin key', async () => {
    const noAuth = await call(
      'GET',
      `/v1/widget/messages?${qs({ channelId, sessionId: 'vis_list_no_auth' })}`,
      null,
    );
    expect(noAuth.status).toBe(401);
    const admin = await call(
      'GET',
      `/v1/widget/messages?${qs({ channelId, sessionId: 'vis_list_admin' })}`,
      adminKey,
    );
    expect(admin.status).toBe(403);
  });

  it('accepts an end_user body of exactly 1000 chars and rejects 1001', async () => {
    const ok = await call('POST', '/v1/widget/messages', widgetKey, {
      channelId,
      sessionId: 'vis_charcap_ok',
      messages: [{ role: 'end_user', body: 'a'.repeat(1000) }],
    });
    expect(ok.status).toBe(201);

    const tooBig = await call('POST', '/v1/widget/messages', widgetKey, {
      channelId,
      sessionId: 'vis_charcap_over',
      messages: [{ role: 'end_user', body: 'a'.repeat(1001) }],
    });
    expect(tooBig.status).toBe(403);
    expect(JSON.stringify(tooBig.json)).toMatch(/exceeds 1000 chars|too_big/i);
  });

  it('rejects an end_user bodyHtml over 4000 chars', async () => {
    const tooBig = await call('POST', '/v1/widget/messages', widgetKey, {
      channelId,
      sessionId: 'vis_charcap_html',
      messages: [
        { role: 'end_user', body: 'short', bodyHtml: '<p>' + 'x'.repeat(4001) + '</p>' },
      ],
    });
    expect(tooBig.status).toBe(403);
  });

  it('shows a server-started conversation to its signed-in visitor with an unread count, and refuses anonymous end users', async () => {
    const externalId = `user_server_${Date.now()}`;
    const userHash = signHmac(externalId, identityVerificationSecret);
    await call('POST', '/v1/widget/messages', widgetKey, {
      channelId,
      sessionId: `vis_server_seed_${Date.now()}`,
      verifiedExternalId: externalId,
      userHash,
      messages: [{ role: 'end_user', body: 'earlier question' }],
    });
    await db.execute(sql`SELECT set_config('app.bypass_rls', 'on', false)`);
    const [endUser] = await db.select().from(schema.endUsers).where(and(eq(schema.endUsers.orgId, orgId), eq(schema.endUsers.externalId, externalId)));
    const [anon] = await db.insert(schema.endUsers).values({ orgId, externalId: `anon:vis_${Date.now()}` }).returning();
    const conv = app.get(ConvService);
    const actor = new ActorIdentity('system', 'journey-runtime', orgId, ['*'], ['admin']);
    const started = await db.transaction((tx) =>
      withContext({ db: tx, actor, correlationId: randomUUID() }, () =>
        conv.startWidgetConversation({
          channelId,
          endUserId: endUser!.id,
          body: 'Your trial ends Friday — want a hand setting up?',
          authorType: 'agent',
          authorId: 'journey-runtime',
        }),
      ),
    );
    await expect(
      db.transaction((tx) =>
        withContext({ db: tx, actor, correlationId: randomUUID() }, () =>
          conv.startWidgetConversation({ channelId, endUserId: anon!.id, body: 'Hei', authorType: 'system', authorId: 'journey-runtime' }),
        ),
      ),
    ).rejects.toThrow(/no verified widget identity/);

    const res = await call(
      'GET',
      `/v1/widget/conversations?${qs({ channelId, verifiedExternalId: externalId, userHash })}`,
      widgetKey,
    );
    const body = res.json as { conversations: Array<{ id: string; sessionId: string; unreadCount: number; preview: string }> };
    const server = body.conversations.find((c) => c.id === started.id)!;
    expect(server.sessionId).toMatch(/^srv_/);
    expect(server.preview).toContain('Your trial ends Friday');
    expect(server.unreadCount).toBe(1);
  });

  it('lists conversations for an identity-verified visitor across sessions', async () => {
    const externalId = `user_listconv_${Date.now()}`;
    const userHash = signHmac(externalId, identityVerificationSecret);
    const sidA = `vis_listconv_a_${Date.now()}`;
    const sidB = `vis_listconv_b_${Date.now()}`;
    await call('POST', '/v1/widget/messages', widgetKey, {
      channelId,
      sessionId: sidA,
      verifiedExternalId: externalId,
      userHash,
      messages: [{ role: 'end_user', body: 'first thread' }],
    });
    await call('POST', '/v1/widget/messages', widgetKey, {
      channelId,
      sessionId: sidB,
      verifiedExternalId: externalId,
      userHash,
      messages: [{ role: 'end_user', body: 'second thread' }],
    });

    const res = await call(
      'GET',
      `/v1/widget/conversations?${qs({
        channelId,
        verifiedExternalId: externalId,
        userHash,
      })}`,
      widgetKey,
    );
    expect(res.status).toBe(200);
    const body = res.json as { conversations: Array<{ sessionId: string; preview: string }> };
    const sids = body.conversations.map((c) => c.sessionId).sort();
    expect(sids).toEqual([sidA, sidB].sort());
    expect(body.conversations.find((c) => c.sessionId === sidA)!.preview).toBe('first thread');
  });

  it('lists conversations by anonymous sessionIds passed in the query', async () => {
    const sid = `vis_listconv_anon_${Date.now()}`;
    await call('POST', '/v1/widget/messages', widgetKey, {
      channelId,
      sessionId: sid,
      messages: [{ role: 'end_user', body: 'anonymous thread' }],
    });

    const res = await call(
      'GET',
      `/v1/widget/conversations?${qs({ channelId, sessionIds: sid })}`,
      widgetKey,
    );
    expect(res.status).toBe(200);
    const body = res.json as { conversations: Array<{ sessionId: string }> };
    expect(body.conversations.map((c) => c.sessionId)).toContain(sid);
  });

  it('returns empty when an anonymous caller passes no sessionIds', async () => {
    const res = await call(
      'GET',
      `/v1/widget/conversations?${qs({ channelId })}`,
      widgetKey,
    );
    expect(res.status).toBe(200);
    expect((res.json as { conversations: unknown[] }).conversations).toEqual([]);
  });

  it('falls back to the generic title when the only end-user turn is a silent voice call', async () => {
    const externalId = `user_no_speech_${Date.now()}`;
    const userHash = signHmac(externalId, identityVerificationSecret);
    const [endUser] = await db
      .insert(schema.endUsers)
      .values({ orgId, externalId })
      .returning();
    const conv = app.get(ConvService);
    const actor = new ActorIdentity('system', 'threll', orgId, ['*'], ['admin']);
    const started = await db.transaction((tx) =>
      withContext({ db: tx, actor, correlationId: randomUUID() }, () =>
        conv.startWidgetConversation({
          channelId,
          endUserId: endUser!.id,
          body: 'Hi, how can I help?',
          authorType: 'agent',
          authorId: 'threll',
        }),
      ),
    );
    await db.insert(schema.convMessages).values({
      orgId,
      conversationId: started.id,
      authorType: 'end_user',
      authorId: 'voice-user',
      body: '',
      internal: false,
      metadata: { threllCallId: 'call_no_speech_title', voiceTurnIndex: 1, voiceNoSpeech: true },
    });

    const res = await call(
      'GET',
      `/v1/widget/conversations?${qs({ channelId, verifiedExternalId: externalId, userHash })}`,
      widgetKey,
    );
    expect(res.status).toBe(200);
    const body = res.json as { conversations: Array<{ id: string; title: string }> };
    const server = body.conversations.find((c) => c.id === started.id)!;
    expect(server.title).toBe('Conversation');
  });

  it('patches the visitor email on the contact bound to the session', async () => {
    const sid = `vis_setemail_${Date.now()}`;
    await call('POST', '/v1/widget/messages', widgetKey, {
      channelId,
      sessionId: sid,
      messages: [{ role: 'end_user', body: 'pre-email' }],
    });

    const res = await call('PATCH', '/v1/widget/visitor', widgetKey, {
      channelId,
      sessionId: sid,
      email: 'set-mid-convo@example.com',
    });
    expect(res.status).toBe(200);
    const body = res.json as { email: string | null };
    expect(body.email).toBe('set-mid-convo@example.com');

    await db.execute(sql`SELECT set_config('app.bypass_rls', 'on', false)`);
    const contacts = await db
      .select({ email: schema.convContacts.email })
      .from(schema.convContacts)
      .where(
        and(
          eq(schema.convContacts.orgId, orgId),
          sql`${schema.convContacts.metadata}->>'sessionId' = ${sid}`,
        ),
      );
    expect(contacts[0]?.email).toBe('set-mid-convo@example.com');

    const endUsers = await db
      .select({ email: schema.endUsers.email, metadata: schema.endUsers.metadata })
      .from(schema.endUsers)
      .where(
        and(eq(schema.endUsers.orgId, orgId), eq(schema.endUsers.externalId, `anon:${sid}`)),
      );
    expect(endUsers[0]?.email).toBe('set-mid-convo@example.com');
    expect(endUsers[0]?.metadata).toMatchObject({ anonymous: true, emailSource: 'visitor' });
  });

  it('accepts a visitor email another identity already holds, without writing it to this one', async () => {
    const taken = `shared.desk.${Date.now()}@example.com`;
    const holder = `user_holder_${Date.now()}`;
    await call('POST', '/v1/widget/messages', widgetKey, {
      channelId,
      sessionId: `vis_holder_${Date.now()}`,
      verifiedExternalId: holder,
      userHash: signHmac(holder, identityVerificationSecret),
      visitor: { email: taken },
      messages: [{ role: 'end_user', body: 'first' }],
    });

    const sid = `vis_setemail_taken_${Date.now()}`;
    await call('POST', '/v1/widget/messages', widgetKey, {
      channelId,
      sessionId: sid,
      messages: [{ role: 'end_user', body: 'pre-email' }],
    });

    const res = await call('PATCH', '/v1/widget/visitor', widgetKey, {
      channelId,
      sessionId: sid,
      email: taken,
    });
    expect(res.status).toBe(200);
    expect((res.json as { email: string | null }).email).toBe(taken);

    await db.execute(sql`SELECT set_config('app.bypass_rls', 'on', false)`);
    const contacts = await db
      .select({ email: schema.convContacts.email })
      .from(schema.convContacts)
      .where(
        and(
          eq(schema.convContacts.orgId, orgId),
          sql`${schema.convContacts.metadata}->>'sessionId' = ${sid}`,
        ),
      );
    expect(contacts[0]?.email).toBe(taken);

    const endUsers = await db
      .select({ email: schema.endUsers.email })
      .from(schema.endUsers)
      .where(and(eq(schema.endUsers.orgId, orgId), eq(schema.endUsers.externalId, `anon:${sid}`)));
    expect(endUsers[0]?.email).toBeNull();

    const holderRows = await db
      .select({ email: schema.endUsers.email })
      .from(schema.endUsers)
      .where(and(eq(schema.endUsers.orgId, orgId), eq(schema.endUsers.externalId, holder)));
    expect(holderRows[0]?.email).toBe(taken);
  });

  it('rejects PATCH /visitor on a claimed session from a caller presenting no identity', async () => {
    const sid = `vis_owned_${Date.now()}`;
    const externalId = `user_owned_${Date.now()}`;
    const userHash = signHmac(externalId, identityVerificationSecret);
    await call('POST', '/v1/widget/messages', widgetKey, {
      channelId,
      sessionId: sid,
      verifiedExternalId: externalId,
      userHash,
      visitor: { email: 'owner@example.com' },
      messages: [{ role: 'end_user', body: 'mine' }],
    });

    const res = await call('PATCH', '/v1/widget/visitor', widgetKey, {
      channelId,
      sessionId: sid,
      email: 'attacker@example.com',
    });
    expect(res.status).toBe(403);

    await db.execute(sql`SELECT set_config('app.bypass_rls', 'on', false)`);
    const contacts = await db
      .select({ email: schema.convContacts.email })
      .from(schema.convContacts)
      .where(
        and(
          eq(schema.convContacts.orgId, orgId),
          sql`${schema.convContacts.metadata}->>'externalId' = ${externalId}`,
        ),
      );
    expect(contacts[0]?.email).toBe('owner@example.com');
  });

  it('allows PATCH /visitor on a claimed session from the identity that owns it', async () => {
    const sid = `vis_owner_ok_${Date.now()}`;
    const externalId = `user_owner_ok_${Date.now()}`;
    const userHash = signHmac(externalId, identityVerificationSecret);
    await call('POST', '/v1/widget/messages', widgetKey, {
      channelId,
      sessionId: sid,
      verifiedExternalId: externalId,
      userHash,
      messages: [{ role: 'end_user', body: 'mine' }],
    });

    const res = await call('PATCH', '/v1/widget/visitor', widgetKey, {
      channelId,
      sessionId: sid,
      verifiedExternalId: externalId,
      userHash,
      email: 'owner-updated@example.com',
    });
    expect(res.status).toBe(200);
    expect((res.json as { email: string | null }).email).toBe('owner-updated@example.com');
  });

  it('still allows PATCH /visitor on an unclaimed anonymous session', async () => {
    const sid = `vis_anon_ok_${Date.now()}`;
    await call('POST', '/v1/widget/messages', widgetKey, {
      channelId,
      sessionId: sid,
      messages: [{ role: 'end_user', body: 'anon' }],
    });

    const res = await call('PATCH', '/v1/widget/visitor', widgetKey, {
      channelId,
      sessionId: sid,
      email: 'anon-ok@example.com',
    });
    expect(res.status).toBe(200);
    expect((res.json as { email: string | null }).email).toBe('anon-ok@example.com');
  });

  describe('a signed-in session reused by an anonymous visitor on the same browser', () => {
    let channelId: string;
    let widgetKey: string;
    let identityVerificationSecret: string;

    beforeAll(async () => {
      const created = await withClient(adminKey, async (c) =>
        parseToolResult<{ id: string; widgetKey: string; identityVerificationSecret: string }>(
          await c.callTool({
            name: 'conv_create_widget_channel',
            arguments: {
              defaultAgentMode: 'auto',
              name: 'shared-browser-bot',
              originAllowlist: ['https://customer.example'],
            },
          }),
        ),
      );
      channelId = created.id;
      widgetKey = created.widgetKey;
      identityVerificationSecret = created.identityVerificationSecret;
    });

    async function claimedSession(tag: string): Promise<{ sid: string; externalId: string }> {
      const sid = `vis_shared_${tag}_${Date.now()}`;
      const externalId = `user_shared_${tag}_${Date.now()}`;
      const res = await call('POST', '/v1/widget/messages', widgetKey, {
        channelId,
        sessionId: sid,
        verifiedExternalId: externalId,
        userHash: signHmac(externalId, identityVerificationSecret),
        messages: [{ role: 'end_user', body: 'my order number is 1234' }],
      });
      expect(res.status).toBe(201);
      return { sid, externalId };
    }

    it('hides the messages from GET /messages', async () => {
      const { sid } = await claimedSession('get');
      const res = await call('GET', `/v1/widget/messages?${qs({ channelId, sessionId: sid })}`, widgetKey);
      expect(res.status).toBe(200);
      expect(res.json).toEqual({ messages: [], hasMore: false, cursor: null, conversation: null });
    });

    it('leaves the claimed session out of GET /conversations while still listing anonymous ones', async () => {
      const { sid } = await claimedSession('list');
      const anonSid = `vis_shared_anon_${Date.now()}`;
      await call('POST', '/v1/widget/messages', widgetKey, {
        channelId,
        sessionId: anonSid,
        messages: [{ role: 'end_user', body: 'anonymous question' }],
      });
      const res = await call(
        'GET',
        `/v1/widget/conversations?${qs({ channelId, sessionIds: `${sid},${anonSid}` })}`,
        widgetKey,
      );
      expect(res.status).toBe(200);
      const sessionIds = (res.json as { conversations: Array<{ sessionId: string }> }).conversations.map(
        (c) => c.sessionId,
      );
      expect(sessionIds).toEqual([anonSid]);
    });

    it('refuses to post into it, so nobody writes as the signed-in contact', async () => {
      const { sid } = await claimedSession('post');
      const res = await call('POST', '/v1/widget/messages', widgetKey, {
        channelId,
        sessionId: sid,
        messages: [{ role: 'end_user', body: 'injected' }],
      });
      expect(res.status).toBe(403);
      expect((res.json as { message: string }).message).toBe('conversation_identity_mismatch');

      await db.execute(sql`SELECT set_config('app.bypass_rls', 'on', false)`);
      const bodies = await db
        .select({ body: schema.convMessages.body })
        .from(schema.convMessages)
        .innerJoin(
          schema.convConversations,
          eq(schema.convConversations.id, schema.convMessages.conversationId),
        )
        .where(sql`${schema.convConversations.metadata}->>'sessionId' = ${sid}`);
      expect(bodies.map((b) => b.body)).not.toContain('injected');
    });

    it('refuses to reopen it through POST /conversations', async () => {
      const { sid } = await claimedSession('start');
      const res = await call('POST', '/v1/widget/conversations', widgetKey, {
        channelId,
        sessionId: sid,
      });
      expect(res.status).toBe(403);
      expect((res.json as { message: string }).message).toBe('conversation_identity_mismatch');
    });

    it('still lets the signed-in owner read the session', async () => {
      const { sid, externalId } = await claimedSession('owner');
      const res = await call(
        'GET',
        `/v1/widget/messages?${qs({
          channelId,
          sessionId: sid,
          verifiedExternalId: externalId,
          userHash: signHmac(externalId, identityVerificationSecret),
        })}`,
        widgetKey,
      );
      expect((res.json as { messages: Array<{ body: string }> }).messages.map((m) => m.body)).toEqual([
        'my order number is 1234',
      ]);
    });

    it('ignores an externalId an anonymous visitor puts in visitor.metadata', async () => {
      const victim = `user_forged_${Date.now()}`;
      const sid = `vis_forged_${Date.now()}`;
      const res = await call('POST', '/v1/widget/messages', widgetKey, {
        channelId,
        sessionId: sid,
        visitor: { metadata: { externalId: victim, plan: 'pro' } },
        messages: [{ role: 'end_user', body: 'pretending' }],
      });
      expect(res.status).toBe(201);

      await db.execute(sql`SELECT set_config('app.bypass_rls', 'on', false)`);
      const [contact] = await db
        .select({ metadata: schema.convContacts.metadata })
        .from(schema.convContacts)
        .where(
          and(
            eq(schema.convContacts.orgId, orgId),
            sql`${schema.convContacts.metadata}->>'sessionId' = ${sid}`,
          ),
        );
      expect(contact?.metadata).toMatchObject({ sessionId: sid, plan: 'pro' });
      expect((contact?.metadata as { externalId?: string }).externalId).toBeUndefined();

      const victimList = await call(
        'GET',
        `/v1/widget/conversations?${qs({
          channelId,
          verifiedExternalId: victim,
          userHash: signHmac(victim, identityVerificationSecret),
        })}`,
        widgetKey,
      );
      expect((victimList.json as { conversations: unknown[] }).conversations).toEqual([]);
    });

    it('gives an anonymous visitor its own contact when it types a signed-in contact\'s email', async () => {
      const externalId = `user_email_owner_${Date.now()}`;
      const email = `owner-${Date.now()}@example.com`;
      await call('POST', '/v1/widget/messages', widgetKey, {
        channelId,
        sessionId: `vis_email_owner_${Date.now()}`,
        verifiedExternalId: externalId,
        userHash: signHmac(externalId, identityVerificationSecret),
        visitor: { email },
        messages: [{ role: 'end_user', body: 'owner' }],
      });

      const anonSid = `vis_email_anon_${Date.now()}`;
      const res = await call('POST', '/v1/widget/messages', widgetKey, {
        channelId,
        sessionId: anonSid,
        visitor: { email },
        messages: [{ role: 'end_user', body: 'same email, not signed in' }],
      });
      expect(res.status).toBe(201);
      const ownerContact = await db
        .select({ id: schema.convContacts.id })
        .from(schema.convContacts)
        .where(sql`${schema.convContacts.metadata}->>'externalId' = ${externalId}`);
      expect((res.json as { contactId: string }).contactId).not.toBe(ownerContact[0]!.id);

      const own = await call(
        'GET',
        `/v1/widget/messages?${qs({ channelId, sessionId: anonSid })}`,
        widgetKey,
      );
      expect((own.json as { messages: Array<{ body: string }> }).messages.map((m) => m.body)).toEqual([
        'same email, not signed in',
      ]);
    });
  });

  describe('contacts shared between chat and email', () => {
    let channelId: string;
    let widgetKey: string;

    beforeAll(async () => {
      const created = await withClient(adminKey, async (c) =>
        parseToolResult<{ id: string; widgetKey: string }>(
          await c.callTool({
            name: 'conv_create_widget_channel',
            arguments: {
              defaultAgentMode: 'auto',
              name: 'contact-matching-bot',
              originAllowlist: ['https://customer.example'],
            },
          }),
        ),
      );
      channelId = created.id;
      widgetKey = created.widgetKey;
    });

    async function emailContact(email: string): Promise<string> {
      await db.execute(sql`SELECT set_config('app.bypass_rls', 'on', false)`);
      const [row] = await db
        .insert(schema.convContacts)
        .values({ orgId, email, name: 'Kari Nordmann', metadata: {} })
        .returning({ id: schema.convContacts.id });
      return row!.id;
    }

    it('gives a chat visitor its own contact when an email contact has the same address', async () => {
      const email = `kari-${Date.now()}@example.com`;
      const existing = await emailContact(email);
      const sid = `vis_own_contact_${Date.now()}`;
      const res = await call('POST', '/v1/widget/messages', widgetKey, {
        channelId,
        sessionId: sid,
        visitor: { email },
        messages: [{ role: 'end_user', body: 'hei' }],
      });
      expect(res.status).toBe(201);
      expect((res.json as { contactId: string }).contactId).not.toBe(existing);

      const patched = await call('PATCH', '/v1/widget/visitor', widgetKey, {
        channelId,
        sessionId: sid,
        email: `new-${Date.now()}@example.com`,
      });
      expect(patched.status).toBe(200);
      const [after] = await db
        .select({ email: schema.convContacts.email, name: schema.convContacts.name })
        .from(schema.convContacts)
        .where(eq(schema.convContacts.id, existing));
      expect(after).toEqual({ email, name: 'Kari Nordmann' });
    });

    it('refuses to read or change a contact that did not come from the session', async () => {
      const sid = `vis_foreign_contact_${Date.now()}`;
      const started = await call('POST', '/v1/widget/messages', widgetKey, {
        channelId,
        sessionId: sid,
        messages: [{ role: 'end_user', body: 'hei' }],
      });
      const email = `foreign-${Date.now()}@example.com`;
      const existing = await emailContact(email);
      await db
        .update(schema.convConversations)
        .set({ contactId: existing })
        .where(
          eq(
            schema.convConversations.id,
            (started.json as { conversationId: string }).conversationId,
          ),
        );
      for (const change of [{}, { email: `other-${Date.now()}@example.com` }]) {
        const res = await call('PATCH', '/v1/widget/visitor', widgetKey, {
          channelId,
          sessionId: sid,
          ...change,
        });
        expect(res.status).toBe(403);
      }
      const [after] = await db
        .select({ email: schema.convContacts.email })
        .from(schema.convContacts)
        .where(eq(schema.convContacts.id, existing));
      expect(after!.email).toBe(email);
    });

    it('keeps one contact for a returning browser that gives the same address', async () => {
      const email = `return-${Date.now()}@example.com`;
      const visitorId = `v_${Date.now()}`;
      const contactIds: string[] = [];
      for (const n of [1, 2]) {
        const res = await call('POST', '/v1/widget/messages', widgetKey, {
          channelId,
          sessionId: `vis_return_${n}_${Date.now()}`,
          visitorId,
          visitor: { email },
          messages: [{ role: 'end_user', body: `visit ${n}` }],
        });
        contactIds.push((res.json as { contactId: string }).contactId);
      }
      expect(contactIds[0]).toBe(contactIds[1]);
    });
  });

  it('rejects PATCH /visitor with mismatched channelId', async () => {
    const res = await call('PATCH', '/v1/widget/visitor', widgetKey, {
      channelId: 'cch_nonexistent',
      sessionId: 'sid_x',
      email: 'x@example.com',
    });
    expect(res.status).toBe(403);
  });

  it('returns authorKind and authorName on listed agent messages', async () => {
    const sid = `vis_author_${Date.now()}`;
    const first = await call('POST', '/v1/widget/messages', widgetKey, {
      channelId,
      sessionId: sid,
      messages: [{ role: 'end_user', body: 'help' }],
    });
    expect(first.status).toBe(201);
    await insertAgentMessage((first.json as { conversationId: string }).conversationId, 'sure thing', sid);
    const res = await call(
      'GET',
      `/v1/widget/messages?${qs({ channelId, sessionId: sid })}`,
      widgetKey,
    );
    expect(res.status).toBe(200);
    const body = res.json as {
      messages: Array<{ role: string; authorKind: string | null; authorName: string | null }>;
      conversation: { status: string } | null;
    };
    const agent = body.messages.find((m) => m.role === 'agent')!;
    expect(agent.authorKind).toBe('ai');
    expect(agent.authorName).toBe('Munin');
    expect(body.conversation?.status).toBe('open');
  });

  it('uses the configured assistants.name for agent authorName when set', async () => {
    await db
      .insert(schema.assistants)
      .values({ orgId, name: 'Jens' })
      .onConflictDoUpdate({
        target: schema.assistants.orgId,
        set: { name: 'Jens', updatedAt: new Date() },
      });
    try {
      const sid = `vis_assistant_${Date.now()}`;
      const first = await call('POST', '/v1/widget/messages', widgetKey, {
        channelId,
        sessionId: sid,
        messages: [{ role: 'end_user', body: 'hi' }],
      });
      expect(first.status).toBe(201);
      await insertAgentMessage((first.json as { conversationId: string }).conversationId, 'hello there', sid);
      const res = await call(
        'GET',
        `/v1/widget/messages?${qs({ channelId, sessionId: sid })}`,
        widgetKey,
      );
      const body = res.json as {
        messages: Array<{ role: string; authorName: string | null }>;
      };
      const agent = body.messages.find((m) => m.role === 'agent')!;
      expect(agent.authorName).toBe('Jens');
    } finally {
      await db.delete(schema.assistants).where(eq(schema.assistants.orgId, orgId));
    }
  });

  it('carries the configured assistants.name as conversation.agentName', async () => {
    await db
      .insert(schema.assistants)
      .values({ orgId, name: 'Thea' })
      .onConflictDoUpdate({
        target: schema.assistants.orgId,
        set: { name: 'Thea', updatedAt: new Date() },
      });
    try {
      const sid = `vis_envelope_name_${Date.now()}`;
      const first = await call('POST', '/v1/widget/messages', widgetKey, {
        channelId,
        sessionId: sid,
        messages: [{ role: 'end_user', body: 'hi' }],
      });
      expect(first.status).toBe(201);
      await insertAgentMessage(
        (first.json as { conversationId: string }).conversationId,
        'hello there',
        sid,
      );
      const res = await call(
        'GET',
        `/v1/widget/messages?${qs({ channelId, sessionId: sid })}`,
        widgetKey,
      );
      const body = res.json as { conversation: { agentName: string | null } | null };
      expect(body.conversation?.agentName).toBe('Thea');
    } finally {
      await db.delete(schema.assistants).where(eq(schema.assistants.orgId, orgId));
    }
  });

  it('carries conversation.agentName before the agent has replied', async () => {
    await db
      .insert(schema.assistants)
      .values({ orgId, name: 'Thea' })
      .onConflictDoUpdate({
        target: schema.assistants.orgId,
        set: { name: 'Thea', updatedAt: new Date() },
      });
    try {
      const sid = `vis_envelope_early_${Date.now()}`;
      const first = await call('POST', '/v1/widget/messages', widgetKey, {
        channelId,
        sessionId: sid,
        messages: [{ role: 'end_user', body: 'hi' }],
      });
      expect(first.status).toBe(201);
      const res = await call(
        'GET',
        `/v1/widget/messages?${qs({ channelId, sessionId: sid })}`,
        widgetKey,
      );
      const body = res.json as {
        messages: Array<{ role: string }>;
        conversation: { agentName: string | null } | null;
      };
      expect(body.messages.some((m) => m.role === 'agent')).toBe(false);
      expect(body.conversation?.agentName).toBe('Thea');
    } finally {
      await db.delete(schema.assistants).where(eq(schema.assistants.orgId, orgId));
    }
  });

  it('returns first-name only for human-author messages', async () => {
    const [op] = await db
      .insert(schema.users)
      .values({ email: `widget-op-${Date.now()}@example.test`, name: 'Maja Hansen' })
      .returning();
    const opId = op!.id;
    try {
      const sid = `vis_human_${Date.now()}`;
      await call('POST', '/v1/widget/messages', widgetKey, {
        channelId,
        sessionId: sid,
        messages: [{ role: 'end_user', body: 'hi' }],
      });
      const conv = (
        await db
          .select({ id: schema.convConversations.id })
          .from(schema.convConversations)
          .where(
            and(
              eq(schema.convConversations.orgId, orgId),
              sql`${schema.convConversations.metadata}->>'sessionId' = ${sid}`,
            ),
          )
          .limit(1)
      )[0]!;
      await db.insert(schema.convMessages).values({
        orgId,
        conversationId: conv.id,
        authorType: 'user',
        authorId: opId,
        body: 'Hi — Maja here, let me look.',
      });

      const res = await call(
        'GET',
        `/v1/widget/messages?${qs({ channelId, sessionId: sid })}`,
        widgetKey,
      );
      const body = res.json as {
        messages: Array<{ role: string; authorKind: string | null; authorName: string | null }>;
      };
      const human = body.messages.find((m) => m.authorKind === 'human')!;
      expect(human.authorName).toBe('Maja');
    } finally {
      await db
        .delete(schema.convMessages)
        .where(and(eq(schema.convMessages.orgId, orgId), eq(schema.convMessages.authorId, opId)));
      await db.delete(schema.users).where(eq(schema.users.id, opId));
    }
  });

  it('returns readAt on listed messages, null until a conv_message_reads row exists', async () => {
    const sid = `vis_read_${Date.now()}`;
    const first = await call('POST', '/v1/widget/messages', widgetKey, {
      channelId,
      sessionId: sid,
      messages: [{ role: 'end_user', body: 'hello there' }],
    });
    expect(first.status).toBe(201);
    await insertAgentMessage(
      (first.json as { conversationId: string }).conversationId,
      'an agent reply for read-state test',
      sid,
    );

    const firstRes = await call(
      'GET',
      `/v1/widget/messages?${qs({ channelId, sessionId: sid })}`,
      widgetKey,
    );
    const firstBody = firstRes.json as {
      messages: Array<{ id: string; role: string; readAt: string | null }>;
    };
    for (const m of firstBody.messages) expect(m.readAt).toBeNull();

    const agent = firstBody.messages.find((m) => m.role === 'agent')!;
    expect(agent).toBeDefined();

    const conv = (
      await db
        .select({ id: schema.convConversations.id, endUserId: schema.convConversations.endUserId })
        .from(schema.convConversations)
        .where(
          and(
            eq(schema.convConversations.orgId, orgId),
            sql`${schema.convConversations.metadata}->>'sessionId' = ${sid}`,
          ),
        )
        .limit(1)
    )[0]!;
    await db.insert(schema.convMessageReads).values({
      orgId,
      conversationId: conv.id,
      messageId: agent.id,
      endUserId: conv.endUserId!,
    });

    const secondRes = await call(
      'GET',
      `/v1/widget/messages?${qs({ channelId, sessionId: sid })}`,
      widgetKey,
    );
    const secondBody = secondRes.json as {
      messages: Array<{ id: string; role: string; readAt: string | null }>;
    };
    const markedAgent = secondBody.messages.find((m) => m.id === agent.id)!;
    expect(markedAgent.readAt).not.toBeNull();
    const visitorMsg = secondBody.messages.find((m) => m.role === 'end_user')!;
    expect(visitorMsg.readAt).toBeNull();
  });

  it('redirects GET /widget.js to the current hashed bundle with a short revalidate cache', async () => {
    const res = await fetch(`${baseUrl}/widget.js`, { method: 'GET', redirect: 'manual' });
    expect(res.status).toBe(302);
    expect(res.headers.get('location')).toBe(`/widget/${FIXTURE_BUNDLE}`);
    expect(res.headers.get('cache-control')).toContain('max-age=300');
    expect(res.headers.get('cache-control')).toContain('must-revalidate');
    expect(res.headers.get('access-control-allow-origin')).toBe('*');
  });

  it('serves /widget/<sha>.js with immutable cache and JS content-type', async () => {
    const res = await fetch(`${baseUrl}/widget/${FIXTURE_BUNDLE}`);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('application/javascript');
    expect(res.headers.get('cache-control')).toContain('immutable');
    expect(res.headers.get('cache-control')).toContain('max-age=31536000');
    expect(res.headers.get('access-control-allow-origin')).toBe('*');
    const body = await res.text();
    expect(body).toBe(FIXTURE_BUNDLE_BODY);
  });

  it('serves the sourcemap with a JSON content-type', async () => {
    const res = await fetch(`${baseUrl}/widget/${FIXTURE_BUNDLE}.map`);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('application/json');
  });

  it('rejects non-hex hashed paths with 404', async () => {
    const res = await fetch(`${baseUrl}/widget/widget.zzzzzzzzzzzz.js`);
    expect(res.status).toBe(404);
  });

  it('rejects path traversal under /widget/', async () => {
    const res = await fetch(`${baseUrl}/widget/..%2Fmanifest.json`);
    expect(res.status).toBe(404);
  });

  it('serves 503 on /widget.js when the manifest is removed', async () => {
    const manifestPath = join(widgetAssetDir, 'manifest.json');
    unlinkSync(manifestPath);
    try {
      const res = await fetch(`${baseUrl}/widget.js`, { method: 'GET', redirect: 'manual' });
      expect(res.status).toBe(503);
      expect(res.headers.get('cache-control')).toBe('no-store');
    } finally {
      writeFileSync(
        manifestPath,
        JSON.stringify({
          current: FIXTURE_BUNDLE,
          sha: FIXTURE_SHA,
          builtAt: new Date().toISOString(),
        }),
      );
    }
  });
});

function qs(params: Record<string, string | undefined>): string {
  const u = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined) u.set(k, v);
  }
  return u.toString();
}

function parseToolResult<T>(result: unknown): T {
  const r = result as { content?: Array<{ type: string; text?: string }>; isError?: boolean };
  if (r.isError) throw new Error(`tool error: ${JSON.stringify(r)}`);
  const text = r.content?.find((c) => c.type === 'text')?.text;
  if (!text) throw new Error('tool result had no text content');
  return JSON.parse(text) as T;
}

async function waitFor(check: () => Promise<boolean>, timeoutMs = 2000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await check()) return;
    await new Promise((r) => setTimeout(r, 25));
  }
  throw new Error(`waitFor timeout after ${timeoutMs}ms`);
}
