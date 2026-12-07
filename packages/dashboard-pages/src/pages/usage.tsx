'use client';

import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useFormatter, useTranslations } from 'next-intl';
import { api } from '../api';
import { useRealtime } from '../realtime';
import { LoadFailed } from '../components/load-failed';
import { Skeleton } from '../components/skeleton';
import { StatTile, StatTileGrid, StatTileSkeleton, type TrendTone } from '../components/stat-tile';
import { useLoadGate } from '../lib/use-load-gate';
import { Figure } from '../components/figure';
import { useSettingsLoadFailedProps } from '../lib/use-load-failed-props';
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

interface SummaryTile {
  current: number;
  previous: number;
  sparkline: number[];
}

interface UsageSummaryDto {
  mcpCalls: SummaryTile & { period: 'month' };
  apiCalls: SummaryTile & { period: 'month' };
  aiTokens: SummaryTile & { period: 'month' };
  conversations: SummaryTile & { period: 'month' };
  avgLatencyMs: SummaryTile & { period: '7d' };
}

interface AgentUsageDto {
  id: string;
  name: string;
  description: string | null;
  mcpCalls: number;
  avgLatencyMs: number | null;
}

interface UsageByAgentDto {
  rangeDays: number;
  agents: AgentUsageDto[];
}

export function UsagePage({ slot }: { slot?: ReactNode } = {}) {
  const t = useTranslations('dashboard.usage');
  const fmt = useUsageFormat();
  const [summary, setSummary] = useState<UsageSummaryDto | null>(null);
  const [byAgent, setByAgent] = useState<UsageByAgentDto | null>(null);

  const load = useCallback(async () => {
    const [s, a] = await Promise.all([
      api<UsageSummaryDto>('/v1/usage/summary'),
      api<UsageByAgentDto>('/v1/usage/by-agent'),
    ]);
    setSummary(s);
    setByAgent(a);
  }, []);

  const { loadError, hasLoadedOnce, retrying, tryLoad, retry } = useLoadGate(load);
  const buildLoadFailedProps = useSettingsLoadFailedProps();

  useEffect(() => {
    void tryLoad();
  }, [tryLoad]);

  useRealtime([{ channel: 'org' }], () => {
    void tryLoad();
  });

  if (loadError && !hasLoadedOnce) {
    return (
      <LoadFailed
        {...buildLoadFailedProps('usage', loadError, () => void retry(), retrying)}
      />
    );
  }

  return (
    <SettingsColumn full>
      <SettingsPageHeader
        eyebrow={t('eyebrow')}
        title={t.rich('title', { em: (chunks) => <em>{chunks}</em> })}
        description={t('subtitle')}
      />

      {slot}

      {!hasLoadedOnce ? (
        <UsageSkeleton />
      ) : (
        <>
          <SettingsSection title={t('tiles.sectionTitle')}>
            <StatTileGrid className="sm:[&>*:last-child]:col-span-2 lg:grid-cols-6 lg:[&>*]:col-span-2 lg:[&>*:nth-child(n+4)]:col-span-3">
              <Tile
                label={t('tiles.mcpCalls')}
                period={t('tiles.thisMonth')}
                tile={summary?.mcpCalls}
                format={fmt.count}
                mode="count"
              />
              <Tile
                label={t('tiles.apiCalls')}
                period={t('tiles.thisMonth')}
                tile={summary?.apiCalls}
                format={fmt.count}
                mode="count"
              />
              <Tile
                label={t('tiles.aiTokens')}
                period={t('tiles.thisMonth')}
                tile={summary?.aiTokens}
                format={fmt.count}
                mode="count"
              />
              <Tile
                label={t('tiles.conversations')}
                period={t('tiles.thisMonth')}
                tile={summary?.conversations}
                format={fmt.count}
                mode="count"
              />
              <Tile
                label={t('tiles.avgLatency')}
                period={t('tiles.sevenDay')}
                tile={summary?.avgLatencyMs}
                format={fmt.latency}
                mode="latency"
              />
            </StatTileGrid>
          </SettingsSection>

          <ByAgentSection data={byAgent} />
        </>
      )}
    </SettingsColumn>
  );
}

function UsageSkeleton() {
  const tCommon = useTranslations('common');
  return (
    <div role="status" aria-busy="true" className="space-y-14">
      <span className="sr-only">{tCommon('loading')}</span>
      <div>
        <Skeleton className="h-7 w-56" />
        <StatTileGrid className="mt-4">
          {Array.from({ length: 5 }).map((_, i) => (
            <StatTileSkeleton key={i} sparkline />
          ))}
        </StatTileGrid>
      </div>
      <div>
        <Skeleton className="h-7 w-40" />
        <div className="mt-4 divide-y divide-rule-soft border-y border-rule-soft dark:divide-rule-on-dark dark:border-rule-on-dark">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="flex items-center justify-between gap-6 py-3">
              <div className="space-y-1.5">
                <Skeleton className="h-3.5 w-40" />
                <Skeleton className="h-3 w-56" />
              </div>
              <Skeleton className="h-3.5 w-24" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function Tile({
  label,
  period,
  tile,
  format,
  mode,
}: {
  label: string;
  period: string;
  tile: SummaryTile | undefined;
  format: (value: number) => string;
  mode: 'count' | 'latency';
}) {
  const t = useTranslations('dashboard.usage.tiles');
  const fmt = useUsageFormat();
  const delta = useMemo(() => computeDelta(tile, mode, fmt), [tile, mode, fmt]);
  const better =
    delta.direction === 'up' ? mode === 'count' : delta.direction === 'down' ? mode === 'latency' : null;
  const tone: TrendTone = better === null ? 'neutral' : better ? 'good' : 'bad';
  const moved = delta.direction === 'up' || delta.direction === 'down';

  return (
    <StatTile
      label={label}
      meta={period}
      value={tile ? format(tile.current) : '—'}
      sparkline={{ values: tile?.sparkline ?? [], tone }}
      trend={
        tile && moved
          ? {
              direction: delta.direction === 'down' ? 'down' : 'up',
              tone,
              text: `${delta.direction === 'up' ? '+' : '−'}${delta.label}`,
            }
          : undefined
      }
      note={
        !tile
          ? undefined
          : moved
            ? t('vsPrevious')
            : delta.direction === 'new'
              ? t('deltaNew')
              : t('deltaFlat')
      }
    />
  );
}

function ByAgentSection({ data }: { data: UsageByAgentDto | null }) {
  const t = useTranslations('dashboard.usage.byAgent');
  const fmt = useUsageFormat();
  const actorLabel = (value: string) =>
    t.has(`actorType.${value}`) ? t(`actorType.${value}` as never) : value;
  const columns: SettingsTableColumn[] = [
    { key: 'agent', label: t('colAgent') },
    { key: 'mcpCalls', label: t('colMcpCalls'), align: 'right' },
    { key: 'latency', label: t('colLatency'), align: 'right' },
  ];
  return (
    <SettingsSection
      title={t('title')}
      description={t('description', { days: data?.rangeDays ?? 30 })}
    >
      {data && data.agents.length === 0 ? (
        <SettingsRows>
          <SettingsEmptyRow>{t('empty')}</SettingsEmptyRow>
        </SettingsRows>
      ) : (
        <SettingsTable columns={columns}>
          {data?.agents.map((agent) => (
            <SettingsTableRow key={agent.id}>
              <SettingsTableCell>
                <div className="text-base font-medium text-ink break-words dark:text-foreground">
                  {actorLabel(agent.name)}
                </div>
                {agent.description ? (
                  <div className="mt-0.5 text-[13px] text-ink-mute">{actorLabel(agent.description)}</div>
                ) : null}
              </SettingsTableCell>
              <SettingsTableCell
                align="right"
                className="font-mono text-[14.5px] font-medium tabular-nums"
              >
                {fmt.count(agent.mcpCalls)}
              </SettingsTableCell>
              <SettingsTableCell align="right" className="font-mono text-[14.5px] font-medium tabular-nums">
                <Figure value={agent.avgLatencyMs == null ? '—' : fmt.latency(agent.avgLatencyMs)} />
              </SettingsTableCell>
            </SettingsTableRow>
          ))}
        </SettingsTable>
      )}
    </SettingsSection>
  );
}

function computeDelta(
  tile: SummaryTile | undefined,
  mode: 'count' | 'latency',
  fmt: UsageFormat,
): { direction: 'up' | 'down' | 'flat' | 'new'; label: string } {
  if (!tile) return { direction: 'flat', label: '' };
  const { current, previous } = tile;
  if (mode === 'latency') {
    if (previous === 0 || current === previous) return { direction: 'flat', label: '' };
    const diffMs = current - previous;
    return {
      direction: diffMs > 0 ? 'up' : 'down',
      label: fmt.latency(Math.abs(diffMs)),
    };
  }
  if (previous === 0) {
    return current === 0 ? { direction: 'flat', label: '' } : { direction: 'new', label: '' };
  }
  const pct = Math.round(((current - previous) / previous) * 100);
  if (pct === 0) return { direction: 'flat', label: '' };
  return {
    direction: pct > 0 ? 'up' : 'down',
    label: fmt.percent(Math.abs(pct)),
  };
}

interface UsageFormat {
  count: (n: number) => string;
  latency: (ms: number) => string;
  percent: (n: number) => string;
}

function useUsageFormat(): UsageFormat {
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
