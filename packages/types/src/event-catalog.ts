export const CMS_EVENT_TYPES = [
  'cms.collection.created',
  'cms.collection.fields_changed',
  'cms.entry.created',
  'cms.entry.updated',
  'cms.entry.published',
  'cms.entry.unpublished',
  'cms.entry.scheduled',
  'cms.entry.archived',
  'cms.entry.deleted',
] as const;

export const CRM_EVENT_TYPES = [
  'crm.contact.created',
  'crm.contact.updated',
  'crm.contact.unsubscribed',
  'crm.company.created',
  'crm.company.updated',
  'crm.deal.created',
  'crm.deal.stage_changed',
  'crm.activity.logged',
  'crm.merge_proposal.proposed',
  'crm.merge_proposal.applied',
  'crm.merge_proposal.dismissed',
] as const;

export const KB_EVENT_TYPES = [
  'kb.document.created',
  'kb.document.updated',
  'kb.document.deleted',
  'kb.curation_candidate.proposed',
  'kb.curation_candidate.published',
  'kb.curation_candidate.dismissed',
] as const;

export const CONVERSATION_EVENT_TYPES = [
  'conversation.created',
  'conversation.subject_changed',
  'conversation.status_changed',
  'conversation.assigned',
  'conversation.released',
  'conversation.taken_over',
  'conversation.agent_mode_changed',
  'conversation.topic_automation_changed',
  'conversation.topic_set',
  'conversation.handover_requested',
  'conversation.handover_resolved',
  'conversation.greet_requested',
  'conversation.draft_requested',
  'conversation.draft_ready',
  'conversation.verification_finished',
  'conversation.translation_requested',
  'conversation.translated',
  'conversation.language_detected',
  'conversation.note_added',
  'conversation.message.received',
  'conversation.message.sent',
  'conversation.message.body_revised',
  'conversation.message.opened',
  'conversation.message.read',
  'conversation.voice.call_ended',
  'conversation.message.bounced',
] as const;

export const OUTREACH_EVENT_TYPES = [
  'outreach.proposal.created',
  'outreach.proposal.updated',
  'outreach.proposal.scheduled',
  'outreach.proposal.sent',
  'outreach.proposal.send_canceled',
  'outreach.proposal.send_failed',
  'outreach.proposal.dismissed',
  'outreach.proposal.withdrawn',
  'outreach.outcome.recorded',
  'outreach.broadcast.created',
  'outreach.broadcast.approved',
  'outreach.broadcast.started',
  'outreach.broadcast.dismissed',
  'outreach.broadcast.canceled',
  'outreach.broadcast.completed',
] as const;

export const SOCIAL_EVENT_TYPES = [
  'social.post_draft.proposed',
  'social.post_draft.revised',
  'social.post_draft.published',
  'social.post_draft.dismissed',
  'social.post_draft.failed',
] as const;

export const FEEDBACK_EVENT_TYPES = [
  'feedback.item.approved',
  'feedback.item.dismissed',
] as const;

export const SYSTEM_EVENT_TYPES = [
  'org_alert.opened',
  'org_alert.acknowledged',
  'org_alert.resolved',
  'curator_job.pending',
] as const;

export const JOURNEY_EVENT_TYPES = [
  'journey.created',
  'journey.version.publish_requested',
  'journey.version.published',
  'journey.sender.changed',
  'journey.change.proposed',
  'journey.approval.requested',
  'journey.approval.decided',
  'journey.enrollments.moved',
  'journey.paused',
  'journey.resumed',
  'journey.node.paused',
  'journey.node.resumed',
  'journey.templates.reapproved',
  'journey.archived',
  'journey.enrolled',
  'journey.goal.reached',
  'journey.exited',
  'journey.action.webhook',
] as const;

export const ANALYTICS_EVENT_TYPES = ['analytics.product_event.recorded'] as const;

export const EVENT_TYPES_BY_MODULE = {
  cms: CMS_EVENT_TYPES,
  crm: CRM_EVENT_TYPES,
  kb: KB_EVENT_TYPES,
  conv: CONVERSATION_EVENT_TYPES,
  outreach: OUTREACH_EVENT_TYPES,
  social: SOCIAL_EVENT_TYPES,
  feedback: FEEDBACK_EVENT_TYPES,
  system: SYSTEM_EVENT_TYPES,
  analytics: ANALYTICS_EVENT_TYPES,
  journeys: JOURNEY_EVENT_TYPES,
} as const;

export const KNOWN_EVENT_TYPES = [
  ...CMS_EVENT_TYPES,
  ...CRM_EVENT_TYPES,
  ...KB_EVENT_TYPES,
  ...CONVERSATION_EVENT_TYPES,
  ...OUTREACH_EVENT_TYPES,
  ...SOCIAL_EVENT_TYPES,
  ...FEEDBACK_EVENT_TYPES,
  ...SYSTEM_EVENT_TYPES,
  ...ANALYTICS_EVENT_TYPES,
  ...JOURNEY_EVENT_TYPES,
] as const;

export type KnownEventType = (typeof KNOWN_EVENT_TYPES)[number];
export type EventModule = keyof typeof EVENT_TYPES_BY_MODULE;

const KNOWN_SET: ReadonlySet<string> = new Set(KNOWN_EVENT_TYPES);

export function isKnownEventType(value: string): value is KnownEventType {
  return KNOWN_SET.has(value);
}
