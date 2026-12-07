'use client';

import { Fragment, useCallback, useEffect, useState } from 'react';
import { useFormatter, useTranslations } from 'next-intl';
import { api } from '../api';
import { useTranslateError } from '../i18n/translate-error';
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
import { useSettingsLoadFailedProps } from '../lib/use-load-failed-props';
import { notify } from '../lib/notify';
import { NativeSelect } from '../components/native-select';
import { ClientGlyph } from '../components/client-glyph';
import { clientLabel, clientTitle, type ClientKind } from '../lib/audit-client';

const CLIENT_KINDS: readonly ClientKind[] = ['mcp', 'dashboard', 'browser', 'widget', 'sdk', 'cli', 'unknown'];
import { Button, Input, Pill } from '@getmunin/ui';

const HIDE_BELOW_MD = 'hidden md:table-cell';
const HIDE_BELOW_LG = 'hidden lg:table-cell';
const HIDE_BELOW_XL = 'hidden xl:table-cell';

interface AuditDto {
  id: string;
  actorType: string;
  actorId: string | null;
  tool: string | null;
  method: string | null;
  result: string | null;
  error: string | null;
  correlationId: string | null;
  durationMs: number | null;
  totalTokens: number | null;
  userAgent: string | null;
  origin: string | null;
  client: ClientKind;
  clientName: string | null;
  clientIconUrl: string | null;
  createdAt: string;
}

interface AuditPage {
  items: AuditDto[];
  nextCursor: string | null;
}

export function AuditLogPage() {
  const t = useTranslations('dashboard.auditLog');
  const tCommon = useTranslations('common');
  const translate = useTranslateError();
  const format = useFormatter();
  const [items, setItems] = useState<AuditDto[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [exhausted, setExhausted] = useState(false);
  const [filters, setFilters] = useState({ tool: '', actorType: '', correlationId: '', client: '' });

  const fetchPage = useCallback(
    async (
      reset: boolean,
      filterValues: { tool: string; actorType: string; correlationId: string; client: string },
      beforeCursor: string | null,
    ) => {
      const params = new URLSearchParams();
      if (filterValues.tool) params.set('tool', filterValues.tool);
      if (filterValues.actorType) params.set('actorType', filterValues.actorType);
      if (filterValues.correlationId) params.set('correlationId', filterValues.correlationId);
      if (filterValues.client) params.set('client', filterValues.client);
      if (!reset && beforeCursor) params.set('before', beforeCursor);
      const page = await api<AuditPage>(`/v1/audit-logs?${params.toString()}`);
      if (reset) {
        setItems(page.items);
      } else {
        setItems((prev) => [...prev, ...page.items]);
      }
      setCursor(page.nextCursor);
      setExhausted(page.nextCursor === null);
    },
    [],
  );

  const load = useCallback(
    async (
      reset: boolean,
      filterValues: { tool: string; actorType: string; correlationId: string; client: string },
      beforeCursor: string | null,
    ) => {
      try {
        await fetchPage(reset, filterValues, beforeCursor);
      } catch (err) {
        notify.error(translate(err) || t('errors.load'));
      }
    },
    [fetchPage, t, translate],
  );

  const initialLoad = useCallback(async () => {
    await fetchPage(true, { tool: '', actorType: '', correlationId: '', client: '' }, null);
  }, [fetchPage]);

  const { loadError, hasLoadedOnce, retrying, tryLoad, retry } = useLoadGate(initialLoad);
  const buildLoadFailedProps = useSettingsLoadFailedProps();

  useEffect(() => {
    void tryLoad();
  }, [tryLoad]);

  if (loadError && !hasLoadedOnce) {
    return (
      <LoadFailed
        {...buildLoadFailedProps('audit-log', loadError, () => void retry(), retrying)}
      />
    );
  }

  const columns: SettingsTableColumn[] = [
    { key: 'time', label: t('tableTime') },
    { key: 'client', label: t('tableClient'), className: HIDE_BELOW_MD },
    { key: 'tool', label: t('tableToolMethod') },
    { key: 'actor', label: t('tableActor'), className: HIDE_BELOW_LG },
    { key: 'result', label: t('tableResult') },
    { key: 'tokens', label: t('tableTokens'), align: 'right', className: HIDE_BELOW_MD },
    { key: 'correlation', label: t('tableCorrelation'), align: 'right', className: HIDE_BELOW_XL },
  ];

  return (
    <SettingsColumn full>
      <SettingsPageHeader
        eyebrow={t('eyebrow')}
        title={t.rich('title', { em: (chunks) => <em>{chunks}</em> })}
        description={t('subtitle')}
      />

      <SettingsSection
        title={t('trailTitle')}
        description={t('trailCount', { count: items.length })}
        meta={t('appendOnly')}
      >
        <form
          className="mb-4 flex max-w-[1000px] flex-wrap items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            setCursor(null);
            setExhausted(false);
            void load(true, filters, null);
          }}
        >
          <Input
            value={filters.tool}
            onChange={(e) => setFilters((f) => ({ ...f, tool: e.target.value }))}
            placeholder={t('filterTool')}
            aria-label={t('filterTool')}
            className="w-auto min-w-0 flex-1 basis-28"
          />
          <Input
            value={filters.actorType}
            onChange={(e) => setFilters((f) => ({ ...f, actorType: e.target.value }))}
            placeholder={t('filterActorType')}
            aria-label={t('filterActorType')}
            className="w-auto min-w-0 flex-1 basis-28"
          />
          <Input
            value={filters.correlationId}
            onChange={(e) => setFilters((f) => ({ ...f, correlationId: e.target.value }))}
            placeholder={t('filterCorrelationId')}
            aria-label={t('filterCorrelationId')}
            className="w-auto min-w-0 flex-1 basis-28"
          />
          <NativeSelect
            wrapperClassName="w-auto"
            aria-label={t('tableClient')}
            value={filters.client}
            onChange={(e) => setFilters((f) => ({ ...f, client: e.target.value }))}
          >
            <option value="">{t('clientAny')}</option>
            {CLIENT_KINDS.map((kind) => (
              <option key={kind} value={kind}>
                {t(`client.${kind}`)}
              </option>
            ))}
          </NativeSelect>
          <Button type="submit" variant="outline">
            {tCommon('apply')}
          </Button>
        </form>

        {!hasLoadedOnce ? (
          <SettingsTableSkeleton columns={columns} rows={4} />
        ) : items.length === 0 ? (
          <SettingsRows>
            <SettingsEmptyRow>
              <span className="block font-medium text-ink dark:text-foreground">
                {t('emptyTitle')}
              </span>
              {t('emptyBody')}
            </SettingsEmptyRow>
          </SettingsRows>
        ) : (
          <SettingsTable columns={columns}>
            {items.map((row) => {
              const rawClient = clientLabel(row.client, row.origin);
              const client =
                row.clientName ?? (rawClient === row.client ? t(`client.${row.client}`) : rawClient);
              const actorKey = `actorType.${row.actorType}`;
              return (
                <SettingsTableRow key={row.id}>
                  <SettingsTableCell tone="meta">
                    <time dateTime={row.createdAt}>
                      {format.dateTime(new Date(row.createdAt), {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </time>
                  </SettingsTableCell>
                  <SettingsTableCell className={HIDE_BELOW_MD}>
                    <div
                      className="flex items-center gap-2.5"
                      title={clientTitle(row.origin, row.userAgent)}
                    >
                      <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-paper-deep dark:bg-secondary">
                        <ClientGlyph iconUrl={row.clientIconUrl} name={client} />
                      </span>
                      <span className="whitespace-nowrap">{client}</span>
                    </div>
                  </SettingsTableCell>
                  <SettingsTableCell className="font-mono text-[14.5px] font-medium [overflow-wrap:break-word]">
                    <BreakAtSlashes text={row.tool ?? row.method ?? '—'} />
                  </SettingsTableCell>
                  <SettingsTableCell tone="mute" className={HIDE_BELOW_LG}>
                    {t.has(actorKey) ? t(actorKey as never) : row.actorType}
                  </SettingsTableCell>
                  <SettingsTableCell>
                    <ResultChip result={row.result} />
                  </SettingsTableCell>
                  <SettingsTableCell tone="mono" align="right" className={`${HIDE_BELOW_MD} tabular-nums`}>
                    {row.totalTokens != null ? format.number(row.totalTokens) : '—'}
                  </SettingsTableCell>
                  <SettingsTableCell tone="mono" align="right" className={HIDE_BELOW_XL}>
                    {row.correlationId ? row.correlationId.slice(0, 8) : '—'}
                  </SettingsTableCell>
                </SettingsTableRow>
              );
            })}
          </SettingsTable>
        )}

        {!exhausted && items.length > 0 && (
          <div className="flex justify-center pt-4">
            <Button variant="outline" onClick={() => void load(false, filters, cursor)}>
              {tCommon('loadMore')}
            </Button>
          </div>
        )}
      </SettingsSection>
    </SettingsColumn>
  );
}

function ResultChip({ result }: { result: string | null }) {
  if (!result) return null;
  return (
    <Pill tone={result === 'ok' ? 'success' : result === 'denied' ? 'warning' : 'danger'}>
      {result}
    </Pill>
  );
}

function BreakAtSlashes({ text }: { text: string }) {
  const parts = text.split('/');
  return (
    <>
      {parts.map((part, i) => (
        <Fragment key={i}>
          {i > 0 ? (
            <>
              /<wbr />
            </>
          ) : null}
          {part}
        </Fragment>
      ))}
    </>
  );
}
