export type UsagePeriod = 'month' | '7d' | '30d';

export const USAGE_PERIODS: readonly UsagePeriod[] = ['month', '7d', '30d'];

export interface UsageBreakdownQuery<Tab extends string> {
  period: UsagePeriod;
  day: string | null;
  tab: Tab;
}

export function readUsageBreakdownQuery<Tab extends string>(
  params: { get(name: string): string | null } | null,
  defaults: { period: UsagePeriod; tabs: readonly Tab[] },
): UsageBreakdownQuery<Tab> {
  const rawPeriod = params?.get('period') ?? null;
  const period = (USAGE_PERIODS as readonly string[]).includes(rawPeriod ?? '')
    ? (rawPeriod as UsagePeriod)
    : defaults.period;
  const rawDay = params?.get('day') ?? null;
  const day = rawDay && /^\d{4}-\d{2}-\d{2}$/.test(rawDay) ? rawDay : null;
  const rawTab = params?.get('tab') ?? null;
  const tab = (defaults.tabs as readonly string[]).includes(rawTab ?? '')
    ? (rawTab as Tab)
    : defaults.tabs[0]!;
  return { period, day, tab };
}

export function usageBreakdownSearch<Tab extends string>(
  query: UsageBreakdownQuery<Tab>,
  defaults: { period: UsagePeriod; tabs: readonly Tab[] },
): string {
  const params = new URLSearchParams();
  if (query.period !== defaults.period) params.set('period', query.period);
  if (query.day) params.set('day', query.day);
  if (query.tab !== defaults.tabs[0]) params.set('tab', query.tab);
  const out = params.toString();
  return out ? `?${out}` : '';
}

export function usageApiQuery(period: UsagePeriod, day: string | null): string {
  const params = new URLSearchParams({ period });
  if (day) params.set('day', day);
  return params.toString();
}

export function axisScale(peak: number, ticks = 4): { max: number; step: number } {
  const raw = Number.isFinite(peak) && peak > 0 ? peak / ticks : 1;
  const magnitude = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = Math.max(1, [1, 2, 2.5, 5, 10].map((k) => k * magnitude).find((v) => v >= raw)!);
  const whole = Number.isInteger(step) ? step : Math.ceil(step);
  return { max: whole * ticks, step: whole };
}

export function stackTotals(series: Array<{ values: Array<number | null> }>, length: number): number[] {
  return Array.from({ length }, (_, i) =>
    series.reduce((sum, s) => sum + (s.values[i] ?? 0), 0),
  );
}

export function isWeekend(dayKey: string): boolean {
  const weekday = new Date(`${dayKey}T00:00:00.000Z`).getUTCDay();
  return weekday === 0 || weekday === 6;
}
