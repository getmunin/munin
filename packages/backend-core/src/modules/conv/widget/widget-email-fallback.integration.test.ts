import 'reflect-metadata';
import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { NestFactory } from '@nestjs/core';
import type { INestApplication } from '@nestjs/common';
import type { StubMailer } from '@getmunin/core';
import { createDb, runMigrations, schema } from '@getmunin/db';
import { sql, eq } from 'drizzle-orm';
import { AppModule } from '../../../app.module.ts';
import { MAILER } from '../../../common/mail/mail.module.ts';
import { WidgetEmailFallbackWorker } from './widget-email-fallback.worker.ts';

const TEST_URL = process.env.TEST_DATABASE_URL;
const skipReason = TEST_URL
  ? null
  : 'Set TEST_DATABASE_URL to a Postgres URL to run widget fallback integration tests.';

const REPLY_DOMAIN = 'reply.example.test';
const DEPLOYMENT_FROM = 'Munin <no-reply@munin.example.test>';

(skipReason ? describe.skip : describe)('Widget → email fallback worker', () => {
  let app: INestApplication;
  let db: ReturnType<typeof createDb>;
  let orgId: string;
  let widgetChannelId: string;
  let emailChannelId: string;
  let endUserId: string;
  let contactId: string;
  let worker: WidgetEmailFallbackWorker;
  let mailer: StubMailer;
  let previousOrgFromDomains: string | undefined;
  let previousMailFrom: string | undefined;

  beforeAll(async () => {
    previousOrgFromDomains = process.env.MUNIN_MAIL_ORG_FROM_DOMAINS;
    previousMailFrom = process.env.MUNIN_MAIL_FROM;
    process.env.MUNIN_MAIL_ORG_FROM_DOMAINS = 'acme.test';
    process.env.MUNIN_MAIL_FROM = DEPLOYMENT_FROM;
    process.env.MUNIN_AUTH_SECRET ??= 'test-secret-do-not-use-in-prod';
    process.env.MUNIN_KEY_PEPPER ??= 'test-pepper';
    process.env.MUNIN_EMBEDDING_PROVIDER = 'stub';
    process.env.MUNIN_MAIL_PROVIDER = 'stub';
    process.env.MUNIN_ENCRYPTION_KEY ??= 'integration-test-encryption-key';
    process.env.MUNIN_EMAIL_REPLY_DOMAIN = REPLY_DOMAIN;
    process.env.MUNIN_WIDGET_EMAIL_FALLBACK_THRESHOLD_MS = '0';

    await runMigrations(TEST_URL!);

    const appUrl = TEST_URL!.replace(/(postgres(?:ql)?:\/\/)[^:@]+:[^@]+@/, '$1munin_app:munin_app@');
    process.env.DATABASE_URL = appUrl;

    db = createDb(TEST_URL!, { serviceRole: true });
    await db.execute(sql`SELECT set_config('app.bypass_rls', 'on', false)`);

    const [org] = await db
      .insert(schema.orgs)
      .values({ name: 'Fallback IT' })
      .returning();
    orgId = org!.id;

    const [widget] = await db
      .insert(schema.convChannels)
      .values({ orgId, type: 'chat', vendor: 'munin', name: 'Widget', active: true, config: {} })
      .returning();
    widgetChannelId = widget!.id;

    const [email] = await db
      .insert(schema.convChannels)
      .values({
        orgId,
        type: 'email',
        vendor: 'mailer',
        name: 'Acme Support',
        active: true,
        config: {
          addressing: { fromAddress: 'support@acme.test', fromName: 'Acme Support' },
          outbound: { provider: 'mailer' },
        },
      })
      .returning();
    emailChannelId = email!.id;

    const [eu] = await db
      .insert(schema.endUsers)
      .values({
        orgId,
        email: 'visitor@customer.test',
        name: 'Visitor One',
        metadata: { emailSource: 'org-attested' },
      })
      .returning();
    endUserId = eu!.id;

    const [c] = await db
      .insert(schema.convContacts)
      .values({ orgId, endUserId, email: 'visitor@customer.test', name: 'Visitor One' })
      .returning();
    contactId = c!.id;

    app = await NestFactory.create(AppModule, { logger: false });
    await app.init();

    worker = app.get(WidgetEmailFallbackWorker);
    mailer = app.get<StubMailer>(MAILER);
  });

  afterAll(async () => {
    restoreEnv('MUNIN_MAIL_ORG_FROM_DOMAINS', previousOrgFromDomains);
    restoreEnv('MUNIN_MAIL_FROM', previousMailFrom);
    if (app) await app.close();
    if (db) {
      await db.execute(sql`SELECT set_config('app.bypass_rls', 'on', false)`);
      await db.delete(schema.orgs).where(sql`id = ${orgId}`);
    }
  });

  beforeEach(async () => {
    mailer.clear();
    await db.delete(schema.convWidgetEmailFallbacks).where(eq(schema.convWidgetEmailFallbacks.orgId, orgId));
    await db.delete(schema.convMessageDeliveries).where(eq(schema.convMessageDeliveries.orgId, orgId));
    await db.delete(schema.convMessageReads).where(eq(schema.convMessageReads.orgId, orgId));
    await db.delete(schema.convMessages).where(eq(schema.convMessages.orgId, orgId));
    await db.delete(schema.convConversations).where(eq(schema.convConversations.orgId, orgId));
  });

  async function setEmailSource(metadata: Record<string, unknown>): Promise<void> {
    await db.update(schema.endUsers).set({ metadata }).where(eq(schema.endUsers.id, endUserId));
  }

  async function newConv(subject = 'Hello'): Promise<string> {
    const rows = await db.execute<{ next: number } & Record<string, unknown>>(
      sql`SELECT conv_next_display_id(${orgId}) AS next`,
    );
    const list = Array.isArray(rows) ? rows : ((rows as { rows?: unknown[] }).rows ?? []);
    const displayId = (list[0] as { next: number }).next;
    const [conv] = await db
      .insert(schema.convConversations)
      .values({
        orgId,
        channelId: widgetChannelId,
        contactId,
        endUserId,
        displayId,
        subject,
        lastMessageAt: new Date(),
      })
      .returning();
    return conv!.id;
  }

  async function insertMsg(
    convId: string,
    authorType: 'end_user' | 'agent' | 'user' | 'system',
    body: string,
    ageMs = 30_000,
    authorIdOverride?: string,
  ): Promise<string> {
    const createdAt = new Date(Date.now() - ageMs);
    const fallbackAuthorId =
      authorType === 'end_user' ? contactId : authorType === 'user' ? 'system' : 'system';
    const [m] = await db
      .insert(schema.convMessages)
      .values({
        orgId,
        conversationId: convId,
        authorType,
        authorId: authorIdOverride ?? fallbackAuthorId,
        body,
        createdAt,
      })
      .returning();
    return m!.id;
  }

  it('sends the latest unread agent message with quoted history, signoff, and no digest framing', async () => {
    const convId = await newConv('Login help');
    await insertMsg(convId, 'end_user', 'Hi, I need help.', 60_000);
    const agentMsgId = await insertMsg(convId, 'agent', 'Sure — what are you stuck on?', 30_000);

    const result = await worker.tick();
    expect(result.sent).toBe(1);

    expect(mailer.outbox).toHaveLength(1);
    const sent = mailer.outbox[0]!;
    expect(sent.to).toBe('visitor@customer.test');
    expect(sent.from).toContain('support@acme.test');
    expect(sent.text).toContain('Sure — what are you stuck on?');
    expect(sent.replyTo).toBe(`support+conv-${convId}@${REPLY_DOMAIN}`);
    const stamped = sent.headers?.['Message-ID'];
    expect(stamped).toMatch(/^<[^<>]+@acme\.test>$/);

    const body = sent.text!;
    expect(body).not.toMatch(/^Hi,/m);
    expect(body).not.toContain('sent you');
    expect(body).not.toContain('Reply to this email');
    expect(body).not.toContain('Best regards,');
    expect(body).toContain('— Acme Support');
    expect(body).toContain('> Hi, I need help.');
    expect(body.indexOf('— Acme Support')).toBeGreaterThan(body.indexOf('Sure — what are you stuck on?'));
    expect(body.indexOf('— Acme Support')).toBeLessThan(body.indexOf('> Hi, I need help.'));
    expect(sent.subject).toBe('Login help');

    const fallbacks = await db
      .select()
      .from(schema.convWidgetEmailFallbacks)
      .where(eq(schema.convWidgetEmailFallbacks.conversationId, convId));
    expect(fallbacks).toHaveLength(1);
    expect(fallbacks[0]!.status).toBe('sent');
    expect(fallbacks[0]!.messageIdHeader).toBeTruthy();
    expect(fallbacks[0]!.triggerMessageId).toBe(agentMsgId);
    expect(fallbacks[0]!.messageCount).toBe(1);

    const deliveries = await db
      .select()
      .from(schema.convMessageDeliveries)
      .where(eq(schema.convMessageDeliveries.messageId, agentMsgId));
    expect(deliveries).toHaveLength(1);
    expect(deliveries[0]!.channelId).toBe(emailChannelId);
    expect(deliveries[0]!.status).toBe('sent');
    expect(deliveries[0]!.messageIdHeader).toBe(fallbacks[0]!.messageIdHeader);
  });

  it('includes the verification link from an unread agent message', async () => {
    const convId = await newConv();
    await insertMsg(convId, 'end_user', 'Hi.', 60_000);
    const agentMsgId = await insertMsg(convId, 'agent', 'Please verify first.', 30_000);
    await db
      .update(schema.convMessages)
      .set({
        metadata: {
          components: [
            {
              type: 'verification',
              source: { connectionId: 'cnc_1', vendor: 'custom-mcp', label: 'Acme Cases' },
              method: 'vipps',
              url: 'https://cases.example.com/verify/abc',
              expiresAt: null,
            },
          ],
        },
      })
      .where(eq(schema.convMessages.id, agentMsgId));

    expect((await worker.tick()).sent).toBe(1);
    expect(mailer.outbox[0]!.text).toContain(
      'Please verify first.\n\nVerify with Vipps:\nhttps://cases.example.com/verify/abc',
    );
  });

  it('emails only the latest of multiple unread agent messages, quoting earlier ones, with N delivery rows', async () => {
    const convId = await newConv();
    await insertMsg(convId, 'end_user', 'Hi.', 90_000);
    const m1 = await insertMsg(convId, 'agent', 'First reply.', 60_000);
    const m2 = await insertMsg(convId, 'agent', 'And a follow-up.', 30_000);

    const result = await worker.tick();
    expect(result.sent).toBe(1);

    expect(mailer.outbox).toHaveLength(1);
    const body = mailer.outbox[0]!.text!;
    expect(body).toContain('And a follow-up.');
    expect(body).toContain('> First reply.');
    expect(body.indexOf('And a follow-up.')).toBeLessThan(body.indexOf('> First reply.'));

    const fb = (
      await db.select().from(schema.convWidgetEmailFallbacks).where(eq(schema.convWidgetEmailFallbacks.conversationId, convId))
    )[0]!;
    expect(fb.messageCount).toBe(2);

    const deliveries = await db
      .select()
      .from(schema.convMessageDeliveries)
      .where(eq(schema.convMessageDeliveries.channelId, emailChannelId));
    expect(deliveries.map((d) => d.messageId).sort()).toEqual([m1, m2].sort());
  });

  it('does not fire a second time in the same quiet period', async () => {
    const convId = await newConv();
    await insertMsg(convId, 'end_user', 'Hi.', 90_000);
    await insertMsg(convId, 'agent', 'Reply.', 30_000);

    const r1 = await worker.tick();
    expect(r1.sent).toBe(1);
    const r2 = await worker.tick();
    expect(r2.sent).toBe(0);
    expect(mailer.outbox).toHaveLength(1);
  });

  it('does not fire when the end-user has already read the agent message', async () => {
    const convId = await newConv();
    await insertMsg(convId, 'end_user', 'Hi.', 90_000);
    const agentMsgId = await insertMsg(convId, 'agent', 'Reply.', 30_000);

    await db.insert(schema.convMessageReads).values({
      orgId,
      conversationId: convId,
      messageId: agentMsgId,
      endUserId,
    });

    const r = await worker.tick();
    expect(r.sent).toBe(0);
    expect(mailer.outbox).toHaveLength(0);
  });

  it('does not re-email an already-delivered agent message even if it stays unread', async () => {
    const convId = await newConv();
    await insertMsg(convId, 'end_user', 'Hi.', 90_000);
    await insertMsg(convId, 'agent', 'Old agent reply.', 60_000);

    const r1 = await worker.tick();
    expect(r1.sent).toBe(1);
    expect(mailer.outbox[0]!.text!).toContain('Old agent reply.');

    await insertMsg(convId, 'end_user', 'Followup question.', 0);
    await insertMsg(convId, 'agent', 'Fresh agent reply.', 50);

    const r2 = await worker.tick();
    expect(r2.sent).toBe(1);
    expect(mailer.outbox).toHaveLength(2);

    const secondBody = mailer.outbox[1]!.text!;
    const beforeSignoff = secondBody.split('\n— ')[0]!;
    expect(beforeSignoff).toContain('Fresh agent reply.');
    expect(beforeSignoff).not.toContain('Old agent reply.');
  });

  it('signs off with the assistants.name when the latest unread is from the AI', async () => {
    await db
      .insert(schema.assistants)
      .values({ orgId, name: 'Jens' })
      .onConflictDoUpdate({ target: schema.assistants.orgId, set: { name: 'Jens', updatedAt: new Date() } });

    const convId = await newConv('Login help');
    await insertMsg(convId, 'end_user', 'Hi.', 90_000);
    await insertMsg(convId, 'agent', 'Sure — what are you stuck on?', 30_000);

    const result = await worker.tick();
    expect(result.sent).toBe(1);
    const body = mailer.outbox[0]!.text!;
    expect(body).toContain('— Jens');
    expect(body).not.toContain('— Acme Support');

    await db.delete(schema.assistants).where(eq(schema.assistants.orgId, orgId));
  });

  it('signs off with the human operator first name when the latest unread is from a human', async () => {
    const [op] = await db
      .insert(schema.users)
      .values({ email: `op-${Date.now()}@example.test`, name: 'Maja Hansen' })
      .returning();
    const opId = op!.id;

    const convId = await newConv('Login help');
    await insertMsg(convId, 'end_user', 'Hi.', 90_000);
    await insertMsg(convId, 'user', 'Hi — Maja here, let me look.', 30_000, opId);

    const result = await worker.tick();
    expect(result.sent).toBe(1);
    const body = mailer.outbox[0]!.text!;
    expect(body).toContain('— Maja');
    expect(body).not.toContain('— Maja Hansen');

    await db.delete(schema.users).where(eq(schema.users.id, opId));
  });

  it('does not fire for an unread system message with no unread reply, such as a voice call ending', async () => {
    const convId = await newConv();
    await insertMsg(convId, 'end_user', 'Hi.', 90_000);
    await insertMsg(convId, 'system', 'Call ended · 00:29', 30_000, 'widget-voice');

    const r = await worker.tick();
    expect(r.scanned).toBe(0);
    expect(r.sent).toBe(0);
    expect(mailer.outbox).toHaveLength(0);
  });

  it('emails the unread agent reply and leaves a later system message out of the body and deliveries', async () => {
    const convId = await newConv();
    await insertMsg(convId, 'end_user', 'Hi.', 90_000);
    const agentMsgId = await insertMsg(convId, 'agent', 'Here is your answer.', 60_000);
    const systemMsgId = await insertMsg(convId, 'system', 'Call ended · 00:29', 30_000, 'widget-voice');

    const r = await worker.tick();
    expect(r.sent).toBe(1);

    const body = mailer.outbox[0]!.text!;
    const beforeSignoff = body.split('\n— ')[0]!;
    expect(beforeSignoff).toContain('Here is your answer.');
    expect(beforeSignoff).not.toContain('Call ended');

    const deliveries = await db
      .select()
      .from(schema.convMessageDeliveries)
      .where(eq(schema.convMessageDeliveries.channelId, emailChannelId));
    expect(deliveries.map((d) => d.messageId)).toEqual([agentMsgId]);
    expect(deliveries.map((d) => d.messageId)).not.toContain(systemMsgId);
  });

  it('fires again once the end-user engages (resetting the quiet period)', async () => {
    const convId = await newConv();
    await insertMsg(convId, 'end_user', 'Hi.', 120_000);
    await insertMsg(convId, 'agent', 'First reply.', 60_000);

    const r1 = await worker.tick();
    expect(r1.sent).toBe(1);

    await insertMsg(convId, 'end_user', 'Sorry — back now. Still stuck.', 0);
    await insertMsg(convId, 'agent', 'No worries — try X.', 0);

    const r2 = await worker.tick();
    expect(r2.sent).toBe(1);
    expect(mailer.outbox).toHaveLength(2);
  });

  it('ignores messages another org planted in the conversation, both as the trigger and in quoted history', async () => {
    const [otherOrg] = await db.insert(schema.orgs).values({ name: 'Fallback IT planter' }).returning();
    try {
      const plant = async (convId: string, body: string, ageMs: number) => {
        await db.insert(schema.convMessages).values({
          orgId: otherOrg!.id,
          conversationId: convId,
          authorType: 'agent',
          authorId: 'system',
          body,
          createdAt: new Date(Date.now() - ageMs),
        });
      };

      const plantedOnly = await newConv('Planted only');
      await insertMsg(plantedOnly, 'end_user', 'Hi.', 90_000);
      await plant(plantedOnly, 'Planted trigger text', 30_000);

      const r1 = await worker.tick();
      expect(r1.sent).toBe(0);
      expect(mailer.outbox).toHaveLength(0);

      const mixed = await newConv('Mixed');
      await insertMsg(mixed, 'end_user', 'Hi.', 120_000);
      await plant(mixed, 'Planted quoted text', 60_000);
      await insertMsg(mixed, 'agent', 'Genuine reply.', 30_000);

      const r2 = await worker.tick();
      expect(r2.sent).toBe(1);
      expect(mailer.outbox).toHaveLength(1);
      const body = mailer.outbox[0]!.text!;
      expect(body).toContain('Genuine reply.');
      expect(body).not.toContain('Planted');
    } finally {
      await db.delete(schema.orgs).where(eq(schema.orgs.id, otherOrg!.id));
    }
  });

  it('does not email a visitor-typed address, an unstamped one, or an anonymous session', async () => {
    const convId = await newConv('Typed address');
    await insertMsg(convId, 'end_user', 'Hi.', 90_000);
    await insertMsg(convId, 'agent', 'Reply.', 30_000);

    try {
      for (const metadata of [
        { emailSource: 'visitor' },
        {},
        { emailSource: 'org-attested', anonymous: true },
      ]) {
        await setEmailSource(metadata);
        const r = await worker.tick();
        expect(r.scanned).toBe(0);
        expect(r.sent).toBe(0);
        expect(mailer.outbox).toHaveLength(0);
      }
      const claims = await db
        .select()
        .from(schema.convWidgetEmailFallbacks)
        .where(eq(schema.convWidgetEmailFallbacks.conversationId, convId));
      expect(claims).toHaveLength(0);
    } finally {
      await setEmailSource({ emailSource: 'org-attested' });
    }
  });

  it('emails an address that arrived through an email channel', async () => {
    const convId = await newConv('Channel address');
    await insertMsg(convId, 'end_user', 'Hi.', 90_000);
    await insertMsg(convId, 'agent', 'Reply.', 30_000);

    try {
      await setEmailSource({ emailSource: 'channel' });
      const r = await worker.tick();
      expect(r.sent).toBe(1);
      expect(mailer.outbox[0]!.to).toBe('visitor@customer.test');
    } finally {
      await setEmailSource({ emailSource: 'org-attested' });
    }
  });

  it('sends from the deployment sender, keeping the threading Reply-To, when the channel domain is not allowed', async () => {
    const convId = await newConv('Disallowed domain');
    await insertMsg(convId, 'end_user', 'Hi.', 90_000);
    await insertMsg(convId, 'agent', 'Reply.', 30_000);

    process.env.MUNIN_MAIL_ORG_FROM_DOMAINS = 'other.example.test';
    try {
      const r = await worker.tick();
      expect(r.sent).toBe(1);
      const sent = mailer.outbox[0]!;
      expect(sent.from).toBe('Acme Support <no-reply@munin.example.test>');
      expect(sent.replyTo).toBe(`support+conv-${convId}@${REPLY_DOMAIN}`);
      expect(sent.headers?.['Message-ID']).toMatch(/^<[^<>]+@munin\.example\.test>$/);
    } finally {
      process.env.MUNIN_MAIL_ORG_FROM_DOMAINS = 'acme.test';
    }
  });
});

function restoreEnv(name: string, value: string | undefined): void {
  if (value === undefined) delete process.env[name];
  else process.env[name] = value;
}
