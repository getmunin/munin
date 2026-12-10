import { describe, expect, it } from 'vitest';
import { diffEntryData, sameValue, valueText } from './cms-version-diff';

describe('diffEntryData', () => {
  const order = ['title', 'summary', 'body'];

  it('lists only the fields that changed, in schema order', () => {
    const changes = diffEntryData(
      { title: 'Hei', summary: 'Kort', body: 'Tekst' },
      { title: 'Hei verden', summary: 'Kort', body: 'Tekst' },
      order,
    );
    expect(changes).toEqual([
      { name: 'title', kind: 'changed', before: 'Hei', after: 'Hei verden' },
    ]);
  });

  it('marks fields that were filled in or cleared', () => {
    const changes = diffEntryData({ title: 'Hei', summary: 'Kort' }, { title: 'Hei', body: 'Ny' }, order);
    expect(changes.map((c) => [c.name, c.kind])).toEqual([
      ['summary', 'removed'],
      ['body', 'added'],
    ]);
  });

  it('treats the first version as everything added', () => {
    const changes = diffEntryData(null, { title: 'Hei', body: '' }, order);
    expect(changes.map((c) => [c.name, c.kind])).toEqual([['title', 'added']]);
  });

  it('reports fields that are not in the schema after the known ones', () => {
    const changes = diffEntryData({ legacy: 1 }, { title: 'Hei', legacy: 2 }, order);
    expect(changes.map((c) => c.name)).toEqual(['title', 'legacy']);
  });
});

describe('sameValue', () => {
  it('ignores key order inside objects', () => {
    expect(sameValue({ id: 'a', alt: 'x' }, { alt: 'x', id: 'a' })).toBe(true);
  });

  it('treats null, empty strings and empty lists as the same blank value', () => {
    expect(sameValue(null, '')).toBe(true);
    expect(sameValue([], undefined)).toBe(true);
    expect(sameValue(0, null)).toBe(false);
  });
});

describe('valueText', () => {
  it('renders scalars plainly and objects as stable JSON', () => {
    expect(valueText('Hei')).toBe('Hei');
    expect(valueText(4)).toBe('4');
    expect(valueText(false)).toBe('false');
    expect(valueText({ b: 1, a: 2 })).toBe('{\n  "a": 2,\n  "b": 1\n}');
    expect(valueText(null)).toBe('');
  });
});
