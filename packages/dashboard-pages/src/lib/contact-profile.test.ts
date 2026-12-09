import { describe, expect, it } from 'vitest';
import { customFieldRows, headerConversation, isInJourney, journeyRunTone } from './contact-profile';

describe('customFieldRows', () => {
  it('shows scalar and list values with readable labels and skips what cannot be shown as text', () => {
    expect(
      customFieldRows({
        customer_number: 'C-1001',
        seats: 12,
        preferredChannels: ['email', 'sms'],
        blank: '  ',
        nested: { a: 1 },
        flag: true,
        missing: null,
      }),
    ).toEqual([
      { key: 'customer_number', label: 'Customer Number', value: 'C-1001' },
      { key: 'seats', label: 'Seats', value: '12' },
      { key: 'preferredChannels', label: 'Preferred Channels', value: 'email, sms' },
    ]);
  });

  it('caps how many fields it returns', () => {
    const many = Object.fromEntries(Array.from({ length: 20 }, (_, i) => [`f${i}`, `v${i}`]));
    expect(customFieldRows(many, 5)).toHaveLength(5);
    expect(customFieldRows(null)).toEqual([]);
  });
});

describe('journeyRunTone', () => {
  it('marks running journeys live, finished or goal-reached ones successful, and exits neutral', () => {
    expect(journeyRunTone('active', false)).toBe('live');
    expect(journeyRunTone('waiting', false)).toBe('live');
    expect(journeyRunTone('done', false)).toBe('success');
    expect(journeyRunTone('exited', true)).toBe('success');
    expect(journeyRunTone('exited', false)).toBe('draft');
  });
});

describe('isInJourney', () => {
  it('counts only runs that are still moving', () => {
    expect(isInJourney([{ state: 'done' }, { state: 'waiting' }])).toBe(true);
    expect(isInJourney([{ state: 'exited' }, { state: 'done' }])).toBe(false);
    expect(isInJourney([])).toBe(false);
  });
});

describe('headerConversation', () => {
  const stats = { latestOpenConversationId: 'cv_open', latestConversationId: 'cv_any' };

  it('points at the conversation that waits on the team first', () => {
    expect(headerConversation({ waitingOn: 'team', conversationId: 'cv_wait' }, stats)).toEqual({
      id: 'cv_wait',
      kind: 'reply',
    });
  });

  it('falls back to the latest open, then the latest conversation', () => {
    expect(headerConversation({ waitingOn: 'contact', conversationId: 'cv_wait' }, stats)).toEqual({
      id: 'cv_open',
      kind: 'open',
    });
    expect(
      headerConversation(null, { latestOpenConversationId: null, latestConversationId: 'cv_any' }),
    ).toEqual({ id: 'cv_any', kind: 'open' });
    expect(headerConversation(null, { latestOpenConversationId: null, latestConversationId: null })).toBeNull();
  });
});
