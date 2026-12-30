import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { schema } from '@getmunin/db';
import {
  and,
  asc,
  desc,
  eq,
  ilike,
  inArray,
  isNotNull,
  ne,
  or,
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
  type ReviewOrder,
} from '../../common/review-decision.ts';
import { likePattern } from '../../common/contains-search.ts';
import { getCurrentContext, WebhookDispatcher } from '@getmunin/core';
import {
  QUOTAS_SERVICE,
  QuotaExceededError,
  type QuotasService,
} from '../../common/quotas/quotas.service.ts';
import {
  assertPriorTargetsInOrg,
  newImportResult,
  resolveId,
  type ImportTargetCheck,
} from '../../common/transfer/transfer.helpers.ts';
import type { IdMap, ImportResult } from '../../common/transfer/transfer.types.ts';
import { mergeFingerprint } from './merge-fingerprint.ts';
import { CrmInvalidError } from './crm.errors.ts';
import { normalizeRegistration, type CompanyRegistration } from './company-registration.ts';
import {
  OUTREACH_ELIGIBILITY_FLOOR,
  SEGMENT_EVENT_FILTER_MAX,
  segmentMatchFilters,
  type SegmentEventFilter,
} from './segment-filter.ts';
import { judgeOwnContact } from './own-contact.ts';
import { contactEmailHeld, linkEndUserContact, trustedEndUserEmail } from './end-user-contact.ts';
import { isProvisionalIdentity } from '../analytics/visitor-identity.ts';
import {
  isSelfReportedIdentity,
  SENDER_AUTH_METADATA_KEY,
} from '../connectors/identity-provenance.ts';
import { readLatestTurnSenderAuthBlock } from '../connectors/latest-turn-sender-auth.ts';
import { AddressDeliverabilityService } from './address-deliverability.service.ts';
import { normalizeAddress, type AddressDeliverabilityDto } from './address-deliverability.ts';

export { mergeFingerprint } from './merge-fingerprint.ts';

export { CrmInvalidError } from './crm.errors.ts';

export const ACTIVITY_TYPES = ['note', 'call', 'email', 'meeting', 'task'] as const;
export type ActivityType = (typeof ACTIVITY_TYPES)[number];
export const RELATIONSHIP_TYPES = ['contact', 'company', 'deal'] as const;
export type RelationshipEntityType = (typeof RELATIONSHIP_TYPES)[number];

export interface ContactDto {
  id: string;
  name: string | null;
  email: string | null;
  phone: string | null;
  title: string | null;
  address: string | null;
  companyId: string | null;
  endUserId: string | null;
  ownerUserId: string | null;
  tags: string[];
  customFields: Record<string, unknown>;
  aiSummary: string | null;
  aiNextAction: string | null;
  engagementScore: number;
  doNotContact: boolean;
  unsubscribedAt: string | null;
  lastContactedAt: string | null;
  consentLawfulBasis: ConsentLawfulBasis | null;
  consentGivenAt: string | null;
  consentSource: string | null;
  consentEvidence: Record<string, unknown> | null;
  deliverability: AddressDeliverabilityDto | null;
  createdAt: string;
  updatedAt: string;
}

export interface ConversationIdentityInput {
  conversationId: string;
  name?: string;
  email?: string;
  phone?: string;
  title?: string;
}

export interface ConversationIdentityResult {
  action: 'created' | 'filled' | 'unchanged' | 'skipped';
  contactId: string | null;
  fields: string[];
  reason?: 'no_end_user' | 'automated_sender' | 'nothing_to_record';
}

export const CONSENT_LAWFUL_BASES = ['consent', 'legitimate_interest', 'contract'] as const;
export type ConsentLawfulBasis = (typeof CONSENT_LAWFUL_BASES)[number];

export interface SegmentFilter {
  tagsAny?: string[];
  tagsAll?: string[];
  companyId?: string;
  searchQuery?: string;
  contactedSince?: string;
  events?: SegmentEventFilter[];
}

export interface SegmentDto {
  id: string;
  name: string;
  description: string | null;
  filterDefinition: SegmentFilter;
  createdAt: string;
  updatedAt: string;
}

export interface CompanyDto {
  id: string;
  name: string;
  domain: string | null;
  registrationCountry: string | null;
  registrationNumber: string | null;
  ownerUserId: string | null;
  tags: string[];
  customFields: Record<string, unknown>;
  aiSummary: string | null;
  aiNextAction: string | null;
  engagementScore: number;
  createdAt: string;
  updatedAt: string;
}

export interface CompanyDetailDto extends CompanyDto {
  contactCount: number;
  openDealCount: number;
}

export type CompanyLookupMatch =
  | { matchedBy: 'registration'; input: CompanyRegistration; company: CompanyDto }
  | { matchedBy: 'domain'; input: { domain: string }; company: CompanyDto };

export interface CompanyLookupResult {
  matches: CompanyLookupMatch[];
  invalid: { input: CompanyRegistration | { domain: string }; error: string }[];
}

export interface CompanyPatch {
  name?: string;
  domain?: string | null;
  registration?: CompanyRegistration | null;
  ownerUserId?: string | null;
  tags?: string[];
  customFields?: Record<string, unknown>;
}

export interface PipelineDto {
  id: string;
  name: string;
  slug: string;
  position: number;
  stages: StageDto[];
}

export interface StageDto {
  id: string;
  name: string;
  position: number;
  winLoss: 'open' | 'won' | 'lost';
}

export interface DealDto {
  id: string;
  name: string;
  pipelineId: string;
  stageId: string;
  amountCents: number | null;
  currency: string | null;
  primaryContactId: string | null;
  companyId: string | null;
  ownerUserId: string | null;
  expectedCloseAt: string | null;
  closedAt: string | null;
  aiSummary: string | null;
  aiNextAction: string | null;
  engagementScore: number;
  createdAt: string;
  updatedAt: string;
}

export interface ActivityDto {
  id: string;
  type: ActivityType;
  subject: string | null;
  body: string | null;
  contactId: string | null;
  companyId: string | null;
  dealId: string | null;
  endUserId: string | null;
  actorType: string;
  actorId: string;
  dueAt: string | null;
  completedAt: string | null;
  createdAt: string;
}

export const MERGE_CONFIDENCES = ['high', 'medium'] as const;
export type MergeConfidence = (typeof MERGE_CONFIDENCES)[number];

export const MERGE_STATUSES = ['pending', 'applied', 'dismissed'] as const;
export type MergeStatus = (typeof MERGE_STATUSES)[number];

export interface MergeProposalContactSummary {
  id: string;
  name: string | null;
  email: string | null;
  phone: string | null;
  companyId: string | null;
  companyName: string | null;
  endUserId: string | null;
  title: string | null;
  address: string | null;
  tags: string[];
  customFields: Record<string, unknown>;
  aiSummary: string | null;
  aiNextAction: string | null;
  engagementScore: number;
  doNotContact: boolean;
  unsubscribedAt: string | null;
  lastContactedAt: string | null;
  consentLawfulBasis: string | null;
  consentSource: string | null;
  createdAt: string;
}

export interface MergeImpactOutreach {
  id: string;
  campaignName: string | null;
  scheduledSendAt: string | null;
}

export interface MergeImpact {
  duplicateId: string;
  pendingOutreach: MergeImpactOutreach[];
  supersededProposalCount: number;
}

export interface MergeProposalDto {
  id: string;
  contactA: MergeProposalContactSummary;
  contactB: MergeProposalContactSummary;
  mergeFingerprint: string;
  confidence: MergeConfidence;
  evidence: Record<string, unknown>;
  recommendedKeeperId: string;
  recommendedPatch: Record<string, unknown>;
  impact: MergeImpact | null;
  status: MergeStatus;
  dismissReason: string | null;
  proposedByActorType: string;
  proposedByActorId: string;
  decidedByActorType: string | null;
  decidedByActorId: string | null;
  decidedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CrmStageExport {
  id: string;
  name: string;
  position: number;
  winLoss: 'open' | 'won' | 'lost';
}

export interface CrmPipelineExport {
  id: string;
  name: string;
  slug: string;
  stages: CrmStageExport[];
}

export interface CrmSegmentExport {
  id: string;
  name: string;
  description: string | null;
  filterDefinition: SegmentFilter;
}

export interface CrmCompanyExport {
  id: string;
  name: string;
  domain: string | null;
  registrationCountry?: string | null;
  registrationNumber?: string | null;
  tags: string[];
  customFields: Record<string, unknown>;
}

export interface CrmContactExport {
  id: string;
  companyId: string | null;
  name: string | null;
  email: string | null;
  phone: string | null;
  title: string | null;
  address: string | null;
  tags: string[];
  customFields: Record<string, unknown>;
}

export interface CrmDealExport {
  id: string;
  name: string;
  pipelineId: string;
  stageId: string;
  amountCents: number | null;
  currency: string | null;
  primaryContactId: string | null;
  companyId: string | null;
  expectedCloseAt: string | null;
}

export interface CrmActivityExport {
  id: string;
  type: ActivityType;
  subject: string | null;
  body: string | null;
  contactId: string | null;
  companyId: string | null;
  dealId: string | null;
  dueAt: string | null;
  completedAt: string | null;
  metadata: Record<string, unknown>;
}

export interface CrmRelationshipExport {
  id: string;
  fromType: RelationshipEntityType;
  fromId: string;
  toType: RelationshipEntityType;
  toId: string;
  role: string;
  startedAt: string | null;
  endedAt: string | null;
  metadata: Record<string, unknown>;
}

export interface CrmExportData {
  pipelines: CrmPipelineExport[];
  segments: CrmSegmentExport[];
  companies: CrmCompanyExport[];
  contacts: CrmContactExport[];
  deals: CrmDealExport[];
  activities: CrmActivityExport[];
  relationships: CrmRelationshipExport[];
}

@Injectable()
export class CrmService {
  constructor(
    @Inject(WebhookDispatcher) private readonly webhooks: WebhookDispatcher,
    @Inject(QUOTAS_SERVICE) private readonly quotas: QuotasService,
    private readonly deliverability: AddressDeliverabilityService,
  ) {}

  private async hydrateContact(row: ContactRow): Promise<ContactDto> {
    return toContactDto(row, await this.deliverability.lookup(row.email));
  }

  private async hydrateContacts(rows: ContactRow[]): Promise<ContactDto[]> {
    const states = await this.deliverability.lookupMany(rows.map((r) => r.email));
    return rows.map((r) => toContactDto(r, states.get(normalizeAddress(r.email) ?? '') ?? null));
  }

  async listContacts(input: {
    companyId?: string;
    tag?: string;
    limit?: number;
  }): Promise<ContactDto[]> {
    const ctx = getCurrentContext();
    const limit = clampLimit(input.limit, 50, 200);
    const filters: SQL[] = [];
    if (input.companyId) filters.push(eq(schema.crmContacts.companyId, input.companyId));
    if (input.tag) {
      filters.push(sql`${schema.crmContacts.tags} @> ${JSON.stringify([input.tag])}::jsonb`);
    }
    const rows = await ctx.db
      .select()
      .from(schema.crmContacts)
      .where(filters.length === 0 ? undefined : and(...filters))
      .orderBy(desc(schema.crmContacts.updatedAt))
      .limit(limit);
    return this.hydrateContacts(rows);
  }

  async getContact(id: string): Promise<ContactDto> {
    const ctx = getCurrentContext();
    const rows = await ctx.db
      .select()
      .from(schema.crmContacts)
      .where(eq(schema.crmContacts.id, id))
      .limit(1);
    if (!rows[0]) throw new NotFoundException(`crm_not_found: contact ${id}`);
    return this.hydrateContact(rows[0]);
  }

  async getMyContact(): Promise<ContactDto> {
    const ctx = getCurrentContext();
    const actor = ctx.actor!;
    if (!actor.endUserId) throw new CrmInvalidError('end-user identity required');
    const rows = await ctx.db
      .select()
      .from(schema.crmContacts)
      .where(eq(schema.crmContacts.endUserId, actor.endUserId))
      .limit(1);
    if (!rows[0]) throw new NotFoundException(`crm_not_found: no contact linked to your end-user record`);
    return this.hydrateContact(rows[0]);
  }

  async getMyVerifiedContact(): Promise<ContactDto> {
    const ctx = getCurrentContext();
    const actor = ctx.actor!;
    if (!actor.endUserId) throw new CrmInvalidError('end-user identity required');
    const [endUser] = await ctx.db
      .select({
        email: schema.endUsers.email,
        phone: schema.endUsers.phone,
        metadata: schema.endUsers.metadata,
      })
      .from(schema.endUsers)
      .where(eq(schema.endUsers.id, actor.endUserId))
      .limit(1);
    if (!endUser) throw new CrmInvalidError('end-user identity required');
    const contact = await this.getMyContact();
    const verdict = judgeOwnContact(endUser, contact);
    if (verdict === 'self_reported') {
      throw new BadRequestException(
        'crm_unverified: this session\'s identity was self-reported in chat and is not verified, so the linked contact record is not available here',
      );
    }
    if (verdict !== 'ok') {
      throw new BadRequestException(
        `crm_unverified: the linked contact carries ${verdict === 'email_unproven' ? 'an email address' : 'a phone number'} this session has not proven, so the contact record is not available here`,
      );
    }
    const block = await readLatestTurnSenderAuthBlock(ctx.db, actor);
    if (block === 'fail') {
      throw new BadRequestException(
        'crm_sender_auth_failed: the latest customer message in this conversation failed its DMARC check for the address it claims to come from, so it may be forged and the contact record is not available here. Hand over to a human.',
      );
    }
    if (block === 'forwarded') {
      throw new BadRequestException(
        'crm_sender_forwarded: the latest customer message in this conversation was forwarded, so its sender comes from the forwarded text rather than an authenticated address and the contact record is not available here. Hand over to a human.',
      );
    }
    return contact;
  }

  async findContact(input: { email?: string; phone?: string }): Promise<ContactDto | null> {
    const ctx = getCurrentContext();
    if (!input.email && !input.phone) {
      throw new CrmInvalidError('at least one of email or phone is required');
    }
    const filters: SQL[] = [];
    if (input.email) filters.push(eq(schema.crmContacts.email, input.email));
    if (input.phone) filters.push(eq(schema.crmContacts.phone, input.phone));
    const rows = await ctx.db
      .select()
      .from(schema.crmContacts)
      .where(or(...filters))
      .orderBy(MERGED_AWAY_LAST, desc(schema.crmContacts.updatedAt))
      .limit(1);
    return rows[0] ? this.hydrateContact(rows[0]) : null;
  }

  async applyConversationIdentity(
    input: ConversationIdentityInput,
  ): Promise<ConversationIdentityResult> {
    const ctx = getCurrentContext();
    const [conversation] = await ctx.db
      .select({ id: schema.convConversations.id, endUserId: schema.convConversations.endUserId })
      .from(schema.convConversations)
      .where(eq(schema.convConversations.id, input.conversationId))
      .limit(1);
    if (!conversation) {
      throw new NotFoundException(`crm_not_found: conversation ${input.conversationId}`);
    }
    const endUserId = conversation.endUserId;
    if (!endUserId) {
      return { action: 'skipped', contactId: null, fields: [], reason: 'no_end_user' };
    }
    const sender = await this.conversationSenderFacts(conversation.id, endUserId);
    if (sender.automated) {
      return { action: 'skipped', contactId: null, fields: [], reason: 'automated_sender' };
    }

    const target = await this.conversationContactTarget(endUserId, sender);
    const email = await this.recordableEmail(input.email ?? sender.provenEmail, sender, target);
    const phone = sender.roleAccount
      ? null
      : await this.recordablePhone(input.phone ?? null, sender, target);
    const candidate: Record<string, string> = {};
    if (email) candidate.email = email;
    if (phone) candidate.phone = phone;
    const name = input.name?.trim();
    const title = input.title?.trim();
    if (name && !sender.roleAccount) candidate.name = name;
    if (title && !sender.roleAccount) candidate.title = title;

    if (target) {
      const linked = target.endUserId ? [] : ['endUserId'];
      if (!target.endUserId) {
        await getCurrentContext()
          .db.update(schema.crmContacts)
          .set({ endUserId, updatedAt: new Date() })
          .where(eq(schema.crmContacts.id, target.id));
      }
      const fill = computeBackfillPatch(target, candidate).apply;
      const fields = [...linked, ...Object.keys(fill)];
      if (fields.length === 0) {
        return { action: 'unchanged', contactId: target.id, fields: [] };
      }
      if (Object.keys(fill).length > 0) {
        await this.updateContact({ id: target.id, patch: fill, mode: 'fill-null' });
      }
      return { action: 'filled', contactId: target.id, fields };
    }

    if (!candidate.email && !candidate.phone && !candidate.name) {
      return { action: 'skipped', contactId: null, fields: [], reason: 'nothing_to_record' };
    }
    const created = await this.createContact({
      ...candidate,
      endUserId,
      tags: sender.roleAccount ? ['from-chat', 'role-account'] : ['from-chat'],
    });
    return { action: 'created', contactId: created.id, fields: Object.keys(candidate) };
  }

  private async conversationSenderFacts(
    conversationId: string,
    endUserId: string,
  ): Promise<ConversationSenderFacts> {
    const ctx = getCurrentContext();
    const [endUser] = await ctx.db
      .select({
        email: schema.endUsers.email,
        phone: schema.endUsers.phone,
        metadata: schema.endUsers.metadata,
      })
      .from(schema.endUsers)
      .where(eq(schema.endUsers.id, endUserId))
      .limit(1);
    const messages = await ctx.db
      .select({ metadata: schema.convMessages.metadata })
      .from(schema.convMessages)
      .where(
        and(
          eq(schema.convMessages.conversationId, conversationId),
          eq(schema.convMessages.authorType, 'end_user'),
          eq(schema.convMessages.internal, false),
        ),
      )
      .orderBy(asc(schema.convMessages.createdAt));
    const metas = messages.map((m) => m.metadata ?? {});
    const classification = (metas[0]?.senderClassification ?? {}) as Record<string, unknown>;
    const senderAuthBlocked = metas.some((m) => {
      const verdict = m[SENDER_AUTH_METADATA_KEY];
      return verdict === 'fail' || verdict === 'forwarded';
    });
    const proven = !!endUser && !isSelfReportedIdentity(endUser) && !senderAuthBlocked;
    return {
      provenEmail: proven ? normalizeEmailKey(endUser.email) : null,
      provenPhone: proven ? endUser.phone?.trim() || null : null,
      automated:
        classification.isMailingList === true ||
        classification.isAutoReply === true ||
        classification.isBounce === true,
      roleAccount: classification.isRoleAccount === true,
    };
  }

  private async conversationContactTarget(
    endUserId: string,
    sender: ConversationSenderFacts,
  ): Promise<ContactRow | null> {
    const ctx = getCurrentContext();
    const candidates: SQL[] = [eq(schema.crmContacts.endUserId, endUserId)];
    if (sender.provenEmail) {
      candidates.push(
        sql`${schema.crmContacts.endUserId} IS NULL AND ${CONTACT_EMAIL_KEY} = ${sender.provenEmail}`,
      );
    }
    const provenDigits = phoneDigits(sender.provenPhone);
    if (provenDigits) {
      candidates.push(
        sql`${schema.crmContacts.endUserId} IS NULL AND ${CONTACT_PHONE_DIGITS} = ${provenDigits}`,
      );
    }
    for (const where of candidates) {
      const [row] = await ctx.db
        .select()
        .from(schema.crmContacts)
        .where(where)
        .orderBy(MERGED_AWAY_LAST, desc(schema.crmContacts.updatedAt))
        .limit(1);
      if (row) return row;
    }
    return null;
  }

  private async recordableEmail(
    value: string | null,
    sender: ConversationSenderFacts,
    target: ContactRow | null,
  ): Promise<string | null> {
    const key = normalizeEmailKey(value);
    if (!key) return null;
    if (key === sender.provenEmail) return key;
    const ctx = getCurrentContext();
    const [held] = await ctx.db
      .select({ id: schema.crmContacts.id })
      .from(schema.crmContacts)
      .where(
        and(
          sql`${CONTACT_EMAIL_KEY} = ${key}`,
          target ? ne(schema.crmContacts.id, target.id) : undefined,
        ),
      )
      .limit(1);
    return held ? null : key;
  }

  private async recordablePhone(
    value: string | null,
    sender: ConversationSenderFacts,
    target: ContactRow | null,
  ): Promise<string | null> {
    const phone = value?.trim();
    const digits = phoneDigits(phone);
    if (!phone || !digits) return null;
    if (digits === phoneDigits(sender.provenPhone)) return phone;
    const ctx = getCurrentContext();
    const [held] = await ctx.db
      .select({ id: schema.crmContacts.id })
      .from(schema.crmContacts)
      .where(
        and(
          sql`${CONTACT_PHONE_DIGITS} = ${digits}`,
          target ? ne(schema.crmContacts.id, target.id) : undefined,
        ),
      )
      .limit(1);
    return held ? null : phone;
  }

  async linkEndUserContact(endUserId: string): Promise<string | null> {
    const ctx = getCurrentContext();
    return linkEndUserContact(ctx.db, ctx.actor!.orgId, endUserId);
  }

  async ensureEndUserContact(endUserId: string): Promise<string | null> {
    const ctx = getCurrentContext();
    const orgId = ctx.actor!.orgId;
    const linked = await linkEndUserContact(ctx.db, orgId, endUserId);
    if (linked) return linked;
    const [endUser] = await ctx.db
      .select({ externalId: schema.endUsers.externalId, name: schema.endUsers.name })
      .from(schema.endUsers)
      .where(and(eq(schema.endUsers.orgId, orgId), eq(schema.endUsers.id, endUserId)))
      .limit(1);
    if (!endUser || isProvisionalIdentity(endUser.externalId)) return null;
    const email = await trustedEndUserEmail(ctx.db, orgId, endUserId);
    const usableEmail = email && !(await contactEmailHeld(ctx.db, orgId, email)) ? email : null;
    try {
      const created = await this.createContact({
        endUserId,
        ...(usableEmail ? { email: usableEmail } : {}),
        ...(endUser.name?.trim() ? { name: endUser.name.trim() } : {}),
      });
      return created.id;
    } catch (err) {
      if (err instanceof QuotaExceededError) return null;
      throw err;
    }
  }

  async createContact(input: {
    name?: string;
    email?: string;
    phone?: string;
    title?: string;
    address?: string;
    companyId?: string;
    endUserId?: string;
    tags?: string[];
    customFields?: Record<string, unknown>;
  }): Promise<ContactDto> {
    await this.quotas.assertCanAdd('crm_contacts');
    const ctx = getCurrentContext();
    const actor = ctx.actor!;
    if (input.endUserId) {
      const owned = await ctx.db
        .select({ id: schema.endUsers.id })
        .from(schema.endUsers)
        .where(and(eq(schema.endUsers.orgId, actor.orgId), eq(schema.endUsers.id, input.endUserId)))
        .limit(1);
      if (!owned[0]) throw new CrmInvalidError('endUserId does not belong to this org');
    }
    const [row] = await ctx.db
      .insert(schema.crmContacts)
      .values({
        orgId: actor.orgId,
        name: input.name ?? null,
        email: input.email ?? null,
        phone: input.phone ?? null,
        title: input.title ?? null,
        address: input.address ?? null,
        companyId: input.companyId ?? null,
        endUserId: input.endUserId ?? null,
        tags: input.tags ?? [],
        customFields: input.customFields ?? {},
      })
      .returning();
    await this.webhooks.emit({
      type: 'crm.contact.created',
      payload: {
        contactId: row!.id,
        email: row!.email,
        endUserId: row!.endUserId,
      },
    });
    return this.hydrateContact(row!);
  }

  async bulkCreateContacts(
    inputs: Array<Parameters<CrmService['createContact']>[0]>,
  ): Promise<{ created: number; skipped: number }> {
    if (inputs.length === 0) return { created: 0, skipped: 0 };
    if (inputs.length > 500) {
      throw new CrmInvalidError('bulk create capped at 500 rows per call');
    }
    let created = 0;
    let skipped = 0;
    for (const input of inputs) {
      const existing = await this.findContact({
        email: input.email,
        phone: input.phone,
      }).catch(() => null);
      if (existing?.doNotContact) {
        skipped += 1;
        continue;
      }
      if (existing) {
        skipped += 1;
        continue;
      }
      await this.createContact(input);
      created += 1;
    }
    return { created, skipped };
  }

  async updateContact(input: {
    id: string;
    patch: Partial<{
      name: string;
      email: string;
      phone: string;
      title: string;
      address: string;
      companyId: string | null;
      ownerUserId: string | null;
      tags: string[];
      customFields: Record<string, unknown>;
      doNotContact: boolean;
    }>;
    mode?: 'fill-null' | 'overwrite';
  }): Promise<ContactDto> {
    const ctx = getCurrentContext();
    const mode = input.mode ?? 'overwrite';

    let effectivePatch: Record<string, unknown> = input.patch;
    if (mode === 'fill-null') {
      const existing = await ctx.db
        .select()
        .from(schema.crmContacts)
        .where(eq(schema.crmContacts.id, input.id))
        .limit(1);
      if (!existing[0]) throw new NotFoundException(`crm_not_found: contact ${input.id}`);
      effectivePatch = computeBackfillPatch(existing[0], input.patch).apply;
      if (Object.keys(effectivePatch).length === 0) {
        return this.hydrateContact(existing[0]);
      }
    }

    if (typeof effectivePatch.ownerUserId === 'string') {
      await this.assertOrgMember(effectivePatch.ownerUserId);
    }
    const updates: Record<string, unknown> = { updatedAt: new Date() };
    for (const [k, v] of Object.entries(effectivePatch)) {
      if (v !== undefined) updates[k] = v;
    }
    let previousCustom: Record<string, unknown> = {};
    if (effectivePatch.customFields !== undefined) {
      const incoming = effectivePatch.customFields as Record<string, unknown>;
      let existingCustom: Record<string, unknown> = {};
      if (mode !== 'fill-null') {
        const [row] = await ctx.db
          .select({ customFields: schema.crmContacts.customFields })
          .from(schema.crmContacts)
          .where(eq(schema.crmContacts.id, input.id))
          .limit(1);
        if (!row) throw new NotFoundException(`crm_not_found: contact ${input.id}`);
        existingCustom = (row.customFields ?? {});
      }
      previousCustom = existingCustom;
      updates.customFields = { ...existingCustom, ...incoming };
    }
    if (effectivePatch.doNotContact === false) {
      updates.unsubscribedAt = null;
    } else if (effectivePatch.doNotContact === true) {
      updates.unsubscribedAt = new Date();
    }
    const result = await ctx.db
      .update(schema.crmContacts)
      .set(updates)
      .where(eq(schema.crmContacts.id, input.id))
      .returning();
    if (!result[0]) throw new NotFoundException(`crm_not_found: contact ${input.id}`);
    await this.webhooks.emit({
      type: 'crm.contact.updated',
      payload: {
        contactId: result[0].id,
        fields: Object.keys(effectivePatch),
      },
    });
    const written = (effectivePatch.customFields ?? {}) as Record<string, unknown>;
    const outcome = written.outreachOutcome;
    const outcomeIsNew =
      outcome !== previousCustom.outreachOutcome ||
      written.outreachOutcomeConversationId !== previousCustom.outreachOutcomeConversationId ||
      written.outreachOutcomeAt !== previousCustom.outreachOutcomeAt;
    if (typeof outcome === 'string' && outcomeIsNew) {
      await this.webhooks.emit({
        type: 'outreach.outcome.recorded',
        payload: {
          contactId: result[0].id,
          outcome,
          conversationId:
            typeof written.outreachOutcomeConversationId === 'string' ? written.outreachOutcomeConversationId : null,
          fields: Object.keys(written).filter((k) => !k.startsWith('outreachOutcome')),
        },
      });
    }
    return this.hydrateContact(result[0]);
  }

  async setAiSummary(input: {
    entityType: 'contact' | 'company' | 'deal';
    id: string;
    summary?: string | null;
    nextAction?: string | null;
  }): Promise<{ ok: true }> {
    const ctx = getCurrentContext();
    const table =
      input.entityType === 'contact'
        ? schema.crmContacts
        : input.entityType === 'company'
          ? schema.crmCompanies
          : schema.crmDeals;
    const updates: Record<string, unknown> = {
      lastAiTouchAt: new Date(),
    };
    if (input.summary !== undefined) {
      updates.aiSummary = input.summary;
      updates.aiSummaryAt = new Date();
    }
    if (input.nextAction !== undefined) updates.aiNextAction = input.nextAction;
    const result = await ctx.db.update(table).set(updates).where(eq(table.id, input.id)).returning({ id: table.id });
    if (!result[0]) {
      throw new NotFoundException(`crm_not_found: ${input.entityType} ${input.id}`);
    }
    return { ok: true };
  }

  async setContactConsent(input: {
    contactId: string;
    lawfulBasis: ConsentLawfulBasis;
    source: string;
    evidence?: Record<string, unknown>;
    givenAt?: string;
  }): Promise<ContactDto> {
    const ctx = getCurrentContext();
    if (!CONSENT_LAWFUL_BASES.includes(input.lawfulBasis)) {
      throw new CrmInvalidError(
        `lawfulBasis must be one of ${CONSENT_LAWFUL_BASES.join(', ')}`,
      );
    }
    const givenAt = input.givenAt ? new Date(input.givenAt) : new Date();
    const result = await ctx.db
      .update(schema.crmContacts)
      .set({
        consentLawfulBasis: input.lawfulBasis,
        consentGivenAt: givenAt,
        consentSource: input.source,
        consentEvidence: input.evidence ?? {},
        updatedAt: new Date(),
      })
      .where(eq(schema.crmContacts.id, input.contactId))
      .returning();
    if (!result[0]) throw new NotFoundException(`crm_not_found: contact ${input.contactId}`);
    await this.logActivity({
      type: 'note',
      contactId: input.contactId,
      subject: 'Consent recorded',
      body: `Lawful basis: ${input.lawfulBasis}; source: ${input.source}`,
      metadata: { consent: { lawfulBasis: input.lawfulBasis, source: input.source, evidence: input.evidence ?? {} } },
    });
    return this.hydrateContact(result[0]);
  }

  async listSegments(): Promise<SegmentDto[]> {
    const ctx = getCurrentContext();
    const rows = await ctx.db
      .select()
      .from(schema.crmSegments)
      .orderBy(asc(schema.crmSegments.name));
    return rows.map(toSegmentDto);
  }

  async getSegment(id: string): Promise<SegmentDto> {
    const ctx = getCurrentContext();
    const rows = await ctx.db
      .select()
      .from(schema.crmSegments)
      .where(eq(schema.crmSegments.id, id))
      .limit(1);
    if (!rows[0]) throw new NotFoundException(`crm_not_found: segment ${id}`);
    return toSegmentDto(rows[0]);
  }

  async createSegment(input: {
    name: string;
    description?: string;
    filter: SegmentFilter;
  }): Promise<SegmentDto> {
    const ctx = getCurrentContext();
    const actor = ctx.actor!;
    if (!input.name.trim()) throw new CrmInvalidError('segment name must be non-empty');
    const filter = normaliseFilter(input.filter);
    const existing = await ctx.db
      .select({ id: schema.crmSegments.id })
      .from(schema.crmSegments)
      .where(and(eq(schema.crmSegments.orgId, actor.orgId), eq(schema.crmSegments.name, input.name)))
      .limit(1);
    if (existing[0]) {
      throw new ConflictException(`crm_conflict: segment with name "${input.name}" already exists`);
    }
    try {
      const [row] = await ctx.db
        .insert(schema.crmSegments)
        .values({
          orgId: actor.orgId,
          name: input.name,
          description: input.description ?? null,
          filterDefinition: filter,
          createdByActorType: actor.type,
          createdByActorId: actor.id,
        })
        .returning();
      return toSegmentDto(row!);
    } catch (err) {
      if (err instanceof Error && err.message.includes('crm_segments_org_name_uq')) {
        throw new ConflictException(`crm_conflict: segment with name "${input.name}" already exists`);
      }
      throw err;
    }
  }

  async updateSegment(input: {
    id: string;
    patch: Partial<{ name: string; description: string | null; filter: SegmentFilter }>;
  }): Promise<SegmentDto> {
    const ctx = getCurrentContext();
    const updates: Record<string, unknown> = { updatedAt: new Date() };
    if (input.patch.name !== undefined) updates.name = input.patch.name;
    if (input.patch.description !== undefined) updates.description = input.patch.description;
    if (input.patch.filter !== undefined) updates.filterDefinition = normaliseFilter(input.patch.filter);
    const result = await ctx.db
      .update(schema.crmSegments)
      .set(updates)
      .where(eq(schema.crmSegments.id, input.id))
      .returning();
    if (!result[0]) throw new NotFoundException(`crm_not_found: segment ${input.id}`);
    return toSegmentDto(result[0]);
  }

  async deleteSegment(id: string): Promise<{ deleted: true }> {
    const ctx = getCurrentContext();
    const referencingCampaigns = await ctx.db
      .select({ id: schema.outreachCampaigns.id })
      .from(schema.outreachCampaigns)
      .where(eq(schema.outreachCampaigns.segmentId, id));
    if (referencingCampaigns.length > 0) {
      throw new ConflictException(
        `crm_conflict: segment ${id} is referenced by ${referencingCampaigns.length} outreach campaign(s); delete or repoint those campaigns first`,
      );
    }
    const referencingBroadcasts = await ctx.db
      .select({ id: schema.outreachBroadcasts.id })
      .from(schema.outreachBroadcasts)
      .where(eq(schema.outreachBroadcasts.segmentId, id));
    if (referencingBroadcasts.length > 0) {
      throw new ConflictException(
        `crm_conflict: segment ${id} is referenced by ${referencingBroadcasts.length} outreach broadcast(s); delete those broadcasts first`,
      );
    }
    const referencingJourneys = await ctx.db
      .selectDistinct({ id: schema.journeys.id })
      .from(schema.journeyVersions)
      .innerJoin(schema.journeys, eq(schema.journeys.id, schema.journeyVersions.journeyId))
      .where(
        and(
          ne(schema.journeys.status, 'archived'),
          sql`position(${JSON.stringify(id)} in ${schema.journeyVersions.spec}::text) > 0`,
        ),
      );
    if (referencingJourneys.length > 0) {
      throw new ConflictException(
        `crm_conflict: segment ${id} is referenced by ${referencingJourneys.length} journey(s); edit or archive those journeys first`,
      );
    }
    const result = await ctx.db
      .delete(schema.crmSegments)
      .where(eq(schema.crmSegments.id, id))
      .returning({ id: schema.crmSegments.id });
    if (!result[0]) throw new NotFoundException(`crm_not_found: segment ${id}`);
    return { deleted: true };
  }

  async listContactsInSegment(input: { id: string; limit?: number }): Promise<ContactDto[]> {
    const segment = await this.getSegment(input.id);
    const limit = clampLimit(input.limit, 100, 500);
    const ctx = getCurrentContext();
    const filters: SQL[] = [
      ...OUTREACH_ELIGIBILITY_FLOOR,
      ...segmentMatchFilters(segment.filterDefinition),
    ];
    const rows = await ctx.db
      .select()
      .from(schema.crmContacts)
      .where(and(...filters))
      .orderBy(desc(schema.crmContacts.updatedAt))
      .limit(limit);
    return this.hydrateContacts(rows);
  }

  async listCompanies(input: {
    tag?: string;
    ownerUserId?: string;
    unowned?: boolean;
    limit?: number;
  }): Promise<CompanyDto[]> {
    const ctx = getCurrentContext();
    const limit = clampLimit(input.limit, 50, 200);
    if (input.ownerUserId && input.unowned) {
      throw new CrmInvalidError('pass either ownerUserId or unowned, not both');
    }
    const filters: SQL[] = [];
    if (input.tag) {
      filters.push(sql`${schema.crmCompanies.tags} @> ${JSON.stringify([input.tag])}::jsonb`);
    }
    if (input.ownerUserId) {
      filters.push(eq(schema.crmCompanies.ownerUserId, this.resolveOwnerAlias(input.ownerUserId)));
    }
    if (input.unowned) filters.push(sql`${schema.crmCompanies.ownerUserId} IS NULL`);
    const rows = await ctx.db
      .select()
      .from(schema.crmCompanies)
      .where(filters.length === 0 ? undefined : and(...filters))
      .orderBy(desc(schema.crmCompanies.updatedAt))
      .limit(limit);
    return rows.map(toCompanyDto);
  }

  async getCompanyDetail(id: string): Promise<CompanyDetailDto> {
    const ctx = getCurrentContext();
    const company = await this.getCompany(id);
    const [[contacts], [deals]] = await Promise.all([
      ctx.db
        .select({ n: sql<number>`count(*)::int` })
        .from(schema.crmContacts)
        .where(
          and(
            eq(schema.crmContacts.companyId, id),
            sql`NOT (${schema.crmContacts.customFields} ? 'mergedInto')`,
          ),
        ),
      ctx.db
        .select({ n: sql<number>`count(*)::int` })
        .from(schema.crmDeals)
        .innerJoin(schema.crmStages, eq(schema.crmStages.id, schema.crmDeals.stageId))
        .where(and(eq(schema.crmDeals.companyId, id), eq(schema.crmStages.winLoss, 'open'))),
    ]);
    return { ...company, contactCount: contacts?.n ?? 0, openDealCount: deals?.n ?? 0 };
  }

  async searchCompanies(input: { query: string; limit?: number }): Promise<CompanyDto[]> {
    const ctx = getCurrentContext();
    const limit = clampLimit(input.limit, 25, 100);
    const trimmed = input.query.trim();
    if (!trimmed) return [];
    const compact = trimmed.toUpperCase().replace(/[\s.\-/]/g, '');
    const rows = await ctx.db
      .select()
      .from(schema.crmCompanies)
      .where(
        or(
          ilike(schema.crmCompanies.name, `%${trimmed}%`),
          ilike(schema.crmCompanies.domain, `%${trimmed}%`),
          compact ? eq(schema.crmCompanies.registrationNumber, compact) : undefined,
        ),
      )
      .orderBy(desc(schema.crmCompanies.updatedAt))
      .limit(limit);
    return rows.map(toCompanyDto);
  }

  async lookupCompanies(input: {
    registrations?: CompanyRegistration[];
    domains?: string[];
  }): Promise<CompanyLookupResult> {
    const ctx = getCurrentContext();
    const registrations = input.registrations ?? [];
    const domains = input.domains ?? [];
    if (registrations.length === 0 && domains.length === 0) {
      throw new CrmInvalidError('pass at least one registration or domain to look up');
    }
    const invalid: CompanyLookupResult['invalid'] = [];
    const wantedRegistrations: { input: CompanyRegistration; key: CompanyRegistration }[] = [];
    for (const reg of registrations) {
      try {
        wantedRegistrations.push({ input: reg, key: normalizeRegistration(reg) });
      } catch (err) {
        if (!(err instanceof CrmInvalidError)) throw err;
        invalid.push({ input: reg, error: err.message });
      }
    }
    const wantedDomains: { input: string; key: string }[] = [];
    for (const domain of domains) {
      const key = normalizeDomainKey(domain);
      if (key) wantedDomains.push({ input: domain, key });
      else invalid.push({ input: { domain }, error: 'crm_invalid: domain is empty after normalizing' });
    }

    const [byRegistration, byDomain] = await Promise.all([
      wantedRegistrations.length > 0
        ? ctx.db
            .select()
            .from(schema.crmCompanies)
            .where(
              or(
                ...wantedRegistrations.map((w) =>
                  and(
                    eq(schema.crmCompanies.registrationCountry, w.key.country),
                    eq(schema.crmCompanies.registrationNumber, w.key.number),
                  ),
                ),
              ),
            )
        : Promise.resolve([]),
      wantedDomains.length > 0
        ? ctx.db
            .select({ company: schema.crmCompanies, key: COMPANY_DOMAIN_KEY })
            .from(schema.crmCompanies)
            .where(inArray(COMPANY_DOMAIN_KEY, [...new Set(wantedDomains.map((w) => w.key))]))
            .orderBy(desc(schema.crmCompanies.updatedAt))
        : Promise.resolve([]),
    ]);

    const matches: CompanyLookupMatch[] = [];
    for (const w of wantedRegistrations) {
      const row = byRegistration.find(
        (r) => r.registrationCountry === w.key.country && r.registrationNumber === w.key.number,
      );
      if (row) matches.push({ matchedBy: 'registration', input: w.input, company: toCompanyDto(row) });
    }
    for (const w of wantedDomains) {
      for (const row of byDomain.filter((r) => r.key === w.key)) {
        matches.push({
          matchedBy: 'domain',
          input: { domain: w.input },
          company: toCompanyDto(row.company),
        });
      }
    }
    return { matches, invalid };
  }

  async updateCompany(input: {
    id: string;
    patch: CompanyPatch;
    mode?: 'fill-null' | 'overwrite';
  }): Promise<CompanyDto> {
    const ctx = getCurrentContext();
    const [existing] = await ctx.db
      .select()
      .from(schema.crmCompanies)
      .where(eq(schema.crmCompanies.id, input.id))
      .limit(1);
    if (!existing) throw new NotFoundException(`crm_not_found: company ${input.id}`);
    const patch: CompanyPatch =
      input.mode === 'fill-null'
        ? computeBackfillPatch(
            { ...existing, registration: existing.registrationNumber },
            { ...input.patch },
          ).apply
        : input.patch;

    const updates: Partial<typeof schema.crmCompanies.$inferInsert> = {};
    if (patch.name !== undefined) updates.name = patch.name;
    if (patch.domain !== undefined) updates.domain = patch.domain;
    if (patch.registration !== undefined) {
      const registration = patch.registration ? normalizeRegistration(patch.registration) : null;
      if (registration) await this.assertRegistrationFree(registration, existing.id);
      updates.registrationCountry = registration?.country ?? null;
      updates.registrationNumber = registration?.number ?? null;
    }
    if (patch.ownerUserId !== undefined) {
      const owner = patch.ownerUserId === null ? null : this.resolveOwnerAlias(patch.ownerUserId);
      if (owner) await this.assertOrgMember(owner);
      updates.ownerUserId = owner;
    }
    if (patch.tags !== undefined) updates.tags = patch.tags;
    if (patch.customFields !== undefined) {
      updates.customFields = { ...existing.customFields, ...patch.customFields };
    }
    const fields = Object.keys(patch).filter(
      (k) => patch[k as keyof CompanyPatch] !== undefined,
    );
    if (fields.length === 0) return toCompanyDto(existing);

    const [row] = await ctx.db
      .update(schema.crmCompanies)
      .set({ ...updates, updatedAt: new Date() })
      .where(eq(schema.crmCompanies.id, existing.id))
      .returning();
    await this.webhooks.emit({
      type: 'crm.company.updated',
      payload: {
        companyId: existing.id,
        fields,
        registrationCountry: row!.registrationCountry,
        registrationNumber: row!.registrationNumber,
      },
    });
    return toCompanyDto(row!);
  }

  private resolveOwnerAlias(ownerUserId: string): string {
    if (ownerUserId !== 'me') return ownerUserId;
    const userId = getCurrentContext().actor!.userId;
    if (!userId) {
      throw new CrmInvalidError(
        '"me" needs a signed-in person; this caller has no user (an API key, for example), so pass a user id',
      );
    }
    return userId;
  }

  async getCompany(id: string): Promise<CompanyDto> {
    const ctx = getCurrentContext();
    const rows = await ctx.db
      .select()
      .from(schema.crmCompanies)
      .where(eq(schema.crmCompanies.id, id))
      .limit(1);
    if (!rows[0]) throw new NotFoundException(`crm_not_found: company ${id}`);
    return toCompanyDto(rows[0]);
  }

  private async findCompanyByRegistration(
    registration: CompanyRegistration,
  ): Promise<{ id: string; name: string } | null> {
    const ctx = getCurrentContext();
    const [row] = await ctx.db
      .select({ id: schema.crmCompanies.id, name: schema.crmCompanies.name })
      .from(schema.crmCompanies)
      .where(
        and(
          eq(schema.crmCompanies.registrationCountry, registration.country),
          eq(schema.crmCompanies.registrationNumber, registration.number),
        ),
      )
      .limit(1);
    return row ?? null;
  }

  private async assertRegistrationFree(
    registration: CompanyRegistration,
    exceptCompanyId?: string,
  ): Promise<void> {
    const holder = await this.findCompanyByRegistration(registration);
    if (holder && holder.id !== exceptCompanyId) {
      throw new ConflictException(
        `crm_company_registration_conflict: ${registration.country} ${registration.number} is already registered to company ${holder.id} (${holder.name})`,
      );
    }
  }

  private async assertOrgMember(userId: string): Promise<void> {
    const ctx = getCurrentContext();
    const [member] = await ctx.db
      .select({ userId: schema.orgMembers.userId })
      .from(schema.orgMembers)
      .where(and(eq(schema.orgMembers.orgId, ctx.actor!.orgId), eq(schema.orgMembers.userId, userId)))
      .limit(1);
    if (!member) throw new CrmInvalidError(`owner ${userId} is not a member of this org`);
  }

  async updateCompanyTags(id: string, tags: string[]): Promise<CompanyDto> {
    const ctx = getCurrentContext();
    const [row] = await ctx.db
      .update(schema.crmCompanies)
      .set({ tags, updatedAt: new Date() })
      .where(eq(schema.crmCompanies.id, id))
      .returning();
    if (!row) throw new NotFoundException(`crm_not_found: company ${id}`);
    return toCompanyDto(row);
  }

  async createCompany(input: {
    name: string;
    domain?: string;
    registration?: CompanyRegistration;
    ownerUserId?: string;
    tags?: string[];
    customFields?: Record<string, unknown>;
  }): Promise<CompanyDto> {
    const ctx = getCurrentContext();
    const actor = ctx.actor!;
    const registration = input.registration ? normalizeRegistration(input.registration) : null;
    if (registration) await this.assertRegistrationFree(registration);
    const ownerUserId = input.ownerUserId ? this.resolveOwnerAlias(input.ownerUserId) : null;
    if (ownerUserId) await this.assertOrgMember(ownerUserId);
    const [row] = await ctx.db
      .insert(schema.crmCompanies)
      .values({
        orgId: actor.orgId,
        name: input.name,
        domain: input.domain ?? null,
        registrationCountry: registration?.country ?? null,
        registrationNumber: registration?.number ?? null,
        ownerUserId,
        tags: input.tags ?? [],
        customFields: input.customFields ?? {},
      })
      .returning();
    await this.webhooks.emit({
      type: 'crm.company.created',
      payload: {
        companyId: row!.id,
        name: row!.name,
        domain: row!.domain,
        registrationCountry: row!.registrationCountry,
        registrationNumber: row!.registrationNumber,
      },
    });
    return toCompanyDto(row!);
  }

  async listPipelines(): Promise<PipelineDto[]> {
    const ctx = getCurrentContext();
    const pipelines = await ctx.db
      .select()
      .from(schema.crmPipelines)
      .orderBy(asc(schema.crmPipelines.position), asc(schema.crmPipelines.name));
    if (pipelines.length === 0) return [];
    const stages = await ctx.db
      .select()
      .from(schema.crmStages)
      .orderBy(asc(schema.crmStages.position));
    const byPipeline = new Map<string, StageDto[]>();
    for (const s of stages) {
      const arr = byPipeline.get(s.pipelineId) ?? [];
      arr.push({
        id: s.id,
        name: s.name,
        position: s.position,
        winLoss: s.winLoss as 'open' | 'won' | 'lost',
      });
      byPipeline.set(s.pipelineId, arr);
    }
    return pipelines.map((p) => ({
      id: p.id,
      name: p.name,
      slug: p.slug,
      position: p.position,
      stages: byPipeline.get(p.id) ?? [],
    }));
  }

  async createPipeline(input: {
    name: string;
    slug: string;
    stages: { name: string; winLoss?: 'open' | 'won' | 'lost' }[];
  }): Promise<PipelineDto> {
    const ctx = getCurrentContext();
    const actor = ctx.actor!;
    if (input.stages.length === 0) {
      throw new CrmInvalidError('a pipeline must have at least one stage');
    }
    if (!isValidSlug(input.slug)) {
      throw new CrmInvalidError('slug must be lowercase letters, digits and hyphens (1-64 chars)');
    }
    const existing = await ctx.db
      .select({ id: schema.crmPipelines.id })
      .from(schema.crmPipelines)
      .where(and(eq(schema.crmPipelines.orgId, actor.orgId), eq(schema.crmPipelines.slug, input.slug)))
      .limit(1);
    if (existing[0]) throw new ConflictException(`crm_pipeline_slug_conflict: ${input.slug}`);

    const [pipeline] = await ctx.db
      .insert(schema.crmPipelines)
      .values({ orgId: actor.orgId, name: input.name, slug: input.slug })
      .returning();
    await ctx.db.insert(schema.crmStages).values(
      input.stages.map((s, position) => ({
        orgId: actor.orgId,
        pipelineId: pipeline!.id,
        name: s.name,
        position,
        winLoss: s.winLoss ?? 'open',
      })),
    );
    return (await this.listPipelines()).find((p) => p.id === pipeline!.id)!;
  }

  async listDeals(input: {
    pipelineId?: string;
    stageId?: string;
    limit?: number;
  }): Promise<DealDto[]> {
    const ctx = getCurrentContext();
    const limit = clampLimit(input.limit, 50, 200);
    const filters: SQL[] = [];
    if (input.pipelineId) filters.push(eq(schema.crmDeals.pipelineId, input.pipelineId));
    if (input.stageId) filters.push(eq(schema.crmDeals.stageId, input.stageId));
    const rows = await ctx.db
      .select()
      .from(schema.crmDeals)
      .where(filters.length === 0 ? undefined : and(...filters))
      .orderBy(desc(schema.crmDeals.updatedAt))
      .limit(limit);
    return rows.map(toDealDto);
  }

  async createDeal(input: {
    name: string;
    pipelineId: string;
    stageId?: string;
    amountCents?: number;
    currency?: string;
    primaryContactId?: string;
    companyId?: string;
    expectedCloseAt?: string;
  }): Promise<DealDto> {
    const ctx = getCurrentContext();
    const actor = ctx.actor!;
    let stageId = input.stageId;
    if (!stageId) {
      const stages = await ctx.db
        .select({ id: schema.crmStages.id })
        .from(schema.crmStages)
        .where(eq(schema.crmStages.pipelineId, input.pipelineId))
        .orderBy(asc(schema.crmStages.position))
        .limit(1);
      if (!stages[0]) throw new NotFoundException(`crm_not_found: pipeline ${input.pipelineId}`);
      stageId = stages[0].id;
    }
    const [row] = await ctx.db
      .insert(schema.crmDeals)
      .values({
        orgId: actor.orgId,
        pipelineId: input.pipelineId,
        stageId,
        name: input.name,
        amountCents: input.amountCents ?? null,
        currency: input.currency ?? null,
        primaryContactId: input.primaryContactId ?? null,
        companyId: input.companyId ?? null,
        expectedCloseAt: input.expectedCloseAt ? new Date(input.expectedCloseAt) : null,
      })
      .returning();
    await this.webhooks.emit({
      type: 'crm.deal.created',
      payload: {
        dealId: row!.id,
        pipelineId: row!.pipelineId,
        stageId: row!.stageId,
        amountCents: row!.amountCents,
        contactId: row!.primaryContactId ?? null,
        companyId: row!.companyId ?? null,
      },
    });
    return toDealDto(row!);
  }

  async changeStage(input: { dealId: string; stageId: string }): Promise<DealDto> {
    const ctx = getCurrentContext();
    const stages = await ctx.db
      .select()
      .from(schema.crmStages)
      .where(eq(schema.crmStages.id, input.stageId))
      .limit(1);
    const stage = stages[0];
    if (!stage) throw new NotFoundException(`crm_not_found: stage ${input.stageId}`);
    const updates: Record<string, unknown> = {
      stageId: input.stageId,
      pipelineId: stage.pipelineId,
      updatedAt: new Date(),
    };
    if (stage.winLoss !== 'open') updates.closedAt = new Date();
    const result = await ctx.db
      .update(schema.crmDeals)
      .set(updates)
      .where(eq(schema.crmDeals.id, input.dealId))
      .returning();
    if (!result[0]) throw new NotFoundException(`crm_not_found: deal ${input.dealId}`);
    await this.webhooks.emit({
      type: 'crm.deal.stage_changed',
      payload: {
        dealId: result[0].id,
        stageId: input.stageId,
        winLoss: stage.winLoss,
        closedAt: result[0].closedAt?.toISOString() ?? null,
        contactId: result[0].primaryContactId ?? null,
        companyId: result[0].companyId ?? null,
      },
    });
    return toDealDto(result[0]);
  }

  async logActivity(input: {
    type: ActivityType;
    subject?: string;
    body?: string;
    contactId?: string;
    companyId?: string;
    dealId?: string;
    dueAt?: string;
    completedAt?: string;
    metadata?: Record<string, unknown>;
  }): Promise<ActivityDto> {
    const ctx = getCurrentContext();
    const actor = ctx.actor!;
    const [row] = await ctx.db
      .insert(schema.crmActivities)
      .values({
        orgId: actor.orgId,
        type: input.type,
        subject: input.subject ?? null,
        body: input.body ?? null,
        contactId: input.contactId ?? null,
        companyId: input.companyId ?? null,
        dealId: input.dealId ?? null,
        endUserId: actor.endUserId ?? null,
        actorType: actor.type === 'user' ? 'user' : actor.type === 'end_user_agent' ? 'end_user' : 'agent',
        actorId: actor.id,
        dueAt: input.dueAt ? new Date(input.dueAt) : null,
        completedAt: input.completedAt ? new Date(input.completedAt) : null,
        metadata: input.metadata ?? {},
      })
      .returning();
    if (input.contactId) {
      await ctx.db
        .update(schema.crmContacts)
        .set({ lastContactedAt: new Date(), updatedAt: new Date() })
        .where(eq(schema.crmContacts.id, input.contactId));
    }
    await this.webhooks.emit({
      type: 'crm.activity.logged',
      payload: {
        activityId: row!.id,
        kind: row!.type,
        contactId: row!.contactId,
        dealId: row!.dealId,
        companyId: row!.companyId,
      },
    });
    return toActivityDto(row!);
  }

  async listActivities(input: {
    contactId?: string;
    dealId?: string;
    companyId?: string;
    limit?: number;
  }): Promise<ActivityDto[]> {
    const ctx = getCurrentContext();
    const limit = clampLimit(input.limit, 50, 200);
    const filters: SQL[] = [];
    if (input.contactId) filters.push(eq(schema.crmActivities.contactId, input.contactId));
    if (input.dealId) filters.push(eq(schema.crmActivities.dealId, input.dealId));
    if (input.companyId) filters.push(eq(schema.crmActivities.companyId, input.companyId));
    const rows = await ctx.db
      .select()
      .from(schema.crmActivities)
      .where(filters.length === 0 ? undefined : and(...filters))
      .orderBy(desc(schema.crmActivities.createdAt))
      .limit(limit);
    return rows.map(toActivityDto);
  }

  async searchContacts(input: { query: string; limit?: number }): Promise<ContactDto[]> {
    const ctx = getCurrentContext();
    const limit = clampLimit(input.limit, 25, 100);
    const trimmed = input.query.trim();
    if (!trimmed) return [];
    const pattern = likePattern(trimmed);
    const rows = await ctx.db
      .select()
      .from(schema.crmContacts)
      .where(
        or(
          ilike(schema.crmContacts.name, pattern),
          ilike(schema.crmContacts.email, pattern),
          ilike(schema.crmContacts.phone, pattern),
          ilike(schema.crmContacts.title, pattern),
        ),
      )
      .orderBy(desc(schema.crmContacts.updatedAt))
      .limit(limit);
    return this.hydrateContacts(rows);
  }

  async proposeMerge(input: {
    contactAId: string;
    contactBId: string;
    confidence: MergeConfidence;
    evidence: Record<string, unknown>;
    recommendedKeeperId: string;
    recommendedPatch?: Record<string, unknown>;
  }): Promise<MergeProposalDto> {
    const ctx = getCurrentContext();
    const actor = ctx.actor!;
    if (input.contactAId === input.contactBId) {
      throw new CrmInvalidError('cannot propose a merge between a contact and itself');
    }
    const [a, b] = canonicalizePair(input.contactAId, input.contactBId);
    const contacts = await ctx.db
      .select()
      .from(schema.crmContacts)
      .where(or(eq(schema.crmContacts.id, a), eq(schema.crmContacts.id, b)));
    const contactA = contacts.find((r) => r.id === a);
    const contactB = contacts.find((r) => r.id === b);
    if (!contactA) throw new NotFoundException(`crm_not_found: contact ${a}`);
    if (!contactB) throw new NotFoundException(`crm_not_found: contact ${b}`);
    if (input.recommendedKeeperId !== a && input.recommendedKeeperId !== b) {
      throw new CrmInvalidError('recommendedKeeperId must be one of the two contacts');
    }

    for (const contact of [contactA, contactB]) {
      const mergedInto = mergedIntoId(contact.customFields);
      if (mergedInto) {
        throw new ConflictException(
          `crm_conflict: contact ${contact.id} was already merged into ${mergedInto} and cannot be re-proposed`,
        );
      }
    }

    const alreadyApplied = await ctx.db
      .select({ id: schema.crmMergeProposals.id })
      .from(schema.crmMergeProposals)
      .where(
        and(
          eq(schema.crmMergeProposals.contactAId, a),
          eq(schema.crmMergeProposals.contactBId, b),
          eq(schema.crmMergeProposals.status, 'applied'),
        ),
      )
      .limit(1);
    if (alreadyApplied[0]) {
      throw new ConflictException(
        `crm_conflict: contacts ${a} and ${b} were already merged by proposal ${alreadyApplied[0].id}`,
      );
    }

    const existingPending = await ctx.db
      .select()
      .from(schema.crmMergeProposals)
      .where(
        and(
          eq(schema.crmMergeProposals.contactAId, a),
          eq(schema.crmMergeProposals.contactBId, b),
          eq(schema.crmMergeProposals.status, 'pending'),
        ),
      )
      .limit(1);

    if (existingPending[0]) {
      const [updated] = await ctx.db
        .update(schema.crmMergeProposals)
        .set({
          confidence: input.confidence,
          evidence: input.evidence,
          recommendedKeeperId: input.recommendedKeeperId,
          recommendedPatch: input.recommendedPatch ?? {},
          updatedAt: new Date(),
        })
        .where(eq(schema.crmMergeProposals.id, existingPending[0].id))
        .returning();
      const dto = toMergeProposalDto(updated!, contactA, contactB);
      await this.emitMergeEvent('crm.merge_proposal.proposed', dto);
      return dto;
    }

    const [row] = await ctx.db
      .insert(schema.crmMergeProposals)
      .values({
        orgId: actor.orgId,
        contactAId: a,
        contactBId: b,
        confidence: input.confidence,
        evidence: input.evidence,
        recommendedKeeperId: input.recommendedKeeperId,
        recommendedPatch: input.recommendedPatch ?? {},
        status: 'pending',
        proposedByActorType: actor.type === 'user' ? 'user' : 'agent',
        proposedByActorId: actor.id,
      })
      .returning();
    const dto = toMergeProposalDto(row!, contactA, contactB);
    await this.emitMergeEvent('crm.merge_proposal.proposed', dto);
    return dto;
  }

  async listMergeProposals(input: {
    status?: MergeStatus;
    limit?: number;
    order?: ReviewOrder;
  }): Promise<MergeProposalDto[]> {
    const ctx = getCurrentContext();
    const limit = clampLimit(input.limit, 50, REVIEW_ROWS_MAX);
    const status = input.status ?? 'pending';
    const proposals = await ctx.db
      .select()
      .from(schema.crmMergeProposals)
      .where(eq(schema.crmMergeProposals.status, status))
      .orderBy(byReviewOrder(schema.crmMergeProposals.createdAt, input.order))
      .limit(limit);
    return this.hydrateMergeProposals(proposals);
  }

  async listDecided(input: DecidedQuery): Promise<ReviewDecision<MergeProposalDto>[]> {
    const ctx = getCurrentContext();
    const rows = await ctx.db
      .select({
        proposal: schema.crmMergeProposals,
        decidedByName: schema.users.name,
      })
      .from(schema.crmMergeProposals)
      .leftJoin(
        schema.users,
        and(
          eq(schema.crmMergeProposals.decidedByActorType, 'user'),
          eq(schema.users.id, schema.crmMergeProposals.decidedByActorId),
        ),
      )
      .where(
        and(
          inArray(schema.crmMergeProposals.status, ['applied', 'dismissed']),
          isNotNull(schema.crmMergeProposals.decidedAt),
          decidedBefore(
            schema.crmMergeProposals.decidedAt,
            schema.crmMergeProposals.id,
            input.cursor,
          ),
        ),
      )
      .orderBy(desc(schema.crmMergeProposals.decidedAt), desc(schema.crmMergeProposals.id))
      .limit(clampLimit(input.limit, 50, 200));

    const dtos = await this.hydrateMergeProposals(rows.map((r) => r.proposal));
    const byId = new Map(dtos.map((dto) => [dto.id, dto]));
    return rows.flatMap(({ proposal, decidedByName }) => {
      const raw = byId.get(proposal.id);
      if (!raw || !proposal.decidedAt) return [];
      return [
        {
          id: proposal.id,
          decidedAt: proposal.decidedAt.toISOString(),
          outcome:
            proposal.status === 'applied' ? ('approved' as const) : ('dismissed' as const),
          reason: proposal.dismissReason,
          decidedBy: toDecidedActor(
            proposal.decidedByActorType,
            proposal.decidedByActorId,
            decidedByName,
          ),
          producedRef:
            proposal.status === 'applied'
              ? { type: 'crm_contact' as const, id: proposal.recommendedKeeperId }
              : null,
          raw,
        },
      ];
    });
  }

  private async hydrateMergeProposals(
    proposals: (typeof schema.crmMergeProposals.$inferSelect)[],
  ): Promise<MergeProposalDto[]> {
    const ctx = getCurrentContext();
    if (proposals.length === 0) return [];
    const ids = new Set<string>();
    for (const p of proposals) {
      ids.add(p.contactAId);
      ids.add(p.contactBId);
    }
    const contactRows = await ctx.db
      .select()
      .from(schema.crmContacts)
      .where(or(...Array.from(ids).map((id) => eq(schema.crmContacts.id, id))));
    const byId = new Map(contactRows.map((r) => [r.id, r]));
    const extras = await this.loadMergeExtras(proposals, contactRows);
    return proposals.map((p) => {
      const a = byId.get(p.contactAId);
      const b = byId.get(p.contactBId);
      if (!a || !b) {
        throw new CrmInvalidError(`merge proposal ${p.id} references missing contact`);
      }
      return toMergeProposalDto(p, a, b, {
        companyNames: extras.companyNames,
        impact: extras.impacts.get(p.id) ?? null,
      });
    });
  }

  private async loadMergeExtras(
    proposals: (typeof schema.crmMergeProposals.$inferSelect)[],
    contacts: (typeof schema.crmContacts.$inferSelect)[],
  ): Promise<{ companyNames: Map<string, string>; impacts: Map<string, MergeImpact> }> {
    const ctx = getCurrentContext();
    const companyIds = [...new Set(contacts.flatMap((c) => (c.companyId ? [c.companyId] : [])))];
    const duplicateByProposal = new Map<string, string>();
    for (const p of proposals) {
      duplicateByProposal.set(
        p.id,
        p.recommendedKeeperId === p.contactAId ? p.contactBId : p.contactAId,
      );
    }
    const duplicateIds = [...new Set(duplicateByProposal.values())];

    const [companyRows, outreachRows, otherProposalRows] = await Promise.all([
      companyIds.length > 0
        ? ctx.db
            .select({ id: schema.crmCompanies.id, name: schema.crmCompanies.name })
            .from(schema.crmCompanies)
            .where(inArray(schema.crmCompanies.id, companyIds))
        : Promise.resolve([]),
      duplicateIds.length > 0
        ? ctx.db
            .select({
              id: schema.outreachProposals.id,
              contactId: schema.outreachProposals.contactId,
              scheduledSendAt: schema.outreachProposals.scheduledSendAt,
              campaignName: schema.outreachCampaigns.name,
            })
            .from(schema.outreachProposals)
            .leftJoin(
              schema.outreachCampaigns,
              eq(schema.outreachCampaigns.id, schema.outreachProposals.campaignId),
            )
            .where(
              and(
                inArray(schema.outreachProposals.contactId, duplicateIds),
                inArray(schema.outreachProposals.status, ['pending', 'approved']),
              ),
            )
        : Promise.resolve([]),
      duplicateIds.length > 0
        ? ctx.db
            .select({
              id: schema.crmMergeProposals.id,
              contactAId: schema.crmMergeProposals.contactAId,
              contactBId: schema.crmMergeProposals.contactBId,
            })
            .from(schema.crmMergeProposals)
            .where(
              and(
                eq(schema.crmMergeProposals.status, 'pending'),
                or(
                  inArray(schema.crmMergeProposals.contactAId, duplicateIds),
                  inArray(schema.crmMergeProposals.contactBId, duplicateIds),
                ),
              ),
            )
        : Promise.resolve([]),
    ]);

    const companyNames = new Map(companyRows.map((r) => [r.id, r.name]));
    const outreachByContact = new Map<string, MergeImpactOutreach[]>();
    for (const row of outreachRows) {
      const list = outreachByContact.get(row.contactId) ?? [];
      list.push({
        id: row.id,
        campaignName: row.campaignName ?? null,
        scheduledSendAt: row.scheduledSendAt?.toISOString() ?? null,
      });
      outreachByContact.set(row.contactId, list);
    }

    const impacts = new Map<string, MergeImpact>();
    for (const p of proposals) {
      const duplicateId = duplicateByProposal.get(p.id)!;
      impacts.set(p.id, {
        duplicateId,
        pendingOutreach: outreachByContact.get(duplicateId) ?? [],
        supersededProposalCount: otherProposalRows.filter(
          (o) => o.id !== p.id && (o.contactAId === duplicateId || o.contactBId === duplicateId),
        ).length,
      });
    }
    return { companyNames, impacts };
  }

  async getMergeProposal(id: string): Promise<MergeProposalDto> {
    const ctx = getCurrentContext();
    const rows = await ctx.db
      .select()
      .from(schema.crmMergeProposals)
      .where(eq(schema.crmMergeProposals.id, id))
      .limit(1);
    if (!rows[0]) throw new NotFoundException(`crm_not_found: merge proposal ${id}`);
    const proposal = rows[0];
    const contacts = await ctx.db
      .select()
      .from(schema.crmContacts)
      .where(or(eq(schema.crmContacts.id, proposal.contactAId), eq(schema.crmContacts.id, proposal.contactBId)));
    const a = contacts.find((r) => r.id === proposal.contactAId);
    const b = contacts.find((r) => r.id === proposal.contactBId);
    if (!a || !b) {
      throw new CrmInvalidError(`merge proposal ${id} references missing contact`);
    }
    const extras = await this.loadMergeExtras([proposal], contacts);
    return toMergeProposalDto(proposal, a, b, {
      companyNames: extras.companyNames,
      impact: extras.impacts.get(proposal.id) ?? null,
    });
  }

  async applyMergeProposal(input: { id: string; fingerprint: string }): Promise<MergeProposalDto> {
    const ctx = getCurrentContext();
    const actor = ctx.actor!;
    const rows = await ctx.db
      .select()
      .from(schema.crmMergeProposals)
      .where(eq(schema.crmMergeProposals.id, input.id))
      .limit(1);
    const proposal = rows[0];
    if (!proposal) throw new NotFoundException(`crm_not_found: merge proposal ${input.id}`);
    if (proposal.status !== 'pending') {
      throw new CrmInvalidError(`merge proposal ${input.id} is ${proposal.status}, not pending`);
    }
    if (mergeFingerprint(proposal) !== input.fingerprint) {
      throw new ConflictException(
        `crm_conflict: merge proposal ${input.id} changed after the version being applied was read — ` +
          `nothing was merged and it stays pending; re-read the current proposal and apply that`,
      );
    }
    const keeperId = proposal.recommendedKeeperId;
    const duplicateId = keeperId === proposal.contactAId ? proposal.contactBId : proposal.contactAId;
    const contactRows = await ctx.db
      .select()
      .from(schema.crmContacts)
      .where(or(eq(schema.crmContacts.id, keeperId), eq(schema.crmContacts.id, duplicateId)));
    const keeperRow = contactRows.find((r) => r.id === keeperId);
    const duplicateRow = contactRows.find((r) => r.id === duplicateId);
    if (!keeperRow || !duplicateRow) {
      throw new CrmInvalidError(`merge proposal ${input.id} references missing contact`);
    }

    const patch = proposal.recommendedPatch ?? {};
    const keeperUpdates: Record<string, unknown> = {
      updatedAt: new Date(),
      ...normalizeMergePatch(patch),
    };
    if (typeof keeperUpdates.ownerUserId === 'string') {
      await this.assertOrgMember(keeperUpdates.ownerUserId);
    }
    if (!keeperRow.endUserId && duplicateRow.endUserId) {
      keeperUpdates['endUserId'] = duplicateRow.endUserId;
    }
    if (Object.keys(keeperUpdates).length > 1) {
      await ctx.db
        .update(schema.crmContacts)
        .set(keeperUpdates)
        .where(eq(schema.crmContacts.id, keeperId));
    }

    await ctx.db
      .update(schema.crmActivities)
      .set({ contactId: keeperId })
      .where(eq(schema.crmActivities.contactId, duplicateId));

    await ctx.db
      .update(schema.crmDeals)
      .set({ primaryContactId: keeperId, updatedAt: new Date() })
      .where(eq(schema.crmDeals.primaryContactId, duplicateId));

    await ctx.db
      .update(schema.crmRelationships)
      .set({ fromId: keeperId })
      .where(
        and(
          eq(schema.crmRelationships.fromType, 'contact'),
          eq(schema.crmRelationships.fromId, duplicateId),
        ),
      );
    await ctx.db
      .update(schema.crmRelationships)
      .set({ toId: keeperId })
      .where(
        and(
          eq(schema.crmRelationships.toType, 'contact'),
          eq(schema.crmRelationships.toId, duplicateId),
        ),
      );

    const dismissReason = `contact merged into ${keeperId}`;
    const dismissedProposals = await ctx.db
      .update(schema.outreachProposals)
      .set({
        status: 'dismissed',
        dismissReason,
        decidedByActorType: actor.type === 'user' ? 'user' : 'agent',
        decidedByActorId: actor.id,
        decidedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(schema.outreachProposals.contactId, duplicateId),
          eq(schema.outreachProposals.status, 'pending'),
        ),
      )
      .returning({
        id: schema.outreachProposals.id,
        campaignId: schema.outreachProposals.campaignId,
      });
    for (const dismissed of dismissedProposals) {
      await this.webhooks.emit({
        type: 'outreach.proposal.dismissed',
        payload: {
          proposalId: dismissed.id,
          campaignId: dismissed.campaignId,
          contactId: duplicateId,
          reason: dismissReason,
        },
      });
    }

    const archiveTag = `dedup-archived-${archiveMonth(new Date())}`;
    const dupTags = duplicateRow.tags.includes(archiveTag)
      ? duplicateRow.tags
      : [...duplicateRow.tags, archiveTag];
    const dupCustomFields = {
      ...duplicateRow.customFields,
      mergedInto: keeperId,
      mergedAt: new Date().toISOString(),
    };
    const dupUpdates: Record<string, unknown> = {
      tags: dupTags,
      customFields: dupCustomFields,
      doNotContact: true,
      updatedAt: new Date(),
    };
    if (duplicateRow.endUserId) {
      dupUpdates['endUserId'] = null;
    }
    await ctx.db
      .update(schema.crmContacts)
      .set(dupUpdates)
      .where(eq(schema.crmContacts.id, duplicateId));

    const supersededProposals = await ctx.db
      .update(schema.crmMergeProposals)
      .set({
        status: 'dismissed',
        dismissReason,
        decidedByActorType: actor.type === 'user' ? 'user' : 'agent',
        decidedByActorId: actor.id,
        decidedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(
        and(
          ne(schema.crmMergeProposals.id, input.id),
          eq(schema.crmMergeProposals.status, 'pending'),
          or(
            eq(schema.crmMergeProposals.contactAId, duplicateId),
            eq(schema.crmMergeProposals.contactBId, duplicateId),
          ),
        ),
      )
      .returning();
    for (const superseded of supersededProposals) {
      await this.emitMergeRowEvent('crm.merge_proposal.dismissed', superseded);
    }

    const [updatedProposal] = await ctx.db
      .update(schema.crmMergeProposals)
      .set({
        status: 'applied',
        decidedByActorType: actor.type === 'user' ? 'user' : 'agent',
        decidedByActorId: actor.id,
        decidedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(schema.crmMergeProposals.id, input.id))
      .returning();

    const refreshed = await ctx.db
      .select()
      .from(schema.crmContacts)
      .where(or(eq(schema.crmContacts.id, keeperId), eq(schema.crmContacts.id, duplicateId)));
    const a = refreshed.find((r) => r.id === proposal.contactAId);
    const b = refreshed.find((r) => r.id === proposal.contactBId);
    const dto = toMergeProposalDto(updatedProposal!, a!, b!);
    await this.emitMergeEvent('crm.merge_proposal.applied', dto);
    return dto;
  }

  async dismissMergeProposal(input: { id: string; reason?: string }): Promise<MergeProposalDto> {
    const ctx = getCurrentContext();
    const actor = ctx.actor!;
    const rows = await ctx.db
      .select()
      .from(schema.crmMergeProposals)
      .where(eq(schema.crmMergeProposals.id, input.id))
      .limit(1);
    const proposal = rows[0];
    if (!proposal) throw new NotFoundException(`crm_not_found: merge proposal ${input.id}`);
    if (proposal.status !== 'pending') {
      throw new CrmInvalidError(`merge proposal ${input.id} is ${proposal.status}, not pending`);
    }
    const [updated] = await ctx.db
      .update(schema.crmMergeProposals)
      .set({
        status: 'dismissed',
        dismissReason: input.reason ?? null,
        decidedByActorType: actor.type === 'user' ? 'user' : 'agent',
        decidedByActorId: actor.id,
        decidedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(schema.crmMergeProposals.id, input.id))
      .returning();
    const contactRows = await ctx.db
      .select()
      .from(schema.crmContacts)
      .where(or(eq(schema.crmContacts.id, proposal.contactAId), eq(schema.crmContacts.id, proposal.contactBId)));
    const a = contactRows.find((r) => r.id === proposal.contactAId);
    const b = contactRows.find((r) => r.id === proposal.contactBId);
    if (!a || !b) {
      throw new CrmInvalidError(`merge proposal ${input.id} references missing contact`);
    }
    const dto = toMergeProposalDto(updated!, a, b);
    await this.emitMergeEvent('crm.merge_proposal.dismissed', dto);
    return dto;
  }

  async exportCrm(): Promise<CrmExportData> {
    const ctx = getCurrentContext();
    const [pipelines, stages, segments, companies, contacts, deals, activities, relationships] =
      await Promise.all([
        ctx.db.select().from(schema.crmPipelines).orderBy(asc(schema.crmPipelines.createdAt)),
        ctx.db.select().from(schema.crmStages).orderBy(asc(schema.crmStages.position)),
        ctx.db.select().from(schema.crmSegments).orderBy(asc(schema.crmSegments.createdAt)),
        ctx.db.select().from(schema.crmCompanies).orderBy(asc(schema.crmCompanies.createdAt)),
        ctx.db.select().from(schema.crmContacts).orderBy(asc(schema.crmContacts.createdAt)),
        ctx.db.select().from(schema.crmDeals).orderBy(asc(schema.crmDeals.createdAt)),
        ctx.db.select().from(schema.crmActivities).orderBy(asc(schema.crmActivities.createdAt)),
        ctx.db.select().from(schema.crmRelationships).orderBy(asc(schema.crmRelationships.createdAt)),
      ]);

    const stagesByPipeline = new Map<string, CrmStageExport[]>();
    for (const s of stages) {
      const arr = stagesByPipeline.get(s.pipelineId) ?? [];
      arr.push({
        id: s.id,
        name: s.name,
        position: s.position,
        winLoss: s.winLoss as 'open' | 'won' | 'lost',
      });
      stagesByPipeline.set(s.pipelineId, arr);
    }

    return {
      pipelines: pipelines.map((p) => ({
        id: p.id,
        name: p.name,
        slug: p.slug,
        stages: stagesByPipeline.get(p.id) ?? [],
      })),
      segments: segments.map((s) => ({
        id: s.id,
        name: s.name,
        description: s.description,
        filterDefinition: s.filterDefinition,
      })),
      companies: companies.map((c) => ({
        id: c.id,
        name: c.name,
        domain: c.domain,
        registrationCountry: c.registrationCountry,
        registrationNumber: c.registrationNumber,
        tags: c.tags,
        customFields: c.customFields,
      })),
      contacts: contacts.map((c) => ({
        id: c.id,
        companyId: c.companyId,
        name: c.name,
        email: c.email,
        phone: c.phone,
        title: c.title,
        address: c.address,
        tags: c.tags,
        customFields: c.customFields,
      })),
      deals: deals.map((d) => ({
        id: d.id,
        name: d.name,
        pipelineId: d.pipelineId,
        stageId: d.stageId,
        amountCents: d.amountCents,
        currency: d.currency,
        primaryContactId: d.primaryContactId,
        companyId: d.companyId,
        expectedCloseAt: d.expectedCloseAt?.toISOString() ?? null,
      })),
      activities: activities.map((a) => ({
        id: a.id,
        type: a.type as ActivityType,
        subject: a.subject,
        body: a.body,
        contactId: a.contactId,
        companyId: a.companyId,
        dealId: a.dealId,
        dueAt: a.dueAt?.toISOString() ?? null,
        completedAt: a.completedAt?.toISOString() ?? null,
        metadata: a.metadata,
      })),
      relationships: relationships.map((r) => ({
        id: r.id,
        fromType: r.fromType as RelationshipEntityType,
        fromId: r.fromId,
        toType: r.toType as RelationshipEntityType,
        toId: r.toId,
        role: r.role,
        startedAt: r.startedAt?.toISOString() ?? null,
        endedAt: r.endedAt?.toISOString() ?? null,
        metadata: r.metadata,
      })),
    };
  }

  async importCrm(data: CrmExportData, priorIdMap: IdMap = {}): Promise<ImportResult> {
    const result = newImportResult();
    result.idMap = { ...priorIdMap };
    const assertTargets = (checks: ImportTargetCheck[]) =>
      assertPriorTargetsInOrg('crm_import_invalid', result.idMap, priorIdMap, checks);
    const endpointIds = (type: RelationshipEntityType) =>
      data.relationships.flatMap((r) => [
        r.fromType === type ? r.fromId : null,
        r.toType === type ? r.toId : null,
      ]);

    for (const pipeline of data.pipelines) {
      const existing = await this.findPipelineForImport(pipeline.slug);
      if (existing) {
        result.idMap[pipeline.id] = existing.id;
        const existingStages = await this.loadStages(existing.id);
        for (const stage of pipeline.stages) {
          const matched = existingStages.find((s) => s.name === stage.name);
          if (matched) result.idMap[stage.id] = matched.id;
        }
        result.skipped++;
      } else {
        const created = await this.createPipeline({
          name: pipeline.name,
          slug: pipeline.slug,
          stages: pipeline.stages.map((s) => ({ name: s.name, winLoss: s.winLoss })),
        });
        result.idMap[pipeline.id] = created.id;
        for (const stage of pipeline.stages) {
          const matched = created.stages.find((s) => s.name === stage.name);
          if (matched) result.idMap[stage.id] = matched.id;
        }
        result.created++;
      }
    }

    for (const segment of data.segments) {
      const existing = await this.findSegmentForImport(segment.name);
      if (existing) {
        result.idMap[segment.id] = existing.id;
        result.skipped++;
      } else {
        const created = await this.createSegment({
          name: segment.name,
          description: segment.description ?? undefined,
          filter: segment.filterDefinition,
        });
        result.idMap[segment.id] = created.id;
        result.created++;
      }
    }

    for (const company of data.companies) {
      const registration =
        company.registrationCountry && company.registrationNumber
          ? normalizeRegistration({
              country: company.registrationCountry,
              number: company.registrationNumber,
            })
          : undefined;
      const existing = await this.findCompanyForImport(registration, company.domain, company.name);
      if (existing) {
        result.idMap[company.id] = existing.id;
        result.skipped++;
      } else {
        const created = await this.createCompany({
          name: company.name,
          domain: company.domain ?? undefined,
          registration,
          tags: company.tags,
          customFields: company.customFields,
        });
        result.idMap[company.id] = created.id;
        result.created++;
      }
    }

    await assertTargets([
      this.importTargetCheck('company', data.contacts.map((c) => c.companyId)),
    ]);

    for (const contact of data.contacts) {
      const existing = await this.findContactForImport(contact.email);
      if (existing) {
        result.idMap[contact.id] = existing.id;
        result.skipped++;
      } else {
        const created = await this.createContact({
          name: contact.name ?? undefined,
          email: contact.email ?? undefined,
          phone: contact.phone ?? undefined,
          title: contact.title ?? undefined,
          address: contact.address ?? undefined,
          companyId: resolveId(result.idMap, contact.companyId),
          tags: contact.tags,
          customFields: contact.customFields,
        });
        result.idMap[contact.id] = created.id;
        result.created++;
      }
    }

    await assertTargets([
      this.importTargetCheck('pipeline', data.deals.map((d) => d.pipelineId)),
      this.importTargetCheck('stage', data.deals.map((d) => d.stageId)),
      this.importTargetCheck('contact', data.deals.map((d) => d.primaryContactId)),
      this.importTargetCheck('company', data.deals.map((d) => d.companyId)),
    ]);

    for (const deal of data.deals) {
      const targetPipelineId = resolveId(result.idMap, deal.pipelineId);
      if (!targetPipelineId) {
        result.warnings.push(
          `deal "${deal.name}" skipped: source pipeline ${deal.pipelineId} was not part of this import`,
        );
        result.skipped++;
        continue;
      }
      if (result.idMap[deal.id]) {
        result.skipped++;
        continue;
      }
      const existingDeal = await this.findDealForImport(targetPipelineId, deal.name);
      if (existingDeal) {
        result.idMap[deal.id] = existingDeal.id;
        result.skipped++;
        continue;
      }
      const created = await this.createDeal({
        name: deal.name,
        pipelineId: targetPipelineId,
        stageId: resolveId(result.idMap, deal.stageId),
        amountCents: deal.amountCents ?? undefined,
        currency: deal.currency ?? undefined,
        primaryContactId: resolveId(result.idMap, deal.primaryContactId),
        companyId: resolveId(result.idMap, deal.companyId),
        expectedCloseAt: deal.expectedCloseAt ?? undefined,
      });
      result.idMap[deal.id] = created.id;
      result.created++;
    }

    await assertTargets([
      this.importTargetCheck('contact', [
        ...data.activities.map((a) => a.contactId),
        ...endpointIds('contact'),
      ]),
      this.importTargetCheck('company', [
        ...data.activities.map((a) => a.companyId),
        ...endpointIds('company'),
      ]),
      this.importTargetCheck('deal', [
        ...data.activities.map((a) => a.dealId),
        ...endpointIds('deal'),
      ]),
    ]);

    for (const activity of data.activities) {
      if (result.idMap[activity.id]) {
        result.skipped++;
        continue;
      }
      const targetContactId = resolveId(result.idMap, activity.contactId);
      const targetCompanyId = resolveId(result.idMap, activity.companyId);
      const targetDealId = resolveId(result.idMap, activity.dealId);
      const existingActivity = await this.findActivityForImport({
        type: activity.type,
        subject: activity.subject,
        contactId: targetContactId,
        companyId: targetCompanyId,
        dealId: targetDealId,
      });
      if (existingActivity) {
        result.idMap[activity.id] = existingActivity.id;
        result.skipped++;
        continue;
      }
      const created = await this.logActivity({
        type: activity.type,
        subject: activity.subject ?? undefined,
        body: activity.body ?? undefined,
        contactId: targetContactId,
        companyId: targetCompanyId,
        dealId: targetDealId,
        dueAt: activity.dueAt ?? undefined,
        completedAt: activity.completedAt ?? undefined,
        metadata: activity.metadata,
      });
      result.idMap[activity.id] = created.id;
      result.created++;
    }

    for (const rel of data.relationships) {
      if (result.idMap[rel.id]) {
        result.skipped++;
        continue;
      }
      const fromId = resolveId(result.idMap, rel.fromId);
      const toId = resolveId(result.idMap, rel.toId);
      if (!fromId || !toId) {
        result.warnings.push(
          `relationship ${rel.id} skipped: endpoint ${!fromId ? rel.fromId : rel.toId} was not part of this import`,
        );
        result.skipped++;
        continue;
      }
      const existingRel = await this.findRelationshipForImport({
        fromType: rel.fromType,
        fromId,
        toType: rel.toType,
        toId,
        role: rel.role,
      });
      if (existingRel) {
        result.idMap[rel.id] = existingRel.id;
        result.skipped++;
        continue;
      }
      const created = await this.createRelationshipForImport({
        fromType: rel.fromType,
        fromId,
        toType: rel.toType,
        toId,
        role: rel.role,
        startedAt: rel.startedAt,
        endedAt: rel.endedAt,
        metadata: rel.metadata,
      });
      result.idMap[rel.id] = created.id;
      result.created++;
    }

    return result;
  }

  private importTargetCheck(
    kind: 'company' | 'contact' | 'deal' | 'pipeline' | 'stage',
    sourceIds: (string | null | undefined)[],
  ): ImportTargetCheck {
    const ctx = getCurrentContext();
    const orgId = ctx.actor!.orgId;
    const table = {
      company: schema.crmCompanies,
      contact: schema.crmContacts,
      deal: schema.crmDeals,
      pipeline: schema.crmPipelines,
      stage: schema.crmStages,
    }[kind];
    return {
      kind,
      sourceIds,
      findInOrg: (ids) =>
        ctx.db
          .select({ id: table.id })
          .from(table)
          .where(and(eq(table.orgId, orgId), inArray(table.id, ids))),
    };
  }

  private async findPipelineForImport(slug: string): Promise<{ id: string } | null> {
    const ctx = getCurrentContext();
    const rows = await ctx.db
      .select({ id: schema.crmPipelines.id })
      .from(schema.crmPipelines)
      .where(eq(schema.crmPipelines.slug, slug))
      .limit(1);
    return rows[0] ?? null;
  }

  private async loadStages(pipelineId: string): Promise<{ id: string; name: string }[]> {
    const ctx = getCurrentContext();
    return ctx.db
      .select({ id: schema.crmStages.id, name: schema.crmStages.name })
      .from(schema.crmStages)
      .where(eq(schema.crmStages.pipelineId, pipelineId));
  }

  private async findSegmentForImport(name: string): Promise<{ id: string } | null> {
    const ctx = getCurrentContext();
    const rows = await ctx.db
      .select({ id: schema.crmSegments.id })
      .from(schema.crmSegments)
      .where(eq(schema.crmSegments.name, name))
      .limit(1);
    return rows[0] ?? null;
  }

  private async findCompanyForImport(
    registration: CompanyRegistration | undefined,
    domain: string | null,
    name: string,
  ): Promise<{ id: string } | null> {
    const ctx = getCurrentContext();
    if (registration) {
      const registered = await this.findCompanyByRegistration(registration);
      if (registered) return { id: registered.id };
    }
    const cond = domain
      ? eq(schema.crmCompanies.domain, domain)
      : and(eq(schema.crmCompanies.name, name), sql`${schema.crmCompanies.domain} IS NULL`);
    const rows = await ctx.db
      .select({ id: schema.crmCompanies.id })
      .from(schema.crmCompanies)
      .where(cond)
      .limit(1);
    return rows[0] ?? null;
  }

  private async findContactForImport(email: string | null): Promise<{ id: string } | null> {
    if (!email) return null;
    const ctx = getCurrentContext();
    const rows = await ctx.db
      .select({ id: schema.crmContacts.id })
      .from(schema.crmContacts)
      .where(eq(schema.crmContacts.email, email))
      .orderBy(MERGED_AWAY_LAST, desc(schema.crmContacts.updatedAt))
      .limit(1);
    return rows[0] ?? null;
  }

  private async findDealForImport(
    pipelineId: string,
    name: string,
  ): Promise<{ id: string } | null> {
    const ctx = getCurrentContext();
    const rows = await ctx.db
      .select({ id: schema.crmDeals.id })
      .from(schema.crmDeals)
      .where(and(eq(schema.crmDeals.pipelineId, pipelineId), eq(schema.crmDeals.name, name)))
      .limit(1);
    return rows[0] ?? null;
  }

  private async findActivityForImport(input: {
    type: ActivityType;
    subject: string | null;
    contactId: string | undefined;
    companyId: string | undefined;
    dealId: string | undefined;
  }): Promise<{ id: string } | null> {
    const ctx = getCurrentContext();
    const filters: SQL[] = [eq(schema.crmActivities.type, input.type)];
    filters.push(
      input.subject === null
        ? sql`${schema.crmActivities.subject} IS NULL`
        : eq(schema.crmActivities.subject, input.subject),
    );
    filters.push(
      input.contactId
        ? eq(schema.crmActivities.contactId, input.contactId)
        : sql`${schema.crmActivities.contactId} IS NULL`,
    );
    filters.push(
      input.companyId
        ? eq(schema.crmActivities.companyId, input.companyId)
        : sql`${schema.crmActivities.companyId} IS NULL`,
    );
    filters.push(
      input.dealId
        ? eq(schema.crmActivities.dealId, input.dealId)
        : sql`${schema.crmActivities.dealId} IS NULL`,
    );
    const rows = await ctx.db
      .select({ id: schema.crmActivities.id })
      .from(schema.crmActivities)
      .where(and(...filters))
      .limit(1);
    return rows[0] ?? null;
  }

  private async findRelationshipForImport(input: {
    fromType: RelationshipEntityType;
    fromId: string;
    toType: RelationshipEntityType;
    toId: string;
    role: string;
  }): Promise<{ id: string } | null> {
    const ctx = getCurrentContext();
    const rows = await ctx.db
      .select({ id: schema.crmRelationships.id })
      .from(schema.crmRelationships)
      .where(
        and(
          eq(schema.crmRelationships.fromType, input.fromType),
          eq(schema.crmRelationships.fromId, input.fromId),
          eq(schema.crmRelationships.toType, input.toType),
          eq(schema.crmRelationships.toId, input.toId),
          eq(schema.crmRelationships.role, input.role),
        ),
      )
      .limit(1);
    return rows[0] ?? null;
  }

  private async createRelationshipForImport(input: {
    fromType: RelationshipEntityType;
    fromId: string;
    toType: RelationshipEntityType;
    toId: string;
    role: string;
    startedAt: string | null;
    endedAt: string | null;
    metadata: Record<string, unknown>;
  }): Promise<{ id: string }> {
    const ctx = getCurrentContext();
    const actor = ctx.actor!;
    const [row] = await ctx.db
      .insert(schema.crmRelationships)
      .values({
        orgId: actor.orgId,
        fromType: input.fromType,
        fromId: input.fromId,
        toType: input.toType,
        toId: input.toId,
        role: input.role,
        startedAt: input.startedAt ? new Date(input.startedAt) : null,
        endedAt: input.endedAt ? new Date(input.endedAt) : null,
        metadata: input.metadata,
      })
      .returning({ id: schema.crmRelationships.id });
    return row!;
  }

  private async emitMergeEvent(
    type: MergeProposalEventType,
    proposal: MergeProposalDto,
  ): Promise<void> {
    await this.webhooks.emit({
      type,
      payload: {
        id: proposal.id,
        contactAId: proposal.contactA.id,
        contactBId: proposal.contactB.id,
        recommendedKeeperId: proposal.recommendedKeeperId,
        confidence: proposal.confidence,
        status: proposal.status,
        decidedByActorType: proposal.decidedByActorType,
        decidedByActorId: proposal.decidedByActorId,
        decidedAt: proposal.decidedAt,
      },
    });
  }

  private async emitMergeRowEvent(
    type: MergeProposalEventType,
    row: typeof schema.crmMergeProposals.$inferSelect,
  ): Promise<void> {
    await this.webhooks.emit({
      type,
      payload: {
        id: row.id,
        contactAId: row.contactAId,
        contactBId: row.contactBId,
        recommendedKeeperId: row.recommendedKeeperId,
        confidence: row.confidence,
        status: row.status,
        decidedByActorType: row.decidedByActorType,
        decidedByActorId: row.decidedByActorId,
        decidedAt: row.decidedAt?.toISOString() ?? null,
      },
    });
  }
}

export function computeBackfillPatch(
  existing: Record<string, unknown>,
  patch: Record<string, unknown>,
): { apply: Record<string, unknown>; skipped: string[] } {
  const apply: Record<string, unknown> = {};
  const skipped: string[] = [];
  for (const [k, v] of Object.entries(patch)) {
    if (v === undefined) continue;
    const current = existing[k];
    if (current === null || current === undefined || current === '') {
      apply[k] = v;
    } else {
      skipped.push(k);
    }
  }
  return { apply, skipped };
}

type ContactRow = typeof schema.crmContacts.$inferSelect;

interface ConversationSenderFacts {
  provenEmail: string | null;
  provenPhone: string | null;
  automated: boolean;
  roleAccount: boolean;
}

function normalizeEmailKey(email: string | null | undefined): string | null {
  const trimmed = email?.trim().toLowerCase();
  return trimmed ? trimmed : null;
}

function phoneDigits(phone: string | null | undefined): string | null {
  const digits = phone?.replace(/\D/g, '');
  return digits ? digits : null;
}

function toContactDto(
  row: ContactRow,
  deliverability: AddressDeliverabilityDto | null = null,
): ContactDto {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    phone: row.phone,
    title: row.title,
    address: row.address,
    companyId: row.companyId,
    endUserId: row.endUserId,
    ownerUserId: row.ownerUserId,
    tags: row.tags,
    customFields: row.customFields,
    aiSummary: row.aiSummary,
    aiNextAction: row.aiNextAction,
    engagementScore: row.engagementScore,
    doNotContact: row.doNotContact,
    unsubscribedAt: row.unsubscribedAt?.toISOString() ?? null,
    lastContactedAt: row.lastContactedAt?.toISOString() ?? null,
    consentLawfulBasis: (row.consentLawfulBasis as ConsentLawfulBasis | null) ?? null,
    consentGivenAt: row.consentGivenAt?.toISOString() ?? null,
    consentSource: row.consentSource,
    consentEvidence: row.consentEvidence ?? null,
    deliverability,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toSegmentDto(row: typeof schema.crmSegments.$inferSelect): SegmentDto {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    filterDefinition: row.filterDefinition,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toCompanyDto(row: typeof schema.crmCompanies.$inferSelect): CompanyDto {
  return {
    id: row.id,
    name: row.name,
    domain: row.domain,
    registrationCountry: row.registrationCountry,
    registrationNumber: row.registrationNumber,
    ownerUserId: row.ownerUserId,
    tags: row.tags,
    customFields: row.customFields,
    aiSummary: row.aiSummary,
    aiNextAction: row.aiNextAction,
    engagementScore: row.engagementScore,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toDealDto(row: typeof schema.crmDeals.$inferSelect): DealDto {
  return {
    id: row.id,
    name: row.name,
    pipelineId: row.pipelineId,
    stageId: row.stageId,
    amountCents: row.amountCents,
    currency: row.currency,
    primaryContactId: row.primaryContactId,
    companyId: row.companyId,
    ownerUserId: row.ownerUserId,
    expectedCloseAt: row.expectedCloseAt?.toISOString() ?? null,
    closedAt: row.closedAt?.toISOString() ?? null,
    aiSummary: row.aiSummary,
    aiNextAction: row.aiNextAction,
    engagementScore: row.engagementScore,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toActivityDto(row: typeof schema.crmActivities.$inferSelect): ActivityDto {
  return {
    id: row.id,
    type: row.type as ActivityType,
    subject: row.subject,
    body: row.body,
    contactId: row.contactId,
    companyId: row.companyId,
    dealId: row.dealId,
    endUserId: row.endUserId,
    actorType: row.actorType,
    actorId: row.actorId,
    dueAt: row.dueAt?.toISOString() ?? null,
    completedAt: row.completedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
  };
}

function toContactSummary(
  row: typeof schema.crmContacts.$inferSelect,
  companyNames?: Map<string, string>,
): MergeProposalContactSummary {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    phone: row.phone,
    companyId: row.companyId,
    companyName: row.companyId ? (companyNames?.get(row.companyId) ?? null) : null,
    endUserId: row.endUserId,
    title: row.title,
    address: row.address,
    tags: row.tags,
    customFields: row.customFields,
    aiSummary: row.aiSummary,
    aiNextAction: row.aiNextAction,
    engagementScore: row.engagementScore,
    doNotContact: row.doNotContact,
    unsubscribedAt: row.unsubscribedAt?.toISOString() ?? null,
    lastContactedAt: row.lastContactedAt?.toISOString() ?? null,
    consentLawfulBasis: row.consentLawfulBasis,
    consentSource: row.consentSource,
    createdAt: row.createdAt.toISOString(),
  };
}

function toMergeProposalDto(
  row: typeof schema.crmMergeProposals.$inferSelect,
  contactA: typeof schema.crmContacts.$inferSelect,
  contactB: typeof schema.crmContacts.$inferSelect,
  extra: { companyNames?: Map<string, string>; impact?: MergeImpact | null } = {},
): MergeProposalDto {
  return {
    id: row.id,
    contactA: toContactSummary(contactA, extra.companyNames),
    contactB: toContactSummary(contactB, extra.companyNames),
    mergeFingerprint: mergeFingerprint(row),
    confidence: row.confidence as MergeConfidence,
    evidence: row.evidence,
    recommendedKeeperId: row.recommendedKeeperId,
    recommendedPatch: row.recommendedPatch,
    impact: extra.impact ?? null,
    status: row.status as MergeStatus,
    dismissReason: row.dismissReason,
    proposedByActorType: row.proposedByActorType,
    proposedByActorId: row.proposedByActorId,
    decidedByActorType: row.decidedByActorType,
    decidedByActorId: row.decidedByActorId,
    decidedAt: row.decidedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function canonicalizePair(a: string, b: string): [string, string] {
  return a < b ? [a, b] : [b, a];
}

type MergeProposalEventType =
  | 'crm.merge_proposal.proposed'
  | 'crm.merge_proposal.applied'
  | 'crm.merge_proposal.dismissed';

const MERGED_AWAY_LAST = sql`(${schema.crmContacts.customFields} ? 'mergedInto') asc`;

const COMPANY_DOMAIN_KEY = sql<string>`regexp_replace(regexp_replace(regexp_replace(lower(trim(${schema.crmCompanies.domain})), '^[a-z][a-z0-9+.-]*://', ''), '^www[.]', ''), '[/?#:].*$', '')`;

export function normalizeDomainKey(value: string): string | null {
  const host = value
    .trim()
    .toLowerCase()
    .replace(/^[a-z][a-z0-9+.-]*:\/\//, '')
    .replace(/^www\./, '')
    .replace(/[/?#:].*$/, '');
  return host || null;
}

const CONTACT_EMAIL_KEY = sql`lower(trim(${schema.crmContacts.email}))`;

const CONTACT_PHONE_DIGITS = sql`regexp_replace(${schema.crmContacts.phone}, '[^0-9]', '', 'g')`;

export function mergedIntoId(customFields: Record<string, unknown>): string | null {
  const value = customFields['mergedInto'];
  return typeof value === 'string' && value.length > 0 ? value : null;
}

const MERGE_PATCH_TIMESTAMP_FIELDS = new Set([
  'consentGivenAt',
  'lastContactedAt',
  'unsubscribedAt',
  'aiSummaryAt',
  'lastAiTouchAt',
]);

const MERGE_PATCH_ALLOWED_FIELDS = new Set([
  'name',
  'email',
  'phone',
  'title',
  'address',
  'companyId',
  'ownerUserId',
  'tags',
  'customFields',
  'aiSummary',
  'aiNextAction',
  'engagementScore',
  'doNotContact',
  'consentLawfulBasis',
  'consentSource',
  'consentEvidence',
  ...MERGE_PATCH_TIMESTAMP_FIELDS,
]);

function normalizeMergePatch(patch: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(patch)) {
    if (v === undefined) continue;
    if (!MERGE_PATCH_ALLOWED_FIELDS.has(k)) continue;
    if (MERGE_PATCH_TIMESTAMP_FIELDS.has(k)) {
      if (v === null) {
        out[k] = null;
        continue;
      }
      const d = v instanceof Date ? v : new Date(v as string | number);
      if (Number.isNaN(d.getTime())) continue;
      out[k] = d;
      continue;
    }
    out[k] = v;
  }
  return out;
}

function archiveMonth(d: Date): string {
  const yyyy = d.getUTCFullYear();
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  return `${yyyy}-${mm}`;
}

function isValidSlug(slug: string): boolean {
  return /^[a-z0-9][a-z0-9-]{0,63}$/.test(slug);
}

function normaliseFilter(input: SegmentFilter): SegmentFilter {
  const out: SegmentFilter = {};
  if (input.tagsAny && input.tagsAny.length > 0) out.tagsAny = [...input.tagsAny];
  if (input.tagsAll && input.tagsAll.length > 0) out.tagsAll = [...input.tagsAll];
  if (input.companyId) out.companyId = input.companyId;
  if (input.searchQuery && input.searchQuery.trim()) out.searchQuery = input.searchQuery.trim();
  if (input.contactedSince) out.contactedSince = input.contactedSince;
  if (input.events && input.events.length > 0) {
    if (input.events.length > SEGMENT_EVENT_FILTER_MAX) {
      throw new CrmInvalidError(`filter.events accepts at most ${SEGMENT_EVENT_FILTER_MAX} entries`);
    }
    out.events = input.events.map((e) => ({
      name: e.name,
      occurred: e.occurred,
      ...(e.withinDays !== undefined ? { withinDays: e.withinDays } : {}),
      ...(e.minCount !== undefined ? { minCount: e.minCount } : {}),
    }));
  }
  return out;
}

function clampLimit(value: number | undefined, fallback: number, max: number): number {
  if (value === undefined || value <= 0) return fallback;
  return Math.min(value, max);
}
