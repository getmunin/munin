import { describe, expect, it } from 'vitest';
import {
  collapseOutreachIntoConversations,
  groupTimelineByDay,
  localDayKey,
  mergeTimelinePages,
  refreshTimelinePage,
  relativeDay,
  timelineHref,
  timelinePath,
  type ContactTimelineItem,
} from './contact-timeline';

function item(overrides: Partial<ContactTimelineItem>): ContactTimelineItem {
  return {
    key: 'activity:act_1',
    kind: 'activity',
    actor: 'team',
    at: '2026-12-07T12:00:00.000Z',
    refId: null,
    title: null,
    detail: null,
    status: null,
    count: null,
    ...overrides,
  };
}

describe('groupTimelineByDay', () => {
  it('keeps newest-first order and starts a new group when the local day changes', () => {
    const days = groupTimelineByDay([
      item({ key: 'a', at: '2026-12-07T12:30:00.000Z' }),
      item({ key: 'b', at: '2026-12-07T11:00:00.000Z' }),
      item({ key: 'c', at: '2026-12-05T12:00:00.000Z' }),
    ]);
    expect(days.map((d) => [d.day, d.items.map((i) => i.key)])).toEqual([
      [localDayKey('2026-12-07T12:30:00.000Z'), ['a', 'b']],
      [localDayKey('2026-12-05T12:00:00.000Z'), ['c']],
    ]);
  });

  it('returns no groups for an empty timeline', () => {
    expect(groupTimelineByDay([])).toEqual([]);
  });
});

describe('mergeTimelinePages', () => {
  it('appends the next page without repeating an event already shown', () => {
    const merged = mergeTimelinePages(
      [item({ key: 'a' }), item({ key: 'b' })],
      [item({ key: 'b' }), item({ key: 'c' })],
    );
    expect(merged.map((i) => i.key)).toEqual(['a', 'b', 'c']);
  });
});

describe('refreshTimelinePage', () => {
  const at = (h: number) => `2026-12-07T${String(h).padStart(2, '0')}:00:00.000Z`;

  it('swaps in the fresh first page and keeps the older pages already loaded', () => {
    const current = [
      item({ key: 'activity:c', at: at(10) }),
      item({ key: 'activity:b', at: at(9) }),
      item({ key: 'activity:a', at: at(8) }),
    ];
    const page = [item({ key: 'activity:d', at: at(11), title: 'new' }), item({ key: 'activity:c', at: at(10), title: 'edited' })];
    const next = refreshTimelinePage(current, page, true);
    expect(next.map((i) => i.key)).toEqual(['activity:d', 'activity:c', 'activity:b', 'activity:a']);
    expect(next[1]!.title).toBe('edited');
  });

  it('drops what the server no longer returns when the fresh page is the whole timeline', () => {
    const current = [item({ key: 'activity:b', at: at(9) }), item({ key: 'activity:gone', at: at(8) })];
    expect(refreshTimelinePage(current, [item({ key: 'activity:b', at: at(9) })], false).map((i) => i.key)).toEqual([
      'activity:b',
    ]);
  });
});

describe('timelineHref', () => {
  it('links conversation-backed events to the conversation', () => {
    for (const kind of ['conversation', 'outreach_sent', 'broadcast'] as const) {
      expect(timelineHref(item({ kind, refId: 'ccv_1' }))).toBe('/dashboard/conversations/ccv_1');
    }
  });

  it('links journey events to the journey', () => {
    for (const kind of ['journey_entered', 'journey_goal', 'journey_exited'] as const) {
      expect(timelineHref(item({ kind, refId: 'jrn_1' }))).toBe('/dashboard/journeys/jrn_1');
    }
  });

  it('leaves events without a page of their own unlinked', () => {
    expect(timelineHref(item({ kind: 'activity', refId: 'act_1' }))).toBeNull();
    expect(timelineHref(item({ kind: 'deal_opened', refId: 'dl_1' }))).toBeNull();
    expect(timelineHref(item({ kind: 'outreach_sent', refId: null }))).toBeNull();
  });
});

describe('relativeDay', () => {
  const now = new Date(2026, 11, 7, 12, 0, 0);

  it('names today and yesterday and nothing older', () => {
    expect(relativeDay(localDayKey(now.toISOString()), now)).toBe('today');
    expect(relativeDay(localDayKey(new Date(2026, 11, 6, 9).toISOString()), now)).toBe('yesterday');
    expect(relativeDay(localDayKey(new Date(2026, 11, 5, 9).toISOString()), now)).toBeNull();
  });
});

describe('collapseOutreachIntoConversations', () => {
  it('folds the email that opened a conversation into the conversation row', () => {
    const rows = collapseOutreachIntoConversations([
      item({ key: 'conversation:ccv_1', kind: 'conversation', refId: 'ccv_1', title: 'Hvordan gikk det?' }),
      item({ key: 'outreach:opr_1', kind: 'outreach_sent', refId: 'ccv_1', detail: 'Etter supportsamtale' }),
    ]);
    expect(rows.map((r) => r.key)).toEqual(['conversation:ccv_1']);
    expect(rows[0]?.startedBy).toEqual({ detail: 'Etter supportsamtale' });
  });

  it('keeps later follow-ups in the same thread as rows of their own', () => {
    const rows = collapseOutreachIntoConversations([
      item({ key: 'conversation:ccv_1', kind: 'conversation', refId: 'ccv_1' }),
      item({ key: 'outreach:opr_2', kind: 'outreach_sent', refId: 'ccv_1', detail: 'Oppfølging' }),
      item({ key: 'outreach:opr_1', kind: 'outreach_sent', refId: 'ccv_1', detail: 'Første' }),
    ]);
    expect(rows.map((r) => r.key)).toEqual(['conversation:ccv_1', 'outreach:opr_2']);
    expect(rows[0]?.startedBy).toEqual({ detail: 'Første' });
  });

  it('leaves an email whose conversation is not on the timeline alone', () => {
    const rows = collapseOutreachIntoConversations([
      item({ key: 'outreach:opr_1', kind: 'outreach_sent', refId: 'ccv_9' }),
    ]);
    expect(rows.map((r) => [r.key, r.startedBy])).toEqual([['outreach:opr_1', null]]);
  });
});

describe('timelinePath', () => {
  it('sends the actor filter and the cursor only when they are set', () => {
    expect(timelinePath('cct_1', null)).toBe('/v1/crm/contacts/cct_1/timeline');
    expect(timelinePath('cct_1', 'team', 'abc')).toBe('/v1/crm/contacts/cct_1/timeline?actor=team&before=abc');
  });
});
