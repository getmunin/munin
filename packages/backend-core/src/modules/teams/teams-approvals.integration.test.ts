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
const CONTENT_CHANNEL = '19:content-channel';
const OPERATOR_AAD_ID = 'ffffffff-0000-0000-0000-000000000001';

interface CardAction {
  type: string;
  title: string;
  verb?: string;
  url?: string;
  data?: { approval?: string };
}

interface Card {
  body: Array<{
    type: string;
    text?: string;
    facts?: Array<{ title: string; value: string }>;
    items?: Array<{ text?: string }>;
  }>;
  actions: CardAction[];
}

class FakeTeamsApi extends TeamsApiClient {
  threads: Array<{ channelId: string; activity: TeamsActivity; activityId: string }> = [];
  updates: Array<{ conversationId: string; activityId: string; activity: TeamsActivity }> = [];
  replies: Array<{ conversationId: string; activity: TeamsActivity; activityId: string }> = [];
  deleted: Array<{ conversationId: string; activityId: string }> = [];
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
    const activityId = this.nextId();
    this.threads.push({ channelId: input.channelId, activity: input.activity, activityId });
    return Promise.resolve({ conversationId: `${input.channelId};messageid=${activityId}`, activityId });
  }

  override sendToConversation(input: {
    creds: TeamsBotCredentials;
    serviceUrl: string;
    conversationId: string;
    activity: TeamsActivity;
  }) {
    const activityId = this.nextId();
    this.replies.push({ conversationId: input.conversationId, activity: input.activity, activityId });
    return Promise.resolve({ activityId });
  }

  override deleteActivity(input: {
    creds: TeamsBotCredentials;
    serviceUrl: string;
    conversationId: string;
    activityId: string;
  }) {
    this.deleted.push({ conversationId: input.conversationId, activityId: input.activityId });
    return Promise.resolve();
  }

  private nextId(): string {
    this.counter += 1;
    return `17100000000${String(this.counter).padStart(2, '0')}`;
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
    .flatMap((b) => [
      b.text ?? '',
      ...(b.facts ?? []).map((f) => `${f.title}: ${f.value}`),
      ...(b.items ?? []).map((i) => i.text ?? ''),
    ])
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
  let campaignId: string;
  let collectionId: string;
  let journeyId: string;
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

    const [channel] = await db
      .insert(schema.convChannels)
      .values({ orgId, type: 'email', vendor: 'smtp', name: 'Outbound' })
      .returning();
    const [segment] = await db
      .insert(schema.crmSegments)
      .values({ orgId, name: 'Prospects', createdByActorType: 'agent', createdByActorId: 'agt_teams_approvals' })
      .returning();
    const [campaign] = await db
      .insert(schema.outreachCampaigns)
      .values({
        orgId,
        name: 'Spring launch',
        brief: 'Announce the launch',
        segmentId: segment!.id,
        channelId: channel!.id,
        createdByActorType: 'agent',
        createdByActorId: 'agt_teams_approvals',
      })
      .returning();
    campaignId = campaign!.id;
    const [collection] = await db
      .insert(schema.cmsCollections)
      .values({
        orgId,
        name: 'Blog',
        slug: 'blog',
        fields: [
          { name: 'title', type: 'text', required: true },
          { name: 'body', type: 'markdown' },
        ],
      })
      .returning();
    collectionId = collection!.id;
    const [journey] = await db
      .insert(schema.journeys)
      .values({
        orgId,
        name: 'Trial onboarding',
        status: 'live',
        createdByActorType: 'agent',
        createdByActorId: 'agt_teams_approvals',
      })
      .returning();
    journeyId = journey!.id;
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
    await db.execute(sql`DELETE FROM outreach_proposals WHERE org_id = ${orgId}`);
    await db.execute(sql`DELETE FROM social_post_drafts WHERE org_id = ${orgId}`);
    await db.execute(sql`DELETE FROM cms_entries WHERE org_id = ${orgId}`);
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

  async function seedOutreachProposal(contactId = contactAId): Promise<string> {
    const [proposal] = await db
      .insert(schema.outreachProposals)
      .values({
        orgId,
        campaignId,
        contactId,
        kind: 'initial',
        draftSubject: 'Hello from Munin',
        draftBody: 'We just launched — want a demo?',
        proposedByActorType: 'agent',
        proposedByActorId: 'agt_teams_approvals',
      })
      .returning();
    return proposal!.id;
  }

  async function seedSocialDraft(setId: string, variantLabel: string): Promise<string> {
    const [draft] = await db
      .insert(schema.socialPostDrafts)
      .values({
        orgId,
        platform: 'linkedin',
        setId,
        variantLabel,
        body: 'Agentic support, explained in three minutes.',
        proposedByActorType: 'agent',
        proposedByActorId: 'agt_teams_approvals',
      })
      .returning();
    return draft!.id;
  }

  async function seedCmsDraft(translationGroupId: string, locale: string): Promise<string> {
    const [entry] = await db
      .insert(schema.cmsEntries)
      .values({
        orgId,
        collectionId,
        slug: `agentic-support-${randomUUID().slice(0, 8)}`,
        locale,
        translationGroupId,
        status: 'draft',
        data: { title: 'Agentic support', body: 'Three minutes on why it works.' },
        contentHash: 'hash',
        createdByType: 'agent',
        createdById: 'agt_teams_approvals',
        updatedByType: 'agent',
        updatedById: 'agt_teams_approvals',
      })
      .returning();
    return entry!.id;
  }

  function cmsCreated(entryId: string, locale: string): Promise<string> {
    return emit('cms.entry.created', { entryId, collectionSlug: 'blog', locale, status: 'draft', version: 1 });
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

  describe('grouping under a parent post', () => {
    it('threads outreach drafts under a campaign parent, then marks it handled once sent', async () => {
      const worker = new TeamsBridgeWorker(db, api);
      const proposalId = await seedOutreachProposal();

      await emit('outreach.proposal.created', { proposalId });
      await worker.tick();

      expect(api.threads).toHaveLength(1);
      const parent = api.threads[0]!;
      expect(cardText(cardOf(parent.activity))).toContain('Outreach drafts awaiting approval — Spring launch');
      expect(api.replies).toHaveLength(1);
      const reply = api.replies[0]!;
      expect(reply.conversationId).toBe(`${DEFAULT_CHANNEL};messageid=${parent.activityId}`);
      expect(cardText(cardOf(reply.activity))).toContain('We just launched — want a demo?');
      expect(titles(cardOf(reply.activity))).toEqual(['Approve & send', 'Dismiss']);
      expect(cardText(cardOf(api.updates[0]!.activity))).toContain('1 draft pending');

      const card = await notificationLink('outreach_proposal', proposalId);
      expect(card?.rootActivityId).toBe(parent.activityId);
      expect(card?.activityId).toBe(reply.activityId);

      await db
        .update(schema.outreachProposals)
        .set({ status: 'sent', decidedByActorType: 'user', decidedByActorId: memberUserId, decidedAt: new Date() })
        .where(eq(schema.outreachProposals.id, proposalId));
      await emit('outreach.proposal.sent', { proposalId });
      await worker.tick();

      const [cardUpdate, parentUpdate] = api.updates.slice(1);
      expect(cardUpdate!.activityId).toBe(reply.activityId);
      expect(cardUpdate!.conversationId).toBe(`${DEFAULT_CHANNEL};messageid=${parent.activityId}`);
      expect(cardText(cardOf(cardUpdate!.activity))).toContain('Approved — email sent by Kari Nordmann');
      expect(parentUpdate!.activityId).toBe(parent.activityId);
      expect(cardText(cardOf(parentUpdate!.activity))).toContain('All outreach drafts handled — Spring launch');
      expect((await notificationLink('outreach_campaign', campaignId))?.resolvedAt).not.toBeNull();
    });

    it('reuses the campaign parent for further drafts the same day', async () => {
      const worker = new TeamsBridgeWorker(db, api);
      await emit('outreach.proposal.created', { proposalId: await seedOutreachProposal(contactAId) });
      await emit('outreach.proposal.created', { proposalId: await seedOutreachProposal(contactBId) });
      await worker.tick();

      expect(api.threads).toHaveLength(1);
      expect(api.replies).toHaveLength(2);
      expect(cardText(cardOf(api.updates.at(-1)!.activity))).toContain('2 drafts pending');
    });

    it('starts a fresh parent on a new day and points the old one at it', async () => {
      const worker = new TeamsBridgeWorker(db, api);
      await emit('outreach.proposal.created', { proposalId: await seedOutreachProposal(contactAId) });
      await worker.tick();
      const yesterday = new Date(Date.now() - 36 * 60 * 60 * 1000);
      await db
        .update(schema.teamsNotificationLinks)
        .set({ createdAt: yesterday })
        .where(eq(schema.teamsNotificationLinks.subjectType, 'outreach_campaign'));

      await emit('outreach.proposal.created', { proposalId: await seedOutreachProposal(contactBId) });
      await worker.tick();

      expect(api.threads).toHaveLength(2);
      const moved = api.updates.find((u) => u.activityId === api.threads[0]!.activityId && cardText(cardOf(u.activity)).includes('Continued in a newer post'));
      expect(moved).toBeDefined();
      expect(api.replies[1]!.conversationId).toBe(`${DEFAULT_CHANNEL};messageid=${api.threads[1]!.activityId}`);
      expect((await notificationLink('outreach_campaign', campaignId))?.rootActivityId).toBe(api.threads[1]!.activityId);
    });

    it('threads the variants of one social set, and leaves a set of one standalone', async () => {
      const worker = new TeamsBridgeWorker(db, api);
      const a = await seedSocialDraft('spd_set_multi', 'practitioner');
      const b = await seedSocialDraft('spd_set_multi', 'data');
      const alone = await seedSocialDraft('spd_set_alone', 'single');

      for (const draftId of [a, b, alone]) {
        await emit('social.post_draft.proposed', { draftId, platform: 'linkedin' });
      }
      await worker.tick();

      expect(api.threads).toHaveLength(2);
      const parent = api.threads[0]!;
      expect(cardText(cardOf(parent.activity))).toContain('LinkedIn post — 2 angles awaiting review');
      expect(api.replies.map((r) => r.conversationId)).toEqual([
        `${DEFAULT_CHANNEL};messageid=${parent.activityId}`,
        `${DEFAULT_CHANNEL};messageid=${parent.activityId}`,
      ]);
      expect(cardText(cardOf(api.threads[1]!.activity))).toContain('LinkedIn post awaiting review');
      const standalone = await notificationLink('social_post_draft', alone);
      expect(standalone?.rootActivityId).toBe(standalone?.activityId);
    });

    it('moves a locale card that posted alone into the thread once a sibling arrives', async () => {
      const worker = new TeamsBridgeWorker(db, api);
      const group = 'cmg_teams_agentic_support';
      const nb = await seedCmsDraft(group, 'nb');
      await cmsCreated(nb, 'nb');
      await worker.tick();
      expect(api.threads).toHaveLength(1);
      const stranded = api.threads[0]!;

      const en = await seedCmsDraft(group, 'en');
      await cmsCreated(en, 'en');
      await worker.tick();

      const parent = api.threads[1]!;
      expect(cardText(cardOf(parent.activity))).toContain('2 locales awaiting review');
      const inThread = `${DEFAULT_CHANNEL};messageid=${parent.activityId}`;
      expect(api.replies.map((r) => r.conversationId)).toEqual([inThread, inThread]);
      expect(api.deleted).toEqual([
        { conversationId: `${DEFAULT_CHANNEL};messageid=${stranded.activityId}`, activityId: stranded.activityId },
      ]);
      const moved = await notificationLink('cms_draft_entry', nb);
      expect(moved?.rootActivityId).toBe(parent.activityId);
      expect(moved?.activityId).toBe(api.replies[0]!.activityId);
    });

    it('closes the locale parent once every locale is decided', async () => {
      const worker = new TeamsBridgeWorker(db, api);
      const group = 'cmg_teams_closing';
      const nb = await seedCmsDraft(group, 'nb');
      const en = await seedCmsDraft(group, 'en');
      await cmsCreated(nb, 'nb');
      await cmsCreated(en, 'en');
      await worker.tick();

      await db.update(schema.cmsEntries).set({ status: 'archived' }).where(eq(schema.cmsEntries.translationGroupId, group));
      await emit('cms.entry.archived', { entryId: nb, collectionSlug: 'blog', locale: 'nb', status: 'archived', version: 2 });
      await emit('cms.entry.archived', { entryId: en, collectionSlug: 'blog', locale: 'en', status: 'archived', version: 2 });
      await worker.tick();

      const parentId = api.threads[0]!.activityId;
      const lastParentUpdate = api.updates.filter((u) => u.activityId === parentId).at(-1)!;
      expect(cardText(cardOf(lastParentUpdate.activity))).toContain('All 2 locales handled');
      expect((await notificationLink('cms_draft_group', group))?.resolvedAt).not.toBeNull();
    });
  });

  describe('content and journey notices', () => {
    function published(entryId: string, over: Record<string, unknown> = {}): Promise<string> {
      return emit('cms.entry.published', {
        entryId,
        collectionSlug: 'blog',
        slug: 'spring-menu',
        locale: 'nb',
        status: 'published',
        version: 3,
        previousStatus: 'draft',
        title: 'Spring menu is here',
        url: 'https://www.example.com/nb/blog/spring-menu',
        ...over,
      });
    }

    function links(card: Card): Array<{ title: string; url?: string }> {
      return card.actions.map((a) => ({ title: a.title, url: a.url }));
    }

    it('announces a guardrail pause in the content channel with the metric and a journey link', async () => {
      const worker = new TeamsBridgeWorker(db, api);
      await addRoute('content', CONTENT_CHANNEL);

      await emit('journey.node.paused', { journeyId, nodeId: 'welcome', reason: 'guardrail', metric: 'bounce', rate: 12.5 });
      expect((await deliveries()).map((d) => d.subjectKey)).toEqual([`journey_notice:${journeyId}.welcome`]);
      await worker.tick();

      expect(api.threads).toHaveLength(1);
      expect(api.threads[0]!.channelId).toBe(CONTENT_CHANNEL);
      const card = cardOf(api.threads[0]!.activity);
      expect(cardText(card)).toContain('Journey paused by its guardrails — step welcome of Trial onboarding');
      expect(cardText(card)).toContain('bounce rate reached 12.5%');
      expect(verbs(card)).toEqual([]);
      expect(card.actions[0]!.url).toContain(`/dashboard/journeys/${journeyId}`);
    });

    it('falls back to the default channel when no content channel is routed', async () => {
      const worker = new TeamsBridgeWorker(db, api);
      await emit('journey.paused', { journeyId, reason: 'guardrail', metric: 'unsubscribe', rate: 3 });
      await worker.tick();

      expect(api.threads[0]!.channelId).toBe(DEFAULT_CHANNEL);
      expect(cardText(cardOf(api.threads[0]!.activity))).toContain('Journey paused by its guardrails — Trial onboarding');
    });

    it('stays quiet about a pause a person made', async () => {
      await emit('journey.paused', { journeyId, from: 'live', to: 'paused', reason: 'manual' });
      await emit('journey.node.paused', { journeyId, nodeId: 'welcome', reason: 'manual' });

      expect(await deliveries()).toHaveLength(0);
    });

    it('announces a journey approval request with a decide link and no buttons', async () => {
      const worker = new TeamsBridgeWorker(db, api);
      await emit('journey.approval.requested', {
        approvalId: 'japr_teams_1',
        journeyId,
        nodeId: 'sign-off',
        title: 'Approve the discount offer',
      });
      await worker.tick();

      const card = cardOf(api.threads[0]!.activity);
      expect(cardText(card)).toContain('Journey approval needed — Trial onboarding');
      expect(cardText(card)).toContain('Approve the discount offer');
      expect(links(card).map((l) => l.title)).toEqual(['Decide in Munin']);
      expect(links(card)[0]!.url).toContain(`/journeys/${journeyId}`);
    });

    it('announces a publish with the live link, and threads the next locale of the article under it', async () => {
      const worker = new TeamsBridgeWorker(db, api);
      await addRoute('content', CONTENT_CHANNEL);
      const group = `cmg_${randomUUID().replaceAll('-', '').slice(0, 20)}`;

      await published(`cme_${randomUUID().slice(0, 8)}`, { translationGroupId: group });
      await worker.tick();
      await published(`cme_${randomUUID().slice(0, 8)}`, { translationGroupId: group, locale: 'en' });
      await worker.tick();

      expect(api.threads).toHaveLength(1);
      const first = api.threads[0]!;
      expect(first.channelId).toBe(CONTENT_CHANNEL);
      const card = cardOf(first.activity);
      expect(cardText(card)).toContain('Published — Spring menu is here');
      expect(cardText(card)).toContain('blog · nb');
      expect(links(card)).toEqual([{ title: 'Read it live', url: 'https://www.example.com/nb/blog/spring-menu' }]);
      expect(api.replies).toHaveLength(1);
      expect(api.replies[0]!.conversationId).toBe(`${CONTENT_CHANNEL};messageid=${first.activityId}`);
    });

    it('does not announce a republish', async () => {
      await published(`cme_${randomUUID().slice(0, 8)}`, { previousStatus: 'published' });
      expect(await deliveries()).toHaveLength(0);
    });

    it('says it once when the draft card and the announcement land in the same channel', async () => {
      const worker = new TeamsBridgeWorker(db, api);
      const entryId = await seedCmsDraft(`cmg_${randomUUID().slice(0, 8)}`, 'nb');
      await cmsCreated(entryId, 'nb');
      await worker.tick();
      await db.update(schema.cmsEntries).set({ status: 'published' }).where(eq(schema.cmsEntries.id, entryId));

      await published(entryId);
      await worker.tick();

      expect(api.threads).toHaveLength(1);
      expect(cardText(cardOf(api.updates.at(-1)!.activity))).toContain('Published');
      expect(verbs(cardOf(api.updates.at(-1)!.activity))).toEqual([]);
    });

    it('resolves the draft card in the approvals channel and announces in the content channel', async () => {
      const worker = new TeamsBridgeWorker(db, api);
      await addRoute('content', CONTENT_CHANNEL);
      const entryId = await seedCmsDraft(`cmg_${randomUUID().slice(0, 8)}`, 'nb');
      await cmsCreated(entryId, 'nb');
      await worker.tick();
      await db.update(schema.cmsEntries).set({ status: 'published' }).where(eq(schema.cmsEntries.id, entryId));

      await published(entryId);
      await worker.tick();

      expect(api.threads.map((t) => t.channelId)).toEqual([DEFAULT_CHANNEL, CONTENT_CHANNEL]);
      expect(verbs(cardOf(api.updates.at(-1)!.activity))).toEqual([]);
    });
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
