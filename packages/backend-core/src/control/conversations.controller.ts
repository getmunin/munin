import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Query,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { getCurrentContext } from '@getmunin/core';
import { MessageComponentsSchema } from '@getmunin/types';
import { ConvAttachmentsService } from '../modules/conv/attachments/conv-attachments.service.ts';
import {
  EmailConversationStarter,
  StartEmailConversationInput,
  type StartedEmailConversation,
} from '../modules/conv/email/email-conversation-starter.service.ts';
import {
  ConvTranslationService,
  type ConversationTranslations,
  type LanguageDetectionSample,
  type PendingTranslations,
} from '../modules/conv/conv-translation.service.ts';
import {
  CONV_ATTACHMENT_BYTES_MAX,
  CONV_ATTACHMENT_PER_MESSAGE_MAX,
} from '../modules/conv/attachments/conv-attachments.constants.ts';
import type {
  AttachmentDto,
  AttachmentUploadHandle,
} from '../modules/conv/attachments/conv-attachments.types.ts';
import { AuthGuard } from '../common/auth/auth.guard.ts';
import { AdmitAdminKeyScope, AllowMember, ControlPlaneGuard } from '../common/auth/control-plane.guard.ts';
import { TenancyInterceptor } from '../common/tenancy/tenancy.interceptor.ts';
import { AuditInterceptor } from '../common/audit/audit.interceptor.ts';
import { RoleGuard } from './role.guard.ts';
import { RequireRole } from './role.decorator.ts';
import {
  ConversationClaimsService,
  ClaimedByOtherError,
} from '../modules/conv/conv.claims.service.ts';
import {
  ConvAutomationService,
  type TopicAutomationSummary,
} from '../modules/conv/conv-automation.service.ts';
import {
  ConvService,
  ConvInvalidError,
  AgentReplyRaceError,
  AgentSendNotAutoError,
  AGENT_MODES,
  GreetSupersededError,
  HandoverActiveError,
  STATUSES,
  SUPPRESSED_REASON_FILTERS,
  CHANNEL_TYPES,
  type ChannelType,
  type ConversationStatus,
  type SuppressedReasonFilter,
  type ConversationDetail,
  type ConversationQueueCounts,
  type ConversationQueueItem,
  type ConversationSummary,
  type MessageDto,
} from '../modules/conv/conv.service.ts';

const StatusSchema = z.enum(STATUSES);
const SuppressedReasonFilterSchema = z.enum(SUPPRESSED_REASON_FILTERS);
const ChannelTypeSchema = z.enum(CHANNEL_TYPES);
const AgentModeSchema = z.enum(AGENT_MODES);

class SetAgentModeBody extends createZodDto(z.object({ mode: AgentModeSchema })) {}

class SetTopicAgentModeBody extends createZodDto(
  z.object({
    mode: AgentModeSchema.nullable(),
    promoteThresholdPct: z.number().int().min(50).max(100).optional(),
  }),
) {}

class StartEmailConversationBody extends createZodDto(StartEmailConversationInput) {}

class SendReplyBody extends createZodDto(
  z.object({
    body: z.string().min(1).max(50_000),
    internal: z.boolean().optional(),
    inReplyToId: z.string().optional(),
    preserveAttention: z.boolean().optional(),
    sinceMessageId: z.string().optional(),
    greeting: z.boolean().optional(),
    claim: z.boolean().optional(),
    totalTokens: z.number().int().nonnegative().optional(),
    components: MessageComponentsSchema.optional(),
    fromDraftId: z.string().min(1).max(64).optional(),
    attachmentIds: z
      .array(z.string().min(1).max(64))
      .max(CONV_ATTACHMENT_PER_MESSAGE_MAX)
      .optional(),
    translateFrom: z.string().trim().min(2).max(16).optional(),
  }),
) {}

class RequestAttachmentUploadBody extends createZodDto(
  z.object({
    name: z.string().min(1).max(255),
    mime: z.string().min(1).max(120),
    sizeBytes: z.number().int().positive().max(CONV_ATTACHMENT_BYTES_MAX),
  }),
) {}

class RunnerClaimBody extends createZodDto(
  z.object({
    holder: z.string().min(1).max(128),
    leaseSeconds: z.number().int().min(30).max(86_400).optional(),
  }),
) {}

class RunnerReleaseBody extends createZodDto(
  z.object({
    holder: z.string().min(1).max(128),
  }),
) {}

class AssignConversationBody extends createZodDto(
  z.object({
    assigneeUserId: z.string().nullable(),
  }),
) {}

class ChangeStatusBody extends createZodDto(
  z.object({
    status: StatusSchema,
    snoozeUntil: z.string().datetime().optional(),
  }),
) {}

class RequestHandoverBody extends createZodDto(
  z
    .object({
      reason: z.string().max(500).optional(),
      publicFallbackMessage: z.string().max(2000).optional(),
      postSystemNote: z.boolean().optional(),
    })
    .partial(),
) {}

class SetDraftReplyBody extends createZodDto(
  z.object({
    body: z.string().min(1).max(50_000),
    retrievedDocumentIds: z.array(z.string().min(1).max(64)).max(8).optional(),
    rationale: z.string().min(1).max(2000).optional(),
    toolNames: z.array(z.string().min(1).max(128)).max(24).optional(),
    note: z.string().max(4000).optional(),
    language: z.string().trim().min(2).max(16).optional(),
    components: MessageComponentsSchema.optional(),
  }),
) {}

class RequestDraftBody extends createZodDto(
  z.object({
    note: z.string().max(4000).optional(),
    language: z.string().trim().min(2).max(16).optional(),
  }),
) {}

class SetTopicBody extends createZodDto(
  z.object({
    topicId: z.string().nullable(),
  }),
) {}

class UpdateTopicBody extends createZodDto(
  z.object({
    name: z.string().min(1).max(120).optional(),
    description: z.string().max(600).nullable().optional(),
    color: z.string().max(16).nullable().optional(),
  }),
) {}

class TakeOverBody extends createZodDto(
  z
    .object({
      ttlMinutes: z.number().int().positive().max(240).optional(),
    })
    .partial(),
) {}

interface ConversationListResponse {
  items: ConversationSummary[];
  nextCursor: string | null;
}

interface ConversationQueueResponse {
  items: ConversationQueueItem[];
  nextCursor: string | null;
}

const LanguageTag = z.string().trim().min(2).max(16);

class RequestTranslationBody extends createZodDto(
  z.object({ targetLanguage: LanguageTag }),
) {}

class SaveTranslationsBody extends createZodDto(
  z.object({
    targetLanguage: LanguageTag,
    customerLanguage: LanguageTag.nullable().optional(),
    translations: z
      .array(z.object({ messageId: z.string().min(1).max(64), body: z.string().max(50_000) }))
      .max(500),
    subject: z
      .object({ source: z.string().max(5_000), body: z.string().max(5_000) })
      .nullable()
      .optional(),
  }),
) {}

class SaveCustomerLanguageBody extends createZodDto(
  z.object({ customerLanguage: LanguageTag }),
) {}

interface ConversationDetailResponse extends ConversationDetail {
  claim: { holderType: 'user'; holderId: string; expiresAt: string | null } | null;
  translations?: ConversationTranslations;
}

function parseContactId(raw: unknown): string | undefined {
  if (raw === undefined || raw === '') return undefined;
  if (typeof raw !== 'string') throw new BadRequestException('conv_invalid: contactId must be a single value');
  if (raw.length > 64) throw new BadRequestException('conv_invalid: contactId is too long');
  return raw;
}

@Controller('v1/conversations')
@UseGuards(AuthGuard, ControlPlaneGuard, RoleGuard)
@UseInterceptors(TenancyInterceptor, AuditInterceptor)
@AdmitAdminKeyScope('conv:write')
export class ConversationsController {
  constructor(
    private readonly conv: ConvService,
    private readonly claims: ConversationClaimsService,
    private readonly automation: ConvAutomationService,
    private readonly attachments: ConvAttachmentsService,
    private readonly translation: ConvTranslationService,
    private readonly emailStarter: EmailConversationStarter,
  ) {}

  @Get()
  @AdmitAdminKeyScope('conv:read')
  async list(
    @Query('status') status?: string,
    @Query('excludeStatus') excludeStatus?: string,
    @Query('assigneeUserId') assigneeUserId?: string,
    @Query('topicId') topicId?: string,
    @Query('needsHumanAttention') needsHumanAttention?: string,
    @Query('suppressedReason') suppressedReason?: string,
    @Query('channelType') channelType?: string,
    @Query('since') since?: string,
    @Query('q') q?: string,
    @Query('cursor') cursor?: string,
    @Query('limit') limit?: string,
    @Query('contactId') contactId?: string,
  ): Promise<ConversationListResponse> {
    const query = parseListQuery({
      status,
      excludeStatus,
      needsHumanAttention,
      suppressedReason,
      channelType,
      since,
      q,
      cursor,
      limit,
    });
    const page = await translate(() =>
      this.conv.listConversationsPage({
        ...query,
        assigneeUserId,
        topicId,
        crmContactId: parseContactId(contactId),
      }),
    );
    return {
      items: page.items,
      nextCursor: page.nextCursor ? encodeListCursor(page.nextCursor) : null,
    };
  }

  @Get('queue')
  @AllowMember()
  @AdmitAdminKeyScope('conv:read')
  async queue(
    @Query('status') status?: string,
    @Query('excludeStatus') excludeStatus?: string,
    @Query('assigneeUserId') assigneeUserId?: string,
    @Query('topicId') topicId?: string,
    @Query('needsHumanAttention') needsHumanAttention?: string,
    @Query('suppressedReason') suppressedReason?: string,
    @Query('channelType') channelType?: string,
    @Query('since') since?: string,
    @Query('q') q?: string,
    @Query('cursor') cursor?: string,
    @Query('limit') limit?: string,
    @Query('translateTo') translateTo?: string,
    @Query('contactId') contactId?: string,
  ): Promise<ConversationQueueResponse> {
    const query = parseListQuery({
      status,
      excludeStatus,
      needsHumanAttention,
      suppressedReason,
      channelType,
      since,
      q,
      cursor,
      limit,
    });
    const page = await translate(() =>
      this.conv.listConversationQueuePage({
        ...query,
        assigneeUserId,
        topicId,
        translateTo,
        crmContactId: parseContactId(contactId),
      }),
    );
    return {
      items: page.items,
      nextCursor: page.nextCursor ? encodeListCursor(page.nextCursor) : null,
    };
  }

  @Get('queue/counts')
  @AllowMember()
  @AdmitAdminKeyScope('conv:read')
  async queueCounts(
    @Query('assigneeUserId') assigneeUserId?: string,
    @Query('topicId') topicId?: string,
  ): Promise<ConversationQueueCounts> {
    return translate(() =>
      this.conv.countConversationQueueSections({
        ...(assigneeUserId ? { assigneeUserId } : {}),
        ...(topicId ? { topicId } : {}),
      }),
    );
  }

  @Get('topics')
  @AllowMember()
  @AdmitAdminKeyScope('conv:read')
  async listTopics(): Promise<
    Array<{
      id: string;
      slug: string;
      name: string;
      description: string | null;
      color: string | null;
    }>
  > {
    return translate(() => this.conv.listTopics());
  }

  @Post('topics/:topicId')
  @HttpCode(200)
  async updateTopic(
    @Param('topicId') topicId: string,
    @Body() input: UpdateTopicBody,
  ): Promise<{
    id: string;
    slug: string;
    name: string;
    description: string | null;
    color: string | null;
  }> {
    return translate(() => this.conv.updateTopic({ topicId, ...input }));
  }

  @Get('automation')
  @AdmitAdminKeyScope('conv:read')
  async automationSummary(): Promise<TopicAutomationSummary> {
    return translate(() => this.automation.listTopicAutomation());
  }

  @Post('topics/:topicId/agent-mode')
  @HttpCode(200)
  async setTopicAgentMode(
    @Param('topicId') topicId: string,
    @Body() input: SetTopicAgentModeBody,
  ): Promise<{
    id: string;
    slug: string;
    agentMode: string | null;
    autoPromotedAt: string | null;
    promoteThresholdPct: number;
  }> {
    return translate(() =>
      this.automation.setTopicAgentMode({
        topicId,
        mode: input.mode,
        ...(input.promoteThresholdPct === undefined
          ? {}
          : { promoteThresholdPct: input.promoteThresholdPct }),
      }),
    );
  }

  @Get('awaiting-reply')
  @AdmitAdminKeyScope('conv:read')
  async awaitingReply(
    @Query('limit') limit?: string,
    @Query('lookbackMinutes') lookbackMinutes?: string,
  ): Promise<{ items: Array<{ id: string }> }> {
    const items = await translate(() =>
      this.conv.listConversationsAwaitingAgentReply({
        limit: parseLimit(limit),
        lookbackMinutes: parsePositiveInt(lookbackMinutes),
      }),
    );
    return { items };
  }

  @Post('email')
  @HttpCode(201)
  async startEmail(@Body() input: StartEmailConversationBody): Promise<StartedEmailConversation> {
    return translate(() => this.emailStarter.start(input));
  }

  @Post('test-message')
  @HttpCode(201)
  @RequireRole('owner', 'admin')
  async createTestMessage(): Promise<ConversationDetail> {
    return translate(() => this.conv.createTestConversation());
  }

  @Delete('test-message/:id')
  @RequireRole('owner', 'admin')
  async deleteTestMessage(@Param('id') id: string): Promise<{ deleted: true; id: string }> {
    return translate(() => this.conv.deleteTestConversation(id));
  }

  @Get(':id')
  @AllowMember()
  @AdmitAdminKeyScope('conv:read')
  async get(
    @Param('id') id: string,
    @Query('translateTo') translateTo?: string,
  ): Promise<ConversationDetailResponse> {
    const detail = await translate(() => this.conv.getConversation(id));
    const claim = await this.claims.getActiveClaim(id);
    const translations = translateTo
      ? await this.translation.translationsFor(id, translateTo)
      : undefined;
    return {
      ...detail,
      claim: claim
        ? { holderType: claim.holderType, holderId: claim.holderId, expiresAt: claim.expiresAt }
        : null,
      ...(translations ? { translations } : {}),
    };
  }

  @Post(':id/messages')
  @HttpCode(201)
  @AllowMember()
  async reply(@Param('id') id: string, @Body() input: SendReplyBody): Promise<MessageDto> {
    const ctx = getCurrentContext();
    const actor = ctx.actor!;
    if (input.totalTokens != null) ctx.aiTokens = input.totalTokens;
    if (input.translateFrom && !input.internal) {
      if (actor.type !== 'user') {
        throw new BadRequestException(
          'conv_invalid: translateFrom is for replies a teammate writes; an agent writes in the customer language itself',
        );
      }
      return translate(() =>
        this.translation.sendTranslatedReply({
          conversationId: id,
          body: input.body,
          sourceLanguage: input.translateFrom!,
          authorId: actor.id,
          fromDraftId: input.fromDraftId,
          attachmentIds: input.attachmentIds,
          claim: input.claim,
          inReplyToId: input.inReplyToId,
        }),
      );
    }
    return translate(() =>
      this.conv.sendMessage({
        conversationId: id,
        body: input.body,
        internal: input.internal,
        inReplyToId: input.inReplyToId,
        preserveAttention: input.preserveAttention,
        sinceMessageId: input.sinceMessageId,
        greeting: input.greeting,
        claim: input.claim,
        components: input.components,
        fromDraftId: input.fromDraftId,
        attachmentIds: input.attachmentIds,
        authorType: actor.type === 'user' ? 'user' : 'agent',
        authorId: actor.id,
      }),
    );
  }

  @Get(':id/messages/:messageId/sent-email')
  @AllowMember()
  async sentEmail(
    @Param('id') id: string,
    @Param('messageId') messageId: string,
  ): Promise<{ messageId: string; html: string }> {
    return translate(() => this.conv.getSentEmailHtml({ conversationId: id, messageId }));
  }

  @Post(':id/messages/:messageId/retry-delivery')
  @HttpCode(200)
  @AllowMember()
  async retryDelivery(@Param('messageId') messageId: string): Promise<{
    retried: true;
    messageId: string;
    conversationId: string;
    deliveryIds: string[];
  }> {
    return translate(() => this.conv.retryMessageDelivery({ messageId }));
  }

  @Post(':id/attachments/upload-request')
  @HttpCode(201)
  @AllowMember()
  async requestAttachmentUpload(
    @Param('id') id: string,
    @Body() input: RequestAttachmentUploadBody,
  ): Promise<AttachmentUploadHandle> {
    return this.attachments.requestUpload({
      conversationId: id,
      name: input.name,
      mime: input.mime,
      sizeBytes: input.sizeBytes,
    });
  }

  @Post(':id/attachments/:attachmentId/complete')
  @HttpCode(200)
  @AllowMember()
  async completeAttachmentUpload(
    @Param('attachmentId') attachmentId: string,
  ): Promise<AttachmentDto> {
    return this.attachments.completeUpload({ id: attachmentId });
  }

  @Delete(':id/attachments/:attachmentId')
  @HttpCode(200)
  @AllowMember()
  async deleteAttachment(
    @Param('attachmentId') attachmentId: string,
  ): Promise<{ deleted: true; id: string; alreadyDeleted: boolean }> {
    return this.attachments.delete({ id: attachmentId });
  }

  @Post(':id/runner-claim')
  @HttpCode(200)
  async runnerClaim(
    @Param('id') id: string,
    @Body() input: RunnerClaimBody,
  ): Promise<{ acquired: boolean; leaseExpiresAt?: string; heldBy?: string | null }> {
    return translate(() =>
      this.conv.tryAcquireConversation({
        conversationId: id,
        holder: input.holder,
        leaseSeconds: input.leaseSeconds ?? 3600,
      }),
    );
  }

  @Post(':id/runner-release')
  @HttpCode(200)
  async runnerRelease(
    @Param('id') id: string,
    @Body() input: RunnerReleaseBody,
  ): Promise<{ released: boolean }> {
    return translate(() =>
      this.conv.releaseConversationClaim({ conversationId: id, holder: input.holder }),
    );
  }

  @Post(':id/assign')
  @HttpCode(200)
  async assign(
    @Param('id') id: string,
    @Body() input: AssignConversationBody,
  ): Promise<ConversationSummary> {
    return translate(() =>
      this.conv.assignConversation({ id, assigneeUserId: input.assigneeUserId }),
    );
  }

  @Post(':id/status')
  @HttpCode(200)
  @AllowMember()
  async status(
    @Param('id') id: string,
    @Body() input: ChangeStatusBody,
  ): Promise<ConversationSummary> {
    return translate(() => this.conv.changeStatus({ id, ...input }));
  }

  @Post(':id/agent-mode')
  @HttpCode(200)
  async agentMode(
    @Param('id') id: string,
    @Body() input: SetAgentModeBody,
  ): Promise<ConversationSummary> {
    return translate(() => this.conv.setAgentMode({ id, mode: input.mode }));
  }

  @Post(':id/take-over')
  @HttpCode(200)
  @AllowMember()
  async takeOver(
    @Param('id') id: string,
    @Body() input: TakeOverBody,
  ): Promise<{ holderType: 'user'; holderId: string; expiresAt: string | null }> {
    const ttlMs = input.ttlMinutes ? input.ttlMinutes * 60_000 : undefined;
    const claim = await translate(() =>
      this.claims.claim({ conversationId: id, ttlMs, force: true }),
    );
    return { holderType: claim.holderType, holderId: claim.holderId, expiresAt: claim.expiresAt };
  }

  @Post(':id/release')
  @HttpCode(200)
  @AllowMember()
  async release(@Param('id') id: string): Promise<{ released: boolean }> {
    await translate(() => this.claims.release({ conversationId: id }));
    return { released: true };
  }

  @Post(':id/request-handover')
  @HttpCode(200)
  async requestHandover(
    @Param('id') id: string,
    @Body() input: RequestHandoverBody,
  ): Promise<ConversationSummary> {
    return translate(() =>
      this.conv.requestHandover({
        conversationId: id,
        reason: input.reason,
        publicFallbackMessage: input.publicFallbackMessage,
        postSystemNote: input.postSystemNote,
      }),
    );
  }

  @Post(':id/draft-reply')
  @HttpCode(200)
  async setDraftReply(
    @Param('id') id: string,
    @Body() input: SetDraftReplyBody,
  ): Promise<{ id: string }> {
    return translate(() =>
      this.conv.setDraftReply({
        conversationId: id,
        body: input.body,
        retrievedDocumentIds: input.retrievedDocumentIds,
        rationale: input.rationale,
        toolNames: input.toolNames,
        note: input.note,
        language: input.language,
        components: input.components,
      }),
    );
  }

  @Post(':id/clear-draft')
  @HttpCode(200)
  @AllowMember()
  async clearDraft(@Param('id') id: string): Promise<{ cleared: number }> {
    return translate(() => this.conv.clearDraftReply(id));
  }

  @Post(':id/request-draft')
  @HttpCode(202)
  @AllowMember()
  async requestDraft(
    @Param('id') id: string,
    @Body() input: RequestDraftBody,
  ): Promise<{ requested: boolean }> {
    return translate(() =>
      this.conv.requestDraft(id, { note: input.note, language: input.language }),
    );
  }

  @Post(':id/request-translation')
  @HttpCode(202)
  @AllowMember()
  async requestTranslation(
    @Param('id') id: string,
    @Body() input: RequestTranslationBody,
  ): Promise<{ requested: boolean }> {
    return this.translation.requestTranslation(id, input.targetLanguage);
  }

  @Get(':id/pending-translations')
  @AdmitAdminKeyScope('conv:read')
  async pendingTranslations(
    @Param('id') id: string,
    @Query('targetLanguage') targetLanguage: string,
  ): Promise<PendingTranslations> {
    return this.translation.pendingTranslations(id, targetLanguage ?? '');
  }

  @Post(':id/translations')
  @HttpCode(200)
  async saveTranslations(
    @Param('id') id: string,
    @Body() input: SaveTranslationsBody,
  ): Promise<{ saved: number }> {
    return this.translation.saveTranslations({
      conversationId: id,
      targetLanguage: input.targetLanguage,
      customerLanguage: input.customerLanguage,
      translations: input.translations,
      subject: input.subject,
    });
  }

  @Get(':id/language-detection')
  @AdmitAdminKeyScope('conv:read')
  async languageDetection(@Param('id') id: string): Promise<LanguageDetectionSample> {
    return this.translation.languageDetectionSample(id);
  }

  @Post(':id/customer-language')
  @HttpCode(200)
  async saveCustomerLanguage(
    @Param('id') id: string,
    @Body() input: SaveCustomerLanguageBody,
  ): Promise<{ saved: boolean; customerLanguage: string | null }> {
    return this.translation.saveCustomerLanguage({
      conversationId: id,
      customerLanguage: input.customerLanguage,
    });
  }

  @Post(':id/topic')
  @HttpCode(200)
  async setTopic(
    @Param('id') id: string,
    @Body() input: SetTopicBody,
  ): Promise<ConversationSummary> {
    return translate(() =>
      this.conv.setTopic({ conversationId: id, topicId: input.topicId }),
    );
  }
}

async function translate<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    if (err instanceof ConvInvalidError) throw new BadRequestException(err.message);
    if (err instanceof HandoverActiveError) {
      throw new ConflictException({ message: err.message, code: err.code });
    }
    if (err instanceof ClaimedByOtherError) {
      throw new ConflictException({ message: err.message, code: err.code });
    }
    if (err instanceof AgentReplyRaceError) {
      throw new ConflictException({ message: err.message, code: err.code });
    }
    if (err instanceof GreetSupersededError) {
      throw new ConflictException({ message: err.message, code: err.code });
    }
    if (err instanceof AgentSendNotAutoError) {
      throw new ConflictException({ message: err.message, code: err.code });
    }
    throw err;
  }
}

function parseBool(value: string | undefined): boolean | undefined {
  if (value === undefined) return undefined;
  if (value === 'true' || value === '1') return true;
  if (value === 'false' || value === '0') return false;
  return undefined;
}

function parseLimit(value: string | undefined): number | undefined {
  const n = value ? Number.parseInt(value, 10) : NaN;
  if (!Number.isFinite(n) || n <= 0) return undefined;
  return Math.min(n, 200);
}

function parseSearch(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  if (!trimmed) return undefined;
  if (trimmed.length > 200) {
    throw new BadRequestException('conv_invalid: q must be 200 characters or fewer');
  }
  return trimmed;
}

function parsePositiveInt(value: string | undefined): number | undefined {
  const n = value ? Number.parseInt(value, 10) : NaN;
  if (!Number.isFinite(n) || n <= 0) return undefined;
  return n;
}

function encodeListCursor(c: { lastMessageAt: string | null; id: string }): string {
  return Buffer.from(JSON.stringify(c)).toString('base64url');
}

interface ListCursor {
  lastMessageAt: string | null;
  id: string;
  needsHumanAttention?: boolean;
}

function decodeListCursor(raw: string): ListCursor | undefined {
  try {
    const parsed: unknown = JSON.parse(Buffer.from(raw, 'base64url').toString());
    if (!parsed || typeof parsed !== 'object') return undefined;
    const candidate = parsed as { id?: unknown; lastMessageAt?: unknown; needsHumanAttention?: unknown };
    if (typeof candidate.id !== 'string') return undefined;
    if (candidate.lastMessageAt !== null && typeof candidate.lastMessageAt !== 'string') return undefined;
    return {
      lastMessageAt: candidate.lastMessageAt,
      id: candidate.id,
      ...(typeof candidate.needsHumanAttention === 'boolean'
        ? { needsHumanAttention: candidate.needsHumanAttention }
        : {}),
    };
  } catch {
    return undefined;
  }
}

function parseListQuery(input: {
  status?: string;
  excludeStatus?: string;
  needsHumanAttention?: string;
  suppressedReason?: string;
  channelType?: string;
  since?: string;
  q?: string;
  cursor?: string;
  limit?: string;
}): {
  status: ConversationStatus | undefined;
  excludeStatuses: ConversationStatus[] | undefined;
  needsHumanAttention: boolean | undefined;
  suppressedReason: SuppressedReasonFilter | undefined;
  channelType: ChannelType | undefined;
  since: string | undefined;
  search: string | undefined;
  cursor: ListCursor | undefined;
  limit: number | undefined;
} {
  const parsedStatus = input.status ? StatusSchema.safeParse(input.status) : null;
  if (parsedStatus && !parsedStatus.success) {
    throw new BadRequestException(`conv_invalid: invalid status: ${input.status}`);
  }
  const parsedExclude = input.excludeStatus ? StatusSchema.safeParse(input.excludeStatus) : null;
  if (parsedExclude && !parsedExclude.success) {
    throw new BadRequestException(`conv_invalid: invalid excludeStatus: ${input.excludeStatus}`);
  }
  const parsedSuppressed = input.suppressedReason
    ? SuppressedReasonFilterSchema.safeParse(input.suppressedReason)
    : null;
  if (parsedSuppressed && !parsedSuppressed.success) {
    throw new BadRequestException(
      `conv_invalid: invalid suppressedReason: ${input.suppressedReason}`,
    );
  }
  const parsedChannelType = input.channelType
    ? ChannelTypeSchema.safeParse(input.channelType)
    : null;
  if (parsedChannelType && !parsedChannelType.success) {
    throw new BadRequestException(`conv_invalid: invalid channelType: ${input.channelType}`);
  }
  if (input.since && Number.isNaN(new Date(input.since).getTime())) {
    throw new BadRequestException(`conv_invalid: since must be an ISO 8601 timestamp`);
  }
  return {
    status: parsedStatus?.success ? parsedStatus.data : undefined,
    excludeStatuses: parsedExclude?.success ? [parsedExclude.data] : undefined,
    needsHumanAttention: parseBool(input.needsHumanAttention),
    suppressedReason: parsedSuppressed?.success ? parsedSuppressed.data : undefined,
    channelType: parsedChannelType?.success ? parsedChannelType.data : undefined,
    since: input.since || undefined,
    search: parseSearch(input.q),
    cursor: input.cursor ? decodeListCursor(input.cursor) : undefined,
    limit: parseLimit(input.limit),
  };
}
