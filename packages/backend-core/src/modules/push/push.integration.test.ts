import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { generateKeyPairSync, randomBytes, randomUUID, verify } from 'node:crypto';
import { createServer, type Http2Server } from 'node:http2';
import { createServer as createHttpServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { eq, sql } from 'drizzle-orm';
import { ActorIdentity, WebhookDispatcher, withContext } from '@getmunin/core';
import { createDb, runMigrations, schema } from '@getmunin/db';
import { ApnsClient } from './apns.client.ts';
import { FcmClient } from './fcm.client.ts';
import { PushEventSink } from './push-event.sink.ts';
import { PushService } from './push.service.ts';
import { MAX_PUSH_ATTEMPTS, PushWorker } from './push.worker.ts';
import type { PushKind } from './push.constants.ts';

const TEST_URL = process.env.TEST_DATABASE_URL;
const ALL: PushKind[] = ['handover', 'message', 'assigned', 'approvals'];

interface Received {
  path: string;
  headers: Record<string, unknown>;
  body: {
    aps: { alert: { title: string; 'loc-key': string; 'loc-args': string[] } };
    munin: { orgId: string; kind: string; conversationId?: string };
  };
}

class LocalApns extends ApnsClient {
  url = '';
  protected override origin(): string {
    return this.url;
  }
}

interface ReceivedByGoogle {
  path: string;
  authorization: string;
  message: { token: string; data: Record<string, string>; android: Record<string, string> };
}

class LocalFcm extends FcmClient {
  url = '';
  protected override origin(): string {
    return this.url;
  }
  protected override tokenUrl(): string {
    return `${this.url}/token`;
  }
}

(TEST_URL ? describe : describe.skip)('push notifications', () => {
  const keys = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const googleKeys = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const apns = new LocalApns();
  const fcm = new LocalFcm();
  const service = new PushService();
  let db: ReturnType<typeof createDb>;
  let appDb: ReturnType<typeof createDb>;
  let server: Http2Server;
  let google: Server;
  const assertions: string[] = [];
  let receivedByGoogle: ReceivedByGoogle[] = [];
  let googleAnswer: { status: number; error?: object } = { status: 200 };
  let received: Received[] = [];
  let answer: { status: number; reason?: string } = { status: 200 };
  let dispatcher: WebhookDispatcher;
  let worker: PushWorker;
  let orgId: string;
  let channelId: string;
  let ola: string;
  let kari: string;
  let nextDisplayId = 1;

  const env = [
    'MUNIN_APNS_TEAM_ID',
    'MUNIN_APNS_KEY_ID',
    'MUNIN_APNS_PRIVATE_KEY',
    'MUNIN_FCM_PROJECT_ID',
    'MUNIN_FCM_CLIENT_EMAIL',
    'MUNIN_FCM_PRIVATE_KEY',
  ] as const;
  const token = (): string => randomBytes(32).toString('hex');
  const member = (userId: string, org = orgId): ActorIdentity =>
    new ActorIdentity(
      'user',
      userId,
      org,
      ['mcp:admin'],
      ['admin'],
      undefined,
      undefined,
      undefined,
      userId,
    );

  async function as<T>(actor: ActorIdentity, run: () => Promise<T>): Promise<T> {
    return await appDb.transaction(async (tx) => {
      await tx.execute(sql`SELECT set_config('app.bypass_rls', 'off', true)`);
      await tx.execute(sql`SELECT set_config('app.org_id', ${actor.orgId}, true)`);
      return await withContext({ db: tx, actor, correlationId: randomUUID() }, run);
    });
  }

  const emit = (type: string, payload: Record<string, unknown>, actor?: ActorIdentity) =>
    as(actor ?? new ActorIdentity('admin_agent', 'agt_push_test', orgId, ['*'], ['admin']), () =>
      dispatcher.emit({ type, payload }),
    );

  async function addMember(name: string, role = 'admin'): Promise<string> {
    const [user] = await db
      .insert(schema.users)
      .values({ email: `push-${randomUUID()}@example.com`, name })
      .returning();
    await db.insert(schema.orgMembers).values({ orgId, userId: user!.id, role });
    return user!.id;
  }

  async function conversation(
    values: Partial<typeof schema.convConversations.$inferInsert> = {},
  ): Promise<{ id: string; displayId: number }> {
    const [row] = await db
      .insert(schema.convConversations)
      .values({ orgId, channelId, displayId: nextDisplayId++, ...values })
      .returning();
    return { id: row!.id, displayId: row!.displayId };
  }

  const register = (userId: string, deviceToken: string, kinds = ALL) =>
    as(member(userId), () =>
      service.register({ platform: 'ios', token: deviceToken, environment: 'sandbox', kinds }),
    );
  const androidToken = (): string =>
    `${randomBytes(11).toString('base64url')}:APA91b${randomBytes(90).toString('base64url')}`;
  const registerAndroid = (userId: string, deviceToken: string) =>
    as(member(userId), () =>
      service.register({
        platform: 'android',
        token: deviceToken,
        environment: 'production',
        kinds: ALL,
      }),
    );
  const queued = () =>
    db.select().from(schema.pushDeliveries).where(eq(schema.pushDeliveries.orgId, orgId));
  const makeDue = () =>
    db
      .update(schema.pushDeliveries)
      .set({ nextAttemptAt: sql`now() - interval '1 second'` })
      .where(eq(schema.pushDeliveries.orgId, orgId));
  const tokensHit = () => received.map((r) => r.path.replace('/3/device/', '')).sort();

  beforeAll(async () => {
    await runMigrations(TEST_URL!);
    db = createDb(TEST_URL!, { serviceRole: true });
    appDb = createDb(
      TEST_URL!.replace(/(postgres(?:ql)?:\/\/)[^:@]+:[^@]+@/, '$1munin_app:munin_app@'),
    );
    server = createServer();
    server.on('stream', (stream, headers) => {
      let body = '';
      stream.on('data', (chunk: Buffer) => (body += chunk.toString()));
      stream.on('end', () => {
        received.push({
          path: String(headers[':path']),
          headers,
          body: JSON.parse(body) as Received['body'],
        });
        stream.respond({ ':status': answer.status });
        stream.end(answer.reason ? JSON.stringify({ reason: answer.reason }) : '');
      });
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    apns.url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    google = createHttpServer((request, response) => {
      let body = '';
      request.on('data', (chunk: Buffer) => (body += chunk.toString()));
      request.on('end', () => {
        response.setHeader('content-type', 'application/json');
        if (request.url === '/token') {
          assertions.push(new URLSearchParams(body).get('assertion') ?? '');
          response.end(JSON.stringify({ access_token: `g${assertions.length}`, expires_in: 3600 }));
          return;
        }
        receivedByGoogle.push({
          path: String(request.url),
          authorization: String(request.headers.authorization),
          message: (JSON.parse(body) as ReceivedByGoogle).message,
        });
        response.statusCode = googleAnswer.status;
        response.end(JSON.stringify({ error: googleAnswer.error }));
      });
    });
    await new Promise<void>((resolve) => google.listen(0, '127.0.0.1', resolve));
    fcm.url = `http://127.0.0.1:${(google.address() as AddressInfo).port}`;
    dispatcher = new WebhookDispatcher();
    dispatcher.registerSink(new PushEventSink());
    worker = new PushWorker(db, apns, fcm);
  });

  afterAll(async () => {
    for (const name of env) delete process.env[name];
    await new Promise((resolve) => server.close(resolve));
    google.closeAllConnections();
    await new Promise((resolve) => google.close(resolve));
  });

  afterEach(async () => {
    await db.delete(schema.orgs).where(eq(schema.orgs.id, orgId));
  });

  beforeEach(async () => {
    process.env.MUNIN_APNS_TEAM_ID = 'TEAM123456';
    process.env.MUNIN_APNS_KEY_ID = 'KEY1234567';
    process.env.MUNIN_APNS_PRIVATE_KEY = keys.privateKey
      .export({ type: 'pkcs8', format: 'pem' })
      .toString()
      .replaceAll('\n', '\\n');
    process.env.MUNIN_FCM_PROJECT_ID = 'munin-test';
    process.env.MUNIN_FCM_CLIENT_EMAIL = 'push@munin-test.example.com';
    process.env.MUNIN_FCM_PRIVATE_KEY = googleKeys.privateKey
      .export({ type: 'pkcs8', format: 'pem' })
      .toString()
      .replaceAll('\n', '\\n');
    received = [];
    receivedByGoogle = [];
    answer = { status: 200 };
    googleAnswer = { status: 200 };
    const [org] = await db.insert(schema.orgs).values({ name: 'Acme' }).returning();
    orgId = org!.id;
    const [channel] = await db
      .insert(schema.convChannels)
      .values({ orgId, type: 'email', vendor: 'smtp', name: 'Support' })
      .returning();
    channelId = channel!.id;
    ola = await addMember('Ola Nordmann');
    kari = await addMember('Kari Nordmann');
  });

  it('sends a handover to every admin, signed for Apple and without customer content', async () => {
    const [a, b] = [token(), token()];
    await register(ola, a);
    await register(kari, b);
    const conv = await conversation({ needsHumanAttention: true, subject: 'Private subject' });
    await emit('conversation.handover_requested', { conversationId: conv.id, reason: 'Secret' });
    expect(await worker.tick()).toEqual({ sent: 2, failed: 0 });
    expect(tokensHit()).toEqual([a, b].sort());

    const [first] = received;
    expect(first!.headers['apns-topic']).toBe('com.getmunin.ios');
    expect(String(first!.headers['apns-collapse-id']).length).toBeLessThanOrEqual(64);
    expect(first!.body.aps.alert).toEqual({
      title: 'Acme',
      'loc-key': 'push.handover',
      'loc-args': [String(conv.displayId)],
    });
    expect(first!.body.munin).toEqual({ orgId, kind: 'handover', conversationId: conv.id });
    expect(JSON.stringify(first!.body)).not.toMatch(/Secret|Private/);

    const [header, claims, signature] = String(first!.headers.authorization)
      .replace('bearer ', '')
      .split('.');
    expect(JSON.parse(Buffer.from(header!, 'base64url').toString())).toEqual({
      alg: 'ES256',
      kid: 'KEY1234567',
    });
    expect(
      verify(
        'sha256',
        Buffer.from(`${header}.${claims}`),
        { key: keys.publicKey, dsaEncoding: 'ieee-p1363' },
        Buffer.from(signature!, 'base64url'),
      ),
    ).toBe(true);
    expect(await worker.tick()).toEqual({ sent: 0, failed: 0 });
  });

  it('tells only the assignee about a new message, and nobody while the agent handles it', async () => {
    const [a, b] = [token(), token()];
    await register(ola, a);
    await register(kari, b);
    const mine = await conversation({ assigneeUserId: ola });
    const agents = await conversation();
    await emit('conversation.message.received', { conversationId: agents.id });
    await emit('conversation.message.received', { conversationId: mine.id });
    await emit('conversation.message.received', { conversationId: mine.id });
    await worker.tick();
    expect(tokensHit()).toEqual([a]);
  });

  it('tells the person holding the conversation, not the rest of the team', async () => {
    const [a, b] = [token(), token()];
    await register(ola, a);
    await register(kari, b);
    const conv = await conversation({ needsHumanAttention: true });
    await db
      .insert(schema.claims)
      .values({ orgId, entityType: 'conversation', entityId: conv.id, userId: kari });
    await emit('conversation.message.received', { conversationId: conv.id });
    await worker.tick();
    expect(tokensHit()).toEqual([b]);
  });

  it('does not notify people about what they did themselves', async () => {
    await register(ola, token());
    const conv = await conversation({ assigneeUserId: ola });
    await emit(
      'conversation.assigned',
      { conversationId: conv.id, assigneeUserId: ola },
      member(ola),
    );
    expect(await queued()).toHaveLength(0);
    await emit(
      'conversation.assigned',
      { conversationId: conv.id, assigneeUserId: ola },
      member(kari),
    );
    expect(await queued()).toHaveLength(1);
  });

  it('drops a notification that was answered before it went out', async () => {
    await register(ola, token());
    const conv = await conversation({ needsHumanAttention: true });
    await emit('conversation.handover_requested', { conversationId: conv.id });
    await db
      .update(schema.convConversations)
      .set({ needsHumanAttention: false })
      .where(eq(schema.convConversations.id, conv.id));
    expect(await worker.tick()).toEqual({ sent: 0, failed: 0 });
    expect(received).toHaveLength(0);
  });

  it('gathers a burst of proposals into one notification and then stays quiet for a while', async () => {
    await register(ola, token());
    for (let i = 0; i < 5; i += 1) await emit('outreach.proposal.created', { proposalId: `p${i}` });
    await emit('cms.entry.created', { entryId: 'e1', status: 'published' });
    await emit('outreach.proposal.created', { proposalId: 'auto', autoApproved: true });
    expect(await queued()).toHaveLength(1);
    expect(await worker.tick()).toEqual({ sent: 0, failed: 0 });
    await makeDue();
    expect(await worker.tick()).toEqual({ sent: 1, failed: 0 });
    expect(received[0]!.body.aps.alert).toMatchObject({
      'loc-key': 'push.approvals',
      'loc-args': [],
    });

    await emit('kb.curation_candidate.proposed', { candidateDocumentId: 'd1' });
    const waiting = (await queued()).find((row) => row.finishedAt === null);
    expect(waiting!.nextAttemptAt.getTime() - Date.now()).toBeGreaterThan(25 * 60_000);
  });

  it('respects the kinds a phone asked for, plain members, and people who left', async () => {
    await register(ola, token(), ['assigned']);
    await register(kari, token());
    const guest = await addMember('Plain Member', 'member');
    await db
      .insert(schema.pushDevices)
      .values({ orgId, userId: guest, token: token(), environment: 'sandbox', kinds: ALL });
    await db.delete(schema.orgMembers).where(eq(schema.orgMembers.userId, kari));
    const conv = await conversation({ needsHumanAttention: true });
    await emit('conversation.handover_requested', { conversationId: conv.id });
    expect(await queued()).toHaveLength(0);
  });

  it('forgets a phone Apple says is gone', async () => {
    await register(ola, token());
    const conv = await conversation({ needsHumanAttention: true });
    await emit('conversation.handover_requested', { conversationId: conv.id });
    answer = { status: 410, reason: 'Unregistered' };
    await worker.tick();
    const left = await db
      .select()
      .from(schema.pushDevices)
      .where(eq(schema.pushDevices.orgId, orgId));
    expect(left).toHaveLength(0);
    expect(await queued()).toHaveLength(0);
  });

  it('retries an outage and gives up after a few attempts', async () => {
    await register(ola, token());
    const conv = await conversation({ needsHumanAttention: true });
    await emit('conversation.handover_requested', { conversationId: conv.id });
    answer = { status: 503, reason: 'ServiceUnavailable' };
    for (let i = 0; i < MAX_PUSH_ATTEMPTS + 2; i += 1) {
      await worker.tick();
      await makeDue();
    }
    expect(received).toHaveLength(MAX_PUSH_ATTEMPTS);
    const [row] = await queued();
    expect(row).toMatchObject({ error: 'ServiceUnavailable', attempt: MAX_PUSH_ATTEMPTS });
  });

  it('keeps one row per phone and org, hands it to the latest user, and lets only them remove it', async () => {
    const shared = token();
    await register(ola, shared);
    await register(kari, shared.toUpperCase(), ['message']);
    const rows = () =>
      db.select().from(schema.pushDevices).where(eq(schema.pushDevices.token, shared));
    expect(await rows()).toMatchObject([{ userId: kari, kinds: ['message'] }]);
    await as(member(ola), () => service.unregister(shared));
    expect(await rows()).toHaveLength(1);
    await as(member(kari), () => service.unregister(shared));
    expect(await rows()).toHaveLength(0);
  });

  it('refuses agents and hides phones from other orgs', async () => {
    const agent = new ActorIdentity('admin_agent', 'agt_x', orgId, ['*'], ['admin']);
    const input = {
      platform: 'ios' as const,
      token: token(),
      environment: 'sandbox' as const,
      kinds: ALL,
    };
    await expect(as(agent, () => service.register(input))).rejects.toThrow('push_forbidden');
    await register(ola, input.token);
    const [other] = await db.insert(schema.orgs).values({ name: 'Globex' }).returning();
    const seen = await appDb.transaction(async (tx) => {
      await tx.execute(sql`SELECT set_config('app.bypass_rls', 'off', true)`);
      await tx.execute(sql`SELECT set_config('app.org_id', ${other!.id}, true)`);
      return await tx.select().from(schema.pushDevices);
    });
    expect(seen).toHaveLength(0);
  });

  it('queues nothing when the deployment has no keys', async () => {
    delete process.env.MUNIN_APNS_PRIVATE_KEY;
    delete process.env.MUNIN_FCM_PRIVATE_KEY;
    expect(await register(ola, token())).toEqual({ registered: true, available: false });
    const conv = await conversation({ needsHumanAttention: true });
    await emit('conversation.handover_requested', { conversationId: conv.id });
    expect(await queued()).toHaveLength(0);
  });

  it('sends to an Android phone through Google, with data only and its token untouched', async () => {
    const [phone, iphone] = [androidToken(), token()];
    expect(await registerAndroid(ola, phone)).toEqual({ registered: true, available: true });
    await register(kari, iphone);
    const conv = await conversation({ needsHumanAttention: true, subject: 'Private subject' });
    await emit('conversation.handover_requested', { conversationId: conv.id, reason: 'Secret' });
    expect(await worker.tick()).toEqual({ sent: 2, failed: 0 });
    expect(tokensHit()).toEqual([iphone]);
    expect(receivedByGoogle).toEqual([
      {
        path: '/v1/projects/munin-test/messages:send',
        authorization: `Bearer g${assertions.length}`,
        message: {
          token: phone,
          data: {
            orgId,
            orgName: 'Acme',
            kind: 'handover',
            conversationId: conv.id,
            displayId: String(conv.displayId),
          },
          android: { priority: 'HIGH', ttl: '86400s' },
        },
      },
    ]);

    const [header, claims, signature] = assertions.at(-1)!.split('.');
    expect(JSON.parse(Buffer.from(claims!, 'base64url').toString())).toMatchObject({
      iss: 'push@munin-test.example.com',
      scope: 'https://www.googleapis.com/auth/firebase.messaging',
      aud: `${fcm.url}/token`,
    });
    expect(
      verify(
        'sha256',
        Buffer.from(`${header}.${claims}`),
        googleKeys.publicKey,
        Buffer.from(signature!, 'base64url'),
      ),
    ).toBe(true);
  });

  it('reuses the Google access token until Google rejects it', async () => {
    await registerAndroid(ola, androidToken());
    const conv = await conversation({ needsHumanAttention: true });
    await emit('conversation.handover_requested', { conversationId: conv.id });
    googleAnswer = { status: 401, error: { status: 'UNAUTHENTICATED' } };
    await worker.tick();
    const before = assertions.length;
    googleAnswer = { status: 200 };
    await makeDue();
    expect(await worker.tick()).toEqual({ sent: 1, failed: 0 });
    expect(assertions).toHaveLength(before + 1);
    await emit('conversation.message.received', { conversationId: conv.id });
    expect(await worker.tick()).toEqual({ sent: 1, failed: 0 });
    expect(assertions).toHaveLength(before + 1);
  });

  it('forgets an Android phone Google says is gone, and lets its user remove it', async () => {
    await registerAndroid(ola, androidToken());
    const conv = await conversation({ needsHumanAttention: true });
    await emit('conversation.handover_requested', { conversationId: conv.id });
    googleAnswer = {
      status: 404,
      error: { status: 'NOT_FOUND', details: [{ errorCode: 'UNREGISTERED' }] },
    };
    await worker.tick();
    const devices = () =>
      db.select().from(schema.pushDevices).where(eq(schema.pushDevices.orgId, orgId));
    expect(await devices()).toHaveLength(0);

    const phone = androidToken();
    await registerAndroid(ola, phone);
    expect(await devices()).toMatchObject([{ platform: 'android', token: phone }]);
    await as(member(ola), () => service.unregister(phone));
    expect(await devices()).toHaveLength(0);
  });

  it('keeps Android phones when the Firebase project itself is not found', async () => {
    await registerAndroid(ola, androidToken());
    const conv = await conversation({ needsHumanAttention: true });
    await emit('conversation.handover_requested', { conversationId: conv.id });
    googleAnswer = { status: 404, error: { status: 'NOT_FOUND' } };
    expect(await worker.tick()).toEqual({ sent: 0, failed: 1 });
    expect(await queued()).toMatchObject([{ error: 'NOT_FOUND', finishedAt: null }]);
  });

  it('queues only for the platforms that have a key', async () => {
    delete process.env.MUNIN_FCM_PRIVATE_KEY;
    expect(await registerAndroid(ola, androidToken())).toEqual({
      registered: true,
      available: false,
    });
    await register(kari, token());
    const conv = await conversation({ needsHumanAttention: true });
    await emit('conversation.handover_requested', { conversationId: conv.id });
    expect(await queued()).toHaveLength(1);
  });
});
