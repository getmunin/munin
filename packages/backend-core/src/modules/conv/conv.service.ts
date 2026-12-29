import { conversationOfContactSql, crmContactOfConversationSql } from '../crm/contact-match.ts';
import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { applyInboundRedaction } from './inbound-redaction.ts';
import { readRedactionPolicy } from './redaction-policy.ts';
import { deleteMessageTranslations, normalizeLanguageTag } from './translation-helpers.ts';
import { schema } from '@getmunin/db';
import { and, asc, desc, eq, gte, ilike, inArray, isNotNull, isNull, lte, ne, notInArray, or, sql, type SQL } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { getCurrentContext, sameAfterNormalizing, WebhookDispatcher } from '@getmunin/core';
import {
  isVerificationExpired,
  parseMessageComponents,
  VERIFICATION_FINISHED_KIND,
  type MessageComponent,
} from '@getmunin/types';
import { CuratorJobsService } from '../curator/curator-jobs.service.ts';
import { buildSetTopicAndTitleJob } from './set-topic-job.ts';
import { openDraftSlots, parseDraftMarkup } from './draft-markup.ts';
import { raiseAttentionWhenAgentIsOff } from './unanswerable-handover.ts';
import { APPROVED_OUTREACH_PROPOSAL_KEY } from './human-review.ts';
import { markConversationEngaged } from './conversation-engagement.ts';
import { effectiveAgentModeSql, topicUneditedPctSql } from './topic-auto-gate.ts';
import { buildDeltaCurationPrompt, buildGapCurationPrompt } from './curation-job.ts';
import { applyTenancyGUCs } from '../../common/tenancy/tenancy.interceptor.ts';
import { claimIsActive, ConversationClaimsService, REPLY_CLAIM_TTL_MS } from './conv.claims.service.ts';
import { ConvAttachmentsService } from './attachments/conv-attachments.service.ts';
import type {
  HydratedMessageAttachment,
  MessageAttachmentGateway,
} from './attachments/conv-attachments.types.ts';
import { countSignatureHints, isTrailingSignatureSplit } from './email/reply-history.ts';
import { disableUnsubscribeLinks, summarizeSentEmail, type SentEmailSummary } from './email/sent-email.ts';
import { readPendingSetup } from './channels/channel-admin.ts';
import { publicChannelConfig } from './channels/public-config.ts';
import { AlertsService } from '../system-alerts/system-alerts.service.ts';
import { toIsoString } from '../../common/iso.ts';
import {
  assertPriorTargetsInOrg,
  newImportResult,
  resolveId,
} from '../../common/transfer/transfer.helpers.ts';
import type { IdMap, ImportResult } from '../../common/transfer/transfer.types.ts';

export const TEST_CONVERSATION_FLAG = 'setupTest';
export const TEST_CONVERSATION_SUBJECT = 'Test message';
export const TEST_CONVERSATION_BODY = 'Just checking the channel is wired up correctly.';

export class ConvInvalidError extends Error {
  readonly code = 'conv_invalid';
  constructor(message: string) {
    super(`conv_invalid: ${message}`);
  }
}

export class HandoverActiveError extends Error {
  readonly code = 'handover_active';
  constructor(public readonly conversationId: string) {
    super(`handover_active: a human has taken over conversation ${conversationId}`);
  }
}

export class AgentSendNotAutoError extends Error {
  readonly code = 'agent_send_not_auto';
  constructor(public readonly conversationId: string) {
    super(
      `agent_send_not_auto: conversation ${conversationId} resolves to draft_only, so an agent reply must be parked for review instead of sent`,
    );
  }
}

export class AgentReplyRaceError extends Error {
  readonly code = 'agent_reply_race';
  constructor(
    public readonly conversationId: string,
    public readonly conflictMessageId: string,
  ) {
    super(
      `agent_reply_race: another agent reply (${conflictMessageId}) was posted to conversation ${conversationId} since the caller's sinceMessageId; skipping duplicate`,
    );
  }
}

export class GreetSupersededError extends Error {
  readonly code = 'greet_superseded';
  constructor(public readonly conversationId: string) {
    super(
      `greet_superseded: conversation ${conversationId} already has a greeting, a message from the end user or a voice call, so the opening greeting is no longer posted`,
    );
  }
}

export const CHANNEL_TYPES = ['email', 'voice', 'chat', 'sms'] as const;
export const STATUSES = ['open', 'snoozed', 'closed', 'spam'] as const;

export const SUPPRESSED_REASONS = [
  'auto_reply',
  'bounce',
  'no_reply_address',
  'spam_sender',
  'no_content',
] as const;
export type SuppressedReason = (typeof SUPPRESSED_REASONS)[number];

export const SUPPRESSED_REASON_FILTERS = [...SUPPRESSED_REASONS, 'any', 'none'] as const;
export type SuppressedReasonFilter = (typeof SUPPRESSED_REASON_FILTERS)[number];
export const AGENT_MODES = ['auto', 'draft_only', 'off'] as const;
export const HANDOVER_FILTERS = ['active', 'resolved', 'never'] as const;
export type HandoverFilter = (typeof HANDOVER_FILTERS)[number];

const DELIVERABLE_CHANNEL_TYPES: readonly string[] = ['email', 'sms'];

const DELIVERY_SEVERITY_SQL = sql`CASE ${schema.convMessageDeliveries.status}
  WHEN 'dead' THEN 0
  WHEN 'failed' THEN 1
  WHEN 'queued' THEN 2
  WHEN 'sent' THEN 3
  ELSE 4 END`;
export type ChannelType = (typeof CHANNEL_TYPES)[number];
export type ConversationStatus = (typeof STATUSES)[number];
export type AgentMode = (typeof AGENT_MODES)[number];

const AWAITING_REPLY_LOOKBACK_MINUTES = 60;
const AUTO_CLOSE_THRESHOLD_DAYS = 2;
const UNENGAGED_IDLE_HOURS = 24;

export interface ChannelDto {
  id: string;
  type: ChannelType;
  vendor: string;
  name: string;
  active: boolean;
  config: Record<string, unknown>;
  defaultAgentMode: AgentMode;
  needsCredentials: boolean;
  createdAt: string;
}

export interface TopicDto {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  color: string | null;
}

export const DELIVERY_STATUSES = ['queued', 'sent', 'failed', 'dead'] as const;
export type DeliveryStatus = (typeof DELIVERY_STATUSES)[number];

export interface ApprovedDraftStamp {
  draftMessageId: string;
  draftBody: string;
  edited: boolean;
  retrievedDocumentIds: string[];
  note?: string;
}

export interface MessageDto {
  id: string;
  conversationId: string;
  authorType: 'user' | 'agent' | 'end_user' | 'system';
  authorId: string;
  authorName: string | null;
  body: string;
  internal: boolean;
  inReplyToId: string | null;
  attachments: HydratedMessageAttachment[];
  metadata: Record<string, unknown>;
  createdAt: string;
  seenAt: string | null;
  firstOpenedAt: string | null;
  lastOpenedAt: string | null;
  openCount: number | null;
  deliveryStatus: DeliveryStatus | null;
  deliveryError: string | null;
  deliveryAttempts: number | null;
  deliveryNextAttemptAt: string | null;
  sentEmail: SentEmailSummary | null;
}

export interface EmailOpenStatsChannel {
  channelId: string;
  channelName: string;
  trackOpens: boolean;
  sent: number;
  opened: number;
  totalOpens: number;
  openRate: number | null;
}

export interface EmailOpenStats {
  since: string;
  sinceDays: number;
  channels: EmailOpenStatsChannel[];
  totals: Omit<EmailOpenStatsChannel, 'channelId' | 'channelName' | 'trackOpens'>;
}

export interface ConversationSummary {
  id: string;
  displayId: number;
  status: ConversationStatus;
  channelId: string;
  channelType?: string;
  endUserId: string | null;
  contactId: string | null;
  topicId: string | null;
  assigneeUserId: string | null;
  subject: string | null;
  suppressedReason: SuppressedReason | null;
  lastMessageAt: string | null;
  lastInboundPreview?: string | null;
  needsHumanAttention: boolean;
  needsHumanAttentionAt: string | null;
  handoverResolvedAt: string | null;
  agentMode: AgentMode;
  outreachCampaignId: string | null;
  customerLanguage: string | null;
  voiceActive: boolean;
  isTest: boolean;
  updatedAt: string;
  createdAt: string;
}

export interface ConversationQueueCounts {
  needsYou: number;
  inProgress: number;
  total: number;
}

export interface ConversationQueueItem extends ConversationSummary {
  channelType: string;
  customerName: string | null;
  customerEmail: string | null;
  customerPhone: string | null;
  topicName: string | null;
  topicSlug: string | null;
  topicAgentMode: AgentMode | null;
  claim: { holderId: string; holderName: string | null; expiresAt: string | null } | null;
  hasPendingDraft: boolean;
  endUserSpokeLast: boolean;
  agentWorking: boolean;
  translatedSubject?: string | null;
}

export interface ConversationDetail extends ConversationSummary {
  messages: MessageDto[];
  channelName: string | null;
  assistantName: string | null;
  endUserLocale: string | null;
  contactEmail: string | null;
  contactName: string | null;
  contactPhone: string | null;
  crmContactId: string | null;
}

export interface ConvChannelExport {
  id: string;
  type: ChannelType;
  vendor: string;
  name: string;
  active: boolean;
}

export interface ConvConversationExport {
  id: string;
  channelId: string;
  subject: string | null;
  status: ConversationStatus;
  topicSlug: string | null;
  agentMode: AgentMode;
}

export interface ConvMessageExport {
  id: string;
  conversationId: string;
  authorType: 'user' | 'agent' | 'end_user' | 'system';
  authorId: string;
  body: string;
  internal: boolean;
  inReplyToId: string | null;
}

export interface ConvExportData {
  channels: ConvChannelExport[];
  conversations: ConvConversationExport[];
  messages: ConvMessageExport[];
}

@Injectable()
export class ConvService {
  private readonly logger = new Logger(ConvService.name);

  constructor(
    @Inject(WebhookDispatcher) private readonly webhooks: WebhookDispatcher,
    @Inject(ConversationClaimsService) private readonly claims: ConversationClaimsService,
    @Inject(CuratorJobsService) private readonly curatorJobs: CuratorJobsService,
    @Inject(AlertsService) private readonly alerts: AlertsService,
    @Inject(ConvAttachmentsService) private readonly attachments: MessageAttachmentGateway,
  ) {}


  async listChannels(): Promise<ChannelDto[]> {
    const ctx = getCurrentContext();
    const rows = await ctx.db
      .select()
      .from(schema.convChannels)
      .where(isNull(schema.convChannels.archivedAt))
      .orderBy(asc(schema.convChannels.name));
    return rows.map(toChannelDto);
  }

  async archiveChannel(channelId: string): Promise<void> {
    const ctx = getCurrentContext();
    const [row] = await ctx.db
      .update(schema.convChannels)
      .set({ archivedAt: new Date(), active: false })
      .where(
        and(
          eq(schema.convChannels.id, channelId),
          isNull(schema.convChannels.archivedAt),
        ),
      )
      .returning({ id: schema.convChannels.id });
    if (!row) {
      throw new NotFoundException(`channel ${channelId} not found or already archived`);
    }
    await ctx.db
      .update(schema.apiKeys)
      .set({ revokedAt: new Date() })
      .where(
        and(
          eq(schema.apiKeys.channelId, channelId),
          isNull(schema.apiKeys.revokedAt),
        ),
      );
    await this.alerts.resolveAlert({ source: 'channel_inbound', subjectId: channelId });
  }

  async setChannelActive(channelId: string, active: boolean): Promise<ChannelDto> {
    const ctx = getCurrentContext();
    const [row] = await ctx.db
      .update(schema.convChannels)
      .set({ active, updatedAt: new Date() })
      .where(
        and(
          eq(schema.convChannels.id, channelId),
          isNull(schema.convChannels.archivedAt),
        ),
      )
      .returning();
    if (!row) {
      throw new NotFoundException(`channel ${channelId} not found or archived`);
    }
    if (active) {
      await this.alerts.resolveAlert({ source: 'channel_inbound', subjectId: channelId });
    }
    return toChannelDto(row);
  }

  async firstActiveChannel(typeHint?: ChannelType): Promise<ChannelDto | null> {
    const ctx = getCurrentContext();
    const filters: SQL[] = [eq(schema.convChannels.active, true)];
    if (typeHint) filters.push(eq(schema.convChannels.type, typeHint));
    const rows = await ctx.db
      .select()
      .from(schema.convChannels)
      .where(and(...filters))
      .orderBy(asc(schema.convChannels.createdAt))
      .limit(1);
    return rows[0] ? toChannelDto(rows[0]) : null;
  }


  async listTopics(): Promise<TopicDto[]> {
    const ctx = getCurrentContext();
    const rows = await ctx.db
      .select()
      .from(schema.convTopics)
      .orderBy(asc(schema.convTopics.name));
    return rows.map(toTopicDto);
  }

  async createTopic(input: {
    name: string;
    slug: string;
    description?: string | null;
    color?: string;
  }): Promise<TopicDto> {
    const ctx = getCurrentContext();
    const actor = ctx.actor!;
    if (!isValidSlug(input.slug)) {
      throw new ConvInvalidError('slug must be lowercase letters, digits and hyphens (1-64 chars)');
    }
    const existing = await ctx.db
      .select({ id: schema.convTopics.id })
      .from(schema.convTopics)
      .where(and(eq(schema.convTopics.orgId, actor.orgId), eq(schema.convTopics.slug, input.slug)))
      .limit(1);
    if (existing[0]) {
      throw new ConflictException(`conv_topic_slug_conflict: ${input.slug}`);
    }
    const [row] = await ctx.db
      .insert(schema.convTopics)
      .values({
        orgId: actor.orgId,
        name: input.name,
        slug: input.slug,
        description: normalizeTopicDescription(input.description),
        color: input.color ?? null,
      })
      .returning();
    return toTopicDto(row!);
  }

  async updateTopic(input: {
    topicId: string;
    name?: string;
    description?: string | null;
    color?: string | null;
  }): Promise<TopicDto> {
    const ctx = getCurrentContext();
    const patch: Partial<typeof schema.convTopics.$inferInsert> = {};
    if (input.name !== undefined) {
      const name = input.name.trim();
      if (name.length === 0) throw new ConvInvalidError('name must not be empty');
      patch.name = name;
    }
    if (input.description !== undefined) {
      patch.description = normalizeTopicDescription(input.description);
    }
    if (input.color !== undefined) patch.color = input.color;
    if (Object.keys(patch).length === 0) {
      throw new ConvInvalidError('pass at least one of name, description or color');
    }
    const [row] = await ctx.db
      .update(schema.convTopics)
      .set({ ...patch, updatedAt: new Date() })
      .where(eq(schema.convTopics.id, input.topicId))
      .returning();
    if (!row) throw new NotFoundException(`conv_topic_not_found: ${input.topicId}`);
    return toTopicDto(row);
  }

  private async effectiveAgentModeOf(conversationId: string): Promise<AgentMode | null> {
    const ctx = getCurrentContext();
    const rows = await ctx.db
      .select({ mode: effectiveAgentModeSql })
      .from(schema.convConversations)
      .leftJoin(schema.convTopics, eq(schema.convTopics.id, schema.convConversations.topicId))
      .where(eq(schema.convConversations.id, conversationId))
      .limit(1);
    const mode = rows[0]?.mode;
    return AGENT_MODES.includes(mode as AgentMode) ? (mode as AgentMode) : null;
  }

  async setTopic(input: {
    conversationId: string;
    topicId: string | null;
  }): Promise<ConversationSummary> {
    const ctx = getCurrentContext();
    const actor = ctx.actor!;
    let topicName: string | null = null;
    let topicSlug: string | null = null;
    if (input.topicId !== null) {
      const topicRows = await ctx.db
        .select({ id: schema.convTopics.id, name: schema.convTopics.name, slug: schema.convTopics.slug })
        .from(schema.convTopics)
        .where(
          and(
            eq(schema.convTopics.id, input.topicId),
            eq(schema.convTopics.orgId, actor.orgId),
          ),
        )
        .limit(1);
      if (!topicRows[0]) {
        throw new NotFoundException(`conv_topic_not_found: ${input.topicId}`);
      }
      topicName = topicRows[0].name;
      topicSlug = topicRows[0].slug;
    }
    const modeBefore = await this.effectiveAgentModeOf(input.conversationId);
    const [updated] = await ctx.db
      .update(schema.convConversations)
      .set({ topicId: input.topicId, updatedAt: new Date() })
      .where(eq(schema.convConversations.id, input.conversationId))
      .returning();
    if (!updated) {
      throw new NotFoundException(`conv_not_found: conversation ${input.conversationId}`);
    }
    if (input.topicId !== null) {
      await this.webhooks.emit({
        type: 'conversation.topic_set',
        payload: {
          conversationId: input.conversationId,
          topicId: input.topicId,
          topicSlug,
          endUserId: updated.endUserId,
        },
      });
    }
    const modeAfter = await this.effectiveAgentModeOf(input.conversationId);
    if (modeAfter && modeAfter !== modeBefore) {
      const scope = topicName ? `Topic set to ${topicName}.` : 'Topic cleared.';
      const consequence =
        modeAfter === 'draft_only'
          ? 'Replies now need review before sending.'
          : modeAfter === 'auto'
            ? 'Replies now send automatically.'
            : 'The agent will not reply on this conversation.';
      await ctx.db.insert(schema.convMessages).values({
        orgId: actor.orgId,
        conversationId: input.conversationId,
        authorType: 'system',
        authorId: 'topic-automation',
        body: `${scope} ${consequence}`,
        internal: true,
        metadata: {
          kind: 'automation_mode_changed',
          topicId: input.topicId,
          from: modeBefore,
          to: modeAfter,
        },
      });
    }
    return toConversationSummary(updated);
  }

  async setSubject(input: {
    conversationId: string;
    subject: string | null;
    overwrite?: boolean;
  }): Promise<ConversationSummary> {
    const ctx = getCurrentContext();
    if (input.subject !== null && input.overwrite !== true) {
      const [current] = await ctx.db
        .select({ subject: schema.convConversations.subject })
        .from(schema.convConversations)
        .where(eq(schema.convConversations.id, input.conversationId))
        .limit(1);
      const existing = current?.subject?.trim() ?? '';
      if (existing.length > 0 && existing !== input.subject.trim()) {
        throw new ConflictException(
          `conv_subject_exists: conversation ${input.conversationId} already has a subject; ` +
            `pass overwrite: true to replace it`,
        );
      }
    }
    const [updated] = await ctx.db
      .update(schema.convConversations)
      .set({ subject: input.subject, updatedAt: new Date() })
      .where(eq(schema.convConversations.id, input.conversationId))
      .returning();
    if (!updated) {
      throw new NotFoundException(`conv_not_found: conversation ${input.conversationId}`);
    }
    await this.webhooks.emit({
      type: 'conversation.subject_changed',
      payload: { conversationId: input.conversationId, subject: input.subject },
    });
    return toConversationSummary(updated);
  }


  async listConversationsByIds(
    ids: string[],
    options: {
      excludeStatuses?: readonly ConversationStatus[];
      needsHumanAttention?: boolean;
    } = {},
  ): Promise<ConversationSummary[]> {
    if (ids.length === 0) return [];
    const ctx = getCurrentContext();
    const filters: SQL[] = [inArray(schema.convConversations.id, ids)];
    if (options.excludeStatuses && options.excludeStatuses.length > 0) {
      filters.push(notInArray(schema.convConversations.status, [...options.excludeStatuses]));
    }
    if (options.needsHumanAttention !== undefined) {
      filters.push(
        eq(schema.convConversations.needsHumanAttention, options.needsHumanAttention),
      );
    }
    const rows = await ctx.db
      .select()
      .from(schema.convConversations)
      .where(and(...filters));
    return rows.map((r) => toConversationSummary(r));
  }

  async listConversations(input: {
    status?: ConversationStatus;
    excludeStatuses?: readonly ConversationStatus[];
    assigneeUserId?: string;
    topicId?: string;
    endUserId?: string;
    crmContactId?: string;
    needsHumanAttention?: boolean;
    handover?: HandoverFilter;
    suppressedReason?: SuppressedReasonFilter;
    channelType?: string;
    since?: string;
    search?: string;
    limit?: number;
  }): Promise<ConversationSummary[]> {
    const page = await this.listConversationsPage({ ...input });
    return page.items;
  }

  async countConversations(input: {
    status?: ConversationStatus;
    excludeStatuses?: readonly ConversationStatus[];
    assigneeUserId?: string;
    topicId?: string;
    endUserId?: string;
    crmContactId?: string;
    needsHumanAttention?: boolean;
    handover?: HandoverFilter;
    suppressedReason?: SuppressedReasonFilter;
    channelType?: string;
    since?: string;
    search?: string;
  }): Promise<number> {
    const ctx = getCurrentContext();
    const filters = this.buildConversationListFilters({ ...input });
    const [row] = await ctx.db
      .select({ count: sql<number>`count(*)::int` })
      .from(schema.convConversations)
      .where(and(...filters));
    return row?.count ?? 0;
  }

  private buildConversationListFilters(input: {
    status?: ConversationStatus;
    excludeStatuses?: readonly ConversationStatus[];
    assigneeUserId?: string;
    topicId?: string;
    endUserId?: string;
    crmContactId?: string;
    needsHumanAttention?: boolean;
    handover?: HandoverFilter;
    suppressedReason?: SuppressedReasonFilter;
    channelType?: string;
    since?: string;
    search?: string;
    cursor?: { lastMessageAt: string | null; id: string; needsHumanAttention?: boolean };
  }): SQL[] {
    const filters: SQL[] = [eq(schema.convConversations.unengaged, false)];
    if (input.status) filters.push(eq(schema.convConversations.status, input.status));
    if (input.excludeStatuses && input.excludeStatuses.length > 0) {
      filters.push(notInArray(schema.convConversations.status, [...input.excludeStatuses]));
    }
    if (input.assigneeUserId) filters.push(eq(schema.convConversations.assigneeUserId, input.assigneeUserId));
    if (input.topicId) filters.push(eq(schema.convConversations.topicId, input.topicId));
    if (input.suppressedReason === 'any') {
      filters.push(isNotNull(schema.convConversations.suppressedReason));
    } else if (input.suppressedReason === 'none') {
      filters.push(isNull(schema.convConversations.suppressedReason));
    } else if (input.suppressedReason) {
      filters.push(eq(schema.convConversations.suppressedReason, input.suppressedReason));
    }
    if (input.channelType) {
      filters.push(
        sql`${schema.convConversations.channelId} IN (
          SELECT id FROM conv_channels WHERE type = ${input.channelType}
        )`,
      );
    }
    if (input.endUserId) filters.push(eq(schema.convConversations.endUserId, input.endUserId));
    if (input.crmContactId) filters.push(conversationOfContactSql(input.crmContactId));
    if (input.needsHumanAttention !== undefined) {
      filters.push(eq(schema.convConversations.needsHumanAttention, input.needsHumanAttention));
    }
    if (input.handover === 'active') {
      filters.push(eq(schema.convConversations.needsHumanAttention, true));
    } else if (input.handover === 'resolved') {
      filters.push(isNotNull(schema.convConversations.handoverResolvedAt));
    } else if (input.handover === 'never') {
      filters.push(eq(schema.convConversations.needsHumanAttention, false));
      filters.push(isNull(schema.convConversations.handoverResolvedAt));
    }
    if (input.since) {
      const since = new Date(input.since);
      if (Number.isNaN(since.getTime())) {
        throw new ConvInvalidError(`since must be an ISO 8601 timestamp, got "${input.since}"`);
      }
      filters.push(gte(schema.convConversations.lastMessageAt, since));
    }
    const search = input.search?.trim();
    if (search) {
      const pattern = `%${escapeLikePattern(search)}%`;
      const displayId = /^#?\d{1,9}$/.test(search) ? Number(search.replace('#', '')) : null;
      const matches: SQL[] = [
        sql`${schema.convConversations.subject} ILIKE ${pattern}`,
        sql`EXISTS (
          SELECT 1 FROM conv_contacts c
          WHERE c.id = ${schema.convConversations.contactId}
            AND (c.name ILIKE ${pattern} OR c.email ILIKE ${pattern} OR c.phone ILIKE ${pattern})
        )`,
        sql`EXISTS (
          SELECT 1 FROM end_users u
          WHERE u.id = ${schema.convConversations.endUserId}
            AND (u.name ILIKE ${pattern} OR u.email ILIKE ${pattern} OR u.phone ILIKE ${pattern})
        )`,
        sql`EXISTS (
          SELECT 1 FROM conv_topics t
          WHERE t.id = ${schema.convConversations.topicId} AND t.name ILIKE ${pattern}
        )`,
        sql`EXISTS (
          SELECT 1 FROM conv_messages m
          WHERE m.conversation_id = ${schema.convConversations.id}
            AND m.internal = false
            AND m.body ILIKE ${pattern}
        )`,
      ];
      if (displayId !== null) {
        matches.push(sql`${schema.convConversations.displayId} = ${displayId}`);
      }
      filters.push(sql`(${sql.join(matches, sql` OR `)})`);
    }
    if (input.cursor) {
      const { lastMessageAt, id, needsHumanAttention } = input.cursor;
      const activityTail =
        lastMessageAt === null
          ? sql`((${schema.convConversations.lastMessageAt} IS NULL AND ${schema.convConversations.id} < ${id}) OR ${schema.convConversations.lastMessageAt} IS NOT NULL)`
          : sql`(${schema.convConversations.lastMessageAt} IS NOT NULL AND (${schema.convConversations.lastMessageAt}, ${schema.convConversations.id}) < (${new Date(lastMessageAt).toISOString()}::timestamptz, ${id}))`;
      if (needsHumanAttention === undefined) {
        filters.push(activityTail);
      } else {
        filters.push(
          sql`(${schema.convConversations.needsHumanAttention} < ${needsHumanAttention} OR (${schema.convConversations.needsHumanAttention} = ${needsHumanAttention} AND ${activityTail}))`,
        );
      }
    }
    return filters;
  }

  private lastInboundPreviewSql() {
    return sql<string | null>`(
          SELECT body FROM conv_messages
          WHERE conversation_id = "conv_conversations"."id"
            AND author_type = 'end_user'
            AND internal = false
            AND body <> ''
          ORDER BY created_at DESC
          LIMIT 1
        )`;
  }

  private endUserSpokeLastSql() {
    return sql<boolean>`COALESCE((
          SELECT author_type = 'end_user' FROM conv_messages
          WHERE conversation_id = "conv_conversations"."id"
            AND internal = false
            AND body <> ''
          ORDER BY created_at DESC
          LIMIT 1
        ), false)`;
  }

  async listConversationsPage(input: {
    status?: ConversationStatus;
    excludeStatuses?: readonly ConversationStatus[];
    assigneeUserId?: string;
    topicId?: string;
    endUserId?: string;
    crmContactId?: string;
    needsHumanAttention?: boolean;
    handover?: HandoverFilter;
    suppressedReason?: SuppressedReasonFilter;
    channelType?: string;
    since?: string;
    search?: string;
    limit?: number;
    cursor?: { lastMessageAt: string | null; id: string; needsHumanAttention?: boolean };
  }): Promise<{
    items: ConversationSummary[];
    nextCursor: { lastMessageAt: string | null; id: string; needsHumanAttention: boolean } | null;
  }> {
    const ctx = getCurrentContext();
    const limit = clampLimit(input.limit, 50, 200);
    const filters = this.buildConversationListFilters(input);

    const rows = await ctx.db
      .select({
        conv: schema.convConversations,
        lastInboundPreview: this.lastInboundPreviewSql(),
      })
      .from(schema.convConversations)
      .where(and(...filters))
      .orderBy(
        desc(schema.convConversations.needsHumanAttention),
        desc(schema.convConversations.lastMessageAt),
        desc(schema.convConversations.id),
      )
      .limit(limit + 1);

    const items = rows
      .slice(0, limit)
      .map((row) => toConversationSummary(row.conv, undefined, row.lastInboundPreview));
    const last = items[items.length - 1];
    const nextCursor =
      rows.length > limit && last
        ? {
            lastMessageAt: last.lastMessageAt,
            id: last.id,
            needsHumanAttention: last.needsHumanAttention,
          }
        : null;
    return { items, nextCursor };
  }

  async listConversationQueuePage(input: {
    status?: ConversationStatus;
    excludeStatuses?: readonly ConversationStatus[];
    assigneeUserId?: string;
    topicId?: string;
    endUserId?: string;
    crmContactId?: string;
    needsHumanAttention?: boolean;
    handover?: HandoverFilter;
    suppressedReason?: SuppressedReasonFilter;
    channelType?: string;
    since?: string;
    search?: string;
    limit?: number;
    cursor?: { lastMessageAt: string | null; id: string; needsHumanAttention?: boolean };
    translateTo?: string;
  }): Promise<{ items: ConversationQueueItem[]; nextCursor: { lastMessageAt: string | null; id: string } | null }> {
    const ctx = getCurrentContext();
    const limit = clampLimit(input.limit, 50, 200);
    const translateTo = input.translateTo ? normalizeLanguageTag(input.translateTo) : null;
    const filters = this.buildConversationListFilters({
      ...input,
      cursor: input.cursor
        ? { lastMessageAt: input.cursor.lastMessageAt, id: input.cursor.id }
        : undefined,
    });

    const rows = await ctx.db
      .select({
        conv: schema.convConversations,
        lastInboundPreview: this.lastInboundPreviewSql(),
        endUserSpokeLast: this.endUserSpokeLastSql(),
        channelType: schema.convChannels.type,
        contactName: schema.convContacts.name,
        contactEmail: schema.convContacts.email,
        contactPhone: schema.convContacts.phone,
        endUserName: schema.endUsers.name,
        endUserEmail: schema.endUsers.email,
        endUserPhone: schema.endUsers.phone,
        topicName: schema.convTopics.name,
        topicSlug: schema.convTopics.slug,
        topicAgentMode: schema.convTopics.agentMode,
        effectiveAgentMode: effectiveAgentModeSql,
        agentWorking: sql<boolean>`(
          ${schema.convConversations.runnerHolder} IS NOT NULL
          AND ${schema.convConversations.runnerLeaseExpiresAt} IS NOT NULL
          AND ${schema.convConversations.runnerLeaseExpiresAt} > now()
        )`,
      })
      .from(schema.convConversations)
      .innerJoin(schema.convChannels, eq(schema.convChannels.id, schema.convConversations.channelId))
      .leftJoin(schema.convContacts, eq(schema.convContacts.id, schema.convConversations.contactId))
      .leftJoin(schema.endUsers, eq(schema.endUsers.id, schema.convConversations.endUserId))
      .leftJoin(schema.convTopics, eq(schema.convTopics.id, schema.convConversations.topicId))
      .where(and(...filters))
      .orderBy(
        desc(schema.convConversations.lastMessageAt),
        desc(schema.convConversations.id),
      )
      .limit(limit + 1);

    const page = rows.slice(0, limit);
    const pageIds = page.map((r) => r.conv.id);

    const claimByConversation = new Map<
      string,
      { holderId: string; holderName: string | null; expiresAt: string | null }
    >();
    const statsByConversation = new Map<string, { pendingDrafts: number }>();
    const translatedSubjects = new Map<string, string>();
    if (pageIds.length > 0 && translateTo) {
      const subjectRows = await ctx.db
        .select({
          conversationId: schema.convSubjectTranslations.conversationId,
          body: schema.convSubjectTranslations.body,
        })
        .from(schema.convSubjectTranslations)
        .innerJoin(
          schema.convConversations,
          and(
            eq(schema.convConversations.id, schema.convSubjectTranslations.conversationId),
            eq(schema.convConversations.subject, schema.convSubjectTranslations.sourceSubject),
          ),
        )
        .where(
          and(
            inArray(schema.convSubjectTranslations.conversationId, pageIds),
            eq(schema.convSubjectTranslations.targetLanguage, translateTo),
          ),
        );
      for (const row of subjectRows) translatedSubjects.set(row.conversationId, row.body);
    }
    if (pageIds.length > 0) {
      const claimRows = await ctx.db
        .select({
          entityId: schema.claims.entityId,
          userId: schema.claims.userId,
          holderName: schema.users.name,
          expiresAt: schema.claims.expiresAt,
          createdAt: schema.claims.createdAt,
        })
        .from(schema.claims)
        .leftJoin(schema.users, eq(schema.users.id, schema.claims.userId))
        .where(
          and(
            eq(schema.claims.entityType, 'conversation'),
            inArray(schema.claims.entityId, pageIds),
            claimIsActive(),
          ),
        )
        .orderBy(desc(schema.claims.createdAt));
      for (const row of claimRows) {
        if (!row.userId || claimByConversation.has(row.entityId)) continue;
        claimByConversation.set(row.entityId, {
          holderId: row.userId,
          holderName: row.holderName,
          expiresAt: row.expiresAt?.toISOString() ?? null,
        });
      }

      const statRows = await ctx.db
        .select({
          conversationId: schema.convMessages.conversationId,
          pendingDrafts: sql<number>`COUNT(*) FILTER (
            WHERE ${schema.convMessages.metadata} ->> 'kind' = 'draft_reply'
          )::int`,
        })
        .from(schema.convMessages)
        .where(
          and(
            inArray(schema.convMessages.conversationId, pageIds),
            eq(schema.convMessages.internal, true),
          ),
        )
        .groupBy(schema.convMessages.conversationId);
      for (const row of statRows) {
        statsByConversation.set(row.conversationId, { pendingDrafts: row.pendingDrafts });
      }
    }

    const items = page.map((row): ConversationQueueItem => {
      const stats = statsByConversation.get(row.conv.id);
      const summary = toConversationSummary(row.conv, row.channelType, row.lastInboundPreview);
      return {
        ...summary,
        agentMode: (row.effectiveAgentMode as AgentMode | null) ?? summary.agentMode,
        channelType: row.channelType,
        customerName: row.contactName ?? row.endUserName ?? null,
        customerEmail: row.contactEmail ?? row.endUserEmail ?? null,
        customerPhone: row.contactPhone ?? row.endUserPhone ?? null,
        topicName: row.topicName,
        topicSlug: row.topicSlug,
        topicAgentMode: (row.topicAgentMode as AgentMode | null) ?? null,
        claim: claimByConversation.get(row.conv.id) ?? null,
        hasPendingDraft: (stats?.pendingDrafts ?? 0) > 0,
        endUserSpokeLast: row.endUserSpokeLast,
        agentWorking: row.agentWorking === true,
        ...(translateTo ? { translatedSubject: translatedSubjects.get(row.conv.id) ?? null } : {}),
      };
    });
    const last = items[items.length - 1];
    const nextCursor =
      rows.length > limit && last ? { lastMessageAt: last.lastMessageAt, id: last.id } : null;
    return { items, nextCursor };
  }

  async countConversationQueueSections(input?: {
    assigneeUserId?: string;
    topicId?: string;
  }): Promise<ConversationQueueCounts> {
    const ctx = getCurrentContext();
    const actor = ctx.actor;
    const viewerUserId = actor
      ? actor.type === 'user'
        ? actor.id
        : (actor.userId ?? null)
      : null;
    const filters = this.buildConversationListFilters({ status: 'open', ...input });
    const claimHolder = sql`(
          SELECT ${schema.claims.userId} FROM ${schema.claims}
          WHERE ${schema.claims.entityType} = 'conversation'
            AND ${schema.claims.entityId} = ${schema.convConversations.id}
            AND ${schema.claims.userId} IS NOT NULL
            AND ${claimIsActive()}
          ORDER BY ${schema.claims.createdAt} DESC
          LIMIT 1
        )`;
    const claimedByViewer = viewerUserId ? sql`${claimHolder} = ${viewerUserId}` : sql`false`;
    const [row] = await ctx.db
      .select({
        total: sql<number>`count(*)::int`,
        needsYou: sql<number>`count(*) FILTER (
          WHERE ${claimedByViewer}
             OR (${schema.convConversations.needsHumanAttention} AND ${claimHolder} IS NULL)
        )::int`,
      })
      .from(schema.convConversations)
      .where(and(...filters));
    const total = row?.total ?? 0;
    const needsYou = row?.needsYou ?? 0;
    return { needsYou, inProgress: total - needsYou, total };
  }

  async listConversationsAwaitingAgentReply(input?: {
    limit?: number;
    lookbackMinutes?: number;
  }): Promise<Array<{ id: string }>> {
    const ctx = getCurrentContext();
    const limit = clampLimit(input?.limit, 50, 200);
    const lookbackMinutes = input?.lookbackMinutes ?? AWAITING_REPLY_LOOKBACK_MINUTES;
    return ctx.db
      .select({ id: schema.convConversations.id })
      .from(schema.convConversations)
      .innerJoin(
        schema.convChannels,
        eq(schema.convChannels.id, schema.convConversations.channelId),
      )
      .where(
        and(
          eq(schema.convConversations.status, 'open'),
          eq(schema.convConversations.agentMode, 'auto'),
          isNull(schema.convConversations.assigneeUserId),
          isNotNull(schema.convConversations.endUserId),
          sql`${schema.convChannels.type} <> 'voice'`,
          sql`${schema.convConversations.lastMessageAt} > now() - make_interval(mins => ${lookbackMinutes})`,
          sql`(
            ${schema.convConversations.runnerLeaseExpiresAt} IS NULL
            OR ${schema.convConversations.runnerLeaseExpiresAt} < now()
          )`,
          sql`(
            SELECT author_type = 'end_user' OR internal FROM conv_messages
            WHERE conversation_id = ${schema.convConversations.id}
              AND metadata->>'suppressed' IS NULL
              AND (internal = false OR metadata->>'kind' = ${VERIFICATION_FINISHED_KIND})
            ORDER BY created_at DESC
            LIMIT 1
          )`,
        ),
      )
      .orderBy(desc(schema.convConversations.lastMessageAt))
      .limit(limit);
  }

  async listConversationsAwaitingUserReply(input?: {
    limit?: number;
    thresholdDays?: number;
  }): Promise<Array<{ id: string }>> {
    const ctx = getCurrentContext();
    const limit = clampLimit(input?.limit, 100, 500);
    const thresholdDays = input?.thresholdDays ?? AUTO_CLOSE_THRESHOLD_DAYS;
    return ctx.db
      .select({ id: schema.convConversations.id })
      .from(schema.convConversations)
      .innerJoin(
        schema.convChannels,
        eq(schema.convChannels.id, schema.convConversations.channelId),
      )
      .where(
        and(
          eq(schema.convConversations.status, 'open'),
          isNotNull(schema.convConversations.endUserId),
          eq(schema.convConversations.needsHumanAttention, false),
          eq(schema.convConversations.unengaged, false),
          sql`${schema.convChannels.type} <> 'voice'`,
          sql`${schema.convConversations.lastMessageAt} < now() - make_interval(days => ${thresholdDays})`,
          sql`(
            SELECT author_type FROM conv_messages
            WHERE conversation_id = ${schema.convConversations.id}
              AND internal = false
            ORDER BY created_at DESC
            LIMIT 1
          ) IN ('agent', 'user')`,
        ),
      )
      .orderBy(asc(schema.convConversations.lastMessageAt))
      .limit(limit);
  }

  async autoCloseInactive(input?: { thresholdDays?: number }): Promise<number> {
    const thresholdDays = input?.thresholdDays ?? AUTO_CLOSE_THRESHOLD_DAYS;
    const stale = await this.listConversationsAwaitingUserReply({ thresholdDays });
    for (const { id } of stale) {
      await this.changeStatus({ id, status: 'closed' });
    }
    return stale.length;
  }

  async deleteUnengagedConversations(input?: { idleHours?: number }): Promise<number> {
    const ctx = getCurrentContext();
    const idleHours = input?.idleHours ?? UNENGAGED_IDLE_HOURS;
    const deleted = await ctx.db
      .delete(schema.convConversations)
      .where(
        and(
          eq(schema.convConversations.unengaged, true),
          sql`coalesce(${schema.convConversations.lastMessageAt}, ${schema.convConversations.createdAt}) < now() - make_interval(hours => ${idleHours})`,
          sql`NOT EXISTS (
            SELECT 1 FROM conv_attachments a
            WHERE a.conversation_id = ${schema.convConversations.id}
          )`,
        ),
      )
      .returning({ id: schema.convConversations.id });
    return deleted.length;
  }

  async getConversation(id: string): Promise<ConversationDetail> {
    const ctx = getCurrentContext();
    const conversations = await ctx.db
      .select({
        conv: schema.convConversations,
        channelType: schema.convChannels.type,
        channelName: schema.convChannels.name,
        assistantName: schema.assistants.name,
        endUserLocale: sql<string | null>`(${schema.endUsers.metadata}->>'locale')`.as('end_user_locale'),
        endUserEmail: schema.endUsers.email,
        endUserName: schema.endUsers.name,
        endUserPhone: schema.endUsers.phone,
        contactEmail: schema.convContacts.email,
        contactName: schema.convContacts.name,
        contactPhone: schema.convContacts.phone,
        crmContactId: crmContactOfConversationSql().as('crm_contact_id'),
        topicAgentMode: schema.convTopics.agentMode,
        effectiveAgentMode: effectiveAgentModeSql,
        topicUneditedPct: topicUneditedPctSql,
      })
      .from(schema.convConversations)
      .innerJoin(schema.convChannels, eq(schema.convChannels.id, schema.convConversations.channelId))
      .leftJoin(schema.assistants, eq(schema.assistants.orgId, schema.convConversations.orgId))
      .leftJoin(schema.endUsers, eq(schema.endUsers.id, schema.convConversations.endUserId))
      .leftJoin(schema.convContacts, eq(schema.convContacts.id, schema.convConversations.contactId))
      .leftJoin(schema.convTopics, eq(schema.convTopics.id, schema.convConversations.topicId))
      .where(eq(schema.convConversations.id, id))
      .limit(1);
    const row = conversations[0];
    if (!row) throw new NotFoundException(`conv_not_found: conversation ${id}`);

    const reads = ctx.db
      .select({
        messageId: schema.convMessageReads.messageId,
        seenAt: sql<string | null>`MIN(${schema.convMessageReads.readAt})`.as('seen_at'),
      })
      .from(schema.convMessageReads)
      .where(eq(schema.convMessageReads.conversationId, id))
      .groupBy(schema.convMessageReads.messageId)
      .as('reads');

    const deliveries = ctx.db
      .select({
        messageId: schema.convMessageDeliveries.messageId,
        firstOpenedAt: sql<string | null>`MIN(${schema.convMessageDeliveries.firstOpenedAt})`.as(
          'first_opened_at',
        ),
        lastOpenedAt: sql<string | null>`MAX(${schema.convMessageDeliveries.lastOpenedAt})`.as(
          'last_opened_at',
        ),
        openCount: sql<number>`COALESCE(SUM(${schema.convMessageDeliveries.openCount}), 0)::int`.as(
          'open_count',
        ),
        deliveryStatus: sql<string | null>`(ARRAY_AGG(${schema.convMessageDeliveries.status} ORDER BY ${DELIVERY_SEVERITY_SQL}))[1]`.as(
          'delivery_status',
        ),
        deliveryError: sql<string | null>`(ARRAY_AGG(${schema.convMessageDeliveries.error} ORDER BY ${DELIVERY_SEVERITY_SQL}))[1]`.as(
          'delivery_error',
        ),
        deliveryAttempts: sql<number | null>`(ARRAY_AGG(${schema.convMessageDeliveries.attempt} ORDER BY ${DELIVERY_SEVERITY_SQL}))[1]`.as(
          'delivery_attempts',
        ),
        deliveryNextAttemptAt: sql<string | null>`(ARRAY_AGG(${schema.convMessageDeliveries.nextAttemptAt} ORDER BY ${DELIVERY_SEVERITY_SQL}))[1]`.as(
          'delivery_next_attempt_at',
        ),
      })
      .from(schema.convMessageDeliveries)
      .innerJoin(
        schema.convMessages,
        eq(schema.convMessages.id, schema.convMessageDeliveries.messageId),
      )
      .where(eq(schema.convMessages.conversationId, id))
      .groupBy(schema.convMessageDeliveries.messageId)
      .as('deliveries');

    const rows = await ctx.db
      .select({
        msg: schema.convMessages,
        seenAt: reads.seenAt,
        firstOpenedAt: deliveries.firstOpenedAt,
        lastOpenedAt: deliveries.lastOpenedAt,
        openCount: deliveries.openCount,
        deliveryStatus: deliveries.deliveryStatus,
        deliveryError: deliveries.deliveryError,
        deliveryAttempts: deliveries.deliveryAttempts,
        deliveryNextAttemptAt: deliveries.deliveryNextAttemptAt,
      })
      .from(schema.convMessages)
      .leftJoin(reads, eq(reads.messageId, schema.convMessages.id))
      .leftJoin(deliveries, eq(deliveries.messageId, schema.convMessages.id))
      .where(eq(schema.convMessages.conversationId, id))
      .orderBy(asc(schema.convMessages.createdAt));

    const messages = rows.map((r) => r.msg);
    const authorNames = await this.loadAuthorNames(messages);
    const summary = toConversationSummary(row.conv, row.channelType);
    return {
      ...summary,
      agentMode: (row.effectiveAgentMode as AgentMode | null) ?? summary.agentMode,
      messages: rows.map((r) =>
        toMessageDto(
          r.msg,
          authorNames,
          r.seenAt,
          {
            firstOpenedAt: r.firstOpenedAt,
            lastOpenedAt: r.lastOpenedAt,
            openCount: r.openCount,
            status: r.deliveryStatus,
            error: r.deliveryError,
            attempts: r.deliveryAttempts,
            nextAttemptAt: r.deliveryNextAttemptAt,
          },
          this.attachments.hydrateRaw(r.msg.orgId, r.msg.attachments),
        ),
      ),
      channelName: row.channelName ?? null,
      assistantName: row.assistantName ?? null,
      endUserLocale: row.endUserLocale ?? null,
      contactEmail: row.contactEmail ?? row.endUserEmail ?? null,
      contactName: row.contactName ?? row.endUserName ?? null,
      contactPhone: row.contactPhone ?? row.endUserPhone ?? null,
      crmContactId: row.crmContactId ?? null,
    };
  }

  async getEmailOpenStats(input?: {
    channelId?: string;
    sinceDays?: number;
  }): Promise<EmailOpenStats> {
    const ctx = getCurrentContext();
    const sinceDays = clampLimit(input?.sinceDays, 30, 365);
    const since = new Date(Date.now() - sinceDays * 24 * 60 * 60 * 1000);

    if (input?.channelId) {
      const existing = await ctx.db
        .select({ id: schema.convChannels.id, type: schema.convChannels.type })
        .from(schema.convChannels)
        .where(eq(schema.convChannels.id, input.channelId))
        .limit(1);
      const channel = existing[0];
      if (!channel) {
        throw new NotFoundException(`conv_not_found: channel ${input.channelId}`);
      }
      if (channel.type !== 'email') {
        throw new BadRequestException(
          `conv_invalid: channel ${input.channelId} is a ${channel.type} channel; opens are tracked on email channels only`,
        );
      }
    }

    const rows = await ctx.db
      .select({
        channelId: schema.convChannels.id,
        channelName: schema.convChannels.name,
        trackOpens: sql<boolean>`COALESCE((${schema.convChannels.config}->'outbound'->>'trackOpens')::boolean, false)`,
        sent: sql<number>`COUNT(${schema.convMessageDeliveries.id})::int`,
        opened: sql<number>`COUNT(${schema.convMessageDeliveries.firstOpenedAt})::int`,
        totalOpens: sql<number>`COALESCE(SUM(${schema.convMessageDeliveries.openCount}), 0)::int`,
      })
      .from(schema.convChannels)
      .leftJoin(
        schema.convMessageDeliveries,
        and(
          eq(schema.convMessageDeliveries.channelId, schema.convChannels.id),
          eq(schema.convMessageDeliveries.status, 'sent'),
          gte(schema.convMessageDeliveries.sentAt, since),
        ),
      )
      .where(
        and(
          eq(schema.convChannels.type, 'email'),
          input?.channelId ? eq(schema.convChannels.id, input.channelId) : undefined,
        ),
      )
      .groupBy(schema.convChannels.id, schema.convChannels.name, schema.convChannels.config)
      .orderBy(asc(schema.convChannels.name));

    const channels = rows.map((r) => ({
      channelId: r.channelId,
      channelName: r.channelName,
      trackOpens: r.trackOpens,
      sent: r.sent,
      opened: r.opened,
      totalOpens: r.totalOpens,
      openRate: toOpenRate(r.opened, r.sent),
    }));

    const sent = channels.reduce((acc, c) => acc + c.sent, 0);
    const opened = channels.reduce((acc, c) => acc + c.opened, 0);
    return {
      since: since.toISOString(),
      sinceDays,
      channels,
      totals: {
        sent,
        opened,
        totalOpens: channels.reduce((acc, c) => acc + c.totalOpens, 0),
        openRate: toOpenRate(opened, sent),
      },
    };
  }

  private async loadAuthorNames(
    messages: ReadonlyArray<typeof schema.convMessages.$inferSelect>,
  ): Promise<Map<string, string>> {
    const out = new Map<string, string>();
    const ctx = getCurrentContext();
    const userIds = [
      ...new Set(messages.filter((m) => m.authorType === 'user').map((m) => m.authorId)),
    ];
    if (userIds.length > 0) {
      const rows = await ctx.db
        .select({ id: schema.users.id, name: schema.users.name, email: schema.users.email })
        .from(schema.users)
        .where(inArray(schema.users.id, userIds));
      for (const r of rows) out.set(r.id, r.name ?? r.email);
    }
    const contactIds = [
      ...new Set(messages.filter((m) => m.authorType === 'end_user').map((m) => m.authorId)),
    ];
    if (contactIds.length > 0) {
      const rows = await ctx.db
        .select({
          id: schema.convContacts.id,
          name: schema.convContacts.name,
          email: schema.convContacts.email,
        })
        .from(schema.convContacts)
        .where(inArray(schema.convContacts.id, contactIds));
      for (const r of rows) {
        const label = r.name ?? r.email;
        if (label) out.set(r.id, label);
      }
    }
    return out;
  }

  async startWidgetConversation(input: {
    channelId: string;
    endUserId: string;
    body: string;
    agentMode?: AgentMode;
    outreachCampaignId?: string;
    approvedOutreachProposalId?: string;
    messageMetadata?: Record<string, unknown>;
    authorType: 'user' | 'agent' | 'system';
    authorId: string;
  }): Promise<ConversationDetail> {
    const ctx = getCurrentContext();
    const orgId = ctx.actor!.orgId;
    const [channel] = await ctx.db
      .select({ type: schema.convChannels.type })
      .from(schema.convChannels)
      .where(and(eq(schema.convChannels.orgId, orgId), eq(schema.convChannels.id, input.channelId)))
      .limit(1);
    if (!channel) throw new NotFoundException(`conv_not_found: channel ${input.channelId}`);
    if (channel.type !== 'chat') {
      throw new ConvInvalidError(`channel ${input.channelId} is ${channel.type}, not a chat widget channel`);
    }
    const [endUser] = await ctx.db
      .select({ externalId: schema.endUsers.externalId })
      .from(schema.endUsers)
      .where(and(eq(schema.endUsers.orgId, orgId), eq(schema.endUsers.id, input.endUserId)))
      .limit(1);
    const externalId = endUser?.externalId ?? null;
    if (!externalId || externalId.startsWith('anon:')) {
      throw new ConvInvalidError(
        `end user ${input.endUserId} has no verified widget identity, so a widget conversation cannot reach them`,
      );
    }
    const c = schema.convContacts;
    const [existing] = await ctx.db
      .select({ id: c.id })
      .from(c)
      .where(and(eq(c.orgId, orgId), sql`${c.metadata}->>'externalId' = ${externalId}`))
      .limit(1);
    const contactId =
      existing?.id ??
      (
        await ctx.db
          .insert(c)
          .values({ orgId, endUserId: input.endUserId, metadata: { externalId } })
          .returning({ id: c.id })
      )[0]!.id;
    return this.createConversation({
      channelId: input.channelId,
      body: input.body,
      contactId,
      endUserId: input.endUserId,
      agentMode: input.agentMode,
      outreachCampaignId: input.outreachCampaignId,
      approvedOutreachProposalId: input.approvedOutreachProposalId,
      metadata: { sessionId: `srv_${randomUUID()}`, origin: 'server' },
      messageMetadata: input.messageMetadata,
      authorType: input.authorType,
      authorId: input.authorId,
    });
  }

  async createConversation(input: {
    channelId: string;
    body: string;
    subject?: string;
    endUserId?: string;
    contactId?: string;
    topicId?: string;
    outreachCampaignId?: string;
    approvedOutreachProposalId?: string;
    agentMode?: AgentMode;
    metadata?: Record<string, unknown>;
    messageMetadata?: Record<string, unknown>;
    bodyHtml?: string;
    firstMessageAsDraft?: boolean;
    authorType: 'user' | 'agent' | 'end_user' | 'system';
    authorId: string;
  }): Promise<ConversationDetail> {
    const ctx = getCurrentContext();
    const actor = ctx.actor!;
    const channelRows = await ctx.db
      .select({
        id: schema.convChannels.id,
        active: schema.convChannels.active,
        type: schema.convChannels.type,
        defaultAgentMode: schema.convChannels.defaultAgentMode,
      })
      .from(schema.convChannels)
      .where(eq(schema.convChannels.id, input.channelId))
      .limit(1);
    if (!channelRows[0]) throw new NotFoundException(`conv_not_found: channel ${input.channelId}`);
    if (!channelRows[0].active) {
      throw new ConvInvalidError(`channel ${input.channelId} is not active`);
    }
    const channelType = channelRows[0].type;

    const conv = await this.insertConversationWithRetry({
      orgId: actor.orgId,
      channelId: input.channelId,
      contactId: input.contactId ?? null,
      endUserId: input.endUserId ?? null,
      topicId: input.topicId ?? null,
      subject: input.subject ?? null,
      outreachCampaignId: input.outreachCampaignId ?? null,
      agentMode: input.agentMode ?? (channelRows[0].defaultAgentMode as AgentMode),
      metadata: input.metadata,
    });

    if (input.firstMessageAsDraft) {
      await ctx.db
        .update(schema.convConversations)
        .set({ lastMessageAt: new Date() })
        .where(eq(schema.convConversations.id, conv.id));
      await this.webhooks.emit({
        type: 'conversation.created',
        payload: { conversationId: conv.id, displayId: conv.displayId, channelId: conv.channelId },
      });
      await this.setDraftReply({ conversationId: conv.id, body: input.body });
      return this.getConversation(conv.id);
    }

    const [firstMsg] = await ctx.db
      .insert(schema.convMessages)
      .values({
        orgId: actor.orgId,
        conversationId: conv.id,
        authorType: input.authorType,
        authorId: input.authorId,
        body: input.body,
        bodyHtml: input.bodyHtml ?? null,
        internal: false,
        metadata: {
          ...(input.messageMetadata ?? {}),
          ...(input.approvedOutreachProposalId
            ? { [APPROVED_OUTREACH_PROPOSAL_KEY]: input.approvedOutreachProposalId }
            : {}),
        },
      })
      .returning();
    await ctx.db
      .update(schema.convConversations)
      .set({ lastMessageAt: new Date() })
      .where(eq(schema.convConversations.id, conv.id));

    await this.webhooks.emit({
      type: 'conversation.created',
      payload: { conversationId: conv.id, displayId: conv.displayId, channelId: conv.channelId },
    });
    await this.webhooks.emit({
      type:
        input.authorType === 'end_user'
          ? 'conversation.message.received'
          : 'conversation.message.sent',
      payload: {
        conversationId: conv.id,
        messageId: firstMsg!.id,
        authorType: input.authorType,
        internal: false,
      },
    });

    if (
      DELIVERABLE_CHANNEL_TYPES.includes(channelType) &&
      input.authorType !== 'end_user' &&
      input.authorType !== 'system'
    ) {
      await this.enqueueOutboundDelivery(firstMsg!.id, conv.id, conv.channelId);
    }

    if (input.authorType === 'end_user' && !input.topicId) {
      await this.enqueueTopicAndTitleJob(conv.id, channelType);
    }

    return this.getConversation(conv.id);
  }

  private async enqueueTopicAndTitleJob(conversationId: string, channelType: string): Promise<void> {
    const ctx = getCurrentContext();
    if (!ctx.actor) return;
    try {
      await ctx.db.execute(sql`SELECT set_config('app.bypass_rls', 'on', true)`);
      await this.curatorJobs.enqueue(buildSetTopicAndTitleJob({ conversationId, channelType }));
    } catch (err) {
      this.logger.warn(
        `failed to enqueue set-topic-and-title for ${conversationId}: ${(err as Error).message}`,
      );
    } finally {
      await applyTenancyGUCs(ctx.db, ctx.actor);
    }
  }

  async createTestConversation(): Promise<ConversationDetail> {
    const ctx = getCurrentContext();
    const actor = ctx.actor!;
    const channel =
      (await this.firstActiveChannel('email')) ??
      (await this.firstActiveChannel('chat')) ??
      (await this.firstActiveChannel());
    if (!channel) {
      throw new ConvInvalidError('no active channel to receive a test message');
    }
    return this.createConversation({
      channelId: channel.id,
      subject: TEST_CONVERSATION_SUBJECT,
      body: TEST_CONVERSATION_BODY,
      authorType: 'end_user',
      authorId: actor.userId ?? actor.id,
      metadata: { [TEST_CONVERSATION_FLAG]: true },
    });
  }

  async deleteTestConversation(conversationId: string): Promise<{ deleted: true; id: string }> {
    const ctx = getCurrentContext();
    const [row] = await ctx.db
      .select({ id: schema.convConversations.id, metadata: schema.convConversations.metadata })
      .from(schema.convConversations)
      .where(eq(schema.convConversations.id, conversationId))
      .limit(1);
    if (!row) throw new NotFoundException(`conv_not_found: conversation ${conversationId}`);
    if (!isTestConversation(row.metadata)) {
      throw new ConvInvalidError(`conversation ${conversationId} is not a test conversation`);
    }
    await ctx.db
      .delete(schema.convConversations)
      .where(eq(schema.convConversations.id, conversationId));
    return { deleted: true, id: conversationId };
  }

  private async isApprovedOutboxSend(proposalId: string, conversationId: string): Promise<boolean> {
    const ctx = getCurrentContext();
    const p = schema.outreachProposals;
    const [row] = await ctx.db
      .select({ id: p.id })
      .from(p)
      .where(
        and(
          eq(p.orgId, ctx.actor!.orgId),
          eq(p.id, proposalId),
          inArray(p.status, ['pending', 'approved']),
          isNotNull(p.decidedAt),
          or(isNull(p.conversationId), eq(p.conversationId, conversationId)),
        ),
      )
      .limit(1);
    return Boolean(row);
  }

  async sendMessage(input: {
    conversationId: string;
    body: string;
    internal?: boolean;
    inReplyToId?: string;
    authorType: 'user' | 'agent' | 'end_user' | 'system';
    authorId: string;
    preserveAttention?: boolean;
    sinceMessageId?: string;
    greeting?: boolean;
    claim?: boolean;
    components?: MessageComponent[];
    fromDraftId?: string;
    approvalBody?: string;
    approvedOutreachProposalId?: string;
    outboxProposalId?: string;
    attachmentIds?: string[];
    bodyHtml?: string;
    messageMetadata?: Record<string, unknown>;
  }): Promise<MessageDto> {
    const ctx = getCurrentContext();
    const actor = ctx.actor!;
    const convRows = await ctx.db
      .select({
        id: schema.convConversations.id,
        channelId: schema.convConversations.channelId,
        channelType: schema.convChannels.type,
        needsHumanAttention: schema.convConversations.needsHumanAttention,
        outreachCampaignId: schema.convConversations.outreachCampaignId,
        agentMode: schema.convConversations.agentMode,
        contactId: schema.convConversations.contactId,
        metadata: schema.convConversations.metadata,
      })
      .from(schema.convConversations)
      .innerJoin(schema.convChannels, eq(schema.convChannels.id, schema.convConversations.channelId))
      .where(eq(schema.convConversations.id, input.conversationId))
      .limit(1);
    const conv = convRows[0];
    if (!conv) throw new NotFoundException(`conv_not_found: conversation ${input.conversationId}`);

    const isPublicAgentReply = input.authorType === 'agent' && !input.internal;

    if (isPublicAgentReply && (await this.claims.isHeldByOther(input.conversationId))) {
      throw new HandoverActiveError(input.conversationId);
    }

    const isGreeting = isPublicAgentReply && input.greeting === true;

    if (isPublicAgentReply && (isGreeting || input.sinceMessageId)) {
      await ctx.db
        .select({ id: schema.convConversations.id })
        .from(schema.convConversations)
        .where(eq(schema.convConversations.id, input.conversationId))
        .for('update');
    }

    if (isGreeting) {
      if (conv.metadata.voiceRequestedAt) throw new GreetSupersededError(input.conversationId);
      const blockingRows = await ctx.db
        .select({ id: schema.convMessages.id })
        .from(schema.convMessages)
        .where(
          and(
            eq(schema.convMessages.conversationId, input.conversationId),
            or(
              eq(schema.convMessages.authorType, 'end_user'),
              and(
                eq(schema.convMessages.authorType, 'agent'),
                sql`${schema.convMessages.metadata} ->> 'kind' = 'greeting'`,
              ),
            ),
          ),
        )
        .limit(1);
      if (blockingRows[0]) throw new GreetSupersededError(input.conversationId);
    }

    if (isPublicAgentReply && input.sinceMessageId) {
      const conflictRows = await ctx.db
        .select({ id: schema.convMessages.id })
        .from(schema.convMessages)
        .where(
          and(
            eq(schema.convMessages.conversationId, input.conversationId),
            eq(schema.convMessages.authorType, 'agent'),
            eq(schema.convMessages.internal, false),
            sql`coalesce(${schema.convMessages.metadata} ->> 'kind', '') <> 'greeting'`,
            sql`${schema.convMessages.createdAt} > (
              SELECT created_at FROM conv_messages WHERE id = ${input.sinceMessageId}
            )`,
          ),
        )
        .limit(1);
      if (conflictRows[0]) {
        throw new AgentReplyRaceError(input.conversationId, conflictRows[0].id);
      }
    }

    const reviewedElsewhere =
      Boolean(input.fromDraftId || conv.outreachCampaignId) ||
      (input.outboxProposalId ? await this.isApprovedOutboxSend(input.outboxProposalId, input.conversationId) : false);
    if (isPublicAgentReply && !reviewedElsewhere) {
      const mode = await this.effectiveAgentModeOf(input.conversationId);
      if (mode === 'draft_only') throw new AgentSendNotAutoError(input.conversationId);
    }

    const approvedDraft = input.fromDraftId
      ? await this.loadApprovedDraft(
          input.conversationId,
          input.fromDraftId,
          input.approvalBody ?? input.body,
        )
      : null;

    const components = input.components?.length ? input.components : approvedDraft?.components;
    const attachComponents =
      !!components?.length &&
      !input.internal &&
      (input.authorType === 'agent' || input.authorType === 'user');

    const isNote =
      (input.internal ?? false) &&
      !input.fromDraftId &&
      (input.authorType === 'user' || input.authorType === 'agent');

    const metadata = {
      ...(input.messageMetadata ?? {}),
      ...(attachComponents ? { components } : {}),
      ...(approvedDraft ? { approvedDraft: approvedDraft.stamp } : {}),
      ...(input.approvedOutreachProposalId
        ? { [APPROVED_OUTREACH_PROPOSAL_KEY]: input.approvedOutreachProposalId }
        : {}),
      ...(isNote ? { kind: 'internal_note' } : {}),
      ...(isGreeting ? { kind: 'greeting' } : {}),
    };

    const [row] = await ctx.db
      .insert(schema.convMessages)
      .values({
        orgId: actor.orgId,
        conversationId: input.conversationId,
        authorType: input.authorType,
        authorId: input.authorId,
        body: input.body,
        ...(input.bodyHtml ? { bodyHtml: input.bodyHtml } : {}),
        internal: input.internal ?? false,
        inReplyToId: input.inReplyToId ?? null,
        ...(Object.keys(metadata).length > 0 ? { metadata } : {}),
      })
      .returning();

    if (approvedDraft) {
      await ctx.db
        .update(schema.convMessages)
        .set({
          metadata: sql`${schema.convMessages.metadata} || jsonb_build_object(
            'kind', 'draft_reply_sent',
            'sentMessageId', ${row!.id}::text
          )`,
        })
        .where(eq(schema.convMessages.id, approvedDraft.stamp.draftMessageId));
    }

    const linkedAttachments = input.attachmentIds?.length
      ? await this.attachments.attachToMessage({
          messageId: row!.id,
          conversationId: input.conversationId,
          attachmentIds: input.attachmentIds,
        })
      : [];
    if (linkedAttachments.length > 0) {
      await ctx.db
        .update(schema.convMessages)
        .set({ attachments: this.attachments.projectForMessage(linkedAttachments) })
        .where(eq(schema.convMessages.id, row!.id));
    }

    if (!row!.internal && (input.authorType === 'agent' || input.authorType === 'user')) {
      await this.supersedePendingDrafts(input.conversationId, row!.id);
    }

    const clearAttention =
      (input.authorType === 'user' || input.authorType === 'agent') &&
      !input.internal &&
      !input.preserveAttention;
    await ctx.db
      .update(schema.convConversations)
      .set({
        ...(input.internal ? {} : { lastMessageAt: new Date() }),
        updatedAt: new Date(),
        ...(clearAttention
          ? {
              needsHumanAttention: false,
              needsHumanAttentionAt: null,
              handoverResolvedAt: stampHandoverResolved(),
            }
          : {}),
      })
      .where(eq(schema.convConversations.id, input.conversationId));

    if (input.authorType === 'end_user' || input.authorType === 'user') {
      await markConversationEngaged(ctx.db, input.conversationId);
    }

    if (input.authorType === 'end_user' && !input.internal) {
      await raiseAttentionWhenAgentIsOff(ctx.db, input.conversationId);
    }

    if (input.authorType === 'user' && !input.internal) {
      await this.clearContactSpam(conv.contactId);
    }

    if (
      actor.type === 'user' &&
      input.authorType === 'user' &&
      !input.internal &&
      input.claim !== false
    ) {
      try {
        await this.claims.claim({ conversationId: input.conversationId, ttlMs: REPLY_CLAIM_TTL_MS });
      } catch (err) {
        if (!(err instanceof Error && err.message.includes('claim_held_by_other'))) {
          throw err;
        }
      }
    }

    if (isNote) {
      await this.webhooks.emit({
        type: 'conversation.note_added',
        payload: {
          conversationId: input.conversationId,
          messageId: row!.id,
          authorType: input.authorType,
        },
      });
    }

    if (!row!.internal) {
      await this.webhooks.emit({
        type:
          input.authorType === 'end_user'
            ? 'conversation.message.received'
            : 'conversation.message.sent',
        payload: {
          conversationId: input.conversationId,
          messageId: row!.id,
          authorType: input.authorType,
          internal: false,
        },
      });

      if (
        input.authorType === 'end_user' &&
        conv.outreachCampaignId &&
        conv.agentMode === 'draft_only'
      ) {
        const [campaign] = await ctx.db
          .select({ autoDraftReplies: schema.outreachCampaigns.autoDraftReplies })
          .from(schema.outreachCampaigns)
          .where(eq(schema.outreachCampaigns.id, conv.outreachCampaignId))
          .limit(1);
        const [journeyThread] = campaign?.autoDraftReplies
          ? await ctx.db
              .select({ id: schema.outreachProposals.id })
              .from(schema.outreachProposals)
              .where(
                and(
                  eq(schema.outreachProposals.conversationId, input.conversationId),
                  eq(schema.outreachProposals.kind, 'journey'),
                ),
              )
              .limit(1)
          : [];
        if (campaign?.autoDraftReplies && !journeyThread) {
          await this.curatorJobs.enqueue({
            jobUri: 'skill://outreach/draft-reply-email',
            userPrompt:
              `Run an outreach reply-draft pass for conversation ${input.conversationId}. ` +
              `Follow skill://outreach/draft-reply-email exactly. Read the thread, identify the prospect's ` +
              `intent on the latest end-user message, and file a draft via outreach_propose_reply. ` +
              `Do NOT send anything — drafts go to the operator review queue.`,
            sourceEventType: 'conversation.message.received',
            sourceEventPayload: {
              conversationId: input.conversationId,
              messageId: row!.id,
              outreachCampaignId: conv.outreachCampaignId,
            },
            dedupeKey: `outreach-draft-reply:msg:${row!.id}`,
          });
        }
      }

      if (clearAttention && conv.needsHumanAttention) {
        await this.webhooks.emit({
          type: 'conversation.handover_resolved',
          payload: {
            conversationId: input.conversationId,
            messageId: row!.id,
            authorType: input.authorType,
          },
        });
        if (!approvedDraft || approvedDraft.stamp.edited) {
          await this.curatorJobs.enqueue({
            jobUri: 'skill://kb/review-content',
            userPrompt: approvedDraft
              ? buildDeltaCurationPrompt({
                  conversationId: input.conversationId,
                  draftMessageId: approvedDraft.stamp.draftMessageId,
                  sentMessageId: row!.id,
                  retrievedDocumentIds: approvedDraft.stamp.retrievedDocumentIds,
                })
              : buildGapCurationPrompt(input.conversationId),
            sourceEventType: 'conversation.handover_resolved',
            sourceEventPayload: {
              conversationId: input.conversationId,
              messageId: row!.id,
              authorType: input.authorType,
              ...(approvedDraft
                ? {
                    draftMessageId: approvedDraft.stamp.draftMessageId,
                    retrievedDocumentIds: approvedDraft.stamp.retrievedDocumentIds,
                  }
                : {}),
            },
            dedupeKey: `kb-curation:msg:${row!.id}`,
          });
        }
      }

      if (
        DELIVERABLE_CHANNEL_TYPES.includes(conv.channelType) &&
        input.authorType !== 'end_user' &&
        input.authorType !== 'system'
      ) {
        await this.enqueueOutboundDelivery(row!.id, conv.id, conv.channelId);
      }
    }
    return toMessageDto(
      row!,
      new Map(),
      null,
      null,
      this.attachments.hydrateProjection(
        actor.orgId,
        this.attachments.projectForMessage(linkedAttachments),
      ),
    );
  }

  private async enqueueOutboundDelivery(
    messageId: string,
    conversationId: string,
    channelId: string,
  ): Promise<void> {
    const ctx = getCurrentContext();
    const actor = ctx.actor!;
    const prior = await ctx.db
      .select({ messageIdHeader: schema.convMessageDeliveries.messageIdHeader })
      .from(schema.convMessageDeliveries)
      .innerJoin(
        schema.convMessages,
        eq(schema.convMessages.id, schema.convMessageDeliveries.messageId),
      )
      .where(
        and(
          eq(schema.convMessages.conversationId, conversationId),
          eq(schema.convMessageDeliveries.status, 'sent'),
          isNotNull(schema.convMessageDeliveries.messageIdHeader),
        ),
      )
      .orderBy(desc(schema.convMessageDeliveries.sentAt))
      .limit(1);
    await ctx.db.insert(schema.convMessageDeliveries).values({
      orgId: actor.orgId,
      messageId,
      channelId,
      status: 'queued',
      attempt: 0,
      nextAttemptAt: new Date(),
      inReplyToHeader: prior[0]?.messageIdHeader ?? null,
    });
  }

  async getSentEmailHtml(input: { conversationId: string; messageId: string }): Promise<{
    messageId: string;
    html: string;
  }> {
    const ctx = getCurrentContext();
    const [row] = await ctx.db
      .select()
      .from(schema.convMessages)
      .where(
        and(
          eq(schema.convMessages.id, input.messageId),
          eq(schema.convMessages.conversationId, input.conversationId),
        ),
      )
      .limit(1);
    if (!row || !sentEmailOf(row)) {
      throw new NotFoundException(
        `conv_not_found: message ${input.messageId} in conversation ${input.conversationId} has no sent email to show`,
      );
    }
    return { messageId: row.id, html: disableUnsubscribeLinks(row.bodyHtml!) };
  }

  async retryMessageDelivery(input: { messageId: string }): Promise<{
    retried: true;
    messageId: string;
    conversationId: string;
    deliveryIds: string[];
  }> {
    const ctx = getCurrentContext();
    const rows = await ctx.db
      .select({
        deliveryId: schema.convMessageDeliveries.id,
        status: schema.convMessageDeliveries.status,
        conversationId: schema.convMessages.conversationId,
        channelId: schema.convChannels.id,
        channelName: schema.convChannels.name,
        channelActive: schema.convChannels.active,
        channelArchivedAt: schema.convChannels.archivedAt,
      })
      .from(schema.convMessageDeliveries)
      .innerJoin(
        schema.convMessages,
        eq(schema.convMessages.id, schema.convMessageDeliveries.messageId),
      )
      .innerJoin(
        schema.convChannels,
        eq(schema.convChannels.id, schema.convMessageDeliveries.channelId),
      )
      .where(eq(schema.convMessageDeliveries.messageId, input.messageId));

    if (rows.length === 0) {
      throw new NotFoundException(
        `conv_not_found: message ${input.messageId} has no outbound delivery to retry`,
      );
    }

    const dead = rows.filter((r) => r.status === 'dead');
    if (dead.length === 0) {
      const statuses = [...new Set(rows.map((r) => r.status))].sort().join(', ');
      throw new ConflictException({
        message: `conv_conflict: delivery for message ${input.messageId} is ${statuses}, not dead — only a permanently failed delivery can be retried`,
        code: 'conv_delivery_not_retryable',
      });
    }

    const inactive = dead.find((r) => !r.channelActive || r.channelArchivedAt !== null);
    if (inactive) {
      throw new ConflictException({
        message: `conv_conflict: channel ${inactive.channelName} is not active, so retrying delivery of message ${input.messageId} would fail again`,
        code: 'conv_delivery_channel_inactive',
      });
    }

    const deliveryIds = dead.map((r) => r.deliveryId);
    await ctx.db
      .update(schema.convMessageDeliveries)
      .set({
        status: 'queued',
        attempt: 0,
        error: null,
        nextAttemptAt: new Date(),
        updatedAt: new Date(),
      })
      .where(inArray(schema.convMessageDeliveries.id, deliveryIds));

    this.logger.log(
      `requeued ${deliveryIds.length} dead delivery(ies) for message ${input.messageId}`,
    );
    return {
      retried: true,
      messageId: input.messageId,
      conversationId: dead[0]!.conversationId,
      deliveryIds,
    };
  }

  async stripMessageSignature(input: {
    messageId: string;
    body: string;
    signatureText?: string;
  }): Promise<{ updated: boolean; reason?: string }> {
    const ctx = getCurrentContext();
    const actor = ctx.actor!;
    const rows = await ctx.db
      .select()
      .from(schema.convMessages)
      .where(eq(schema.convMessages.id, input.messageId))
      .limit(1);
    const row = rows[0];
    if (!row) return { updated: false, reason: 'message_not_found' };
    if (row.orgId !== actor.orgId) return { updated: false, reason: 'wrong_org' };
    if (row.authorType !== 'end_user') return { updated: false, reason: 'not_inbound' };

    const newBody = input.body.trim();
    if (!newBody) return { updated: false, reason: 'empty_body' };

    const originalBody = row.body;
    if (newBody === originalBody) return { updated: false, reason: 'no_change' };

    if (
      isOverAggressiveCut(originalBody, newBody) &&
      !removedTailIsSignature(originalBody, newBody, input.signatureText)
    ) {
      return { updated: false, reason: 'too_aggressive' };
    }
    if (!isLeadingCut(originalBody, newBody)) {
      return { updated: false, reason: 'not_a_prefix' };
    }

    const existingMeta = row.metadata ?? {};
    const redactionPolicy = await readRedactionPolicy(ctx.db, actor.orgId);
    const scrubbed = applyInboundRedaction(
      {
        body: newBody,
        metadata: {
          preStripBody: originalBody,
          ...(input.signatureText ? { signatureText: input.signatureText } : {}),
        },
      },
      redactionPolicy,
    );
    const patchedMeta: Record<string, unknown> = {
      ...existingMeta,
      ...scrubbed.fields.metadata,
    };

    await ctx.db
      .update(schema.convMessages)
      .set({ body: scrubbed.fields.body, metadata: patchedMeta })
      .where(eq(schema.convMessages.id, input.messageId));
    await deleteMessageTranslations(ctx.db, [input.messageId]);
    await this.webhooks.emit({
      type: 'conversation.message.body_revised',
      payload: {
        conversationId: row.conversationId,
        messageId: input.messageId,
        authorType: row.authorType,
        internal: row.internal,
        reason: 'signature_stripped',
      },
    });
    return { updated: true };
  }

  async assignConversation(input: {
    id: string;
    assigneeUserId: string | null;
  }): Promise<ConversationSummary> {
    const ctx = getCurrentContext();
    const actor = ctx.actor!;
    if (input.assigneeUserId !== null) {
      const member = await ctx.db
        .select({ userId: schema.orgMembers.userId })
        .from(schema.orgMembers)
        .where(
          and(
            eq(schema.orgMembers.orgId, actor.orgId),
            eq(schema.orgMembers.userId, input.assigneeUserId),
          ),
        )
        .limit(1);
      if (!member[0]) {
        throw new BadRequestException(
          `conv_invalid: user ${input.assigneeUserId} is not a member of this org`,
        );
      }
    }
    const result = await ctx.db
      .update(schema.convConversations)
      .set({ assigneeUserId: input.assigneeUserId, updatedAt: new Date() })
      .where(eq(schema.convConversations.id, input.id))
      .returning();
    if (!result[0]) throw new NotFoundException(`conv_not_found: conversation ${input.id}`);
    await this.webhooks.emit({
      type: 'conversation.assigned',
      payload: { conversationId: input.id, assigneeUserId: input.assigneeUserId },
    });
    return toConversationSummary(result[0]);
  }

  async setAgentMode(input: {
    id: string;
    mode: AgentMode;
  }): Promise<ConversationSummary> {
    if (!AGENT_MODES.includes(input.mode)) {
      throw new ConvInvalidError(`agentMode must be one of ${AGENT_MODES.join(', ')}`);
    }
    const ctx = getCurrentContext();
    const [updated] = await ctx.db
      .update(schema.convConversations)
      .set({ agentMode: input.mode, updatedAt: new Date() })
      .where(eq(schema.convConversations.id, input.id))
      .returning();
    if (!updated) throw new NotFoundException(`conv_not_found: conversation ${input.id}`);
    await this.webhooks.emit({
      type: 'conversation.agent_mode_changed',
      payload: { conversationId: input.id, agentMode: input.mode },
    });
    return toConversationSummary(updated);
  }

  private spamActorStamp(): string {
    const actor = getCurrentContext().actor;
    if (!actor) return 'system';
    return actor.userId ?? `${actor.type}:${actor.id}`;
  }

  private async markContactSpam(contactId: string | null, markedBy: string): Promise<void> {
    if (!contactId) return;
    await getCurrentContext()
      .db.update(schema.convContacts)
      .set({ spamMarkedAt: new Date(), spamMarkedBy: markedBy, updatedAt: new Date() })
      .where(
        and(
          eq(schema.convContacts.id, contactId),
          isNull(schema.convContacts.spamMarkedAt),
        ),
      );
  }

  private async clearContactSpam(contactId: string | null): Promise<void> {
    if (!contactId) return;
    await getCurrentContext()
      .db.update(schema.convContacts)
      .set({ spamMarkedAt: null, spamMarkedBy: null, updatedAt: new Date() })
      .where(
        and(
          eq(schema.convContacts.id, contactId),
          isNotNull(schema.convContacts.spamMarkedAt),
        ),
      );
  }

  async changeStatus(input: {
    id: string;
    status: ConversationStatus;
    snoozeUntil?: string;
  }): Promise<ConversationSummary> {
    const ctx = getCurrentContext();
    if (input.status === 'snoozed' && !input.snoozeUntil) {
      throw new ConvInvalidError('snoozeUntil is required when status is "snoozed"');
    }
    const settled = input.status === 'closed' || input.status === 'spam';
    const clearAttention = settled;
    const releaseRunner = settled;
    if (settled) {
      await this.claims.release({ conversationId: input.id, force: true });
    }
    const result = await ctx.db
      .update(schema.convConversations)
      .set({
        status: input.status,
        snoozeUntil: input.snoozeUntil ? new Date(input.snoozeUntil) : null,
        updatedAt: new Date(),
        ...(clearAttention
          ? {
              needsHumanAttention: false,
              needsHumanAttentionAt: null,
              handoverResolvedAt: stampHandoverResolved(),
            }
          : {}),
        ...(releaseRunner
          ? { runnerHolder: null, runnerLeaseExpiresAt: null }
          : {}),
        ...(input.status === 'open' ? { suppressedReason: null } : {}),
      })
      .where(eq(schema.convConversations.id, input.id))
      .returning();
    if (!result[0]) throw new NotFoundException(`conv_not_found: conversation ${input.id}`);
    if (input.status === 'spam') {
      await this.markContactSpam(result[0].contactId, this.spamActorStamp());
    } else if (input.status === 'open') {
      await this.clearContactSpam(result[0].contactId);
    }
    await this.webhooks.emit({
      type: 'conversation.status_changed',
      payload: { conversationId: input.id, status: input.status },
    });
    if (input.status === 'closed') {
      await this.curatorJobs.enqueue({
        jobUri: 'skill://crm/extract-contact-from-message',
        userPrompt:
          `Run a CRM contact-extraction pass for conversation ${input.id}. ` +
          `Follow the skill exactly: read the conversation (unless it is already included below), extract the identity the ` +
          `end-user volunteered about themselves, and record it once with ` +
          `crm_apply_conversation_identity. Skip silently if nothing identifying was volunteered.`,
        sourceEventType: 'conversation.status_changed',
        sourceEventPayload: { conversationId: input.id, status: 'closed' },
        dedupeKey: `crm-contact-extract:conv:${input.id}`,
      });
    }
    return toConversationSummary(result[0]);
  }

  async wakeDueSnoozedConversations(): Promise<number> {
    const ctx = getCurrentContext();
    const now = new Date();
    const woken = await ctx.db
      .update(schema.convConversations)
      .set({
        status: 'open',
        snoozeUntil: null,
        needsHumanAttention: true,
        needsHumanAttentionAt: now,
        handoverResolvedAt: null,
        updatedAt: now,
      })
      .where(
        and(
          eq(schema.convConversations.status, 'snoozed'),
          isNotNull(schema.convConversations.snoozeUntil),
          lte(schema.convConversations.snoozeUntil, now),
        ),
      )
      .returning({ id: schema.convConversations.id });
    for (const row of woken) {
      await this.webhooks.emit({
        type: 'conversation.status_changed',
        payload: { conversationId: row.id, status: 'open' },
      });
    }
    return woken.length;
  }

  async tryAcquireConversation(input: {
    conversationId: string;
    holder: string;
    leaseSeconds: number;
  }): Promise<{ acquired: boolean; leaseExpiresAt?: string; heldBy?: string | null }> {
    const ctx = getCurrentContext();
    const expiresAt = new Date(Date.now() + Math.max(30, input.leaseSeconds) * 1000);
    const result = await ctx.db
      .update(schema.convConversations)
      .set({
        runnerHolder: input.holder,
        runnerLeaseExpiresAt: expiresAt,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(schema.convConversations.id, input.conversationId),
          or(
            isNull(schema.convConversations.runnerHolder),
            eq(schema.convConversations.runnerHolder, input.holder),
            sql`${schema.convConversations.runnerLeaseExpiresAt} IS NULL OR ${schema.convConversations.runnerLeaseExpiresAt} < now()`,
          ),
        ),
      )
      .returning({
        leaseExpiresAt: schema.convConversations.runnerLeaseExpiresAt,
      });

    if (result[0]) {
      return {
        acquired: true,
        leaseExpiresAt: result[0].leaseExpiresAt?.toISOString(),
      };
    }

    const [current] = await ctx.db
      .select({ runnerHolder: schema.convConversations.runnerHolder })
      .from(schema.convConversations)
      .where(eq(schema.convConversations.id, input.conversationId))
      .limit(1);
    if (!current) throw new NotFoundException(`conv_not_found: conversation ${input.conversationId}`);
    return { acquired: false, heldBy: current.runnerHolder };
  }

  async releaseConversationClaim(input: {
    conversationId: string;
    holder: string;
  }): Promise<{ released: boolean }> {
    const ctx = getCurrentContext();
    const result = await ctx.db
      .update(schema.convConversations)
      .set({
        runnerHolder: null,
        runnerLeaseExpiresAt: null,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(schema.convConversations.id, input.conversationId),
          eq(schema.convConversations.runnerHolder, input.holder),
        ),
      )
      .returning({ id: schema.convConversations.id });
    return { released: result.length > 0 };
  }

  async requestHandover(input: {
    conversationId: string;
    reason?: string;
    suggestedReply?: string;
    publicFallbackMessage?: string;
    postSystemNote?: boolean;
  }): Promise<ConversationSummary> {
    const ctx = getCurrentContext();
    const actor = ctx.actor!;
    const convRows = await ctx.db
      .select()
      .from(schema.convConversations)
      .where(eq(schema.convConversations.id, input.conversationId))
      .limit(1);
    const existing = convRows[0];
    if (!existing) {
      throw new NotFoundException(`conv_not_found: conversation ${input.conversationId}`);
    }

    if (existing.needsHumanAttention || (await this.claims.isClaimed(input.conversationId))) {
      return toConversationSummary(existing);
    }

    const now = new Date();
    const reason = input.reason?.trim();
    if (input.postSystemNote !== false) {
      const body = reason ? `Agent requested handover: ${reason}` : 'Agent requested handover.';
      await ctx.db.insert(schema.convMessages).values({
        orgId: actor.orgId,
        conversationId: input.conversationId,
        authorType: 'agent',
        authorId: actor.id,
        body,
        internal: true,
        metadata: { kind: 'internal_note' },
      });
    }

    const draft = input.suggestedReply?.trim();
    if (draft) {
      await ctx.db.insert(schema.convMessages).values({
        orgId: actor.orgId,
        conversationId: input.conversationId,
        authorType: 'agent',
        authorId: actor.id,
        body: draft,
        internal: true,
        metadata: { kind: 'draft_reply' },
      });
    }

    const publicFallback = input.publicFallbackMessage?.trim();
    if (publicFallback) {
      await ctx.db.insert(schema.convMessages).values({
        orgId: actor.orgId,
        conversationId: input.conversationId,
        authorType: 'agent',
        authorId: actor.id,
        body: publicFallback,
        internal: false,
        metadata: { kind: 'handover_fallback' },
      });
    }

    const [updated] = await ctx.db
      .update(schema.convConversations)
      .set({
        needsHumanAttention: true,
        needsHumanAttentionAt: now,
        handoverResolvedAt: null,
        lastMessageAt: now,
        updatedAt: now,
      })
      .where(eq(schema.convConversations.id, input.conversationId))
      .returning();

    await this.webhooks.emit({
      type: 'conversation.handover_requested',
      payload: {
        conversationId: input.conversationId,
        reason: reason ?? null,
      },
    });

    return toConversationSummary(updated!);
  }

  private async loadApprovedDraft(
    conversationId: string,
    draftId: string,
    sentBody: string,
  ): Promise<{ stamp: ApprovedDraftStamp; components?: MessageComponent[] }> {
    const ctx = getCurrentContext();
    const [draft] = await ctx.db
      .select({ id: schema.convMessages.id, body: schema.convMessages.body, metadata: schema.convMessages.metadata })
      .from(schema.convMessages)
      .where(
        and(
          eq(schema.convMessages.id, draftId),
          eq(schema.convMessages.conversationId, conversationId),
          eq(schema.convMessages.internal, true),
          sql`${schema.convMessages.metadata} ->> 'kind' = 'draft_reply'`,
        ),
      )
      .limit(1);
    if (!draft) {
      throw new BadRequestException({
        message: `conv_invalid: ${draftId} is not a pending draft on conversation ${conversationId}`,
        code: 'conv_invalid',
      });
    }
    const retrieved = draft.metadata['retrievedDocumentIds'];
    const slots = draft.metadata['slots'];
    const openSlots = openDraftSlots(
      Array.isArray(slots) ? slots.filter((v): v is string => typeof v === 'string') : [],
      sentBody,
    );
    if (openSlots.length > 0) {
      throw new BadRequestException(
        `conv_draft_slots_open: fill in ${openSlots.join(', ')} before sending draft ${draftId}`,
      );
    }
    const components = parseMessageComponents(draft.metadata['components']);
    if (components?.some((c) => c.type === 'verification' && isVerificationExpired(c))) {
      throw new BadRequestException({
        message: `conv_draft_link_expired: the verification link in draft ${draftId} has expired, so a new draft is needed`,
        code: 'conv_draft_link_expired',
      });
    }
    const note = draft.metadata['note'];
    return {
      ...(components ? { components } : {}),
      stamp: {
        draftMessageId: draft.id,
        draftBody: draft.body,
        edited: !sameAfterNormalizing(draft.body, sentBody),
        retrievedDocumentIds: Array.isArray(retrieved)
          ? retrieved.filter((v): v is string => typeof v === 'string')
          : [],
        ...(typeof note === 'string' && note ? { note } : {}),
      },
    };
  }

  async setDraftReply(input: {
    conversationId: string;
    body: string;
    retrievedDocumentIds?: string[];
    rationale?: string;
    toolNames?: string[];
    note?: string;
    language?: string;
    components?: MessageComponent[];
  }): Promise<{ id: string }> {
    const ctx = getCurrentContext();
    const actor = ctx.actor!;
    const parsed = parseDraftMarkup(input.body);
    if (parsed.body.trim().length === 0) {
      throw new BadRequestException(
        `conv_invalid: the draft for conversation ${input.conversationId} is empty once its markup is removed`,
      );
    }
    const note = input.note?.trim();
    const [conv] = await ctx.db
      .select({ id: schema.convConversations.id })
      .from(schema.convConversations)
      .where(eq(schema.convConversations.id, input.conversationId))
      .limit(1);
    if (!conv) {
      throw new NotFoundException(`conv_not_found: conversation ${input.conversationId}`);
    }
    const [row] = await ctx.db
      .insert(schema.convMessages)
      .values({
        orgId: actor.orgId,
        conversationId: input.conversationId,
        authorType: 'agent',
        authorId: actor.id,
        body: parsed.body,
        internal: true,
        metadata: {
          kind: 'draft_reply',
          ...(parsed.annotated ? { annotated: parsed.annotated } : {}),
          ...(parsed.slots.length ? { slots: parsed.slots } : {}),
          ...(note ? { note } : {}),
          ...(input.language ? { language: normalizeLanguageTag(input.language) } : {}),
          ...(input.retrievedDocumentIds?.length
            ? { retrievedDocumentIds: input.retrievedDocumentIds }
            : {}),
          ...(input.rationale ? { rationale: input.rationale } : {}),
          ...(input.toolNames?.length ? { toolNames: input.toolNames } : {}),
          ...(input.components?.length ? { components: input.components } : {}),
        },
      })
      .returning({ id: schema.convMessages.id });
    await this.supersedePendingDrafts(input.conversationId, row!.id, row!.id);
    await this.webhooks.emit({
      type: 'conversation.draft_ready',
      payload: { conversationId: input.conversationId, messageId: row!.id },
    });
    return { id: row!.id };
  }

  private async supersedePendingDrafts(
    conversationId: string,
    supersededByMessageId: string,
    excludeMessageId?: string,
  ): Promise<void> {
    const ctx = getCurrentContext();
    await ctx.db
      .update(schema.convMessages)
      .set({
        metadata: sql`${schema.convMessages.metadata} || jsonb_build_object(
          'kind', 'draft_reply_superseded',
          'supersededByMessageId', ${supersededByMessageId}::text
        )`,
      })
      .where(
        and(
          eq(schema.convMessages.conversationId, conversationId),
          eq(schema.convMessages.authorType, 'agent'),
          eq(schema.convMessages.internal, true),
          sql`${schema.convMessages.metadata} ->> 'kind' = 'draft_reply'`,
          ...(excludeMessageId ? [ne(schema.convMessages.id, excludeMessageId)] : []),
        ),
      );
  }

  async clearDraftReply(conversationId: string): Promise<{ cleared: number }> {
    const ctx = getCurrentContext();
    const actor = ctx.actor;
    const [latest] = await ctx.db
      .select({ id: schema.convMessages.id })
      .from(schema.convMessages)
      .where(
        and(
          eq(schema.convMessages.conversationId, conversationId),
          eq(schema.convMessages.authorType, 'agent'),
          eq(schema.convMessages.internal, true),
          sql`${schema.convMessages.metadata} ->> 'kind' = 'draft_reply'`,
        ),
      )
      .orderBy(desc(schema.convMessages.createdAt))
      .limit(1);
    if (!latest) return { cleared: 0 };
    const rejectedByUserId =
      actor?.type === 'user' ? (actor.userId ?? actor.id) : null;
    await ctx.db
      .update(schema.convMessages)
      .set({
        metadata: sql`${schema.convMessages.metadata} || jsonb_build_object(
          'kind', 'draft_reply_rejected',
          'rejectedAt', to_jsonb(now()),
          'rejectedByUserId', ${rejectedByUserId}::text
        )`,
      })
      .where(eq(schema.convMessages.id, latest.id));
    return { cleared: 1 };
  }

  async requestDraft(
    conversationId: string,
    opts: { note?: string; language?: string } = {},
  ): Promise<{ requested: boolean }> {
    const ctx = getCurrentContext();
    const actor = ctx.actor!;
    const convRows = await ctx.db
      .select({
        id: schema.convConversations.id,
        status: schema.convConversations.status,
        endUserId: schema.convConversations.endUserId,
        agentMode: schema.convConversations.agentMode,
        topicAgentMode: schema.convTopics.agentMode,
        channelType: schema.convChannels.type,
      })
      .from(schema.convConversations)
      .innerJoin(schema.convChannels, eq(schema.convChannels.id, schema.convConversations.channelId))
      .leftJoin(schema.convTopics, eq(schema.convTopics.id, schema.convConversations.topicId))
      .where(eq(schema.convConversations.id, conversationId))
      .limit(1);
    const conv = convRows[0];
    if (!conv) throw new NotFoundException(`conv_not_found: conversation ${conversationId}`);
    if (conv.status !== 'open') {
      throw new BadRequestException({
        message: `conv_draft_request_invalid: conversation ${conversationId} is ${conv.status}; drafts can only be requested on open conversations`,
        code: 'conv_draft_request_invalid',
      });
    }
    if (conv.channelType === 'voice') {
      throw new BadRequestException({
        message: `conv_draft_request_invalid: conversation ${conversationId} is a voice conversation; the voice vendor owns its replies`,
        code: 'conv_draft_request_invalid',
      });
    }
    if (!conv.endUserId) {
      throw new BadRequestException({
        message: `conv_draft_request_invalid: conversation ${conversationId} has no end-user to reply to`,
        code: 'conv_draft_request_invalid',
      });
    }
    if ((conv.topicAgentMode ?? conv.agentMode) === 'off') {
      throw new BadRequestException({
        message: `conv_draft_request_invalid: the agent is turned off for conversation ${conversationId}`,
        code: 'conv_draft_request_invalid',
      });
    }
    const note = opts.note?.trim();
    const language = opts.language ? normalizeLanguageTag(opts.language) : undefined;
    const [pending] = await ctx.db
      .select({ id: schema.convMessages.id })
      .from(schema.convMessages)
      .where(
        and(
          eq(schema.convMessages.conversationId, conversationId),
          eq(schema.convMessages.internal, true),
          sql`${schema.convMessages.metadata} ->> 'kind' = 'draft_reply'`,
        ),
      )
      .limit(1);
    if (pending) {
      throw new ConflictException({
        message: `conv_draft_pending: conversation ${conversationId} already has a draft pending review`,
        code: 'conv_draft_pending',
      });
    }
    await this.webhooks.emit({
      type: 'conversation.draft_requested',
      payload: {
        conversationId,
        requestedByUserId: actor.type === 'user' ? (actor.userId ?? actor.id) : null,
        ...(note ? { note } : {}),
        ...(language ? { language } : {}),
      },
    });
    return { requested: true };
  }

  async searchMessages(input: { query: string; limit?: number }): Promise<MessageDto[]> {
    const ctx = getCurrentContext();
    const limit = clampLimit(input.limit, 25, 100);
    const trimmed = input.query.trim();
    if (!trimmed) return [];
    const rows = await ctx.db
      .select()
      .from(schema.convMessages)
      .where(or(ilike(schema.convMessages.body, `%${trimmed}%`)))
      .orderBy(desc(schema.convMessages.createdAt))
      .limit(limit);
    const authorNames = await this.loadAuthorNames(rows);
    return rows.map((r) =>
      toMessageDto(r, authorNames, null, null, this.attachments.hydrateRaw(r.orgId, r.attachments)),
    );
  }


  async exportConv(): Promise<ConvExportData> {
    const ctx = getCurrentContext();
    const [channels, conversations, messages] = await Promise.all([
      ctx.db
        .select()
        .from(schema.convChannels)
        .where(isNull(schema.convChannels.archivedAt))
        .orderBy(asc(schema.convChannels.createdAt)),
      ctx.db
        .select({
          conv: schema.convConversations,
          topicSlug: schema.convTopics.slug,
        })
        .from(schema.convConversations)
        .leftJoin(schema.convTopics, eq(schema.convTopics.id, schema.convConversations.topicId))
        .orderBy(asc(schema.convConversations.createdAt)),
      ctx.db
        .select()
        .from(schema.convMessages)
        .orderBy(asc(schema.convMessages.createdAt)),
    ]);
    return {
      channels: channels.map((c) => ({
        id: c.id,
        type: c.type as ChannelType,
        vendor: c.vendor,
        name: c.name,
        active: c.active,
      })),
      conversations: conversations.map((r) => ({
        id: r.conv.id,
        channelId: r.conv.channelId,
        subject: r.conv.subject,
        status: r.conv.status as ConversationStatus,
        topicSlug: r.topicSlug ?? null,
        agentMode: r.conv.agentMode as AgentMode,
      })),
      messages: messages.map((m) => ({
        id: m.id,
        conversationId: m.conversationId,
        authorType: m.authorType as ConvMessageExport['authorType'],
        authorId: m.authorId,
        body: m.body,
        internal: m.internal,
        inReplyToId: m.inReplyToId,
      })),
    };
  }

  async importConv(data: ConvExportData, priorIdMap: IdMap = {}): Promise<ImportResult> {
    const ctx = getCurrentContext();
    const actor = ctx.actor!;
    const result = newImportResult();
    result.idMap = { ...priorIdMap };

    for (const channel of data.channels) {
      const existing = await this.findChannelForImport(channel.type, channel.vendor, channel.name);
      if (existing) {
        result.idMap[channel.id] = existing.id;
        result.skipped++;
      } else {
        const [row] = await ctx.db
          .insert(schema.convChannels)
          .values({
            orgId: actor.orgId,
            type: channel.type,
            vendor: channel.vendor,
            name: channel.name,
            active: channel.active,
            config: {},
          })
          .returning();
        result.idMap[channel.id] = row!.id;
        result.created++;
        result.warnings.push(
          `channel "${channel.name}" imported without credentials — re-enter them on this server`,
        );
      }
    }

    await assertPriorTargetsInOrg('conv_import_invalid', result.idMap, priorIdMap, [
      {
        kind: 'channel',
        sourceIds: data.conversations.map((c) => c.channelId),
        findInOrg: (ids) =>
          ctx.db
            .select({ id: schema.convChannels.id })
            .from(schema.convChannels)
            .where(and(eq(schema.convChannels.orgId, actor.orgId), inArray(schema.convChannels.id, ids))),
      },
    ]);

    const topicIdBySlug = await this.loadTopicIdsBySlug();

    for (const conv of data.conversations) {
      const targetChannelId = resolveId(result.idMap, conv.channelId);
      if (!targetChannelId) {
        result.warnings.push(
          `conversation ${conv.id} skipped: source channel ${conv.channelId} was not part of this import`,
        );
        result.skipped++;
        continue;
      }
      if (result.idMap[conv.id]) {
        result.skipped++;
        continue;
      }
      const created = await this.insertConversationWithRetry({
        orgId: actor.orgId,
        channelId: targetChannelId,
        contactId: null,
        endUserId: null,
        topicId: conv.topicSlug ? topicIdBySlug.get(conv.topicSlug) ?? null : null,
        subject: conv.subject,
        agentMode: conv.agentMode,
      });
      if (conv.status !== 'open') {
        await ctx.db
          .update(schema.convConversations)
          .set({ status: conv.status, updatedAt: new Date() })
          .where(eq(schema.convConversations.id, created.id));
      }
      result.idMap[conv.id] = created.id;
      result.created++;
    }

    await assertPriorTargetsInOrg('conv_import_invalid', result.idMap, priorIdMap, [
      {
        kind: 'conversation',
        sourceIds: data.messages.map((m) => m.conversationId),
        findInOrg: (ids) =>
          ctx.db
            .select({ id: schema.convConversations.id })
            .from(schema.convConversations)
            .where(
              and(
                eq(schema.convConversations.orgId, actor.orgId),
                inArray(schema.convConversations.id, ids),
              ),
            ),
      },
      {
        kind: 'message',
        sourceIds: data.messages.map((m) => m.inReplyToId),
        findInOrg: (ids) =>
          ctx.db
            .select({ id: schema.convMessages.id })
            .from(schema.convMessages)
            .where(and(eq(schema.convMessages.orgId, actor.orgId), inArray(schema.convMessages.id, ids))),
      },
    ]);

    const lastMessageAtByConv = new Map<string, Date>();
    for (const msg of data.messages) {
      const targetConversationId = resolveId(result.idMap, msg.conversationId);
      if (!targetConversationId) {
        result.warnings.push(
          `message ${msg.id} skipped: source conversation ${msg.conversationId} was not part of this import`,
        );
        result.skipped++;
        continue;
      }
      if (result.idMap[msg.id]) {
        result.skipped++;
        continue;
      }
      let internal = msg.internal;
      if (msg.authorType === 'system' && !internal) {
        internal = true;
        result.warnings.push(
          `message ${msg.id} imported as internal: system messages are staff-only notes and cannot be public`,
        );
      }
      const [row] = await ctx.db
        .insert(schema.convMessages)
        .values({
          orgId: actor.orgId,
          conversationId: targetConversationId,
          authorType: msg.authorType,
          authorId: msg.authorId,
          body: msg.body,
          internal,
          inReplyToId: resolveId(result.idMap, msg.inReplyToId) ?? null,
        })
        .returning();
      result.idMap[msg.id] = row!.id;
      result.created++;
      lastMessageAtByConv.set(targetConversationId, row!.createdAt);
    }

    for (const [conversationId, lastMessageAt] of lastMessageAtByConv) {
      await ctx.db
        .update(schema.convConversations)
        .set({ lastMessageAt })
        .where(eq(schema.convConversations.id, conversationId));
    }

    result.warnings.push(
      'messages have no natural key — re-running this import creates duplicate messages for any conversation not already in the supplied idMap',
    );
    return result;
  }

  private async findChannelForImport(
    type: ChannelType,
    vendor: string,
    name: string,
  ): Promise<{ id: string } | null> {
    const ctx = getCurrentContext();
    const rows = await ctx.db
      .select({ id: schema.convChannels.id })
      .from(schema.convChannels)
      .where(
        and(
          eq(schema.convChannels.type, type),
          eq(schema.convChannels.vendor, vendor),
          eq(schema.convChannels.name, name),
          isNull(schema.convChannels.archivedAt),
        ),
      )
      .limit(1);
    return rows[0] ?? null;
  }

  private async loadTopicIdsBySlug(): Promise<Map<string, string>> {
    const ctx = getCurrentContext();
    const rows = await ctx.db
      .select({ id: schema.convTopics.id, slug: schema.convTopics.slug })
      .from(schema.convTopics);
    const out = new Map<string, string>();
    for (const r of rows) out.set(r.slug, r.id);
    return out;
  }

  private async insertConversationWithRetry(values: {
    orgId: string;
    channelId: string;
    contactId: string | null;
    endUserId: string | null;
    topicId: string | null;
    subject: string | null;
    outreachCampaignId?: string | null;
    agentMode?: AgentMode;
    metadata?: Record<string, unknown>;
  }): Promise<typeof schema.convConversations.$inferSelect> {
    const ctx = getCurrentContext();
    let lastErr: unknown = null;
    for (let attempt = 0; attempt < 5; attempt++) {
      const nextRows = await ctx.db.execute<{ next: number } & Record<string, unknown>>(
        sql`SELECT conv_next_display_id(${values.orgId}) AS next`,
      );
      const displayId = nextRows[0]!.next + attempt;
      try {
        const [row] = await ctx.db
          .insert(schema.convConversations)
          .values({ ...values, displayId, status: 'open' })
          .returning();
        return row!;
      } catch (err) {
        lastErr = err;
        const msg = err instanceof Error ? err.message : String(err);
        if (!/conv_conversations_display_uq|duplicate key/i.test(msg)) throw err;
      }
    }
    throw new Error(`conv_conversations: failed to allocate display_id after retries: ${String(lastErr)}`);
  }
}


function toChannelDto(row: typeof schema.convChannels.$inferSelect): ChannelDto {
  return {
    id: row.id,
    type: row.type as ChannelType,
    vendor: row.vendor,
    name: row.name,
    active: row.active,
    config: publicChannelConfig(row.config),
    defaultAgentMode: row.defaultAgentMode as AgentMode,
    needsCredentials: channelNeedsCredentials(row),
    createdAt: row.createdAt.toISOString(),
  };
}

function channelNeedsCredentials(row: typeof schema.convChannels.$inferSelect): boolean {
  if (readPendingSetup(row.config)) return true;
  if (row.type !== 'email') return false;
  const config = row.config as {
    outbound?: { provider?: string; encryptedPassword?: string };
    inbound?: { provider?: string; encryptedPassword?: string };
  };
  const smtpMissing = config.outbound?.provider === 'smtp' && !config.outbound.encryptedPassword;
  const imapMissing =
    config.inbound?.provider !== 'relay' && !!config.inbound && !config.inbound.encryptedPassword;
  return smtpMissing || imapMissing;
}

function toTopicDto(row: typeof schema.convTopics.$inferSelect): TopicDto {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    description: row.description,
    color: row.color,
  };
}

function stampHandoverResolved(): SQL {
  return sql`CASE WHEN ${schema.convConversations.needsHumanAttention} THEN now()
                  ELSE ${schema.convConversations.handoverResolvedAt} END`;
}

function previewText(body: string | null): string | null {
  if (body === null) return null;
  const collapsed = body.replace(/\s+/g, ' ').trim();
  if (collapsed.length === 0) return null;
  return collapsed.length > 200 ? `${collapsed.slice(0, 199)}…` : collapsed;
}

export function isTestConversation(metadata: Record<string, unknown>): boolean {
  return metadata[TEST_CONVERSATION_FLAG] === true;
}

function toConversationSummary(
  row: typeof schema.convConversations.$inferSelect,
  channelType?: string,
  lastInboundPreview?: string | null,
): ConversationSummary {
  return {
    id: row.id,
    displayId: row.displayId,
    status: row.status as ConversationStatus,
    channelId: row.channelId,
    ...(channelType ? { channelType } : {}),
    endUserId: row.endUserId,
    contactId: row.contactId,
    topicId: row.topicId,
    assigneeUserId: row.assigneeUserId,
    subject: row.subject,
    suppressedReason: (row.suppressedReason as SuppressedReason | null) ?? null,
    lastMessageAt: row.lastMessageAt?.toISOString() ?? null,
    ...(lastInboundPreview !== undefined
      ? { lastInboundPreview: previewText(lastInboundPreview) }
      : {}),
    needsHumanAttention: row.needsHumanAttention,
    needsHumanAttentionAt: row.needsHumanAttentionAt?.toISOString() ?? null,
    handoverResolvedAt: row.handoverResolvedAt?.toISOString() ?? null,
    agentMode: row.agentMode as AgentMode,
    outreachCampaignId: row.outreachCampaignId,
    customerLanguage: row.customerLanguage,
    voiceActive: row.metadata.voiceActive === true,
    isTest: isTestConversation(row.metadata),
    updatedAt: row.updatedAt.toISOString(),
    createdAt: row.createdAt.toISOString(),
  };
}

interface MessageDeliveryState {
  firstOpenedAt: Date | string | null;
  lastOpenedAt: Date | string | null;
  openCount: number | null;
  status: string | null;
  error: string | null;
  attempts: number | null;
  nextAttemptAt: Date | string | null;
}

function toDeliveryStatus(value: string | null): DeliveryStatus | null {
  return DELIVERY_STATUSES.includes(value as DeliveryStatus) ? (value as DeliveryStatus) : null;
}

function toMessageDto(
  row: typeof schema.convMessages.$inferSelect,
  authorNames: Map<string, string> = new Map(),
  seenAt: Date | string | null = null,
  delivery: MessageDeliveryState | null = null,
  attachments: HydratedMessageAttachment[] = [],
): MessageDto {
  return {
    id: row.id,
    conversationId: row.conversationId,
    authorType: row.authorType as MessageDto['authorType'],
    authorId: row.authorId,
    authorName: authorNames.get(row.authorId) ?? null,
    body: row.body,
    internal: row.internal,
    inReplyToId: row.inReplyToId,
    attachments,
    metadata: row.metadata,
    createdAt: toIsoString(row.createdAt) ?? new Date(0).toISOString(),
    seenAt: toIsoString(seenAt),
    firstOpenedAt: toIsoString(delivery?.firstOpenedAt ?? null),
    lastOpenedAt: toIsoString(delivery?.lastOpenedAt ?? null),
    openCount: delivery?.openCount ?? null,
    deliveryStatus: toDeliveryStatus(delivery?.status ?? null),
    deliveryError: delivery?.error ?? null,
    deliveryAttempts: delivery?.attempts ?? null,
    deliveryNextAttemptAt: toIsoString(delivery?.nextAttemptAt ?? null),
    sentEmail: sentEmailOf(row),
  };
}

function sentEmailOf(row: typeof schema.convMessages.$inferSelect): SentEmailSummary | null {
  if (!row.bodyHtml || row.internal) return null;
  if (row.authorType !== 'agent' && row.authorType !== 'user') return null;
  return summarizeSentEmail(row.bodyHtml);
}


function toOpenRate(opened: number, sent: number): number | null {
  if (sent <= 0) return null;
  return Math.round((opened / sent) * 1000) / 1000;
}

function isValidSlug(slug: string): boolean {
  return /^[a-z0-9][a-z0-9-]{0,63}$/.test(slug);
}

function normalizeTopicDescription(value: string | null | undefined): string | null {
  if (value === undefined || value === null) return null;
  const trimmed = value.trim();
  return trimmed.length === 0 ? null : trimmed;
}

function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

function clampLimit(value: number | undefined, fallback: number, max: number): number {
  if (value === undefined || value <= 0) return fallback;
  return Math.min(value, max);
}

function looksLikeCompleteProse(text: string): boolean {
  const trimmed = text.trim();
  if (!/[.!?]['")\]]*\s*$/.test(trimmed)) return false;
  const wordCount = trimmed.split(/\s+/).filter((w) => /\w/.test(w)).length;
  return wordCount >= 4;
}

const MAX_SIGNATURE_CUT_RATIO = 0.5;
const MIN_SIGNATURE_CONTACT_HINTS = 2;

function isOverAggressiveCut(original: string, next: string): boolean {
  return (
    original.length > 0 &&
    next.length < original.length * MAX_SIGNATURE_CUT_RATIO &&
    !looksLikeCompleteProse(next)
  );
}

function isLeadingCut(original: string, next: string): boolean {
  const collapse = (text: string): string => text.replace(/\s+/g, ' ').trim();
  return collapse(original).startsWith(collapse(next));
}

function removedTailIsSignature(
  original: string,
  next: string,
  signature: string | null | undefined,
): boolean {
  if (signature == null) return false;
  return (
    isTrailingSignatureSplit(original, next, signature) &&
    countSignatureHints(signature) >= MIN_SIGNATURE_CONTACT_HINTS
  );
}
