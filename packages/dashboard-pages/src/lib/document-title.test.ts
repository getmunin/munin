import { describe, expect, it } from 'vitest';
import { documentTitle } from './document-title';

describe('documentTitle', () => {
  it('names the page first and the product last, so tabs stay tellable apart', () => {
    expect(documentTitle(['API-nøkler', 'Innstillinger', 'Acme'], 'Munin')).toBe('API-nøkler · Innstillinger · Acme · Munin');
  });

  it('skips missing parts and never repeats the product when the org has no name of its own', () => {
    expect(documentTitle([null, 'Samtaler', 'Munin'], 'Munin')).toBe('Samtaler · Munin');
    expect(documentTitle([undefined, '  '], 'Munin')).toBe('Munin');
  });
});
