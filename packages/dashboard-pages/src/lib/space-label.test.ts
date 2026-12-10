import { describe, expect, it } from 'vitest';
import { spaceLabel } from './space-label';

describe('spaceLabel', () => {
  it('turns a space slug into a readable name', () => {
    expect(spaceLabel('help-centre')).toBe('Help centre');
    expect(spaceLabel('agent_runtime')).toBe('Agent runtime');
  });
});
