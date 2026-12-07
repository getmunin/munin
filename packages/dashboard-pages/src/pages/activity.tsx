'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { actorKindFromId, type ActorKind } from '@getmunin/types';
import { api } from '../api';
import { useRealtime, type RealtimeEventRow, type SubscriptionChannel } from '../realtime';
import { LoadFailed } from '../components/load-failed';
import {
  SettingsColumn,
  SettingsEmptyRow,
  SettingsPageHeader,
  SettingsRows,
  SettingsSection,
  SettingsTable,
  SettingsTableCell,
  SettingsTableRow,
  SettingsTableSkeleton,
  type SettingsTableColumn,
} from '../components/settings/scaffold';
import { useLoadGate } from '../lib/use-load-gate';
import { groupActivityRuns } from '../lib/activity-runs';
import { useSettingsLoadFailedProps } from '../lib/use-load-failed-props';

const WINDOW_MS = 30 * 60_000;
const EVICT_INTERVAL_MS = 5_000;
const MAX_ITEMS = 200;
const HIDE_BELOW_MD = 'hidden md:table-cell';
const HIDE_BELOW_LG = 'hidden lg:table-cell';

interface ActivityDto {
  id: string;
  type: string;
  actorId: string | null;
  actorKind: ActorKind | null;
  actorLabel: string | null;
  correlationId: string | null;
  payload: Record<string, unknown>;
  createdAt: string;
}

interface ActivityPageResponse {
  items: ActivityDto[];
  nextCursor: string | null;
}

function fromRealtime(
  row: RealtimeEventRow,
  cache: Map<string, { kind: ActorKind; label: string }>,
): ActivityDto {
  const resolved = row.actor_id ? cache.get(row.actor_id) : null;
  const kind = row.actor_id ? (resolved?.kind ?? actorKindFromId(row.actor_id)) : null;
  return {
    id: row.id,
    type: row.type,
    actorId: row.actor_id,
    actorKind: kind,
    actorLabel: resolved?.label ?? null,
    correlationId: row.correlation_id,
    payload: row.payload,
    createdAt: row.created_at,
  };
}

export function ActivityPage() {
  const t = useTranslations('dashboard.activity');
  const [items, setItems] = useState<ActivityDto[]>([]);
  const [now, setNow] = useState(() => Date.now());
  const actorCache = useRef(new Map<string, { kind: ActorKind; label: string }>());

  const rememberActors = useCallback((rows: ActivityDto[]) => {
    for (const row of rows) {
      if (row.actorId && row.actorLabel && row.actorKind) {
        actorCache.current.set(row.actorId, { kind: row.actorKind, label: row.actorLabel });
      }
    }
  }, []);

  const fetchInitial = useCallback(async () => {
    const page = await api<ActivityPageResponse>(`/v1/activity?limit=${MAX_ITEMS}`);
    const cutoff = Date.now() - WINDOW_MS;
    const fresh = page.items
      .filter((e) => new Date(e.createdAt).getTime() >= cutoff)
      .slice(0, MAX_ITEMS);
    rememberActors(fresh);
    setItems(fresh);
  }, [rememberActors]);

  const { loadError, hasLoadedOnce, retrying, tryLoad, retry } = useLoadGate(fetchInitial);
  const buildLoadFailedProps = useSettingsLoadFailedProps();

  useEffect(() => {
    void tryLoad();
  }, [tryLoad]);

  const subscriptions = useMemo<SubscriptionChannel[]>(() => [{ channel: 'org' }], []);
  useRealtime(subscriptions, (row) => {
    const next = fromRealtime(row, actorCache.current);
    setItems((prev) => {
      if (prev.some((e) => e.id === next.id)) return prev;
      return [next, ...prev].slice(0, MAX_ITEMS);
    });
  });

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), EVICT_INTERVAL_MS);
    return () => clearInterval(id);
  }, []);

  const visible = useMemo(() => {
    const cutoff = now - WINDOW_MS;
    return items.filter((e) => new Date(e.createdAt).getTime() >= cutoff);
  }, [items, now]);

  const runs = useMemo(() => groupActivityRuns(visible), [visible]);

  useEffect(() => {
    if (visible.length === items.length) return;
    setItems(visible);
  }, [visible, items.length]);

  if (loadError && !hasLoadedOnce) {
    return (
      <LoadFailed
        {...buildLoadFailedProps('activity', loadError, () => void retry(), retrying)}
      />
    );
  }

  const columns: SettingsTableColumn[] = [
    { key: 'time', label: t('colTime'), className: 'w-28' },
    { key: 'type', label: t('colType') },
    { key: 'actor', label: t('colActor'), className: HIDE_BELOW_MD },
    { key: 'detail', label: t('colDetail'), className: HIDE_BELOW_LG },
  ];

  return (
    <SettingsColumn full>
      <SettingsPageHeader
        eyebrow={t('eyebrow')}
        title={t.rich('title', { em: (chunks) => <em>{chunks}</em> })}
        description={t('subtitle')}
      />

      <div data-screen-label="activity · feed">
        <SettingsSection
          title={t('liveStream')}
          meta={t('windowLabel', { count: visible.length, minutes: WINDOW_MS / 60_000 })}
        >
          {!hasLoadedOnce ? (
            <SettingsTableSkeleton columns={columns} rows={6} />
          ) : visible.length === 0 ? (
            <SettingsRows>
              <SettingsEmptyRow>{t('empty')}</SettingsEmptyRow>
            </SettingsRows>
          ) : (
            <SettingsTable columns={columns}>
              {runs.map(({ item: e, count }) => (
                <SettingsTableRow key={e.id}>
                  <SettingsTableCell tone="meta">
                    <time dateTime={e.createdAt} className="tabular-nums">
                      {formatClock(e.createdAt)}
                    </time>
                  </SettingsTableCell>
                  <SettingsTableCell className="[overflow-wrap:anywhere]">
                    <span className="font-mono text-[13px] text-ink dark:text-foreground">{e.type}</span>
                    {count > 1 ? (
                      <span className="ml-2 whitespace-nowrap text-[13px] tabular-nums text-ink-mute">
                        {t('repeated', { count })}
                      </span>
                    ) : null}
                  </SettingsTableCell>
                  <SettingsTableCell tone="mute" className={HIDE_BELOW_MD}>
                    {formatActor(e, t('actorSystem'))}
                  </SettingsTableCell>
                  <SettingsTableCell
                    tone="meta"
                    className={`${HIDE_BELOW_LG} whitespace-normal [overflow-wrap:anywhere]`}
                  >
                    <span title={JSON.stringify(e.payload, null, 2)}>
                    {summary(e)}
                    </span>
                  </SettingsTableCell>
                </SettingsTableRow>
              ))}
            </SettingsTable>
          )}
        </SettingsSection>
      </div>
    </SettingsColumn>
  );
}

function formatActor(e: ActivityDto, systemLabel: string): string {
  if (!e.actorId) return '—';
  if (e.actorLabel) return e.actorLabel;
  if (e.actorKind === 'system') return systemLabel;
  return `${e.actorId.slice(0, 14)}…`;
}

function summary(e: ActivityDto): string {
  const cid = e.payload['conversationId'];
  if (typeof cid === 'string') return `conv=${cid.slice(0, 12)}…`;
  return JSON.stringify(e.payload).slice(0, 120);
}

function formatClock(iso: string): string {
  const d = new Date(iso);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}
