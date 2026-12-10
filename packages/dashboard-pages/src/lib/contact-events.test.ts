import { describe, expect, it } from 'vitest';
import type { RealtimeEventRow } from '../realtime';
import { eventsTouchContact } from './contact-events';

function event(type: string, payload: Record<string, unknown>): RealtimeEventRow {
  return {
    id: `evt_${type}`,
    org_id: 'org_1',
    type,
    actor_id: null,
    correlation_id: null,
    payload,
    created_at: '2026-12-09T10:00:00.000Z',
  };
}

describe('eventsTouchContact', () => {
  it('matches the open contact on either side of a merge proposal', () => {
    expect(eventsTouchContact([event('crm.merge_proposal.proposed', { contactBId: 'cct_1' })], 'cct_1')).toBe(true);
    expect(eventsTouchContact([event('crm.contact.updated', { contactId: 'cct_2' })], 'cct_1')).toBe(false);
  });

  it('treats any conversation event as relevant, since conversations are matched by email and phone on the server', () => {
    expect(eventsTouchContact([event('conversation.message.received', { conversationId: 'ccv_1' })], 'cct_1')).toBe(
      true,
    );
  });
});
