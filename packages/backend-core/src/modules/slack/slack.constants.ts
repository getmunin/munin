import { dashboardUrl, readWebBaseUrl } from '../../common/web-url.ts';
import {
  ANNOUNCEMENT_EVENT_TYPES,
  ANNOUNCEMENT_SUBJECT_TYPES,
  APPROVAL_EVENT_TYPES,
  announcementSubjectRef,
  approvalSubjectRef,
  reviewListUrl,
  reviewUrl,
  subjectTypeOf,
} from '../operator-bridge/bridge-approvals.ts';
import {
  MIRRORED_CONVERSATION_EVENT_TYPES,
  conversationUrl,
} from '../operator-bridge/bridge-events.ts';

export const SLACK_MIRRORED_EVENT_TYPES: readonly string[] = MIRRORED_CONVERSATION_EVENT_TYPES;

export const SLACK_APPROVAL_EVENT_TYPES: readonly string[] = APPROVAL_EVENT_TYPES;

export const SLACK_ANNOUNCEMENT_EVENT_TYPES: readonly string[] = ANNOUNCEMENT_EVENT_TYPES;

export const SLACK_ANNOUNCEMENT_SUBJECT_TYPES: readonly string[] = ANNOUNCEMENT_SUBJECT_TYPES;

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

export {
  announcementSubjectRef,
  approvalSubjectRef,
  conversationUrl,
  dashboardUrl,
  readWebBaseUrl,
  reviewListUrl,
  reviewUrl,
  subjectTypeOf,
};
