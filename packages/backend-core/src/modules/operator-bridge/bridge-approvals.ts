const APPROVAL_SUBJECT_TYPES = [
  'crm_merge_proposal',
  'outreach_proposal',
  'kb_curation_candidate',
  'social_post_draft',
  'cms_draft_entry',
] as const;

export type ApprovalSubjectType = (typeof APPROVAL_SUBJECT_TYPES)[number];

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
