import { and, asc, eq, inArray, isNull, sql } from 'drizzle-orm';
import { schema, type Db } from '@getmunin/db';
import { deriveEntryTitle } from '../cms/cms.service.ts';
import type { FieldDef } from '../cms/cms.fields.ts';
import type { BridgeApprovalReader } from '../operator-bridge/bridge-approval-reader.ts';
import { reviewListUrl, type ApprovalSubjectRef } from '../operator-bridge/bridge-approvals.ts';
import { describePlatform, isSocialPlatform } from '../social/social-platform.ts';
import { TeamsApiError, type TeamsActivity, type TeamsApiClient, type TeamsBotCredentials } from './teams-api.client.ts';
import {
  cmsGroupParentActivity,
  outreachParentActivity,
  outreachParentMovedActivity,
  socialSetParentActivity,
} from './teams-approval-cards.ts';
import { threadConversationId } from './teams.constants.ts';

type IntegrationRow = typeof schema.teamsIntegrations.$inferSelect;
type NotificationLinkRow = typeof schema.teamsNotificationLinks.$inferSelect;

type ParentApi = Pick<TeamsApiClient, 'createChannelThread' | 'sendToConversation' | 'updateActivity' | 'deleteActivity'>;

type ParentSubjectType = 'outreach_campaign' | 'cms_draft_group' | 'social_post_set';

export interface ParentTarget {
  teamsChannelId: string;
  serviceUrl: string;
  tenantId: string;
}

export interface ParentThread {
  teamsChannelId: string;
  rootActivityId: string;
  serviceUrl: string;
}

export type CardRenderer = (orgId: string, subject: ApprovalSubjectRef) => Promise<TeamsActivity | null>;

function isToday(date: Date): boolean {
  const day = (d: Date) => d.toISOString().slice(0, 10);
  return day(date) === day(new Date());
}

function threadOf(link: NotificationLinkRow): ParentThread {
  return {
    teamsChannelId: link.teamsChannelId,
    rootActivityId: link.rootActivityId,
    serviceUrl: link.serviceUrl,
  };
}

export class TeamsApprovalParents {
  constructor(
    private readonly db: Db,
    private readonly api: ParentApi,
    private readonly approvals: Pick<BridgeApprovalReader, 'decidedByName'>,
    private readonly render: CardRenderer,
  ) {}

  async ensure(
    integration: IntegrationRow,
    target: ParentTarget,
    subject: ApprovalSubjectRef,
    creds: TeamsBotCredentials,
  ): Promise<ParentThread | null> {
    switch (subject.subjectType) {
      case 'outreach_proposal':
        return await this.ensureOutreach(integration, target, subject.subjectId, creds);
      case 'social_post_draft':
        return await this.ensureSocialSet(integration, target, subject.subjectId, creds);
      case 'cms_draft_entry':
        return await this.ensureCmsGroup(integration, target, subject.subjectId, creds);
      default:
        return null;
    }
  }

  async refresh(
    integration: IntegrationRow,
    subject: ApprovalSubjectRef,
    creds: TeamsBotCredentials,
  ): Promise<void> {
    switch (subject.subjectType) {
      case 'outreach_proposal': {
        const context = await this.outreachContext(subject.subjectId);
        if (!context) return;
        const resolved = context.pendingCount === 0;
        return await this.refreshParent(
          integration,
          'outreach_campaign',
          context.groupId,
          outreachParentActivity(context.name, context.pendingCount, reviewListUrl(integration.orgId)),
          resolved,
          creds,
        );
      }
      case 'social_post_draft': {
        const context = await this.socialSetContext(subject.subjectId);
        if (!context) return;
        return await this.refreshParent(
          integration,
          'social_post_set',
          context.setId,
          socialSetParentActivity({ ...context, dashboardUrl: reviewListUrl(integration.orgId) }),
          context.pendingCount === 0,
          creds,
        );
      }
      case 'cms_draft_entry': {
        const context = await this.cmsGroupContext(subject.subjectId);
        if (!context) return;
        return await this.refreshParent(
          integration,
          'cms_draft_group',
          context.groupId,
          cmsGroupParentActivity({ ...context, dashboardUrl: reviewListUrl(integration.orgId) }),
          context.pendingLocales.length === 0,
          creds,
        );
      }
      default:
        return;
    }
  }

  private async ensureOutreach(
    integration: IntegrationRow,
    target: ParentTarget,
    proposalId: string,
    creds: TeamsBotCredentials,
  ): Promise<ParentThread | null> {
    const context = await this.outreachContext(proposalId);
    if (!context) return null;
    const link = await this.parentLink(integration.id, 'outreach_campaign', context.groupId);
    if (
      link &&
      !link.resolvedAt &&
      link.teamsChannelId === target.teamsChannelId &&
      isToday(link.createdAt)
    ) {
      return threadOf(link);
    }
    const thread = await this.postParent(
      integration,
      target,
      'outreach_campaign',
      context.groupId,
      outreachParentActivity(context.name, context.pendingCount, reviewListUrl(integration.orgId)),
      creds,
    );
    if (link && !link.resolvedAt) {
      await this.api
        .updateActivity({
          creds,
          serviceUrl: link.serviceUrl,
          conversationId: threadConversationId(link.teamsChannelId, link.rootActivityId),
          activityId: link.activityId,
          activity: outreachParentMovedActivity(context.name),
        })
        .catch(() => undefined);
    }
    return thread;
  }

  private async ensureSocialSet(
    integration: IntegrationRow,
    target: ParentTarget,
    draftId: string,
    creds: TeamsBotCredentials,
  ): Promise<ParentThread | null> {
    const context = await this.socialSetContext(draftId);
    if (!context) return null;
    const link = await this.parentLink(integration.id, 'social_post_set', context.setId);
    if (link && link.teamsChannelId === target.teamsChannelId) return threadOf(link);
    return await this.postParent(
      integration,
      target,
      'social_post_set',
      context.setId,
      socialSetParentActivity({ ...context, dashboardUrl: reviewListUrl(integration.orgId) }),
      creds,
    );
  }

  private async ensureCmsGroup(
    integration: IntegrationRow,
    target: ParentTarget,
    entryId: string,
    creds: TeamsBotCredentials,
  ): Promise<ParentThread | null> {
    const context = await this.cmsGroupContext(entryId);
    if (!context) return null;
    const link = await this.parentLink(integration.id, 'cms_draft_group', context.groupId);
    const thread =
      link && link.teamsChannelId === target.teamsChannelId
        ? threadOf(link)
        : await this.postParent(
            integration,
            target,
            'cms_draft_group',
            context.groupId,
            cmsGroupParentActivity({ ...context, dashboardUrl: reviewListUrl(integration.orgId) }),
            creds,
          );
    await this.rehomeCmsGroupCards(integration, context.groupId, thread, creds);
    return thread;
  }

  private async postParent(
    integration: IntegrationRow,
    target: ParentTarget,
    subjectType: ParentSubjectType,
    subjectId: string,
    activity: TeamsActivity,
    creds: TeamsBotCredentials,
  ): Promise<ParentThread> {
    const posted = await this.api.createChannelThread({
      creds,
      serviceUrl: target.serviceUrl,
      channelId: target.teamsChannelId,
      tenantId: target.tenantId,
      activity,
    });
    const placement = {
      teamsChannelId: target.teamsChannelId,
      rootActivityId: posted.activityId,
      activityId: posted.activityId,
      serviceUrl: target.serviceUrl,
      resolvedAt: null,
      createdAt: new Date(),
    };
    await this.db
      .insert(schema.teamsNotificationLinks)
      .values({ orgId: integration.orgId, integrationId: integration.id, subjectType, subjectId, ...placement })
      .onConflictDoUpdate({
        target: [
          schema.teamsNotificationLinks.integrationId,
          schema.teamsNotificationLinks.subjectType,
          schema.teamsNotificationLinks.subjectId,
        ],
        set: placement,
      });
    return {
      teamsChannelId: target.teamsChannelId,
      rootActivityId: posted.activityId,
      serviceUrl: target.serviceUrl,
    };
  }

  private async refreshParent(
    integration: IntegrationRow,
    subjectType: ParentSubjectType,
    subjectId: string,
    activity: TeamsActivity,
    resolved: boolean,
    creds: TeamsBotCredentials,
  ): Promise<void> {
    const link = await this.parentLink(integration.id, subjectType, subjectId);
    if (!link) return;
    try {
      await this.api.updateActivity({
        creds,
        serviceUrl: link.serviceUrl,
        conversationId: threadConversationId(link.teamsChannelId, link.rootActivityId),
        activityId: link.activityId,
        activity,
      });
    } catch (err) {
      if (!(err instanceof TeamsApiError) || err.status !== 404) throw err;
      await this.db
        .delete(schema.teamsNotificationLinks)
        .where(eq(schema.teamsNotificationLinks.id, link.id));
      return;
    }
    if (resolved !== Boolean(link.resolvedAt)) {
      await this.db
        .update(schema.teamsNotificationLinks)
        .set({ resolvedAt: resolved ? new Date() : null })
        .where(eq(schema.teamsNotificationLinks.id, link.id));
    }
  }

  private async rehomeCmsGroupCards(
    integration: IntegrationRow,
    groupId: string,
    thread: ParentThread,
    creds: TeamsBotCredentials,
  ): Promise<void> {
    const siblings = await this.db
      .select({ id: schema.cmsEntries.id })
      .from(schema.cmsEntries)
      .where(eq(schema.cmsEntries.translationGroupId, groupId));
    if (siblings.length === 0) return;
    const links = schema.teamsNotificationLinks;
    const stranded = await this.db
      .select()
      .from(links)
      .where(
        and(
          eq(links.integrationId, integration.id),
          eq(links.subjectType, 'cms_draft_entry'),
          inArray(
            links.subjectId,
            siblings.map((row) => row.id),
          ),
          eq(links.teamsChannelId, thread.teamsChannelId),
          sql`${links.rootActivityId} = ${links.activityId}`,
        ),
      )
      .orderBy(asc(links.createdAt));

    for (const card of stranded) {
      const activity = await this.render(integration.orgId, {
        subjectType: 'cms_draft_entry',
        subjectId: card.subjectId,
      });
      if (!activity) continue;
      const posted = await this.api.sendToConversation({
        creds,
        serviceUrl: thread.serviceUrl,
        conversationId: threadConversationId(thread.teamsChannelId, thread.rootActivityId),
        activity,
      });
      await this.db
        .update(links)
        .set({ rootActivityId: thread.rootActivityId, activityId: posted.activityId })
        .where(eq(links.id, card.id));
      await this.api
        .deleteActivity({
          creds,
          serviceUrl: card.serviceUrl,
          conversationId: threadConversationId(card.teamsChannelId, card.rootActivityId),
          activityId: card.activityId,
        })
        .catch(() => undefined);
    }
  }

  private async parentLink(
    integrationId: string,
    subjectType: ParentSubjectType,
    subjectId: string,
  ): Promise<NotificationLinkRow | null> {
    const links = schema.teamsNotificationLinks;
    const [link] = await this.db
      .select()
      .from(links)
      .where(
        and(
          eq(links.integrationId, integrationId),
          eq(links.subjectType, subjectType),
          eq(links.subjectId, subjectId),
        ),
      )
      .limit(1);
    return link ?? null;
  }

  private async outreachContext(
    proposalId: string,
  ): Promise<{ groupId: string; name: string; pendingCount: number } | null> {
    const p = schema.outreachProposals;
    const [proposal] = await this.db
      .select({ campaignId: p.campaignId, journeyId: p.journeyId })
      .from(p)
      .where(eq(p.id, proposalId))
      .limit(1);
    if (!proposal) return null;
    const group = proposal.campaignId
      ? { id: proposal.campaignId, filter: eq(p.campaignId, proposal.campaignId) }
      : proposal.journeyId
        ? { id: proposal.journeyId, filter: and(eq(p.journeyId, proposal.journeyId), isNull(p.campaignId)) }
        : null;
    if (!group) return null;
    const [named] = proposal.campaignId
      ? await this.db
          .select({ name: schema.outreachCampaigns.name })
          .from(schema.outreachCampaigns)
          .where(eq(schema.outreachCampaigns.id, proposal.campaignId))
          .limit(1)
      : await this.db
          .select({ name: schema.journeys.name })
          .from(schema.journeys)
          .where(eq(schema.journeys.id, proposal.journeyId!))
          .limit(1);
    const [pending] = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(p)
      .where(and(group.filter, eq(p.status, 'pending')));
    return {
      groupId: group.id,
      name: named?.name ?? (proposal.campaignId ? 'a campaign' : 'a journey'),
      pendingCount: pending?.count ?? 0,
    };
  }

  private async cmsGroupContext(entryId: string): Promise<{
    groupId: string;
    title: string;
    localeCount: number;
    pendingLocales: string[];
  } | null> {
    const [entry] = await this.db
      .select({ translationGroupId: schema.cmsEntries.translationGroupId })
      .from(schema.cmsEntries)
      .where(eq(schema.cmsEntries.id, entryId))
      .limit(1);
    if (!entry) return null;
    const siblings = await this.db
      .select({ entry: schema.cmsEntries, collection: schema.cmsCollections })
      .from(schema.cmsEntries)
      .innerJoin(schema.cmsCollections, eq(schema.cmsCollections.id, schema.cmsEntries.collectionId))
      .where(eq(schema.cmsEntries.translationGroupId, entry.translationGroupId))
      .orderBy(asc(schema.cmsEntries.createdAt));
    if (siblings.length < 2) return null;
    const first = siblings[0]!;
    const derived = deriveEntryTitle(first.collection.fields as FieldDef[], first.entry.data ?? {});
    return {
      groupId: entry.translationGroupId,
      title: derived.title ?? first.entry.slug,
      localeCount: siblings.length,
      pendingLocales: siblings.filter((row) => row.entry.status === 'draft').map((row) => row.entry.locale),
    };
  }

  private async socialSetContext(draftId: string): Promise<{
    setId: string;
    platformName: string;
    variantCount: number;
    pendingCount: number;
    angles: string[];
    postedVariantLabel: string | null;
    postedByName: string | null;
  } | null> {
    const d = schema.socialPostDrafts;
    const [draft] = await this.db
      .select({ setId: d.setId, platform: d.platform })
      .from(d)
      .where(eq(d.id, draftId))
      .limit(1);
    if (!draft) return null;
    const siblings = await this.db
      .select()
      .from(d)
      .where(eq(d.setId, draft.setId))
      .orderBy(asc(d.createdAt));
    if (siblings.length < 2) return null;
    const posted = siblings.find((row) => row.status === 'published' || row.status === 'published_externally');
    return {
      setId: draft.setId,
      platformName: isSocialPlatform(draft.platform) ? describePlatform(draft.platform).displayName : 'Social',
      variantCount: siblings.length,
      pendingCount: siblings.filter((row) => row.status === 'pending').length,
      angles: siblings.map((row) => row.variantLabel),
      postedVariantLabel: posted?.variantLabel ?? null,
      postedByName: posted
        ? await this.approvals.decidedByName(posted.decidedByActorType, posted.decidedByActorId)
        : null,
    };
  }
}
