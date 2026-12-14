import { describe, expect, it } from 'vitest';
import {
  axisScale,
  isWeekend,
  readUsageBreakdownQuery,
  stackTotals,
  usageApiQuery,
  usageBreakdownSearch,
} from './usage-breakdown';

const defaults = { period: 'month' as const, tabs: ['tools', 'agents'] as const };

describe('readUsageBreakdownQuery', () => {
  it('falls back to the defaults when the URL carries nothing usable', () => {
    const params = new URLSearchParams('period=year&day=yesterday&tab=secret');
    expect(readUsageBreakdownQuery(params, defaults)).toEqual({
      period: 'month',
      day: null,
      tab: 'tools',
    });
    expect(readUsageBreakdownQuery(null, defaults).tab).toBe('tools');
  });

  it('reads a valid period, day and tab', () => {
    const params = new URLSearchParams('period=7d&day=2026-12-10&tab=agents');
    expect(readUsageBreakdownQuery(params, defaults)).toEqual({
      period: '7d',
      day: '2026-12-10',
      tab: 'agents',
    });
  });
});

describe('usageBreakdownSearch', () => {
  it('leaves defaults out so the plain page URL stays clean', () => {
    expect(usageBreakdownSearch({ period: 'month', day: null, tab: 'tools' }, defaults)).toBe('');
  });

  it('round-trips through readUsageBreakdownQuery', () => {
    const query = { period: '30d' as const, day: '2026-12-01', tab: 'agents' as const };
    const search = usageBreakdownSearch(query, defaults);
    expect(readUsageBreakdownQuery(new URLSearchParams(search), defaults)).toEqual(query);
  });
});

describe('usageApiQuery', () => {
  it('always sends the period and only sends a day when one is picked', () => {
    expect(usageApiQuery('7d', null)).toBe('period=7d');
    expect(usageApiQuery('month', '2026-12-13')).toBe('period=month&day=2026-12-13');
  });
});

describe('axisScale', () => {
  it('picks a whole-number tick step so every axis label is a round value', () => {
    expect(axisScale(508_500)).toEqual({ max: 800_000, step: 200_000 });
    expect(axisScale(21)).toEqual({ max: 40, step: 10 });
    expect(axisScale(3)).toEqual({ max: 4, step: 1 });
    expect(axisScale(0)).toEqual({ max: 4, step: 1 });
  });
});

describe('stackTotals', () => {
  it('sums each day across series and treats gaps as zero', () => {
    expect(stackTotals([{ values: [1, null, 3] }, { values: [2, 5, null] }], 3)).toEqual([3, 5, 3]);
  });
});

describe('isWeekend', () => {
  it('reads the weekday in UTC', () => {
    expect(isWeekend('2026-12-12')).toBe(true);
    expect(isWeekend('2026-12-14')).toBe(false);
  });
});
