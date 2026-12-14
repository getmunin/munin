import { dashboardUrl, readWebBaseUrl } from '../../common/web-url.ts';
import {
  approvalSubjectRef,
  reviewListUrl,
  reviewUrl,
} from '../operator-bridge/bridge-approvals.ts';
import {
  MIRRORED_CONVERSATION_EVENT_TYPES,
  conversationUrl,
} from '../operator-bridge/bridge-events.ts';

export const SLACK_MIRRORED_EVENT_TYPES: readonly string[] = MIRRORED_CONVERSATION_EVENT_TYPES;

export const SLACK_APPROVAL_EVENT_TYPES: readonly string[] = [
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

export const SLACK_ANNOUNCEMENT_EVENT_TYPES: readonly string[] = [
  'cms.entry.published',
  'journey.paused',
  'journey.node.paused',
  'journey.approval.requested',
];

export const SLACK_ANNOUNCEMENT_SUBJECT_TYPES: readonly string[] = ['cms_entry', 'journey_notice'];

export function subjectTypeOf(subjectKey: string | null): string | null {
  if (!subjectKey) return null;
  const sep = subjectKey.indexOf(':');
  return sep > 0 ? subjectKey.slice(0, sep) : null;
}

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

export const SLACK_BOT_SCOPES = [
  'chat:write',
  'chat:write.customize',
  'channels:read',
  'channels:history',
  'users:read',
  'users:read.email',
] as const;

export interface SlackAppConfig {
  clientId: string;
  clientSecret: string;
}

export function readSlackAppConfig(): SlackAppConfig | null {
  const clientId = process.env.SLACK_CLIENT_ID;
  const clientSecret = process.env.SLACK_CLIENT_SECRET;
  if (!clientId || !clientSecret) return null;
  return { clientId, clientSecret };
}

export function readSlackSigningSecret(): string | null {
  return process.env.SLACK_SIGNING_SECRET || null;
}

export { approvalSubjectRef, conversationUrl, dashboardUrl, readWebBaseUrl, reviewListUrl, reviewUrl };
