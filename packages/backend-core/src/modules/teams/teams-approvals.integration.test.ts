import { describe, it, expect, beforeAll, beforeEach, afterAll } from 'vitest';
import { randomUUID } from 'node:crypto';
import { and, eq, sql } from 'drizzle-orm';
import { ActorIdentity, WebhookDispatcher, withContext, type RequestContext } from '@getmunin/core';
import { createDb, runMigrations, schema } from '@getmunin/db';
import { DefaultQuotasService } from '../../common/quotas/quotas.service.ts';
import { AddressDeliverabilityService } from '../crm/address-deliverability.service.ts';
import { CrmService } from '../crm/crm.service.ts';
import { mergeFingerprint } from '../crm/merge-fingerprint.ts';
import { ConversationClaimsService } from '../conv/conv.claims.service.ts';
import { ConvService } from '../conv/conv.service.ts';
import { stubAttachmentGateway } from '../conv/attachments/conv-attachments.test-stub.ts';
import { CuratorJobsService } from '../curator/curator-jobs.service.ts';
import { AlertsService } from '../system-alerts/system-alerts.service.ts';
import {
  TeamsApiClient,
  TeamsApiError,
  type TeamsActivity,
  type TeamsBotCredentials,
  type TeamsMember,
} from './teams-api.client.ts';
import type { TeamsInboundActivity } from './teams-activity.ts';
import { TeamsBridgeWorker } from './teams-bridge.worker.ts';
import { TeamsEventSink } from './teams-event-sink.ts';
import { TeamsInteractionsService } from './teams-interactions.service.ts';
import { TeamsUserMappingService } from './teams-user-mapping.service.ts';
import { encryptTeamsSecret } from './teams.service.ts';
import { unusedApprovalDeciders } from './teams.test-stub.ts';

const TEST_URL = process.env.TEST_DATABASE_URL;
const skipReason = TEST_URL ? null : 'Set TEST_DATABASE_URL to a Postgres URL to run teams approval tests.';

const SERVICE_URL = 'https://bot-connector.example.test/emea/';
const TENANT_ID = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';
const TEAM_ID = '19:team-general';
const DEFAULT_CHANNEL = '19:support-channel';
const ESCALATION_CHANNEL = '19:escalations-channel';
const APPROVAL_CHANNEL = '19:approvals-channel';
const OPERATOR_AAD_ID = 'ffffffff-0000-0000-0000-000000000001';

interface CardAction {
  type: string;
  title: string;
  verb?: string;
  url?: string;
  data?: { approval?: string };
}

interface Card {
  body: Array<{ type: string; text?: string; facts?: Array<{ title: string; value: string }> }>;
  actions: CardAction[];
}

class FakeTeamsApi extends TeamsApiClient {
  threads: Array<{ channelId: string; activity: TeamsActivity; activityId: string }> = [];
  updates: Array<{ conversationId: string; activityId: string; activity: TeamsActivity }> = [];
  members = new Map<string, Partial<TeamsMember>>();
  failNextThreads = 0;
  missingOnUpdate = false;
  private counter = 0;

  override acquireToken(_creds: TeamsBotCredentials): Promise<string> {
    return Promise.resolve('fake-token');
  }

  override createChannelThread(input: {
    creds: TeamsBotCredentials;
    serviceUrl: string;
    channelId: string;
    tenantId: string;
    activity: TeamsActivity;
  }) {
    if (this.failNextThreads > 0) {
      this.failNextThreads -= 1;
      return Promise.reject(new TeamsApiError(503, 'ServiceUnavailable'));
    }
    this.counter += 1;
    const activityId = `17100000000${String(this.counter).padStart(2, '0')}`;
    this.threads.push({ channelId: input.channelId, activity: input.activity, activityId });
    return Promise.resolve({ conversationId: `${input.channelId};messageid=${activityId}`, activityId });
  }

  override updateActivity(input: {
    creds: TeamsBotCredentials;
    serviceUrl: string;
    conversationId: string;
    activityId: string;
    activity: TeamsActivity;
  }) {
    if (this.missingOnUpdate) return Promise.reject(new TeamsApiError(404, 'NotFound'));
    this.updates.push(input);
    return Promise.resolve();
  }

  override getMember(input: {
    creds: TeamsBotCredentials;
    serviceUrl: string;
    conversationId: string;
    memberId: string;
  }): Promise<TeamsMember> {
    const member = this.members.get(input.memberId);
    if (!member) return Promise.reject(new TeamsApiError(404, 'MemberNotFoundInConversation'));
    return Promise.resolve({
      id: input.memberId,
      aadObjectId: OPERATOR_AAD_ID,
      name: member.name ?? null,
      email: member.email ?? null,
      userPrincipalName: null,
      tenantId: TENANT_ID,
      userRole: 'user',
    });
  }
}

function cardOf(activity: TeamsActivity): Card {
  return activity.attachments![0]!.content as Card;
}

function verbs(card: Card): Array<string | undefined> {
  return card.actions.filter((a) => a.type === 'Action.Execute').map((a) => a.verb);
}

function titles(card: Card): string[] {
  return card.actions.filter((a) => a.type === 'Action.Execute').map((a) => a.title);
}

function cardText(card: Card): string {
  return card.body
    .flatMap((b) => [b.text ?? '', ...(b.facts ?? []).map((f) => `${f.title}: ${f.value}`)])
    .join('\n');
}

(skipReason ? describe.skip : describe)('Teams approval cards', () => {
  let db: ReturnType<typeof createDb>;
  let appDb: ReturnType<typeof createDb>;
  let orgId: string;
  let memberUserId: string;
  let memberEmail: string;
  let integrationId: string;
  let installedTeamId: string;
  let contactAId: string;
  let contactBId: string;
  let spaceId: string;
  let actor: ActorIdentity;
  let dispatcher: WebhookDispatcher;
  let api: FakeTeamsApi;

  beforeAll(async () => {
    process.env.MUNIN_ENCRYPTION_KEY ??= 'teams-approvals-test-encryption-key';
    await runMigrations(TEST_URL!);
    db = createDb(TEST_URL!, { serviceRole: true });
    appDb = createDb(TEST_URL!.replace(/(postgres(?:ql)?:\/\/)[^:@]+:[^@]+@/, '$1munin_app:munin_app@'));

    const [org] = await db.insert(schema.orgs).values({ name: 'Teams Approvals Test Org' }).returning();
    orgId = org!.id;
    actor = new ActorIdentity('admin_agent', 'agt_teams_approvals', orgId, ['*'], ['admin']);

    memberEmail = `teams-approver-${Date.now()}@example.com`;
    const [member] = await db
      .insert(schema.users)
      .values({ email: memberEmail, name: 'Kari Nordmann' })
      .returning();
    memberUserId = member!.id;
    await db.insert(schema.orgMembers).values({ orgId, userId: memberUserId });

    const [space] = await db
      .insert(schema.kbSpaces)
      .values({ orgId, name: 'Curation inbox', slug: 'curation-inbox' })
      .returning();
    spaceId = space!.id;
  });

  afterAll(async () => {
    if (db) {
      await db.execute(sql`SELECT set_config('app.bypass_rls', 'on', false)`);
      await db.delete(schema.orgs).where(sql`id = ${orgId}`);
      await db.delete(schema.users).where(eq(schema.users.id, memberUserId));
    }
  });

  beforeEach(async () => {
    await db.execute(sql`SELECT set_config('app.bypass_rls', 'on', false)`);
    await db.delete(schema.teamsIntegrations).where(eq(schema.teamsIntegrations.orgId, orgId));
    await db.execute(sql`DELETE FROM crm_merge_proposals WHERE org_id = ${orgId}`);
    await db.execute(sql`DELETE FROM crm_contacts WHERE org_id = ${orgId}`);
    await db.execute(sql`DELETE FROM kb_documents WHERE org_id = ${orgId}`);
    await db.execute(sql`DELETE FROM events WHERE org_id = ${orgId}`);

    const encryptedAppSecret = await encryptTeamsSecret(db, 'bot-client-secret');
    const [integration] = await db
      .insert(schema.teamsIntegrations)
      .values({ orgId, appId: randomUUID(), botTenantId: TENANT_ID, encryptedAppSecret })
      .returning();
    integrationId = integration!.id;
    const [team] = await db
      .insert(schema.teamsInstalledTeams)
      .values({
        orgId,
        integrationId,
        teamId: TEAM_ID,
        teamName: 'Customer Care',
        tenantId: TENANT_ID,
        serviceUrl: SERVICE_URL,
      })
      .returning();
    installedTeamId = team!.id;
    await addRoute('default', DEFAULT_CHANNEL);

    const [a] = await db
      .insert(schema.crmContacts)
      .values({ orgId, name: 'Ola Nordmann', email: 'ola@example.no' })
      .returning();
    contactAId = a!.id;
    const [b] = await db
      .insert(schema.crmContacts)
      .values({ orgId, name: 'O. Nordmann', email: 'o.nordmann@example.no' })
      .returning();
    contactBId = b!.id;

    api = new FakeTeamsApi();
    dispatcher = new WebhookDispatcher();
    dispatcher.registerSink(new TeamsEventSink());
  });

  function emit(type: string, payload: Record<string, unknown>): Promise<string> {
    return appDb.transaction(async (tx) => {
      await tx.execute(sql`SELECT set_config('app.bypass_rls', 'off', true)`);
      await tx.execute(sql`SELECT set_config('app.org_id', ${orgId}, true)`);
      const ctx: RequestContext = { db: tx, actor, correlationId: randomUUID() };
      return withContext(ctx, () => dispatcher.emit({ type, payload }));
    });
  }

  async function addRoute(purpose: string, teamsChannelId: string) {
    await db.insert(schema.teamsChannelRoutes).values({
      orgId,
      integrationId,
      installedTeamId,
      teamsChannelId,
      teamsChannelName: purpose,
      purpose,
    });
  }

  async function seedMergeProposal(): Promise<string> {
    await db
      .update(schema.crmMergeProposals)
      .set({ status: 'dismissed' })
      .where(and(eq(schema.crmMergeProposals.orgId, orgId), eq(schema.crmMergeProposals.status, 'pending')));
    const [proposal] = await db
      .insert(schema.crmMergeProposals)
      .values({
        orgId,
        contactAId,
        contactBId,
        confidence: 'high',
        recommendedKeeperId: contactAId,
        proposedByActorType: 'agent',
        proposedByActorId: 'agt_teams_approvals',
      })
      .returning();
    return proposal!.id;
  }

  function mergePayload(proposalId: string, status = 'pending'): Record<string, unknown> {
    return {
      id: proposalId,
      contactAId,
      contactBId,
      recommendedKeeperId: contactAId,
      confidence: 'high',
      status,
    };
  }

  async function seedKbCandidate(tags: string[]): Promise<string> {
    const [doc] = await db
      .insert(schema.kbDocuments)
      .values({
        orgId,
        spaceId,
        title: 'Weekend hours',
        body: 'We open 10-16 Saturdays.',
        contentHash: 'x'.repeat(64),
        tags,
        createdByType: 'agent',
        createdById: 'agt_teams_approvals',
        updatedByType: 'agent',
        updatedById: 'agt_teams_approvals',
      })
      .returning();
    return doc!.id;
  }

  async function notificationLink(subjectType: string, subjectId: string) {
    const [link] = await db
      .select()
      .from(schema.teamsNotificationLinks)
      .where(
        and(
          eq(schema.teamsNotificationLinks.subjectType, subjectType),
          eq(schema.teamsNotificationLinks.subjectId, subjectId),
        ),
      );
    return link ?? null;
  }

  async function deliveries() {
    return await db
      .select()
      .from(schema.teamsDeliveries)
      .where(eq(schema.teamsDeliveries.integrationId, integrationId))
      .orderBy(schema.teamsDeliveries.createdAt);
  }

  function interactions(): TeamsInteractionsService {
    const claims = new ConversationClaimsService(dispatcher);
    const conv = new ConvService(
      dispatcher,
      claims,
      new CuratorJobsService(dispatcher),
      new AlertsService(dispatcher),
      stubAttachmentGateway(),
    );
    const crm = new CrmService(dispatcher, new DefaultQuotasService(), new AddressDeliverabilityService());
    const { outreach, kb, social, cms } = unusedApprovalDeciders();
    return new TeamsInteractionsService(
      db,
      conv,
      claims,
      new TeamsUserMappingService(db, api),
      crm,
      outreach,
      kb,
      social,
      cms,
    );
  }

  async function integration() {
    const [row] = await db
      .select()
      .from(schema.teamsIntegrations)
      .where(eq(schema.teamsIntegrations.id, integrationId));
    return row!;
  }

  function click(verb: string, approval: string, channelId: string, rootActivityId: string): TeamsInboundActivity {
    return {
      type: 'invoke',
      name: 'adaptiveCard/action',
      id: `17500000000${Math.floor(Math.random() * 1000)}`,
      serviceUrl: SERVICE_URL,
      from: { id: '29:operator', name: 'Kari Nordmann', aadObjectId: OPERATOR_AAD_ID },
      recipient: { id: '28:bot', name: 'Munin' },
      conversation: {
        id: `${channelId};messageid=${rootActivityId}`,
        conversationType: 'channel',
        tenantId: TENANT_ID,
      },
      channelData: { tenant: { id: TENANT_ID }, team: { id: TEAM_ID }, channel: { id: channelId } },
      value: { action: { type: 'Action.Execute', verb, data: { approval } } },
    };
  }

  it('enqueues an approval event by subject, with no conversation', async () => {
    const proposalId = await seedMergeProposal();

    await emit('crm.merge_proposal.proposed', mergePayload(proposalId));

    const [delivery] = await deliveries();
    expect(delivery!.conversationId).toBeNull();
    expect(delivery!.subjectKey).toBe(`crm_merge_proposal:${proposalId}`);
    expect(delivery!.nextAttemptAt).not.toBeNull();
  });

  it('posts a merge proposal card with buttons bound to the proposal it rendered', async () => {
    const worker = new TeamsBridgeWorker(db, api);
    const proposalId = await seedMergeProposal();

    await emit('crm.merge_proposal.proposed', mergePayload(proposalId));
    const result = await worker.tick();

    expect(result.delivered).toBe(1);
    expect(api.threads).toHaveLength(1);
    const thread = api.threads[0]!;
    expect(thread.channelId).toBe(DEFAULT_CHANNEL);
    const card = cardOf(thread.activity);
    expect(cardText(card)).toContain('merge proposed');
    expect(cardText(card)).toContain('Ola Nordmann (ola@example.no)');
    expect(titles(card)).toEqual(['Apply merge', 'Dismiss']);
    expect(verbs(card)).toEqual(['munin_approval_approve', 'munin_approval_dismiss']);
    const [row] = await db
      .select()
      .from(schema.crmMergeProposals)
      .where(eq(schema.crmMergeProposals.id, proposalId));
    expect(card.actions[0]!.data?.approval).toBe(`crm_merge_proposal:${proposalId}#${mergeFingerprint(row!)}`);
    expect(card.actions.at(-1)!.url).toContain(`/dashboard/review/${proposalId}`);

    const link = await notificationLink('crm_merge_proposal', proposalId);
    expect(link?.activityId).toBe(thread.activityId);
    expect(link?.rootActivityId).toBe(thread.activityId);
    expect(link?.teamsChannelId).toBe(DEFAULT_CHANNEL);
    expect(link?.resolvedAt).toBeNull();
  });

  it('routes to the approvals channel, falling back to escalations before default', async () => {
    const worker = new TeamsBridgeWorker(db, api);
    await addRoute('escalations', ESCALATION_CHANNEL);
    await addRoute('approvals', APPROVAL_CHANNEL);

    await emit('crm.merge_proposal.proposed', mergePayload(await seedMergeProposal()));
    await worker.tick();
    expect(api.threads[0]!.channelId).toBe(APPROVAL_CHANNEL);

    await db
      .delete(schema.teamsChannelRoutes)
      .where(eq(schema.teamsChannelRoutes.teamsChannelId, APPROVAL_CHANNEL));
    await emit('crm.merge_proposal.proposed', mergePayload(await seedMergeProposal()));
    await worker.tick();
    expect(api.threads[1]!.channelId).toBe(ESCALATION_CHANNEL);
  });

  it('fails terminally when no route exists', async () => {
    const worker = new TeamsBridgeWorker(db, api);
    await db.delete(schema.teamsChannelRoutes).where(eq(schema.teamsChannelRoutes.integrationId, integrationId));

    await emit('crm.merge_proposal.proposed', mergePayload(await seedMergeProposal()));
    const result = await worker.tick();

    expect(result.failed).toBe(1);
    const [delivery] = await deliveries();
    expect(delivery!.error).toBe('no_route');
    expect(delivery!.deliveredAt).not.toBeNull();
  });

  it('resolves the card in place when the proposal is applied', async () => {
    const worker = new TeamsBridgeWorker(db, api);
    const proposalId = await seedMergeProposal();
    await emit('crm.merge_proposal.proposed', mergePayload(proposalId));
    await worker.tick();

    await db
      .update(schema.crmMergeProposals)
      .set({ status: 'applied', decidedByActorType: 'user', decidedByActorId: memberUserId, decidedAt: new Date() })
      .where(eq(schema.crmMergeProposals.id, proposalId));
    await emit('crm.merge_proposal.applied', mergePayload(proposalId, 'applied'));
    await worker.tick();

    expect(api.updates).toHaveLength(1);
    const update = api.updates[0]!;
    expect(update.activityId).toBe(api.threads[0]!.activityId);
    expect(update.conversationId).toBe(`${DEFAULT_CHANNEL};messageid=${api.threads[0]!.activityId}`);
    const card = cardOf(update.activity);
    expect(cardText(card)).toContain('Merge applied by Kari Nordmann');
    expect(verbs(card)).toEqual([]);
    expect(card.actions.map((a) => a.title)).toEqual(['Review in Munin']);
    expect((await notificationLink('crm_merge_proposal', proposalId))?.resolvedAt).not.toBeNull();
  });

  it('ignores resolutions for subjects that never surfaced', async () => {
    const worker = new TeamsBridgeWorker(db, api);
    const proposalId = await seedMergeProposal();

    await emit('crm.merge_proposal.dismissed', mergePayload(proposalId, 'dismissed'));
    const result = await worker.tick();

    expect(result.delivered).toBe(1);
    expect(api.threads).toHaveLength(0);
    expect(api.updates).toHaveLength(0);
  });

  it('keeps the resolution queued behind a failing card post for the same subject', async () => {
    const worker = new TeamsBridgeWorker(db, api);
    const proposalId = await seedMergeProposal();
    api.failNextThreads = 1;

    await emit('crm.merge_proposal.proposed', mergePayload(proposalId));
    await emit('crm.merge_proposal.applied', mergePayload(proposalId, 'applied'));
    const result = await worker.tick();

    expect(result.attempted).toBe(1);
    expect(result.failed).toBe(1);
    const resolution = (await deliveries()).find((d) => d.eventType === 'crm.merge_proposal.applied');
    expect(resolution!.attempt).toBe(0);
    expect(resolution!.deliveredAt).toBeNull();
  });

  it('refreshes the pending card on a re-propose instead of posting again', async () => {
    const worker = new TeamsBridgeWorker(db, api);
    const proposalId = await seedMergeProposal();

    await emit('crm.merge_proposal.proposed', mergePayload(proposalId));
    await worker.tick();
    await emit('crm.merge_proposal.proposed', mergePayload(proposalId));
    await worker.tick();

    expect(api.threads).toHaveLength(1);
    expect(api.updates).toHaveLength(1);
    expect(verbs(cardOf(api.updates[0]!.activity))).toHaveLength(2);
  });

  it('forgets a card Teams no longer has, so the next proposal posts afresh', async () => {
    const worker = new TeamsBridgeWorker(db, api);
    const proposalId = await seedMergeProposal();
    await emit('crm.merge_proposal.proposed', mergePayload(proposalId));
    await worker.tick();

    api.missingOnUpdate = true;
    await emit('crm.merge_proposal.proposed', mergePayload(proposalId));
    await worker.tick();

    const failed = (await deliveries()).at(-1)!;
    expect(failed.error).toBe('teams_card_missing');
    expect(await notificationLink('crm_merge_proposal', proposalId)).toBeNull();
  });

  it('shows a publish button only when the KB candidate proposes a target space', async () => {
    const worker = new TeamsBridgeWorker(db, api);
    const withTarget = await seedKbCandidate(['curation', 'candidate', 'target:support-faq']);
    const withoutTarget = await seedKbCandidate(['curation', 'candidate']);

    await emit('kb.curation_candidate.proposed', {
      candidateDocumentId: withTarget,
      title: 'Weekend hours',
      proposedTargetSpaceSlug: 'support-faq',
      sourceConversationId: null,
      spaceId,
    });
    await emit('kb.curation_candidate.proposed', {
      candidateDocumentId: withoutTarget,
      title: 'Weekend hours',
      proposedTargetSpaceSlug: null,
      sourceConversationId: null,
      spaceId,
    });
    await worker.tick();

    expect(api.threads).toHaveLength(2);
    expect(titles(cardOf(api.threads[0]!.activity))).toEqual(['Publish to support-faq', 'Dismiss']);
    expect(titles(cardOf(api.threads[1]!.activity))).toEqual(['Dismiss']);
    expect(cardText(cardOf(api.threads[1]!.activity))).toContain('No target space proposed');
  });

  describe('card clicks', () => {
    async function postedMergeCard() {
      const worker = new TeamsBridgeWorker(db, api);
      const proposalId = await seedMergeProposal();
      await emit('crm.merge_proposal.proposed', mergePayload(proposalId));
      await worker.tick();
      const thread = api.threads.at(-1)!;
      const value = cardOf(thread.activity).actions[0]!.data!.approval!;
      return { proposalId, thread, value };
    }

    async function proposalStatus(proposalId: string) {
      const [row] = await db
        .select()
        .from(schema.crmMergeProposals)
        .where(eq(schema.crmMergeProposals.id, proposalId));
      return row!;
    }

    it('applies the merge as the clicking member and answers with the resolved card', async () => {
      const { proposalId, thread, value } = await postedMergeCard();
      api.members.set('29:operator', { email: memberEmail });

      const response = await interactions().handleInvoke(
        await integration(),
        click('munin_approval_approve', value, DEFAULT_CHANNEL, thread.activityId),
      );

      expect(response.body.type).toBe('application/vnd.microsoft.card.adaptive');
      const card = response.body.value as Card;
      expect(cardText(card)).toContain('Merge applied by Kari Nordmann');
      expect(verbs(card)).toEqual([]);
      const row = await proposalStatus(proposalId);
      expect(row.status).toBe('applied');
      expect(row.decidedByActorId).toBe(memberUserId);
    });

    it('dismisses the proposal from the card', async () => {
      const { proposalId, thread, value } = await postedMergeCard();
      api.members.set('29:operator', { email: memberEmail });

      await interactions().handleInvoke(
        await integration(),
        click('munin_approval_dismiss', value, DEFAULT_CHANNEL, thread.activityId),
      );

      expect((await proposalStatus(proposalId)).status).toBe('dismissed');
    });

    it('refuses an unlinked clicker without deciding', async () => {
      const { proposalId, thread, value } = await postedMergeCard();

      const response = await interactions().handleInvoke(
        await integration(),
        click('munin_approval_approve', value, DEFAULT_CHANNEL, thread.activityId),
      );

      expect(response.body.type).toBe('application/vnd.microsoft.activity.message');
      expect(String(response.body.value)).toContain('linked Munin account');
      expect((await proposalStatus(proposalId)).status).toBe('pending');
    });

    it('refuses a click from a channel the card was not posted in', async () => {
      const { proposalId, thread, value } = await postedMergeCard();
      api.members.set('29:operator', { email: memberEmail });

      const response = await interactions().handleInvoke(
        await integration(),
        click('munin_approval_approve', value, ESCALATION_CHANNEL, thread.activityId),
      );

      expect(String(response.body.value)).toContain('no longer tracked here');
      expect((await proposalStatus(proposalId)).status).toBe('pending');
    });

    it('refuses an approve bound to a proposal that was revised since the card rendered', async () => {
      const { proposalId, thread, value } = await postedMergeCard();
      api.members.set('29:operator', { email: memberEmail });
      await db
        .update(schema.crmMergeProposals)
        .set({ recommendedPatch: { email: 'ola.new@example.no' } })
        .where(eq(schema.crmMergeProposals.id, proposalId));

      const response = await interactions().handleInvoke(
        await integration(),
        click('munin_approval_approve', value, DEFAULT_CHANNEL, thread.activityId),
      );

      expect(response.body.type).toBe('application/vnd.microsoft.activity.message');
      expect((await proposalStatus(proposalId)).status).toBe('pending');
    });
  });
});
