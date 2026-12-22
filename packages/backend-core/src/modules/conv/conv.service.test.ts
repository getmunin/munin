import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import {
  ActorIdentity,
  WebhookDispatcher,
  withContext,
  type RequestContext,
} from '@getmunin/core';
import { createDb, runMigrations, schema } from '@getmunin/db';
import { and, eq, sql } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { ConvService, ConvInvalidError } from './conv.service.ts';
import { ConversationClaimsService, REPLY_CLAIM_TTL_MS } from './conv.claims.service.ts';
import { AlertsService } from '../system-alerts/system-alerts.service.ts';
import { CuratorJobsService } from '../curator/curator-jobs.service.ts';
import { stubAttachmentGateway } from './attachments/conv-attachments.test-stub.ts';

const TEST_URL = process.env.TEST_DATABASE_URL;
const skipReason = TEST_URL
  ? null
  : 'Set TEST_DATABASE_URL to a Postgres URL to run conv service tests.';

(skipReason ? describe.skip : describe)('ConvService', () => {
  let db: ReturnType<typeof createDb>;
  let appDb: ReturnType<typeof createDb>;
  let svc: ConvService;
  let orgId: string;
  let userId: string;
  let actor: ActorIdentity;
  let humanActor: ActorIdentity;
  let claims: ConversationClaimsService;

  beforeAll(async () => {
    await runMigrations(TEST_URL!);
    db = createDb(TEST_URL!, { serviceRole: true });
    const appUrl = TEST_URL!.replace(/(postgres(?:ql)?:\/\/)[^:@]+:[^@]+@/, '$1munin_app:munin_app@');
    appDb = createDb(appUrl);

    const ts = Date.now();
    const [org] = await db
      .insert(schema.orgs)
      .values({ name: 'Conv Service Test Org' })
      .returning();
    orgId = org!.id;
    const [user] = await db
      .insert(schema.users)
      .values({ email: `conv-svc-test-${ts}@example.com`, name: 'Test User' })
      .returning();
    userId = user!.id;
    await db.insert(schema.orgMembers).values({ orgId, userId });
    actor = new ActorIdentity('admin_agent', 'agt_conv_test', orgId, ['*'], ['admin']);

    humanActor = new ActorIdentity('user', userId, orgId, ['*'], ['admin']);

    const dispatcher = new WebhookDispatcher();
    claims = new ConversationClaimsService(dispatcher);
    svc = new ConvService(
      dispatcher,
      claims,
      new CuratorJobsService(dispatcher),
      new AlertsService(dispatcher),
      stubAttachmentGateway(),
    );
  });

  afterAll(async () => {
    if (db) {
      await db.execute(sql`SELECT set_config('app.bypass_rls', 'on', false)`);
      await db.delete(schema.orgs).where(sql`id = ${orgId}`);
    }
  });

  beforeEach(async () => {
    await db.execute(sql`SELECT set_config('app.bypass_rls', 'on', false)`);
    await db.execute(sql`DELETE FROM conv_message_deliveries WHERE org_id = ${orgId}`);
    await db.execute(sql`DELETE FROM curator_jobs WHERE org_id = ${orgId}`);
    await db.execute(sql`DELETE FROM outreach_proposals WHERE org_id = ${orgId}`);
    await db.execute(sql`DELETE FROM outreach_campaigns WHERE org_id = ${orgId}`);
    await db.execute(sql`DELETE FROM crm_segments WHERE org_id = ${orgId}`);
    await db.execute(sql`DELETE FROM claims WHERE org_id = ${orgId}`);
    await db.execute(sql`DELETE FROM conv_messages WHERE org_id = ${orgId}`);
    await db.execute(sql`DELETE FROM conv_conversations WHERE org_id = ${orgId}`);
    await db.execute(sql`DELETE FROM conv_topics WHERE org_id = ${orgId}`);
    await db.execute(sql`DELETE FROM conv_channels WHERE org_id = ${orgId}`);
    await db.execute(sql`DELETE FROM webhook_deliveries WHERE webhook_id IN (SELECT id FROM webhooks WHERE org_id = ${orgId})`);
    await db.execute(sql`DELETE FROM webhooks WHERE org_id = ${orgId}`);
    await db.execute(sql`DELETE FROM events WHERE org_id = ${orgId}`);
  });

  function run<T>(fn: () => Promise<T>, runAs: ActorIdentity = actor): Promise<T> {
    return appDb.transaction(async (tx) => {
      await tx.execute(sql`SELECT set_config('app.bypass_rls', 'off', true)`);
      await tx.execute(sql`SELECT set_config('app.org_id', ${runAs.orgId}, true)`);
      const ctx: RequestContext = {
        db: tx,
        actor: runAs,
        correlationId: randomUUID(),
      };
      return withContext(ctx, fn);
    });
  }

  async function insertChannel(input: {
    type: 'email' | 'chat' | 'sms' | 'voice';
    vendor: string;
    name: string;
    config?: Record<string, unknown>;
    defaultAgentMode?: 'auto' | 'draft_only';
  }) {
    await db.execute(sql`SELECT set_config('app.bypass_rls', 'on', false)`);
    const [row] = await db
      .insert(schema.convChannels)
      .values({
        orgId,
        type: input.type,
        vendor: input.vendor,
        name: input.name,
        config: input.config ?? {},
        ...(input.defaultAgentMode ? { defaultAgentMode: input.defaultAgentMode } : {}),
      })
      .returning();
    return row!;
  }

  async function eventTypes(): Promise<string[]> {
    const rows = await db.execute<{ type: string }>(
      sql`SELECT type FROM events WHERE org_id = ${orgId} ORDER BY created_at`,
    );
    return rows.map((r) => r.type);
  }

  describe('channels', () => {
    it('listChannels returns rows in name order', async () => {
      await insertChannel({ type: 'email', vendor: 'smtp', name: 'B' });
      await insertChannel({ type: 'chat', vendor: 'munin', name: 'A' });
      const list = await run(() => svc.listChannels());
      expect(list.map((c) => c.name)).toEqual(['A', 'B']);
    });

    it('listChannels reports the stored defaultAgentMode, defaulting to auto', async () => {
      await insertChannel({ type: 'email', vendor: 'smtp', name: 'Auto' });
      await insertChannel({ type: 'email', vendor: 'smtp', name: 'Draft', defaultAgentMode: 'draft_only' });
      const list = await run(() => svc.listChannels());
      expect(list.find((c) => c.name === 'Auto')!.defaultAgentMode).toBe('auto');
      expect(list.find((c) => c.name === 'Draft')!.defaultAgentMode).toBe('draft_only');
    });

    it('firstActiveChannel returns first by createdAt; null when none', async () => {
      const empty = await run(() => svc.firstActiveChannel());
      expect(empty).toBeNull();
      const ch1 = await insertChannel({ type: 'email', vendor: 'smtp', name: 'First' });
      await insertChannel({ type: 'chat', vendor: 'munin', name: 'Second' });
      const found = await run(() => svc.firstActiveChannel());
      expect(found!.id).toBe(ch1.id);
    });

    it('firstActiveChannel filters by typeHint', async () => {
      await insertChannel({ type: 'email', vendor: 'smtp', name: 'E' });
      const chatCh = await insertChannel({ type: 'chat', vendor: 'munin', name: 'C' });
      const found = await run(() => svc.firstActiveChannel('chat'));
      expect(found!.id).toBe(chatCh.id);
    });

    it('firstActiveChannel ignores inactive channels', async () => {
      const ch = await insertChannel({ type: 'email', vendor: 'smtp', name: 'E' });
      await db
        .update(schema.convChannels)
        .set({ active: false })
        .where(eq(schema.convChannels.id, ch.id));
      const found = await run(() => svc.firstActiveChannel());
      expect(found).toBeNull();
    });

    describe('credential material', () => {
      const CIPHERTEXT = '\\xc30d04020302fake-ciphertext-that-must-not-be-surfaced';
      const IDENTITY_SECRET = 'i'.repeat(64);
      const VENDOR_CHANNELS: Array<{
        name: string;
        type: 'email' | 'chat' | 'sms' | 'voice';
        vendor: string;
        config: Record<string, unknown>;
      }> = [
        {
          name: 'twilio line',
          type: 'sms',
          vendor: 'twilio',
          config: { accountSid: 'AC1', encryptedAuthToken: CIPHERTEXT, fromNumber: '+15005550006' },
        },
        {
          name: 'messagebird line',
          type: 'sms',
          vendor: 'messagebird',
          config: {
            encryptedAccessKey: CIPHERTEXT,
            encryptedSigningKey: CIPHERTEXT,
            originator: 'Munin',
          },
        },
        {
          name: 'vapi line',
          type: 'voice',
          vendor: 'vapi',
          config: {
            encryptedApiKey: CIPHERTEXT,
            encryptedWebhookSecret: CIPHERTEXT,
            assistantId: 'asst_1',
          },
        },
        {
          name: 'threll line',
          type: 'voice',
          vendor: 'threll',
          config: {
            encryptedApiKey: CIPHERTEXT,
            encryptedWebhookSecret: CIPHERTEXT,
            accountId: 'acct_1',
            workerId: 'wrk_1',
          },
        },
        {
          name: 'email inbox',
          type: 'email',
          vendor: 'smtp',
          config: {
            addressing: { fromAddress: 'support@example.com' },
            outbound: {
              provider: 'smtp',
              host: 'smtp.example.com',
              port: 587,
              secure: true,
              username: 'support@example.com',
              encryptedPassword: CIPHERTEXT,
            },
            inbound: {
              provider: 'imap',
              host: 'imap.example.com',
              port: 993,
              secure: true,
              username: 'support@example.com',
              encryptedPassword: CIPHERTEXT,
            },
          },
        },
        {
          name: 'widget',
          type: 'chat',
          vendor: 'munin',
          config: {
            provider: 'widget',
            originAllowlist: ['https://example.com'],
            identityVerificationSecret: IDENTITY_SECRET,
          },
        },
      ];

      it('listChannels surfaces none of it, for any vendor', async () => {
        await db.insert(schema.convChannels).values(
          VENDOR_CHANNELS.map((c) => ({
            orgId,
            type: c.type,
            vendor: c.vendor,
            name: c.name,
            config: c.config,
          })),
        );
        const list = await run(() => svc.listChannels());
        expect(list.map((c) => c.vendor).sort()).toEqual(
          VENDOR_CHANNELS.map((c) => c.vendor).sort(),
        );
        const serialized = JSON.stringify(list);
        expect(serialized).not.toContain(CIPHERTEXT);
        expect(serialized).not.toContain(IDENTITY_SECRET);
        expect(serialized).not.toContain('encrypted');
        expect(serialized).not.toContain('identityVerificationSecret');
        const twilio = list.find((c) => c.vendor === 'twilio')!;
        expect(twilio.config).toEqual({
          accountSid: 'AC1',
          authToken: '••••',
          fromNumber: '+15005550006',
        });
      });

      it('listChannels reports a vendor channel awaiting its credential link', async () => {
        await db.insert(schema.convChannels).values({
          orgId,
          type: 'sms',
          vendor: 'twilio',
          name: 'pending line',
          active: false,
          config: { pendingSetup: { accountSid: 'AC1', fromNumber: '+15005550006' } },
        });
        const [pending] = await run(() => svc.listChannels());
        expect(pending!.needsCredentials).toBe(true);
        expect(pending!.config).toEqual({
          pendingSetup: { accountSid: 'AC1', fromNumber: '+15005550006' },
        });
      });
    });
  });

  describe('topics', () => {
    it('createTopic persists fields and listTopics returns them', async () => {
      const t = await run(() =>
        svc.createTopic({ name: 'Bugs', slug: 'bugs', color: '#ff0000' }),
      );
      expect(t.slug).toBe('bugs');
      expect(t.color).toBe('#ff0000');
      const list = await run(() => svc.listTopics());
      expect(list.map((x) => x.slug)).toEqual(['bugs']);
    });

    it('createTopic rejects invalid slug', async () => {
      await expect(
        run(() => svc.createTopic({ name: 'X', slug: 'BAD slug' })),
      ).rejects.toThrow(ConvInvalidError);
    });

    it('createTopic carries the description through to listTopics', async () => {
      const description = 'Pricing and plans before a purchase. Not invoice disputes.';
      await run(() => svc.createTopic({ name: 'Sales', slug: 'sales', description }));
      const [listed] = await run(() => svc.listTopics());
      expect(listed!.description).toBe(description);
    });

    it('createTopic stores a blank description as null', async () => {
      const t = await run(() => svc.createTopic({ name: 'Blank', slug: 'blank', description: '  ' }));
      expect(t.description).toBeNull();
    });

    it('updateTopic rewrites the description and leaves untouched fields alone', async () => {
      const created = await run(() =>
        svc.createTopic({ name: 'Support', slug: 'support', description: 'first pass' }),
      );
      const updated = await run(() =>
        svc.updateTopic({ topicId: created.id, description: 'Anything broken for an existing customer.' }),
      );
      expect(updated.description).toBe('Anything broken for an existing customer.');
      expect(updated.name).toBe('Support');
      expect(updated.slug).toBe('support');
    });

    it('updateTopic clears the description when passed null', async () => {
      const created = await run(() =>
        svc.createTopic({ name: 'Temp', slug: 'temp', description: 'to be removed' }),
      );
      const updated = await run(() => svc.updateTopic({ topicId: created.id, description: null }));
      expect(updated.description).toBeNull();
    });

    it('updateTopic rejects an empty patch', async () => {
      const created = await run(() => svc.createTopic({ name: 'Patchless', slug: 'patchless' }));
      await expect(run(() => svc.updateTopic({ topicId: created.id }))).rejects.toThrow(
        ConvInvalidError,
      );
    });

    it('updateTopic 404s on a topic from another org', async () => {
      await expect(run(() => svc.updateTopic({ topicId: 'ctp_nope', name: 'X' }))).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('conversations', () => {
    async function seedChannel() {
      return insertChannel({ type: 'email', vendor: 'smtp', name: 'Support' });
    }

    it('createConversation rejects unknown channel and inactive channel', async () => {
      await expect(
        run(() =>
          svc.createConversation({
            channelId: randomUUID(),
            body: 'hi',
            authorType: 'agent',
            authorId: actor.id,
          }),
        ),
      ).rejects.toThrow(NotFoundException);
      const ch = await seedChannel();
      await db
        .update(schema.convChannels)
        .set({ active: false })
        .where(eq(schema.convChannels.id, ch.id));
      await expect(
        run(() =>
          svc.createConversation({
            channelId: ch.id,
            body: 'hi',
            authorType: 'agent',
            authorId: actor.id,
          }),
        ),
      ).rejects.toThrow(ConvInvalidError);
    });

    it('createConversation persists conversation + first message and emits webhooks', async () => {
      const ch = await seedChannel();
      const conv = await run(() =>
        svc.createConversation({
          channelId: ch.id,
          body: 'first message',
          subject: 'subj',
          authorType: 'agent',
          authorId: actor.id,
        }),
      );
      expect(conv.subject).toBe('subj');
      expect(conv.messages).toHaveLength(1);
      expect(conv.messages[0]!.body).toBe('first message');
      const types = await eventTypes();
      expect(types).toContain('conversation.created');
      expect(types).toContain('conversation.message.sent');
    });

    it('createConversation inherits the channel defaultAgentMode; explicit mode still wins', async () => {
      const ch = await insertChannel({ type: 'email', vendor: 'smtp', name: 'Outreach', defaultAgentMode: 'draft_only' });
      const inherited = await run(() =>
        svc.createConversation({
          channelId: ch.id,
          body: 'inbound',
          authorType: 'end_user',
          authorId: 'eu-inherit',
        }),
      );
      expect(inherited.agentMode).toBe('draft_only');
      const explicit = await run(() =>
        svc.createConversation({
          channelId: ch.id,
          body: 'agent-started',
          authorType: 'agent',
          authorId: actor.id,
          agentMode: 'auto',
        }),
      );
      expect(explicit.agentMode).toBe('auto');
    });

    it('createConversation by an end_user emits message.received event', async () => {
      const ch = await seedChannel();
      await run(() =>
        svc.createConversation({
          channelId: ch.id,
          body: 'inbound',
          authorType: 'end_user',
          authorId: 'eu-1',
        }),
      );
      expect(await eventTypes()).toContain('conversation.message.received');
    });

    it('listConversations filters by status, topic, endUser', async () => {
      const ch = await seedChannel();
      await run(() =>
        svc.createConversation({
          channelId: ch.id,
          body: 'a',
          authorType: 'agent',
          authorId: actor.id,
        }),
      );
      const list = await run(() => svc.listConversations({}));
      expect(list).toHaveLength(1);
      const closed = await run(() => svc.listConversations({ status: 'closed' }));
      expect(closed).toHaveLength(0);
    });

    it('getConversation returns 404 for unknown id', async () => {
      await expect(run(() => svc.getConversation(randomUUID()))).rejects.toThrow(
        NotFoundException,
      );
    });

    it('getConversation returns messages in createdAt order', async () => {
      const ch = await seedChannel();
      const conv = await run(() =>
        svc.createConversation({
          channelId: ch.id,
          body: 'first',
          authorType: 'agent',
          authorId: actor.id,
        }),
      );
      await run(() =>
        svc.sendMessage({
          conversationId: conv.id,
          body: 'second',
          authorType: 'agent',
          authorId: actor.id,
        }),
      );
      const detail = await run(() => svc.getConversation(conv.id));
      expect(detail.messages.map((m) => m.body)).toEqual(['first', 'second']);
    });

    it('getConversation resolves counterpart identity, preferring the contact over the end user', async () => {
      const ch = await seedChannel();
      const [endUser] = await db
        .insert(schema.endUsers)
        .values({ orgId, email: 'eu@example.com', name: 'End User' })
        .returning();
      const [contact] = await db
        .insert(schema.convContacts)
        .values({ orgId, endUserId: endUser!.id, email: 'contact@example.com', name: 'Contact' })
        .returning();
      const conv = await run(() =>
        svc.createConversation({
          channelId: ch.id,
          body: 'hi',
          authorType: 'agent',
          authorId: actor.id,
          endUserId: endUser!.id,
          contactId: contact!.id,
        }),
      );
      const detail = await run(() => svc.getConversation(conv.id));
      expect(detail.contactEmail).toBe('contact@example.com');
      expect(detail.contactName).toBe('Contact');
    });

    it('getConversation falls back to the end user when no contact is linked', async () => {
      const ch = await seedChannel();
      const [endUser] = await db
        .insert(schema.endUsers)
        .values({ orgId, email: 'lonely@example.com', name: 'Lonely' })
        .returning();
      const conv = await run(() =>
        svc.createConversation({
          channelId: ch.id,
          body: 'hi',
          authorType: 'agent',
          authorId: actor.id,
          endUserId: endUser!.id,
        }),
      );
      const detail = await run(() => svc.getConversation(conv.id));
      expect(detail.contactEmail).toBe('lonely@example.com');
      expect(detail.contactName).toBe('Lonely');
    });
  });

  describe('messaging', () => {
    async function seedConversation(channelType: 'email' | 'chat' = 'email') {
      const vendor = channelType === 'email' ? 'smtp' : 'munin';
      const ch = await insertChannel({ type: channelType, vendor, name: 'X' });
      const conv = await run(() =>
        svc.createConversation({
          channelId: ch.id,
          body: 'hello',
          authorType: 'agent',
          authorId: actor.id,
        }),
      );
      return { ch, conv };
    }

    it('sendMessage 404s on unknown conversation', async () => {
      await expect(
        run(() =>
          svc.sendMessage({
            conversationId: randomUUID(),
            body: 'x',
            authorType: 'agent',
            authorId: actor.id,
          }),
        ),
      ).rejects.toThrow(NotFoundException);
    });

    it('sendMessage emits sent event for staff and queues an email outbound', async () => {
      const { conv } = await seedConversation('email');
      await db.execute(sql`DELETE FROM events WHERE org_id = ${orgId}`);
      const m = await run(() =>
        svc.sendMessage({
          conversationId: conv.id,
          body: 'reply',
          authorType: 'agent',
          authorId: actor.id,
        }),
      );
      expect(m.body).toBe('reply');
      expect(await eventTypes()).toContain('conversation.message.sent');
      const deliveries = await db.execute<{ id: string }>(
        sql`SELECT id FROM conv_message_deliveries WHERE message_id = ${m.id}`,
      );
      expect(deliveries).toHaveLength(1);
    });

    it('sendMessage by end_user on email channel does NOT enqueue outbound delivery', async () => {
      const { conv } = await seedConversation('email');
      await db.execute(sql`DELETE FROM conv_message_deliveries WHERE org_id = ${orgId}`);
      const m = await run(() =>
        svc.sendMessage({
          conversationId: conv.id,
          body: 'inbound',
          authorType: 'end_user',
          authorId: 'eu-1',
        }),
      );
      const deliveries = await db.execute<{ id: string }>(
        sql`SELECT id FROM conv_message_deliveries WHERE message_id = ${m.id}`,
      );
      expect(deliveries).toHaveLength(0);
      expect(await eventTypes()).toContain('conversation.message.received');
    });

    it('sendMessage on non-email channel does not enqueue outbound delivery', async () => {
      const { conv } = await seedConversation('chat');
      const m = await run(() =>
        svc.sendMessage({
          conversationId: conv.id,
          body: 'chat reply',
          authorType: 'agent',
          authorId: actor.id,
        }),
      );
      const deliveries = await db.execute<{ id: string }>(
        sql`SELECT id FROM conv_message_deliveries WHERE message_id = ${m.id}`,
      );
      expect(deliveries).toHaveLength(0);
    });

    it('sendMessage with internal=true does not emit external webhooks', async () => {
      const { conv } = await seedConversation('email');
      await db.execute(sql`DELETE FROM events WHERE org_id = ${orgId}`);
      await run(() =>
        svc.sendMessage({
          conversationId: conv.id,
          body: 'private note',
          internal: true,
          authorType: 'agent',
          authorId: actor.id,
        }),
      );
      const types = await eventTypes();
      expect(types).not.toContain('conversation.message.sent');
    });
  });

  describe('assignment and status', () => {
    async function seedConv() {
      const ch = await insertChannel({ type: 'email', vendor: 'smtp', name: 'X' });
      return run(() =>
        svc.createConversation({
          channelId: ch.id,
          body: 'hi',
          authorType: 'agent',
          authorId: actor.id,
        }),
      );
    }

    it('assignConversation sets assignee and emits webhook', async () => {
      const conv = await seedConv();
      const assigned = await run(() =>
        svc.assignConversation({ id: conv.id, assigneeUserId: userId }),
      );
      expect(assigned.assigneeUserId).toBe(userId);
      expect(await eventTypes()).toContain('conversation.assigned');
    });

    it('assignConversation 404s on unknown id', async () => {
      await expect(
        run(() => svc.assignConversation({ id: randomUUID(), assigneeUserId: null })),
      ).rejects.toThrow(NotFoundException);
    });

    it('assignConversation rejects a non-member assignee (no constraint 500)', async () => {
      const conv = await seedConv();
      await expect(
        run(() => svc.assignConversation({ id: conv.id, assigneeUserId: 'user_not_a_member' })),
      ).rejects.toThrow(BadRequestException);
    });

    it('changeStatus open/closed/spam transitions emit webhook', async () => {
      const conv = await seedConv();
      const closed = await run(() => svc.changeStatus({ id: conv.id, status: 'closed' }));
      expect(closed.status).toBe('closed');
      expect(await eventTypes()).toContain('conversation.status_changed');
    });

    it('changeStatus to closed releases a human claim held by another actor, so the next reply is not blocked', async () => {
      const conv = await seedConv();
      await run(() => claims.claim({ conversationId: conv.id }), humanActor);
      expect(await run(() => claims.isClaimed(conv.id))).toBe(true);

      await run(() => svc.changeStatus({ id: conv.id, status: 'closed' }));

      expect(await run(() => claims.getActiveClaim(conv.id))).toBeNull();
      expect(await eventTypes()).toContain('conversation.released');
    });

    it('changeStatus to spam releases a human claim', async () => {
      const conv = await seedConv();
      await run(() => claims.claim({ conversationId: conv.id }), humanActor);
      await run(() => svc.changeStatus({ id: conv.id, status: 'spam' }));
      expect(await run(() => claims.getActiveClaim(conv.id))).toBeNull();
    });

    it('changeStatus to snoozed leaves a human claim in place', async () => {
      const conv = await seedConv();
      await run(() => claims.claim({ conversationId: conv.id }), humanActor);
      await run(() =>
        svc.changeStatus({
          id: conv.id,
          status: 'snoozed',
          snoozeUntil: new Date(Date.now() + 60_000).toISOString(),
        }),
      );
      expect(await run(() => claims.getActiveClaim(conv.id))).not.toBeNull();
    });

    it('changeStatus to closed enqueues a CRM contact-extract curator job', async () => {
      const conv = await seedConv();
      await run(() => svc.changeStatus({ id: conv.id, status: 'closed' }));
      const rows = await db.execute<{ job_uri: string; dedupe_key: string | null }>(
        sql`SELECT job_uri, dedupe_key FROM curator_jobs WHERE org_id = ${orgId}`,
      );
      const extractJob = rows.find((r) => r.job_uri === 'skill://crm/extract-contact-from-message');
      expect(extractJob).toBeDefined();
      expect(extractJob!.dedupe_key).toBe(`crm-contact-extract:conv:${conv.id}`);
    });

    it('inbound end_user message on outreach conv (draft_only) enqueues outreach reply-draft', async () => {
      const ch = await insertChannel({ type: 'email', vendor: 'smtp', name: 'outreach-ch' });
      const [seg] = await db
        .insert(schema.crmSegments)
        .values({
          orgId,
          name: 'outreach-seg',
          filterDefinition: {},
          createdByActorType: 'admin_agent',
          createdByActorId: 'test',
        })
        .returning();
      const [camp] = await db
        .insert(schema.outreachCampaigns)
        .values({
          orgId,
          name: 'outreach-camp',
          brief: 'test',
          segmentId: seg!.id,
          channelId: ch.id,
          enabled: true,
          createdByActorType: 'admin_agent',
          createdByActorId: 'test',
        })
        .returning();
      const conv = await run(() =>
        svc.createConversation({
          channelId: ch.id,
          body: 'first outreach email',
          authorType: 'agent',
          authorId: actor.id,
          outreachCampaignId: camp!.id,
          agentMode: 'draft_only',
        }),
      );
      await run(() =>
        svc.sendMessage({
          conversationId: conv.id,
          body: 'Tell me more',
          authorType: 'end_user',
          authorId: 'eu_test',
        }),
      );
      const rows = await db.execute<{ job_uri: string; dedupe_key: string | null }>(
        sql`SELECT job_uri, dedupe_key FROM curator_jobs WHERE org_id = ${orgId} AND job_uri = 'skill://outreach/draft-reply-email'`,
      );
      expect(rows.length).toBe(1);
      expect(rows[0]!.dedupe_key).toMatch(/^outreach-draft-reply:msg:cvm_/);
    });

    it('inbound on an outreach conv with autoDraftReplies=false does NOT enqueue reply-draft', async () => {
      const ch = await insertChannel({ type: 'email', vendor: 'smtp', name: 'outreach-ch-noreply' });
      const [seg] = await db
        .insert(schema.crmSegments)
        .values({
          orgId,
          name: 'outreach-seg-noreply',
          filterDefinition: {},
          createdByActorType: 'admin_agent',
          createdByActorId: 'test',
        })
        .returning();
      const [camp] = await db
        .insert(schema.outreachCampaigns)
        .values({
          orgId,
          name: 'outreach-camp-noreply',
          brief: 'test',
          segmentId: seg!.id,
          channelId: ch.id,
          enabled: true,
          autoDraftReplies: false,
          createdByActorType: 'admin_agent',
          createdByActorId: 'test',
        })
        .returning();
      const conv = await run(() =>
        svc.createConversation({
          channelId: ch.id,
          body: 'first outreach email',
          authorType: 'agent',
          authorId: actor.id,
          outreachCampaignId: camp!.id,
          agentMode: 'draft_only',
        }),
      );
      await run(() =>
        svc.sendMessage({
          conversationId: conv.id,
          body: 'Tell me more',
          authorType: 'end_user',
          authorId: 'eu_test',
        }),
      );
      const rows = await db.execute<{ job_uri: string }>(
        sql`SELECT job_uri FROM curator_jobs WHERE org_id = ${orgId} AND job_uri = 'skill://outreach/draft-reply-email' AND (source_event_payload->>'conversationId') = ${conv.id}`,
      );
      expect(rows.length).toBe(0);
    });

    it('inbound on a non-outreach conv does NOT enqueue reply-draft', async () => {
      const conv = await seedConv();
      await run(() =>
        svc.sendMessage({
          conversationId: conv.id,
          body: 'hi',
          authorType: 'end_user',
          authorId: 'eu_test',
        }),
      );
      const rows = await db.execute<{ job_uri: string }>(
        sql`SELECT job_uri FROM curator_jobs WHERE org_id = ${orgId} AND job_uri = 'skill://outreach/draft-reply-email'`,
      );
      expect(rows.length).toBe(0);
    });

    it('changeStatus to non-closed (e.g. snoozed) does NOT enqueue contact-extract', async () => {
      const conv = await seedConv();
      await run(() =>
        svc.changeStatus({
          id: conv.id,
          status: 'snoozed',
          snoozeUntil: new Date(Date.now() + 60_000).toISOString(),
        }),
      );
      const rows = await db.execute<{ job_uri: string }>(
        sql`SELECT job_uri FROM curator_jobs WHERE org_id = ${orgId}`,
      );
      expect(rows.find((r) => r.job_uri === 'skill://crm/extract-contact-from-message')).toBeUndefined();
    });

    it('changeStatus snoozed requires snoozeUntil', async () => {
      const conv = await seedConv();
      await expect(
        run(() => svc.changeStatus({ id: conv.id, status: 'snoozed' })),
      ).rejects.toThrow(ConvInvalidError);
      const snoozed = await run(() =>
        svc.changeStatus({
          id: conv.id,
          status: 'snoozed',
          snoozeUntil: new Date(Date.now() + 60_000).toISOString(),
        }),
      );
      expect(snoozed.status).toBe('snoozed');
    });

    it('changeStatus 404s on unknown id', async () => {
      await expect(
        run(() => svc.changeStatus({ id: randomUUID(), status: 'closed' })),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('KB curation trigger', () => {
    const DRAFT = 'The effective rate is about 11.9%.';

    async function seedFlaggedConvWithDraft(retrievedDocumentIds?: string[]) {
      const ch = await insertChannel({
        type: 'chat',
        vendor: 'munin',
        name: `curation-${randomUUID().slice(0, 8)}`,
      });
      const conv = await run(() =>
        svc.createConversation({
          channelId: ch.id,
          body: 'What rate do you offer?',
          authorType: 'end_user',
          authorId: 'eu_test',
          agentMode: 'draft_only',
        }),
      );
      const draft = await run(() =>
        svc.setDraftReply({ conversationId: conv.id, body: DRAFT, retrievedDocumentIds }),
      );
      await run(() => svc.requestHandover({ conversationId: conv.id, reason: 'draft ready' }));
      return { conv, draft };
    }

    async function curationJobs(): Promise<{ user_prompt: string; dedupe_key: string | null }[]> {
      return db.execute<{ user_prompt: string; dedupe_key: string | null }>(
        sql`SELECT user_prompt, dedupe_key FROM curator_jobs
            WHERE org_id = ${orgId} AND job_uri = 'skill://kb/review-content'`,
      );
    }

    it('files no candidate when the human sends the agent draft unchanged', async () => {
      const { conv, draft } = await seedFlaggedConvWithDraft();
      await run(() =>
        svc.sendMessage({
          conversationId: conv.id,
          body: DRAFT,
          authorType: 'user',
          authorId: userId,
          fromDraftId: draft.id,
        }),
      );
      expect(await curationJobs()).toEqual([]);
    });

    it('treats a reflowed draft as unchanged rather than as new knowledge', async () => {
      const { conv, draft } = await seedFlaggedConvWithDraft();
      await run(() =>
        svc.sendMessage({
          conversationId: conv.id,
          body: `  The effective rate is\n  about 11.9%.  `,
          authorType: 'user',
          authorId: userId,
          fromDraftId: draft.id,
        }),
      );
      expect(await curationJobs()).toEqual([]);
    });

    it('curates in delta mode when the human corrects the draft, naming both messages', async () => {
      const { conv, draft } = await seedFlaggedConvWithDraft(['kdoc_rates']);
      const sent = await run(() =>
        svc.sendMessage({
          conversationId: conv.id,
          body: 'The effective rate is about 9.4%.',
          authorType: 'user',
          authorId: userId,
          fromDraftId: draft.id,
        }),
      );
      const jobs = await curationJobs();
      expect(jobs.length).toBe(1);
      expect(jobs[0]!.dedupe_key).toBe(`kb-curation:msg:${sent.id}`);
      expect(jobs[0]!.user_prompt).toContain('Delta mode');
      expect(jobs[0]!.user_prompt).toContain(draft.id);
      expect(jobs[0]!.user_prompt).toContain(sent.id);
      expect(jobs[0]!.user_prompt).toContain('kdoc_rates');
    });

    it('curates in gap mode when a human answers without going through a draft', async () => {
      const { conv } = await seedFlaggedConvWithDraft();
      await run(() =>
        svc.sendMessage({
          conversationId: conv.id,
          body: 'We waive the setup fee for non-profits.',
          authorType: 'user',
          authorId: userId,
        }),
      );
      const jobs = await curationJobs();
      expect(jobs.length).toBe(1);
      expect(jobs[0]!.user_prompt).toContain('Gap mode');
    });

    it('stamps the approved draft on the sent message and retires the draft', async () => {
      const { conv, draft } = await seedFlaggedConvWithDraft(['kdoc_rates']);
      const sent = await run(() =>
        svc.sendMessage({
          conversationId: conv.id,
          body: 'The effective rate is about 9.4%.',
          authorType: 'user',
          authorId: userId,
          fromDraftId: draft.id,
        }),
      );
      expect(sent.metadata['approvedDraft']).toEqual({
        draftMessageId: draft.id,
        draftBody: DRAFT,
        edited: true,
        retrievedDocumentIds: ['kdoc_rates'],
      });
      const [row] = await db.execute<{ metadata: Record<string, unknown> }>(
        sql`SELECT metadata FROM conv_messages WHERE id = ${draft.id}`,
      );
      expect(row!.metadata).toEqual({
        kind: 'draft_reply_sent',
        sentMessageId: sent.id,
        retrievedDocumentIds: ['kdoc_rates'],
      });
    });

    it('leaves a retired draft out of the pending-draft lookup', async () => {
      const { conv, draft } = await seedFlaggedConvWithDraft();
      await run(() =>
        svc.sendMessage({
          conversationId: conv.id,
          body: DRAFT,
          authorType: 'user',
          authorId: userId,
          fromDraftId: draft.id,
        }),
      );
      expect(await run(() => svc.clearDraftReply(conv.id))).toEqual({ cleared: 0 });
    });

    it('rejects a fromDraftId that is not a pending draft on the conversation', async () => {
      const { conv, draft } = await seedFlaggedConvWithDraft();
      const other = await seedFlaggedConvWithDraft();
      await expect(
        run(() =>
          svc.sendMessage({
            conversationId: conv.id,
            body: DRAFT,
            authorType: 'user',
            authorId: userId,
            fromDraftId: other.draft.id,
          }),
        ),
      ).rejects.toThrow(BadRequestException);
      await run(() =>
        svc.sendMessage({
          conversationId: conv.id,
          body: DRAFT,
          authorType: 'user',
          authorId: userId,
          fromDraftId: draft.id,
        }),
      );
    });
  });

  describe('review queue read model', () => {
    const userActor = () =>
      new ActorIdentity('user', userId, orgId, ['*'], ['admin'], undefined, undefined, undefined, userId);

    async function seedQueueConversation(opts?: {
      withContact?: boolean;
      withTopic?: boolean;
      endUser?: { name?: string | null; email?: string | null; phone?: string | null };
    }) {
      const suffix = randomUUID().slice(0, 8);
      const ch = await insertChannel({ type: 'chat', vendor: 'munin', name: `queue-${suffix}` });
      await db.execute(sql`SELECT set_config('app.bypass_rls', 'on', false)`);
      const [endUser] = await db
        .insert(schema.endUsers)
        .values({
          orgId,
          email: `anders-${suffix}@example.com`,
          name: 'Anders Vik',
          ...opts?.endUser,
        })
        .returning();
      const [contact] =
        opts?.withContact === false
          ? [undefined]
          : await db
              .insert(schema.convContacts)
              .values({ orgId, endUserId: endUser!.id, name: 'Anders V. (contact)', email: `contact-${suffix}@example.com` })
              .returning();
      const [topic] =
        opts?.withTopic === false
          ? [undefined]
          : await db
              .insert(schema.convTopics)
              .values({ orgId, name: 'Document requests', slug: `docs-${suffix}` })
              .returning();
      const conv = await run(() =>
        svc.createConversation({
          channelId: ch.id,
          body: 'Payslip upload keeps failing',
          authorType: 'end_user',
          authorId: endUser!.id,
          endUserId: endUser!.id,
          contactId: contact?.id,
          topicId: topic?.id,
          agentMode: 'draft_only',
        }),
      );
      return { ch, endUser: endUser!, contact, topic, conv };
    }

    it('enriches queue rows with customer, topic, channel, claim, note count and pending draft', async () => {
      const { conv, topic } = await seedQueueConversation();
      await run(() => svc.setDraftReply({ conversationId: conv.id, body: 'Try the camera path instead.' }));
      await db.insert(schema.claims).values({
        orgId,
        entityType: 'conversation',
        entityId: conv.id,
        userId,
        expiresAt: new Date(Date.now() + 60_000),
      });
      await run(
        () =>
          svc.sendMessage({
            conversationId: conv.id,
            body: 'Called him — he will retake the scan with the phone camera.',
            internal: true,
            authorType: 'user',
            authorId: userId,
          }),
        userActor(),
      );
      const page = await run(() => svc.listConversationQueuePage({}));
      const item = page.items.find((i) => i.id === conv.id);
      expect(item).toBeDefined();
      expect(item!.customerName).toBe('Anders V. (contact)');
      expect(item!.channelType).toBe('chat');
      expect(item!.topicName).toBe('Document requests');
      expect(item!.topicSlug).toBe(topic!.slug);
      expect(item!.claim).toMatchObject({ holderId: userId, holderName: 'Test User' });
      expect(item!.hasPendingDraft).toBe(true);
    });

    it('falls back to the end-user identity when no contact is linked', async () => {
      const { conv } = await seedQueueConversation({ withContact: false, withTopic: false });
      const page = await run(() => svc.listConversationQueuePage({}));
      const item = page.items.find((i) => i.id === conv.id);
      expect(item!.customerName).toBe('Anders Vik');
      expect(item!.topicName).toBeNull();
      expect(item!.claim).toBeNull();
      expect(item!.hasPendingDraft).toBe(false);
    });

    it('carries the caller phone number for a queue row with no name or email', async () => {
      const { conv } = await seedQueueConversation({
        withContact: false,
        withTopic: false,
        endUser: { name: null, email: null, phone: '+4799999999' },
      });
      const page = await run(() => svc.listConversationQueuePage({}));
      const item = page.items.find((i) => i.id === conv.id);
      expect(item!.customerName).toBeNull();
      expect(item!.customerEmail).toBeNull();
      expect(item!.customerPhone).toBe('+4799999999');
    });

    it('an internal note must not bump last_message_at or reorder the queue', async () => {
      const a = await seedQueueConversation();
      const b = await seedQueueConversation();
      const before = await run(() => svc.getConversation(a.conv.id));
      await run(
        () =>
          svc.sendMessage({
            conversationId: a.conv.id,
            body: 'Recording context for whoever picks this up.',
            internal: true,
            authorType: 'user',
            authorId: userId,
          }),
        userActor(),
      );
      const after = await run(() => svc.getConversation(a.conv.id));
      expect(after.lastMessageAt).toBe(before.lastMessageAt);
      const page = await run(() => svc.listConversationQueuePage({}));
      const ids = page.items.map((i) => i.id);
      expect(ids.indexOf(b.conv.id)).toBeLessThan(ids.indexOf(a.conv.id));
    });

    it('an unconditional topic automation mode overrides the conversation agent mode everywhere it is read', async () => {
      const { conv, topic } = await seedQueueConversation();
      await db
        .update(schema.convTopics)
        .set({ agentMode: 'off' })
        .where(eq(schema.convTopics.id, topic!.id));
      const detail = await run(() => svc.getConversation(conv.id));
      expect(detail.agentMode).toBe('off');
      const page = await run(() => svc.listConversationQueuePage({}));
      const item = page.items.find((i) => i.id === conv.id)!;
      expect(item.agentMode).toBe('off');
      expect(item.topicAgentMode).toBe('off');
    });

    it('reads report an ungated auto topic as drafting while still naming the topic mode operators set', async () => {
      const { conv, topic } = await seedQueueConversation();
      await db
        .update(schema.convTopics)
        .set({ agentMode: 'auto' })
        .where(eq(schema.convTopics.id, topic!.id));
      const detail = await run(() => svc.getConversation(conv.id));
      expect(detail.agentMode).toBe('draft_only');
      const page = await run(() => svc.listConversationQueuePage({}));
      const item = page.items.find((i) => i.id === conv.id)!;
      expect(item.agentMode).toBe('draft_only');
      expect(item.topicAgentMode).toBe('auto');
    });

    it('stamps a user internal message as internal_note and announces conversation.note_added', async () => {
      const { conv } = await seedQueueConversation();
      const note = await run(
        () =>
          svc.sendMessage({
            conversationId: conv.id,
            body: 'Legal wants the retention period spelled out first.',
            internal: true,
            authorType: 'user',
            authorId: userId,
          }),
        userActor(),
      );
      expect(note.metadata).toEqual({ kind: 'internal_note' });
      const types = await eventTypes();
      expect(types).toContain('conversation.note_added');
      expect(types).not.toContain('conversation.message.sent');
    });

    it('an agent internal note passes the claim guard; an agent public reply does not', async () => {
      const { conv } = await seedQueueConversation();
      await db.insert(schema.claims).values({
        orgId,
        entityType: 'conversation',
        entityId: conv.id,
        userId,
        expiresAt: new Date(Date.now() + 60_000),
      });
      const note = await run(() =>
        svc.sendMessage({
          conversationId: conv.id,
          body: 'Draft request failed: provider unavailable.',
          internal: true,
          authorType: 'agent',
          authorId: 'agt_note',
        }),
      );
      expect(note.metadata).toEqual({ kind: 'internal_note' });
      await expect(
        run(() =>
          svc.sendMessage({
            conversationId: conv.id,
            body: 'public reply while claimed',
            authorType: 'agent',
            authorId: 'agt_note',
          }),
        ),
      ).rejects.toThrow('handover_active');
    });

    it('a note leaves needsHumanAttention standing', async () => {
      const { conv } = await seedQueueConversation();
      await run(() => svc.requestHandover({ conversationId: conv.id, reason: 'two systems disagree' }));
      await run(
        () =>
          svc.sendMessage({
            conversationId: conv.id,
            body: 'Waiting on the bank to confirm.',
            internal: true,
            authorType: 'user',
            authorId: userId,
          }),
        userActor(),
      );
      const detail = await run(() => svc.getConversation(conv.id));
      expect(detail.needsHumanAttention).toBe(true);
    });

    it('requestHandover records the reason as an internal agent note, never a system divider', async () => {
      const { conv } = await seedQueueConversation();
      await run(() => svc.requestHandover({ conversationId: conv.id, reason: 'needs a human' }));
      const [row] = await db.execute<{
        author_type: string;
        internal: boolean;
        metadata: Record<string, unknown>;
      }>(
        sql`SELECT author_type, internal, metadata FROM conv_messages
            WHERE conversation_id = ${conv.id} AND body = 'Agent requested handover: needs a human'`,
      );
      expect(row!.author_type).toBe('agent');
      expect(row!.internal).toBe(true);
      expect(row!.metadata['kind']).toBe('internal_note');
    });

    it('requestHandover is a no-op while a teammate holds the claim, so nobody is paged for a conversation already owned', async () => {
      const { conv } = await seedQueueConversation();
      await run(() => claims.claim({ conversationId: conv.id }), humanActor);
      const summary = await run(() =>
        svc.requestHandover({
          conversationId: conv.id,
          reason: 'customs question',
          suggestedReply: 'No customs duty applies.',
        }),
      );
      expect(summary.needsHumanAttention).toBe(false);
      const detail = await run(() => svc.getConversation(conv.id));
      expect(detail.needsHumanAttention).toBe(false);
      const internal = await db.execute<{ id: string }>(
        sql`SELECT id FROM conv_messages WHERE conversation_id = ${conv.id} AND internal = true`,
      );
      expect(internal).toHaveLength(0);
      const flagged = await db.execute<{ id: string }>(
        sql`SELECT id FROM events
            WHERE org_id = ${orgId} AND type = 'conversation.handover_requested'
              AND payload ->> 'conversationId' = ${conv.id}`,
      );
      expect(flagged).toHaveLength(0);

      await run(() => claims.release({ conversationId: conv.id }), humanActor);
      const afterRelease = await run(() =>
        svc.requestHandover({ conversationId: conv.id, reason: 'customs question' }),
      );
      expect(afterRelease.needsHumanAttention).toBe(true);
    });

    it('a take-over holds the conversation until released, so a customer reply hours later still finds the agent locked out', async () => {
      const { conv } = await seedQueueConversation();
      const taken = await run(() => claims.claim({ conversationId: conv.id }), userActor());
      expect(taken.expiresAt).toBeNull();

      await db.execute(
        sql`UPDATE claims SET created_at = now() - interval '3 hours' WHERE entity_id = ${conv.id}`,
      );
      await expect(
        run(() =>
          svc.sendMessage({
            conversationId: conv.id,
            body: 'Thanks for the photos.',
            authorType: 'agent',
            authorId: 'agt_followup',
          }),
        ),
      ).rejects.toThrow('handover_active');
      const handover = await run(() =>
        svc.requestHandover({ conversationId: conv.id, reason: 'defers to a human' }),
      );
      expect(handover.needsHumanAttention).toBe(false);

      await run(() => claims.release({ conversationId: conv.id }), userActor());
      expect(await run(() => claims.getActiveClaim(conv.id))).toBeNull();
    });

    it('replying under a take-over keeps the hold instead of shortening it to the reply window', async () => {
      const { conv } = await seedQueueConversation();
      await run(() => claims.claim({ conversationId: conv.id }), userActor());
      await run(
        () =>
          svc.sendMessage({
            conversationId: conv.id,
            body: 'Could you send a photo of the frame?',
            authorType: 'user',
            authorId: userId,
          }),
        userActor(),
      );
      const claim = await run(() => claims.getActiveClaim(conv.id));
      expect(claim?.expiresAt).toBeNull();
    });

    it('a reply without a take-over claims only for the reply window', async () => {
      const { conv } = await seedQueueConversation();
      const before = Date.now();
      await run(
        () =>
          svc.sendMessage({
            conversationId: conv.id,
            body: 'Looking into it.',
            authorType: 'user',
            authorId: userId,
          }),
        userActor(),
      );
      const claim = await run(() => claims.getActiveClaim(conv.id));
      const expiresAt = Date.parse(claim!.expiresAt!);
      expect(expiresAt).toBeGreaterThanOrEqual(before + REPLY_CLAIM_TTL_MS);
      expect(expiresAt).toBeLessThan(before + REPLY_CLAIM_TTL_MS + 60_000);

      await db.execute(
        sql`UPDATE claims SET expires_at = now() - interval '1 minute' WHERE entity_id = ${conv.id}`,
      );
      expect(await run(() => claims.getActiveClaim(conv.id))).toBeNull();
    });

    it('clearDraftReply stamps draft_reply_rejected with the rejecting user instead of deleting', async () => {
      const { conv } = await seedQueueConversation();
      const draft = await run(() =>
        svc.setDraftReply({ conversationId: conv.id, body: 'Upload fails past 10 MB.' }),
      );
      const res = await run(() => svc.clearDraftReply(conv.id), userActor());
      expect(res).toEqual({ cleared: 1 });
      const [row] = await db.execute<{ metadata: Record<string, unknown> }>(
        sql`SELECT metadata FROM conv_messages WHERE id = ${draft.id}`,
      );
      expect(row!.metadata['kind']).toBe('draft_reply_rejected');
      expect(row!.metadata['rejectedByUserId']).toBe(userId);
      expect(row!.metadata['rejectedAt']).toBeTruthy();
      expect(await run(() => svc.clearDraftReply(conv.id))).toEqual({ cleared: 0 });
    });

    it('setDraftReply supersedes the previous pending draft in place of deleting it', async () => {
      const { conv } = await seedQueueConversation();
      const first = await run(() =>
        svc.setDraftReply({ conversationId: conv.id, body: 'First take.' }),
      );
      const second = await run(() =>
        svc.setDraftReply({ conversationId: conv.id, body: 'Better take.' }),
      );
      const [row] = await db.execute<{ metadata: Record<string, unknown> }>(
        sql`SELECT metadata FROM conv_messages WHERE id = ${first.id}`,
      );
      expect(row!.metadata['kind']).toBe('draft_reply_superseded');
      expect(row!.metadata['supersededByMessageId']).toBe(second.id);
      expect(await run(() => svc.clearDraftReply(conv.id))).toEqual({ cleared: 1 });
    });

    it('setDraftReply keeps the rationale and tool names for the review pane', async () => {
      const { conv } = await seedQueueConversation();
      const draft = await run(() =>
        svc.setDraftReply({
          conversationId: conv.id,
          body: 'The scan exceeds our 10 MB cap.',
          retrievedDocumentIds: ['kdoc_31'],
          rationale: 'States the documented upload cap; fix follows KB 31.',
          toolNames: ['kb_search', 'conv_history'],
        }),
      );
      const [row] = await db.execute<{ metadata: Record<string, unknown> }>(
        sql`SELECT metadata FROM conv_messages WHERE id = ${draft.id}`,
      );
      expect(row!.metadata).toEqual({
        kind: 'draft_reply',
        retrievedDocumentIds: ['kdoc_31'],
        rationale: 'States the documented upload cap; fix follows KB 31.',
        toolNames: ['kb_search', 'conv_history'],
      });
    });

    it('setDraftReply announces conversation.draft_ready', async () => {
      const { conv } = await seedQueueConversation();
      await run(() => svc.setDraftReply({ conversationId: conv.id, body: 'Draft.' }));
      expect(await eventTypes()).toContain('conversation.draft_ready');
    });

    it('requestDraft emits conversation.draft_requested for an open conversation', async () => {
      const { conv } = await seedQueueConversation();
      const res = await run(() => svc.requestDraft(conv.id), userActor());
      expect(res).toEqual({ requested: true });
      expect(await eventTypes()).toContain('conversation.draft_requested');
    });

    it("requestDraft carries the teammate's trimmed note on the event payload", async () => {
      const { conv } = await seedQueueConversation();
      await run(() => svc.requestDraft(conv.id, { note: '  Kake er greit.  ' }), userActor());
      const [row] = await db.execute<{ payload: Record<string, unknown> }>(
        sql`SELECT payload FROM events
            WHERE org_id = ${orgId} AND type = 'conversation.draft_requested'`,
      );
      expect(row!.payload['note']).toBe('Kake er greit.');
    });

    it('requestDraft leaves a blank note off the event payload', async () => {
      const { conv } = await seedQueueConversation();
      await run(() => svc.requestDraft(conv.id, { note: '   ' }), userActor());
      const [row] = await db.execute<{ payload: Record<string, unknown> }>(
        sql`SELECT payload FROM events
            WHERE org_id = ${orgId} AND type = 'conversation.draft_requested'`,
      );
      expect(row!.payload).not.toHaveProperty('note');
    });

    it('setDraftReply stores clean text and keeps the markup, slots and note in metadata', async () => {
      const { conv } = await seedQueueConversation();
      const raw = 'Kake er greit. [[Vi serverer den til kaffen.]] Depositum: {{BELØP}}.';
      const draft = await run(() =>
        svc.setDraftReply({ conversationId: conv.id, body: raw, note: 'Kake er greit.' }),
      );
      const [row] = await db.execute<{ body: string; metadata: Record<string, unknown> }>(
        sql`SELECT body, metadata FROM conv_messages WHERE id = ${draft.id}`,
      );
      expect(row!.body).toBe('Kake er greit. Vi serverer den til kaffen. Depositum: [BELØP].');
      expect(row!.metadata).toEqual({
        kind: 'draft_reply',
        annotated: raw,
        slots: ['[BELØP]'],
        note: 'Kake er greit.',
      });
    });

    it('sending a draft refuses while a slot is still unfilled, then carries the note once it is', async () => {
      const { conv } = await seedQueueConversation();
      const draft = await run(() =>
        svc.setDraftReply({
          conversationId: conv.id,
          body: 'Depositum: {{BELØP}}.',
          note: 'Be om depositum.',
        }),
      );
      await expect(
        run(() =>
          svc.sendMessage({
            conversationId: conv.id,
            body: 'Depositum: [BELØP].',
            authorType: 'user',
            authorId: userId,
            fromDraftId: draft.id,
          }),
        ),
      ).rejects.toThrow(/conv_draft_slots_open/);
      const sent = await run(() =>
        svc.sendMessage({
          conversationId: conv.id,
          body: 'Depositum: 500 kr.',
          authorType: 'user',
          authorId: userId,
          fromDraftId: draft.id,
        }),
      );
      const [row] = await db.execute<{ metadata: Record<string, unknown> }>(
        sql`SELECT metadata FROM conv_messages WHERE id = ${sent.id}`,
      );
      expect(row!.metadata['approvedDraft']).toMatchObject({
        draftMessageId: draft.id,
        edited: true,
        note: 'Be om depositum.',
      });
    });

    it('approving a draft sends its verification button, and refuses once the link has expired', async () => {
      const button = (expiresAt: string) => ({
        type: 'verification' as const,
        source: { connectionId: 'cnc_1', vendor: 'custom-mcp', label: 'Acme Cases' },
        method: 'vipps',
        url: 'https://cases.example.com/verify/abc',
        expiresAt,
      });
      const approve = async (expiresAt: string) => {
        const { conv } = await seedQueueConversation();
        const draft = await run(() =>
          svc.setDraftReply({
            conversationId: conv.id,
            body: 'Please verify first.',
            components: [button(expiresAt)],
          }),
        );
        return run(() =>
          svc.sendMessage({
            conversationId: conv.id,
            body: 'Please verify first, thanks.',
            authorType: 'user',
            authorId: userId,
            fromDraftId: draft.id,
          }),
        );
      };
      const tomorrow = new Date(Date.now() + 86_400_000).toISOString();
      const sent = await approve(tomorrow);
      const [row] = await db.execute<{ metadata: Record<string, unknown> }>(
        sql`SELECT metadata FROM conv_messages WHERE id = ${sent.id}`,
      );
      expect(row!.metadata['components']).toEqual([button(tomorrow)]);

      await expect(approve('2020-01-01T00:00:00.000Z')).rejects.toThrow(/conv_draft_link_expired/);
    });

    it('requestDraft conflicts while a draft is pending and rejects closed conversations', async () => {
      const { conv } = await seedQueueConversation();
      await run(() => svc.setDraftReply({ conversationId: conv.id, body: 'Pending.' }));
      await expect(run(() => svc.requestDraft(conv.id))).rejects.toThrow(ConflictException);
      await run(() => svc.clearDraftReply(conv.id));
      await run(() => svc.changeStatus({ id: conv.id, status: 'closed' }));
      await expect(run(() => svc.requestDraft(conv.id))).rejects.toThrow(BadRequestException);
    });

    it('requestDraft honours a topic agent_mode of off over the conversation mode', async () => {
      const { conv } = await seedQueueConversation();
      const topic = await run(() => svc.createTopic({ name: 'Silenced topic', slug: 'silenced-topic' }));
      await run(() => svc.setTopic({ conversationId: conv.id, topicId: topic.id }));
      await db.execute(
        sql`UPDATE conv_topics SET agent_mode = 'off' WHERE id = ${topic.id}`,
      );
      await expect(run(() => svc.requestDraft(conv.id))).rejects.toThrow(
        'conv_draft_request_invalid',
      );
    });

    async function automationNotesOf(conversationId: string) {
      return db
        .select({
          body: schema.convMessages.body,
          authorType: schema.convMessages.authorType,
          internal: schema.convMessages.internal,
          metadata: schema.convMessages.metadata,
        })
        .from(schema.convMessages)
        .where(
          and(
            eq(schema.convMessages.conversationId, conversationId),
            sql`${schema.convMessages.metadata} ->> 'kind' = 'automation_mode_changed'`,
          ),
        )
        .orderBy(schema.convMessages.createdAt);
    }

    async function seedOtherMember(name: string) {
      await db.execute(sql`SELECT set_config('app.bypass_rls', 'on', false)`);
      const [other] = await db
        .insert(schema.users)
        .values({ email: `other-${randomUUID().slice(0, 8)}@example.com`, name })
        .returning();
      await db.insert(schema.orgMembers).values({ orgId, userId: other!.id });
      return {
        id: other!.id,
        actor: new ActorIdentity(
          'user',
          other!.id,
          orgId,
          ['*'],
          ['admin'],
          undefined,
          undefined,
          undefined,
          other!.id,
        ),
      };
    }

    it('an unforced claim still refuses to displace another holder', async () => {
      const { conv } = await seedQueueConversation({ withTopic: false });
      const other = await seedOtherMember('Erik Solheim');
      const claims = new ConversationClaimsService(new WebhookDispatcher());
      await run(() => claims.claim({ conversationId: conv.id }), other.actor);

      await expect(
        run(() => claims.claim({ conversationId: conv.id }), userActor()),
      ).rejects.toThrow('claim_held_by_other');
    });

    it('a forced claim moves the claim and records who took over from whom', async () => {
      const { conv } = await seedQueueConversation({ withTopic: false });
      const other = await seedOtherMember('Erik Solheim');
      const claims = new ConversationClaimsService(new WebhookDispatcher());
      await run(() => claims.claim({ conversationId: conv.id }), other.actor);

      const taken = await run(
        () => claims.claim({ conversationId: conv.id, force: true }),
        userActor(),
      );
      expect(taken.holderId).toBe(userId);

      const notes = await db
        .select({
          body: schema.convMessages.body,
          authorType: schema.convMessages.authorType,
          internal: schema.convMessages.internal,
          metadata: schema.convMessages.metadata,
        })
        .from(schema.convMessages)
        .where(
          and(
            eq(schema.convMessages.conversationId, conv.id),
            sql`${schema.convMessages.metadata} ->> 'kind' = 'claim_taken_over'`,
          ),
        );
      expect(notes).toHaveLength(1);
      expect(notes[0]!.authorType).toBe('system');
      expect(notes[0]!.internal).toBe(true);
      expect(notes[0]!.body).toBe('Test User took over this conversation from Erik Solheim.');
      expect(notes[0]!.metadata).toMatchObject({ fromUserId: other.id, toUserId: userId });
    });

    it('a forced claim on a conversation nobody holds records nothing', async () => {
      const { conv } = await seedQueueConversation({ withTopic: false });
      const claims = new ConversationClaimsService(new WebhookDispatcher());

      await run(() => claims.claim({ conversationId: conv.id, force: true }), userActor());
      await run(() => claims.claim({ conversationId: conv.id, force: true }), userActor());

      const notes = await db
        .select({ id: schema.convMessages.id })
        .from(schema.convMessages)
        .where(
          and(
            eq(schema.convMessages.conversationId, conv.id),
            sql`${schema.convMessages.metadata} ->> 'kind' = 'claim_taken_over'`,
          ),
        );
      expect(notes).toHaveLength(0);
    });

    it('setTopic records a system note when a topic override changes the effective agent mode', async () => {
      const { conv } = await seedQueueConversation({ withTopic: false });
      await db.execute(sql`UPDATE conv_conversations SET agent_mode = 'auto' WHERE id = ${conv.id}`);
      const topic = await run(() =>
        svc.createTopic({ name: 'Sales', slug: `sales-${randomUUID().slice(0, 8)}` }),
      );
      await db.execute(sql`UPDATE conv_topics SET agent_mode = 'draft_only' WHERE id = ${topic.id}`);

      await run(() => svc.setTopic({ conversationId: conv.id, topicId: topic.id }));

      const notes = await automationNotesOf(conv.id);
      expect(notes).toHaveLength(1);
      expect(notes[0]!.authorType).toBe('system');
      expect(notes[0]!.internal).toBe(true);
      expect(notes[0]!.body).toBe('Topic set to Sales. Replies now need review before sending.');
      expect(notes[0]!.metadata).toMatchObject({ from: 'auto', to: 'draft_only' });
    });

    it('setTopic stays silent when the topic leaves the effective agent mode unchanged', async () => {
      const { conv } = await seedQueueConversation({ withTopic: false });
      const topic = await run(() =>
        svc.createTopic({ name: 'Support', slug: `support-${randomUUID().slice(0, 8)}` }),
      );

      await run(() => svc.setTopic({ conversationId: conv.id, topicId: topic.id }));

      expect(await automationNotesOf(conv.id)).toHaveLength(0);
    });

    it('setTopic records the note when clearing a topic restores automatic sending', async () => {
      const { conv } = await seedQueueConversation({ withTopic: false });
      await db.execute(sql`UPDATE conv_conversations SET agent_mode = 'auto' WHERE id = ${conv.id}`);
      const topic = await run(() =>
        svc.createTopic({ name: 'Sales', slug: `sales-${randomUUID().slice(0, 8)}` }),
      );
      await db.execute(sql`UPDATE conv_topics SET agent_mode = 'draft_only' WHERE id = ${topic.id}`);
      await run(() => svc.setTopic({ conversationId: conv.id, topicId: topic.id }));

      await run(() => svc.setTopic({ conversationId: conv.id, topicId: null }));

      const notes = await automationNotesOf(conv.id);
      expect(notes).toHaveLength(2);
      expect(notes[1]!.body).toBe('Topic cleared. Replies now send automatically.');
      expect(notes[1]!.metadata).toMatchObject({ from: 'draft_only', to: 'auto' });
    });

    it('queue pagination resumes without skipping rows across the cursor boundary', async () => {
      const { conv } = await seedQueueConversation();
      await run(() =>
        svc.requestHandover({ conversationId: conv.id, reason: 'needs eyes', postSystemNote: false }),
      );
      const others = [];
      for (let i = 0; i < 3; i += 1) {
        const seeded = await seedQueueConversation();
        others.push(seeded.conv.id);
      }
      const first = await run(() => svc.listConversationQueuePage({ status: 'open', limit: 2 }));
      expect(first.nextCursor).not.toBeNull();
      const second = await run(() =>
        svc.listConversationQueuePage({ status: 'open', limit: 10, cursor: first.nextCursor! }),
      );
      const seen = [...first.items, ...second.items].map((i) => i.id);
      expect(new Set(seen).size).toBe(seen.length);
      for (const id of [conv.id, ...others]) {
        expect(seen).toContain(id);
      }
    });

    it('list pagination crosses the needs-attention boundary without dropping rows', async () => {
      const flagged = [];
      for (let i = 0; i < 2; i += 1) {
        const seeded = await seedQueueConversation();
        await run(() =>
          svc.requestHandover({
            conversationId: seeded.conv.id,
            reason: 'boundary',
            postSystemNote: false,
          }),
        );
        flagged.push(seeded.conv.id);
      }
      const calm = [];
      for (let i = 0; i < 2; i += 1) {
        const seeded = await seedQueueConversation();
        calm.push(seeded.conv.id);
      }
      const first = await run(() => svc.listConversationsPage({ status: 'open', limit: 2 }));
      expect(first.nextCursor).not.toBeNull();
      expect(first.items.map((i) => i.id)).toEqual(expect.arrayContaining(flagged));
      const second = await run(() =>
        svc.listConversationsPage({ status: 'open', limit: 50, cursor: first.nextCursor! }),
      );
      const seen = [...first.items, ...second.items].map((i) => i.id);
      expect(new Set(seen).size).toBe(seen.length);
      for (const id of [...flagged, ...calm]) {
        expect(seen).toContain(id);
      }
    });
  });

  describe('search', () => {
    it('searchMessages matches case-insensitively on body', async () => {
      const ch = await insertChannel({ type: 'email', vendor: 'smtp', name: 'X' });
      const conv = await run(() =>
        svc.createConversation({
          channelId: ch.id,
          body: 'The weather is amazing today',
          authorType: 'agent',
          authorId: actor.id,
        }),
      );
      void conv;
      const hits = await run(() => svc.searchMessages({ query: 'WEATHER' }));
      expect(hits).toHaveLength(1);
    });

    it('searchMessages returns empty for whitespace query', async () => {
      const r = await run(() => svc.searchMessages({ query: '   ' }));
      expect(r).toEqual([]);
    });
  });

  describe('RLS', () => {
    it('cross-org isolation: another org cannot see this org\'s channels', async () => {
      const mine = await insertChannel({ type: 'email', vendor: 'smtp', name: 'mine' });
      const [otherOrg] = await db
        .insert(schema.orgs)
        .values({ name: 'Other' })
        .returning();
      const otherActor = new ActorIdentity('admin_agent', 'agt_other', otherOrg!.id, ['*'], ['admin']);
      try {
        const list = await run(() => svc.listChannels(), otherActor);
        expect(list.find((c) => c.id === mine.id)).toBeFalsy();
      } finally {
        await db.execute(sql`SELECT set_config('app.bypass_rls', 'on', false)`);
        await db.delete(schema.orgs).where(eq(schema.orgs.id, otherOrg!.id));
      }
    });
  });
});
