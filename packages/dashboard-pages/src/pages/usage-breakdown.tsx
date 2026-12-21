'use client';

import { Suspense, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useSearchParams } from 'next/navigation';
import { useFormatter, useTranslations } from 'next-intl';
import { ArrowLeft, X } from 'lucide-react';
import { cn } from '@getmunin/ui';
import { api } from '../api';
import { Link, usePathname, useRouter } from '../i18n-navigation';
import { LoadFailed } from '../components/load-failed';
import { Skeleton } from '../components/skeleton';
import { Figure } from '../components/figure';
import {
  UsageChartLegend,
  UsageDailyChart,
  type UsageChartSeries,
} from '../components/usage/usage-daily-chart';
import { useLoadGate } from '../lib/use-load-gate';
import { useSettingsLoadFailedProps } from '../lib/use-load-failed-props';
import { useUsageFormat, type UsageFormat } from '../lib/use-usage-format';
import {
  USAGE_PERIODS,
  readUsageBreakdownQuery,
  usageApiQuery,
  usageBreakdownSearch,
  type UsageBreakdownQuery,
  type UsagePeriod,
} from '../lib/usage-breakdown';
import {
  SettingsColumn,
  SettingsEmptyRow,
  SettingsPageHeader,
  SettingsRows,
  SettingsSection,
  SettingsTable,
  SettingsTableCell,
  SettingsTableRow,
  type SettingsTableColumn,
} from '../components/settings/scaffold';

interface UsageRange {
  period: UsagePeriod;
  days: string[];
  day: string | null;
}

type AiTokenSource = 'conversations' | 'background' | 'journeys' | 'import' | 'unattributed';

interface AiTokensBreakdown {
  range: UsageRange;
  total: number;
  previousTotal: number;
  daily: Array<{ key: AiTokenSource; values: number[] }>;
  rows: Array<{
    key: string;
    kind: 'conversation_replies' | 'job' | 'unattributed';
    source: AiTokenSource;
    jobUri: string | null;
    runs: number | null;
    tokens: number;
  }>;
}

interface CallRow {
  key: string;
  label: string;
  description: string | null;
  calls: number;
  errors: number;
}

interface CallsBreakdown {
  range: UsageRange;
  mcpTotal: number;
  apiTotal: number;
  previousTotal: number;
  errorRate: number | null;
  daily: Array<{ key: 'mcp' | 'api'; values: number[] }>;
  tools: CallRow[];
  endpoints: CallRow[];
  agents: CallRow[];
}

interface LatencyRow {
  key: string;
  label: string;
  description: string | null;
  calls: number;
  p50: number;
  p95: number;
  max: number;
}

interface LatencyBreakdown {
  range: UsageRange;
  avg: number | null;
  p50: number | null;
  p95: number | null;
  previousAvg: number | null;
  daily: Array<{ key: 'p50' | 'p95'; values: Array<number | null> }>;
  tools: LatencyRow[];
  agents: LatencyRow[];
}

const INK = { fill: 'fill-ink dark:fill-foreground', stroke: 'stroke-ink dark:stroke-foreground', bar: 'bg-ink dark:bg-foreground' };
const VERDIGRIS = {
  fill: 'fill-verdigris dark:fill-verdigris-soft',
  stroke: 'stroke-verdigris dark:stroke-verdigris-soft',
  bar: 'bg-verdigris dark:bg-verdigris-soft',
};

const SOURCE_STYLE: Record<AiTokenSource, { fill: string; stroke: string; bar: string }> = {
  conversations: INK,
  background: VERDIGRIS,
  journeys: { fill: 'fill-warning', stroke: 'stroke-warning', bar: 'bg-warning' },
  import: { fill: 'fill-ink/40 dark:fill-white/45', stroke: 'stroke-ink/40', bar: 'bg-ink/40 dark:bg-white/45' },
  unattributed: { fill: 'fill-ink/15 dark:fill-white/20', stroke: 'stroke-ink/15', bar: 'bg-ink/15 dark:bg-white/20' },
};

const CALL_STYLE = { mcp: INK, api: VERDIGRIS };

const LATENCY_STYLE = { p50: INK, p95: VERDIGRIS };

const AI_TOKEN_TABS = ['sources'] as const;
const CALL_TABS = ['tools', 'endpoints', 'agents'] as const;
const LATENCY_TABS = ['tools', 'agents'] as const;

type BreakdownDefaults<Tab extends string> = { period: UsagePeriod; tabs: readonly Tab[] };

function useBreakdown<T, Tab extends string>(endpoint: string, defaults: BreakdownDefaults<Tab>) {
  const params = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const query = readUsageBreakdownQuery(params, defaults);
  const [data, setData] = useState<T | null>(null);

  const setQuery = useCallback(
    (next: Partial<UsageBreakdownQuery<Tab>>) => {
      const merged = { ...query, ...next };
      router.replace(`${pathname}${usageBreakdownSearch(merged, defaults)}`, { scroll: false });
    },
    [query, router, pathname, defaults],
  );

  const load = useCallback(async () => {
    setData(await api<T>(`${endpoint}?${usageApiQuery(query.period, query.day)}`));
  }, [endpoint, query.period, query.day]);

  const gate = useLoadGate(load);
  const { tryLoad } = gate;
  useEffect(() => {
    void tryLoad();
  }, [tryLoad, query.period, query.day]);

  return { query, setQuery, data, ...gate };
}

function BreakdownFrame({
  crumb,
  title,
  description,
  period,
  onPeriod,
  loadError,
  hasLoadedOnce,
  retry,
  retrying,
  entity,
  children,
}: {
  crumb: string;
  title: ReactNode;
  description: string;
  period: UsagePeriod;
  onPeriod: (period: UsagePeriod) => void;
  loadError: Parameters<ReturnType<typeof useSettingsLoadFailedProps>>[1] | null;
  hasLoadedOnce: boolean;
  retry: () => Promise<void>;
  retrying: boolean;
  entity: string;
  children: ReactNode;
}) {
  const t = useTranslations('dashboard.usage.breakdown');
  const buildLoadFailedProps = useSettingsLoadFailedProps();

  if (loadError && !hasLoadedOnce) {
    return <LoadFailed {...buildLoadFailedProps(entity, loadError, () => void retry(), retrying)} />;
  }

  return (
    <SettingsColumn full>
      <SettingsPageHeader
        eyebrow={
          <span className="inline-flex items-center gap-2">
            <Link
              href="/dashboard/settings/usage"
              className="group/back inline-flex items-center gap-2.5 text-ink-soft transition-colors duration-fast ease-munin hover:text-cobalt dark:text-foreground/80 dark:hover:text-cobalt-soft"
            >
              <ArrowLeft
                aria-hidden
                className="relative -top-px size-[15px] transition-transform duration-base ease-munin group-hover/back:-translate-x-0.5"
              />
              <span>{t('back')}</span>
            </Link>
            <span aria-hidden>·</span>
            <span>{crumb}</span>
          </span>
        }
        title={title}
        description={description}
        actions={
          <PillGroup
            label={t('periodLabel')}
            value={period}
            onChange={onPeriod}
            options={USAGE_PERIODS.map((p) => ({ value: p, label: t(`periods.${p}`) }))}
          />
        }
      />
      {hasLoadedOnce ? children : <BreakdownSkeleton />}
    </SettingsColumn>
  );
}

function PillGroup<T extends string>({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: T;
  onChange: (next: T) => void;
  options: Array<{ value: T; label: string }>;
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1.5">
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={selected}
            onClick={() => onChange(option.value)}
            className={cn(
              'inline-flex h-8 shrink-0 items-center whitespace-nowrap rounded-full px-3.5 text-[14.5px] font-medium outline-none transition-colors duration-fast ease-munin focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
              selected
                ? 'bg-ink text-paper dark:bg-foreground dark:text-background'
                : 'bg-paper-deep text-ink-soft hover:bg-ink/[0.08] hover:text-ink dark:bg-secondary dark:text-foreground/75 dark:hover:bg-white/[0.1] dark:hover:text-foreground',
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

function StatStrip({
  stats,
}: {
  stats: Array<{ label: string; value: string; note?: ReactNode; text?: boolean }>;
}) {
  return (
    <dl
      className={cn(
        'grid grid-cols-1 overflow-hidden rounded-card bg-paper-deep sm:grid-cols-2 dark:bg-secondary',
        stats.length === 3 ? 'lg:grid-cols-3' : 'lg:grid-cols-4',
      )}
    >
      {stats.map((stat) => (
        <div
          key={stat.label}
          className="flex flex-col gap-1 border-t border-rule-soft px-6 py-5 first:border-t-0 sm:[&:nth-child(2)]:border-t-0 lg:border-l lg:border-t-0 lg:first:border-l-0 dark:border-rule-on-dark"
        >
          <dt className="text-[13px] text-ink-mute">{stat.label}</dt>
          <dd
            className={cn(
              'text-[26px] font-medium leading-tight tracking-[-0.01em] text-ink dark:text-foreground',
              !stat.text && 'font-mono tabular-nums',
            )}
          >
            <Figure value={stat.value} />
          </dd>
          {stat.note ? <dd className="text-[13px] text-ink-mute">{stat.note}</dd> : null}
        </div>
      ))}
    </dl>
  );
}

function BreakdownSkeleton() {
  const tCommon = useTranslations('common');
  return (
    <div role="status" aria-busy="true" className="space-y-14">
      <span className="sr-only">{tCommon('loading')}</span>
      <Skeleton className="h-28 w-full rounded-card" />
      <div>
        <Skeleton className="h-7 w-40" />
        <Skeleton className="mt-4 h-60 w-full" />
      </div>
      <div>
        <Skeleton className="h-7 w-40" />
        <div className="mt-4 space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-9 w-full" />
          ))}
        </div>
      </div>
    </div>
  );
}

function ChartSection({
  series,
  days,
  mode,
  day,
  onDay,
  formatValue,
  formatAxis,
  label,
}: {
  series: UsageChartSeries[];
  days: string[];
  mode: 'stack' | 'line';
  day: string | null;
  onDay: (day: string | null) => void;
  formatValue: (n: number) => string;
  formatAxis: (n: number) => string;
  label: string;
}) {
  const t = useTranslations('dashboard.usage.breakdown');
  const dayLabel = useDayLabel();
  return (
    <SettingsSection title={t('chartTitle')} action={<UsageChartLegend series={series} />}>
      <UsageDailyChart
        days={days}
        series={series}
        mode={mode}
        selectedDay={day}
        onSelectDay={onDay}
        formatValue={formatValue}
        formatAxis={formatAxis}
        label={label}
      />
      <p className="mt-2 text-[13px] text-ink-mute">
        {day ? t('chartHintSelected', { date: dayLabel(day) }) : t('chartHint')}
      </p>
    </SettingsSection>
  );
}

function TableSection<Tab extends string>({
  tab,
  tabs,
  onTab,
  day,
  onClearDay,
  children,
}: {
  tab?: Tab;
  tabs?: Array<{ value: Tab; label: string }>;
  onTab?: (tab: Tab) => void;
  day: string | null;
  onClearDay: () => void;
  children: ReactNode;
}) {
  const t = useTranslations('dashboard.usage.breakdown');
  const dayLabel = useDayLabel();
  return (
    <SettingsSection
      title={t('tableTitle')}
      meta={
        day ? (
          <button
            type="button"
            onClick={onClearDay}
            aria-label={t('clearDay')}
            className="inline-flex items-center gap-1.5 rounded-full bg-ink px-3 py-0.5 text-[13px] font-medium text-paper outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 dark:bg-foreground dark:text-background"
          >
            {dayLabel(day)}
            <X aria-hidden className="size-3.5" strokeWidth={2.25} />
          </button>
        ) : (
          t('tableScopePeriod')
        )
      }
      action={
        tabs && tab && onTab ? (
          <PillGroup label={t('tabsLabel')} value={tab} onChange={onTab} options={tabs} />
        ) : undefined
      }
    >
      {children}
    </SettingsSection>
  );
}

function ShareCell({ value, total, barClass }: { value: number; total: number; barClass: string }) {
  const fmt = useUsageFormat();
  const share = total > 0 ? value / total : 0;
  return (
    <SettingsTableCell align="right">
      <div className="flex items-center justify-end gap-3">
        <div className="hidden h-1.5 w-24 overflow-hidden rounded-full bg-paper-deep sm:block dark:bg-secondary">
          <div className={cn('h-full rounded-full', barClass)} style={{ width: `${(share * 100).toFixed(1)}%` }} />
        </div>
        <span className="w-12 font-mono text-[13px] tabular-nums text-ink-soft dark:text-foreground/80">
          <Figure value={fmt.percent(share * 100)} />
        </span>
      </div>
    </SettingsTableCell>
  );
}

function NumberCell({ children }: { children: ReactNode }) {
  return (
    <SettingsTableCell align="right" className="font-mono text-[14.5px] font-medium tabular-nums">
      {children}
    </SettingsTableCell>
  );
}

function NameCell({ name, description, mono }: { name: string; description?: string | null; mono?: boolean }) {
  return (
    <SettingsTableCell>
      <div
        className={cn(
          'break-words text-ink dark:text-foreground',
          mono ? 'font-mono text-[13.5px]' : 'text-base font-medium',
        )}
      >
        {name}
      </div>
      {description ? <div className="mt-0.5 text-[13px] text-ink-mute">{description}</div> : null}
    </SettingsTableCell>
  );
}

function EmptyTable() {
  const t = useTranslations('dashboard.usage.breakdown');
  return (
    <SettingsRows>
      <SettingsEmptyRow>{t('empty')}</SettingsEmptyRow>
    </SettingsRows>
  );
}

function useDayLabel(): (day: string) => string {
  const format = useFormatter();
  return useCallback(
    (day: string) =>
      format.dateTime(new Date(`${day}T12:00:00.000Z`), { day: 'numeric', month: 'long', timeZone: 'UTC' }),
    [format],
  );
}

function useCompactCount(): (n: number) => string {
  const format = useFormatter();
  return useCallback((n: number) => format.number(n, { notation: 'compact', maximumFractionDigits: 1 }), [format]);
}

function useDeltaNote(): (current: number | null, previous: number | null, fmt: UsageFormat, mode: 'count' | 'latency') => string {
  const t = useTranslations('dashboard.usage.breakdown');
  return useCallback(
    (current, previous, fmt, mode) => {
      if (current === null || previous === null || previous === 0) return t('noPrevious');
      if (mode === 'latency') {
        const diff = current - previous;
        const sign = diff > 0 ? '+' : diff < 0 ? '−' : '±';
        return t('vsPrevious', { delta: `${sign}${fmt.latency(Math.abs(diff))}` });
      }
      const pct = Math.round(((current - previous) / previous) * 100);
      const sign = pct > 0 ? '+' : pct < 0 ? '−' : '±';
      return t('vsPrevious', { delta: `${sign}${fmt.percent(Math.abs(pct))}` });
    },
    [t],
  );
}

function AiTokensView() {
  const t = useTranslations('dashboard.usage.breakdown');
  const ta = useTranslations('dashboard.usage.breakdown.aiTokens');
  const fmt = useUsageFormat();
  const compact = useCompactCount();
  const deltaNote = useDeltaNote();
  const dayLabel = useDayLabel();
  const defaults = useMemo(() => ({ period: 'month' as const, tabs: AI_TOKEN_TABS }), []);
  const b = useBreakdown<AiTokensBreakdown, (typeof AI_TOKEN_TABS)[number]>('/v1/usage/ai-tokens', defaults);
  const data = b.data;

  const series: UsageChartSeries[] = (data?.daily ?? []).map((s) => ({
    key: s.key,
    label: t(`aiTokens.sources.${s.key}`),
    values: s.values,
    fillClass: SOURCE_STYLE[s.key].fill,
    strokeClass: SOURCE_STYLE[s.key].stroke,
  }));

  const stats = useMemo(() => {
    if (!data) return [];
    const totals = data.range.days.map((_, i) => data.daily.reduce((sum, s) => sum + (s.values[i] ?? 0), 0));
    const peak = Math.max(0, ...totals);
    const peakDay = peak > 0 ? data.range.days[totals.indexOf(peak)]! : null;
    const unattributed = data.daily.find((s) => s.key === 'unattributed')?.values.reduce((a, v) => a + v, 0) ?? 0;
    return [
      { label: ta('statTotal'), value: fmt.count(data.total), note: deltaNote(data.total, data.previousTotal, fmt, 'count') },
      {
        label: ta('statPerDay'),
        value: fmt.count(Math.round(data.total / Math.max(data.range.days.length, 1))),
        note: ta('statPerDayNote', { days: data.range.days.length }),
      },
      {
        label: ta('statPeak'),
        value: peakDay ? dayLabel(peakDay) : '—',
        text: peakDay !== null,
        note: peakDay ? ta('statPeakNote', { value: fmt.count(peak) }) : undefined,
      },
      {
        label: ta('statUnattributed'),
        value: data.total > 0 ? fmt.percent((unattributed / data.total) * 100) : '—',
        note: ta('statUnattributedNote'),
      },
    ];
  }, [data, fmt, ta, deltaNote, dayLabel]);

  const rowsTotal = data?.rows.reduce((sum, r) => sum + r.tokens, 0) ?? 0;
  const columns: SettingsTableColumn[] = [
    { key: 'source', label: ta('colSource') },
    { key: 'runs', label: ta('colRuns'), align: 'right' },
    { key: 'tokens', label: ta('colTokens'), align: 'right' },
    { key: 'perRun', label: ta('colPerRun'), align: 'right' },
    { key: 'share', label: t('colShare'), align: 'right' },
  ];

  return (
    <BreakdownFrame
      crumb={ta('crumb')}
      title={ta.rich('title', { em: (chunks) => <em>{chunks}</em> })}
      description={ta('description')}
      period={b.query.period}
      onPeriod={(period) => b.setQuery({ period, day: null })}
      loadError={b.loadError}
      hasLoadedOnce={b.hasLoadedOnce}
      retry={b.retry}
      retrying={b.retrying}
      entity="usage-ai-tokens"
    >
      {data ? (
        <>
          <StatStrip stats={stats} />
          <ChartSection
            series={series}
            days={data.range.days}
            mode="stack"
            day={b.query.day}
            onDay={(day) => b.setQuery({ day })}
            formatValue={fmt.count}
            formatAxis={compact}
            label={ta('chartLabel')}
          />
          <TableSection day={b.query.day} onClearDay={() => b.setQuery({ day: null })}>
            {data.rows.length === 0 ? (
              <EmptyTable />
            ) : (
              <SettingsTable columns={columns}>
                {data.rows.map((row) => (
                  <SettingsTableRow key={row.key}>
                    {row.kind === 'job' ? (
                      <NameCell name={row.jobUri ?? row.key} description={t(`aiTokens.sources.${row.source}`)} mono />
                    ) : row.kind === 'conversation_replies' ? (
                      <NameCell name={ta('repliesLabel')} description={ta('repliesDescription')} />
                    ) : (
                      <NameCell name={ta('unattributedLabel')} description={ta('unattributedDescription')} />
                    )}
                    <NumberCell>{row.runs == null ? '—' : fmt.count(row.runs)}</NumberCell>
                    <NumberCell>{fmt.count(row.tokens)}</NumberCell>
                    <NumberCell>{row.runs ? fmt.count(Math.round(row.tokens / row.runs)) : '—'}</NumberCell>
                    <ShareCell value={row.tokens} total={rowsTotal} barClass={SOURCE_STYLE[row.source].bar} />
                  </SettingsTableRow>
                ))}
              </SettingsTable>
            )}
          </TableSection>
        </>
      ) : null}
    </BreakdownFrame>
  );
}

function CallsView() {
  const t = useTranslations('dashboard.usage.breakdown');
  const tc = useTranslations('dashboard.usage.breakdown.calls');
  const tAgent = useTranslations('dashboard.usage.byAgent');
  const fmt = useUsageFormat();
  const compact = useCompactCount();
  const deltaNote = useDeltaNote();
  const defaults = useMemo(() => ({ period: 'month' as const, tabs: CALL_TABS }), []);
  const b = useBreakdown<CallsBreakdown, (typeof CALL_TABS)[number]>('/v1/usage/calls', defaults);
  const data = b.data;
  const actorLabel = (value: string) =>
    tAgent.has(`actorType.${value}`) ? tAgent(`actorType.${value}` as never) : value;

  const series: UsageChartSeries[] = (data?.daily ?? []).map((s) => ({
    key: s.key,
    label: tc(`series.${s.key}`),
    values: s.values,
    fillClass: CALL_STYLE[s.key].fill,
    strokeClass: CALL_STYLE[s.key].stroke,
  }));

  const rows = data ? data[b.query.tab] : [];
  const rowsTotal = rows.reduce((sum, r) => sum + r.calls, 0);
  const nameLabel =
    b.query.tab === 'tools' ? tc('colTool') : b.query.tab === 'endpoints' ? tc('colEndpoint') : tc('colAgent');
  const columns: SettingsTableColumn[] = [
    { key: 'name', label: nameLabel },
    { key: 'calls', label: tc('colCalls'), align: 'right' },
    { key: 'errors', label: tc('colErrors'), align: 'right' },
    { key: 'share', label: t('colShare'), align: 'right' },
  ];

  return (
    <BreakdownFrame
      crumb={tc('crumb')}
      title={tc.rich('title', { em: (chunks) => <em>{chunks}</em> })}
      description={tc('description')}
      period={b.query.period}
      onPeriod={(period) => b.setQuery({ period, day: null })}
      loadError={b.loadError}
      hasLoadedOnce={b.hasLoadedOnce}
      retry={b.retry}
      retrying={b.retrying}
      entity="usage-calls"
    >
      {data ? (
        <>
          <StatStrip
            stats={[
              {
                label: tc('statTotal'),
                value: fmt.count(data.mcpTotal + data.apiTotal),
                note: deltaNote(data.mcpTotal + data.apiTotal, data.previousTotal, fmt, 'count'),
              },
              { label: tc('statMcp'), value: fmt.count(data.mcpTotal) },
              { label: tc('statApi'), value: fmt.count(data.apiTotal) },
              {
                label: tc('statErrorRate'),
                value: data.errorRate == null ? '—' : fmt.percent(data.errorRate * 100),
                note: tc('statErrorRateNote'),
              },
            ]}
          />
          <ChartSection
            series={series}
            days={data.range.days}
            mode="stack"
            day={b.query.day}
            onDay={(day) => b.setQuery({ day })}
            formatValue={fmt.count}
            formatAxis={compact}
            label={tc('chartLabel')}
          />
          <TableSection
            tab={b.query.tab}
            tabs={CALL_TABS.map((value) => ({ value, label: tc(`tabs.${value}`) }))}
            onTab={(tab) => b.setQuery({ tab })}
            day={b.query.day}
            onClearDay={() => b.setQuery({ day: null })}
          >
            {rows.length === 0 ? (
              <EmptyTable />
            ) : (
              <SettingsTable columns={columns}>
                {rows.map((row) => (
                  <SettingsTableRow key={row.key}>
                    <NameCell
                      name={b.query.tab === 'agents' ? actorLabel(row.label) : row.label}
                      description={row.description ? actorLabel(row.description) : null}
                      mono={b.query.tab !== 'agents'}
                    />
                    <NumberCell>{fmt.count(row.calls)}</NumberCell>
                    <NumberCell>
                      <span className={row.errors > 0 ? 'text-destructive' : 'text-ink-mute'}>
                        {fmt.count(row.errors)}
                      </span>
                    </NumberCell>
                    <ShareCell value={row.calls} total={rowsTotal} barClass="bg-ink/60 dark:bg-foreground/60" />
                  </SettingsTableRow>
                ))}
              </SettingsTable>
            )}
          </TableSection>
        </>
      ) : null}
    </BreakdownFrame>
  );
}

function LatencyView() {
  const tl = useTranslations('dashboard.usage.breakdown.latency');
  const tAgent = useTranslations('dashboard.usage.byAgent');
  const fmt = useUsageFormat();
  const deltaNote = useDeltaNote();
  const defaults = useMemo(() => ({ period: '7d' as const, tabs: LATENCY_TABS }), []);
  const b = useBreakdown<LatencyBreakdown, (typeof LATENCY_TABS)[number]>('/v1/usage/latency', defaults);
  const data = b.data;
  const actorLabel = (value: string) =>
    tAgent.has(`actorType.${value}`) ? tAgent(`actorType.${value}` as never) : value;
  const latency = (ms: number | null) => (ms == null ? '—' : fmt.latency(ms));

  const series: UsageChartSeries[] = (data?.daily ?? []).map((s) => ({
    key: s.key,
    label: tl(`series.${s.key}`),
    values: s.values,
    fillClass: LATENCY_STYLE[s.key].fill,
    strokeClass: LATENCY_STYLE[s.key].stroke,
  }));

  const rows = data ? data[b.query.tab] : [];
  const columns: SettingsTableColumn[] = [
    { key: 'name', label: b.query.tab === 'tools' ? tl('colTool') : tl('colAgent') },
    { key: 'calls', label: tl('colCalls'), align: 'right' },
    { key: 'p50', label: tl('colP50'), align: 'right' },
    { key: 'p95', label: tl('colP95'), align: 'right' },
    { key: 'max', label: tl('colMax'), align: 'right' },
  ];

  return (
    <BreakdownFrame
      crumb={tl('crumb')}
      title={tl.rich('title', { em: (chunks) => <em>{chunks}</em> })}
      description={tl('description')}
      period={b.query.period}
      onPeriod={(period) => b.setQuery({ period, day: null })}
      loadError={b.loadError}
      hasLoadedOnce={b.hasLoadedOnce}
      retry={b.retry}
      retrying={b.retrying}
      entity="usage-latency"
    >
      {data ? (
        <>
          <StatStrip
            stats={[
              { label: tl('statAvg'), value: latency(data.avg), note: deltaNote(data.avg, data.previousAvg, fmt, 'latency') },
              { label: tl('statP50'), value: latency(data.p50), note: tl('statP50Note') },
              { label: tl('statP95'), value: latency(data.p95), note: tl('statP95Note') },
            ]}
          />
          <ChartSection
            series={series}
            days={data.range.days}
            mode="line"
            day={b.query.day}
            onDay={(day) => b.setQuery({ day })}
            formatValue={fmt.latency}
            formatAxis={fmt.latency}
            label={tl('chartLabel')}
          />
          <TableSection
            tab={b.query.tab}
            tabs={LATENCY_TABS.map((value) => ({ value, label: tl(`tabs.${value}`) }))}
            onTab={(tab) => b.setQuery({ tab })}
            day={b.query.day}
            onClearDay={() => b.setQuery({ day: null })}
          >
            {rows.length === 0 ? (
              <EmptyTable />
            ) : (
              <SettingsTable columns={columns}>
                {rows.map((row) => (
                  <SettingsTableRow key={row.key}>
                    <NameCell
                      name={b.query.tab === 'agents' ? actorLabel(row.label) : row.label}
                      description={row.description ? actorLabel(row.description) : null}
                      mono={b.query.tab === 'tools'}
                    />
                    <NumberCell>{fmt.count(row.calls)}</NumberCell>
                    <NumberCell><Figure value={latency(row.p50)} /></NumberCell>
                    <NumberCell><Figure value={latency(row.p95)} /></NumberCell>
                    <NumberCell><Figure value={latency(row.max)} /></NumberCell>
                  </SettingsTableRow>
                ))}
              </SettingsTable>
            )}
          </TableSection>
        </>
      ) : null}
    </BreakdownFrame>
  );
}

export function UsageAiTokensPage() {
  return (
    <Suspense fallback={null}>
      <AiTokensView />
    </Suspense>
  );
}

export function UsageCallsPage() {
  return (
    <Suspense fallback={null}>
      <CallsView />
    </Suspense>
  );
}

export function UsageLatencyPage() {
  return (
    <Suspense fallback={null}>
      <LatencyView />
    </Suspense>
  );
}
