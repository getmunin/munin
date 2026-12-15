export const PUSH_KINDS = ['handover', 'message', 'assigned', 'approvals'] as const;
export type PushKind = (typeof PUSH_KINDS)[number];

export const PUSH_ENVIRONMENTS = ['production', 'sandbox'] as const;
export type PushEnvironment = (typeof PUSH_ENVIRONMENTS)[number];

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
