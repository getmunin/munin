import type { RealtimeEventRow } from '../realtime';

export const CONTACT_LIST_EVENT_PREFIXES = ['crm.contact.', 'crm.merge_proposal.', 'conversation.'] as const;

export const CONTACT_PANE_EVENT_PREFIXES = [
  'crm.contact.',
  'crm.activity.',
  'crm.merge_proposal.',
  'crm.deal.',
  'outreach.proposal.',
  'journey.',
  'conversation.',
] as const;

const CONTACT_KEYS = ['contactId', 'contactAId', 'contactBId'] as const;

export function eventsTouchContact(events: readonly RealtimeEventRow[], contactId: string): boolean {
  return events.some(
    (event) =>
      event.type.startsWith('conversation.') ||
      CONTACT_KEYS.some((key) => event.payload?.[key] === contactId),
  );
}
