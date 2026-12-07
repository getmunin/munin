import { describe, expect, it } from 'vitest';
import { groupActivityRuns } from './activity-runs';

const ev = (id: string, type: string, actorId: string | null = 'usr_1') => ({ id, type, actorId });

describe('groupActivityRuns', () => {
  it('folds consecutive events of the same type and actor into one run, keeping the newest', () => {
    const runs = groupActivityRuns([
      ev('a', 'conversation.translation_requested'),
      ev('b', 'conversation.translation_requested'),
      ev('c', 'conversation.translation_requested'),
      ev('d', 'conversation.message_created'),
    ]);
    expect(runs.map((r) => [r.item.id, r.count])).toEqual([
      ['a', 3],
      ['d', 1],
    ]);
  });

  it('starts a new run when the actor changes or the same type returns after another', () => {
    const runs = groupActivityRuns([
      ev('a', 'x.y', 'usr_1'),
      ev('b', 'x.y', 'usr_2'),
      ev('c', 'z.w', 'usr_2'),
      ev('d', 'x.y', 'usr_2'),
    ]);
    expect(runs.map((r) => r.count)).toEqual([1, 1, 1, 1]);
  });

  it('returns nothing for an empty stream', () => {
    expect(groupActivityRuns([])).toEqual([]);
  });
});
