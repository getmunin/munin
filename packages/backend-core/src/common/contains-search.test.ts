import { describe, expect, it } from 'vitest';
import { likePattern, snippetAround } from './contains-search.ts';

describe('likePattern', () => {
  it('wraps the query for a contains match', () => {
    expect(likePattern('retur')).toBe('%retur%');
  });

  it('escapes wildcards so they match literally', () => {
    expect(likePattern('50%_off\\')).toBe('%50\\%\\_off\\\\%');
  });
});

describe('snippetAround', () => {
  const text = `${'Innledning om butikken. '.repeat(10)}Varer kan returneres innen 30 dager. ${'Mer tekst etterpå. '.repeat(10)}`;

  it('centres the snippet on the match and marks cut ends', () => {
    const snippet = snippetAround(text, 'RETURNERES')!;
    expect(snippet).toContain('Varer kan returneres innen 30 dager.');
    expect(snippet.startsWith('… ')).toBe(true);
    expect(snippet.endsWith(' …')).toBe(true);
    expect(snippet.length).toBeLessThan(240);
  });

  it('does not cut a short text', () => {
    expect(snippetAround('Åpent fra ni til fire.', 'ni')).toBe('Åpent fra ni til fire.');
  });

  it('returns null when the query is not in the text', () => {
    expect(snippetAround('Ingen treff her.', 'retur')).toBeNull();
    expect(snippetAround('   ', 'retur')).toBeNull();
  });
});
