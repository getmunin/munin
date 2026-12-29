import 'reflect-metadata';
import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { NestFactory } from '@nestjs/core';
import type { INestApplication } from '@nestjs/common';
import type { AddressInfo } from 'node:net';
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { buildApiKey, hashSecret, keyPrefix } from '@getmunin/core';
import type { StubMailer } from '@getmunin/core';
import { createDb, runMigrations, schema } from '@getmunin/db';
import { sql, eq, and, asc } from 'drizzle-orm';
import { AppModule } from '../../../app.module.ts';
import {
  EmailAdapter,
  type ImapAnchor,
  type ImapFetcher,
  type ImapFetchResult,
} from './email-adapter.ts';
import { InboundPollWorker } from '../channels/inbound-poll.worker.ts';
import { OutboundDeliveryWorker } from '../channels/outbound-delivery.worker.ts';
import { MAILER } from '../../../common/mail/mail.module.ts';

const TEST_URL = process.env.TEST_DATABASE_URL;
const skipReason = TEST_URL
  ? null
  : 'Set TEST_DATABASE_URL to a Postgres URL to run email integration tests.';

const REPLY_DOMAIN = 'reply.example.test';

interface QueuedMessage {
  uid: number;
  source: string;
  receivedAt: Date;
}

class StubImapFetcher implements ImapFetcher {
  readonly queue: QueuedMessage[] = [];
  uidValidity = '1';

  push(source: string, receivedAt: Date = new Date()): number {
    const uid = (this.queue[this.queue.length - 1]?.uid ?? 0) + 1;
    this.queue.push({ uid, source, receivedAt });
    return uid;
  }

  anchor(opts: { from: Date | null }): Promise<ImapAnchor> {
    const endUid = this.queue[this.queue.length - 1]?.uid ?? 0;
    const from = opts.from;
    const first = from ? this.queue.find((m) => m.receivedAt >= from) : undefined;
    return Promise.resolve({
      uidValidity: this.uidValidity,
      lastUid: first ? first.uid - 1 : endUid,
    });
  }

  fetchSince(opts: {
    sinceUid: number;
    uidValidity: string | null;
    limit: number;
  }): Promise<ImapFetchResult> {
    if (opts.uidValidity !== null && opts.uidValidity !== this.uidValidity) {
      return Promise.resolve({ uidValidity: this.uidValidity, messages: [] });
    }
    const messages = this.queue
      .filter((m) => m.uid > opts.sinceUid)
      .slice(0, opts.limit)
      .map((m) => ({ uid: m.uid, source: m.source }));
    return Promise.resolve({ uidValidity: this.uidValidity, messages });
  }
}

(skipReason ? describe.skip : describe)('Email channel integration: SMTP send + IMAP poll + threading', () => {
  let app: INestApplication;
  let baseUrl: string;
  let db: ReturnType<typeof createDb>;
  let orgId: string;
  let adminKey: string;
  let inboundWorker: InboundPollWorker;
  let outboundWorker: OutboundDeliveryWorker;
  let emailAdapter: EmailAdapter;
  let mailer: StubMailer;
  let fetcher: StubImapFetcher;
  let previousOrgFromDomains: string | undefined;

  beforeAll(async () => {
    previousOrgFromDomains = process.env.MUNIN_MAIL_ORG_FROM_DOMAINS;
    process.env.MUNIN_MAIL_ORG_FROM_DOMAINS = 'acme.test';
    process.env.MUNIN_AUTH_SECRET ??= 'test-secret-do-not-use-in-prod';
    process.env.MUNIN_KEY_PEPPER ??= 'test-pepper';
    process.env.MUNIN_EMBEDDING_PROVIDER = 'stub';
    process.env.MUNIN_MAIL_PROVIDER = 'stub';
    process.env.MUNIN_ENCRYPTION_KEY ??= 'integration-test-encryption-key';
    process.env.MUNIN_EMAIL_REPLY_DOMAIN = REPLY_DOMAIN;
    process.env.MUNIN_SSRF_ALLOW_PRIVATE = '1';

    await runMigrations(TEST_URL!);

    const appUrl = TEST_URL!.replace(/(postgres(?:ql)?:\/\/)[^:@]+:[^@]+@/, '$1munin_app:munin_app@');
    process.env.DATABASE_URL = appUrl;

    db = createDb(TEST_URL!, { serviceRole: true });
    await db.execute(sql`SELECT set_config('app.bypass_rls', 'on', false)`);

    const [org] = await db
      .insert(schema.orgs)
      .values({ name: 'Email IT Org' })
      .returning();
    orgId = org!.id;

    adminKey = buildApiKey('admin');
    await db.insert(schema.apiKeys).values({
      orgId,
      type: 'admin',
      name: 'email-it-admin',
      keyHash: hashSecret(adminKey),
      keyPrefix: keyPrefix(adminKey),
      scopes: ['*'],
    });

    app = await NestFactory.create(AppModule, { logger: false });
    await app.listen(0, '127.0.0.1');
    const server = app.getHttpServer() as { address(): AddressInfo | string | null };
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('expected AddressInfo');
    baseUrl = `http://127.0.0.1:${address.port}`;

    inboundWorker = app.get(InboundPollWorker);
    outboundWorker = app.get(OutboundDeliveryWorker);
    emailAdapter = app.get(EmailAdapter);
    mailer = app.get<StubMailer>(MAILER);
    fetcher = new StubImapFetcher();
    emailAdapter.setFetcher(fetcher);
  });

  afterAll(async () => {
    if (previousOrgFromDomains === undefined) delete process.env.MUNIN_MAIL_ORG_FROM_DOMAINS;
    else process.env.MUNIN_MAIL_ORG_FROM_DOMAINS = previousOrgFromDomains;
    if (app) await app.close();
    if (db) {
      await db.execute(sql`SELECT set_config('app.bypass_rls', 'on', false)`);
      await db.delete(schema.orgs).where(sql`id = ${orgId}`);
    }
  });

  const imapChannel = () => imapChannelFor(db, orgId);

  beforeEach(() => {
    mailer.clear();
  });

  async function withClient<T>(token: string, fn: (c: Client) => Promise<T>): Promise<T> {
    const transport = new StreamableHTTPClientTransport(new URL(`${baseUrl}/mcp`), {
      requestInit: { headers: { Authorization: `Bearer ${token}` } },
    });
    const c = new Client({ name: 'munin-email-it', version: '0.0.0' });
    await c.connect(transport);
    try {
      return await fn(c);
    } finally {
      await transport.close();
      await c.close();
    }
  }

  async function completeCredentialLink(
    link: { url: string } | undefined,
    secrets: Record<string, string>,
  ): Promise<void> {
    expect(link?.url).toContain('token=mncl_');
    const token = new URL(link!.url).searchParams.get('token')!;
    const res = await fetch(`${baseUrl}/v1/credentials`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ token, secrets }),
    });
    expect(res.status).toBeLessThan(500);
  }

  it('inbound from new sender → new conversation; admin reply → outbound via mailer with Reply-To plus-address; replied inbound threads back', async () => {
    const rawResult = await withClient(adminKey, async (c) =>
      c.callTool({
        name: 'conv_configure_email_channel',
        arguments: {
          defaultAgentMode: 'auto',
          name: 'Acme Support',
          config: {
            addressing: { fromAddress: 'support@acme.test', fromName: 'Acme Support' },
            outbound: { provider: 'mailer' },
            inbound: {
              provider: 'imap',
              host: 'imap.acme.test',
              port: 993,
              secure: true,
              username: 'support@acme.test',
              mailbox: 'INBOX',
            },
          },
        },
      }),
    );
    if ((rawResult as { isError?: boolean }).isError) {
      throw new Error(`conv_configure_email_channel failed: ${JSON.stringify(rawResult)}`);
    }
    const channel = parseToolResult<{
      id: string;
      active: boolean;
      config: { addressing: { fromAddress: string } };
      credentialLink?: { url: string };
    }>(rawResult);
    expect(channel.config.addressing.fromAddress).toBe('support@acme.test');
    expect(channel.active).toBe(false);
    await completeCredentialLink(channel.credentialLink, { imapPassword: 'app-pw-stub' });

    await waitFor(async () => {
      const rows = await db
        .select()
        .from(schema.convChannels)
        .where(eq(schema.convChannels.id, channel.id));
      return rows.length === 1;
    });

    const setupAudit = await db
      .select({ args: schema.auditLog.args })
      .from(schema.auditLog)
      .where(
        and(
          eq(schema.auditLog.orgId, orgId),
          eq(schema.auditLog.tool, 'conv_configure_email_channel'),
        ),
      );
    expect(setupAudit).toHaveLength(1);
    expect(JSON.stringify(setupAudit[0]!.args)).not.toContain('app-pw-stub');

    fetcher.push(
      rfc822({
        from: 'Old Sender <old@customer.test>',
        to: 'support@acme.test',
        subject: 'Sitting in the mailbox before the channel connected',
        messageId: 'pre-existing-1@customer.test',
        body: 'This predates the channel.',
      }),
      new Date(Date.now() - 2 * 60 * 60 * 1000),
    );

    fetcher.push(rfc822({
      from: 'Customer One <c1@customer.test>',
      to: 'support@acme.test',
      subject: 'Help — login keeps failing',
      messageId: 'inbound-1@customer.test',
      body: 'I can\'t log in to my account. Can you help?',
    }));

    const ingest1 = await inboundWorker.tick();
    expect(ingest1.messagesIngested).toBe(1);

    const conv1Rows = await db
      .select()
      .from(schema.convConversations)
      .where(eq(schema.convConversations.orgId, orgId));
    expect(conv1Rows).toHaveLength(1);
    const conv1 = conv1Rows[0]!;
    expect(conv1.channelId).toBe(channel.id);

    const contact1Rows = await db
      .select()
      .from(schema.convContacts)
      .where(and(eq(schema.convContacts.orgId, orgId), eq(schema.convContacts.email, 'c1@customer.test')));
    expect(contact1Rows).toHaveLength(1);

    const adminMsgId = await withClient(adminKey, async (c) =>
      parseToolResult<{ id: string }>(
        await c.callTool({
          name: 'conv_send_message',
          arguments: {
            conversationId: conv1.id,
            body: 'Hi — I\'ve reset your password. Try logging in again.',
          },
        }),
      ),
    );

    await waitFor(async () => {
      const rows = await db
        .select()
        .from(schema.convMessageDeliveries)
        .where(eq(schema.convMessageDeliveries.messageId, adminMsgId.id));
      return rows.length === 1;
    });
    const queued = await db
      .select()
      .from(schema.convMessageDeliveries)
      .where(eq(schema.convMessageDeliveries.messageId, adminMsgId.id));
    expect(queued).toHaveLength(1);
    expect(queued[0]!.status).toBe('queued');

    const drain1 = await outboundWorker.tick();
    expect(drain1.sent).toBe(1);
    expect(mailer.outbox).toHaveLength(1);
    const sent1 = mailer.outbox[0]!;
    expect(sent1.to).toBe('c1@customer.test');
    expect(sent1.from).toContain('support@acme.test');
    expect(sent1.text).toContain('reset your password');
    const stampedMessageId = sent1.headers?.['Message-ID'];
    expect(stampedMessageId).toMatch(/^<[^<>]+@acme\.test>$/);

    const sentRow = (
      await db
        .select()
        .from(schema.convMessageDeliveries)
        .where(eq(schema.convMessageDeliveries.messageId, adminMsgId.id))
    )[0]!;
    expect(sentRow.status).toBe('sent');
    expect(sentRow.messageIdHeader).toBeTruthy();

    fetcher.push(rfc822({
      from: 'Customer One <c1@customer.test>',
      to: 'support@acme.test',
      subject: 'Re: Help — login keeps failing',
      messageId: 'inbound-2@customer.test',
      inReplyTo: sentRow.messageIdHeader!,
      references: [sentRow.messageIdHeader!],
      body: 'That worked, thanks!',
    }));

    const ingest2 = await inboundWorker.tick();
    expect(ingest2.messagesIngested).toBe(1);

    const allConvs = await db
      .select()
      .from(schema.convConversations)
      .where(eq(schema.convConversations.orgId, orgId));
    expect(allConvs).toHaveLength(1);
    const messages = await db
      .select()
      .from(schema.convMessages)
      .where(eq(schema.convMessages.conversationId, conv1.id));
    expect(messages).toHaveLength(3);
    expect(messages.some((m) => m.body.includes('That worked'))).toBe(true);
  }, 60_000);

  it('inbound to plus-addressed Reply-To resolves to the conversation even without In-Reply-To', async () => {
    const conv = (
      await db
        .select()
        .from(schema.convConversations)
        .where(eq(schema.convConversations.orgId, orgId))
    )[0]!;

    fetcher.push(rfc822({
      from: 'Customer One <c1@customer.test>',
      to: `support+conv-${conv.id}@${REPLY_DOMAIN}`,
      subject: 'New angle, no headers',
      messageId: 'inbound-plus-1@customer.test',
      body: 'Plus-addressed reply, no In-Reply-To.',
    }));

    const ingested = await inboundWorker.tick();
    expect(ingested.messagesIngested).toBe(1);

    const messages = await db
      .select()
      .from(schema.convMessages)
      .where(eq(schema.convMessages.conversationId, conv.id));
    expect(messages.some((m) => m.body.includes('Plus-addressed reply'))).toBe(true);
  }, 30_000);

  async function pollState(channelId: string) {
    const rows = await db
      .select()
      .from(schema.convInboundState)
      .where(eq(schema.convInboundState.channelId, channelId));
    return rows[0]!;
  }

  async function clearBackoff(channelId: string): Promise<void> {
    await db
      .update(schema.convInboundState)
      .set({ nextPollAt: null })
      .where(eq(schema.convInboundState.channelId, channelId));
  }

  async function channelAlerts(channelId: string) {
    return await db
      .select()
      .from(schema.orgAlerts)
      .where(and(eq(schema.orgAlerts.orgId, orgId), eq(schema.orgAlerts.subjectId, channelId)));
  }

  async function restoreChannel(channelId: string): Promise<void> {
    await db
      .update(schema.convChannels)
      .set({ active: true })
      .where(eq(schema.convChannels.id, channelId));
    await db
      .update(schema.convInboundState)
      .set({ consecutiveFailures: 0, failingSince: null, lastFailureAt: null, nextPollAt: null })
      .where(eq(schema.convInboundState.channelId, channelId));
    await db
      .delete(schema.orgAlerts)
      .where(and(eq(schema.orgAlerts.orgId, orgId), eq(schema.orgAlerts.subjectId, channelId)));
  }

  function failingFetcher(err: Error): ImapFetcher & { calls: number } {
    const fetcher = {
      calls: 0,
      anchor: () => {
        fetcher.calls += 1;
        return Promise.reject(err);
      },
      fetchSince: () => {
        fetcher.calls += 1;
        return Promise.reject(err);
      },
    };
    return fetcher;
  }

  it('five rejected logins in a row auto-deactivate the channel and flag the alert', async () => {
    const channel = await imapChannel();
    const original = emailAdapter['fetcher'];
    emailAdapter.setFetcher(
      failingFetcher(Object.assign(new Error('Authentication failed'), { authenticationFailed: true })),
    );

    try {
      for (let i = 0; i < 5; i++) {
        await inboundWorker.tick();
        await clearBackoff(channel.id);
      }

      const refreshed = (
        await db.select().from(schema.convChannels).where(eq(schema.convChannels.id, channel.id))
      )[0]!;
      expect(refreshed.active).toBe(false);

      const alerts = await channelAlerts(channel.id);
      expect(alerts).toHaveLength(1);
      expect(alerts[0]!.occurrenceCount).toBe(3);
      expect(alerts[0]!.metadata).toMatchObject({
        failureKind: 'permanent',
        attemptCount: 5,
        threshold: 5,
      });
      expect((alerts[0]!.metadata as { deactivatedAt?: string }).deactivatedAt).toBeDefined();
    } finally {
      emailAdapter.setFetcher(original);
      await restoreChannel(channel.id);
    }
  }, 30_000);

  it('does not alert on a rejected login until the third in a row', async () => {
    const channel = await imapChannel();
    const original = emailAdapter['fetcher'];
    const rejecting = failingFetcher(
      Object.assign(new Error('Command failed'), { authenticationFailed: true }),
    );

    try {
      emailAdapter.setFetcher(rejecting);
      await inboundWorker.tick();
      await inboundWorker.tick();
      expect((await pollState(channel.id)).consecutiveFailures).toBe(2);
      expect(await channelAlerts(channel.id)).toHaveLength(0);

      emailAdapter.setFetcher(original);
      await clearBackoff(channel.id);
      await inboundWorker.tick();
      expect((await pollState(channel.id)).consecutiveFailures).toBe(0);
      expect(await channelAlerts(channel.id)).toHaveLength(0);

      emailAdapter.setFetcher(rejecting);
      for (let i = 0; i < 3; i++) {
        await inboundWorker.tick();
        await clearBackoff(channel.id);
      }
      const alerts = await channelAlerts(channel.id);
      expect(alerts).toHaveLength(1);
      expect(alerts[0]!.metadata).toMatchObject({ failureKind: 'permanent', attemptCount: 3 });
    } finally {
      emailAdapter.setFetcher(original);
      await restoreChannel(channel.id);
    }
  }, 30_000);

  it('backs off an unreachable mail server, keeps the channel on, and alerts only once the outage has lasted', async () => {
    const channel = await imapChannel();
    const original = emailAdapter['fetcher'];
    const unreachable = failingFetcher(
      Object.assign(new Error('connect ECONNREFUSED'), { code: 'ECONNREFUSED' }),
    );
    emailAdapter.setFetcher(unreachable);

    try {
      await inboundWorker.tick();
      let state = await pollState(channel.id);
      expect(state.consecutiveFailures).toBe(1);
      expect(state.nextPollAt).toBeNull();

      await inboundWorker.tick();
      state = await pollState(channel.id);
      expect(state.consecutiveFailures).toBe(2);
      expect(state.nextPollAt!.getTime()).toBeGreaterThan(Date.now());

      const callsBeforeDeferredTick = unreachable.calls;
      await inboundWorker.tick();
      expect(unreachable.calls).toBe(callsBeforeDeferredTick);

      for (let i = 0; i < 6; i++) {
        await clearBackoff(channel.id);
        await inboundWorker.tick();
      }
      state = await pollState(channel.id);
      expect(state.consecutiveFailures).toBe(8);
      expect(await channelAlerts(channel.id)).toHaveLength(0);

      await db
        .update(schema.convInboundState)
        .set({ failingSince: sql`now() - interval '6 minutes'`, nextPollAt: null })
        .where(eq(schema.convInboundState.channelId, channel.id));
      await inboundWorker.tick();

      const alerts = await channelAlerts(channel.id);
      expect(alerts).toHaveLength(1);
      expect(alerts[0]!.resolvedAt).toBeNull();
      expect(alerts[0]!.metadata).toMatchObject({ failureKind: 'transient', attemptCount: 9 });
      expect(alerts[0]!.metadata).not.toHaveProperty('threshold');

      const refreshed = (
        await db.select().from(schema.convChannels).where(eq(schema.convChannels.id, channel.id))
      )[0]!;
      expect(refreshed.active).toBe(true);

      emailAdapter.setFetcher(original);
      await clearBackoff(channel.id);
      await inboundWorker.tick();

      state = await pollState(channel.id);
      expect(state.consecutiveFailures).toBe(0);
      expect(state.failingSince).toBeNull();
      expect(state.nextPollAt).toBeNull();
      expect((await channelAlerts(channel.id))[0]!.resolvedAt).not.toBeNull();
    } finally {
      emailAdapter.setFetcher(original);
      await restoreChannel(channel.id);
    }
  }, 30_000);

  it('polls a backed-off channel straight away once an operator edits it', async () => {
    const channel = await imapChannel();
    const original = emailAdapter['fetcher'];
    const unreachable = failingFetcher(Object.assign(new Error('connect ETIMEDOUT'), { code: 'ETIMEDOUT' }));
    emailAdapter.setFetcher(unreachable);

    try {
      await inboundWorker.tick();
      await inboundWorker.tick();
      expect((await pollState(channel.id)).nextPollAt!.getTime()).toBeGreaterThan(Date.now());

      await db
        .update(schema.convChannels)
        .set({ updatedAt: new Date(Date.now() + 1000) })
        .where(eq(schema.convChannels.id, channel.id));

      const callsBeforeEdit = unreachable.calls;
      await inboundWorker.tick();
      expect(unreachable.calls).toBe(callsBeforeEdit + 1);
      expect((await pollState(channel.id)).consecutiveFailures).toBe(1);
    } finally {
      emailAdapter.setFetcher(original);
      await restoreChannel(channel.id);
    }
  }, 30_000);

  it('inbound from a fresh sender opens a new conversation + new contact', async () => {
    const before = await db
      .select()
      .from(schema.convConversations)
      .where(eq(schema.convConversations.orgId, orgId));

    fetcher.push(rfc822({
      from: 'Brand New <newcomer@elsewhere.test>',
      to: 'support@acme.test',
      subject: 'Hi, first time emailing',
      messageId: 'inbound-newcomer@elsewhere.test',
      body: 'I have a sales question.',
    }));

    const ingested = await inboundWorker.tick();
    expect(ingested.messagesIngested).toBe(1);

    const after = await db
      .select()
      .from(schema.convConversations)
      .where(eq(schema.convConversations.orgId, orgId));
    expect(after.length).toBe(before.length + 1);

    const newcomer = await db
      .select()
      .from(schema.convContacts)
      .where(and(eq(schema.convContacts.orgId, orgId), eq(schema.convContacts.email, 'newcomer@elsewhere.test')));
    expect(newcomer).toHaveLength(1);
  }, 30_000);

  async function metadataOf(inboundMessageId: string): Promise<Record<string, unknown>> {
    const [row] = await db
      .select({ metadata: schema.convMessages.metadata })
      .from(schema.convMessages)
      .where(
        and(
          eq(schema.convMessages.orgId, orgId),
          sql`${schema.convMessages.metadata}->>'inboundMessageId' = ${inboundMessageId}`,
        ),
      );
    return row?.metadata ?? {};
  }

  async function senderAuthOf(inboundMessageId: string): Promise<unknown> {
    return (await metadataOf(inboundMessageId)).senderAuth;
  }

  it('records the DMARC verdict on each inbound message rather than on the sender', async () => {
    fetcher.push(rfc822({
      from: 'Ola Nordmann <ola@proven.test>',
      to: 'support@acme.test',
      subject: 'Authenticated',
      messageId: 'inbound-proven@proven.test',
      extraHeaders: [
        'Authentication-Results: mx.acme.test; spf=pass smtp.mailfrom=ola@proven.test; dmarc=pass header.from=proven.test',
      ],
      body: 'Please look up my booking.',
    }));
    fetcher.push(rfc822({
      from: 'Kari Nordmann <kari@unproven.test>',
      to: 'support@acme.test',
      subject: 'Unauthenticated',
      messageId: 'inbound-unproven@unproven.test',
      body: 'Please look up my booking.',
    }));

    await inboundWorker.tick();

    expect(await metadataOf('inbound-proven@proven.test')).toMatchObject({
      senderAuth: 'pass',
      provenEmail: 'ola@proven.test',
    });
    expect(await metadataOf('inbound-unproven@unproven.test')).not.toHaveProperty('provenEmail');
    expect(await senderAuthOf('inbound-unproven@unproven.test')).toBe('unknown');
    const [endUser] = await db
      .select({ metadata: schema.endUsers.metadata })
      .from(schema.endUsers)
      .where(and(eq(schema.endUsers.orgId, orgId), eq(schema.endUsers.email, 'ola@proven.test')));
    expect(endUser!.metadata).toMatchObject({ emailSource: 'channel' });
  }, 30_000);

  it('keeps a genuine message verified when a later forgery of the same address fails', async () => {
    fetcher.push(rfc822({
      from: 'Ola Nordmann <ola@demote.test>',
      to: 'support@acme.test',
      subject: 'Genuine',
      messageId: 'inbound-genuine@demote.test',
      extraHeaders: ['Authentication-Results: mx.acme.test; dmarc=pass header.from=demote.test'],
      body: 'Hello.',
    }));
    fetcher.push(rfc822({
      from: 'Ola Nordmann <ola@demote.test>',
      to: 'support@acme.test',
      subject: 'Forged',
      messageId: 'inbound-forged@demote.test',
      extraHeaders: [
        'Authentication-Results: mx.acme.test; spf=pass smtp.mailfrom=dmarc=pass@attacker.test; dmarc=fail header.from=demote.test',
      ],
      body: 'Cancel my booking.',
    }));

    await inboundWorker.tick();

    expect(await senderAuthOf('inbound-genuine@demote.test')).toBe('pass');
    expect(await senderAuthOf('inbound-forged@demote.test')).toBe('fail');
  }, 30_000);

  it("leaves a widget visitor's self-reported marker alone when mail arrives for that address", async () => {
    const [visitor] = await db
      .insert(schema.endUsers)
      .values({
        orgId,
        externalId: 'site-user-42',
        email: 'kari@visitor.test',
        metadata: { emailSource: 'visitor' },
      })
      .returning();
    fetcher.push(rfc822({
      from: 'Kari Nordmann <kari@visitor.test>',
      to: 'support@acme.test',
      subject: 'Forged',
      messageId: 'inbound-visitor@visitor.test',
      extraHeaders: ['Authentication-Results: mx.acme.test; dmarc=pass header.from=visitor.test'],
      body: 'Hello.',
    }));

    await inboundWorker.tick();

    const [after] = await db
      .select({ metadata: schema.endUsers.metadata })
      .from(schema.endUsers)
      .where(eq(schema.endUsers.id, visitor!.id));
    expect(after!.metadata).toMatchObject({ emailSource: 'visitor' });
  }, 30_000);

  it('an out-of-office reply lands in the thread but raises no attention and starts no jobs', async () => {
    const channel = (
      await db.select().from(schema.convChannels).where(eq(schema.convChannels.orgId, orgId))
    )[0]!;
    await db
      .update(schema.convChannels)
      .set({ defaultAgentMode: 'off' })
      .where(eq(schema.convChannels.id, channel.id));

    const convFor = async (email: string) => {
      const [contact] = await db
        .select()
        .from(schema.convContacts)
        .where(and(eq(schema.convContacts.orgId, orgId), eq(schema.convContacts.email, email)));
      const [conv] = await db
        .select()
        .from(schema.convConversations)
        .where(eq(schema.convConversations.contactId, contact!.id));
      return conv!;
    };

    try {
      fetcher.push(rfc822({
        from: 'Irene Brodtkorb <irene@ooo.test>',
        to: 'support@acme.test',
        subject: 'Question about pricing',
        messageId: 'ooo-human@ooo.test',
        body: 'What does it cost?',
      }));
      expect((await inboundWorker.tick()).messagesIngested).toBe(1);
      expect((await convFor('irene@ooo.test')).needsHumanAttention).toBe(true);
      expect(
        await db.select().from(schema.curatorJobs).where(eq(schema.curatorJobs.orgId, orgId)),
      ).not.toHaveLength(0);
      await db.delete(schema.curatorJobs).where(eq(schema.curatorJobs.orgId, orgId));

      fetcher.push(rfc822({
        from: 'Ola Nordmann <ola@ooo.test>',
        to: 'support@acme.test',
        subject: 'Automatic reply: Question about pricing',
        messageId: 'ooo-auto@ooo.test',
        extraHeaders: ['Auto-Submitted: auto-replied'],
        body: 'I am out of the office until Friday 11/9-26. If any urgency please call +47 99999999.',
      }));
      expect((await inboundWorker.tick()).messagesIngested).toBe(1);

      const conv = await convFor('ola@ooo.test');
      expect(conv.needsHumanAttention).toBe(false);

      const messages = await db
        .select()
        .from(schema.convMessages)
        .where(eq(schema.convMessages.conversationId, conv.id));
      expect(messages).toHaveLength(1);
      expect(messages[0]!.body).toContain('out of the office');
      expect(messages[0]!.metadata['suppressed']).toBe('auto_reply');

      expect(
        await db.select().from(schema.curatorJobs).where(eq(schema.curatorJobs.orgId, orgId)),
      ).toHaveLength(0);
    } finally {
      await db
        .update(schema.convChannels)
        .set({ defaultAgentMode: channel.defaultAgentMode })
        .where(eq(schema.convChannels.id, channel.id));
    }
  }, 30_000);

  it('refuses to send a channel test to the channel\'s own address', async () => {
    const channel = await imapChannel();
    mailer.clear();

    const result = await withClient(adminKey, async (c) =>
      c.callTool({
        name: 'conv_send_email_channel_test',
        arguments: { channelId: channel.id, to: 'support@acme.test' },
      }),
    );

    expect((result as { isError?: boolean }).isError).toBe(true);
    expect(JSON.stringify(result)).toContain('conv_test_self_addressed');
    expect(mailer.outbox).toHaveLength(0);
  }, 30_000);

  it('drops a message we sent ourselves when the mailbox delivers it back, instead of answering it', async () => {
    fetcher.push(rfc822({
      from: 'Loop Tester <loop@customer.test>',
      to: 'support@acme.test',
      subject: 'Does the channel work?',
      messageId: 'loop-inbound-1@customer.test',
      body: 'Just checking the support address is live.',
    }));
    await inboundWorker.tick();

    const [contact] = await db
      .select()
      .from(schema.convContacts)
      .where(
        and(eq(schema.convContacts.orgId, orgId), eq(schema.convContacts.email, 'loop@customer.test')),
      );
    const [conv] = await db
      .select()
      .from(schema.convConversations)
      .where(eq(schema.convConversations.contactId, contact!.id));

    const reply = await withClient(adminKey, async (c) =>
      parseToolResult<{ id: string }>(
        await c.callTool({
          name: 'conv_send_message',
          arguments: { conversationId: conv!.id, body: 'Yes — the channel is live.' },
        }),
      ),
    );
    await outboundWorker.tick();

    const [sentRow] = await db
      .select()
      .from(schema.convMessageDeliveries)
      .where(eq(schema.convMessageDeliveries.messageId, reply.id));
    expect(sentRow!.status).toBe('sent');
    const ownMessageId = sentRow!.messageIdHeader!;
    expect(ownMessageId).toBeTruthy();

    const convsBefore = await db
      .select()
      .from(schema.convConversations)
      .where(eq(schema.convConversations.orgId, orgId));
    const messagesBefore = await db
      .select()
      .from(schema.convMessages)
      .where(eq(schema.convMessages.conversationId, conv!.id));

    fetcher.push(rfc822({
      from: 'Acme Support <support@acme.test>',
      to: 'support@acme.test',
      subject: 'Yes — the channel is live.',
      messageId: ownMessageId,
      body: 'Yes — the channel is live.',
    }));
    await inboundWorker.tick();

    const convsAfter = await db
      .select()
      .from(schema.convConversations)
      .where(eq(schema.convConversations.orgId, orgId));
    expect(convsAfter).toHaveLength(convsBefore.length);

    const messagesAfter = await db
      .select()
      .from(schema.convMessages)
      .where(eq(schema.convMessages.conversationId, conv!.id));
    expect(messagesAfter).toHaveLength(messagesBefore.length);

    const reingested = await db
      .select()
      .from(schema.convMessages)
      .where(
        and(
          eq(schema.convMessages.orgId, orgId),
          sql`${schema.convMessages.metadata}->>'inboundMessageId' = ${ownMessageId}`,
        ),
      );
    expect(reingested).toHaveLength(0);
  }, 30_000);

  it('stamps Auto-Submitted on an agent reply but not on one an operator typed', async () => {
    const channel = await imapChannel();

    fetcher.push(rfc822({
      from: 'Header Tester <headers@customer.test>',
      to: 'support@acme.test',
      subject: 'Who answers here?',
      messageId: 'header-inbound-1@customer.test',
      body: 'Is anyone on this address?',
    }));
    await inboundWorker.tick();

    const [contact] = await db
      .select()
      .from(schema.convContacts)
      .where(
        and(
          eq(schema.convContacts.orgId, orgId),
          eq(schema.convContacts.email, 'headers@customer.test'),
        ),
      );
    const [conv] = await db
      .select()
      .from(schema.convConversations)
      .where(eq(schema.convConversations.contactId, contact!.id));

    const queueReply = async (authorType: 'user' | 'agent', body: string) => {
      const [msg] = await db
        .insert(schema.convMessages)
        .values({
          orgId,
          conversationId: conv!.id,
          authorType,
          authorId: `${authorType}:test`,
          body,
          internal: false,
          metadata: {},
        })
        .returning();
      await db.insert(schema.convMessageDeliveries).values({
        orgId,
        messageId: msg!.id,
        channelId: channel.id,
        status: 'queued',
        attempt: 0,
        nextAttemptAt: new Date(),
      });
      mailer.clear();
      await outboundWorker.tick();
      expect(mailer.outbox).toHaveLength(1);
      return mailer.outbox[0]!;
    };

    expect((await queueReply('user', 'A human is answering you.')).headers?.['Auto-Submitted'])
      .toBeUndefined();
    expect((await queueReply('agent', 'An agent is answering you.')).headers?.['Auto-Submitted'])
      .toBe('auto-replied');
  }, 30_000);

  it('advertises one-click unsubscribe only on a message that carries an https unsubscribe URL', async () => {
    const channel = await imapChannel();

    fetcher.push(rfc822({
      from: 'List Tester <list@customer.test>',
      to: 'support@acme.test',
      subject: 'Tell me more',
      messageId: 'list-inbound-1@customer.test',
      body: 'Send me the details.',
    }));
    await inboundWorker.tick();

    const [contact] = await db
      .select()
      .from(schema.convContacts)
      .where(
        and(
          eq(schema.convContacts.orgId, orgId),
          eq(schema.convContacts.email, 'list@customer.test'),
        ),
      );
    const [conv] = await db
      .select()
      .from(schema.convConversations)
      .where(eq(schema.convConversations.contactId, contact!.id));

    const send = async (metadata: Record<string, unknown>) => {
      const [msg] = await db
        .insert(schema.convMessages)
        .values({
          orgId,
          conversationId: conv!.id,
          authorType: 'user',
          authorId: 'user:test',
          body: 'Here are the details.',
          internal: false,
          metadata,
        })
        .returning();
      await db.insert(schema.convMessageDeliveries).values({
        orgId,
        messageId: msg!.id,
        channelId: channel.id,
        status: 'queued',
        attempt: 0,
        nextAttemptAt: new Date(),
      });
      mailer.clear();
      await outboundWorker.tick();
      expect(mailer.outbox).toHaveLength(1);
      return mailer.outbox[0]!.headers ?? {};
    };

    const url = 'https://api.acme.test/v1/outreach/unsubscribe?token=v1.org_a.cct_b.cmp_c.1.sig';
    expect(await send({ listUnsubscribeUrl: url })).toMatchObject({
      'List-Unsubscribe': `<${url}>`,
      'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
    });
    expect((await send({}))['List-Unsubscribe']).toBeUndefined();
    expect(
      (await send({ listUnsubscribeUrl: 'http://api.acme.test/v1/outreach/unsubscribe?token=x' }))[
        'List-Unsubscribe'
      ],
    ).toBeUndefined();
  }, 30_000);

  it('sends bulk mail with its HTML part and one-click unsubscribe headers on the mailer path', async () => {
    const channel = await imapChannel();
    mailer.clear();
    const url = 'https://api.acme.test/v1/outreach/unsubscribe?token=v1.org_a.cct_b.obc_c.1.sig';
    const results = await emailAdapter.sendBulk(channel, [
      {
        key: 'obr_one',
        to: 'reader@customer.test',
        subject: 'What is new',
        html: '<html><body><h1>October</h1></body></html>',
        text: 'October',
        replyKey: 'obr_one',
        listUnsubscribeUrl: url,
      },
      {
        key: 'obr_two',
        to: 'other@customer.test',
        subject: 'What is new',
        html: '<html><body><h1>October</h1></body></html>',
        text: 'October',
        replyKey: 'obr_two',
        listUnsubscribeUrl: 'http://localhost:3001/v1/outreach/unsubscribe?token=x',
      },
    ]);
    expect(results.map((r) => [r.key, r.error])).toEqual([
      ['obr_one', null],
      ['obr_two', null],
    ]);
    expect(mailer.outbox).toHaveLength(2);
    const [first, second] = mailer.outbox;
    expect(first!.html).toContain('<h1>October</h1>');
    expect(first!.text).toBe('October');
    expect(first!.headers).toMatchObject({
      'Message-ID': `<${results[0]!.messageId}>`,
      'List-Unsubscribe': `<${url}>`,
      'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
    });
    expect(second!.headers?.['List-Unsubscribe']).toBeUndefined();
  }, 30_000);

  it('turns a reply to a broadcast into one conversation seeded with the broadcast, and ignores our own copy', async () => {
    const channel = await imapChannel();
    const [segment] = await db
      .insert(schema.crmSegments)
      .values({
        orgId,
        name: `broadcast-reply-${channel.id}`,
        filterDefinition: { tagsAny: ['customer'] },
        createdByActorType: 'user',
        createdByActorId: 'usr_test',
      })
      .returning();
    const [crmContact] = await db
      .insert(schema.crmContacts)
      .values({ orgId, name: 'Kari Nordmann', email: 'reader@customer.test', consentLawfulBasis: 'contract' })
      .returning();
    const [broadcast] = await db
      .insert(schema.outreachBroadcasts)
      .values({
        orgId,
        name: `Reply test ${channel.id}`,
        segmentId: segment!.id,
        channelId: channel.id,
        subject: 'What is new',
        contentFormat: 'markdown',
        body: 'Hi {{name|there}}, news.',
        status: 'sent',
        approvedHtml: '<html><body><p>Hi {{name|there}}, three things shipped.</p></body></html>',
        proposedByActorType: 'admin_agent',
        proposedByActorId: 'agt_test',
      })
      .returning();
    const sentAt = new Date(Date.now() - 60 * 60 * 1000);
    const [recipient] = await db
      .insert(schema.outreachBroadcastRecipients)
      .values({
        orgId,
        broadcastId: broadcast!.id,
        contactId: crmContact!.id,
        address: 'reader@customer.test',
        status: 'sent',
        messageIdHeader: 'broadcast-out-1@acme.test',
        sentAt,
      })
      .returning();

    fetcher.push(rfc822({
      from: 'Our Newsletter <support@acme.test>',
      to: 'support@acme.test',
      subject: 'What is new',
      messageId: 'broadcast-out-1@acme.test',
      body: 'Our own copy, delivered back to the shared inbox.',
    }));
    fetcher.push(rfc822({
      from: 'Kari Nordmann <reader@customer.test>',
      to: 'support@acme.test',
      subject: 'Re: What is new',
      messageId: 'broadcast-reply-1@customer.test',
      inReplyTo: 'broadcast-out-1@acme.test',
      references: ['broadcast-out-1@acme.test'],
      body: 'Does the voice note feature work on mobile?',
    }));
    await inboundWorker.tick();

    const conversations = await db
      .select()
      .from(schema.convConversations)
      .where(eq(schema.convConversations.outreachBroadcastId, broadcast!.id));
    expect(conversations).toHaveLength(1);
    const conversationId = conversations[0]!.id;

    const [linked] = await db
      .select()
      .from(schema.outreachBroadcastRecipients)
      .where(eq(schema.outreachBroadcastRecipients.id, recipient!.id));
    expect(linked!.conversationId).toBe(conversationId);
    expect(linked!.repliedAt).not.toBeNull();

    const messages = await db
      .select()
      .from(schema.convMessages)
      .where(eq(schema.convMessages.conversationId, conversationId))
      .orderBy(asc(schema.convMessages.createdAt));
    expect(messages.map((m) => m.authorType)).toEqual(['agent', 'end_user']);
    expect(messages[0]!.body).toContain('Hi Kari Nordmann, three things shipped.');
    expect(messages[0]!.createdAt.toISOString()).toBe(sentAt.toISOString());
    expect(messages[1]!.body).toContain('voice note');

    fetcher.push(rfc822({
      from: 'Kari Nordmann <reader@customer.test>',
      to: 'support@acme.test',
      subject: 'Re: What is new',
      messageId: 'broadcast-reply-2@customer.test',
      inReplyTo: 'broadcast-out-1@acme.test',
      body: 'One more question about pricing.',
    }));
    await inboundWorker.tick();
    const after = await db
      .select({ id: schema.convMessages.id })
      .from(schema.convMessages)
      .where(eq(schema.convMessages.conversationId, conversationId));
    expect(after).toHaveLength(3);
    expect(
      await db
        .select({ id: schema.convConversations.id })
        .from(schema.convConversations)
        .where(eq(schema.convConversations.outreachBroadcastId, broadcast!.id)),
    ).toHaveLength(1);
  }, 30_000);

  it('reconstructs the quoted history of an Apple Mail reply, which quotes without a header block', async () => {
    fetcher.push(rfc822({
      from: 'Quoter <quoter@customer.test>',
      to: 'support@acme.test',
      subject: 'Re: Munin test message',
      messageId: 'apple-quote-1@customer.test',
      body: [
        'Hei! Dette er en test.',
        '',
        '> On 15 Sep 2026, at 09:37, Acme Support <support@acme.test> wrote:',
        '> ',
        '> This is an automated test from Munin.',
      ].join('\n'),
    }));
    await inboundWorker.tick();

    const [contact] = await db
      .select()
      .from(schema.convContacts)
      .where(
        and(eq(schema.convContacts.orgId, orgId), eq(schema.convContacts.email, 'quoter@customer.test')),
      );
    const [conv] = await db
      .select()
      .from(schema.convConversations)
      .where(eq(schema.convConversations.contactId, contact!.id));
    const [message] = await db
      .select()
      .from(schema.convMessages)
      .where(eq(schema.convMessages.conversationId, conv!.id));

    expect(message!.body).toBe('Hei! Dette er en test.');
    const turns = message!.metadata['quotedThread'] as Array<{ from: string | null; body: string }>;
    expect(turns).toHaveLength(1);
    expect(turns[0]!.from).toBe('Acme Support <support@acme.test>');
    expect(turns[0]!.body).toBe('This is an automated test from Munin.');
  }, 30_000);

  it('reconstructs the quoted history of a forward whose text part is empty, leaving only html to read', async () => {
    fetcher.push(rfc822Alternative({
      from: 'Forwarder <forwarder@customer.test>',
      to: 'support@acme.test',
      subject: 'Re: Sesongens tilbud',
      messageId: 'html-only-forward-1@customer.test',
      text: '   \r\n',
      html: [
        '<html><head><style>* { box-sizing: border-box; }</style></head>',
        '<body><div>Sendt fra min iPad</div><div><br>',
        '<blockquote type="cite">Den 10. juli 2026 kl.&nbsp;00:04 skrev Nyhetsbrev',
        ' &lt;nyheter@example.test&gt;:<br><br>',
        '<table><tr><td><p>Hei Ola!</p><p>Her er&nbsp;oversikten din.</p></td></tr></table>',
        '</blockquote></div></body></html>',
      ].join('\n'),
    }));
    await inboundWorker.tick();

    const [contact] = await db
      .select()
      .from(schema.convContacts)
      .where(
        and(
          eq(schema.convContacts.orgId, orgId),
          eq(schema.convContacts.email, 'forwarder@customer.test'),
        ),
      );
    const [conv] = await db
      .select()
      .from(schema.convConversations)
      .where(eq(schema.convConversations.contactId, contact!.id));
    const [message] = await db
      .select()
      .from(schema.convMessages)
      .where(eq(schema.convMessages.conversationId, conv!.id));

    expect(message!.body).toBe('Sendt fra min iPad');
    expect(message!.body).not.toContain('box-sizing');
    const turns = message!.metadata['quotedThread'] as Array<{ from: string | null; body: string }>;
    expect(turns).toHaveLength(1);
    expect(turns[0]!.from).toBe('Nyhetsbrev <nyheter@example.test>');
    expect(turns[0]!.body).toContain('Her er oversikten din.');
  }, 30_000);

  it('reply that fails threading on a draft_only channel opens a draft_only conversation', async () => {
    await db
      .update(schema.convChannels)
      .set({ active: false })
      .where(eq(schema.convChannels.orgId, orgId));

    const rawResult = await withClient(adminKey, async (c) =>
      c.callTool({
        name: 'conv_configure_email_channel',
        arguments: {
          name: 'Acme Outreach',
          defaultAgentMode: 'draft_only',
          config: {
            addressing: { fromAddress: 'outreach@acme.test', fromName: 'Acme Outreach' },
            outbound: { provider: 'mailer' },
            inbound: {
              provider: 'imap',
              host: 'imap.acme.test',
              port: 993,
              secure: true,
              username: 'outreach@acme.test',
              mailbox: 'INBOX',
            },
          },
        },
      }),
    );
    if ((rawResult as { isError?: boolean }).isError) {
      throw new Error(`conv_configure_email_channel failed: ${JSON.stringify(rawResult)}`);
    }
    const outreachChannel = parseToolResult<{
      id: string;
      defaultAgentMode: string;
      credentialLink?: { url: string };
    }>(rawResult);
    expect(outreachChannel.defaultAgentMode).toBe('draft_only');
    await completeCredentialLink(outreachChannel.credentialLink, { imapPassword: 'app-pw-stub' });

    await waitFor(async () => {
      const rows = await db
        .select()
        .from(schema.convChannels)
        .where(eq(schema.convChannels.id, outreachChannel.id));
      return rows.length === 1 && rows[0]!.active === true;
    });

    const orphanFetcher = new StubImapFetcher();
    emailAdapter.setFetcher(orphanFetcher);
    orphanFetcher.push(rfc822({
      from: 'Prospect <prospect@lead.test>',
      to: 'outreach@acme.test',
      subject: 'Re: quick question about your product',
      messageId: 'inbound-orphan-reply@lead.test',
      body: 'Sounds interesting — tell me more.',
    }));

    const ingested = await inboundWorker.tick();
    expect(ingested.messagesIngested).toBe(1);

    const convs = await db
      .select()
      .from(schema.convConversations)
      .where(eq(schema.convConversations.channelId, outreachChannel.id));
    expect(convs).toHaveLength(1);
    expect(convs[0]!.agentMode).toBe('draft_only');
  }, 60_000);

  it('saving a full config repairs a channel whose stored config lost its outbound block', async () => {
    const [broken] = await db
      .insert(schema.convChannels)
      .values({
        orgId,
        type: 'email',
        vendor: 'smtp',
        name: 'Half-configured inbox',
        config: { addressing: { fromAddress: 'half@acme.test' } },
      })
      .returning();

    const rawResult = await withClient(adminKey, async (c) =>
      c.callTool({
        name: 'conv_configure_email_channel',
        arguments: {
          channelId: broken!.id,
          name: 'Half-configured inbox',
          config: {
            addressing: { fromAddress: 'half@acme.test', fromName: 'Acme' },
            outbound: { provider: 'mailer' },
          },
        },
      }),
    );
    expect((rawResult as { isError?: boolean }).isError).toBeFalsy();

    const repaired = parseToolResult<{
      id: string;
      config: { outbound: { provider: string } };
    }>(rawResult);
    expect(repaired.config.outbound.provider).toBe('mailer');

    const rows = await db
      .select()
      .from(schema.convChannels)
      .where(eq(schema.convChannels.id, broken!.id));
    expect((rows[0]!.config as { outbound?: unknown }).outbound).toBeDefined();
  }, 30_000);


  it('holds the IMAP cursor at the last stored message when an ingest fails, so no email is lost', async () => {
    const channel = await imapChannel();
    const run = Math.random().toString(36).slice(2, 8);
    await resetCursor(db, channel.id);

    async function cursorUid(): Promise<number | null> {
      const [row] = await db
        .select({ cursor: schema.convInboundState.cursor })
        .from(schema.convInboundState)
        .where(eq(schema.convInboundState.channelId, channel.id));
      const value = (row?.cursor as { lastUid?: unknown } | undefined)?.lastUid;
      return typeof value === 'number' ? value : null;
    }

    const ids = [`stall-a-${run}`, `stall-b-${run}`, `stall-c-${run}`];
    const stallFetcher = new StubImapFetcher();
    for (const id of ids) {
      stallFetcher.push(
        rfc822({
          from: 'Cursor Tester <cursor@example.com>',
          to: 'support@acme.test',
          subject: `cursor ${id}`,
          messageId: `${id}@example.com`,
          body: `body of ${id}`,
        }),
      );
    }
    const originalFetcher = emailAdapter['fetcher'];
    const originalIngest = emailAdapter.ingest.bind(emailAdapter);
    emailAdapter.setFetcher(stallFetcher);

    let call = 0;
    emailAdapter.ingest = (ch, parsed, origin) => {
      call += 1;
      if (call === 2) return Promise.reject(new Error('storage unavailable'));
      return originalIngest(ch, parsed, origin);
    };

    try {
      const stalled = await emailAdapter.inbound.tick(channel);
      expect(stalled.stalled).toBe(true);
      expect(stalled.messagesIngested).toBe(1);
      expect(await cursorUid()).toBe(1);
    } finally {
      emailAdapter.ingest = originalIngest;
    }

    try {
      const recovered = await emailAdapter.inbound.tick(channel);
      expect(recovered.stalled).toBe(false);
      expect(recovered.messagesIngested).toBe(2);
      expect(await cursorUid()).toBe(3);
    } finally {
      emailAdapter.setFetcher(originalFetcher);
    }

    const stored = await db
      .select({ body: schema.convMessages.body })
      .from(schema.convMessages)
      .where(eq(schema.convMessages.orgId, orgId));
    for (const id of ids) {
      expect(stored.some((m) => m.body.includes(`body of ${id}`))).toBe(true);
    }
  }, 30_000);

  async function inboundCursor(channelId: string): Promise<Record<string, unknown>> {
    const [row] = await db
      .select({ cursor: schema.convInboundState.cursor })
      .from(schema.convInboundState)
      .where(eq(schema.convInboundState.channelId, channelId));
    return row?.cursor ?? {};
  }

  function stubMessage(id: string): string {
    return rfc822({
      from: 'History Tester <history@example.com>',
      to: 'support@acme.test',
      subject: `history ${id}`,
      messageId: `${id}@example.com`,
      body: `body of ${id}`,
    });
  }

  async function storedBodies(): Promise<string[]> {
    const rows = await db
      .select({ body: schema.convMessages.body })
      .from(schema.convMessages)
      .where(eq(schema.convMessages.orgId, orgId));
    return rows.map((r) => r.body);
  }

  it('a newly connected mailbox imports only the last backfillDays of existing mail', async () => {
    const { id: channelId } = await imapChannel();
    const run = Math.random().toString(36).slice(2, 8);
    const day = 24 * 60 * 60 * 1000;
    await db
      .delete(schema.convInboundState)
      .where(eq(schema.convInboundState.channelId, channelId));
    await db
      .update(schema.convChannels)
      .set({ config: sql`jsonb_set(${schema.convChannels.config}, '{inbound,backfillDays}', '7')` })
      .where(eq(schema.convChannels.id, channelId));
    const channel = await imapChannel();

    const historyFetcher = new StubImapFetcher();
    historyFetcher.push(stubMessage(`old-${run}`), new Date(Date.now() - 30 * day));
    historyFetcher.push(stubMessage(`recent-${run}`), new Date(Date.now() - 3 * day));
    historyFetcher.push(stubMessage(`today-${run}`));
    const originalFetcher = emailAdapter['fetcher'];
    emailAdapter.setFetcher(historyFetcher);

    try {
      const backfilled = await emailAdapter.inbound.tick(channel);
      expect(backfilled.messagesIngested).toBe(2);
      expect(await inboundCursor(channelId)).toEqual({ lastUid: 3, uidValidity: '1' });
    } finally {
      emailAdapter.setFetcher(originalFetcher);
      await db
        .update(schema.convChannels)
        .set({ config: sql`${schema.convChannels.config} #- '{inbound,backfillDays}'` })
        .where(eq(schema.convChannels.id, channelId));
    }

    const bodies = await storedBodies();
    expect(bodies.some((b) => b.includes(`body of old-${run}`))).toBe(false);
    expect(bodies.some((b) => b.includes(`body of recent-${run}`))).toBe(true);
    expect(bodies.some((b) => b.includes(`body of today-${run}`))).toBe(true);
  }, 30_000);

  it('re-anchors at the end of the mailbox when the server renumbers it (UIDVALIDITY change)', async () => {
    const channel = await imapChannel();
    const run = Math.random().toString(36).slice(2, 8);
    await resetCursor(db, channel.id);

    const renumberFetcher = new StubImapFetcher();
    renumberFetcher.push(stubMessage(`before-${run}`));
    const originalFetcher = emailAdapter['fetcher'];
    emailAdapter.setFetcher(renumberFetcher);

    try {
      const first = await emailAdapter.inbound.tick(channel);
      expect(first.messagesIngested).toBe(1);
      expect(await inboundCursor(channel.id)).toEqual({ lastUid: 1, uidValidity: '1' });

      renumberFetcher.uidValidity = '2';
      renumberFetcher.push(stubMessage(`renumbered-${run}`));
      const reset = await emailAdapter.inbound.tick(channel);
      expect(reset.messagesIngested).toBe(0);
      expect(await inboundCursor(channel.id)).toEqual({ lastUid: 2, uidValidity: '2' });

      renumberFetcher.push(stubMessage(`after-${run}`));
      const resumed = await emailAdapter.inbound.tick(channel);
      expect(resumed.messagesIngested).toBe(1);
      expect(await inboundCursor(channel.id)).toEqual({ lastUid: 3, uidValidity: '2' });
    } finally {
      emailAdapter.setFetcher(originalFetcher);
    }

    const bodies = await storedBodies();
    expect(bodies.some((b) => b.includes(`body of renumbered-${run}`))).toBe(false);
    expect(bodies.some((b) => b.includes(`body of after-${run}`))).toBe(true);
  }, 30_000);

  it('a send that dies on a permanent recipient rejection marks the address undeliverable', async () => {
    const channel = await imapChannel();
    const [contact] = await db
      .insert(schema.convContacts)
      .values({ orgId, name: 'Departed', email: 'Departed@Customer.test' })
      .returning();
    const [conv] = await db
      .insert(schema.convConversations)
      .values({
        orgId,
        displayId: 8801,
        channelId: channel.id,
        contactId: contact!.id,
        status: 'open',
        subject: 'Following up',
      })
      .returning();
    const [message] = await db
      .insert(schema.convMessages)
      .values({
        orgId,
        conversationId: conv!.id,
        authorType: 'agent',
        authorId: 'agt_test',
        body: 'Just checking in.',
      })
      .returning();
    await db.insert(schema.convMessageDeliveries).values({
      orgId,
      messageId: message!.id,
      channelId: channel.id,
      status: 'failed',
      attempt: 4,
      nextAttemptAt: new Date(Date.now() - 1000),
    });

    const originalSend = mailer.send.bind(mailer);
    mailer.send = () =>
      Promise.reject(new Error('550 5.1.1 <departed@customer.test>: Recipient address rejected'));
    try {
      await outboundWorker.tick();
    } finally {
      mailer.send = originalSend;
    }

    const [delivery] = await db
      .select()
      .from(schema.convMessageDeliveries)
      .where(eq(schema.convMessageDeliveries.messageId, message!.id));
    expect(delivery!.status).toBe('dead');

    const [state] = await db
      .select()
      .from(schema.crmAddressDeliverability)
      .where(
        and(
          eq(schema.crmAddressDeliverability.orgId, orgId),
          eq(schema.crmAddressDeliverability.address, 'departed@customer.test'),
        ),
      );
    expect(state!.state).toBe('undeliverable');
    expect(state!.reason).toBe('smtp_rejected');
  }, 30_000);

  it('learns nothing about an address from a send that died on our side of the wire', async () => {
    const channel = await imapChannel();
    const [contact] = await db
      .insert(schema.convContacts)
      .values({ orgId, name: 'Fine Person', email: 'fine.person@customer.test' })
      .returning();
    const [conv] = await db
      .insert(schema.convConversations)
      .values({
        orgId,
        displayId: 8802,
        channelId: channel.id,
        contactId: contact!.id,
        status: 'open',
        subject: 'Following up',
      })
      .returning();
    const [message] = await db
      .insert(schema.convMessages)
      .values({
        orgId,
        conversationId: conv!.id,
        authorType: 'agent',
        authorId: 'agt_test',
        body: 'Just checking in.',
      })
      .returning();
    await db.insert(schema.convMessageDeliveries).values({
      orgId,
      messageId: message!.id,
      channelId: channel.id,
      status: 'failed',
      attempt: 4,
      nextAttemptAt: new Date(Date.now() - 1000),
    });

    const originalSend = mailer.send.bind(mailer);
    mailer.send = () => Promise.reject(new Error('535 5.7.8 Authentication credentials invalid'));
    try {
      await outboundWorker.tick();
    } finally {
      mailer.send = originalSend;
    }

    const [delivery] = await db
      .select()
      .from(schema.convMessageDeliveries)
      .where(eq(schema.convMessageDeliveries.messageId, message!.id));
    expect(delivery!.status).toBe('dead');

    const states = await db
      .select()
      .from(schema.crmAddressDeliverability)
      .where(
        and(
          eq(schema.crmAddressDeliverability.orgId, orgId),
          eq(schema.crmAddressDeliverability.address, 'fine.person@customer.test'),
        ),
      );
    expect(states).toHaveLength(0);
  }, 30_000);

  it('advances past an unparseable message so one bad email cannot stall the channel forever', async () => {
    const channel = await imapChannel();
    const run = Math.random().toString(36).slice(2, 8);
    await resetCursor(db, channel.id);

    const badFetcher = new StubImapFetcher();
    badFetcher.push('');
    badFetcher.push(
      rfc822({
        from: 'After Bad <afterbad@example.com>',
        to: 'support@acme.test',
        subject: 'after the bad one',
        messageId: `after-bad-${run}@example.com`,
        body: `this one is fine ${run}`,
      }),
    );
    const originalFetcher = emailAdapter['fetcher'];
    emailAdapter.setFetcher(badFetcher);
    try {
      const result = await emailAdapter.inbound.tick(channel);
      expect(result.stalled).toBe(false);
      const [row] = await db
        .select({ cursor: schema.convInboundState.cursor })
        .from(schema.convInboundState)
        .where(eq(schema.convInboundState.channelId, channel.id));
      expect((row!.cursor as { lastUid: number }).lastUid).toBe(2);
    } finally {
      emailAdapter.setFetcher(originalFetcher);
    }

    const stored = await db
      .select({ body: schema.convMessages.body })
      .from(schema.convMessages)
      .where(eq(schema.convMessages.orgId, orgId));
    expect(stored.some((m) => m.body.includes(`this one is fine ${run}`))).toBe(true);
  }, 30_000);

  it('steps over a message whose processing was interrupted repeatedly, and retries one interrupted once', async () => {
    const channel = await imapChannel();
    const run = Math.random().toString(36).slice(2, 8);
    const fetcher = new StubImapFetcher();
    for (const n of [1, 2]) {
      fetcher.push(
        rfc822({
          from: 'Interrupted <interrupted@example.com>',
          to: 'support@acme.test',
          subject: `interrupted ${n}`,
          messageId: `interrupted-${n}-${run}@example.com`,
          body: `interrupted body ${n} ${run}`,
        }),
      );
    }
    const setInFlight = (lastUid: number, uid: number, attempts: number) =>
      db
        .update(schema.convInboundState)
        .set({ cursor: { lastUid, uidValidity: '1', inFlight: { uid, attempts } } })
        .where(eq(schema.convInboundState.channelId, channel.id));
    const originalFetcher = emailAdapter['fetcher'];
    emailAdapter.setFetcher(fetcher);
    try {
      await resetCursor(db, channel.id);
      await setInFlight(0, 1, 3);
      const skipped = await emailAdapter.inbound.tick(channel);
      expect(skipped.lastError).toMatch(/^skipped uid=1: processing was interrupted 3 times/);
      expect(skipped.messagesIngested).toBe(1);

      await setInFlight(0, 1, 1);
      const retried = await emailAdapter.inbound.tick(channel);
      expect(retried.lastError).toBeNull();
      const [row] = await db
        .select({ cursor: schema.convInboundState.cursor })
        .from(schema.convInboundState)
        .where(eq(schema.convInboundState.channelId, channel.id));
      expect(row!.cursor).toEqual({ lastUid: 2, uidValidity: '1' });
    } finally {
      emailAdapter.setFetcher(originalFetcher);
    }
  }, 30_000);

  it('steps over a message the server reports as too large, but never past an earlier one that failed to ingest', async () => {
    const channel = await imapChannel();
    const run = Math.random().toString(36).slice(2, 8);
    await resetCursor(db, channel.id);

    const source = (n: number) =>
      rfc822({
        from: 'Size Tester <size@example.com>',
        to: 'support@acme.test',
        subject: `size ${n}`,
        messageId: `size-${n}-${run}@example.com`,
        body: `size body ${n} ${run}`,
      });
    const oversizeFetcher: ImapFetcher = {
      anchor: () => Promise.resolve({ uidValidity: '1', lastUid: 0 }),
      fetchSince: (opts) =>
        Promise.resolve({
          uidValidity: '1',
          messages: [
            { uid: 1, source: source(1) },
            { uid: 3, source: source(3) },
          ].filter((m) => m.uid > opts.sinceUid),
          oversized: [{ uid: 2, size: 900 * 1024 * 1024 }].filter((m) => m.uid > opts.sinceUid),
        }),
    };
    const originalFetcher = emailAdapter['fetcher'];
    const originalIngest = emailAdapter.ingest.bind(emailAdapter);
    emailAdapter.setFetcher(oversizeFetcher);

    async function cursorUid(): Promise<number | null> {
      const [row] = await db
        .select({ cursor: schema.convInboundState.cursor })
        .from(schema.convInboundState)
        .where(eq(schema.convInboundState.channelId, channel.id));
      const value = (row?.cursor as { lastUid?: unknown } | undefined)?.lastUid;
      return typeof value === 'number' ? value : null;
    }

    emailAdapter.ingest = () => Promise.reject(new Error('storage unavailable'));
    try {
      const stalled = await emailAdapter.inbound.tick(channel);
      expect(stalled.stalled).toBe(true);
      expect(await cursorUid()).toBe(0);
    } finally {
      emailAdapter.ingest = originalIngest;
    }

    try {
      const result = await emailAdapter.inbound.tick(channel);
      expect(result.stalled).toBe(false);
      expect(result.messagesIngested).toBe(2);
      expect(result.lastError).toMatch(/^skipped uid=2: message of 943718400 bytes exceeds/);
      expect(await cursorUid()).toBe(3);
    } finally {
      emailAdapter.setFetcher(originalFetcher);
    }

    const stored = await db
      .select({ body: schema.convMessages.body })
      .from(schema.convMessages)
      .where(eq(schema.convMessages.orgId, orgId));
    expect(stored.some((m) => m.body.includes(`size body 1 ${run}`))).toBe(true);
    expect(stored.some((m) => m.body.includes(`size body 3 ${run}`))).toBe(true);
  }, 30_000);

});

async function waitFor(check: () => Promise<boolean>, timeoutMs = 2000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await check()) return;
    await new Promise((r) => setTimeout(r, 25));
  }
  throw new Error(`waitFor timeout after ${timeoutMs}ms`);
}

function parseToolResult<T>(result: unknown): T {
  const r = result as { content?: Array<{ type: string; text?: string }> };
  const text = r.content?.[0]?.text ?? '';
  return JSON.parse(text) as T;
}

function rfc822(input: {
  from: string;
  to: string;
  subject: string;
  messageId: string;
  inReplyTo?: string;
  references?: string[];
  extraHeaders?: string[];
  body: string;
}): string {
  const lines = [
    `From: ${input.from}`,
    `To: ${input.to}`,
    `Subject: ${input.subject}`,
    `Date: ${new Date().toUTCString()}`,
    `Message-ID: <${input.messageId}>`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset="utf-8"',
    'Content-Transfer-Encoding: 7bit',
  ];
  if (input.inReplyTo) lines.push(`In-Reply-To: <${input.inReplyTo}>`);
  if (input.references?.length) {
    lines.push(`References: ${input.references.map((r) => `<${r}>`).join(' ')}`);
  }
  for (const header of input.extraHeaders ?? []) lines.push(header);
  return `${lines.join('\r\n')}\r\n\r\n${input.body}\r\n`;
}

function rfc822Alternative(input: {
  from: string;
  to: string;
  subject: string;
  messageId: string;
  text: string;
  html: string;
}): string {
  const boundary = 'munin-test-boundary';
  const headers = [
    `From: ${input.from}`,
    `To: ${input.to}`,
    `Subject: ${input.subject}`,
    `Date: ${new Date().toUTCString()}`,
    `Message-ID: <${input.messageId}>`,
    'MIME-Version: 1.0',
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
  ];
  const parts = [
    `--${boundary}`,
    'Content-Type: text/plain; charset="utf-8"',
    'Content-Transfer-Encoding: 8bit',
    '',
    input.text,
    `--${boundary}`,
    'Content-Type: text/html; charset="utf-8"',
    'Content-Transfer-Encoding: 8bit',
    '',
    input.html,
    `--${boundary}--`,
  ];
  return `${headers.join('\r\n')}\r\n\r\n${parts.join('\r\n')}\r\n`;
}

async function imapChannelFor(
  db: ReturnType<typeof createDb>,
  orgId: string,
): Promise<typeof schema.convChannels.$inferSelect> {
  const rows = await db
    .select()
    .from(schema.convChannels)
    .where(
      and(
        eq(schema.convChannels.orgId, orgId),
        eq(schema.convChannels.type, 'email'),
        sql`${schema.convChannels.config} -> 'inbound' ->> 'provider' = 'imap'`,
      ),
    )
    .orderBy(asc(schema.convChannels.createdAt), asc(schema.convChannels.id));
  const found = rows[0];
  if (!found) throw new Error('no imap-inbound email channel seeded for this org');
  return found;
}

async function resetCursor(db: ReturnType<typeof createDb>, channelId: string): Promise<void> {
  await db
    .insert(schema.convInboundState)
    .values({ channelId, cursor: { lastUid: 0 } })
    .onConflictDoUpdate({
      target: schema.convInboundState.channelId,
      set: { cursor: { lastUid: 0 } },
    });
}
