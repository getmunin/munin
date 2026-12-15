export const PUSH_KINDS = ['handover', 'message', 'assigned', 'approvals'] as const;
export type PushKind = (typeof PUSH_KINDS)[number];

export const PUSH_ENVIRONMENTS = ['production', 'sandbox'] as const;
export type PushEnvironment = (typeof PUSH_ENVIRONMENTS)[number];

export const PUSH_PLATFORMS = ['ios', 'android'] as const;
export type PushPlatform = (typeof PUSH_PLATFORMS)[number];

export type PushResult =
  | { outcome: 'sent' }
  | { outcome: 'gone'; reason: string }
  | { outcome: 'rejected'; reason: string }
  | { outcome: 'retry'; reason: string };

export const DEVICE_STALE_AFTER_DAYS = 60;
export const APPROVALS_GATHER_SECONDS = 60;
export const APPROVALS_QUIET_SECONDS = 30 * 60;

export const PUSH_APPROVAL_EVENT_TYPES: readonly string[] = [
  'crm.merge_proposal.proposed',
  'outreach.proposal.created',
  'outreach.broadcast.created',
  'kb.curation_candidate.proposed',
  'social.post_draft.proposed',
  'cms.entry.created',
  'journey.approval.requested',
];

export interface ApnsConfig {
  teamId: string;
  keyId: string;
  privateKey: string;
  topic: string;
}

export function readApnsConfig(): ApnsConfig | null {
  const teamId = process.env.MUNIN_APNS_TEAM_ID?.trim();
  const keyId = process.env.MUNIN_APNS_KEY_ID?.trim();
  const privateKey = process.env.MUNIN_APNS_PRIVATE_KEY?.replaceAll('\\n', '\n').trim();
  if (!teamId || !keyId || !privateKey) return null;
  return {
    teamId,
    keyId,
    privateKey,
    topic: process.env.MUNIN_APNS_TOPIC?.trim() || 'com.getmunin.ios',
  };
}

export interface FcmConfig {
  projectId: string;
  clientEmail: string;
  privateKey: string;
}

export function readFcmConfig(): FcmConfig | null {
  const projectId = process.env.MUNIN_FCM_PROJECT_ID?.trim();
  const clientEmail = process.env.MUNIN_FCM_CLIENT_EMAIL?.trim();
  const privateKey = process.env.MUNIN_FCM_PRIVATE_KEY?.replaceAll('\\n', '\n').trim();
  if (!projectId || !clientEmail || !privateKey) return null;
  return { projectId, clientEmail, privateKey };
}

export function configuredPlatforms(): PushPlatform[] {
  return PUSH_PLATFORMS.filter((platform) =>
    platform === 'ios' ? readApnsConfig() !== null : readFcmConfig() !== null,
  );
}
