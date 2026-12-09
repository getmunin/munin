import { describe, expect, it } from 'vitest';
import { mergeSearch } from './query-string';

describe('mergeSearch', () => {
  it('sets, replaces and drops parameters', () => {
    expect(mergeSearch('?space=a&q=x', { space: 'b', q: null })).toBe('?space=b');
    expect(mergeSearch('', { status: 'draft' })).toBe('?status=draft');
    expect(mergeSearch('?status=draft', { status: '' })).toBe('');
  });
});
