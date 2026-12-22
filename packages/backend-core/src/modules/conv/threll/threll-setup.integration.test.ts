import 'reflect-metadata';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { eq, sql } from 'drizzle-orm';
import { ActorIdentity, withContext, type RequestContext } from '@getmunin/core';
import { createDb, runMigrations, schema } from '@getmunin/db';
import { THRELL_CONFIRM_CODE_TOOL, type SaveThrellSetupBodyT } from '@getmunin/types';
import { AppModule } from '../../../app.module.ts';
import { createApp } from '../../../bootstrap-app.ts';
import { ConnectorsService } from '../../connectors/connectors.service.ts';
import { listExternalMcpEndpoints } from '../../connectors/external-mcp.ts';
import { ChannelAdminService } from '../channels/channel-admin.service.ts';
import { ThrellSetupService } from './threll-setup.service.ts';
import { ThrellService } from './threll.service.ts';

const TEST_URL = process.env.TEST_DATABASE_URL;
const LOOKUP = 'calendar__find_times';
const BOTH: SaveThrellSetupBodyT = { apiKey: 'key-acme', phone: true, tools: [LOOKUP] };

class FakeThrell {
  keys = new Set(['key-acme', 'key-acme-2']);
  workers = new Map([
    ['wrk_nora', 'Nora'],
    ['wrk_jonas', 'Jonas'],
  ]);
  webhooks = new Map<string, { workerId: string; url: string }>();
  connections = new Map<string, { workerId: string; muninOrgId: string }>();
  setup = {
    tools: [
      { name: LOOKUP, title: 'Find times', description: null, readOnly: true, needsVerification: false },
      {
        name: `calendar__${'x'.repeat(70)}`,
        title: 'Too long to call',
        description: null,
        readOnly: true,
        needsVerification: false,
      },
    ],
    vipps: {
      connected: false,
      birthDate: 'not_needed',
      callbackUrl: 'https://threll.example.com/verify/callback',
      lastLoginAt: null,
    },
    links: {
      integrations: 'https://threll.example.com/integrations',
      vipps: 'https://threll.example.com/integrations/vipps',
    },
  };

  handle(url: URL, init: RequestInit | undefined): Response {
    const method = init?.method ?? 'GET';
    const body =
      typeof init?.body === 'string' ? (JSON.parse(init.body) as Record<string, string>) : {};
    const key = new Headers(init?.headers).get('x-api-key') ?? '';
    if (!this.keys.has(key)) return json(401, {});
    const path = url.pathname.replace('/v1/accounts/', '');
    if (path === 'current') return json(200, { id: 'acc_acme', name: 'Acme' });
    const [accountId, resource, id, sub] = path.split('/');
    if (accountId !== 'acc_acme') return json(404, {});
    if (resource === 'webhook-subscriptions') return this.webhook(method, id, body);
    if (resource === 'munin-connections') {
      return this.connections.delete(id!) ? new Response(null, { status: 204 }) : json(404, {});
    }
    if (resource !== 'workers') return json(404, {});
    if (!id) return json(200, { workers: [...this.workers].map(([wid, name]) => ({ id: wid, name })) });
    if (!this.workers.has(id)) return json(404, {});
    if (sub === 'munin-setup') return json(200, this.setup);
    if (sub === 'munin-connections') {
      const connectionId = randomUUID();
      this.connections.set(connectionId, { workerId: id, muninOrgId: body.muninOrgId! });
      return json(201, {
        id: connectionId,
        url: 'https://mcp.threll.example.com',
        token: `token-${connectionId}`,
      });
    }
    return json(200, { id, name: this.workers.get(id) });
  }

  private webhook(method: string, id: string | undefined, body: Record<string, string>): Response {
    if (method === 'DELETE') {
      this.webhooks.delete(id!);
      return new Response(null, { status: 204 });
    }
    if (method === 'POST') {
      const webhookId = randomUUID();
      this.webhooks.set(webhookId, { workerId: body.workerId!, url: body.url! });
      return json(201, { id: webhookId, signingSecret: `whsec_${webhookId}` });
    }
    return json(200, {
      subscriptions: [...this.webhooks].map(([webhookId, hook]) => ({
        id: webhookId,
        eventType: '*',
        enabled: true,
        ...hook,
      })),
    });
  }
}

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

(TEST_URL ? describe : describe.skip)('Threll setup integration', () => {
  let app: INestApplication;
  let db: ReturnType<typeof createDb>;
  let setups: ThrellSetupService;
  let threll: FakeThrell;
  let orgId: string;

  beforeAll(async () => {
    process.env.MUNIN_AUTH_SECRET ??= 'test-secret-do-not-use-in-prod-it-must-be-32-chars';
    process.env.MUNIN_KEY_PEPPER ??= 'test-pepper';
    process.env.MUNIN_ENCRYPTION_KEY ??=
      'dGVzdC1lbmNyeXB0aW9uLWtleS1tdXN0LWJlLWxvbmctZW5vdWdoLWZvci1wZ2NyeXB0bw==';
    process.env.MUNIN_EMBEDDING_PROVIDER = 'stub';
    process.env.MUNIN_MAIL_PROVIDER = 'stub';
    process.env.MUNIN_WEBHOOK_WORKER_DISABLED = '1';
    process.env.MUNIN_CMS_SCHEDULE_WORKER_DISABLED = '1';
    process.env.MUNIN_API_URL = 'https://munin.example';

    await runMigrations(TEST_URL!);
    process.env.DATABASE_URL = TEST_URL!.replace(
      /(postgres(?:ql)?:\/\/)[^:@]+:[^@]+@/,
      '$1munin_app:munin_app@',
    );
    db = createDb(TEST_URL!, { serviceRole: true });
    await db.execute(sql`SELECT set_config('app.bypass_rls', 'on', false)`);
    app = await createApp(AppModule, { logger: false });
    await app.init();
    setups = app.get(ThrellSetupService);
  });

  beforeEach(async () => {
    threll = new FakeThrell();
    vi.stubGlobal('fetch', (input: string | URL, init?: RequestInit) => {
      const url = new URL(input);
      if (url.host !== 'api.threll.io') throw new Error(`unexpected request to ${url.host}`);
      return Promise.resolve(threll.handle(url, init));
    });
    const [org] = await db.insert(schema.orgs).values({ name: 'Acme' }).returning();
    orgId = org!.id;
  });

  afterEach(async () => {
    vi.unstubAllGlobals();
    await db.delete(schema.orgs).where(eq(schema.orgs.id, orgId));
  });

  afterAll(async () => {
    if (app) await app.close();
  });

  function asAdmin<T>(fn: () => Promise<T>): Promise<T> {
    return db.transaction(async (tx) => {
      await tx.execute(sql`SELECT set_config('app.bypass_rls', 'off', true)`);
      await tx.execute(sql`SELECT set_config('app.org_id', ${orgId}, true)`);
      const actor = new ActorIdentity('user', 'usr_test', orgId, ['*'], ['admin']);
      const ctx: RequestContext = { db: tx, actor, correlationId: randomUUID() };
      return withContext(ctx, fn);
    });
  }

  const save = (workerId: string, input: SaveThrellSetupBodyT) =>
    asAdmin(() => setups.save(workerId, input));
  const list = () => asAdmin(() => setups.list());
  const connectedWorkers = () => [...threll.connections.values()].map((c) => c.workerId);
  const webhookWorkers = () => [...threll.webhooks.values()].map((w) => w.workerId);

  async function endpoints() {
    const [endUser] = await db
      .insert(schema.endUsers)
      .values({ orgId, externalId: randomUUID(), email: 'kari@example.com' })
      .returning();
    return listExternalMcpEndpoints(db, { orgId, endUserId: endUser!.id, conversationId: null });
  }

  it('sets up phone, chat and email with one key', async () => {
    const saved = await save('wrk_nora', BOTH);

    expect(saved).toMatchObject({
      id: 'wrk_nora',
      name: 'Nora',
      accountName: 'Acme',
      phone: { active: true },
      chatEmail: { tools: [LOOKUP, THRELL_CONFIRM_CODE_TOOL], lastTestError: null },
    });
    expect(await list()).toEqual([saved]);
    expect([...threll.connections.values()]).toEqual([{ workerId: 'wrk_nora', muninOrgId: orgId }]);
    expect(webhookWorkers()).toEqual(['wrk_nora']);
  });

  it('hands the agents a connection they can use, with the token Threll gave', async () => {
    await save('wrk_nora', { ...BOTH, phone: false });

    const [endpoint] = await endpoints();
    const [remoteId] = [...threll.connections.keys()];
    expect(endpoint).toMatchObject({
      name: 'Threll · Nora',
      slug: 'threll_nora',
      url: 'https://mcp.threll.example.com',
      bearerToken: `token-${remoteId}`,
      allowedTools: [LOOKUP, THRELL_CONFIRM_CODE_TOOL],
    });
    expect((await list())[0]!.phone).toBeNull();
  });

  it('never shows the keys, and marks the connection as belonging to a threll', async () => {
    await save('wrk_nora', BOTH);

    const connections = await asAdmin(() => app.get(ConnectorsService).listConnections());

    expect(connections[0]!.settings).toEqual({
      url: 'https://mcp.threll.example.com',
      allowedTools: [LOOKUP, THRELL_CONFIRM_CODE_TOOL],
      threll: { workerId: 'wrk_nora', workerName: 'Nora' },
    });
    expect(JSON.stringify([connections, await list()])).not.toMatch(/key-acme|token-|encrypted/);
  });

  it('shows a voice channel made before this as phone only, and adds chat and email without a new key', async () => {
    const channel = await asAdmin(() =>
      app.get(ThrellService).createChannel({
        name: 'Main line',
        config: { apiKey: 'key-acme', workerId: 'wrk_nora' },
      }),
    );
    expect(await list()).toEqual([
      {
        id: 'wrk_nora',
        name: 'Main line',
        accountName: null,
        phone: { channelId: channel.id, active: true },
        chatEmail: null,
      },
    ]);

    const saved = await save('wrk_nora', { phone: true, tools: [LOOKUP] });

    expect(saved).toMatchObject({ name: 'Nora', phone: { channelId: channel.id } });
    expect(connectedWorkers()).toEqual(['wrk_nora']);
    expect(webhookWorkers()).toEqual(['wrk_nora']);
  });

  it('keeps the connection when only the tools change', async () => {
    await save('wrk_nora', BOTH);
    const before = [...threll.connections.keys()];

    const saved = await save('wrk_nora', { phone: true, tools: ['calendar__book'] });

    expect(saved.chatEmail!.tools).toEqual(['calendar__book', THRELL_CONFIRM_CODE_TOOL]);
    expect([...threll.connections.keys()]).toEqual(before);
  });

  it('moves everything to another threll and cuts the old one off', async () => {
    const before = await save('wrk_nora', BOTH);

    const after = await save('wrk_jonas', { replaces: 'wrk_nora', phone: true, tools: [LOOKUP] });

    expect(after).toMatchObject({
      id: 'wrk_jonas',
      name: 'Jonas',
      phone: before.phone,
      chatEmail: { connectionId: before.chatEmail!.connectionId },
    });
    expect(connectedWorkers()).toEqual(['wrk_jonas']);
    expect(webhookWorkers()).toEqual(['wrk_jonas']);
    expect((await endpoints())[0]!.name).toBe('Threll · Jonas');
  });

  it('refuses to move onto a threll that is already set up', async () => {
    await save('wrk_nora', BOTH);
    await save('wrk_jonas', BOTH);

    await expect(
      save('wrk_jonas', { replaces: 'wrk_nora', phone: true, tools: null }),
    ).rejects.toMatchObject({ response: { code: 'threll_setup_exists' } });
    expect(connectedWorkers().sort()).toEqual(['wrk_jonas', 'wrk_nora']);
  });

  it('turns off chat and email but keeps the calls, and the other way round', async () => {
    await save('wrk_nora', BOTH);

    expect((await save('wrk_nora', { phone: true, tools: null })).chatEmail).toBeNull();
    expect(connectedWorkers()).toEqual([]);
    expect(webhookWorkers()).toEqual(['wrk_nora']);

    await save('wrk_nora', { phone: true, tools: [LOOKUP] });
    expect((await save('wrk_nora', { phone: false, tools: [LOOKUP] })).phone).toBeNull();
    expect(connectedWorkers()).toEqual(['wrk_nora']);
    expect(webhookWorkers()).toEqual([]);
  });

  it('leaves nothing behind in Threll when the calls already go somewhere else', async () => {
    threll.webhooks.set('other', { workerId: 'wrk_nora', url: 'https://crm.example.com/hook' });

    await expect(save('wrk_nora', BOTH)).rejects.toMatchObject({
      response: { code: 'webhook_conflict' },
    });
    expect(await list()).toEqual([]);
    expect(connectedWorkers()).toEqual([]);

    await save('wrk_nora', { ...BOTH, replaceWebhook: true });
    expect([...threll.webhooks.values()]).toEqual([
      { workerId: 'wrk_nora', url: expect.stringContaining('https://munin.example') as string },
    ]);
  });

  it('removes the calls, the connection and both in Threll', async () => {
    await save('wrk_nora', BOTH);

    expect(await asAdmin(() => setups.remove('wrk_nora'))).toEqual({
      removed: true,
      id: 'wrk_nora',
      revoked: true,
    });
    expect(await list()).toEqual([]);
    expect(connectedWorkers()).toEqual([]);
    expect(webhookWorkers()).toEqual([]);
  });

  it('can still be removed after the key is gone in Threll, and says that Threll was not told', async () => {
    await save('wrk_nora', BOTH);
    threll.keys.clear();

    expect(await asAdmin(() => setups.remove('wrk_nora'))).toMatchObject({ revoked: false });
    expect(await list()).toEqual([]);
  });

  it('says that a new key is needed, and works again with one', async () => {
    await save('wrk_nora', BOTH);
    threll.keys.delete('key-acme');

    expect(await asAdmin(() => setups.status('wrk_nora'))).toMatchObject({
      ok: false,
      code: 'threll_unauthorized',
    });

    await save('wrk_nora', { ...BOTH, apiKey: 'key-acme-2' });

    expect(await asAdmin(() => setups.status('wrk_nora'))).toMatchObject({
      ok: true,
      setup: { vipps: { connected: false } },
    });
    const [setup] = await list();
    await asAdmin(() => app.get(ChannelAdminService).onArchive(setup!.phone!.channelId));
    expect(webhookWorkers()).toEqual([]);
  });

  it('makes a new connection when the old one stopped working', async () => {
    const { chatEmail } = await save('wrk_nora', BOTH);
    const before = [...threll.connections.keys()];
    await db
      .update(schema.connectorConnections)
      .set({ lastTestError: 'HTTP 401' })
      .where(eq(schema.connectorConnections.id, chatEmail!.connectionId));

    const saved = await save('wrk_nora', { phone: true, tools: [LOOKUP] });

    expect(saved.chatEmail).toMatchObject({ ...chatEmail, lastTestError: null });
    expect(threll.connections.size).toBe(1);
    expect([...threll.connections.keys()]).not.toEqual(before);
  });

  it('lists the thrells of the key, and only tools an agent can call', async () => {
    const workers = await asAdmin(() => setups.listWorkers({ apiKey: 'key-acme' }));
    const tools = await asAdmin(() =>
      setups.listTools({ apiKey: 'key-acme', workerId: 'wrk_nora' }),
    );

    expect(workers).toEqual({
      accountName: 'Acme',
      workers: [
        { id: 'wrk_nora', name: 'Nora', phoneNumber: null },
        { id: 'wrk_jonas', name: 'Jonas', phoneNumber: null },
      ],
    });
    expect(tools.tools.map(({ name }) => name)).toEqual([LOOKUP]);
  });

  it('answers with a code the dashboard can translate when the key is wrong', async () => {
    await expect(asAdmin(() => setups.listWorkers({ apiKey: 'nope' }))).rejects.toMatchObject({
      response: { code: 'threll_unauthorized' },
    });
  });

  it('keeps the confirm code tool when an agent changes the tools', async () => {
    const { chatEmail } = await save('wrk_nora', BOTH);

    const connection = await asAdmin(() =>
      app.get(ConnectorsService).setAllowedTools({
        connectionId: chatEmail!.connectionId,
        toolNames: ['calendar__book'],
      }),
    );

    expect(connection.settings.allowedTools).toEqual(['calendar__book', THRELL_CONFIRM_CODE_TOOL]);
    expect((await list())[0]!.id).toBe('wrk_nora');
  });

  it('does not see the setup of another organization', async () => {
    await save('wrk_nora', BOTH);
    const own = orgId;
    const [other] = await db.insert(schema.orgs).values({ name: 'Globex' }).returning();
    orgId = other!.id;
    try {
      expect(await list()).toEqual([]);
      await expect(asAdmin(() => setups.remove('wrk_nora'))).rejects.toMatchObject({
        response: { code: 'threll_setup_not_found' },
      });
    } finally {
      await db.delete(schema.orgs).where(eq(schema.orgs.id, other!.id));
      orgId = own;
    }
  });
});
