import { ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { makeId, schema, type Db } from '@getmunin/db';
import { DB } from '../../common/db/db.module.ts';
import {
  and,
  asc,
  desc,
  eq,
  getTableColumns,
  inArray,
  isNotNull,
  ne,
  sql,
  type SQL,
} from 'drizzle-orm';
import {
  byReviewOrder,
  REVIEW_ROWS_MAX,
  decidedBefore,
  toDecidedActor,
  type DecidedQuery,
  type ReviewDecision,
  type ReviewDecisionOutcome,
  type ReviewOrder,
} from '../../common/review-decision.ts';

const DECIDED_PROPOSAL_STATUSES = ['sent', 'dismissed', 'withdrawn', 'failed'] as const;

type ProposalRow = Awaited<ReturnType<OutreachService['selectProposalRows']>>[number];

function outcomeOfProposal(status: string): ReviewDecisionOutcome {
  if (status === 'sent') return 'approved';
  if (status === 'failed') return 'failed';
  return 'dismissed';
}
import {
  assertPriorTargetsInOrg,
  newImportResult,
  resolveId,
} from '../../common/transfer/transfer.helpers.ts';
import type { IdMap, ImportResult } from '../../common/transfer/transfer.types.ts';
import {
  redactQueryParams,
  ActorIdentity,
  getCurrentContext,
  sameAfterNormalizing,
  signUnsubscribeToken,
  WebhookDispatcher,
  withContext,
  type RequestContext,
} from '@getmunin/core';
import { randomUUID } from 'node:crypto';
import { ConvService } from '../conv/conv.service.ts';
import { CrmService, CrmInvalidError } from '../crm/crm.service.ts';
import type {
  AddressDeliverabilityDto,
  AddressDeliverabilityState,
} from '../crm/address-deliverability.ts';
import { EmailService } from '../conv/email/email.service.ts';
import { publicChannelConfig } from '../conv/channels/public-config.ts';
import { findOrCreateContactByPhone } from '../conv/contact-by-phone.ts';
import {
  OUTREACH_VOICE_CALLERS,
  type OutreachVoiceCaller,
} from '../conv/channels/outreach-voice.ts';
import { draftFingerprint } from './proposal-fingerprint.ts';
import { checkSendPolicy, type SendDecision } from './send-policy.ts';
import { OutreachInvalidError } from './outreach-errors.ts';
import { assertDeliverable, assertEligible } from './eligibility.ts';
import { buildProposalDeltaCurationPrompt } from './curation-job.ts';
import { personalizeText, previewJourneyMerge, type MergePreview } from './merge-fields.ts';
import { JourneyDeliverySchema } from './journey-delivery.ts';
import {
  CuratorJobsService,
  type EnqueueInput,
  type EnqueueResult,
} from '../curator/curator-jobs.service.ts';
import { stripTrailingSlashes } from '@getmunin/types';

export { draftFingerprint } from './proposal-fingerprint.ts';

export { OutreachInvalidError, OutreachUndeliverableError } from './outreach-errors.ts';

export interface CuratorJobEnqueuer {
  enqueue(input: EnqueueInput): Promise<EnqueueResult>;
}

export const PROPOSAL_KINDS = ['initial', 'reply', 'followup', 'journey'] as const;
export type ProposalKind = (typeof PROPOSAL_KINDS)[number];

export const CHANNELS_REQUIRING_HUMAN_APPROVAL: readonly string[] = ['voice', 'sms'];

export const SMS_DRAFT_MAX_CHARS = 480;

export const PROPOSAL_STATUSES = [
  'pending',
  'approved',
  'sent',
  'failed',
  'dismissed',
  'withdrawn',
] as const;
export type ProposalStatus = (typeof PROPOSAL_STATUSES)[number];

export const MAX_SEND_ATTEMPTS = 5;
export const SEND_WORKER_ACTOR_ID = 'outreach-send-worker';

export interface ApproveProposalOptions {
  publicBaseUrl: string;
  fingerprint: string;
  sendAt?: string | null;
}

export interface ProposalSender {
  type: string;
  id: string;
}

export interface ProposalKindHandler {
  gate(proposal: ProposalDto, at: Date, stage: 'approve' | 'scheduled'): Promise<SendDecision>;
  allowsAutomaticApproval(proposal: ProposalDto): boolean;
  deliver(proposal: ProposalDto, sender: ProposalSender, publicBaseUrl: string): Promise<ProposalDto>;
}

const BUILT_IN_PROPOSAL_KINDS: readonly ProposalKind[] = ['initial', 'reply', 'followup'];

export type ScheduledSendOutcome = 'sent' | 'deferred' | 'skipped';

export interface ScheduledSendResult {
  outcome: ScheduledSendOutcome;
  proposal: ProposalDto;
  reason?: string;
}

export interface CadenceRules {
  maxPerWeekPerContact?: number;
  quietHoursStart?: string;
  quietHoursEnd?: string;
  quietHoursTimezone?: string;
  blackoutDates?: string[];
}

export interface SequenceStep {
  waitDays: number;
  brief: string;
}

export const RESERVED_EXTRACTION_KEYS: readonly string[] = [
  'outreachOutcome',
  'outreachOutcomeAt',
  'outreachOutcomeConversationId',
];

export const MAX_EXTRACTION_FIELDS = 12;

export type ExtractionFieldType = 'string' | 'number' | 'date' | 'boolean' | 'enum';

export interface ExtractionField {
  key: string;
  label: string;
  type: ExtractionFieldType;
  description: string;
  options?: string[];
  tagPrefix?: string;
}

export interface CampaignDto {
  id: string;
  name: string;
  brief: string;
  segmentId: string | null;
  channelId: string;
  cadenceRules: CadenceRules;
  sequenceSteps: SequenceStep[];
  extractionSchema: ExtractionField[];
  ctaUrl: string | null;
  enabled: boolean;
  autoDraftFirstTouch: boolean;
  autoDraftReplies: boolean;
  autoCurateEdits: boolean;
  unsubscribeRequired: boolean;
  journeyId: string | null;
  createdAt: string;
  updatedAt: string;
}

const JOURNEY_CAMPAIGN_EDITABLE: readonly string[] = ['name', 'extractionSchema', 'channelId'];

export interface ProposalContactSummary {
  id: string;
  name: string | null;
  email: string | null;
  phone: string | null;
  companyId: string | null;
  companyName: string | null;
}

export interface ProposalJourneySummary {
  id: string;
  name: string;
}

export interface ProposalCampaignSummary {
  id: string;
  name: string;
  ctaUrl: string | null;
}

export interface ProposalDeliverability {
  state: AddressDeliverabilityState;
  reason: string | null;
  stateChangedAt: string;
}

export interface ProposalDelivery {
  channelId: string;
  channelType: string;
  vendor: string;
  destination: string | null;
  destinationDeliverability: ProposalDeliverability | null;
  sender: string | null;
  senderName: string | null;
  appendsCta: boolean;
  appendsUnsubscribe: boolean;
}

export interface ProposalDto {
  id: string;
  campaignId: string | null;
  journeyId: string | null;
  contactId: string;
  conversationId: string | null;
  kind: ProposalKind;
  sequenceStep: number | null;
  draftSubject: string | null;
  draftBody: string;
  originalDraftBody: string | null;
  draftFingerprint: string;
  evidence: Record<string, unknown>;
  journeyEnrollmentId: string | null;
  journeyStepRunId: string | null;
  journeyDelivery: Record<string, unknown> | null;
  proposedSendAt: string | null;
  scheduledSendAt: string | null;
  sendAttempts: number;
  status: ProposalStatus;
  proposedByActorType: string;
  proposedByActorId: string;
  decidedByActorType: string | null;
  decidedByActorId: string | null;
  decidedAt: string | null;
  firstViewedAt: string | null;
  viewedByActorType: string | null;
  viewedByActorId: string | null;
  revisionCount: number;
  lastRevisedAt: string | null;
  lastRevisionReason: string | null;
  revisedByActorType: string | null;
  revisedByActorId: string | null;
  revisedAfterReviewAt: string | null;
  sentAt: string | null;
  sentMessageId: string | null;
  failureReason: string | null;
  dismissReason: string | null;
  withdrawReason: string | null;
  createdAt: string;
  updatedAt: string;
  contact: ProposalContactSummary | null;
  campaign: ProposalCampaignSummary | null;
  journey: ProposalJourneySummary | null;
  delivery: ProposalDelivery | null;
  preview: MergePreview | null;
}

export type ProposalSummaryDto = Omit<ProposalDto, 'evidence'> & { hasEvidence: boolean };

const { evidence: _proposalEvidenceColumn, ...PROPOSAL_SUMMARY_COLUMNS } = getTableColumns(
  schema.outreachProposals,
);

export interface OutreachCampaignExport {
  id: string;
  name: string;
  brief: string;
  segmentId: string;
  channelId: string;
  cadenceRules: CadenceRules;
  sequenceSteps: SequenceStep[];
  extractionSchema: ExtractionField[];
  ctaUrl: string | null;
  autoDraftFirstTouch: boolean;
  autoDraftReplies: boolean;
  autoCurateEdits: boolean;
  unsubscribeRequired: boolean;
}

export interface OutreachProposalExport {
  id: string;
  campaignId: string;
  contactId: string;
  conversationId: string | null;
  kind: ProposalKind;
  sequenceStep: number | null;
  draftSubject: string | null;
  draftBody: string;
  evidence: Record<string, unknown>;
  proposedSendAt: string | null;
  status: ProposalStatus;
}

export interface OutreachExportData {
  campaigns: OutreachCampaignExport[];
  proposals: OutreachProposalExport[];
}

@Injectable()
export class OutreachService {
  constructor(
    @Inject(WebhookDispatcher) private readonly webhooks: WebhookDispatcher,
    @Inject(ConvService) private readonly conv: ConvService,
    @Inject(CrmService) private readonly crm: CrmService,
    @Inject(EmailService) private readonly email: EmailService,
    @Inject(OUTREACH_VOICE_CALLERS) voiceCallers: OutreachVoiceCaller[],
    @Inject(DB) private readonly db: Db,
    @Inject(CuratorJobsService) private readonly curatorJobs: CuratorJobEnqueuer,
  ) {
    this.voiceCallers = new Map(voiceCallers.map((c) => [c.vendor, c]));
  }

  private readonly voiceCallers: Map<string, OutreachVoiceCaller>;
  private readonly kindHandlers = new Map<ProposalKind, ProposalKindHandler>();

  registerKindHandler(kind: ProposalKind, handler: ProposalKindHandler): void {
    if (BUILT_IN_PROPOSAL_KINDS.includes(kind)) {
      throw new Error(`${kind} proposals are sent by the outreach service itself`);
    }
    this.kindHandlers.set(kind, handler);
  }

  private kindHandler(kind: ProposalKind): ProposalKindHandler | null {
    if (BUILT_IN_PROPOSAL_KINDS.includes(kind)) return null;
    const handler = this.kindHandlers.get(kind);
    if (!handler) {
      throw new OutreachInvalidError(`${kind} proposals cannot be sent here: nothing that sends them is running`);
    }
    return handler;
  }

  private gate(proposal: ProposalDto, at: Date, stage: 'approve' | 'scheduled'): Promise<SendDecision | null> {
    const handler = this.kindHandler(proposal.kind);
    return handler ? handler.gate(proposal, at, stage) : this.sendDecision(proposal, at);
  }

  async listCampaigns(): Promise<CampaignDto[]> {
    const ctx = getCurrentContext();
    const rows = await ctx.db
      .select()
      .from(schema.outreachCampaigns)
      .orderBy(desc(schema.outreachCampaigns.updatedAt));
    const journeys = await this.campaignJourneys(rows.map((r) => r.id));
    return rows.map((r) => toCampaignDto(r, journeys.get(r.id)?.id ?? null));
  }

  async getCampaign(id: string): Promise<CampaignDto> {
    const ctx = getCurrentContext();
    const rows = await ctx.db
      .select()
      .from(schema.outreachCampaigns)
      .where(eq(schema.outreachCampaigns.id, id))
      .limit(1);
    if (!rows[0]) throw new NotFoundException(`outreach_not_found: campaign ${id}`);
    const journeys = await this.campaignJourneys([id]);
    return toCampaignDto(rows[0], journeys.get(id)?.id ?? null);
  }

  async createCampaign(input: {
    name: string;
    brief: string;
    segmentId: string;
    channelId: string;
    cadenceRules?: CadenceRules;
    sequenceSteps?: SequenceStep[];
    extractionSchema?: ExtractionField[];
    ctaUrl?: string | null;
    enabled?: boolean;
    autoDraftFirstTouch?: boolean;
    autoDraftReplies?: boolean;
    autoCurateEdits?: boolean;
    unsubscribeRequired?: boolean;
  }): Promise<CampaignDto> {
    const ctx = getCurrentContext();
    const actor = ctx.actor!;
    if (!input.name.trim()) throw new OutreachInvalidError('name must be non-empty');
    if (!input.brief.trim()) throw new OutreachInvalidError('brief must be non-empty');
    await this.assertSegmentExists(input.segmentId);
    await this.loadOutreachChannel(input.channelId);
    if (input.sequenceSteps?.length) throw sequencesRetired();
    if (input.extractionSchema?.length) {
      assertValidExtractionSchema(input.extractionSchema);
    }
    await this.assertCampaignNameFree(input.name);
    try {
      const [row] = await ctx.db
        .insert(schema.outreachCampaigns)
        .values({
          orgId: actor.orgId,
          name: input.name,
          brief: input.brief,
          segmentId: input.segmentId,
          channelId: input.channelId,
          cadenceRules: input.cadenceRules ?? {},
          sequenceSteps: [],
          extractionSchema: input.extractionSchema ?? [],
          ctaUrl: input.ctaUrl ?? null,
          enabled: input.enabled ?? false,
          autoDraftFirstTouch: input.autoDraftFirstTouch ?? false,
          autoDraftReplies: input.autoDraftReplies ?? true,
          autoCurateEdits: input.autoCurateEdits ?? false,
          unsubscribeRequired: input.unsubscribeRequired ?? true,
          createdByActorType: actor.type,
          createdByActorId: actor.id,
        })
        .returning();
      return toCampaignDto(row!, null);
    } catch (err) {
      if (isUniqueViolation(err, 'outreach_campaigns_org_name_uq')) {
        throw new ConflictException(`outreach_conflict: campaign with name "${input.name}" already exists`);
      }
      throw err;
    }
  }

  async updateCampaign(input: {
    id: string;
    patch: Partial<{
      name: string;
      brief: string;
      segmentId: string;
      channelId: string;
      cadenceRules: CadenceRules;
      sequenceSteps: SequenceStep[];
      extractionSchema: ExtractionField[];
      ctaUrl: string | null;
      enabled: boolean;
      autoDraftFirstTouch: boolean;
      autoDraftReplies: boolean;
      autoCurateEdits: boolean;
      unsubscribeRequired: boolean;
    }>;
  }): Promise<CampaignDto> {
    const ctx = getCurrentContext();
    const journey = (await this.campaignJourneys([input.id])).get(input.id);
    if (journey) await this.assertJourneyCampaignPatch(input.id, journey, input.patch);
    if (input.patch.segmentId) await this.assertSegmentExists(input.patch.segmentId);
    if (input.patch.channelId) await this.loadOutreachChannel(input.patch.channelId);
    if (input.patch.extractionSchema?.length) {
      assertValidExtractionSchema(input.patch.extractionSchema);
    }
    if (input.patch.sequenceSteps?.length) throw sequencesRetired();
    if (input.patch.name !== undefined) {
      if (!input.patch.name.trim()) throw new OutreachInvalidError('name must be non-empty');
      await this.assertCampaignNameFree(input.patch.name, input.id);
    }
    const updates: Record<string, unknown> = { updatedAt: new Date() };
    for (const [k, v] of Object.entries(input.patch)) {
      if (v !== undefined) updates[k] = v;
    }
    const result = await ctx.db
      .update(schema.outreachCampaigns)
      .set(updates)
      .where(eq(schema.outreachCampaigns.id, input.id))
      .returning();
    if (!result[0]) throw new NotFoundException(`outreach_not_found: campaign ${input.id}`);
    return toCampaignDto(result[0], journey?.id ?? null);
  }

  private async campaignJourneys(campaignIds: string[]): Promise<Map<string, { id: string; status: string }>> {
    if (campaignIds.length === 0) return new Map();
    const ctx = getCurrentContext();
    const rows = await ctx.db
      .select({ id: schema.journeys.id, status: schema.journeys.status, campaignId: schema.journeys.outreachCampaignId })
      .from(schema.journeys)
      .where(and(inArray(schema.journeys.outreachCampaignId, campaignIds), ne(schema.journeys.status, 'archived')));
    return new Map(rows.flatMap((r) => (r.campaignId ? [[r.campaignId, { id: r.id, status: r.status }] as const] : [])));
  }

  private async assertJourneyCampaignPatch(
    campaignId: string,
    journey: { id: string; status: string },
    patch: Record<string, unknown>,
  ): Promise<void> {
    const changed = Object.keys(patch).filter((k) => patch[k] !== undefined);
    const locked = changed.filter((k) => !JOURNEY_CAMPAIGN_EDITABLE.includes(k));
    if (locked.length) {
      throw new OutreachInvalidError(
        `campaign ${campaignId} is run by journey ${journey.id}, which ignores ${locked.join(', ')}; change the journey instead`,
        'outreach_journey_managed',
      );
    }
    if (typeof patch.channelId !== 'string') return;
    if (journey.status === 'live') {
      throw new OutreachInvalidError(
        `campaign ${campaignId} is the sending channel of live journey ${journey.id}; pause the journey before changing it`,
        'outreach_journey_managed',
      );
    }
    const channel = await this.loadOutreachChannel(patch.channelId);
    if (channel.type !== 'email') {
      throw new OutreachInvalidError(
        `journey ${journey.id} sends from an email channel; channel ${patch.channelId} is ${channel.type}`,
        'outreach_journey_managed',
      );
    }
  }

  async journeyReplyOwner(conversationId: string): Promise<string | null> {
    const ctx = getCurrentContext();
    const e = schema.journeyEnrollments;
    const [row] = await ctx.db
      .select({ id: e.id })
      .from(e)
      .where(
        and(
          inArray(e.state, ['active', 'waiting']),
          sql`(${e.conversationId} = ${conversationId} OR EXISTS (
            SELECT 1 FROM outreach_proposals p
             WHERE p.journey_enrollment_id = ${e.id} AND p.conversation_id = ${conversationId}))`,
          sql`NOT EXISTS (
            SELECT 1 FROM journey_waits w
             WHERE w.enrollment_id = ${e.id} AND w.kind = 'conversation_close' AND w.resolved_at IS NULL)`,
        ),
      )
      .limit(1);
    return row?.id ?? null;
  }

  async listProposals(input: {
    status?: ProposalStatus;
    campaignId?: string;
    kind?: ProposalKind;
    contactId?: string;
    limit?: number;
    order?: ReviewOrder;
  }): Promise<ProposalSummaryDto[]> {
    const filters: SQL[] = [];
    if (input.status) filters.push(eq(schema.outreachProposals.status, input.status));
    if (input.campaignId) filters.push(eq(schema.outreachProposals.campaignId, input.campaignId));
    if (input.kind) filters.push(eq(schema.outreachProposals.kind, input.kind));
    if (input.contactId) filters.push(eq(schema.outreachProposals.contactId, input.contactId));
    const rows = await this.selectProposalRows(
      filters,
      input.status === 'approved'
        ? asc(schema.outreachProposals.scheduledSendAt)
        : byReviewOrder(schema.outreachProposals.createdAt, input.order),
      clampLimit(input.limit, 25, REVIEW_ROWS_MAX),
    );
    return rows.map((r) => this.toSummary(r));
  }

  async listDecided(input: DecidedQuery): Promise<ReviewDecision<ProposalSummaryDto>[]> {
    const filters: SQL[] = [
      inArray(schema.outreachProposals.status, DECIDED_PROPOSAL_STATUSES),
      isNotNull(schema.outreachProposals.decidedAt),
    ];
    const keyset = decidedBefore(
      schema.outreachProposals.decidedAt,
      schema.outreachProposals.id,
      input.cursor,
    );
    if (keyset) filters.push(keyset);
    const rows = await this.selectProposalRows(
      filters,
      desc(schema.outreachProposals.decidedAt),
      clampLimit(input.limit, 50, 200),
      desc(schema.outreachProposals.id),
    );
    const names = await this.loadDeciderNames(rows.map((r) => r.proposal));
    return rows.flatMap((r) => {
      const p = r.proposal;
      if (!p.decidedAt) return [];
      return [
        {
          id: p.id,
          decidedAt: p.decidedAt.toISOString(),
          outcome: outcomeOfProposal(p.status),
          reason: p.dismissReason ?? p.withdrawReason ?? p.failureReason ?? null,
          decidedBy: toDecidedActor(
            p.decidedByActorType,
            p.decidedByActorId,
            names.get(p.decidedByActorId ?? '') ?? null,
          ),
          producedRef: p.sentMessageId
            ? { type: 'conv_message' as const, id: p.sentMessageId }
            : null,
          raw: this.toSummary(r),
        },
      ];
    });
  }

  private async loadDeciderNames(
    proposals: Array<{ decidedByActorType: string | null; decidedByActorId: string | null }>,
  ): Promise<Map<string, string>> {
    const ctx = getCurrentContext();
    const ids = proposals
      .filter((p) => p.decidedByActorType === 'user' && p.decidedByActorId)
      .map((p) => p.decidedByActorId!);
    if (ids.length === 0) return new Map();
    const rows = await ctx.db
      .select({ id: schema.users.id, name: schema.users.name })
      .from(schema.users)
      .where(inArray(schema.users.id, ids));
    return new Map(rows.flatMap((r) => (r.name ? [[r.id, r.name] as const] : [])));
  }

  private async selectProposalRows(
    filters: SQL[],
    order: SQL,
    limit: number,
    tiebreak?: SQL,
  ) {
    const ctx = getCurrentContext();
    return ctx.db
      .select({
        proposal: PROPOSAL_SUMMARY_COLUMNS,
        hasEvidence: sql<boolean>`${schema.outreachProposals.evidence} <> '{}'::jsonb`,
        contact: {
          id: schema.crmContacts.id,
          name: schema.crmContacts.name,
          email: schema.crmContacts.email,
          phone: schema.crmContacts.phone,
          companyId: schema.crmContacts.companyId,
          companyName: schema.crmCompanies.name,
          customFields: schema.crmContacts.customFields,
        },
        orgName: schema.orgs.name,
        campaign: {
          id: schema.outreachCampaigns.id,
          name: schema.outreachCampaigns.name,
          ctaUrl: schema.outreachCampaigns.ctaUrl,
          unsubscribeRequired: schema.outreachCampaigns.unsubscribeRequired,
        },
        journey: { id: schema.journeys.id, name: schema.journeys.name },
        channel: {
          id: schema.convChannels.id,
          type: schema.convChannels.type,
          vendor: schema.convChannels.vendor,
          config: schema.convChannels.config,
        },
        deliverability: {
          state: schema.crmAddressDeliverability.state,
          reason: schema.crmAddressDeliverability.reason,
          stateChangedAt: schema.crmAddressDeliverability.stateChangedAt,
        },
      })
      .from(schema.outreachProposals)
      .leftJoin(schema.crmContacts, eq(schema.crmContacts.id, schema.outreachProposals.contactId))
      .leftJoin(schema.crmCompanies, eq(schema.crmCompanies.id, schema.crmContacts.companyId))
      .leftJoin(schema.orgs, eq(schema.orgs.id, schema.outreachProposals.orgId))
      .leftJoin(
        schema.outreachCampaigns,
        eq(schema.outreachCampaigns.id, schema.outreachProposals.campaignId),
      )
      .leftJoin(schema.journeys, eq(schema.journeys.id, schema.outreachProposals.journeyId))
      .leftJoin(
        schema.convChannels,
        eq(schema.convChannels.id, sql`coalesce(${schema.outreachProposals.channelId}, ${schema.outreachCampaigns.channelId})`),
      )
      .leftJoin(
        schema.crmAddressDeliverability,
        sql`${schema.crmAddressDeliverability.orgId} = ${schema.crmContacts.orgId}
            AND ${schema.crmAddressDeliverability.address} = lower(btrim(${schema.crmContacts.email}))`,
      )
      .where(filters.length === 0 ? undefined : and(...filters))
      .orderBy(...(tiebreak ? [order, tiebreak] : [order]))
      .limit(limit);
  }

  private toSummary(r: ProposalRow): ProposalSummaryDto {
    return toProposalSummaryDto(
      r.proposal,
      r.hasEvidence,
      r.contact,
      r.campaign,
      toProposalDelivery(
        r.contact,
        r.campaign,
        r.channel,
        toProposalDeliverability(r.deliverability),
      ),
      journeySummary(r.journey),
      proposalPreview(r.proposal, r.contact, r.orgName),
    );
  }

  private async rebuildProposal(
    row: typeof schema.outreachProposals.$inferSelect,
    before: ProposalDto,
  ): Promise<ProposalDto> {
    const textUnchanged = row.draftBody === before.draftBody && row.draftSubject === before.draftSubject;
    const preview = textUnchanged ? before.preview : await this.loadProposalPreview(row);
    return toProposalDto(row, before.contact, before.campaign, before.delivery, before.journey, preview);
  }

  private async loadProposalPreview(
    row: typeof schema.outreachProposals.$inferSelect,
  ): Promise<MergePreview | null> {
    if (!JourneyDeliverySchema.safeParse(row.journeyDelivery).success) return null;
    const ctx = getCurrentContext();
    const [found] = await ctx.db
      .select({
        contact: {
          id: schema.crmContacts.id,
          name: schema.crmContacts.name,
          customFields: schema.crmContacts.customFields,
        },
        orgName: schema.orgs.name,
      })
      .from(schema.crmContacts)
      .leftJoin(schema.orgs, eq(schema.orgs.id, schema.crmContacts.orgId))
      .where(eq(schema.crmContacts.id, row.contactId))
      .limit(1);
    return found ? proposalPreview(row, found.contact, found.orgName) : null;
  }

  async getProposal(id: string): Promise<ProposalDto> {
    const ctx = getCurrentContext();
    const rows = await ctx.db
      .select({
        proposal: schema.outreachProposals,
        contact: {
          id: schema.crmContacts.id,
          name: schema.crmContacts.name,
          email: schema.crmContacts.email,
          phone: schema.crmContacts.phone,
          companyId: schema.crmContacts.companyId,
          companyName: schema.crmCompanies.name,
          customFields: schema.crmContacts.customFields,
        },
        orgName: schema.orgs.name,
        campaign: {
          id: schema.outreachCampaigns.id,
          name: schema.outreachCampaigns.name,
          ctaUrl: schema.outreachCampaigns.ctaUrl,
          unsubscribeRequired: schema.outreachCampaigns.unsubscribeRequired,
        },
        journey: { id: schema.journeys.id, name: schema.journeys.name },
        channel: {
          id: schema.convChannels.id,
          type: schema.convChannels.type,
          vendor: schema.convChannels.vendor,
          config: schema.convChannels.config,
        },
        deliverability: {
          state: schema.crmAddressDeliverability.state,
          reason: schema.crmAddressDeliverability.reason,
          stateChangedAt: schema.crmAddressDeliverability.stateChangedAt,
        },
      })
      .from(schema.outreachProposals)
      .leftJoin(schema.crmContacts, eq(schema.crmContacts.id, schema.outreachProposals.contactId))
      .leftJoin(schema.crmCompanies, eq(schema.crmCompanies.id, schema.crmContacts.companyId))
      .leftJoin(schema.orgs, eq(schema.orgs.id, schema.outreachProposals.orgId))
      .leftJoin(
        schema.outreachCampaigns,
        eq(schema.outreachCampaigns.id, schema.outreachProposals.campaignId),
      )
      .leftJoin(schema.journeys, eq(schema.journeys.id, schema.outreachProposals.journeyId))
      .leftJoin(
        schema.convChannels,
        eq(schema.convChannels.id, sql`coalesce(${schema.outreachProposals.channelId}, ${schema.outreachCampaigns.channelId})`),
      )
      .leftJoin(
        schema.crmAddressDeliverability,
        sql`${schema.crmAddressDeliverability.orgId} = ${schema.crmContacts.orgId}
            AND ${schema.crmAddressDeliverability.address} = lower(btrim(${schema.crmContacts.email}))`,
      )
      .where(eq(schema.outreachProposals.id, id))
      .limit(1);
    if (!rows[0]) throw new NotFoundException(`outreach_not_found: proposal ${id}`);
    return toProposalDto(
      rows[0].proposal,
      rows[0].contact,
      rows[0].campaign,
      toProposalDelivery(rows[0].contact, rows[0].campaign, rows[0].channel, toProposalDeliverability(rows[0].deliverability)),
      journeySummary(rows[0].journey),
      proposalPreview(rows[0].proposal, rows[0].contact, rows[0].orgName),
    );
  }

  async proposeInitial(input: {
    campaignId: string;
    contactId: string;
    draftSubject?: string | null;
    draftBody: string;
    evidence?: Record<string, unknown>;
    proposedSendAt?: string;
  }): Promise<ProposalDto> {
    const ctx = getCurrentContext();
    const actor = ctx.actor!;
    if (!input.draftBody.trim()) throw new OutreachInvalidError('draftBody must be non-empty');
    const campaign = await this.getCampaign(input.campaignId);
    await this.assertNotJourneyManaged(campaign.id);
    const channel = await this.loadOutreachChannel(campaign.channelId);
    if (channel.type === 'email') {
      if (!input.draftSubject?.trim()) {
        throw new OutreachInvalidError('draftSubject must be non-empty for email campaigns');
      }
    }
    const contact = await this.crm.getContact(input.contactId).catch((err) => {
      if (err instanceof CrmInvalidError) throw new OutreachInvalidError(err.message);
      throw err;
    });
    if (contact.doNotContact || contact.unsubscribedAt || !contact.consentLawfulBasis) {
      throw new OutreachInvalidError(
        `contact ${input.contactId} is suppressed or has no recorded lawful basis`,
      );
    }
    assertDeliverable(contact, channel.type);
    if ((channel.type === 'voice' || channel.type === 'sms') && !contact.phone) {
      throw new OutreachInvalidError(
        `contact ${input.contactId} has no phone number — required for ${channel.type} campaigns`,
      );
    }
    if (channel.type === 'sms' && input.draftBody.length > SMS_DRAFT_MAX_CHARS) {
      throw new OutreachInvalidError(
        `draftBody is ${input.draftBody.length} characters — SMS drafts are capped at ${SMS_DRAFT_MAX_CHARS} so a message stays within a few billable segments`,
      );
    }
    const [contacted] = await ctx.db
      .select({ status: schema.outreachProposals.status })
      .from(schema.outreachProposals)
      .where(
        and(
          eq(schema.outreachProposals.campaignId, input.campaignId),
          eq(schema.outreachProposals.contactId, input.contactId),
          eq(schema.outreachProposals.kind, 'initial'),
          inArray(schema.outreachProposals.status, ['pending', 'sent', 'approved']),
        ),
      )
      .limit(1);
    if (contacted) {
      throw new ConflictException(
        `outreach_conflict: contact ${input.contactId} already has a ${contacted.status} first-touch in campaign ${input.campaignId}`,
      );
    }
    try {
      const [row] = await ctx.db
        .insert(schema.outreachProposals)
        .values({
          orgId: actor.orgId,
          campaignId: input.campaignId,
          contactId: input.contactId,
          kind: 'initial',
          draftSubject: input.draftSubject?.trim() || null,
          draftBody: input.draftBody,
          evidence: input.evidence ?? {},
          proposedSendAt: input.proposedSendAt ? new Date(input.proposedSendAt) : null,
          status: 'pending',
          proposedByActorType: actor.type,
          proposedByActorId: actor.id,
        })
        .returning();
      await this.webhooks.emit({
        type: 'outreach.proposal.created',
        payload: {
          proposalId: row!.id,
          campaignId: row!.campaignId,
          contactId: row!.contactId,
          kind: row!.kind,
        },
      });
      return toProposalDto(
        row!,
        {
          id: contact.id,
          name: contact.name,
          email: contact.email,
          phone: contact.phone,
          companyId: contact.companyId,
        },
        { id: campaign.id, name: campaign.name },
        toProposalDelivery(contact, campaign, channel, contactDeliverability(contact.deliverability)),
      );
    } catch (err) {
      if (isUniqueViolation(err, 'outreach_proposals_open_pair_uq')) {
        throw new ConflictException(
          `outreach_conflict: an initial proposal for (campaign, contact) is already pending review or scheduled to send`,
        );
      }
      throw err;
    }
  }

  async proposeReply(input: {
    conversationId: string;
    draftBody: string;
    evidence?: Record<string, unknown>;
  }): Promise<ProposalDto> {
    const ctx = getCurrentContext();
    const actor = ctx.actor!;
    if (!input.draftBody.trim()) throw new OutreachInvalidError('draftBody must be non-empty');
    const conv = await this.conv.getConversation(input.conversationId);
    const journeyRun = await this.journeyReplyOwner(conv.id);
    if (journeyRun) {
      throw new OutreachInvalidError(
        `conversation ${conv.id} is answered by journey run ${journeyRun}, which follows the reply itself`,
        'outreach_journey_managed',
      );
    }
    if (!conv.outreachCampaignId) {
      throw new OutreachInvalidError(
        `conversation ${input.conversationId} is not outreach-originated (no campaign attached)`,
      );
    }
    const replyCampaign = await this.getCampaign(conv.outreachCampaignId);
    const replyChannel = await this.loadOutreachChannel(replyCampaign.channelId);
    if (replyChannel.type !== 'email') {
      throw new OutreachInvalidError(
        `reply proposals are only supported on email campaigns; this conversation is on ${replyChannel.type}:${replyChannel.vendor}`,
      );
    }
    if (!conv.contactId) {
      throw new OutreachInvalidError(
        `conversation ${input.conversationId} has no contact bound — cannot file reply draft`,
      );
    }
    const convContactRows = await ctx.db
      .select({ email: schema.convContacts.email })
      .from(schema.convContacts)
      .where(eq(schema.convContacts.id, conv.contactId))
      .limit(1);
    const email = convContactRows[0]?.email;
    if (!email) {
      throw new OutreachInvalidError(
        `conv contact ${conv.contactId} has no email — cannot resolve to a CRM contact`,
      );
    }
    const crmContact = await this.crm.findContact({ email });
    if (!crmContact) {
      throw new OutreachInvalidError(
        `no CRM contact found for ${email} on conversation ${input.conversationId}`,
      );
    }
    const [openReply] = await ctx.db
      .select({ status: schema.outreachProposals.status })
      .from(schema.outreachProposals)
      .where(
        and(
          eq(schema.outreachProposals.campaignId, conv.outreachCampaignId),
          eq(schema.outreachProposals.contactId, crmContact.id),
          eq(schema.outreachProposals.kind, 'reply'),
          inArray(schema.outreachProposals.status, ['pending', 'approved']),
        ),
      )
      .limit(1);
    if (openReply) {
      throw new ConflictException(
        `outreach_conflict: a ${openReply.status} reply proposal already exists for this conversation`,
      );
    }
    try {
      const [row] = await ctx.db
        .insert(schema.outreachProposals)
        .values({
          orgId: actor.orgId,
          campaignId: conv.outreachCampaignId,
          contactId: crmContact.id,
          conversationId: input.conversationId,
          kind: 'reply',
          draftBody: input.draftBody,
          evidence: input.evidence ?? {},
          status: 'pending',
          proposedByActorType: actor.type,
          proposedByActorId: actor.id,
        })
        .returning();
      await this.webhooks.emit({
        type: 'outreach.proposal.created',
        payload: {
          proposalId: row!.id,
          campaignId: row!.campaignId,
          contactId: row!.contactId,
          conversationId: row!.conversationId,
          kind: row!.kind,
        },
      });
      return toProposalDto(
        row!,
        {
          id: crmContact.id,
          name: crmContact.name,
          email: crmContact.email,
          phone: crmContact.phone,
          companyId: crmContact.companyId,
        },
        { id: replyCampaign.id, name: replyCampaign.name },
        toProposalDelivery(crmContact, replyCampaign, replyChannel, contactDeliverability(crmContact.deliverability)),
      );
    } catch (err) {
      if (isUniqueViolation(err, 'outreach_proposals_open_pair_uq')) {
        throw new ConflictException(
          `outreach_conflict: a reply proposal on this conversation is already pending review or scheduled to send`,
        );
      }
      throw err;
    }
  }

  async approveProposal(id: string, opts: ApproveProposalOptions): Promise<ProposalDto> {
    const ctx = getCurrentContext();
    const actor = ctx.actor!;
    const proposal = await this.getProposal(id);
    if (proposal.status !== 'pending') {
      throw new OutreachInvalidError(`proposal ${id} is ${proposal.status}, not pending`);
    }
    if (opts.fingerprint !== proposal.draftFingerprint) {
      throw new ConflictException(
        `outreach_conflict: proposal ${id} changed after the draft being approved was rendered — ` +
          `nothing was sent and it stays pending; re-read the current draft and approve that`,
      );
    }
    this.assertHumanApprovalAllowed(proposal, actor);
    let sendAt = resolveAuthorizedSendAt(proposal, opts.sendAt);
    const decision = await this.gate(proposal, sendAt ?? new Date(), 'approve');
    if (decision?.decision === 'defer' && (!sendAt || decision.until > sendAt)) sendAt = decision.until;
    if (!sendAt) {
      await this.assertSendWindowOpen(proposal);
      const decided = await this.stampApproval(proposal, actor, null);
      const sent = await this.deliverProposal(decided, senderFor(actor), opts.publicBaseUrl);
      await this.enqueueEditCuration(sent);
      return sent;
    }
    const scheduled = await this.stampApproval(proposal, actor, sendAt);
    await this.webhooks.emit({
      type: 'outreach.proposal.scheduled',
      payload: {
        proposalId: proposal.id,
        campaignId: proposal.campaignId,
        contactId: proposal.contactId,
        kind: proposal.kind,
        sequenceStep: proposal.sequenceStep,
        scheduledSendAt: sendAt.toISOString(),
      },
    });
    return scheduled;
  }

  async approveAutomatically(
    proposal: ProposalDto,
    opts: { sendAt: Date | null; publicBaseUrl: string },
  ): Promise<ProposalDto> {
    const actor = getCurrentContext().actor!;
    if (proposal.status !== 'pending') {
      throw new OutreachInvalidError(`proposal ${proposal.id} is ${proposal.status}, not pending`);
    }
    const channelType = proposal.delivery?.channelType ?? 'email';
    const handler = this.kindHandler(proposal.kind);
    const automatic = handler
      ? channelType !== 'voice' && handler.allowsAutomaticApproval(proposal)
      : !CHANNELS_REQUIRING_HUMAN_APPROVAL.includes(channelType);
    if (!automatic) {
      throw new OutreachInvalidError(`${channelType} proposal ${proposal.id} is approved by a signed-in person, never automatically`);
    }
    const sendAt = opts.sendAt ?? ((await this.sendWindowClosedReason(proposal)) ? new Date() : null);
    if (sendAt) {
      const scheduled = await this.stampApproval(proposal, actor, sendAt);
      await this.webhooks.emit({
        type: 'outreach.proposal.scheduled',
        payload: {
          proposalId: proposal.id,
          campaignId: proposal.campaignId,
          contactId: proposal.contactId,
          kind: proposal.kind,
          scheduledSendAt: sendAt.toISOString(),
          autoApproved: true,
        },
      });
      return scheduled;
    }
    const decided = await this.stampApproval(proposal, actor, null);
    return this.deliverProposal(decided, senderFor(actor), opts.publicBaseUrl);
  }

  async sendScheduledProposal(
    id: string,
    opts: { publicBaseUrl: string },
  ): Promise<ScheduledSendResult> {
    const proposal = await this.getProposal(id);
    if (proposal.status !== 'approved') {
      return { outcome: 'skipped', proposal };
    }
    const closed = await this.sendWindowClosedReason(proposal);
    if (closed) {
      return { outcome: 'deferred', proposal, reason: closed };
    }
    const decision = await this.gate(proposal, new Date(), 'scheduled');
    if (decision?.decision === 'defer') {
      const ctx = getCurrentContext();
      const [deferred] = await ctx.db
        .update(schema.outreachProposals)
        .set({ scheduledSendAt: decision.until, updatedAt: new Date() })
        .where(eq(schema.outreachProposals.id, proposal.id))
        .returning();
      return {
        outcome: 'deferred',
        proposal: await this.rebuildProposal(deferred!, proposal),
        reason: decision.reason,
      };
    }
    const sent = await this.deliverProposal(
      proposal,
      {
        type: proposal.decidedByActorType ?? 'system',
        id: proposal.decidedByActorId ?? SEND_WORKER_ACTOR_ID,
      },
      opts.publicBaseUrl,
    );
    await this.enqueueEditCuration(sent);
    return { outcome: 'sent', proposal: sent };
  }

  async recordScheduledSendFailure(
    id: string,
    reason: string,
    opts: { terminal: boolean },
  ): Promise<ProposalDto> {
    const ctx = getCurrentContext();
    const proposal = await this.getProposal(id);
    const attempts = proposal.sendAttempts + 1;
    const giveUp = opts.terminal || attempts >= MAX_SEND_ATTEMPTS;
    const [updated] = await ctx.db
      .update(schema.outreachProposals)
      .set({
        sendAttempts: attempts,
        ...(giveUp ? { status: 'failed' as const, failureReason: redactQueryParams(reason) } : {}),
        updatedAt: new Date(),
      })
      .where(eq(schema.outreachProposals.id, id))
      .returning();
    if (giveUp) {
      await this.webhooks.emit({
        type: 'outreach.proposal.send_failed',
        payload: {
          proposalId: id,
          campaignId: proposal.campaignId,
          contactId: proposal.contactId,
          kind: proposal.kind,
          sequenceStep: proposal.sequenceStep,
          scheduledSendAt: proposal.scheduledSendAt,
          attempts,
          reason,
        },
      });
    }
    return await this.rebuildProposal(updated!, proposal);
  }

  async cancelScheduledSend(input: { id: string; reason: string }): Promise<ProposalDto> {
    const ctx = getCurrentContext();
    const actor = ctx.actor!;
    if (!input.reason.trim()) throw new OutreachInvalidError('reason must be non-empty');
    const proposal = await this.getProposal(input.id);
    if (proposal.status !== 'approved') {
      throw new OutreachInvalidError(
        `proposal ${input.id} is ${proposal.status}, not a scheduled send`,
      );
    }
    const [updated] = await ctx.db
      .update(schema.outreachProposals)
      .set({
        status: 'pending',
        scheduledSendAt: null,
        sendAttempts: 0,
        decidedByActorType: null,
        decidedByActorId: null,
        decidedAt: null,
        updatedAt: new Date(),
      })
      .where(eq(schema.outreachProposals.id, input.id))
      .returning();
    await this.webhooks.emit({
      type: 'outreach.proposal.send_canceled',
      payload: {
        proposalId: input.id,
        campaignId: proposal.campaignId,
        contactId: proposal.contactId,
        kind: proposal.kind,
        sequenceStep: proposal.sequenceStep,
        scheduledSendAt: proposal.scheduledSendAt,
        canceledByActorType: actor.type,
        canceledByActorId: actor.id,
        reason: input.reason,
      },
    });
    return await this.rebuildProposal(updated!, proposal);
  }

  private async stampApproval(
    proposal: ProposalDto,
    actor: NonNullable<ReturnType<typeof getCurrentContext>['actor']>,
    sendAt: Date | null,
  ): Promise<ProposalDto> {
    const ctx = getCurrentContext();
    const now = new Date();
    const [updated] = await ctx.db
      .update(schema.outreachProposals)
      .set({
        ...(sendAt ? { status: 'approved' as const, scheduledSendAt: sendAt } : {}),
        decidedByActorType: actor.type,
        decidedByActorId: actor.id,
        decidedAt: now,
        updatedAt: now,
      })
      .where(eq(schema.outreachProposals.id, proposal.id))
      .returning();
    return await this.rebuildProposal(updated!, proposal);
  }

  private async enqueueEditCuration(sent: ProposalDto): Promise<void> {
    const originalDraftBody = sent.originalDraftBody;
    if (originalDraftBody === null) return;
    if (sameAfterNormalizing(originalDraftBody, sent.draftBody)) return;
    if (!sent.campaignId) return;
    const campaign = await this.getCampaign(sent.campaignId);
    if (!campaign.autoCurateEdits) return;
    await this.curatorJobs.enqueue({
      jobUri: 'skill://kb/review-content',
      userPrompt: buildProposalDeltaCurationPrompt({
        proposalId: sent.id,
        campaignName: campaign.name,
      }),
      sourceEventType: 'outreach.proposal.sent',
      sourceEventPayload: {
        proposalId: sent.id,
        campaignId: sent.campaignId,
        conversationId: sent.conversationId,
      },
      dedupeKey: `kb-curation:proposal:${sent.id}`,
    });
  }

  private deliverProposal(
    proposal: ProposalDto,
    sender: ProposalSender,
    publicBaseUrl: string,
  ): Promise<ProposalDto> {
    if (proposal.kind === 'initial') {
      return this.deliverInitial(proposal, sender, publicBaseUrl);
    }
    if (proposal.kind === 'followup') {
      return this.deliverFollowup(proposal, sender);
    }
    const handler = this.kindHandler(proposal.kind);
    if (handler) return handler.deliver(proposal, sender, publicBaseUrl);
    return this.deliverReply(proposal, sender);
  }

  private async deliverInitial(
    proposal: ProposalDto,
    sender: ProposalSender,
    publicBaseUrl: string,
  ): Promise<ProposalDto> {
    const ctx = getCurrentContext();
    const actor = ctx.actor!;
    const campaign = await this.campaignOf(proposal);
    if (!campaign.enabled) {
      throw new OutreachInvalidError(`campaign ${campaign.id} is disabled`);
    }

    const channel = await this.loadOutreachChannel(campaign.channelId);

    const contact = await this.crm.getContact(proposal.contactId);
    assertEligible(contact, { class: 'marketing', channelType: channel.type });

    if (channel.type === 'voice') {
      return this.deliverInitialVoice(proposal, campaign, contact, channel);
    }

    if (channel.type === 'sms') {
      return this.deliverInitialSms(proposal, campaign, contact, sender);
    }

    if (!contact.email) {
      throw new OutreachInvalidError(`contact ${contact.id} has no email — cannot send`);
    }

    const convContact = await ctx.db.transaction(async (tx) => {
      return this.email.findOrCreateContactByEmail(tx, actor.orgId, contact.email!, contact.name ?? undefined);
    });

    const unsubscribeUrl = buildUnsubscribeUrl({
      publicBaseUrl,
      orgId: actor.orgId,
      contactId: contact.id,
      campaignId: campaign.id,
    });
    const body = composeOutreachBody({
      draftBody: proposal.draftBody,
      ctaUrl: campaign.ctaUrl,
      unsubscribeUrl,
      unsubscribeRequired: campaign.unsubscribeRequired,
    });

    const conversation = await this.conv.createConversation({
      channelId: campaign.channelId,
      body,
      subject: proposal.draftSubject ?? undefined,
      contactId: convContact.id,
      endUserId: contact.endUserId ?? undefined,
      outreachCampaignId: campaign.id,
      messageMetadata: campaign.unsubscribeRequired
        ? { listUnsubscribeUrl: unsubscribeUrl }
        : undefined,
      approvedOutreachProposalId: proposal.id,
      agentMode: 'draft_only',
      authorType: 'agent',
      authorId: sender.id,
    });

    const firstMessageId = conversation.messages[0]?.id ?? null;

    const [updated] = await ctx.db
      .update(schema.outreachProposals)
      .set({
        status: 'sent',
        conversationId: conversation.id,
        sentMessageId: firstMessageId,
        sentAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(schema.outreachProposals.id, proposal.id))
      .returning();

    await ctx.db
      .update(schema.crmContacts)
      .set({ lastContactedAt: new Date(), updatedAt: new Date() })
      .where(eq(schema.crmContacts.id, contact.id));

    await this.webhooks.emit({
      type: 'outreach.proposal.sent',
      payload: {
        proposalId: proposal.id,
        campaignId: campaign.id,
        contactId: contact.id,
        conversationId: conversation.id,
        messageId: firstMessageId,
      },
    });

    return await this.rebuildProposal(updated!, proposal);
  }

  private async deliverInitialSms(
    proposal: ProposalDto,
    campaign: CampaignDto,
    contact: { id: string; name: string | null; phone: string | null; endUserId?: string | null },
    sender: ProposalSender,
  ): Promise<ProposalDto> {
    const ctx = getCurrentContext();
    const actor = ctx.actor!;
    if (!contact.phone) {
      throw new OutreachInvalidError(`contact ${contact.id} has no phone — cannot send`);
    }

    const convContact = await ctx.db.transaction(async (tx) => {
      const found = await findOrCreateContactByPhone(
        tx,
        actor.orgId,
        contact.phone!,
        contact.name ?? undefined,
        'outreach-sms',
      );
      if (!found) throw new OutreachInvalidError(`could not resolve a contact for ${contact.phone}`);
      return found;
    });

    const body = composeSmsOutreachBody({
      draftBody: proposal.draftBody,
      ctaUrl: campaign.ctaUrl,
      unsubscribeRequired: campaign.unsubscribeRequired,
    });

    const conversation = await this.conv.createConversation({
      channelId: campaign.channelId,
      body,
      contactId: convContact.id,
      endUserId: contact.endUserId ?? undefined,
      outreachCampaignId: campaign.id,
      approvedOutreachProposalId: proposal.id,
      agentMode: 'draft_only',
      authorType: 'agent',
      authorId: sender.id,
    });

    const firstMessageId = conversation.messages[0]?.id ?? null;

    const [updated] = await ctx.db
      .update(schema.outreachProposals)
      .set({
        status: 'sent',
        conversationId: conversation.id,
        sentMessageId: firstMessageId,
        sentAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(schema.outreachProposals.id, proposal.id))
      .returning();

    await ctx.db
      .update(schema.crmContacts)
      .set({ lastContactedAt: new Date(), updatedAt: new Date() })
      .where(eq(schema.crmContacts.id, contact.id));

    await this.webhooks.emit({
      type: 'outreach.proposal.sent',
      payload: {
        proposalId: proposal.id,
        campaignId: campaign.id,
        contactId: contact.id,
        conversationId: conversation.id,
        messageId: firstMessageId,
      },
    });

    return await this.rebuildProposal(updated!, proposal);
  }

  async deliverVoiceCall(
    proposal: ProposalDto,
    contact: { id: string; name: string | null; phone: string | null },
    channelId: string,
    sentPayload: Record<string, unknown>,
  ): Promise<ProposalDto> {
    const campaign = proposal.campaignId ? await this.getCampaign(proposal.campaignId) : null;
    const channel = await this.loadOutreachChannel(channelId);
    return this.deliverInitialVoice(proposal, campaign, contact, channel, sentPayload);
  }

  private async campaignOf(proposal: ProposalDto): Promise<CampaignDto> {
    if (!proposal.campaignId) throw new OutreachInvalidError(`proposal ${proposal.id} belongs to no campaign`);
    return this.getCampaign(proposal.campaignId);
  }

  private async deliverInitialVoice(
    proposal: ProposalDto,
    campaign: Pick<CampaignDto, 'id'> | null,
    contact: { id: string; name: string | null; phone: string | null },
    channel: typeof schema.convChannels.$inferSelect,
    sentPayload: Record<string, unknown> = {},
  ): Promise<ProposalDto> {
    const ctx = getCurrentContext();
    const actor = ctx.actor!;
    if (!contact.phone) {
      throw new OutreachInvalidError(`contact ${contact.id} has no phone — cannot call`);
    }
    const caller = this.requireVoiceCaller(channel.vendor);
    const callRes = await caller
      .placeOutreachCall({
        channel,
        toNumber: contact.phone,
        customerName: contact.name ?? undefined,
        opening: proposal.draftBody,
        context: {
          outreachCampaignId: campaign?.id ?? null,
          outreachProposalId: proposal.id,
          contactId: contact.id,
        },
      })
      .catch((err) => {
        throw new OutreachInvalidError(
          `voice call failed: ${err instanceof Error ? err.message : String(err)}`,
        );
      });

    const conv = await this.createVoiceStubConversation({
      orgId: actor.orgId,
      channel,
      contact: { id: contact.id, name: contact.name, phone: contact.phone },
      proposal,
      campaign,
      callIdKey: caller.callIdMetadataKey,
      callId: callRes.callId,
    });

    const [updated] = await ctx.db
      .update(schema.outreachProposals)
      .set({
        status: 'sent',
        conversationId: conv.id,
        sentMessageId: null,
        sentAt: new Date(),
        evidence: {
          ...(proposal.evidence ?? {}),
          [caller.callIdMetadataKey]: callRes.callId,
          callStatus: callRes.status,
        },
        updatedAt: new Date(),
      })
      .where(eq(schema.outreachProposals.id, proposal.id))
      .returning();

    await ctx.db
      .update(schema.crmContacts)
      .set({ lastContactedAt: new Date(), updatedAt: new Date() })
      .where(eq(schema.crmContacts.id, contact.id));

    await this.webhooks.emit({
      type: 'outreach.proposal.sent',
      payload: {
        proposalId: proposal.id,
        campaignId: campaign?.id ?? null,
        contactId: contact.id,
        conversationId: conv.id,
        messageId: null,
        callId: callRes.callId,
        ...sentPayload,
      },
    });

    return await this.rebuildProposal(updated!, proposal);
  }

  private async createVoiceStubConversation(args: {
    orgId: string;
    channel: typeof schema.convChannels.$inferSelect;
    contact: { id: string; name: string | null; phone: string };
    proposal: ProposalDto;
    campaign: Pick<CampaignDto, 'id'> | null;
    callIdKey: string;
    callId: string;
  }): Promise<{ id: string }> {
    const actor = new ActorIdentity('system', 'outreach-voice', args.orgId, ['*'], ['admin']);
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`SELECT set_config('app.bypass_rls', 'on', true)`);
      const requestCtx: RequestContext = { db: tx, actor, correlationId: randomUUID() };
      return withContext(requestCtx, async () => {
        const convContactRows = await tx
          .select()
          .from(schema.convContacts)
          .where(
            and(
              eq(schema.convContacts.orgId, args.orgId),
              eq(schema.convContacts.phone, args.contact.phone),
            ),
          )
          .limit(1);
        let convContactId = convContactRows[0]?.id ?? null;
        if (!convContactId) {
          const [created] = await tx
            .insert(schema.convContacts)
            .values({
              orgId: args.orgId,
              phone: args.contact.phone,
              name: args.contact.name,
              metadata: { source: 'outreach-voice', crmContactId: args.contact.id },
            })
            .returning();
          convContactId = created!.id;
        }

        const next = await tx.execute<{ next: number } & Record<string, unknown>>(
          sql`SELECT conv_next_display_id(${args.orgId}) AS next`,
        );
        const displayId = next[0]!.next;
        const stubMetadata = {
          [args.callIdKey]: args.callId,
          outreachProposalId: args.proposal.id,
          ...(args.campaign ? { outreachCampaignId: args.campaign.id } : {}),
          crmContactId: args.contact.id,
        };
        const newId = makeId('ccv');
        const inserted = await tx.execute<{ id: string }>(sql`
          INSERT INTO conv_conversations
            (id, org_id, display_id, channel_id, contact_id, status, subject,
             outreach_campaign_id, agent_mode, last_message_at, metadata)
          VALUES
            (${newId}, ${args.orgId}, ${displayId}, ${args.channel.id}, ${convContactId},
             'open', NULL, ${args.campaign?.id ?? null}, 'off',
             ${new Date().toISOString()}, ${JSON.stringify(stubMetadata)}::jsonb)
          ON CONFLICT (org_id, channel_id, ((metadata ->> ${sql.raw(`'${args.callIdKey}'`)})))
            WHERE (metadata ->> ${sql.raw(`'${args.callIdKey}'`)}) IS NOT NULL
          DO NOTHING
          RETURNING id
        `);
        const insertedId = inserted[0]?.id;
        if (insertedId) return { id: insertedId };
        const existing = await tx
          .select()
          .from(schema.convConversations)
          .where(
            and(
              eq(schema.convConversations.orgId, args.orgId),
              eq(schema.convConversations.channelId, args.channel.id),
              sql`${schema.convConversations.metadata}->>${args.callIdKey} = ${args.callId}`,
            ),
          )
          .limit(1);
        if (!existing[0]) {
          throw new OutreachInvalidError('voice_stub_conv_race_lost_but_missing');
        }
        await tx
          .update(schema.convConversations)
          .set({
            outreachCampaignId: args.campaign?.id ?? null,
            metadata: { ...(existing[0].metadata), ...stubMetadata },
            updatedAt: new Date(),
          })
          .where(eq(schema.convConversations.id, existing[0].id));
        return { id: existing[0].id };
      });
    });
  }

  private async deliverReply(
    proposal: ProposalDto,
    sender: ProposalSender,
  ): Promise<ProposalDto> {
    const ctx = getCurrentContext();
    if (!proposal.conversationId) {
      throw new OutreachInvalidError(
        `reply proposal ${proposal.id} has no conversationId — cannot send`,
      );
    }
    const sent = await this.conv.sendMessage({
      conversationId: proposal.conversationId,
      body: proposal.draftBody,
      approvedOutreachProposalId: proposal.id,
      authorType: 'agent',
      authorId: sender.id,
    });

    const [updated] = await ctx.db
      .update(schema.outreachProposals)
      .set({
        status: 'sent',
        sentMessageId: sent.id,
        sentAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(schema.outreachProposals.id, proposal.id))
      .returning();

    await ctx.db
      .update(schema.crmContacts)
      .set({ lastContactedAt: new Date(), updatedAt: new Date() })
      .where(eq(schema.crmContacts.id, proposal.contactId));

    await this.webhooks.emit({
      type: 'outreach.proposal.sent',
      payload: {
        proposalId: proposal.id,
        campaignId: proposal.campaignId,
        contactId: proposal.contactId,
        conversationId: proposal.conversationId,
        messageId: sent.id,
      },
    });

    return await this.rebuildProposal(updated!, proposal);
  }

  private async deliverFollowup(
    proposal: ProposalDto,
    sender: ProposalSender,
  ): Promise<ProposalDto> {
    const ctx = getCurrentContext();
    if (!proposal.conversationId) {
      throw new OutreachInvalidError(
        `follow-up proposal ${proposal.id} has no conversationId — cannot send`,
      );
    }
    const campaign = await this.campaignOf(proposal);
    if (!campaign.enabled) {
      throw new OutreachInvalidError(`campaign ${campaign.id} is disabled`);
    }
    const contact = await this.crm.getContact(proposal.contactId);
    const followupChannel = await this.loadOutreachChannel(campaign.channelId);
    assertEligible(contact, { class: 'marketing', channelType: followupChannel.type });
    const [inbound] = await ctx.db
      .select({ id: schema.convMessages.id })
      .from(schema.convMessages)
      .where(
        and(
          eq(schema.convMessages.conversationId, proposal.conversationId),
          eq(schema.convMessages.authorType, 'end_user'),
        ),
      )
      .limit(1);
    if (inbound) {
      throw new OutreachInvalidError(
        `the prospect replied after this follow-up was drafted — dismiss it; the reply flow owns this conversation now`,
      );
    }
    const sent = await this.conv.sendMessage({
      conversationId: proposal.conversationId,
      body: proposal.draftBody,
      approvedOutreachProposalId: proposal.id,
      authorType: 'agent',
      authorId: sender.id,
    });

    const [updated] = await ctx.db
      .update(schema.outreachProposals)
      .set({
        status: 'sent',
        sentMessageId: sent.id,
        sentAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(schema.outreachProposals.id, proposal.id))
      .returning();

    await ctx.db
      .update(schema.crmContacts)
      .set({ lastContactedAt: new Date(), updatedAt: new Date() })
      .where(eq(schema.crmContacts.id, proposal.contactId));

    await this.webhooks.emit({
      type: 'outreach.proposal.sent',
      payload: {
        proposalId: proposal.id,
        campaignId: proposal.campaignId,
        contactId: proposal.contactId,
        conversationId: proposal.conversationId,
        messageId: sent.id,
        sequenceStep: proposal.sequenceStep,
      },
    });

    return await this.rebuildProposal(updated!, proposal);
  }

  private async sendDecision(proposal: ProposalDto, at: Date): Promise<SendDecision | null> {
    if (proposal.kind === 'reply') return null;
    const campaign = await this.campaignOf(proposal);
    const channelType = proposal.delivery?.channelType;
    return checkSendPolicy({
      contactId: proposal.contactId,
      now: at,
      policy: {
        channel: channelType === 'sms' || channelType === 'voice' ? channelType : 'email',
        class: 'marketing',
        timezone: campaign.cadenceRules.quietHoursTimezone,
        frequencyCapPerWeek: campaign.cadenceRules.maxPerWeekPerContact,
        cooldownHoursAfterConversation: 0,
      },
    });
  }

  private async assertNotJourneyManaged(campaignId: string): Promise<void> {
    const ctx = getCurrentContext();
    const [journey] = await ctx.db
      .select({ id: schema.journeys.id })
      .from(schema.journeys)
      .where(and(eq(schema.journeys.outreachCampaignId, campaignId), inArray(schema.journeys.status, ['live', 'paused'])))
      .limit(1);
    if (journey) {
      throw new OutreachInvalidError(
        `campaign ${campaignId} is run by journey ${journey.id}; its emails are drafted by the journey, so propose nothing here`,
        'outreach_journey_managed',
      );
    }
  }

  async markProposalViewed(id: string): Promise<ProposalDto> {
    const ctx = getCurrentContext();
    const actor = ctx.actor!;
    const proposal = await this.getProposal(id);
    if (actor.type !== 'user' || proposal.firstViewedAt) return proposal;
    const [updated] = await ctx.db
      .update(schema.outreachProposals)
      .set({
        firstViewedAt: new Date(),
        viewedByActorType: actor.type,
        viewedByActorId: actor.id,
      })
      .where(
        and(
          eq(schema.outreachProposals.id, id),
          sql`${schema.outreachProposals.firstViewedAt} IS NULL`,
        ),
      )
      .returning();
    if (!updated) return this.getProposal(id);
    return await this.rebuildProposal(updated, proposal);
  }

  async updateProposal(input: {
    id: string;
    draftSubject?: string | null;
    draftBody?: string;
    reason?: string;
  }): Promise<ProposalDto> {
    return this.applyRevision(input);
  }

  async reviseProposal(input: {
    id: string;
    reason: string;
    draftSubject?: string | null;
    draftBody?: string;
    proposedSendAt?: string | null;
  }): Promise<ProposalDto> {
    if (!input.reason.trim()) throw new OutreachInvalidError('reason must be non-empty');
    if (
      input.draftSubject === undefined &&
      input.draftBody === undefined &&
      input.proposedSendAt === undefined
    ) {
      throw new OutreachInvalidError(
        'nothing to revise — pass at least one of draftSubject, draftBody, proposedSendAt',
      );
    }
    return this.applyRevision(input);
  }

  private async applyRevision(input: {
    id: string;
    draftSubject?: string | null;
    draftBody?: string;
    proposedSendAt?: string | null;
    reason?: string;
  }): Promise<ProposalDto> {
    const ctx = getCurrentContext();
    const actor = ctx.actor!;
    const proposal = await this.getProposal(input.id);
    if (proposal.status !== 'pending') {
      throw new OutreachInvalidError(`proposal ${input.id} is ${proposal.status}, not pending`);
    }
    if (input.draftBody !== undefined && input.draftBody.trim().length === 0) {
      throw new OutreachInvalidError('draftBody cannot be empty');
    }
    let proposedSendAt: Date | null | undefined;
    if (input.proposedSendAt !== undefined) {
      proposedSendAt = input.proposedSendAt === null ? null : new Date(input.proposedSendAt);
      if (proposedSendAt !== null && Number.isNaN(proposedSendAt.getTime())) {
        throw new OutreachInvalidError('proposedSendAt must be an ISO-8601 timestamp');
      }
    }
    const now = new Date();
    const revisedAfterReview =
      proposal.firstViewedAt !== null && proposal.viewedByActorId !== actor.id;
    const patch: Record<string, unknown> = {
      updatedAt: now,
      revisionCount: proposal.revisionCount + 1,
      lastRevisedAt: now,
      lastRevisionReason: input.reason ?? null,
      revisedByActorType: actor.type,
      revisedByActorId: actor.id,
    };
    if (revisedAfterReview) patch.revisedAfterReviewAt = now;
    if (input.draftSubject !== undefined) patch.draftSubject = input.draftSubject;
    if (input.draftBody !== undefined) {
      patch.draftBody = input.draftBody;
      if (actor.type === 'user' && proposal.originalDraftBody === null) {
        patch.originalDraftBody = proposal.draftBody;
      }
    }
    if (proposedSendAt !== undefined) patch.proposedSendAt = proposedSendAt;
    const [updated] = await ctx.db
      .update(schema.outreachProposals)
      .set(patch)
      .where(eq(schema.outreachProposals.id, input.id))
      .returning();
    await this.webhooks.emit({
      type: 'outreach.proposal.updated',
      payload: {
        proposalId: input.id,
        campaignId: proposal.campaignId,
        contactId: proposal.contactId,
        reason: input.reason ?? null,
        revisionCount: proposal.revisionCount + 1,
        revisedAfterReview,
      },
    });
    return await this.rebuildProposal(updated!, proposal);
  }

  async withdrawProposal(input: { id: string; reason: string }): Promise<ProposalDto> {
    const ctx = getCurrentContext();
    const actor = ctx.actor!;
    if (!input.reason.trim()) throw new OutreachInvalidError('reason must be non-empty');
    const proposal = await this.getProposal(input.id);
    if (proposal.status !== 'pending') {
      throw new OutreachInvalidError(`proposal ${input.id} is ${proposal.status}, not pending`);
    }
    const [updated] = await ctx.db
      .update(schema.outreachProposals)
      .set({
        status: 'withdrawn',
        withdrawReason: input.reason,
        decidedByActorType: actor.type,
        decidedByActorId: actor.id,
        decidedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(schema.outreachProposals.id, input.id))
      .returning();
    await this.webhooks.emit({
      type: 'outreach.proposal.withdrawn',
      payload: {
        proposalId: input.id,
        campaignId: proposal.campaignId,
        contactId: proposal.contactId,
        kind: proposal.kind,
        sequenceStep: proposal.sequenceStep,
        reason: input.reason,
      },
    });
    return await this.rebuildProposal(updated!, proposal);
  }

  async dismissProposal(input: { id: string; reason?: string }): Promise<ProposalDto> {
    const ctx = getCurrentContext();
    const actor = ctx.actor!;
    const proposal = await this.getProposal(input.id);
    if (proposal.status !== 'pending') {
      throw new OutreachInvalidError(`proposal ${input.id} is ${proposal.status}, not pending`);
    }
    const [updated] = await ctx.db
      .update(schema.outreachProposals)
      .set({
        status: 'dismissed',
        dismissReason: input.reason ?? null,
        decidedByActorType: actor.type,
        decidedByActorId: actor.id,
        decidedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(schema.outreachProposals.id, input.id))
      .returning();
    await this.webhooks.emit({
      type: 'outreach.proposal.dismissed',
      payload: {
        proposalId: input.id,
        campaignId: proposal.campaignId,
        contactId: proposal.contactId,
        reason: input.reason ?? null,
      },
    });
    return await this.rebuildProposal(updated!, proposal);
  }

  private requireVoiceCaller(vendor: string): OutreachVoiceCaller {
    const caller = this.voiceCallers.get(vendor);
    if (!caller) {
      throw new OutreachInvalidError(`voice vendor '${vendor}' cannot place outreach calls`);
    }
    return caller;
  }

  private assertHumanApprovalAllowed(
    proposal: ProposalDto,
    actor: NonNullable<ReturnType<typeof getCurrentContext>['actor']>,
  ): void {
    const channelType = proposal.delivery?.channelType ?? 'email';
    if (!CHANNELS_REQUIRING_HUMAN_APPROVAL.includes(channelType)) return;
    if (actor.type !== 'user') {
      throw new OutreachInvalidError(
        `${channelType} proposals are approved by a signed-in person in the Munin dashboard, ` +
          `not by an agent or API key — this caller is ${actor.type}`,
      );
    }
  }

  private async sendWindowClosedReason(proposal: ProposalDto): Promise<string | null> {
    const channelType = proposal.delivery?.channelType ?? 'email';
    if (!CHANNELS_REQUIRING_HUMAN_APPROVAL.includes(channelType) || !proposal.campaignId) return null;
    const campaign = await this.campaignOf(proposal);
    const blocked = outsideCallingWindow(campaign.cadenceRules, new Date());
    if (!blocked) return null;
    return `campaign ${campaign.id} does not ${channelType === 'voice' ? 'call' : 'message'} ${blocked}`;
  }

  private async assertSendWindowOpen(proposal: ProposalDto): Promise<void> {
    const closed = await this.sendWindowClosedReason(proposal);
    if (closed) throw new OutreachInvalidError(closed);
  }

  private async assertSegmentExists(segmentId: string): Promise<void> {
    const ctx = getCurrentContext();
    const rows = await ctx.db
      .select({ id: schema.crmSegments.id })
      .from(schema.crmSegments)
      .where(eq(schema.crmSegments.id, segmentId))
      .limit(1);
    if (!rows[0]) throw new OutreachInvalidError(`segment ${segmentId} does not exist`);
  }

  private async assertCampaignNameFree(name: string, exceptId?: string): Promise<void> {
    const ctx = getCurrentContext();
    const actor = ctx.actor!;
    const [taken] = await ctx.db
      .select({ id: schema.outreachCampaigns.id })
      .from(schema.outreachCampaigns)
      .where(
        and(
          eq(schema.outreachCampaigns.orgId, actor.orgId),
          eq(schema.outreachCampaigns.name, name),
          exceptId ? ne(schema.outreachCampaigns.id, exceptId) : undefined,
        ),
      )
      .limit(1);
    if (taken) {
      throw new ConflictException(
        `outreach_conflict: campaign with name "${name}" already exists`,
      );
    }
  }

  async loadOutreachChannel(
    channelId: string,
  ): Promise<typeof schema.convChannels.$inferSelect> {
    const ctx = getCurrentContext();
    const rows = await ctx.db
      .select()
      .from(schema.convChannels)
      .where(eq(schema.convChannels.id, channelId))
      .limit(1);
    const channel = rows[0];
    if (!channel) throw new OutreachInvalidError(`channel ${channelId} does not exist`);
    if (channel.type === 'email') return channel;
    if (channel.type === 'sms') return channel;
    if (channel.type === 'voice' && this.voiceCallers.has(channel.vendor)) return channel;
    if (channel.type === 'voice') {
      throw new OutreachInvalidError(
        `voice vendor '${channel.vendor}' cannot place outreach calls; supported: ${[...this.voiceCallers.keys()].sort().join(', ')}`,
      );
    }
    throw new OutreachInvalidError(
      `channel ${channelId} is ${channel.type}:${channel.vendor}; outreach campaigns require an email, sms, or voice channel`,
    );
  }

  async exportOutreach(): Promise<OutreachExportData> {
    const ctx = getCurrentContext();
    const [campaigns, proposals] = await Promise.all([
      ctx.db
        .select()
        .from(schema.outreachCampaigns)
        .where(isNotNull(schema.outreachCampaigns.segmentId))
        .orderBy(asc(schema.outreachCampaigns.createdAt)),
      ctx.db
        .select()
        .from(schema.outreachProposals)
        .where(ne(schema.outreachProposals.kind, 'journey'))
        .orderBy(asc(schema.outreachProposals.createdAt)),
    ]);
    return {
      campaigns: campaigns.map((c) => ({
        id: c.id,
        name: c.name,
        brief: c.brief,
        segmentId: c.segmentId!,
        channelId: c.channelId,
        cadenceRules: c.cadenceRules,
        sequenceSteps: c.sequenceSteps,
        extractionSchema: c.extractionSchema,
        ctaUrl: c.ctaUrl,
        autoDraftFirstTouch: c.autoDraftFirstTouch,
        autoDraftReplies: c.autoDraftReplies,
        autoCurateEdits: c.autoCurateEdits,
        unsubscribeRequired: c.unsubscribeRequired,
      })),
      proposals: proposals.flatMap((p) => (p.campaignId ? [{ ...p, campaignId: p.campaignId }] : [])).map((p) => ({
        id: p.id,
        campaignId: p.campaignId,
        contactId: p.contactId,
        conversationId: p.conversationId,
        kind: p.kind as ProposalKind,
        sequenceStep: p.sequenceStep,
        draftSubject: p.draftSubject,
        draftBody: p.draftBody,
        evidence: p.evidence,
        proposedSendAt: p.proposedSendAt ? p.proposedSendAt.toISOString() : null,
        status: p.status as ProposalStatus,
      })),
    };
  }

  async importOutreach(data: OutreachExportData, priorIdMap: IdMap = {}): Promise<ImportResult> {
    const ctx = getCurrentContext();
    const actor = ctx.actor!;
    const result = newImportResult();
    result.idMap = { ...priorIdMap };

    await assertPriorTargetsInOrg('outreach_import_invalid', result.idMap, priorIdMap, [
      {
        kind: 'segment',
        sourceIds: data.campaigns.map((c) => c.segmentId),
        findInOrg: (ids) =>
          ctx.db
            .select({ id: schema.crmSegments.id })
            .from(schema.crmSegments)
            .where(and(eq(schema.crmSegments.orgId, actor.orgId), inArray(schema.crmSegments.id, ids))),
      },
      {
        kind: 'channel',
        sourceIds: data.campaigns.map((c) => c.channelId),
        findInOrg: (ids) =>
          ctx.db
            .select({ id: schema.convChannels.id })
            .from(schema.convChannels)
            .where(and(eq(schema.convChannels.orgId, actor.orgId), inArray(schema.convChannels.id, ids))),
      },
    ]);

    for (const campaign of data.campaigns) {
      const segmentId = resolveId(result.idMap, campaign.segmentId);
      const channelId = resolveId(result.idMap, campaign.channelId);
      if (!segmentId || !channelId) {
        result.warnings.push(
          `campaign "${campaign.name}" skipped: ${!segmentId ? 'segment' : 'channel'} was not part of this import — import CRM and Conversations first and pass their idMap`,
        );
        result.skipped++;
        continue;
      }
      const existing = await this.findCampaignByName(actor.orgId, campaign.name);
      if (existing) {
        result.idMap[campaign.id] = existing.id;
        result.skipped++;
        continue;
      }
      const created = await this.createCampaign({
        name: campaign.name,
        brief: campaign.brief,
        segmentId,
        channelId,
        cadenceRules: campaign.cadenceRules,
        extractionSchema: campaign.extractionSchema,
        ctaUrl: campaign.ctaUrl,
        enabled: false,
        autoDraftFirstTouch: campaign.autoDraftFirstTouch,
        autoDraftReplies: campaign.autoDraftReplies,
        autoCurateEdits: campaign.autoCurateEdits,
        unsubscribeRequired: campaign.unsubscribeRequired,
      });
      result.idMap[campaign.id] = created.id;
      result.created++;
      result.warnings.push(
        `campaign "${campaign.name}" imported disabled — re-enable it once the channel credentials are re-entered on this server`,
      );
      if (campaign.sequenceSteps?.length) {
        await ctx.db
          .update(schema.outreachCampaigns)
          .set({ sequenceSteps: campaign.sequenceSteps })
          .where(eq(schema.outreachCampaigns.id, created.id));
        result.warnings.push(
          `campaign "${campaign.name}" carries ${campaign.sequenceSteps.length} follow-up step(s) that no longer run; turn it into a journey to follow people up`,
        );
      }
    }

    await assertPriorTargetsInOrg('outreach_import_invalid', result.idMap, priorIdMap, [
      {
        kind: 'campaign',
        sourceIds: data.proposals.map((p) => p.campaignId),
        findInOrg: (ids) =>
          ctx.db
            .select({ id: schema.outreachCampaigns.id })
            .from(schema.outreachCampaigns)
            .where(
              and(
                eq(schema.outreachCampaigns.orgId, actor.orgId),
                inArray(schema.outreachCampaigns.id, ids),
              ),
            ),
      },
      {
        kind: 'contact',
        sourceIds: data.proposals.map((p) => p.contactId),
        findInOrg: (ids) =>
          ctx.db
            .select({ id: schema.crmContacts.id })
            .from(schema.crmContacts)
            .where(and(eq(schema.crmContacts.orgId, actor.orgId), inArray(schema.crmContacts.id, ids))),
      },
      {
        kind: 'conversation',
        sourceIds: data.proposals.map((p) => p.conversationId),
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
    ]);

    for (const proposal of data.proposals) {
      if (proposal.kind === 'journey') {
        result.warnings.push(`proposal ${proposal.id} skipped: journey proposals belong to a journey run and are never imported`);
        result.skipped++;
        continue;
      }
      const campaignId = resolveId(result.idMap, proposal.campaignId);
      const contactId = resolveId(result.idMap, proposal.contactId);
      if (!campaignId || !contactId) {
        result.warnings.push(
          `proposal ${proposal.id} skipped: its campaign or contact was not part of this import`,
        );
        result.skipped++;
        continue;
      }
      const existing = await this.findProposalByKey(
        campaignId,
        contactId,
        proposal.kind,
        proposal.sequenceStep,
      );
      if (existing) {
        result.idMap[proposal.id] = existing.id;
        result.skipped++;
        continue;
      }
      const conversationId = resolveId(result.idMap, proposal.conversationId) ?? null;
      if (proposal.status === 'approved') {
        result.warnings.push(
          `proposal ${proposal.id} was scheduled to send on the source server — imported as pending instead, so nothing leaves this server without a fresh approval`,
        );
      }
      const [row] = await ctx.db
        .insert(schema.outreachProposals)
        .values({
          orgId: actor.orgId,
          campaignId,
          contactId,
          conversationId,
          kind: proposal.kind,
          sequenceStep: proposal.sequenceStep ?? null,
          draftSubject: proposal.draftSubject,
          draftBody: proposal.draftBody,
          evidence: proposal.evidence,
          proposedSendAt: proposal.proposedSendAt ? new Date(proposal.proposedSendAt) : null,
          status: proposal.status === 'approved' ? 'pending' : proposal.status,
          proposedByActorType: actor.type,
          proposedByActorId: actor.id,
        })
        .returning();
      result.idMap[proposal.id] = row!.id;
      result.created++;
    }
    return result;
  }

  private async findCampaignByName(
    orgId: string,
    name: string,
  ): Promise<{ id: string } | null> {
    const ctx = getCurrentContext();
    const rows = await ctx.db
      .select({ id: schema.outreachCampaigns.id })
      .from(schema.outreachCampaigns)
      .where(and(eq(schema.outreachCampaigns.orgId, orgId), eq(schema.outreachCampaigns.name, name)))
      .limit(1);
    return rows[0] ?? null;
  }

  private async findProposalByKey(
    campaignId: string,
    contactId: string,
    kind: ProposalKind,
    sequenceStep?: number | null,
  ): Promise<{ id: string } | null> {
    const ctx = getCurrentContext();
    const filters: SQL[] = [
      eq(schema.outreachProposals.campaignId, campaignId),
      eq(schema.outreachProposals.contactId, contactId),
      eq(schema.outreachProposals.kind, kind),
    ];
    if (kind === 'followup' && sequenceStep != null) {
      filters.push(eq(schema.outreachProposals.sequenceStep, sequenceStep));
    }
    const rows = await ctx.db
      .select({ id: schema.outreachProposals.id })
      .from(schema.outreachProposals)
      .where(and(...filters))
      .limit(1);
    return rows[0] ?? null;
  }
}

function assertValidExtractionSchema(fields: ExtractionField[]): void {
  if (fields.length > MAX_EXTRACTION_FIELDS) {
    throw new OutreachInvalidError(
      `extractionSchema has ${fields.length} fields — at most ${MAX_EXTRACTION_FIELDS} are allowed`,
    );
  }
  const seen = new Set<string>();
  for (const field of fields) {
    if (seen.has(field.key)) {
      throw new OutreachInvalidError(`extractionSchema has duplicate key '${field.key}'`);
    }
    seen.add(field.key);
    if (RESERVED_EXTRACTION_KEYS.includes(field.key)) {
      throw new OutreachInvalidError(
        `extractionSchema key '${field.key}' is reserved — every call-outcome pass writes it`,
      );
    }
    if (field.type === 'enum' && !field.options?.length) {
      throw new OutreachInvalidError(
        `extractionSchema field '${field.key}' is type enum and needs options`,
      );
    }
    if (field.type !== 'enum' && field.options?.length) {
      throw new OutreachInvalidError(
        `extractionSchema field '${field.key}' has options but is type ${field.type}`,
      );
    }
  }
}

function toCampaignDto(row: typeof schema.outreachCampaigns.$inferSelect, journeyId: string | null): CampaignDto {
  return {
    id: row.id,
    name: row.name,
    brief: row.brief,
    segmentId: row.segmentId,
    channelId: row.channelId,
    cadenceRules: row.cadenceRules,
    sequenceSteps: row.sequenceSteps,
    extractionSchema: row.extractionSchema,
    ctaUrl: row.ctaUrl,
    enabled: row.enabled,
    autoDraftFirstTouch: row.autoDraftFirstTouch,
    autoDraftReplies: row.autoDraftReplies,
    autoCurateEdits: row.autoCurateEdits,
    unsubscribeRequired: row.unsubscribeRequired,
    journeyId,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toProposalDto(
  row: typeof schema.outreachProposals.$inferSelect,
  contact: {
    id: string | null;
    name: string | null;
    email: string | null;
    phone?: string | null;
    companyName?: string | null;
    companyId: string | null;
  } | null = null,
  campaign: {
    id: string | null;
    name: string | null;
    ctaUrl?: string | null;
    unsubscribeRequired?: boolean | null;
  } | null = null,
  delivery: ProposalDelivery | null = null,
  journey: ProposalJourneySummary | null = null,
  preview: MergePreview | null = null,
): ProposalDto {
  return {
    id: row.id,
    campaignId: row.campaignId,
    journeyId: row.journeyId,
    contactId: row.contactId,
    conversationId: row.conversationId,
    kind: row.kind as ProposalKind,
    sequenceStep: row.sequenceStep,
    draftSubject: row.draftSubject,
    draftBody: row.draftBody,
    originalDraftBody: row.originalDraftBody,
    draftFingerprint: draftFingerprint(row),
    evidence: row.evidence,
    journeyEnrollmentId: row.journeyEnrollmentId,
    journeyStepRunId: row.journeyStepRunId,
    journeyDelivery: row.journeyDelivery,
    proposedSendAt: row.proposedSendAt?.toISOString() ?? null,
    scheduledSendAt: row.scheduledSendAt?.toISOString() ?? null,
    sendAttempts: row.sendAttempts,
    status: row.status as ProposalStatus,
    proposedByActorType: row.proposedByActorType,
    proposedByActorId: row.proposedByActorId,
    decidedByActorType: row.decidedByActorType,
    decidedByActorId: row.decidedByActorId,
    decidedAt: row.decidedAt?.toISOString() ?? null,
    firstViewedAt: row.firstViewedAt?.toISOString() ?? null,
    viewedByActorType: row.viewedByActorType,
    viewedByActorId: row.viewedByActorId,
    revisionCount: row.revisionCount,
    lastRevisedAt: row.lastRevisedAt?.toISOString() ?? null,
    lastRevisionReason: row.lastRevisionReason,
    revisedByActorType: row.revisedByActorType,
    revisedByActorId: row.revisedByActorId,
    revisedAfterReviewAt: row.revisedAfterReviewAt?.toISOString() ?? null,
    sentAt: row.sentAt?.toISOString() ?? null,
    sentMessageId: row.sentMessageId,
    failureReason: row.failureReason,
    dismissReason: row.dismissReason,
    withdrawReason: row.withdrawReason,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    contact:
      contact && contact.id
        ? {
            id: contact.id,
            name: contact.name,
            email: contact.email,
            phone: contact.phone ?? null,
            companyId: contact.companyId,
            companyName: contact.companyName ?? null,
          }
        : null,
    campaign:
      campaign && campaign.id
        ? { id: campaign.id, name: campaign.name ?? '', ctaUrl: campaign.ctaUrl ?? null }
        : null,
    journey,
    delivery,
    preview,
  };
}

function proposalPreview(
  row: Pick<typeof schema.outreachProposals.$inferSelect, 'journeyDelivery' | 'draftSubject' | 'draftBody'>,
  contact: { id: string | null; name: string | null; customFields: Record<string, unknown> | null } | null,
  orgName: string | null,
): MergePreview | null {
  const delivery = JourneyDeliverySchema.safeParse(row.journeyDelivery);
  if (!delivery.success || !contact?.id) return null;
  return previewJourneyMerge(
    { channel: delivery.data.channel, subject: row.draftSubject, body: row.draftBody },
    { name: contact.name, customFields: contact.customFields },
    orgName,
  );
}

function toProposalSummaryDto(
  row: Omit<typeof schema.outreachProposals.$inferSelect, 'evidence'>,
  hasEvidence: boolean,
  contact: Parameters<typeof toProposalDto>[1],
  campaign: Parameters<typeof toProposalDto>[2],
  delivery: ProposalDelivery | null,
  journey: ProposalJourneySummary | null = null,
  preview: MergePreview | null = null,
): ProposalSummaryDto {
  const { evidence: _evidence, ...summary } = toProposalDto(
    { ...row, evidence: {} },
    contact,
    campaign,
    delivery,
    journey,
    preview,
  );
  return { ...summary, hasEvidence };
}

export function senderFor(actor: NonNullable<ReturnType<typeof getCurrentContext>['actor']>): ProposalSender {
  return { type: actor.type, id: actor.id };
}

function resolveAuthorizedSendAt(
  proposal: ProposalDto,
  explicit: string | null | undefined,
): Date | null {
  if (explicit === null) return null;
  if (explicit !== undefined) {
    const at = new Date(explicit);
    if (Number.isNaN(at.getTime())) {
      throw new OutreachInvalidError('sendAt must be an ISO-8601 timestamp');
    }
    if (at.getTime() <= Date.now()) {
      throw new OutreachInvalidError(
        'sendAt must be in the future — omit it to send now, or pass null to override a scheduled draft',
      );
    }
    return at;
  }
  if (!proposal.proposedSendAt) return null;
  const proposed = new Date(proposal.proposedSendAt);
  if (Number.isNaN(proposed.getTime()) || proposed.getTime() <= Date.now()) return null;
  return proposed;
}

function outsideCallingWindow(rules: CadenceRules, now: Date): string | null {
  const zone = rules.quietHoursTimezone;
  const local = localDateAndMinute(now, zone);
  if (rules.blackoutDates?.includes(local.date)) return `on ${local.date}`;
  const { quietHoursStart, quietHoursEnd } = rules;
  if (!quietHoursStart || !quietHoursEnd) return null;
  const start = toMinuteOfDay(quietHoursStart);
  const end = toMinuteOfDay(quietHoursEnd);
  if (start === end) return null;
  const quiet =
    start < end
      ? local.minute >= start && local.minute < end
      : local.minute >= start || local.minute < end;
  if (!quiet) return null;
  const where = zone ? `${quietHoursStart}–${quietHoursEnd} ${zone}` : `${quietHoursStart}–${quietHoursEnd} UTC`;
  return `between ${where}`;
}

function localDateAndMinute(now: Date, timeZone: string | undefined): { date: string; minute: number } {
  const utc = {
    date: now.toISOString().slice(0, 10),
    minute: now.getUTCHours() * 60 + now.getUTCMinutes(),
  };
  if (!timeZone) return utc;
  let parts: Intl.DateTimeFormatPart[];
  try {
    parts = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(now);
  } catch {
    return utc;
  }
  const at = (type: string) => parts.find((p) => p.type === type)?.value ?? '00';
  const hour = at('hour') === '24' ? '00' : at('hour');
  return {
    date: `${at('year')}-${at('month')}-${at('day')}`,
    minute: Number(hour) * 60 + Number(at('minute')),
  };
}

function toMinuteOfDay(hhmm: string): number {
  const [h, m] = hhmm.split(':');
  return Number(h) * 60 + Number(m);
}

function toProposalDelivery(
  contact: { email: string | null; phone?: string | null } | null,
  campaign: { ctaUrl?: string | null; unsubscribeRequired?: boolean | null } | null,
  channel: {
    id: string | null;
    type: string | null;
    vendor: string | null;
    config?: unknown;
  } | null,
  deliverability: ProposalDeliverability | null,
): ProposalDelivery | null {
  if (!channel?.id || !channel.type) return null;
  const isEmail = channel.type === 'email';
  const sender = channelSender(channel.type, channel.config);
  return {
    channelId: channel.id,
    channelType: channel.type,
    vendor: channel.vendor ?? '',
    destination: (isEmail ? contact?.email : channel.type === 'chat' ? null : contact?.phone) ?? null,
    destinationDeliverability: isEmail ? deliverability : null,
    sender: sender.address,
    senderName: sender.name,
    appendsCta: isEmail && Boolean(campaign?.ctaUrl),
    appendsUnsubscribe: isEmail && campaign?.unsubscribeRequired === true,
  };
}

function toProposalDeliverability(
  row: { state: string | null; reason: string | null; stateChangedAt: Date | null } | null,
): ProposalDeliverability | null {
  if (!row?.state || row.state === 'valid' || !row.stateChangedAt) return null;
  return {
    state: row.state as AddressDeliverabilityState,
    reason: row.reason,
    stateChangedAt: row.stateChangedAt.toISOString(),
  };
}

function contactDeliverability(
  state: AddressDeliverabilityDto | null,
): ProposalDeliverability | null {
  if (!state || state.state === 'valid') return null;
  return { state: state.state, reason: state.reason, stateChangedAt: state.stateChangedAt };
}

function channelSender(
  channelType: string,
  config: unknown,
): { address: string | null; name: string | null } {
  const surfaced = publicChannelConfig(config);
  if (channelType === 'email') {
    const addressing = surfaced['addressing'];
    if (!addressing || typeof addressing !== 'object') return { address: null, name: null };
    const record = addressing as Record<string, unknown>;
    return {
      address: readString(record['fromAddress']),
      name: readString(record['fromName']),
    };
  }
  return { address: readString(surfaced['fromNumber']), name: null };
}

function readString(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null;
}

function isUniqueViolation(err: unknown, constraint: string): boolean {
  if (!err || typeof err !== 'object') return false;
  const cause = (err as { cause?: unknown }).cause;
  const target = (cause && typeof cause === 'object' ? cause : err) as {
    code?: string;
    constraint_name?: string;
  };
  return target.code === '23505' && target.constraint_name === constraint;
}

function clampLimit(value: number | undefined, fallback: number, max: number): number {
  if (value === undefined || value <= 0) return fallback;
  return Math.min(value, max);
}

export function buildUnsubscribeUrl(input: {
  publicBaseUrl: string;
  orgId: string;
  contactId: string;
  campaignId: string;
}): string {
  const token = signUnsubscribeToken({
    orgId: input.orgId,
    contactId: input.contactId,
    campaignId: input.campaignId,
  });
  const base = stripTrailingSlashes(input.publicBaseUrl);
  return `${base}/v1/outreach/unsubscribe?token=${encodeURIComponent(token)}`;
}

export function composeSmsOutreachBody(input: {
  draftBody: string;
  ctaUrl: string | null;
  unsubscribeRequired: boolean;
}): string {
  let body = input.draftBody.trim();
  if (input.ctaUrl) body += ` ${input.ctaUrl}`;
  if (input.unsubscribeRequired) body += ' Reply STOP to opt out.';
  return body;
}

function composeOutreachBody(input: {
  draftBody: string;
  ctaUrl: string | null;
  unsubscribeUrl: string;
  unsubscribeRequired: boolean;
}): string {
  let body = input.draftBody.trimEnd();
  if (input.ctaUrl) {
    body += `\n\n${input.ctaUrl}`;
  }
  if (input.unsubscribeRequired) {
    body += `\n\n---\n[Unsubscribe](${input.unsubscribeUrl})`;
  }
  return body;
}

export function personalizeSms(
  text: string,
  contact: { name: string | null; customFields?: Record<string, unknown> | null },
): string {
  return personalizeText(text, { name: contact.name?.trim() ?? null, customFields: contact.customFields });
}

function sequencesRetired(): OutreachInvalidError {
  return new OutreachInvalidError(
    'campaign follow-up sequences are retired; build the sequence as a journey instead (journeys_create_from_campaign converts an existing one)',
    'outreach_sequences_retired',
  );
}

function journeySummary(row: { id: string | null; name: string | null } | null): ProposalJourneySummary | null {
  return row?.id && row.name ? { id: row.id, name: row.name } : null;
}
