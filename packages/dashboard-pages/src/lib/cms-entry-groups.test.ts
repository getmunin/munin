import { describe, expect, it } from 'vitest';
import { groupEntries, type GroupableEntry } from './cms-entry-groups';

function entry(
  id: string,
  group: string,
  locale: string,
  status: GroupableEntry['status'] = 'published',
  updatedAt = '2026-12-01T10:00:00.000Z',
): GroupableEntry {
  return { id, translationGroupId: group, locale, status, updatedAt };
}

describe('groupEntries', () => {
  it('folds translations into one group in first-seen order, default locale first', () => {
    const groups = groupEntries(
      [entry('en1', 'g1', 'en'), entry('nb2', 'g2', 'nb'), entry('nb1', 'g1', 'nb')],
      ['nb', 'en'],
    );
    expect(groups.map((g) => [g.id, g.primary.id, g.variants.map((v) => v.locale)])).toEqual([
      ['g1', 'nb1', ['nb', 'en']],
      ['g2', 'nb2', ['nb']],
    ]);
  });

  it('puts locales the org no longer lists after the known ones, alphabetically', () => {
    const [group] = groupEntries(
      [entry('sv', 'g', 'sv'), entry('de', 'g', 'de'), entry('nb', 'g', 'nb')],
      ['nb'],
    );
    expect(group!.variants.map((v) => v.locale)).toEqual(['nb', 'de', 'sv']);
  });

  it('says which locales hold back a mixed group, and nothing when all are published', () => {
    const [mixed, live, drafts] = groupEntries(
      [
        entry('a-nb', 'a', 'nb', 'published'),
        entry('a-en', 'a', 'en', 'draft'),
        entry('a-sv', 'a', 'sv', 'scheduled'),
        entry('b-nb', 'b', 'nb', 'published'),
        entry('c-nb', 'c', 'nb', 'draft'),
        entry('c-en', 'c', 'en', 'draft'),
      ],
      ['nb', 'en', 'sv'],
    );
    expect(mixed).toMatchObject({
      mixed: true,
      notes: [
        { status: 'draft', locales: ['en'] },
        { status: 'scheduled', locales: ['sv'] },
      ],
    });
    expect(live).toMatchObject({ mixed: false, notes: [] });
    expect(drafts).toMatchObject({ mixed: false, notes: [{ status: 'draft', locales: [] }] });
  });

  it('dates the group by its most recent change', () => {
    const [group] = groupEntries(
      [
        entry('nb', 'g', 'nb', 'published', '2026-12-01T10:00:00.000Z'),
        entry('en', 'g', 'en', 'draft', '2026-12-05T10:00:00.000Z'),
      ],
      ['nb', 'en'],
    );
    expect(group!.updatedAt).toBe('2026-12-05T10:00:00.000Z');
  });
});
