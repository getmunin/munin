import 'reflect-metadata';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createDb, runMigrations, schema } from '@getmunin/db';
import { WebhookDispatcher } from '@getmunin/core';
import { SchedulerRegistry } from '@nestjs/schedule';
import { eq, inArray, sql } from 'drizzle-orm';
import { CuratorJobsService } from './curator-jobs.service.ts';
import { CuratorSchedulerService } from './curator-scheduler.service.ts';
import {
  KB_SWEEP_MAX_CONVERSATIONS,
  crmHygieneTargets,
  firstTouchTargets,
  kbSweepTargets,
  type SweepTarget,
} from './sweep-targets.ts';

const TEST_URL = process.env.TEST_DATABASE_URL;
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const ago = (ms: number): Date => new Date(Date.now() - ms);

(TEST_URL ? describe : describe.skip)('weekly sweep targets', () => {
  let db: ReturnType<typeof createDb>;
  let appDb: ReturnType<typeof createDb>;
  let orgId: string;
  let quietOrgId: string;
  let channelId: string;
  let displayId = 0;

  beforeAll(async () => {
    await runMigrations(TEST_URL!);
    db = createDb(TEST_URL!, { serviceRole: true });
    await db.execute(sql`SELECT set_config('app.bypass_rls', 'on', false)`);
    appDb = createDb(
      TEST_URL!.replace(/(postgres(?:ql)?:\/\/)[^:@]+:[^@]+@/, '$1munin_app:munin_app@'),
    );
  });

  beforeEach(async () => {
    if (orgId) await db.delete(schema.orgs).where(inArray(schema.orgs.id, [orgId, quietOrgId]));
    const orgs = await db
      .insert(schema.orgs)
      .values([{ name: 'Sweep Org' }, { name: 'Quiet Org' }])
      .returning();
    orgId = orgs[0]!.id;
    quietOrgId = orgs[1]!.id;
    const [channel] = await db
      .insert(schema.convChannels)
      .values({ orgId, type: 'email', vendor: 'smtp', name: 'Support', config: {} })
      .returning();
    channelId = channel!.id;
  });

  afterAll(async () => {
    if (orgId) await db.delete(schema.orgs).where(inArray(schema.orgs.id, [orgId, quietOrgId]));
  });

  const mine = (targets: SweepTarget[]): SweepTarget[] =>
    targets.filter((t) => t.orgId === orgId || t.orgId === quietOrgId);

  const kbIds = async (): Promise<unknown> =>
    mine(await kbSweepTargets(appDb))[0]?.sourceEventPayload?.conversationIds;

  async function conversation(
    reply: {
      authorType?: string;
      internal?: boolean;
      metadata?: Record<string, unknown>;
      at?: Date;
    } | null = {},
    resolvedAt: Date | null = ago(HOUR),
  ): Promise<string> {
    displayId += 1;
    const [conv] = await db
      .insert(schema.convConversations)
      .values({ orgId, channelId, displayId, status: 'closed', handoverResolvedAt: resolvedAt })
      .returning();
    await db.insert(schema.convMessages).values({
      orgId,
      conversationId: conv!.id,
      authorType: 'end_user',
      authorId: 'eu',
      body: 'Do you open on Sundays?',
      createdAt: ago(8 * DAY),
    });
    if (reply) {
      await db.insert(schema.convMessages).values({
        orgId,
        conversationId: conv!.id,
        authorType: reply.authorType ?? 'user',
        authorId: 'staff',
        body: 'Yes, from noon.',
        internal: reply.internal ?? false,
        metadata: reply.metadata ?? {},
        createdAt: reply.at ?? ago(2 * HOUR),
      });
    }
    return conv!.id;
  }

  async function reviewJob(
    payload: Record<string, unknown>,
    over: { status?: string; createdAt?: Date } = {},
  ): Promise<void> {
    await db.insert(schema.curatorJobs).values({
      orgId,
      jobUri: 'skill://kb/review-content',
      userPrompt: 'review',
      sourceEventPayload: payload,
      status: over.status ?? 'done',
      createdAt: over.createdAt ?? ago(HOUR),
    });
  }

  describe('knowledge-base review', () => {
    it('names the conversations a person answered and skips orgs with none', async () => {
      const id = await conversation();
      const targets = mine(await kbSweepTargets(appDb));
      expect(targets).toHaveLength(1);
      expect(targets[0]).toMatchObject({
        orgId,
        sourceEventPayload: { conversationIds: [id] },
        skippedConversations: 0,
      });
      expect(targets[0]!.userPrompt).toContain(id);
    });

    it('ignores a handover that was closed without a human answer', async () => {
      await conversation(null);
      await conversation({ authorType: 'agent' });
      await conversation({ internal: true });
      expect(await kbIds()).toBeUndefined();
    });

    it('ignores a draft sent unchanged but keeps an edited one', async () => {
      await conversation({ metadata: { approvedDraft: { edited: false } } });
      const edited = await conversation({ metadata: { approvedDraft: { edited: true } } });
      expect(await kbIds()).toEqual([edited]);
    });

    it('ignores answers older than the window and handovers still open', async () => {
      await conversation({ at: ago(7 * DAY + HOUR) });
      await conversation({}, null);
      expect(await kbIds()).toBeUndefined();
    });

    it('does not repeat a conversation an event pass or an earlier sweep covered', async () => {
      await reviewJob({ conversationId: await conversation() });
      await reviewJob({ conversationIds: ['ccv_x', await conversation()] });
      await reviewJob({ conversationId: await conversation() }, { status: 'pending' });
      expect(await kbIds()).toBeUndefined();
    });

    it('picks up answers whose review failed or that came after the last review', async () => {
      const failed = await conversation();
      await reviewJob({ conversationId: failed }, { status: 'dead' });
      const answeredLater = await conversation();
      await reviewJob({ conversationId: answeredLater }, { createdAt: ago(3 * HOUR) });
      const outreachOnly = await conversation();
      await reviewJob({ conversationId: outreachOnly, proposalId: 'oprp_1' });
      expect(new Set((await kbIds()) as string[])).toEqual(
        new Set([failed, answeredLater, outreachOnly]),
      );
    });

    it('skips conversations with a pending candidate or an operator decision', async () => {
      const pending = await conversation();
      const [space] = await db
        .insert(schema.kbSpaces)
        .values({ orgId, slug: 'kb-curation-inbox', name: 'Inbox' })
        .returning();
      await db.insert(schema.kbDocuments).values({
        orgId,
        spaceId: space!.id,
        slug: 'sunday-hours',
        title: 'Sunday hours',
        body: 'Open from noon.',
        contentHash: 'hash',
        createdByType: 'agent',
        createdById: 'a',
        updatedByType: 'agent',
        updatedById: 'a',
        tags: ['curation', 'candidate', `source:${pending}`],
      });
      await db.insert(schema.kbCurationDecisions).values({
        orgId,
        sourceConversationId: await conversation(),
        candidateDocumentId: 'kdoc_gone',
        title: 'Sunday hours',
        outcome: 'dismissed',
        decidedByActorType: 'user',
        decidedByActorId: 'u',
      });
      expect(await kbIds()).toBeUndefined();
    });

    it('caps one pass and reports how many conversations it left out', async () => {
      for (let i = 0; i < KB_SWEEP_MAX_CONVERSATIONS + 2; i += 1) await conversation();
      const [target] = mine(await kbSweepTargets(appDb));
      expect(target!.sourceEventPayload!.conversationIds).toHaveLength(KB_SWEEP_MAX_CONVERSATIONS);
      expect(target!.skippedConversations).toBe(2);
    });
  });

  describe('the scheduled knowledge-base job', () => {
    it('queues one pass carrying its conversation list, then nothing until there is a new answer', async () => {
      const id = await conversation();
      const registry = new SchedulerRegistry();
      const jobs = new CuratorJobsService(new WebhookDispatcher());
      process.env.NODE_ENV = 'development';
      try {
        new CuratorSchedulerService(appDb, jobs, registry).onModuleInit();
      } finally {
        process.env.NODE_ENV = 'test';
      }
      const queued = () =>
        db.select().from(schema.curatorJobs).where(inArray(schema.curatorJobs.orgId, [orgId, quietOrgId]));
      const sweep = registry.getCronJob('curator-kb-sweep');
      for (const job of registry.getCronJobs().values()) void job.stop();

      void sweep.fireOnTick();
      await expect.poll(queued, { timeout: 5_000 }).toHaveLength(1);
      const [job] = await queued();
      expect(job).toMatchObject({
        orgId,
        jobUri: 'skill://kb/review-content',
        dedupeKey: 'kb-sweep:scheduled',
        sourceEventPayload: { conversationIds: [id] },
      });

      await db.update(schema.curatorJobs).set({ status: 'done' }).where(eq(schema.curatorJobs.id, job!.id));
      expect(mine(await kbSweepTargets(appDb))).toEqual([]);
    });
  });

  describe('contact clean-up', () => {
    const hygiene = async (): Promise<string[]> =>
      mine(await crmHygieneTargets(appDb)).map((t) => t.orgId);

    it('needs two contacts that are not already merged away', async () => {
      await db.insert(schema.crmContacts).values([
        { orgId, name: 'Kari Nordmann' },
        { orgId, name: 'Kari N', customFields: { mergedInto: 'cct_1' } },
        { orgId: quietOrgId, name: 'Ola Nordmann' },
      ]);
      expect(await hygiene()).toEqual([]);
      await db.insert(schema.crmContacts).values({ orgId, name: 'Ola Nordmann' });
      expect(await hygiene()).toEqual([orgId]);
    });

    it('waits for a contact to change after the last finished sweep', async () => {
      const contacts = await db
        .insert(schema.crmContacts)
        .values(
          ['Kari Nordmann', 'Ola Nordmann'].map((name) => ({
            orgId,
            name,
            createdAt: ago(2 * DAY),
            updatedAt: ago(2 * DAY),
          })),
        )
        .returning();
      await db.insert(schema.curatorJobs).values({
        orgId,
        jobUri: 'skill://crm/clean-contact-data',
        userPrompt: 'sweep',
        dedupeKey: 'crm-hygiene:scheduled',
        status: 'done',
        createdAt: ago(DAY),
      });
      expect(await hygiene()).toEqual([]);
      await db
        .update(schema.crmContacts)
        .set({ updatedAt: new Date() })
        .where(eq(schema.crmContacts.id, contacts[0]!.id));
      expect(await hygiene()).toEqual([orgId]);
    });
  });

  describe('first-touch drafting', () => {
    const firstTouch = async (): Promise<string[]> =>
      mine(await firstTouchTargets(appDb)).map((t) => t.orgId);

    async function campaign(over: { enabled?: boolean; autoDraftFirstTouch?: boolean } = {}) {
      const actor = { createdByActorType: 'user', createdByActorId: 'u' };
      const [segment] = await db
        .insert(schema.crmSegments)
        .values({ orgId, name: 'Leads', filterDefinition: { tagsAny: ['lead'] }, ...actor })
        .returning();
      const [row] = await db
        .insert(schema.outreachCampaigns)
        .values({
          orgId,
          name: 'Launch',
          brief: 'Say hello',
          segmentId: segment!.id,
          channelId,
          enabled: true,
          autoDraftFirstTouch: true,
          ...actor,
          ...over,
        })
        .returning();
      return row!;
    }

    async function lead(over: Partial<typeof schema.crmContacts.$inferInsert> = {}) {
      const [row] = await db
        .insert(schema.crmContacts)
        .values({
          orgId,
          name: 'Kari Nordmann',
          email: 'kari@example.com',
          tags: ['lead'],
          consentLawfulBasis: 'legitimate_interest',
          ...over,
        })
        .returning();
      return row!;
    }

    it('runs for an enabled campaign with an eligible contact and no draft yet', async () => {
      const { id: campaignId } = await campaign();
      expect(await firstTouch()).toEqual([]);
      const { id: contactId } = await lead();
      expect(await firstTouch()).toEqual([orgId]);
      await db.insert(schema.outreachProposals).values({
        orgId,
        campaignId,
        contactId,
        kind: 'initial',
        draftBody: 'Hello',
        proposedByActorType: 'admin_agent',
        proposedByActorId: 'a',
      });
      expect(await firstTouch()).toEqual([]);
      await db
        .update(schema.outreachProposals)
        .set({ status: 'dismissed' })
        .where(eq(schema.outreachProposals.contactId, contactId));
      expect(await firstTouch()).toEqual([orgId]);
    });

    it('skips campaigns that are off or drafted by hand', async () => {
      await lead();
      const { id } = await campaign({ enabled: false });
      expect(await firstTouch()).toEqual([]);
      await db
        .update(schema.outreachCampaigns)
        .set({ enabled: true, autoDraftFirstTouch: false })
        .where(eq(schema.outreachCampaigns.id, id));
      expect(await firstTouch()).toEqual([]);
    });

    it('skips contacts outside the segment, without consent, or whose address bounces', async () => {
      await campaign();
      await lead({ tags: [] });
      await lead({ consentLawfulBasis: null });
      await lead({ email: 'Gone@example.com' });
      await db
        .insert(schema.crmAddressDeliverability)
        .values({ orgId, address: 'gone@example.com', state: 'undeliverable' });
      expect(await firstTouch()).toEqual([]);
    });
  });
});
