import { and, eq } from 'drizzle-orm';
import { schema, type Db } from '@getmunin/db';
import { draftFingerprint } from '../outreach/proposal-fingerprint.ts';
import { mergeFingerprint } from '../crm/merge-fingerprint.ts';
import { socialDraftFingerprint } from '../social/social-fingerprint.ts';
import { countWordsInBody, deriveEntryTitle } from '../cms/cms.service.ts';
import type { FieldDef } from '../cms/cms.fields.ts';
import {
  describePlatform,
  isSocialPlatform,
  measureBody,
  postsAsPage,
  shareUrlFor,
} from '../social/social-platform.ts';
import {
  encodeApprovalValue,
  reviewUrl,
  type ApprovalOutcome,
  type ApprovalResolution,
  type ApprovalSubjectRef,
  type CmsDraftApprovalSnapshot,
  type KbCandidateApprovalSnapshot,
  type MergeProposalApprovalSnapshot,
  type OutreachProposalApprovalSnapshot,
  type SocialDraftApprovalSnapshot,
} from './bridge-approvals.ts';

export interface ApprovalUserNames {
  userName(userId: string): Promise<string | null>;
}

interface ApprovalViewCommon {
  subjectId: string;
  value: string;
  approveLabel: string | null;
  resolution: ApprovalResolution | null;
}

export type ApprovalView = ApprovalViewCommon &
  (
    | { subjectType: 'crm_merge_proposal'; snapshot: MergeProposalApprovalSnapshot }
    | { subjectType: 'outreach_proposal'; snapshot: OutreachProposalApprovalSnapshot }
    | { subjectType: 'cms_draft_entry'; snapshot: CmsDraftApprovalSnapshot }
    | { subjectType: 'social_post_draft'; snapshot: SocialDraftApprovalSnapshot }
    | { subjectType: 'kb_curation_candidate'; snapshot: KbCandidateApprovalSnapshot }
  );

type ViewBody = Omit<ApprovalView, 'subjectId' | 'value'> & { fingerprint: string | null };

export class BridgeApprovalReader {
  constructor(
    private readonly db: Db,
    private readonly users: ApprovalUserNames,
  ) {}

  async read(input: {
    orgId: string;
    subject: ApprovalSubjectRef;
    payload: Record<string, unknown>;
    actorId: string | null;
    outcome: ApprovalOutcome | null;
  }): Promise<ApprovalView | null> {
    const body = await this.readBody(input);
    if (!body) return null;
    const { fingerprint, ...view } = body;
    return {
      ...view,
      subjectId: input.subject.subjectId,
      value: encodeApprovalValue(input.subject.subjectType, input.subject.subjectId, fingerprint),
    } as ApprovalView;
  }

  async decidedByName(
    actorType: string | null,
    decidedByActorId: string | null,
  ): Promise<string | null> {
    if (!decidedByActorId) return null;
    if (actorType === 'user') return await this.users.userName(decidedByActorId);
    return 'the AI agent';
  }

  private async readBody(input: {
    orgId: string;
    subject: ApprovalSubjectRef;
    payload: Record<string, unknown>;
    actorId: string | null;
    outcome: ApprovalOutcome | null;
  }): Promise<ViewBody | null> {
    const { orgId, subject, payload, actorId, outcome } = input;
    const dashboardUrl = reviewUrl(orgId, subject.subjectId);
    const str = (v: unknown): string | null => (typeof v === 'string' ? v : null);

    switch (subject.subjectType) {
      case 'crm_merge_proposal': {
        const [proposal] = await this.db
          .select()
          .from(schema.crmMergeProposals)
          .where(eq(schema.crmMergeProposals.id, subject.subjectId))
          .limit(1);
        if (!proposal && !outcome) return null;
        const contactAId = proposal?.contactAId ?? str(payload.contactAId);
        const contactBId = proposal?.contactBId ?? str(payload.contactBId);
        const keeperId = proposal?.recommendedKeeperId ?? str(payload.recommendedKeeperId);
        const labelA = contactAId ? await this.contactLabel(contactAId) : 'unknown contact';
        const labelB = contactBId ? await this.contactLabel(contactBId) : 'unknown contact';
        const status = proposal?.status ?? str(payload.status);
        const derived: ApprovalOutcome | null =
          outcome ?? (status === 'applied' ? 'applied' : status === 'dismissed' ? 'dismissed' : null);
        return {
          subjectType: 'crm_merge_proposal',
          snapshot: {
            contactALabel: labelA,
            contactBLabel: labelB,
            keeperLabel: keeperId === contactBId ? labelB : labelA,
            confidence: proposal?.confidence ?? str(payload.confidence) ?? 'unknown',
            dashboardUrl,
          },
          fingerprint: proposal ? mergeFingerprint(proposal) : null,
          approveLabel: 'Apply merge',
          resolution: derived
            ? {
                outcome: derived,
                decidedByName: await this.decidedByName(
                  proposal?.decidedByActorType ?? null,
                  proposal?.decidedByActorId ?? null,
                ),
              }
            : null,
        };
      }
      case 'outreach_proposal': {
        const [proposal] = await this.db
          .select()
          .from(schema.outreachProposals)
          .where(eq(schema.outreachProposals.id, subject.subjectId))
          .limit(1);
        if (!proposal && !outcome) return null;
        const [campaign] = proposal?.campaignId
          ? await this.db
              .select({ name: schema.outreachCampaigns.name })
              .from(schema.outreachCampaigns)
              .where(eq(schema.outreachCampaigns.id, proposal.campaignId))
              .limit(1)
          : [];
        const derived: ApprovalOutcome | null =
          outcome ??
          (proposal?.status === 'sent'
            ? 'sent'
            : proposal?.status === 'dismissed'
              ? 'dismissed'
              : proposal?.status === 'withdrawn'
                ? 'withdrawn'
                : null);
        return {
          subjectType: 'outreach_proposal',
          snapshot: {
            journeyLabel:
              proposal?.kind === 'journey'
                ? await this.journeyLabel(proposal.orgId, proposal.evidence)
                : null,
            kind: proposal?.kind ?? 'draft',
            campaignName: campaign?.name ?? 'a campaign',
            contactLabel: proposal ? await this.contactLabel(proposal.contactId) : 'unknown contact',
            draftSubject: proposal?.draftSubject ?? null,
            draftBody: proposal?.draftBody ?? '',
            dashboardUrl,
          },
          fingerprint: proposal ? draftFingerprint(proposal) : null,
          approveLabel: 'Approve & send',
          resolution: derived
            ? {
                outcome: derived,
                decidedByName: await this.decidedByName(
                  proposal?.decidedByActorType ?? null,
                  proposal?.decidedByActorId ?? null,
                ),
              }
            : null,
        };
      }
      case 'cms_draft_entry': {
        const [row] = await this.db
          .select({ entry: schema.cmsEntries, collection: schema.cmsCollections })
          .from(schema.cmsEntries)
          .innerJoin(
            schema.cmsCollections,
            eq(schema.cmsCollections.id, schema.cmsEntries.collectionId),
          )
          .where(eq(schema.cmsEntries.id, subject.subjectId))
          .limit(1);
        if (!row && !outcome) return null;
        const data = row?.entry.data ?? {};
        const derivedTitle = row
          ? deriveEntryTitle(row.collection.fields as FieldDef[], data)
          : { title: null, fieldName: null };
        const derivedOutcome: ApprovalOutcome | null =
          row?.entry.status === 'published'
            ? 'entry_published'
            : row?.entry.status === 'archived'
              ? 'archived'
              : row?.entry.status === 'scheduled'
                ? 'scheduled'
                : row
                  ? null
                  : outcome;
        return {
          subjectType: 'cms_draft_entry',
          snapshot: {
            title: derivedTitle.title ?? row?.entry.slug ?? str(payload.slug) ?? 'an entry',
            collectionName: row?.collection.name ?? str(payload.collectionSlug) ?? 'a collection',
            locale: row?.entry.locale ?? str(payload.locale),
            slug: row?.entry.slug ?? str(payload.slug) ?? '',
            wordCount: countWordsInBody(data),
            pending: row?.entry.status === 'draft',
            liveUrl: str(payload.url),
            dashboardUrl,
          },
          fingerprint: row ? String(row.entry.version) : null,
          approveLabel: row?.entry.status === 'draft' ? 'Publish' : null,
          resolution: derivedOutcome
            ? {
                outcome: derivedOutcome,
                decidedByName:
                  row?.entry.updatedByType === 'user' && row.entry.updatedById
                    ? await this.users.userName(row.entry.updatedById)
                    : actorId
                      ? await this.users.userName(actorId)
                      : null,
              }
            : null,
        };
      }
      case 'social_post_draft': {
        const [draft] = await this.db
          .select()
          .from(schema.socialPostDrafts)
          .where(eq(schema.socialPostDrafts.id, subject.subjectId))
          .limit(1);
        if (!draft && !outcome) return null;
        const rawPlatform = draft?.platform ?? str(payload.platform) ?? '';
        const descriptor = isSocialPlatform(rawPlatform) ? describePlatform(rawPlatform) : null;
        const measured = descriptor
          ? measureBody(descriptor.platform, draft?.body ?? '', draft?.linkUrl ?? null)
          : null;
        const derived: ApprovalOutcome | null =
          draft?.status === 'published'
            ? 'posted'
            : draft?.status === 'published_externally'
              ? 'posted_externally'
              : draft?.status === 'dismissed'
                ? 'dismissed'
                : draft?.status === 'failed'
                  ? 'publish_failed'
                  : outcome;
        return {
          subjectType: 'social_post_draft',
          snapshot: {
            platformName: descriptor?.displayName ?? 'Social',
            postsAsPage: descriptor ? postsAsPage(descriptor.platform) : false,
            variantLabel: draft?.variantLabel ?? str(payload.variantLabel),
            body: draft?.body ?? '',
            shareUrl: draft ? shareUrlFor(draft) : null,
            bodyChars: measured?.countedChars ?? 0,
            maxBodyChars: measured?.maxBodyChars ?? 0,
            dashboardUrl,
          },
          fingerprint: draft ? socialDraftFingerprint(draft) : null,
          approveLabel:
            descriptor?.canPublish && draft?.status === 'pending'
              ? `Publish to ${descriptor.displayName}`
              : null,
          resolution: derived
            ? {
                outcome: derived,
                decidedByName: await this.decidedByName(
                  draft?.decidedByActorType ?? null,
                  draft?.decidedByActorId ?? null,
                ),
              }
            : null,
        };
      }
      case 'kb_curation_candidate': {
        const [doc] = await this.db
          .select()
          .from(schema.kbDocuments)
          .where(eq(schema.kbDocuments.id, subject.subjectId))
          .limit(1);
        if (!doc && !outcome) return null;
        const tags = doc?.tags ?? [];
        const tagValue = (prefix: string) =>
          tags.find((t) => t.startsWith(prefix))?.slice(prefix.length) ?? null;
        const targetTag = tagValue('target:');
        const sourceTag = tagValue('source:');
        const revisesTag = tagValue('revises:');
        const target =
          targetTag ?? str(payload.proposedTargetSpaceSlug) ?? str(payload.targetSpaceSlug);
        return {
          subjectType: 'kb_curation_candidate',
          snapshot: {
            title: doc?.title ?? str(payload.title) ?? 'Untitled draft',
            proposedTargetSpaceSlug: target,
            sourceConversationId: sourceTag ?? str(payload.sourceConversationId),
            revisesDocumentTitle: revisesTag ? await this.documentTitle(revisesTag) : null,
            dashboardUrl,
          },
          fingerprint: doc ? String(doc.version) : null,
          approveLabel: revisesTag ? null : target ? `Publish to ${target}` : null,
          resolution: outcome
            ? { outcome, decidedByName: actorId ? await this.users.userName(actorId) : null }
            : null,
        };
      }
    }
  }

  private async contactLabel(contactId: string): Promise<string> {
    const [contact] = await this.db
      .select({ name: schema.crmContacts.name, email: schema.crmContacts.email })
      .from(schema.crmContacts)
      .where(eq(schema.crmContacts.id, contactId))
      .limit(1);
    if (!contact) return 'unknown contact';
    if (contact.name && contact.email) return `${contact.name} (${contact.email})`;
    return contact.name ?? contact.email ?? 'unknown contact';
  }

  private async journeyLabel(orgId: string, evidence: Record<string, unknown>): Promise<string | null> {
    const journeyId = typeof evidence.journeyId === 'string' ? evidence.journeyId : null;
    if (!journeyId) return null;
    const [journey] = await this.db
      .select({ name: schema.journeys.name })
      .from(schema.journeys)
      .where(and(eq(schema.journeys.orgId, orgId), eq(schema.journeys.id, journeyId)))
      .limit(1);
    const node = typeof evidence.nodeId === 'string' ? ` · ${evidence.nodeId}` : '';
    return `${journey?.name ?? 'Journey'}${node}`;
  }

  private async documentTitle(documentId: string): Promise<string> {
    const [doc] = await this.db
      .select({ title: schema.kbDocuments.title })
      .from(schema.kbDocuments)
      .where(eq(schema.kbDocuments.id, documentId))
      .limit(1);
    return doc?.title ?? documentId;
  }
}
