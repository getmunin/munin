import 'reflect-metadata';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { type INestApplication, Module } from '@nestjs/common';
import { APP_GUARD, NestFactory } from '@nestjs/core';
import { ThrottlerModule } from '@nestjs/throttler';
import type { AddressInfo } from 'node:net';
import { sql } from 'drizzle-orm';
import { decodeJwt, importPKCS8 } from 'jose';
import {
  ActorIdentity,
  encryptSecretSql,
  WebhookDispatcher,
  withContext,
} from '@getmunin/core';
import { createDb, runMigrations, schema, type Db } from '@getmunin/db';
import { AuthGuard } from '../../common/auth/auth.guard.ts';
import { DB } from '../../common/db/db.module.ts';
import { ConnectorVerificationController } from '../../control/connector-verification.controller.ts';
import { CuratorJobsService } from '../curator/curator-jobs.service.ts';
import { AlertsService } from '../system-alerts/system-alerts.service.ts';
import { CUSTOM_MCP_VENDOR } from '../connectors/custom-mcp.adapter.ts';
import {
  getOrCreateSigningKey,
  listExternalMcpEndpoints,
  signIdentityAssertion,
} from '../connectors/external-mcp.ts';
import { signVerificationCallback } from '../connectors/verification-callback.ts';
import { stubAttachmentGateway } from './attachments/conv-attachments.test-stub.ts';
import { ConversationClaimsService } from './conv.claims.service.ts';
import { ConvService } from './conv.service.ts';
import { VerificationFinishedService } from './verification-finished.service.ts';

const TEST_URL = process.env.TEST_DATABASE_URL;
const skipReason = TEST_URL
  ? null
  : 'Set TEST_DATABASE_URL to a Postgres URL to run verification callback tests.';

(skipReason ? describe.skip : describe)('verification finished callback', () => {
  let db: Db;
  let appDb: Db;
  let app: INestApplication;
  let callbackUrl: string;
  let orgId: string;
  let otherOrgId: string;
  let endUserId: string;
  let channelId: string;
  let connectionId: string;
  let conversationId: string;
  let displayId = 0;

  beforeAll(async () => {
    process.env.MUNIN_ENCRYPTION_KEY ??= 'integration-test-encryption-key';
    await runMigrations(TEST_URL!);
    db = createDb(TEST_URL!, { serviceRole: true });
    appDb = createDb(
      TEST_URL!.replace(/(postgres(?:ql)?:\/\/)[^:@]+:[^@]+@/, '$1munin_app:munin_app@'),
    );
    const orgs = await db
      .insert(schema.orgs)
      .values([{ name: 'Verification Test Org' }, { name: 'Other Org' }])
      .returning();
    orgId = orgs[0]!.id;
    otherOrgId = orgs[1]!.id;
    const [endUser] = await db
      .insert(schema.endUsers)
      .values({ orgId, email: 'jane@example.com', name: 'Jane' })
      .returning();
    endUserId = endUser!.id;
    const [channel] = await db
      .insert(schema.convChannels)
      .values({ orgId, type: 'email', vendor: 'smtp', name: 'Support', config: {} })
      .returning();
    channelId = channel!.id;
    const encrypted = await db.execute<{ ct: string } & Record<string, unknown>>(
      sql`SELECT ${encryptSecretSql('secret_token_123')} AS ct`,
    );
    const [connection] = await db
      .insert(schema.connectorConnections)
      .values({
        orgId,
        vendor: CUSTOM_MCP_VENDOR,
        domain: 'mcp',
        name: 'Cases',
        config: {
          url: 'https://cases.example.com/mcp',
          encryptedBearerToken: encrypted[0]!.ct,
          allowedTools: ['get_case'],
        },
      })
      .returning();
    connectionId = connection!.id;

    @Module({
      imports: [ThrottlerModule.forRoot([{ ttl: 60_000, limit: 1000 }])],
      controllers: [ConnectorVerificationController],
      providers: [
        { provide: DB, useValue: appDb },
        {
          provide: VerificationFinishedService,
          useValue: new VerificationFinishedService(appDb, new WebhookDispatcher()),
        },
        AuthGuard,
        { provide: APP_GUARD, useExisting: AuthGuard },
      ],
    })
    class CallbackModule {}
    app = await NestFactory.create(CallbackModule, { logger: false, abortOnError: false });
    await app.listen(0, '127.0.0.1');
    const { port } = (app.getHttpServer() as { address(): AddressInfo }).address();
    callbackUrl = `http://127.0.0.1:${port}/v1/public/connectors/verification-finished`;
  });

  afterAll(async () => {
    await app?.close();
    if (db) {
      await db.execute(sql`DELETE FROM orgs WHERE id IN (${orgId}, ${otherOrgId})`);
    }
  });

  beforeEach(async () => {
    await db.execute(sql`DELETE FROM events WHERE org_id = ${orgId}`);
    await db.execute(
      sql`UPDATE connector_connections SET active = true WHERE id = ${connectionId}`,
    );
    const [conversation] = await db
      .insert(schema.convConversations)
      .values({ orgId, channelId, endUserId, displayId: (displayId += 1), status: 'open', lastMessageAt: hoursAgo(5) })
      .returning();
    conversationId = conversation!.id;
    await db.insert(schema.convMessages).values([
      {
        orgId,
        conversationId,
        authorType: 'end_user',
        authorId: endUserId,
        body: 'What is the status of my case?',
        createdAt: hoursAgo(6),
      },
      {
        orgId,
        conversationId,
        authorType: 'agent',
        authorId: 'agent',
        body: 'Please verify first.',
        createdAt: hoursAgo(5),
      },
    ]);
  });

  function hoursAgo(hours: number): Date {
    return new Date(Date.now() - hours * 3600_000);
  }

  async function assertionFor(): Promise<string> {
    const [endpoint] = await listExternalMcpEndpoints(appDb, {
      orgId,
      endUserId,
      conversationId,
      channelType: 'email',
    });
    return endpoint!.identityAssertion;
  }

  async function callbackFromAssertion(): Promise<string> {
    return decodeJwt(await assertionFor()).verification_callback as string;
  }

  async function signedBy(signingOrgId: string): Promise<string> {
    const key = await getOrCreateSigningKey(appDb, signingOrgId);
    return signVerificationCallback({
      orgId: signingOrgId,
      conversationId,
      connectionId,
      kid: key.kid,
      privateKey: await importPKCS8(key.privateKeyPem, 'ES256'),
    });
  }

  async function send(token: string): Promise<{ status: number; body: Record<string, unknown> }> {
    const res = await fetch(callbackUrl, {
      method: 'POST',
      headers: { authorization: `Bearer ${token}` },
    });
    return { status: res.status, body: (await res.json()) as Record<string, unknown> };
  }

  async function notes(): Promise<number> {
    const rows = await db.execute<{ n: number } & Record<string, unknown>>(
      sql`SELECT count(*)::int AS n FROM conv_messages
          WHERE conversation_id = ${conversationId} AND internal
            AND metadata ->> 'kind' = 'verification_finished'`,
    );
    return rows[0]!.n;
  }

  async function events(): Promise<string[]> {
    const rows = await db.execute<{ type: string } & Record<string, unknown>>(
      sql`SELECT type FROM events WHERE org_id = ${orgId} ORDER BY type`,
    );
    return rows.map((row) => row.type);
  }

  function awaitingReply(): Promise<Array<{ id: string }>> {
    const dispatcher = new WebhookDispatcher();
    const conv = new ConvService(
      dispatcher,
      new ConversationClaimsService(dispatcher),
      new CuratorJobsService(dispatcher),
      new AlertsService(dispatcher),
      stubAttachmentGateway(),
    );
    const actor = new ActorIdentity('admin_agent', 'agt_test', orgId, ['*'], ['admin']);
    return appDb.transaction(async (tx) => {
      await tx.execute(sql`SELECT set_config('app.org_id', ${orgId}, true)`);
      return withContext({ db: tx, actor, correlationId: randomUUID() }, () =>
        conv.listConversationsAwaitingAgentReply(),
      );
    });
  }

  it('records the signal once and lets the recovery sweep find the conversation', async () => {
    const token = await callbackFromAssertion();
    expect(await awaitingReply()).toEqual([]);

    expect(await send(token)).toEqual({ status: 200, body: { recorded: true } });
    expect(await send(token)).toEqual({ status: 200, body: { recorded: false } });

    expect(await notes()).toBe(1);
    expect(await events()).toEqual(['conversation.verification_finished']);
    expect(await awaitingReply()).toEqual([{ id: conversationId }]);

    await db.insert(schema.convMessages).values({
      orgId,
      conversationId,
      authorType: 'agent',
      authorId: 'agent',
      body: 'Your case is open.',
    });
    expect(await awaitingReply()).toEqual([]);
  });

  it('records one signal when the same callback arrives twice at once', async () => {
    const token = await callbackFromAssertion();
    const answers = await Promise.all([send(token), send(token)]);
    expect(answers.map(({ body }) => body.recorded).sort()).toEqual([false, true]);
    expect(await notes()).toBe(1);
  });

  it('reopens a closed conversation and leaves spam alone', async () => {
    await db.execute(
      sql`UPDATE conv_conversations SET status = 'closed' WHERE id = ${conversationId}`,
    );
    expect((await send(await callbackFromAssertion())).body).toEqual({ recorded: true });
    expect(await events()).toEqual([
      'conversation.status_changed',
      'conversation.verification_finished',
    ]);

    await db.execute(
      sql`UPDATE conv_conversations SET status = 'spam' WHERE id = ${conversationId}`,
    );
    expect((await send(await callbackFromAssertion())).body).toEqual({ recorded: false });
    expect(await notes()).toBe(1);
  });

  it('refuses the identity assertion itself', async () => {
    const key = await getOrCreateSigningKey(appDb, orgId);
    const assertion = await signIdentityAssertion({
      claims: {
        orgId,
        endUserId,
        email: null,
        phone: null,
        name: null,
        provenance: 'channel_asserted',
        withheld: null,
        conversationId,
        channel: 'email',
        sender: null,
      },
      audience: 'https://cases.example.com/mcp',
      kid: key.kid,
      privateKey: await importPKCS8(key.privateKeyPem, 'ES256'),
      ttlSeconds: 60,
    });
    expect((await send(assertion)).status).toBe(401);
    expect(await notes()).toBe(0);
  });

  it("refuses another organization's callback, a stopped connection and nonsense", async () => {
    expect((await send(await signedBy(otherOrgId))).status).toBe(401);
    expect((await send('nonsense')).status).toBe(401);
    expect((await fetch(callbackUrl, { method: 'POST' })).status).toBe(401);

    const token = await callbackFromAssertion();
    await db.execute(
      sql`UPDATE connector_connections SET active = false WHERE id = ${connectionId}`,
    );
    expect((await send(token)).status).toBe(401);
    expect(await notes()).toBe(0);
  });
});
