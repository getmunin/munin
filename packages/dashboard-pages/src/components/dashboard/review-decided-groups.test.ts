import { describe, expect, it } from 'vitest';
import { groupDecided } from './review-decided-groups';
import type { ReviewDecidedItem } from './review-decided';

function sent(id: string, subject: string, journeyId: string | null, outcome: 'approved' | 'dismissed' = 'approved'): ReviewDecidedItem {
  return {
    kind: 'outreach',
    state: 'decided',
    id,
    at: '2026-12-01T09:00:00.000Z',
    outcome,
    reason: null,
    decidedBy: { actorType: 'user', actorId: 'u1', name: 'Kari Nordmann' },
    producedRef: null,
    raw: {
      id,
      campaignId: null,
      journeyId,
      contactId: `c-${id}`,
      conversationId: null,
      kind: 'journey',
      draftSubject: subject,
      draftBody: 'Hei {{name}}',
      draftFingerprint: id,
      createdAt: '2026-12-01T08:00:00.000Z',
    },
  };
}

const title = (item: ReviewDecidedItem) => (item.kind === 'outreach' ? (item.raw.draftSubject ?? '') : item.id);

describe('groupDecided', () => {
  it('folds the same message from one journey into a single entry at its first position', () => {
    const entries = groupDecided(
      [sent('a', 'How did it go?', 'j1'), sent('b', 'Welcome', 'j1'), sent('c', 'How did it go?', 'j1')],
      title,
    );
    expect(entries.map((e) => (e.type === 'group' ? e.items.map((i) => i.id) : e.item.id))).toEqual([
      ['a', 'c'],
      'b',
    ]);
  });

  it('keeps apart items with a different outcome or source', () => {
    const entries = groupDecided(
      [sent('a', 'How did it go?', 'j1'), sent('b', 'How did it go?', 'j2'), sent('c', 'How did it go?', 'j1', 'dismissed')],
      title,
    );
    expect(entries.every((e) => e.type === 'item')).toBe(true);
  });
});
