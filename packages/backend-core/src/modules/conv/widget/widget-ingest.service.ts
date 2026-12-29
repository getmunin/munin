import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { schema, type Tx } from '@getmunin/db';
import { and, asc, desc, eq, gte, inArray, sql } from 'drizzle-orm';
import {
  WebhookDispatcher,
  getCurrentContext,
  parseEnvBool,
  verifyHmac,
  widgetIdentityHashPayload,
} from '@getmunin/core';
import {
  ORG_ATTESTED_EMAIL_SOURCE,
  VISITOR_EMAIL_SOURCE,
  isSelfReportedIdentity,
  provenSenderMetadata,
} from '../../connectors/identity-provenance.ts';
import { freeEmailForAttestation } from '../../connectors/attested-email.ts';
import { parseMessageComponents, type MessageComponent } from '@getmunin/types';
import { linkVisitorToEndUser } from '../../analytics/visitor-identity.ts';
import { linkEndUserContact } from '../../crm/end-user-contact.ts';
import { CuratorJobsService } from '../../curator/curator-jobs.service.ts';
import { buildSetTopicAndTitleJob } from '../set-topic-job.ts';
import { reopenClosedConversation } from '../conversation-reopen.ts';
import { markConversationEngaged } from '../conversation-engagement.ts';
import { raiseAttentionWhenAgentIsOff } from '../unanswerable-handover.ts';
import { ConvAttachmentsService } from '../attachments/conv-attachments.service.ts';
import type { AttachmentDto } from '../attachments/conv-attachments.types.ts';
import { WidgetChannelConfig } from './widget.types.ts';
import {
  InboundRedactionService,
  stampDetections,
} from '../inbound-redaction.service.ts';
import type {
  WidgetCompleteAttachmentInputT,
  WidgetCompleteAttachmentResult,
  WidgetConversationEnvelope,
  WidgetConversationSummary,
  WidgetIngestInputT,
  WidgetIngestResult,
  WidgetListConversationsQueryT,
  WidgetListConversationsResult,
  WidgetListMessagesQueryT,
  WidgetListMessagesResult,
  WidgetListedAttachment,
  WidgetListedMessage,
  WidgetRequestAttachmentInputT,
  WidgetRequestAttachmentResult,
  WidgetSetVisitorInputT,
  WidgetSetVisitorResult,
  WidgetStartConversationInputT,
  WidgetStartConversationResult,
} from './widget.types.ts';

const LIST_MESSAGES_LIMIT = 100;

export type IdentityResolution =
  | { mode: 'verified'; externalId: string; email?: string }
  | { mode: 'anonymous' };

@Injectable()
export class WidgetIngestService {
  constructor(
    @Inject(WebhookDispatcher) private readonly webhooks: WebhookDispatcher,
    @Inject(CuratorJobsService) private readonly curatorJobs: CuratorJobsService,
    @Inject(ConvAttachmentsService) private readonly attachments: ConvAttachmentsService,
    @Inject(InboundRedactionService) private readonly redaction: InboundRedactionService,
  ) {}

  async ingest(
    orgId: string,
    input: WidgetIngestInputT,
    requestContext: { origin?: string } = {},
  ): Promise<WidgetIngestResult> {
    const ctx = getCurrentContext();
    await ctx.db.execute(sql`SELECT set_config('app.bypass_rls', 'on', true)`);
    return this.ingestInTx(ctx.db as Tx, orgId, input, requestContext);
  }

  async requestAttachmentUpload(
    orgId: string,
    input: WidgetRequestAttachmentInputT,
    requestContext: { origin?: string } = {},
  ): Promise<WidgetRequestAttachmentResult> {
    const ctx = getCurrentContext();
    await ctx.db.execute(sql`SELECT set_config('app.bypass_rls', 'on', true)`);
    const tx = ctx.db as Tx;
    await this.resolveOwnedConversation(tx, orgId, input, requestContext);

    const handle = await this.attachments.requestUpload({
      conversationId: input.conversationId,
      name: input.name,
      mime: input.mime,
      sizeBytes: input.sizeBytes,
      sessionId: input.sessionId,
    });
    return {
      id: handle.id,
      name: handle.name,
      mime: handle.mime,
      sizeBytes: handle.sizeBytes,
      uploadUrl: handle.uploadUrl,
      uploadMethod: handle.uploadMethod,
      uploadFields: handle.uploadFields,
      uploadExpiresAt: handle.uploadExpiresAt,
    };
  }

  async completeAttachmentUpload(
    orgId: string,
    attachmentId: string,
    input: WidgetCompleteAttachmentInputT,
    requestContext: { origin?: string } = {},
  ): Promise<WidgetCompleteAttachmentResult> {
    const ctx = getCurrentContext();
    await ctx.db.execute(sql`SELECT set_config('app.bypass_rls', 'on', true)`);
    const tx = ctx.db as Tx;
    await this.resolveOwnedConversation(tx, orgId, input, requestContext);

    const dto = await this.attachments.completeUpload({
      id: attachmentId,
      sessionId: input.sessionId,
    });
    if (dto.conversationId !== input.conversationId) {
      throw new NotFoundException(`conv_not_found: attachment ${attachmentId}`);
    }
    return toWidgetAttachment(dto);
  }

  private async resolveOwnedConversation(
    tx: Tx,
    orgId: string,
    input: {
      channelId: string;
      conversationId: string;
      sessionId: string;
      verifiedExternalId?: string;
      userHash?: string;
      verifiedEmail?: string;
    },
    requestContext: { origin?: string },
  ): Promise<void> {
    const channel = await this.loadChannel(tx, orgId, input.channelId);
    const channelConfig = WidgetChannelConfig.parse(channel.config);
    enforceOriginAllowlist(channelConfig, requestContext.origin);
    const identity = verifyIdentity(channelConfig, {
      verifiedExternalId: input.verifiedExternalId,
      userHash: input.userHash,
      verifiedEmail: input.verifiedEmail,
    });

    const rows = await tx
      .select({
        id: schema.convConversations.id,
        orgId: schema.convConversations.orgId,
        channelId: schema.convConversations.channelId,
        contactId: schema.convConversations.contactId,
        metadata: schema.convConversations.metadata,
      })
      .from(schema.convConversations)
      .where(eq(schema.convConversations.id, input.conversationId))
      .limit(1);
    const conv = rows[0];
    if (!conv || conv.orgId !== orgId) {
      throw new NotFoundException(`conversation ${input.conversationId} not found`);
    }
    if (conv.channelId !== channel.id) {
      throw new ForbiddenException('conversation_channel_mismatch');
    }
    const convSessionId = (conv.metadata as { sessionId?: unknown } | null)?.sessionId;
    if (convSessionId !== input.sessionId) {
      throw new ForbiddenException('conversation_session_mismatch');
    }
    if (conv.contactId) {
      await assertContactIdentityOwnership(
        tx,
        conv.contactId,
        identity,
        'conversation_identity_mismatch',
      );
    }
  }

  async listMessages(
    orgId: string,
    query: WidgetListMessagesQueryT,
    requestContext: { origin?: string } = {},
  ): Promise<WidgetListMessagesResult> {
    const ctx = getCurrentContext();
    await ctx.db.execute(sql`SELECT set_config('app.bypass_rls', 'on', true)`);
    const tx = ctx.db as Tx;

    const channel = await this.loadChannel(tx, orgId, query.channelId);
    const channelConfig = WidgetChannelConfig.parse(channel.config);
    enforceOriginAllowlist(channelConfig, requestContext.origin);
    const identity = verifyIdentity(channelConfig, {
      verifiedExternalId: query.verifiedExternalId,
      userHash: query.userHash,
      verifiedEmail: query.verifiedEmail,
    });

    const conv = await tx
      .select({
        id: schema.convConversations.id,
        contactId: schema.convConversations.contactId,
        endUserId: schema.convConversations.endUserId,
        subject: schema.convConversations.subject,
        status: schema.convConversations.status,
        assigneeUserId: schema.convConversations.assigneeUserId,
      })
      .from(schema.convConversations)
      .where(
        and(
          eq(schema.convConversations.orgId, orgId),
          eq(schema.convConversations.channelId, channel.id),
          sql`${schema.convConversations.metadata}->>'sessionId' = ${query.sessionId}`,
        ),
      )
      .limit(1);
    if (!conv[0]) return { messages: [], hasMore: false, cursor: null, conversation: null };

    const contactRow = conv[0].contactId
      ? (
          await tx
            .select({
              email: schema.convContacts.email,
              metadata: schema.convContacts.metadata,
            })
            .from(schema.convContacts)
            .where(eq(schema.convContacts.id, conv[0].contactId))
            .limit(1)
        )[0]
      : null;

    if (
      !identityOwnsContact(contactExternalIdOf(contactRow?.metadata), verifiedExternalIdOf(identity))
    ) {
      return { messages: [], hasMore: false, cursor: null, conversation: null };
    }

    const sinceFilter = query.since
      ? gte(schema.convMessages.ingestedAt, new Date(query.since.getTime() + 1))
      : undefined;
    const rows = await tx
      .select({
        id: schema.convMessages.id,
        authorType: schema.convMessages.authorType,
        authorId: schema.convMessages.authorId,
        body: schema.convMessages.body,
        bodyHtml: schema.convMessages.bodyHtml,
        createdAt: schema.convMessages.createdAt,
        ingestedAt: schema.convMessages.ingestedAt,
        internal: schema.convMessages.internal,
        metadata: schema.convMessages.metadata,
      })
      .from(schema.convMessages)
      .where(
        sinceFilter
          ? and(eq(schema.convMessages.conversationId, conv[0].id), sinceFilter)
          : eq(schema.convMessages.conversationId, conv[0].id),
      )
      .orderBy(asc(schema.convMessages.ingestedAt))
      .limit(LIST_MESSAGES_LIMIT + 1);

    const hasMore = rows.length > LIST_MESSAGES_LIMIT;
    const slice = hasMore ? rows.slice(0, LIST_MESSAGES_LIMIT) : rows;
    const cursor = slice[slice.length - 1]?.ingestedAt.toISOString() ?? null;
    const visible = slice
      .filter(
        (r) => !r.internal && r.metadata.voiceNoSpeech !== true && r.metadata.voicePending !== true,
      )
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());

    const userIdSet = new Set<string>(
      visible.filter((r) => r.authorType === 'user').map((r) => r.authorId),
    );
    if (conv[0].assigneeUserId) userIdSet.add(conv[0].assigneeUserId);
    const userNames =
      userIdSet.size > 0
        ? await this.loadUserNames(tx, Array.from(userIdSet))
        : new Map<string, string>();
    const assigneeName = conv[0].assigneeUserId
      ? firstWord(userNames.get(conv[0].assigneeUserId)) ?? null
      : null;

    const assistantName = await this.loadAssistantName(tx, orgId);
    const agentDisplayName = assistantName ?? 'Munin';

    const readableIds = visible
      .filter((r) => r.authorType !== 'end_user')
      .map((r) => r.id);
    const readsByMessageId =
      conv[0].endUserId && readableIds.length > 0
        ? await this.loadReadsForEndUser(tx, readableIds, conv[0].endUserId)
        : new Map<string, Date>();

    const attachmentsByMessageId = await this.attachments.listForMessages(visible.map((r) => r.id));

    const messages: WidgetListedMessage[] = visible.map((r) => ({
      id: r.id,
      role: normalizeRole(r.authorType),
      authorKind: authorKindFor(r.authorType),
      authorName:
        r.authorType === 'user'
          ? firstWord(userNames.get(r.authorId)) ?? null
          : r.authorType === 'agent'
            ? agentDisplayName
            : null,
      body: r.body,
      bodyHtml: r.bodyHtml,
      at: r.createdAt.toISOString(),
      readAt: readsByMessageId.get(r.id)?.toISOString() ?? null,
      ...visibleComponents(r.authorType, r.metadata),
      ...visibleAttachments(attachmentsByMessageId.get(r.id)),
    }));

    const envelope: WidgetConversationEnvelope = {
      id: conv[0].id,
      subject: conv[0].subject,
      status: conv[0].status,
      handedOver: !!conv[0].assigneeUserId,
      assigneeName,
      agentName: agentDisplayName,
      contactEmail: contactRow?.email ?? null,
    };

    return { messages, hasMore, cursor, conversation: envelope };
  }

  async listConversations(
    orgId: string,
    query: WidgetListConversationsQueryT,
    requestContext: { origin?: string } = {},
  ): Promise<WidgetListConversationsResult> {
    const ctx = getCurrentContext();
    await ctx.db.execute(sql`SELECT set_config('app.bypass_rls', 'on', true)`);
    const tx = ctx.db as Tx;

    const channel = await this.loadChannel(tx, orgId, query.channelId);
    const channelConfig = WidgetChannelConfig.parse(channel.config);
    enforceOriginAllowlist(channelConfig, requestContext.origin);
    const identity = verifyIdentity(channelConfig, {
      verifiedExternalId: query.verifiedExternalId,
      userHash: query.userHash,
      verifiedEmail: query.verifiedEmail,
    });

    let convRows: Array<{
      id: string;
      subject: string | null;
      status: string;
      assigneeUserId: string | null;
      lastMessageAt: Date | null;
      sessionId: string | null;
      contactExternalId: string | null;
    }> = [];

    if (identity.mode === 'verified') {
      convRows = await tx
        .select({
          id: schema.convConversations.id,
          subject: schema.convConversations.subject,
          status: schema.convConversations.status,
          assigneeUserId: schema.convConversations.assigneeUserId,
          lastMessageAt: schema.convConversations.lastMessageAt,
          sessionId: sql<
            string | null
          >`${schema.convConversations.metadata}->>'sessionId'`.as('session_id'),
          contactExternalId: sql<
            string | null
          >`${schema.convContacts.metadata}->>'externalId'`.as('contact_external_id'),
        })
        .from(schema.convConversations)
        .innerJoin(
          schema.convContacts,
          eq(schema.convConversations.contactId, schema.convContacts.id),
        )
        .where(
          and(
            eq(schema.convConversations.orgId, orgId),
            eq(schema.convConversations.channelId, channel.id),
            sql`${schema.convContacts.metadata}->>'externalId' = ${identity.externalId}`,
          ),
        )
        .orderBy(desc(schema.convConversations.lastMessageAt))
        .limit(20);
    } else if (query.sessionIds.length > 0) {
      convRows = await tx
        .select({
          id: schema.convConversations.id,
          subject: schema.convConversations.subject,
          status: schema.convConversations.status,
          assigneeUserId: schema.convConversations.assigneeUserId,
          lastMessageAt: schema.convConversations.lastMessageAt,
          sessionId: sql<
            string | null
          >`${schema.convConversations.metadata}->>'sessionId'`.as('session_id'),
          contactExternalId: sql<
            string | null
          >`${schema.convContacts.metadata}->>'externalId'`.as('contact_external_id'),
        })
        .from(schema.convConversations)
        .leftJoin(
          schema.convContacts,
          eq(schema.convConversations.contactId, schema.convContacts.id),
        )
        .where(
          and(
            eq(schema.convConversations.orgId, orgId),
            eq(schema.convConversations.channelId, channel.id),
            inArray(
              sql<string>`${schema.convConversations.metadata}->>'sessionId'`,
              query.sessionIds,
            ),
          ),
        )
        .orderBy(desc(schema.convConversations.lastMessageAt))
        .limit(20);
    } else {
      return { conversations: [] };
    }

    const verifiedExternalId = verifiedExternalIdOf(identity);
    convRows = convRows.filter((r) => identityOwnsContact(r.contactExternalId, verifiedExternalId));

    const convIds = convRows.map((r) => r.id);
    const previews =
      convIds.length > 0
        ? await this.loadLatestVisiblePreviews(tx, convIds)
        : new Map<string, { lastBody: string; firstUserBody: string | null }>();
    const unread = await this.loadUnreadCounts(tx, convIds);

    const summaries: WidgetConversationSummary[] = convRows
      .filter((r) => !!r.sessionId)
      .map((r) => {
        const preview = previews.get(r.id);
        return {
          id: r.id,
          sessionId: r.sessionId!,
          title: r.subject ?? preview?.firstUserBody ?? 'Conversation',
          preview: preview?.lastBody ?? '',
          status: r.status,
          handedOver: !!r.assigneeUserId,
          lastMessageAt: r.lastMessageAt ? r.lastMessageAt.toISOString() : null,
          unreadCount: unread.get(r.id) ?? 0,
        };
      });

    return { conversations: summaries };
  }

  async setVisitor(
    orgId: string,
    input: WidgetSetVisitorInputT,
    requestContext: { origin?: string } = {},
  ): Promise<WidgetSetVisitorResult> {
    const ctx = getCurrentContext();
    await ctx.db.execute(sql`SELECT set_config('app.bypass_rls', 'on', true)`);
    const tx = ctx.db as Tx;

    const channel = await this.loadChannel(tx, orgId, input.channelId);
    const channelConfig = WidgetChannelConfig.parse(channel.config);
    enforceOriginAllowlist(channelConfig, requestContext.origin);
    const identity = verifyIdentity(channelConfig, {
      verifiedExternalId: input.verifiedExternalId,
      userHash: input.userHash,
      verifiedEmail: input.verifiedEmail,
    });

    const conv = await tx
      .select({
        id: schema.convConversations.id,
        contactId: schema.convConversations.contactId,
        endUserId: schema.convConversations.endUserId,
      })
      .from(schema.convConversations)
      .where(
        and(
          eq(schema.convConversations.orgId, orgId),
          eq(schema.convConversations.channelId, channel.id),
          sql`${schema.convConversations.metadata}->>'sessionId' = ${input.sessionId}`,
        ),
      )
      .limit(1);
    if (!conv[0] || !conv[0].contactId) {
      throw new NotFoundException('session_not_found');
    }
    const contactId = conv[0].contactId;

    await assertContactIdentityOwnership(tx, contactId, identity, 'session_not_owned');
    await assertWidgetContact(tx, contactId, {
      sessionId: input.sessionId,
      endUserId: conv[0].endUserId,
      identity,
    });

    const patch: Record<string, unknown> = {};
    if (input.email) patch.email = input.email.trim().toLowerCase();
    if (input.name) patch.name = input.name.trim();
    if (Object.keys(patch).length === 0) {
      const current = await tx
        .select({ email: schema.convContacts.email, name: schema.convContacts.name })
        .from(schema.convContacts)
        .where(eq(schema.convContacts.id, contactId))
        .limit(1);
      return {
        contactId,
        email: current[0]?.email ?? null,
        name: current[0]?.name ?? null,
      };
    }

    const updated = await tx
      .update(schema.convContacts)
      .set({ ...patch, updatedAt: new Date() })
      .where(eq(schema.convContacts.id, contactId))
      .returning({
        id: schema.convContacts.id,
        email: schema.convContacts.email,
        name: schema.convContacts.name,
        endUserId: schema.convContacts.endUserId,
      });

    const endUserId = updated[0]!.endUserId;
    if (endUserId) {
      const identityPatch: Record<string, unknown> = {};
      if (patch.name) identityPatch.name = patch.name;
      const email = patch.email as string | undefined;
      if (email && !(await emailBelongsToAnotherEndUser(tx, orgId, email, endUserId))) {
        identityPatch.email = email;
        identityPatch.metadata = sql`COALESCE(${schema.endUsers.metadata}, '{}'::jsonb) || ${JSON.stringify({ emailSource: VISITOR_EMAIL_SOURCE })}::jsonb`;
      }
      if (Object.keys(identityPatch).length > 0) {
        await tx
          .update(schema.endUsers)
          .set({ ...identityPatch, updatedAt: new Date() })
          .where(eq(schema.endUsers.id, endUserId));
      }
    }

    return {
      contactId: updated[0]!.id,
      email: updated[0]!.email ?? null,
      name: updated[0]!.name ?? null,
    };
  }

  async startConversation(
    orgId: string,
    input: WidgetStartConversationInputT,
    requestContext: { origin?: string } = {},
  ): Promise<WidgetStartConversationResult> {
    const ctx = getCurrentContext();
    await ctx.db.execute(sql`SELECT set_config('app.bypass_rls', 'on', true)`);
    const tx = ctx.db as Tx;

    const channel = await this.loadChannel(tx, orgId, input.channelId);
    const channelConfig = WidgetChannelConfig.parse(channel.config);
    enforceOriginAllowlist(channelConfig, requestContext.origin);
    const identity = verifyIdentity(channelConfig, {
      verifiedExternalId: input.verifiedExternalId,
      userHash: input.userHash,
      verifiedEmail: input.verifiedEmail,
    });
    if (identity.mode === 'verified') {
      await this.claimAnonymousIdentityInTx(tx, orgId, input.sessionId, input.visitorId, identity);
    }
    await this.assertSessionOwnedBy(tx, orgId, channel.id, input.sessionId, identity);

    const ingestShape: WidgetIngestInputT = {
      channelId: input.channelId,
      sessionId: input.sessionId,
      visitorId: input.visitorId,
      verifiedExternalId: input.verifiedExternalId,
      userHash: input.userHash,
      visitor: input.visitor,
      url: input.url,
      locale: input.locale,
      messages: [],
    };

    const endUser = await this.findOrCreateEndUser(tx, orgId, ingestShape, identity);
    const contact = await this.findOrCreateContact(tx, orgId, ingestShape, identity, endUser.id);

    const existing = await tx
      .select({
        id: schema.convConversations.id,
        displayId: schema.convConversations.displayId,
        metadata: schema.convConversations.metadata,
      })
      .from(schema.convConversations)
      .where(
        and(
          eq(schema.convConversations.orgId, orgId),
          eq(schema.convConversations.channelId, channel.id),
          sql`${schema.convConversations.metadata}->>'sessionId' = ${input.sessionId}`,
        ),
      )
      .limit(1);

    if (existing[0]) {
      return {
        conversationId: existing[0].id,
        displayId: existing[0].displayId,
        contactId: contact.id,
      };
    }

    const next = await tx.execute<{ next: number } & Record<string, unknown>>(
      sql`SELECT conv_next_display_id(${orgId}) AS next`,
    );
    const displayId = next[0]!.next;
    const meta: Record<string, unknown> = { sessionId: input.sessionId, pendingGreeting: true };
    if (input.url) meta.url = input.url;
    const [created] = await tx
      .insert(schema.convConversations)
      .values({
        orgId,
        displayId,
        channelId: channel.id,
        contactId: contact.id,
        endUserId: endUser.id,
        status: 'open',
        agentMode: channel.defaultAgentMode,
        unengaged: true,
        metadata: meta,
        lastMessageAt: new Date(),
      })
      .returning({
        id: schema.convConversations.id,
        displayId: schema.convConversations.displayId,
      });

    await this.webhooks.emit({
      type: 'conversation.created',
      payload: { conversationId: created!.id, displayId: created!.displayId, channelId: channel.id },
    });
    await this.webhooks.emit({
      type: 'conversation.greet_requested',
      payload: {
        conversationId: created!.id,
        endUserId: endUser.id,
        channelId: channel.id,
      },
    });

    return {
      conversationId: created!.id,
      displayId: created!.displayId,
      contactId: contact.id,
    };
  }

  private async assertSessionOwnedBy(
    tx: Tx,
    orgId: string,
    channelId: string,
    sessionId: string,
    identity: IdentityResolution,
  ): Promise<void> {
    const [conv] = await tx
      .select({ contactId: schema.convConversations.contactId })
      .from(schema.convConversations)
      .where(
        and(
          eq(schema.convConversations.orgId, orgId),
          eq(schema.convConversations.channelId, channelId),
          sql`${schema.convConversations.metadata}->>'sessionId' = ${sessionId}`,
        ),
      )
      .limit(1);
    if (conv?.contactId) {
      await assertContactIdentityOwnership(
        tx,
        conv.contactId,
        identity,
        'conversation_identity_mismatch',
      );
    }
  }

  private async loadAssistantName(tx: Tx, orgId: string): Promise<string | null> {
    const [row] = await tx
      .select({ name: schema.assistants.name })
      .from(schema.assistants)
      .where(eq(schema.assistants.orgId, orgId))
      .limit(1);
    return row?.name?.trim() || null;
  }

  private async loadReadsForEndUser(
    tx: Tx,
    messageIds: string[],
    endUserId: string,
  ): Promise<Map<string, Date>> {
    if (messageIds.length === 0) return new Map();
    const rows = await tx
      .select({
        messageId: schema.convMessageReads.messageId,
        readAt: schema.convMessageReads.readAt,
      })
      .from(schema.convMessageReads)
      .where(
        and(
          eq(schema.convMessageReads.endUserId, endUserId),
          inArray(schema.convMessageReads.messageId, messageIds),
        ),
      );
    const out = new Map<string, Date>();
    for (const r of rows) {
      out.set(r.messageId, r.readAt instanceof Date ? r.readAt : new Date(r.readAt));
    }
    return out;
  }

  private async loadUserNames(tx: Tx, userIds: string[]): Promise<Map<string, string>> {
    if (userIds.length === 0) return new Map();
    const rows = await tx
      .select({ id: schema.users.id, name: schema.users.name, email: schema.users.email })
      .from(schema.users)
      .where(inArray(schema.users.id, userIds));
    const out = new Map<string, string>();
    for (const r of rows) {
      const display = r.name?.trim() || r.email.split('@')[0] || 'Agent';
      out.set(r.id, display);
    }
    return out;
  }

  private async loadUnreadCounts(tx: Tx, conversationIds: string[]): Promise<Map<string, number>> {
    if (conversationIds.length === 0) return new Map();
    const m = schema.convMessages;
    const rows = await tx
      .select({ conversationId: m.conversationId, unread: sql<number>`count(*)::int` })
      .from(m)
      .where(
        and(
          inArray(m.conversationId, conversationIds),
          inArray(m.authorType, ['agent', 'user']),
          eq(m.internal, false),
          sql`NOT EXISTS (SELECT 1 FROM conv_message_reads r WHERE r.message_id = ${m.id})`,
        ),
      )
      .groupBy(m.conversationId);
    return new Map(rows.map((r) => [r.conversationId, r.unread]));
  }

  private async loadLatestVisiblePreviews(
    tx: Tx,
    conversationIds: string[],
  ): Promise<Map<string, { lastBody: string; firstUserBody: string | null }>> {
    if (conversationIds.length === 0) return new Map();
    const rows = await tx
      .select({
        conversationId: schema.convMessages.conversationId,
        body: schema.convMessages.body,
        authorType: schema.convMessages.authorType,
        createdAt: schema.convMessages.createdAt,
        metadata: schema.convMessages.metadata,
      })
      .from(schema.convMessages)
      .where(
        and(
          inArray(schema.convMessages.conversationId, conversationIds),
          eq(schema.convMessages.internal, false),
        ),
      )
      .orderBy(asc(schema.convMessages.createdAt));

    const out = new Map<string, { lastBody: string; firstUserBody: string | null }>();
    for (const r of rows) {
      if (r.metadata.voiceNoSpeech === true) continue;
      const cur = out.get(r.conversationId) ?? { lastBody: '', firstUserBody: null as string | null };
      cur.lastBody = singleLinePreview(r.body);
      if (cur.firstUserBody === null && r.authorType === 'end_user') {
        cur.firstUserBody = singleLinePreview(r.body);
      }
      out.set(r.conversationId, cur);
    }
    return out;
  }

  private async ingestInTx(
    tx: Tx,
    orgId: string,
    input: WidgetIngestInputT,
    requestContext: { origin?: string },
  ): Promise<WidgetIngestResult> {
    const channel = await this.loadChannel(tx, orgId, input.channelId);
    const channelConfig = WidgetChannelConfig.parse(channel.config);
    enforceOriginAllowlist(channelConfig, requestContext.origin);
    const identity = verifyIdentity(channelConfig, {
      verifiedExternalId: input.verifiedExternalId,
      userHash: input.userHash,
      verifiedEmail: input.verifiedEmail,
    });
    if (identity.mode === 'verified') {
      await this.claimAnonymousIdentityInTx(tx, orgId, input.sessionId, input.visitorId, identity);
    }
    await this.assertSessionOwnedBy(tx, orgId, channel.id, input.sessionId, identity);
    const endUser = await this.findOrCreateEndUser(tx, orgId, input, identity);
    const signedEmail =
      identity.mode === 'verified' && identity.email
        ? await this.bindSignedEmail(tx, orgId, endUser.id, identity.email)
        : null;
    if (identity.mode === 'verified') await linkEndUserContact(tx, orgId, endUser.id, signedEmail);
    const contact = await this.findOrCreateContact(tx, orgId, input, identity, endUser.id);

    const conv = await this.findOrCreateConversation(
      tx,
      orgId,
      channel,
      contact.id,
      endUser.id,
      input,
    );

    const priorEndUser = await tx
      .select({ id: schema.convMessages.id })
      .from(schema.convMessages)
      .where(
        and(
          eq(schema.convMessages.conversationId, conv.id),
          eq(schema.convMessages.authorType, 'end_user'),
        ),
      )
      .limit(1);
    const hadEndUserBefore = !!priorEndUser[0];

    let inserted = 0;
    let skipped = 0;
    const events: Array<{ messageId: string; authorType: string }> = [];
    for (const msg of input.messages) {
      const meta: Record<string, unknown> = { sessionId: input.sessionId };
      if (msg.providerMessageId) meta.providerMessageId = msg.providerMessageId;
      if (msg.inReplyTo) meta.inReplyTo = msg.inReplyTo;
      if (input.url) meta.url = input.url;
      if (input.providerThreadId) meta.providerThreadId = input.providerThreadId;

      const authorType = 'end_user';
      const authorId = contact.id;

      let insertedId: string | null = null;
      let dup = false;
      const scrubbed = await this.redaction.apply(tx, orgId, {
        body: msg.body,
        bodyHtml: msg.bodyHtml ?? null,
        metadata: meta,
      });
      try {
        await tx.transaction(async (sp) => {
          const inserts = await sp
            .insert(schema.convMessages)
            .values({
              orgId,
              conversationId: conv.id,
              authorType,
              authorId,
              body: scrubbed.fields.body,
              bodyHtml: scrubbed.fields.bodyHtml ?? null,
              internal: false,
              metadata: {
                ...stampDetections(scrubbed.fields.metadata ?? {}, scrubbed.detected),
                ...(signedEmail ? provenSenderMetadata('pass', signedEmail) : {}),
              },
              createdAt: msg.at ?? undefined,
            })
            .returning({ id: schema.convMessages.id });
          insertedId = inserts[0]!.id;
        });
      } catch (err) {
        if (isUniqueViolation(err)) {
          dup = true;
        } else {
          throw err;
        }
      }
      if (dup) {
        skipped += 1;
        continue;
      }
      const messageId = insertedId!;
      if (msg.attachmentIds.length > 0) {
        const linked = await this.attachments.attachToMessage({
          messageId,
          conversationId: conv.id,
          attachmentIds: msg.attachmentIds,
          sessionId: input.sessionId,
        });
        await tx
          .update(schema.convMessages)
          .set({ attachments: this.attachments.projectForMessage(linked) })
          .where(eq(schema.convMessages.id, messageId));
      }
      events.push({ messageId, authorType });
      inserted += 1;
    }

    if (inserted > 0) {
      await tx
        .update(schema.convConversations)
        .set({ lastMessageAt: new Date(), updatedAt: new Date() })
        .where(eq(schema.convConversations.id, conv.id));

      const hasVisitorMessage = events.some((e) => e.authorType === 'end_user');
      if (hasVisitorMessage) await markConversationEngaged(tx, conv.id);
      if (hasVisitorMessage && (await reopenClosedConversation(tx, conv.id))) {
        await this.webhooks.emit({
          type: 'conversation.status_changed',
          payload: { conversationId: conv.id, status: 'open' },
        });
      }
      if (hasVisitorMessage) {
        await raiseAttentionWhenAgentIsOff(tx, conv.id);
      }
    }

    for (const ev of events) {
      const type =
        ev.authorType === 'end_user'
          ? 'conversation.message.received'
          : 'conversation.message.sent';
      await this.webhooks.emit({
        type,
        payload: {
          conversationId: conv.id,
          messageId: ev.messageId,
          authorType: ev.authorType,
          internal: false,
        },
      });
    }

    if (!hadEndUserBefore && inserted > 0) {
      await this.curatorJobs.enqueue(
        buildSetTopicAndTitleJob({ conversationId: conv.id, channelType: 'chat' }),
      );
    }

    return {
      conversationId: conv.id,
      displayId: conv.displayId,
      contactId: contact.id,
      inserted,
      skipped,
    };
  }

  private async loadChannel(
    tx: Tx,
    orgId: string,
    channelId: string,
  ): Promise<typeof schema.convChannels.$inferSelect> {
    return loadWidgetChannel(tx, orgId, channelId);
  }

  private async findOrCreateEndUser(
    tx: Tx,
    orgId: string,
    input: WidgetIngestInputT,
    identity: IdentityResolution,
  ): Promise<typeof schema.endUsers.$inferSelect> {
    const anonKey = input.visitorId ?? input.sessionId;
    const externalId =
      identity.mode === 'verified' ? identity.externalId : `anon:${anonKey}`;
    const existing = await tx
      .select()
      .from(schema.endUsers)
      .where(and(eq(schema.endUsers.orgId, orgId), eq(schema.endUsers.externalId, externalId)))
      .limit(1);
    let endUser: typeof schema.endUsers.$inferSelect;
    if (existing[0]) {
      const currentLocale = (existing[0].metadata as { locale?: string } | null)?.locale ?? null;
      const patch: Record<string, unknown> = {};
      const metadataPatch: Record<string, unknown> = {};
      if (input.locale && currentLocale !== input.locale) metadataPatch.locale = input.locale;

      const visitorName = input.visitor?.name?.trim();
      if (visitorName && !existing[0].name) patch.name = visitorName;

      const visitorEmail = input.visitor?.email?.trim().toLowerCase();
      if (
        visitorEmail &&
        !existing[0].email &&
        !(await emailBelongsToAnotherEndUser(tx, orgId, visitorEmail, existing[0].id))
      ) {
        patch.email = visitorEmail;
        metadataPatch.emailSource = VISITOR_EMAIL_SOURCE;
      }

      if (Object.keys(metadataPatch).length > 0) {
        patch.metadata = sql`COALESCE(${schema.endUsers.metadata}, '{}'::jsonb) || ${JSON.stringify(metadataPatch)}::jsonb`;
      }
      if (Object.keys(patch).length > 0) {
        const [updated] = await tx
          .update(schema.endUsers)
          .set(patch)
          .where(eq(schema.endUsers.id, existing[0].id))
          .returning();
        endUser = updated!;
      } else {
        endUser = existing[0];
      }
    } else {
      const baseMetadata: Record<string, unknown> =
        identity.mode === 'verified'
          ? {}
          : {
              anonymous: true,
              sessionId: input.sessionId,
              ...(input.visitorId ? { visitorId: input.visitorId } : {}),
            };
      if (input.locale) baseMetadata.locale = input.locale;
      const offeredEmail = input.visitor?.email?.trim().toLowerCase() ?? null;
      const visitorEmail =
        offeredEmail && !(await emailBelongsToAnotherEndUser(tx, orgId, offeredEmail, ''))
          ? offeredEmail
          : null;
      if (visitorEmail) baseMetadata.emailSource = VISITOR_EMAIL_SOURCE;
      const [created] = await tx
        .insert(schema.endUsers)
        .values({
          orgId,
          externalId,
          email: visitorEmail,
          name: input.visitor?.name ?? null,
          metadata: baseMetadata,
        })
        .returning();
      endUser = created!;
    }

    if (input.visitorId) {
      await linkVisitorToEndUser(tx, orgId, input.visitorId, endUser.id);
    }
    return endUser;
  }

  private async findOrCreateContact(
    tx: Tx,
    orgId: string,
    input: WidgetIngestInputT,
    identity: IdentityResolution,
    endUserId: string,
  ): Promise<typeof schema.convContacts.$inferSelect> {
    if (identity.mode === 'verified') {
      const verifiedRows = await tx
        .select()
        .from(schema.convContacts)
        .where(
          and(
            eq(schema.convContacts.orgId, orgId),
            sql`${schema.convContacts.metadata}->>'externalId' = ${identity.externalId}`,
          ),
        )
        .limit(1);
      if (verifiedRows[0]) {
        const patch: Record<string, unknown> = {};
        if (input.visitor?.name && !verifiedRows[0].name) patch.name = input.visitor.name;
        const verifiedEmail = input.visitor?.email?.trim().toLowerCase();
        if (verifiedEmail && !verifiedRows[0].email) patch.email = verifiedEmail;
        if (!verifiedRows[0].endUserId) patch.endUserId = endUserId;
        if (Object.keys(patch).length > 0) {
          await tx
            .update(schema.convContacts)
            .set({ ...patch, updatedAt: new Date() })
            .where(eq(schema.convContacts.id, verifiedRows[0].id));
        }
        return verifiedRows[0];
      }
      const lowerEmailV = input.visitor?.email?.trim().toLowerCase();
      const [created] = await tx
        .insert(schema.convContacts)
        .values({
          orgId,
          endUserId,
          email: lowerEmailV ?? null,
          name: input.visitor?.name ?? null,
          metadata: {
            ...withoutIdentityClaim(input.visitor?.metadata),
            sessionId: input.sessionId,
            externalId: identity.externalId,
          },
        })
        .returning();
      return created!;
    }

    const lowerEmail = input.visitor?.email?.trim().toLowerCase();
    if (lowerEmail) {
      const existing = await tx
        .select()
        .from(schema.convContacts)
        .where(
          and(
            eq(schema.convContacts.orgId, orgId),
            eq(schema.convContacts.email, lowerEmail),
            eq(schema.convContacts.endUserId, endUserId),
            sql`${schema.convContacts.metadata} ? 'sessionId'`,
          ),
        )
        .limit(1);
      if (existing[0] && identityOwnsContact(contactExternalIdOf(existing[0].metadata), undefined)) {
        const patch: Record<string, unknown> = {};
        if (input.visitor?.name && !existing[0].name) patch.name = input.visitor.name;
        if (Object.keys(patch).length > 0) {
          await tx
            .update(schema.convContacts)
            .set({ ...patch, updatedAt: new Date() })
            .where(eq(schema.convContacts.id, existing[0].id));
        }
        return existing[0];
      }
    }
    const sessionRows = await tx
      .select()
      .from(schema.convContacts)
      .where(
        and(
          eq(schema.convContacts.orgId, orgId),
          sql`${schema.convContacts.metadata}->>'sessionId' = ${input.sessionId}`,
        ),
      )
      .limit(1);
    if (sessionRows[0]) {
      if (!identityOwnsContact(contactExternalIdOf(sessionRows[0].metadata), undefined)) {
        throw new ForbiddenException('conversation_identity_mismatch');
      }
      const patch: Record<string, unknown> = {};
      if (input.visitor?.name && !sessionRows[0].name) patch.name = input.visitor.name;
      if (lowerEmail && !sessionRows[0].email) patch.email = lowerEmail;
      if (!sessionRows[0].endUserId) patch.endUserId = endUserId;
      if (Object.keys(patch).length > 0) {
        await tx
          .update(schema.convContacts)
          .set({ ...patch, updatedAt: new Date() })
          .where(eq(schema.convContacts.id, sessionRows[0].id));
      }
      return sessionRows[0];
    }

    const [created] = await tx
      .insert(schema.convContacts)
      .values({
        orgId,
        endUserId,
        email: lowerEmail ?? null,
        name: input.visitor?.name ?? null,
        metadata: { ...withoutIdentityClaim(input.visitor?.metadata), sessionId: input.sessionId },
      })
      .returning();
    return created!;
  }

  private async findOrCreateConversation(
    tx: Tx,
    orgId: string,
    channel: { id: string; defaultAgentMode: string },
    contactId: string,
    endUserId: string,
    input: WidgetIngestInputT,
  ): Promise<{ id: string; displayId: number }> {
    const existing = await tx
      .select({ id: schema.convConversations.id, displayId: schema.convConversations.displayId, endUserId: schema.convConversations.endUserId })
      .from(schema.convConversations)
      .where(
        and(
          eq(schema.convConversations.orgId, orgId),
          eq(schema.convConversations.channelId, channel.id),
          sql`${schema.convConversations.metadata}->>'sessionId' = ${input.sessionId}`,
        ),
      )
      .limit(1);
    if (existing[0]) {
      if (!existing[0].endUserId) {
        await tx
          .update(schema.convConversations)
          .set({ endUserId, updatedAt: new Date() })
          .where(eq(schema.convConversations.id, existing[0].id));
      }
      return { id: existing[0].id, displayId: existing[0].displayId };
    }

    const next = await tx.execute<{ next: number } & Record<string, unknown>>(
      sql`SELECT conv_next_display_id(${orgId}) AS next`,
    );
    const displayId = next[0]!.next;
    const [created] = await tx
      .insert(schema.convConversations)
      .values({
        orgId,
        displayId,
        channelId: channel.id,
        contactId,
        endUserId,
        status: 'open',
        agentMode: channel.defaultAgentMode,
        metadata: { sessionId: input.sessionId, ...(input.providerThreadId ? { providerThreadId: input.providerThreadId } : {}) },
        lastMessageAt: new Date(),
      })
      .returning({
        id: schema.convConversations.id,
        displayId: schema.convConversations.displayId,
      });

    await this.webhooks.emit({
      type: 'conversation.created',
      payload: { conversationId: created!.id, displayId: created!.displayId, channelId: channel.id },
    });
    return created!;
  }

  async identify(
    orgId: string,
    input: {
      channelId: string;
      sessionId: string;
      visitorId?: string;
      verifiedExternalId: string;
      userHash: string;
      verifiedEmail?: string;
    },
    requestContext: { origin?: string } = {},
  ): Promise<{ endUserId: string; contactId: string | null }> {
    const ctx = getCurrentContext();
    await ctx.db.execute(sql`SELECT set_config('app.bypass_rls', 'on', true)`);
    const tx = ctx.db as Tx;

    const channel = await this.loadChannel(tx, orgId, input.channelId);
    const channelConfig = WidgetChannelConfig.parse(channel.config);
    enforceOriginAllowlist(channelConfig, requestContext.origin);
    const identity = verifyIdentity(channelConfig, {
      verifiedExternalId: input.verifiedExternalId,
      userHash: input.userHash,
      verifiedEmail: input.verifiedEmail,
    });
    if (identity.mode !== 'verified') {
      throw new ForbiddenException('identity_required');
    }

    const result = await this.claimAnonymousIdentityInTx(
      tx,
      orgId,
      input.sessionId,
      input.visitorId,
      identity,
    );
    const signedEmail = identity.email
      ? await this.bindSignedEmail(tx, orgId, result.endUserId, identity.email)
      : null;
    await linkEndUserContact(tx, orgId, result.endUserId, signedEmail);
    return result;
  }

  private async claimAnonymousIdentityInTx(
    tx: Tx,
    orgId: string,
    sessionId: string,
    visitorId: string | undefined,
    identity: { mode: 'verified'; externalId: string },
  ): Promise<{ endUserId: string; contactId: string | null }> {
    const verifiedEndUserId = await this.findOrCreateVerifiedEndUser(tx, orgId, identity.externalId);

    if (visitorId) {
      await linkVisitorToEndUser(tx, orgId, visitorId, verifiedEndUserId);
    }

    const sessionContacts = await tx
      .select({
        id: schema.convContacts.id,
        endUserId: schema.convContacts.endUserId,
        metadata: schema.convContacts.metadata,
      })
      .from(schema.convContacts)
      .where(
        and(
          eq(schema.convContacts.orgId, orgId),
          sql`${schema.convContacts.metadata}->>'sessionId' = ${sessionId}`,
        ),
      )
      .limit(1);

    const sessionContact = sessionContacts[0];
    if (!sessionContact) {
      return { endUserId: verifiedEndUserId, contactId: null };
    }

    const existingExternalId = (sessionContact.metadata as { externalId?: string } | null)
      ?.externalId;
    const isAnonymous = !existingExternalId || existingExternalId.startsWith('anon:');
    if (!isAnonymous && existingExternalId === identity.externalId) {
      return { endUserId: verifiedEndUserId, contactId: sessionContact.id };
    }
    if (!isAnonymous) {
      throw new ForbiddenException('session_already_claimed');
    }

    const [verifiedIdentity] = await tx
      .select({ name: schema.endUsers.name, email: schema.endUsers.email })
      .from(schema.endUsers)
      .where(eq(schema.endUsers.id, verifiedEndUserId))
      .limit(1);

    await tx
      .update(schema.convContacts)
      .set({
        endUserId: verifiedEndUserId,
        name: sql`COALESCE(${schema.convContacts.name}, ${verifiedIdentity?.name ?? null})`,
        email: sql`COALESCE(${schema.convContacts.email}, ${verifiedIdentity?.email ?? null})`,
        metadata: sql`COALESCE(${schema.convContacts.metadata}, '{}'::jsonb) || ${JSON.stringify({ externalId: identity.externalId })}::jsonb`,
        updatedAt: new Date(),
      })
      .where(eq(schema.convContacts.id, sessionContact.id));

    await tx
      .update(schema.convConversations)
      .set({ endUserId: verifiedEndUserId, updatedAt: new Date() })
      .where(
        and(
          eq(schema.convConversations.orgId, orgId),
          eq(schema.convConversations.contactId, sessionContact.id),
        ),
      );

    if (sessionContact.endUserId && sessionContact.endUserId !== verifiedEndUserId) {
      await tx
        .update(schema.convMessageReads)
        .set({ endUserId: verifiedEndUserId })
        .where(
          and(
            eq(schema.convMessageReads.orgId, orgId),
            eq(schema.convMessageReads.endUserId, sessionContact.endUserId),
            sql`${schema.convMessageReads.messageId} NOT IN (
              SELECT ${schema.convMessageReads.messageId}
              FROM ${schema.convMessageReads}
              WHERE ${schema.convMessageReads.endUserId} = ${verifiedEndUserId}
            )`,
          ),
        );

      await tx
        .delete(schema.endUsers)
        .where(
          and(
            eq(schema.endUsers.orgId, orgId),
            eq(schema.endUsers.id, sessionContact.endUserId),
            sql`${schema.endUsers.externalId} LIKE 'anon:%'`,
          ),
        );
    }

    return { endUserId: verifiedEndUserId, contactId: sessionContact.id };
  }

  private async bindSignedEmail(
    tx: Tx,
    orgId: string,
    endUserId: string,
    email: string,
  ): Promise<string | null> {
    const [row] = await tx
      .select({ email: schema.endUsers.email, metadata: schema.endUsers.metadata })
      .from(schema.endUsers)
      .where(eq(schema.endUsers.id, endUserId))
      .limit(1);
    if (!row) return null;
    const current = row.email?.trim().toLowerCase() ?? null;
    if (current && current !== email && !isSelfReportedIdentity({ email: current, metadata: row.metadata })) {
      return null;
    }
    if (current !== email && !(await freeEmailForAttestation(tx, orgId, email, endUserId))) {
      return null;
    }
    await tx
      .update(schema.endUsers)
      .set({
        email,
        metadata: sql`COALESCE(${schema.endUsers.metadata}, '{}'::jsonb) || ${JSON.stringify({ emailSource: ORG_ATTESTED_EMAIL_SOURCE })}::jsonb`,
        updatedAt: new Date(),
      })
      .where(eq(schema.endUsers.id, endUserId));
    return email;
  }

  private async findOrCreateVerifiedEndUser(
    tx: Tx,
    orgId: string,
    externalId: string,
  ): Promise<string> {
    const existing = await tx
      .select({ id: schema.endUsers.id })
      .from(schema.endUsers)
      .where(and(eq(schema.endUsers.orgId, orgId), eq(schema.endUsers.externalId, externalId)))
      .limit(1);
    if (existing[0]) return existing[0].id;
    const [created] = await tx
      .insert(schema.endUsers)
      .values({ orgId, externalId })
      .returning({ id: schema.endUsers.id });
    return created!.id;
  }
}

function firstWord(name: string | null | undefined): string | null {
  const trimmed = name?.trim();
  if (!trimmed) return null;
  return trimmed.split(/\s+/)[0]!;
}

function normalizeRole(authorType: string): WidgetListedMessage['role'] {
  if (authorType === 'end_user') return 'end_user';
  if (authorType === 'agent' || authorType === 'user') return 'agent';
  return 'system';
}

function authorKindFor(authorType: string): WidgetListedMessage['authorKind'] {
  if (authorType === 'user') return 'human';
  if (authorType === 'agent') return 'ai';
  return null;
}

function toWidgetAttachment(dto: AttachmentDto): WidgetListedAttachment {
  return {
    id: dto.id,
    name: dto.name,
    mime: dto.mime,
    sizeBytes: dto.sizeBytes,
    width: dto.width,
    height: dto.height,
    url: dto.url,
    thumbnailUrl: dto.thumbnailUrl,
    deleted: dto.deleted,
  };
}

function visibleAttachments(
  dtos: AttachmentDto[] | undefined,
): { attachments?: WidgetListedAttachment[] } {
  if (!dtos || dtos.length === 0) return {};
  return { attachments: dtos.map(toWidgetAttachment) };
}

function visibleComponents(
  authorType: string,
  metadata: Record<string, unknown> | null,
): { components?: MessageComponent[] } {
  if (authorType !== 'agent' && authorType !== 'user') return {};
  if (!metadata) return {};
  const components = parseMessageComponents(metadata.components);
  return components ? { components } : {};
}

function singleLinePreview(body: string): string {
  const flat = body.replace(/\s+/g, ' ').trim();
  return flat.length > 140 ? flat.slice(0, 139).trimEnd() + '…' : flat;
}

function isUniqueViolation(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const direct = (err as { code?: unknown }).code;
  if (direct === '23505') return true;
  const cause = (err as { cause?: unknown }).cause;
  if (cause && typeof cause === 'object' && (cause as { code?: unknown }).code === '23505') {
    return true;
  }
  return false;
}

export function enforceOriginAllowlist(
  channelConfig: { originAllowlist: string[] },
  origin: string | undefined,
): void {
  const list = channelConfig.originAllowlist ?? [];
  if (list.length === 0) {
    if (requireWidgetAllowlist()) {
      throw new ForbiddenException('origin_allowlist_required');
    }
    return;
  }
  if (!origin) throw new ForbiddenException('origin_required');
  const allowed = list.some((entry) => originMatches(entry, origin));
  if (!allowed) throw new ForbiddenException('origin_not_allowed');
}

export function requireWidgetAllowlist(): boolean {
  return parseEnvBool({ name: 'MUNIN_WIDGET_REQUIRE_ALLOWLIST', default: true });
}

export async function loadWidgetChannel(
  tx: Tx,
  orgId: string,
  channelId: string,
): Promise<typeof schema.convChannels.$inferSelect> {
  const rows = await tx
    .select()
    .from(schema.convChannels)
    .where(and(eq(schema.convChannels.id, channelId), eq(schema.convChannels.orgId, orgId)))
    .limit(1);
  const channel = rows[0];
  if (!channel) throw new NotFoundException(`channel ${channelId} not found`);
  if (channel.type !== 'chat') {
    throw new BadRequestException(`channel ${channelId} is not a chat channel`);
  }
  if (!channel.active) {
    throw new ForbiddenException(`channel ${channelId} is inactive`);
  }
  const parsed = WidgetChannelConfig.safeParse(channel.config);
  if (!parsed.success) {
    throw new BadRequestException(`channel ${channelId} is not configured as a widget channel`);
  }
  return channel;
}

async function emailBelongsToAnotherEndUser(
  tx: Tx,
  orgId: string,
  email: string,
  endUserId: string,
): Promise<boolean> {
  const rows = await tx
    .select({ id: schema.endUsers.id })
    .from(schema.endUsers)
    .where(
      and(
        eq(schema.endUsers.orgId, orgId),
        sql`lower(${schema.endUsers.email}) = ${email}`,
        sql`${schema.endUsers.id} <> ${endUserId}`,
      ),
    )
    .limit(1);
  return rows.length > 0;
}

function originMatches(allowlistEntry: string, origin: string): boolean {
  try {
    const a = new URL(allowlistEntry).origin;
    const b = new URL(origin).origin;
    return a === b;
  } catch {
    return false;
  }
}

export async function assertContactIdentityOwnership(
  tx: Tx,
  contactId: string,
  identity: IdentityResolution,
  errorCode: string,
): Promise<void> {
  const [row] = await tx
    .select({ metadata: schema.convContacts.metadata })
    .from(schema.convContacts)
    .where(eq(schema.convContacts.id, contactId))
    .limit(1);
  if (!identityOwnsContact(contactExternalIdOf(row?.metadata), verifiedExternalIdOf(identity))) {
    throw new ForbiddenException(errorCode);
  }
}

export async function assertWidgetContact(
  tx: Tx,
  contactId: string,
  session: { sessionId: string; endUserId: string | null; identity: IdentityResolution },
): Promise<void> {
  if (session.identity.mode === 'verified') return;
  const [row] = await tx
    .select({ metadata: schema.convContacts.metadata, endUserId: schema.convContacts.endUserId })
    .from(schema.convContacts)
    .where(eq(schema.convContacts.id, contactId))
    .limit(1);
  const contactSessionId = row?.metadata?.sessionId;
  if (contactSessionId === session.sessionId) return;
  const sameVisitor = session.endUserId !== null && row?.endUserId === session.endUserId;
  if (typeof contactSessionId === 'string' && sameVisitor) return;
  throw new ForbiddenException('session_not_owned');
}

export function identityOwnsContact(
  contactExternalId: unknown,
  verifiedExternalId: string | undefined,
): boolean {
  const claimedBy =
    typeof contactExternalId === 'string' &&
    contactExternalId.length > 0 &&
    !contactExternalId.startsWith('anon:')
      ? contactExternalId
      : null;
  return verifiedExternalId ? claimedBy === verifiedExternalId : claimedBy === null;
}

export function verifiedExternalIdOf(identity: IdentityResolution): string | undefined {
  return identity.mode === 'verified' ? identity.externalId : undefined;
}

function contactExternalIdOf(metadata: unknown): unknown {
  return (metadata as { externalId?: unknown } | null | undefined)?.externalId;
}

function withoutIdentityClaim(
  metadata: Record<string, unknown> | undefined,
): Record<string, unknown> {
  if (!metadata) return {};
  const rest = { ...metadata };
  delete rest.externalId;
  return rest;
}

export function verifyIdentity(
  channelConfig: { identityVerificationSecret?: string; requireVerifiedIdentity: boolean },
  input: { verifiedExternalId?: string; userHash?: string; verifiedEmail?: string },
): IdentityResolution {
  const hasExt = !!input.verifiedExternalId;
  const hasHash = !!input.userHash;

  if (hasExt !== hasHash || (!!input.verifiedEmail && !hasExt)) {
    throw new ForbiddenException('identity_partial');
  }

  if (hasExt && hasHash) {
    if (!channelConfig.identityVerificationSecret) {
      throw new ForbiddenException('identity_verification_failed');
    }
    const email = input.verifiedEmail?.trim().toLowerCase();
    const payload = email
      ? widgetIdentityHashPayload({ externalId: input.verifiedExternalId!, email })
      : input.verifiedExternalId!;
    const ok = verifyHmac(
      payload,
      channelConfig.identityVerificationSecret,
      input.userHash!.toLowerCase(),
    );
    if (!ok) throw new ForbiddenException('identity_verification_failed');
    return email
      ? { mode: 'verified', externalId: input.verifiedExternalId!, email }
      : { mode: 'verified', externalId: input.verifiedExternalId! };
  }

  if (channelConfig.requireVerifiedIdentity) {
    throw new ForbiddenException('identity_required');
  }
  return { mode: 'anonymous' };
}
