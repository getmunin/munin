import { dashboardUrl } from '../../common/web-url.ts';

const APPROVAL_SUBJECT_TYPES = [
  'crm_merge_proposal',
  'outreach_proposal',
  'kb_curation_candidate',
  'social_post_draft',
  'cms_draft_entry',
] as const;

export type ApprovalSubjectType = (typeof APPROVAL_SUBJECT_TYPES)[number];

export const APPROVAL_EVENT_TYPES: readonly string[] = [
  'crm.merge_proposal.proposed',
  'crm.merge_proposal.applied',
  'crm.merge_proposal.dismissed',
  'outreach.proposal.created',
  'outreach.proposal.updated',
  'outreach.proposal.sent',
  'outreach.proposal.dismissed',
  'outreach.proposal.withdrawn',
  'kb.curation_candidate.proposed',
  'kb.curation_candidate.published',
  'kb.curation_candidate.dismissed',
  'social.post_draft.proposed',
  'social.post_draft.revised',
  'social.post_draft.published',
  'social.post_draft.dismissed',
  'social.post_draft.failed',
  'cms.entry.created',
  'cms.entry.updated',
  'cms.entry.published',
  'cms.entry.scheduled',
  'cms.entry.archived',
  'cms.entry.deleted',
];

export const ANNOUNCEMENT_EVENT_TYPES: readonly string[] = [
  'cms.entry.published',
  'journey.paused',
  'journey.node.paused',
  'journey.approval.requested',
];

export const ANNOUNCEMENT_SUBJECT_TYPES: readonly string[] = ['cms_entry', 'journey_notice'];

export function announcementSubjectRef(
  eventType: string,
  payload: Record<string, unknown>,
): { subjectType: string; subjectId: string } | null {
  const str = (v: unknown): string | null => (typeof v === 'string' && v.length > 0 ? v : null);
  if (eventType === 'journey.approval.requested') {
    const id = str(payload.approvalId);
    return id ? { subjectType: 'journey_notice', subjectId: id } : null;
  }
  if (eventType === 'journey.paused' || eventType === 'journey.node.paused') {
    const journeyId = str(payload.journeyId);
    if (!journeyId || payload.reason !== 'guardrail') return null;
    return { subjectType: 'journey_notice', subjectId: `${journeyId}.${str(payload.nodeId) ?? 'journey'}` };
  }
  if (eventType !== 'cms.entry.published') return null;
  if (payload.previousStatus === 'published') return null;
  const id = str(payload.entryId);
  return id ? { subjectType: 'cms_entry', subjectId: id } : null;
}

export function subjectTypeOf(subjectKey: string | null): string | null {
  if (!subjectKey) return null;
  const sep = subjectKey.indexOf(':');
  return sep > 0 ? subjectKey.slice(0, sep) : null;
}

export function encodeApprovalValue(
  subjectType: ApprovalSubjectType,
  subjectId: string,
  fingerprint?: string | null,
): string {
  return `${subjectType}:${subjectId}${fingerprint ? `#${fingerprint}` : ''}`;
}

export function parseApprovalValue(
  value: string,
): { subjectType: ApprovalSubjectType; subjectId: string; fingerprint: string | null } | null {
  const hash = value.indexOf('#');
  const fingerprint = hash >= 0 ? value.slice(hash + 1) : null;
  const head = hash >= 0 ? value.slice(0, hash) : value;
  const sep = head.indexOf(':');
  if (sep <= 0) return null;
  const subjectType = head.slice(0, sep) as ApprovalSubjectType;
  const subjectId = head.slice(sep + 1);
  if (!APPROVAL_SUBJECT_TYPES.includes(subjectType) || subjectId.length === 0) return null;
  return { subjectType, subjectId, fingerprint: fingerprint || null };
}

export interface MergeProposalApprovalSnapshot {
  contactALabel: string;
  contactBLabel: string;
  keeperLabel: string;
  confidence: string;
  dashboardUrl: string;
}

export interface OutreachProposalApprovalSnapshot {
  journeyLabel?: string | null;
  kind: string;
  campaignName: string;
  contactLabel: string;
  draftSubject: string | null;
  draftBody: string;
  dashboardUrl: string;
}

export interface KbCandidateApprovalSnapshot {
  title: string;
  proposedTargetSpaceSlug: string | null;
  sourceConversationId: string | null;
  revisesDocumentTitle?: string | null;
  dashboardUrl: string;
}

export interface CmsEntryPublishedSnapshot {
  title: string;
  collectionSlug: string | null;
  locale: string | null;
  url: string | null;
}

export interface JourneyNoticeSnapshot {
  journeyName: string;
  nodeId: string | null;
  metric: string | null;
  rate: number | null;
  approvalTitle: string | null;
  dashboardUrl: string;
}

export interface SocialDraftApprovalSnapshot {
  platformName: string;
  postsAsPage?: boolean;
  variantLabel: string | null;
  body: string;
  shareUrl: string | null;
  bodyChars: number;
  maxBodyChars: number;
  dashboardUrl: string;
}

export interface CmsDraftApprovalSnapshot {
  title: string;
  collectionName: string;
  locale: string | null;
  slug: string;
  wordCount: number | null;
  pending: boolean;
  liveUrl: string | null;
  dashboardUrl: string;
}

export interface CmsGroupParentSnapshot {
  title: string;
  localeCount: number;
  pendingLocales: string[];
  dashboardUrl: string;
}

export interface SocialSetParentSnapshot {
  platformName: string;
  variantCount: number;
  pendingCount: number;
  angles: string[];
  postedVariantLabel: string | null;
  postedByName: string | null;
  dashboardUrl: string;
}

export type ApprovalOutcome =
  | 'applied'
  | 'sent'
  | 'published'
  | 'posted'
  | 'posted_externally'
  | 'publish_failed'
  | 'entry_published'
  | 'archived'
  | 'scheduled'
  | 'dismissed'
  | 'withdrawn';

export interface ApprovalResolution {
  outcome: ApprovalOutcome;
  decidedByName: string | null;
}

export interface ApprovalSubjectRef {
  subjectType: ApprovalSubjectType;
  subjectId: string;
}

export function approvalSubjectRef(
  eventType: string,
  payload: Record<string, unknown>,
): ApprovalSubjectRef | null {
  const str = (v: unknown): string | null => (typeof v === 'string' && v.length > 0 ? v : null);
  if (eventType.startsWith('crm.merge_proposal.')) {
    const id = str(payload.id);
    return id ? { subjectType: 'crm_merge_proposal', subjectId: id } : null;
  }
  if (eventType.startsWith('outreach.proposal.')) {
    const id = str(payload.proposalId);
    return id ? { subjectType: 'outreach_proposal', subjectId: id } : null;
  }
  if (eventType.startsWith('kb.curation_candidate.')) {
    const id = str(payload.candidateDocumentId);
    return id ? { subjectType: 'kb_curation_candidate', subjectId: id } : null;
  }
  if (eventType.startsWith('social.post_draft.')) {
    const id = str(payload.draftId);
    return id ? { subjectType: 'social_post_draft', subjectId: id } : null;
  }
  if (eventType.startsWith('cms.entry.')) {
    if (eventType === 'cms.entry.created' && payload.status !== 'draft') return null;
    if (eventType === 'cms.entry.published' && payload.previousStatus === 'published') return null;
    const id = str(payload.entryId);
    return id ? { subjectType: 'cms_draft_entry', subjectId: id } : null;
  }
  return null;
}

export function approvalOutcomeFor(eventType: string): ApprovalOutcome | null {
  switch (eventType) {
    case 'crm.merge_proposal.applied':
      return 'applied';
    case 'outreach.proposal.sent':
      return 'sent';
    case 'kb.curation_candidate.published':
      return 'published';
    case 'social.post_draft.published':
      return 'posted';
    case 'social.post_draft.failed':
      return 'publish_failed';
    case 'cms.entry.published':
      return 'entry_published';
    case 'cms.entry.scheduled':
      return 'scheduled';
    case 'cms.entry.archived':
      return 'archived';
    case 'cms.entry.deleted':
      return 'dismissed';
    case 'crm.merge_proposal.dismissed':
    case 'outreach.proposal.dismissed':
    case 'kb.curation_candidate.dismissed':
    case 'social.post_draft.dismissed':
      return 'dismissed';
    case 'outreach.proposal.withdrawn':
      return 'withdrawn';
    default:
      return null;
  }
}

const REVISION_EVENT_TYPES: readonly string[] = [
  'outreach.proposal.updated',
  'social.post_draft.revised',
  'cms.entry.updated',
];

export type NotificationStep =
  | { kind: 'ignore' }
  | { kind: 'resolve'; outcome: ApprovalOutcome }
  | { kind: 'refresh' }
  | { kind: 'post' };

export function notificationStep(input: {
  eventType: string;
  subjectType: ApprovalSubjectType;
  card: { resolvedAt: Date | null } | null;
}): NotificationStep {
  const outcome = approvalOutcomeFor(input.eventType);
  if (outcome) {
    if (!input.card) return { kind: 'ignore' };
    if (input.card.resolvedAt && input.subjectType !== 'cms_draft_entry') return { kind: 'ignore' };
    return { kind: 'resolve', outcome };
  }
  if (input.card) return { kind: 'refresh' };
  if (REVISION_EVENT_TYPES.includes(input.eventType)) return { kind: 'ignore' };
  return { kind: 'post' };
}

export function reviewUrl(orgId: string, subjectId: string): string {
  return dashboardUrl(orgId, `/review/${encodeURIComponent(subjectId)}`);
}

export function reviewListUrl(orgId: string): string {
  return dashboardUrl(orgId, '/review');
}
