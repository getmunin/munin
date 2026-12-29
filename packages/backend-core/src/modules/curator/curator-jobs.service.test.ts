import { describe, expect, it } from 'vitest';
import { providerRetryDelayMs } from './curator-jobs.service.ts';

describe('providerRetryDelayMs', () => {
  it('starts at two minutes, doubles, and stops growing at thirty', () => {
    const minutes = [1, 2, 3, 4, 5, 12].map((n) => providerRetryDelayMs(n, () => 0) / 60_000);
    expect(minutes).toEqual([2, 4, 8, 16, 30, 30]);
  });

  it('jitters up to twice the base delay', () => {
    expect(providerRetryDelayMs(1, () => 1)).toBe(4 * 60_000);
  });
});
