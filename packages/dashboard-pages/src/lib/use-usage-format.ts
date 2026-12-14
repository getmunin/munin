'use client';

import { useMemo } from 'react';
import { useFormatter } from 'next-intl';

export interface UsageFormat {
  count: (n: number) => string;
  latency: (ms: number) => string;
  percent: (n: number) => string;
}

export function useUsageFormat(): UsageFormat {
  const format = useFormatter();
  return useMemo(
    () => ({
      count: (n) => format.number(n),
      latency: (ms) =>
        ms >= 1000
          ? format.number(ms / 1000, { style: 'unit', unit: 'second', unitDisplay: 'short', maximumFractionDigits: 1 })
          : format.number(Math.round(ms), { style: 'unit', unit: 'millisecond', unitDisplay: 'short' }),
      percent: (n) => format.number(n / 100, { style: 'percent', maximumFractionDigits: 0 }),
    }),
    [format],
  );
}
