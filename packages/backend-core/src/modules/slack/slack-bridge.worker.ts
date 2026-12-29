import { Inject, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { and, asc, eq, inArray, isNull, lt, lte, sql } from 'drizzle-orm';
import { schema, type Db } from '@getmunin/db';
import { describeError, parseEnvDisableFlag, parseEnvInt, readApiBaseUrl } from '@getmunin/core';
import { DB } from '../../common/db/db.module.ts';
import { dashboardUrl } from '../../common/web-url.ts';
import { runScheduledTick } from '../../common/scheduler-lock/index.ts';
import {
  BridgeConversationReader,
  type BridgeConversationContext,
} from '../operator-bridge/bridge-conversation-reader.ts';
import { BridgeApprovalReader } from '../operator-bridge/bridge-approval-reader.ts';
import { deriveEntryTitle } from '../cms/cms.service.ts';
import type { FieldDef } from '../cms/cms.fields.ts';
import { describePlatform, isSocialPlatform } from '../social/social-platform.ts';
import { notificationStep, type ApprovalSubjectRef } from '../operator-bridge/bridge-approvals.ts';
import { SlackApiClient, SlackApiError } from './slack-api.client.ts';
import { slackAvatarFilename } from './slack-avatars.controller.ts';
import { decryptSecretValue } from './slack.service.ts';
import {
  approvalBlocks,
  approvalCardText,
  approvalResolvedLine,
  assignedText,
  cmsEntryPublishedText,
  journeyNoticeText,
  cmsGroupParentText,
  escalationAlertText,
  handoverRequestedText,
  handoverResolvedText,
  messageBodyText,
  messageText,
  outreachCampaignParentMovedText,
  outreachCampaignParentText,
  parentStateLine,
  releasedText,
  socialSetParentText,
  speakerIdentity,
  statusChangedText,
  takenOverText,
  threadParentBlocks,
  threadParentText,
  type ApprovalOutcome,
  type SlackBlock,
  withOrgLabel,
} from './slack-projection.ts';
import { sharedChannelOrgName } from './slack-shared-channel.ts';
import {
  SLACK_ANNOUNCEMENT_SUBJECT_TYPES,
  approvalSubjectRef,
  reviewListUrl,
  subjectTypeOf,
} from './slack.constants.ts';

const POLL_INTERVAL_MS = parseEnvInt({ name: 'MUNIN_SLACK_POLL_MS', default: 5000 });
const MAX_ATTEMPTS = 5;
const BATCH_SIZE = 25;
const MAX_DRAIN_ITERATIONS = 20;
const BACKOFF_BASE_MS = 30_000;

type IntegrationRow = typeof schema.slackIntegrations.$inferSelect;
type RouteRow = typeof schema.slackChannelRoutes.$inferSelect;
type DeliveryRow = typeof schema.slackDeliveries.$inferSelect;
type LinkRow = typeof schema.slackConversationLinks.$inferSelect;
type ConversationContext = BridgeConversationContext;

class TerminalDeliveryError extends Error {}

function avatarIconUrl(avatarKey: string | undefined): string | undefined {
  if (!avatarKey) return undefined;
  const file = slackAvatarFilename(avatarKey);
  return file ? `${readApiBaseUrl()}/v1/slack/avatars/${file}` : undefined;
}

function slackTsIsToday(slackTs: string): boolean {
  const postedAtSec = Number.parseFloat(slackTs);
  if (!Number.isFinite(postedAtSec)) return false;
  const day = (d: Date) => d.toISOString().slice(0, 10);
  return day(new Date(postedAtSec * 1000)) === day(new Date());
}

@Injectable()
export class SlackBridgeWorker implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(SlackBridgeWorker.name);
  private timer: NodeJS.Timeout | null = null;
  private running = false;
  private disabled =
    parseEnvDisableFlag('MUNIN_SLACK_WORKER_DISABLED') || process.env.NODE_ENV === 'test';

  private readonly reader: BridgeConversationReader;
  private readonly approvals: BridgeApprovalReader;

  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(SlackApiClient) private readonly api: SlackApiClient,
  ) {
    this.reader = new BridgeConversationReader(db);
    this.approvals = new BridgeApprovalReader(db, this.reader);
  }

  onModuleInit(): void {
    if (this.disabled) return;
    this.timer = setInterval(() => {
      void runScheduledTick(this.db, 'slack-bridge-worker', this.logger, () => this.tick());
    }, POLL_INTERVAL_MS);
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  async tick(): Promise<{ attempted: number; delivered: number; failed: number }> {
    if (this.running) return { attempted: 0, delivered: 0, failed: 0 };
    this.running = true;
    try {
      return await this.drain();
    } finally {
      this.running = false;
    }
  }

  private async drain(): Promise<{ attempted: number; delivered: number; failed: number }> {
    let attempted = 0;
    let delivered = 0;
    let failed = 0;
    for (let i = 0; i < MAX_DRAIN_ITERATIONS; i += 1) {
      const rows = await this.db
        .select()
        .from(schema.slackDeliveries)
        .where(
          and(
            isNull(schema.slackDeliveries.deliveredAt),
            lt(schema.slackDeliveries.attempt, MAX_ATTEMPTS),
            lte(schema.slackDeliveries.nextAttemptAt, new Date()),
            sql`NOT EXISTS (
              SELECT 1 FROM slack_deliveries earlier
              WHERE (earlier.conversation_id = slack_deliveries.conversation_id
                     OR earlier.subject_key = slack_deliveries.subject_key)
                AND earlier.delivered_at IS NULL
                AND earlier.attempt < ${MAX_ATTEMPTS}
                AND (earlier.order_at, earlier.order_seq, earlier.created_at, earlier.id)
                    < (slack_deliveries.order_at, slack_deliveries.order_seq,
                       slack_deliveries.created_at, slack_deliveries.id)
            )`,
          ),
        )
        .orderBy(
          schema.slackDeliveries.orderAt,
          schema.slackDeliveries.orderSeq,
          schema.slackDeliveries.createdAt,
          schema.slackDeliveries.id,
        )
        .limit(BATCH_SIZE);
      if (rows.length === 0) break;

      attempted += rows.length;
      for (const row of rows) {
        const outcome = await this.attemptOne(row);
        if (outcome === 'delivered') delivered += 1;
        else failed += 1;
      }
    }
    return { attempted, delivered, failed };
  }

  private async attemptOne(row: DeliveryRow): Promise<'delivered' | 'failed'> {
    try {
      const [integration] = await this.db
        .select()
        .from(schema.slackIntegrations)
        .where(eq(schema.slackIntegrations.id, row.integrationId))
        .limit(1);
      if (!integration || !integration.active) {
        throw new TerminalDeliveryError('integration_inactive');
      }

      const [eventRow] = await this.db
        .select()
        .from(schema.events)
        .where(eq(schema.events.id, row.eventId))
        .limit(1);
      if (!eventRow) throw new TerminalDeliveryError('event_missing');

      const routes = await this.db
        .select()
        .from(schema.slackChannelRoutes)
        .where(eq(schema.slackChannelRoutes.integrationId, integration.id));

      const token = await decryptSecretValue(this.db, integration.encryptedBotToken);
      await this.handleEvent({
        row,
        integration,
        payload: eventRow.payload,
        actorId: eventRow.actorId,
        routes,
        token,
      });
      await this.finish(row, null);
      return 'delivered';
    } catch (err) {
      if (err instanceof TerminalDeliveryError) {
        await this.finish(row, err.message);
        return 'failed';
      }
      await this.recordFailure(row, err);
      return 'failed';
    }
  }

  private async handleEvent(input: {
    row: DeliveryRow;
    integration: IntegrationRow;
    payload: Record<string, unknown>;
    actorId: string | null;
    routes: RouteRow[];
    token: string;
  }): Promise<void> {
    const { row, payload, routes, token } = input;
    const subjectType = subjectTypeOf(row.subjectKey);
    if (subjectType) {
      return SLACK_ANNOUNCEMENT_SUBJECT_TYPES.includes(subjectType)
        ? await this.handleAnnouncement(input)
        : await this.handleNotification(input);
    }
    if (!row.conversationId) return;

    const context = await this.reader.loadConversation(row.conversationId);
    if (!context) throw new TerminalDeliveryError('conversation_missing');

    const mirrorRoute =
      routes.find((r) => r.convChannelId === context.conversation.channelId) ??
      routes.find((r) => r.purpose === 'default' && !r.convChannelId);
    if (!mirrorRoute) throw new TerminalDeliveryError('no_default_route');
    const escalationRoute =
      routes.find((r) => r.purpose === 'escalations' && !r.convChannelId) ?? mirrorRoute;

    const link = await this.ensureLink(input.integration, mirrorRoute, context, token);

    switch (row.eventType) {
      case 'conversation.created':
        return;
      case 'conversation.subject_changed':
        return await this.syncParent(input.integration, link, context, token);
      case 'conversation.message.received':
      case 'conversation.message.sent':
        return await this.mirrorMessage({ row, payload, context, link, token });
      case 'conversation.message.body_revised':
        return await this.reviseMirroredMessage({ payload, context, token });
      case 'conversation.handover_requested': {
        const reason = typeof payload.reason === 'string' ? payload.reason : null;
        await this.api.postMessage(
          await this.labeledForChannel(input.integration, {
            token,
            channel: escalationRoute.slackChannelId,
            text: escalationAlertText(context.snapshot, reason, escalationRoute.mention),
          }),
        );
        await this.syncParent(input.integration, link, context, token);
        return await this.postThreadReply(token, link, handoverRequestedText(reason));
      }
      case 'conversation.handover_resolved':
        await this.syncParent(input.integration, link, context, token);
        return await this.postThreadReply(token, link, handoverResolvedText());
      case 'conversation.status_changed': {
        const status = typeof payload.status === 'string' ? payload.status : 'unknown';
        await this.syncParent(input.integration, link, context, token);
        return await this.postThreadReply(token, link, statusChangedText(status));
      }
      case 'conversation.assigned': {
        const assigneeUserId =
          typeof payload.assigneeUserId === 'string' ? payload.assigneeUserId : null;
        const name = assigneeUserId ? await this.reader.userName(assigneeUserId) : null;
        await this.syncParent(input.integration, link, context, token);
        return await this.postThreadReply(token, link, assignedText(name));
      }
      case 'conversation.taken_over': {
        const name = await this.reader.holderName(payload);
        await this.syncParent(input.integration, link, context, token);
        return await this.postThreadReply(token, link, takenOverText(name));
      }
      case 'conversation.released': {
        const name = await this.reader.holderName(payload);
        await this.syncParent(input.integration, link, context, token);
        return await this.postThreadReply(token, link, releasedText(name));
      }
      default:
        return;
    }
  }

  private async mirrorMessage(input: {
    row: DeliveryRow;
    payload: Record<string, unknown>;
    context: ConversationContext;
    link: LinkRow;
    token: string;
  }): Promise<void> {
    const { row, payload, context, link, token } = input;
    const messageId = typeof payload.messageId === 'string' ? payload.messageId : null;
    if (!messageId) return;

    const [existingLink] = await this.db
      .select({ id: schema.slackMessageLinks.id })
      .from(schema.slackMessageLinks)
      .where(eq(schema.slackMessageLinks.messageId, messageId))
      .limit(1);
    if (existingLink) return;

    const [message] = await this.db
      .select()
      .from(schema.convMessages)
      .where(eq(schema.convMessages.id, messageId))
      .limit(1);
    if (!message) throw new TerminalDeliveryError('message_missing');

    const snapshot = await this.reader.messageSnapshot(message, context);
    const identity = speakerIdentity(snapshot.authorKind, snapshot.authorName);
    let posted;
    let authorLabeled = false;
    try {
      posted = await this.api.postMessage({
        token,
        channel: link.slackChannelId,
        threadTs: link.slackThreadTs,
        text: messageBodyText(snapshot),
        username: identity.username,
        iconEmoji: identity.iconEmoji,
        iconUrl: avatarIconUrl(identity.avatarKey),
      });
    } catch (err) {
      if (!(err instanceof SlackApiError) || err.apiError !== 'missing_scope') throw err;
      authorLabeled = true;
      posted = await this.api.postMessage({
        token,
        channel: link.slackChannelId,
        threadTs: link.slackThreadTs,
        text: messageText(snapshot),
      });
    }
    await this.db
      .insert(schema.slackMessageLinks)
      .values({
        orgId: row.orgId,
        conversationId: message.conversationId,
        messageId,
        slackChannelId: posted.channel,
        slackTs: posted.ts,
        origin: 'mirrored',
        authorLabeled,
      })
      .onConflictDoNothing();
  }

  private async reviseMirroredMessage(input: {
    payload: Record<string, unknown>;
    context: ConversationContext;
    token: string;
  }): Promise<void> {
    const { payload, context, token } = input;
    const messageId = typeof payload.messageId === 'string' ? payload.messageId : null;
    if (!messageId) return;

    const [link] = await this.db
      .select()
      .from(schema.slackMessageLinks)
      .where(eq(schema.slackMessageLinks.messageId, messageId))
      .limit(1);
    if (!link || link.origin !== 'mirrored') return;

    const [message] = await this.db
      .select()
      .from(schema.convMessages)
      .where(eq(schema.convMessages.id, messageId))
      .limit(1);
    if (!message) throw new TerminalDeliveryError('message_missing');

    const snapshot = await this.reader.messageSnapshot(message, context);
    try {
      await this.api.updateMessage({
        token,
        channel: link.slackChannelId,
        ts: link.slackTs,
        text: link.authorLabeled ? messageText(snapshot) : messageBodyText(snapshot),
      });
    } catch (err) {
      if (!(err instanceof SlackApiError) || err.apiError !== 'message_not_found') throw err;
      throw new TerminalDeliveryError('slack_message_missing');
    }
  }

  private async handleAnnouncement(input: {
    integration: IntegrationRow;
    payload: Record<string, unknown>;
    routes: RouteRow[];
    token: string;
  }): Promise<void> {
    const { integration, payload, routes, token } = input;
    const route =
      routes.find((r) => r.purpose === 'content' && !r.convChannelId) ??
      routes.find((r) => r.purpose === 'default' && !r.convChannelId);
    if (!route) throw new TerminalDeliveryError('no_route');

    const str = (v: unknown): string | null =>
      typeof v === 'string' && v.length > 0 ? v : null;

    const journeyId = str(payload.journeyId);
    if (journeyId) {
      const [journey] = await this.db
        .select({ name: schema.journeys.name })
        .from(schema.journeys)
        .where(and(eq(schema.journeys.orgId, integration.orgId), eq(schema.journeys.id, journeyId)))
        .limit(1);
      const text = journeyNoticeText({
        journeyName: journey?.name ?? 'a journey',
        nodeId: str(payload.nodeId),
        metric: str(payload.metric),
        rate: typeof payload.rate === 'number' ? payload.rate : null,
        approvalTitle: str(payload.approvalId) ? (str(payload.title) ?? 'A step needs approval') : null,
        dashboardUrl: dashboardUrl(integration.orgId, `/journeys/${journeyId}`),
      });
      try {
        await this.api.postMessage(await this.labeledForChannel(integration, { token, channel: route.slackChannelId, text }));
      } catch (err) {
        if (err instanceof SlackApiError && err.apiError === 'not_in_channel') {
          throw new TerminalDeliveryError('bot_not_in_channel');
        }
        throw err;
      }
      return;
    }

    const entryId = str(payload.entryId);
    if (entryId && (await this.cardAlreadySays(integration.id, entryId, route.slackChannelId))) {
      return;
    }
    const text = cmsEntryPublishedText({
      title: str(payload.title) ?? str(payload.slug) ?? 'an entry',
      collectionSlug: str(payload.collectionSlug),
      locale: str(payload.locale),
      url: str(payload.url),
    });

    const groupId = str(payload.translationGroupId);
    const sibling = groupId
      ? await this.translationGroupLink(integration.id, groupId)
      : null;
    const threadTs =
      sibling &&
      sibling.slackChannelId === route.slackChannelId &&
      slackTsIsToday(sibling.slackTs)
        ? sibling.slackTs
        : undefined;

    let posted;
    try {
      const message = { token, channel: route.slackChannelId, text, threadTs };
      posted = await this.api.postMessage(
        threadTs ? message : await this.labeledForChannel(integration, message),
      );
    } catch (err) {
      if (err instanceof SlackApiError && err.apiError === 'not_in_channel') {
        throw new TerminalDeliveryError('bot_not_in_channel');
      }
      throw err;
    }
    if (groupId && !threadTs) {
      await this.db
        .insert(schema.slackNotificationLinks)
        .values({
          orgId: integration.orgId,
          integrationId: integration.id,
          subjectType: 'cms_translation_group',
          subjectId: groupId,
          slackChannelId: posted.channel,
          slackTs: posted.ts,
        })
        .onConflictDoUpdate({
          target: [
            schema.slackNotificationLinks.integrationId,
            schema.slackNotificationLinks.subjectType,
            schema.slackNotificationLinks.subjectId,
          ],
          set: { slackChannelId: posted.channel, slackTs: posted.ts },
        });
    }
  }

  private async translationGroupLink(
    integrationId: string,
    translationGroupId: string,
  ): Promise<{ slackChannelId: string; slackTs: string } | null> {
    const [link] = await this.db
      .select({
        slackChannelId: schema.slackNotificationLinks.slackChannelId,
        slackTs: schema.slackNotificationLinks.slackTs,
      })
      .from(schema.slackNotificationLinks)
      .where(
        and(
          eq(schema.slackNotificationLinks.integrationId, integrationId),
          eq(schema.slackNotificationLinks.subjectType, 'cms_translation_group'),
          eq(schema.slackNotificationLinks.subjectId, translationGroupId),
        ),
      )
      .limit(1);
    return link ?? null;
  }

  private async handleNotification(input: {
    row: DeliveryRow;
    integration: IntegrationRow;
    payload: Record<string, unknown>;
    actorId: string | null;
    token: string;
    routes: RouteRow[];
  }): Promise<void> {
    const { row, integration, payload, actorId, routes, token } = input;
    const route =
      routes.find((r) => r.purpose === 'approvals' && !r.convChannelId) ??
      routes.find((r) => r.purpose === 'escalations' && !r.convChannelId) ??
      routes.find((r) => r.purpose === 'default' && !r.convChannelId);
    if (!route) throw new TerminalDeliveryError('no_route');

    const subject = approvalSubjectRef(row.eventType, payload);
    if (!subject) throw new TerminalDeliveryError('subject_ref_missing');

    const [link] = await this.db
      .select()
      .from(schema.slackNotificationLinks)
      .where(
        and(
          eq(schema.slackNotificationLinks.integrationId, integration.id),
          eq(schema.slackNotificationLinks.subjectType, subject.subjectType),
          eq(schema.slackNotificationLinks.subjectId, subject.subjectId),
        ),
      )
      .limit(1);

    const step = notificationStep({
      eventType: row.eventType,
      subjectType: subject.subjectType,
      card: link ?? null,
    });
    if (step.kind === 'ignore') return;

    if (step.kind === 'resolve' && link) {
      const rendering = await this.renderApproval(integration.orgId, subject, payload, actorId, step.outcome);
      await this.updateCard(integration, link, token, rendering);
      await this.db
        .update(schema.slackNotificationLinks)
        .set({ resolvedAt: new Date() })
        .where(eq(schema.slackNotificationLinks.id, link.id));
      await this.refreshParent(integration, subject, token);
      return;
    }

    const rendering = await this.renderApproval(integration.orgId, subject, payload, actorId, null);
    if (step.kind === 'refresh' && link) {
      await this.updateCard(integration, link, token, rendering);
      if (rendering.resolved !== Boolean(link.resolvedAt)) {
        await this.db
          .update(schema.slackNotificationLinks)
          .set({ resolvedAt: rendering.resolved ? new Date() : null })
          .where(eq(schema.slackNotificationLinks.id, link.id));
        await this.refreshParent(integration, subject, token);
      }
      return;
    }

    let threadTs: string | undefined;
    let channel = route.slackChannelId;
    const parent = await this.ensureParent(integration, route, subject, token);
    if (parent) {
      threadTs = parent.slackTs;
      channel = parent.slackChannelId;
    }

    let posted;
    try {
      const message = { token, channel, threadTs, text: rendering.text, blocks: rendering.blocks };
      posted = await this.api.postMessage(
        threadTs ? message : await this.labeledForChannel(integration, message),
      );
    } catch (err) {
      if (err instanceof SlackApiError && err.apiError === 'not_in_channel') {
        throw new TerminalDeliveryError('bot_not_in_channel');
      }
      throw err;
    }
    await this.db
      .insert(schema.slackNotificationLinks)
      .values({
        orgId: integration.orgId,
        integrationId: integration.id,
        subjectType: subject.subjectType,
        subjectId: subject.subjectId,
        slackChannelId: posted.channel,
        slackTs: posted.ts,
        slackThreadTs: threadTs ?? null,
        resolvedAt: rendering.resolved ? new Date() : null,
      })
      .onConflictDoNothing();
    await this.refreshParent(integration, subject, token);
  }

  private async ensureParent(
    integration: IntegrationRow,
    route: RouteRow,
    subject: { subjectType: string; subjectId: string },
    token: string,
  ): Promise<{ slackTs: string; slackChannelId: string } | null> {
    switch (subject.subjectType) {
      case 'outreach_proposal':
        return await this.ensureOutreachParent(integration, route, subject.subjectId, token);
      case 'social_post_draft':
        return await this.ensureSocialSetParent(integration, route, subject.subjectId, token);
      case 'cms_draft_entry':
        return await this.ensureCmsGroupParent(integration, route, subject.subjectId, token);
      default:
        return null;
    }
  }

  private async refreshParent(
    integration: IntegrationRow,
    subject: { subjectType: string; subjectId: string },
    token: string,
  ): Promise<void> {
    switch (subject.subjectType) {
      case 'outreach_proposal':
        return await this.refreshOutreachParent(integration, subject.subjectId, token);
      case 'social_post_draft':
        return await this.refreshSocialSetParent(integration, subject.subjectId, token);
      case 'cms_draft_entry':
        return await this.refreshCmsGroupParent(integration, subject.subjectId, token);
      default:
        return;
    }
  }

  private async outreachParentContext(proposalId: string): Promise<{
    campaignId: string;
    campaignName: string;
    pendingCount: number;
  } | null> {
    const [proposal] = await this.db
      .select({ campaignId: schema.outreachProposals.campaignId, journeyId: schema.outreachProposals.journeyId })
      .from(schema.outreachProposals)
      .where(eq(schema.outreachProposals.id, proposalId))
      .limit(1);
    if (!proposal) return null;
    const p = schema.outreachProposals;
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
      campaignId: group.id,
      campaignName: named?.name ?? (proposal.campaignId ? 'a campaign' : 'a journey'),
      pendingCount: pending?.count ?? 0,
    };
  }

  private async outreachParentLink(
    integrationId: string,
    campaignId: string,
  ): Promise<typeof schema.slackNotificationLinks.$inferSelect | null> {
    const [link] = await this.db
      .select()
      .from(schema.slackNotificationLinks)
      .where(
        and(
          eq(schema.slackNotificationLinks.integrationId, integrationId),
          eq(schema.slackNotificationLinks.subjectType, 'outreach_campaign'),
          eq(schema.slackNotificationLinks.subjectId, campaignId),
        ),
      )
      .limit(1);
    return link ?? null;
  }

  private async ensureOutreachParent(
    integration: IntegrationRow,
    route: RouteRow,
    proposalId: string,
    token: string,
  ): Promise<{ slackTs: string; slackChannelId: string } | null> {
    const context = await this.outreachParentContext(proposalId);
    if (!context) return null;
    const link = await this.outreachParentLink(integration.id, context.campaignId);
    if (
      link &&
      !link.resolvedAt &&
      link.slackChannelId === route.slackChannelId &&
      slackTsIsToday(link.slackTs)
    ) {
      return { slackTs: link.slackTs, slackChannelId: link.slackChannelId };
    }

    const text = outreachCampaignParentText(
      context.campaignName,
      context.pendingCount,
      reviewListUrl(integration.orgId),
    );
    let posted;
    try {
      posted = await this.api.postMessage(
        await this.labeledForChannel(integration, { token, channel: route.slackChannelId, text }),
      );
    } catch (err) {
      if (err instanceof SlackApiError && err.apiError === 'not_in_channel') {
        throw new TerminalDeliveryError('bot_not_in_channel');
      }
      throw err;
    }
    if (link && !link.resolvedAt) {
      await this.api
        .updateMessage(
          await this.labeledForChannel(integration, {
            token,
            channel: link.slackChannelId,
            ts: link.slackTs,
            text: outreachCampaignParentMovedText(context.campaignName),
          }),
        )
        .catch(() => undefined);
    }
    if (link) {
      await this.db
        .update(schema.slackNotificationLinks)
        .set({ slackChannelId: posted.channel, slackTs: posted.ts, resolvedAt: null })
        .where(eq(schema.slackNotificationLinks.id, link.id));
    } else {
      await this.db
        .insert(schema.slackNotificationLinks)
        .values({
          orgId: integration.orgId,
          integrationId: integration.id,
          subjectType: 'outreach_campaign',
          subjectId: context.campaignId,
          slackChannelId: posted.channel,
          slackTs: posted.ts,
        })
        .onConflictDoUpdate({
          target: [
            schema.slackNotificationLinks.integrationId,
            schema.slackNotificationLinks.subjectType,
            schema.slackNotificationLinks.subjectId,
          ],
          set: { slackChannelId: posted.channel, slackTs: posted.ts, resolvedAt: null },
        });
    }
    return { slackTs: posted.ts, slackChannelId: posted.channel };
  }

  private async refreshOutreachParent(
    integration: IntegrationRow,
    proposalId: string,
    token: string,
  ): Promise<void> {
    const context = await this.outreachParentContext(proposalId);
    if (!context) return;
    const link = await this.outreachParentLink(integration.id, context.campaignId);
    if (!link) return;
    await this.api.updateMessage(
      await this.labeledForChannel(integration, {
        token,
        channel: link.slackChannelId,
        ts: link.slackTs,
        text: outreachCampaignParentText(
          context.campaignName,
          context.pendingCount,
          reviewListUrl(integration.orgId),
        ),
      }),
    );
    if (context.pendingCount === 0 && !link.resolvedAt) {
      await this.db
        .update(schema.slackNotificationLinks)
        .set({ resolvedAt: new Date() })
        .where(eq(schema.slackNotificationLinks.id, link.id));
    }
  }

  private async cardAlreadySays(
    integrationId: string,
    entryId: string,
    announcementChannelId: string,
  ): Promise<boolean> {
    const [link] = await this.db
      .select({ slackChannelId: schema.slackNotificationLinks.slackChannelId })
      .from(schema.slackNotificationLinks)
      .where(
        and(
          eq(schema.slackNotificationLinks.integrationId, integrationId),
          eq(schema.slackNotificationLinks.subjectType, 'cms_draft_entry'),
          eq(schema.slackNotificationLinks.subjectId, entryId),
        ),
      )
      .limit(1);
    return link?.slackChannelId === announcementChannelId;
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
      .innerJoin(
        schema.cmsCollections,
        eq(schema.cmsCollections.id, schema.cmsEntries.collectionId),
      )
      .where(eq(schema.cmsEntries.translationGroupId, entry.translationGroupId))
      .orderBy(asc(schema.cmsEntries.createdAt));
    if (siblings.length < 2) return null;
    const first = siblings[0]!;
    const derived = deriveEntryTitle(first.collection.fields as FieldDef[], first.entry.data ?? {});
    return {
      groupId: entry.translationGroupId,
      title: derived.title ?? first.entry.slug,
      localeCount: siblings.length,
      pendingLocales: siblings
        .filter((row) => row.entry.status === 'draft')
        .map((row) => row.entry.locale),
    };
  }

  private async cmsGroupParentLink(
    integrationId: string,
    groupId: string,
  ): Promise<typeof schema.slackNotificationLinks.$inferSelect | null> {
    const [link] = await this.db
      .select()
      .from(schema.slackNotificationLinks)
      .where(
        and(
          eq(schema.slackNotificationLinks.integrationId, integrationId),
          eq(schema.slackNotificationLinks.subjectType, 'cms_draft_group'),
          eq(schema.slackNotificationLinks.subjectId, groupId),
        ),
      )
      .limit(1);
    return link ?? null;
  }

  private async ensureCmsGroupParent(
    integration: IntegrationRow,
    route: RouteRow,
    entryId: string,
    token: string,
  ): Promise<{ slackTs: string; slackChannelId: string } | null> {
    const context = await this.cmsGroupContext(entryId);
    if (!context) return null;
    const link = await this.cmsGroupParentLink(integration.id, context.groupId);
    if (link && link.slackChannelId === route.slackChannelId) {
      await this.rehomeCmsGroupCards({
        integration,
        groupId: context.groupId,
        channel: link.slackChannelId,
        threadTs: link.slackTs,
        token,
      });
      return { slackTs: link.slackTs, slackChannelId: link.slackChannelId };
    }

    let posted;
    try {
      posted = await this.api.postMessage(
        await this.labeledForChannel(integration, {
          token,
          channel: route.slackChannelId,
          text: cmsGroupParentText({ ...context, dashboardUrl: reviewListUrl(integration.orgId) }),
        }),
      );
    } catch (err) {
      if (err instanceof SlackApiError && err.apiError === 'not_in_channel') {
        throw new TerminalDeliveryError('bot_not_in_channel');
      }
      throw err;
    }
    await this.db
      .insert(schema.slackNotificationLinks)
      .values({
        orgId: integration.orgId,
        integrationId: integration.id,
        subjectType: 'cms_draft_group',
        subjectId: context.groupId,
        slackChannelId: posted.channel,
        slackTs: posted.ts,
      })
      .onConflictDoUpdate({
        target: [
          schema.slackNotificationLinks.integrationId,
          schema.slackNotificationLinks.subjectType,
          schema.slackNotificationLinks.subjectId,
        ],
        set: { slackChannelId: posted.channel, slackTs: posted.ts, resolvedAt: null },
      });
    await this.rehomeCmsGroupCards({
      integration,
      groupId: context.groupId,
      channel: posted.channel,
      threadTs: posted.ts,
      token,
    });
    return { slackTs: posted.ts, slackChannelId: posted.channel };
  }

  private async rehomeCmsGroupCards(input: {
    integration: IntegrationRow;
    groupId: string;
    channel: string;
    threadTs: string;
    token: string;
  }): Promise<void> {
    const { integration, groupId, channel, threadTs, token } = input;
    const siblings = await this.db
      .select({ id: schema.cmsEntries.id })
      .from(schema.cmsEntries)
      .where(eq(schema.cmsEntries.translationGroupId, groupId));
    if (siblings.length === 0) return;

    const stranded = await this.db
      .select()
      .from(schema.slackNotificationLinks)
      .where(
        and(
          eq(schema.slackNotificationLinks.integrationId, integration.id),
          eq(schema.slackNotificationLinks.subjectType, 'cms_draft_entry'),
          inArray(
            schema.slackNotificationLinks.subjectId,
            siblings.map((row) => row.id),
          ),
          eq(schema.slackNotificationLinks.slackChannelId, channel),
          isNull(schema.slackNotificationLinks.slackThreadTs),
        ),
      )
      .orderBy(asc(schema.slackNotificationLinks.createdAt));

    for (const card of stranded) {
      const subject: ApprovalSubjectRef = { subjectType: 'cms_draft_entry', subjectId: card.subjectId };
      const rendering = await this.renderApproval(integration.orgId, subject, {}, null, null);
      const posted = await this.api.postMessage({
        token,
        channel,
        threadTs,
        text: rendering.text,
        blocks: rendering.blocks,
      });
      await this.db
        .update(schema.slackNotificationLinks)
        .set({ slackChannelId: posted.channel, slackTs: posted.ts, slackThreadTs: threadTs })
        .where(eq(schema.slackNotificationLinks.id, card.id));
      await this.api
        .deleteMessage({ token, channel: card.slackChannelId, ts: card.slackTs })
        .catch(() => undefined);
    }
  }

  private async refreshCmsGroupParent(
    integration: IntegrationRow,
    entryId: string,
    token: string,
  ): Promise<void> {
    const context = await this.cmsGroupContext(entryId);
    if (!context) return;
    const link = await this.cmsGroupParentLink(integration.id, context.groupId);
    if (!link) return;
    await this.api.updateMessage(
      await this.labeledForChannel(integration, {
        token,
        channel: link.slackChannelId,
        ts: link.slackTs,
        text: cmsGroupParentText({ ...context, dashboardUrl: reviewListUrl(integration.orgId) }),
      }),
    );
    const resolved = context.pendingLocales.length === 0;
    if (resolved !== Boolean(link.resolvedAt)) {
      await this.db
        .update(schema.slackNotificationLinks)
        .set({ resolvedAt: resolved ? new Date() : null })
        .where(eq(schema.slackNotificationLinks.id, link.id));
    }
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
    const [draft] = await this.db
      .select({ setId: schema.socialPostDrafts.setId, platform: schema.socialPostDrafts.platform })
      .from(schema.socialPostDrafts)
      .where(eq(schema.socialPostDrafts.id, draftId))
      .limit(1);
    if (!draft) return null;
    const siblings = await this.db
      .select()
      .from(schema.socialPostDrafts)
      .where(eq(schema.socialPostDrafts.setId, draft.setId))
      .orderBy(asc(schema.socialPostDrafts.createdAt));
    if (siblings.length < 2) return null;
    const posted = siblings.find(
      (row) => row.status === 'published' || row.status === 'published_externally',
    );
    return {
      setId: draft.setId,
      platformName: isSocialPlatform(draft.platform)
        ? describePlatform(draft.platform).displayName
        : 'Social',
      variantCount: siblings.length,
      pendingCount: siblings.filter((row) => row.status === 'pending').length,
      angles: siblings.map((row) => row.variantLabel),
      postedVariantLabel: posted?.variantLabel ?? null,
      postedByName: posted
        ? await this.approvals.decidedByName(posted.decidedByActorType, posted.decidedByActorId)
        : null,
    };
  }

  private async socialSetParentLink(
    integrationId: string,
    setId: string,
  ): Promise<typeof schema.slackNotificationLinks.$inferSelect | null> {
    const [link] = await this.db
      .select()
      .from(schema.slackNotificationLinks)
      .where(
        and(
          eq(schema.slackNotificationLinks.integrationId, integrationId),
          eq(schema.slackNotificationLinks.subjectType, 'social_post_set'),
          eq(schema.slackNotificationLinks.subjectId, setId),
        ),
      )
      .limit(1);
    return link ?? null;
  }

  private async ensureSocialSetParent(
    integration: IntegrationRow,
    route: RouteRow,
    draftId: string,
    token: string,
  ): Promise<{ slackTs: string; slackChannelId: string } | null> {
    const context = await this.socialSetContext(draftId);
    if (!context) return null;
    const link = await this.socialSetParentLink(integration.id, context.setId);
    if (link && link.slackChannelId === route.slackChannelId) {
      return { slackTs: link.slackTs, slackChannelId: link.slackChannelId };
    }

    let posted;
    try {
      posted = await this.api.postMessage(
        await this.labeledForChannel(integration, {
          token,
          channel: route.slackChannelId,
          text: socialSetParentText({ ...context, dashboardUrl: reviewListUrl(integration.orgId) }),
        }),
      );
    } catch (err) {
      if (err instanceof SlackApiError && err.apiError === 'not_in_channel') {
        throw new TerminalDeliveryError('bot_not_in_channel');
      }
      throw err;
    }
    await this.db
      .insert(schema.slackNotificationLinks)
      .values({
        orgId: integration.orgId,
        integrationId: integration.id,
        subjectType: 'social_post_set',
        subjectId: context.setId,
        slackChannelId: posted.channel,
        slackTs: posted.ts,
      })
      .onConflictDoUpdate({
        target: [
          schema.slackNotificationLinks.integrationId,
          schema.slackNotificationLinks.subjectType,
          schema.slackNotificationLinks.subjectId,
        ],
        set: { slackChannelId: posted.channel, slackTs: posted.ts, resolvedAt: null },
      });
    return { slackTs: posted.ts, slackChannelId: posted.channel };
  }

  private async refreshSocialSetParent(
    integration: IntegrationRow,
    draftId: string,
    token: string,
  ): Promise<void> {
    const context = await this.socialSetContext(draftId);
    if (!context) return;
    const link = await this.socialSetParentLink(integration.id, context.setId);
    if (!link) return;
    await this.api.updateMessage(
      await this.labeledForChannel(integration, {
        token,
        channel: link.slackChannelId,
        ts: link.slackTs,
        text: socialSetParentText({ ...context, dashboardUrl: reviewListUrl(integration.orgId) }),
      }),
    );
    if (context.pendingCount === 0 && !link.resolvedAt) {
      await this.db
        .update(schema.slackNotificationLinks)
        .set({ resolvedAt: new Date() })
        .where(eq(schema.slackNotificationLinks.id, link.id));
    }
  }

  private async renderApproval(
    orgId: string,
    subject: ApprovalSubjectRef,
    payload: Record<string, unknown>,
    actorId: string | null,
    outcome: ApprovalOutcome | null,
  ): Promise<{ text: string; blocks: SlackBlock[]; resolved: boolean }> {
    const view = await this.approvals.read({ orgId, subject, payload, actorId, outcome });
    if (!view) throw new TerminalDeliveryError('subject_missing');
    const text = approvalCardText(view);
    return {
      text: view.resolution
        ? `${text}\n${approvalResolvedLine(view.resolution.outcome, view.resolution.decidedByName)}`
        : text,
      blocks: approvalBlocks(text, view.value, { approveLabel: view.approveLabel }, view.resolution),
      resolved: view.resolution !== null,
    };
  }

  private async ensureLink(
    integration: IntegrationRow,
    defaultRoute: RouteRow,
    context: ConversationContext,
    token: string,
  ): Promise<LinkRow> {
    const [existing] = await this.db
      .select()
      .from(schema.slackConversationLinks)
      .where(eq(schema.slackConversationLinks.conversationId, context.conversation.id))
      .limit(1);
    if (existing) return existing;

    const state = await this.reader.loadParentState(context);
    let posted;
    try {
      posted = await this.api.postMessage(
        await this.labeledForChannel(integration, {
          token,
          channel: defaultRoute.slackChannelId,
          text: `${threadParentText(context.snapshot)}\n${parentStateLine(state)}`,
          blocks: threadParentBlocks(context.snapshot, state, context.conversation.id),
        }),
      );
    } catch (err) {
      if (err instanceof SlackApiError && err.apiError === 'not_in_channel') {
        throw new TerminalDeliveryError('bot_not_in_channel');
      }
      throw err;
    }
    const [inserted] = await this.db
      .insert(schema.slackConversationLinks)
      .values({
        orgId: integration.orgId,
        integrationId: integration.id,
        conversationId: context.conversation.id,
        slackChannelId: posted.channel,
        slackThreadTs: posted.ts,
      })
      .onConflictDoNothing()
      .returning();
    if (inserted) return inserted;
    const [reread] = await this.db
      .select()
      .from(schema.slackConversationLinks)
      .where(eq(schema.slackConversationLinks.conversationId, context.conversation.id))
      .limit(1);
    if (!reread) throw new Error('slack_conversation_link_vanished');
    return reread;
  }

  private async syncParent(
    integration: IntegrationRow,
    link: LinkRow,
    context: ConversationContext,
    token: string,
  ): Promise<void> {
    const state = await this.reader.loadParentState(context);
    try {
      await this.api.updateMessage(
        await this.labeledForChannel(integration, {
          token,
          channel: link.slackChannelId,
          ts: link.slackThreadTs,
          text: `${threadParentText(context.snapshot)}\n${parentStateLine(state)}`,
          blocks: threadParentBlocks(context.snapshot, state, context.conversation.id),
        }),
      );
    } catch (err) {
      if (!(err instanceof SlackApiError) || err.apiError !== 'message_not_found') throw err;
      await this.retireLink(link);
      throw new TerminalDeliveryError('slack_thread_missing');
    }
  }

  private async labeledForChannel<T extends { channel: string; text: string; blocks?: unknown[] }>(
    integration: IntegrationRow,
    message: T,
  ) {
    return withOrgLabel(message, await sharedChannelOrgName(this.db, integration, message.channel));
  }

  private async updateCard(
    integration: IntegrationRow,
    link: typeof schema.slackNotificationLinks.$inferSelect,
    token: string,
    rendering: { text: string; blocks: SlackBlock[] },
  ): Promise<void> {
    const message = {
      token,
      channel: link.slackChannelId,
      ts: link.slackTs,
      text: rendering.text,
      blocks: rendering.blocks,
    };
    await this.api.updateMessage(
      link.slackThreadTs ? message : await this.labeledForChannel(integration, message),
    );
  }

  private async retireLink(link: LinkRow): Promise<void> {
    await this.db
      .delete(schema.slackConversationLinks)
      .where(eq(schema.slackConversationLinks.id, link.id));
  }

  private async postThreadReply(token: string, link: LinkRow, text: string): Promise<void> {
    await this.api.postMessage({
      token,
      channel: link.slackChannelId,
      threadTs: link.slackThreadTs,
      text,
    });
  }

  private async finish(row: DeliveryRow, error: string | null): Promise<void> {
    await this.db
      .update(schema.slackDeliveries)
      .set({
        attempt: row.attempt + 1,
        deliveredAt: new Date(),
        nextAttemptAt: null,
        error,
      })
      .where(eq(schema.slackDeliveries.id, row.id));
  }

  private async recordFailure(row: DeliveryRow, err: unknown): Promise<void> {
    const nextAttempt = row.attempt + 1;
    const final = nextAttempt >= MAX_ATTEMPTS;
    let backoff = BACKOFF_BASE_MS * 2 ** row.attempt;
    if (err instanceof SlackApiError && err.retryAfterMs) {
      backoff = Math.max(backoff, err.retryAfterMs);
    }
    const jitter = Math.floor(backoff * 0.1 * Math.random());
    await this.db
      .update(schema.slackDeliveries)
      .set({
        attempt: nextAttempt,
        error: describeError(err),
        nextAttemptAt: final ? null : new Date(Date.now() + backoff + jitter),
        deliveredAt: final ? new Date() : null,
      })
      .where(eq(schema.slackDeliveries.id, row.id));
  }
}

export { POLL_INTERVAL_MS as SLACK_POLL_INTERVAL_MS };
