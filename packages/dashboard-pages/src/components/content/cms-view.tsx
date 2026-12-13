'use client';

import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import { FileText } from 'lucide-react';
import { api } from '../../api';
import { useConsoleSplit } from '../console-split';
import { ConsoleSearchInput } from '../console-search-input';
import { ConsoleFilterField } from '../console-filters';
import { LoadFailed } from '../load-failed';
import { QueueRow, RowTime } from '../dashboard/queue-row';
import { useSettingsLoadFailedProps } from '../../lib/use-load-failed-props';
import { useRelative } from '../../lib/use-relative';
import { CMS_EVENT_PREFIXES, contentPath } from '../../lib/content-route';
import {
  ConsoleHeader,
  ConsoleList,
  ConsolePanePlaceholder,
  ConsoleSplitView,
  RowGlyph,
} from '../console-list';
import { CmsEntryPane } from './cms-entry-pane';
import { CmsGroupRow } from './cms-group-row';
import { groupEntries } from '../../lib/cms-entry-groups';
import { CmsStatusPill } from './cms-status';
import { LocaleTag } from '../locale-tag';
import { usePagedList } from '../../lib/use-paged-list';
import { useConsoleEvents } from '../../lib/use-console-events';
import { useQueryState, useSearchTerm } from '../../lib/use-query-state';
import { CMS_STATUSES, type CmsEntryRow, type CmsOverview, type CmsStatus } from './types';

const QUERY_KEYS = ['collection', 'status', 'locale', 'q'] as const;

function isStatus(value: string): value is CmsStatus {
  return (CMS_STATUSES as readonly string[]).includes(value);
}

export function CmsView({
  selectedId,
  tabs,
  go,
  autoSelect,
}: {
  selectedId: string | null;
  tabs: ReactNode;
  go: (path: string, replace?: boolean) => void;
  autoSelect: boolean;
}) {
  const t = useTranslations('dashboard.content');
  const split = useConsoleSplit();
  const relative = useRelative();
  const buildLoadFailedProps = useSettingsLoadFailedProps();
  const [query, setQuery] = useQueryState(QUERY_KEYS);
  const [overview, setOverview] = useState<CmsOverview | null>(null);
  const [overviewTick, setOverviewTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    void api<CmsOverview>('/v1/cms/collections')
      .then((res) => {
        if (!cancelled) setOverview(res);
      })
      .catch(() => {
        if (!cancelled) setOverview({ collections: [], locales: [] });
      });
    return () => {
      cancelled = true;
    };
  }, [overviewTick]);

  const commitSearch = useCallback((q: string | null) => setQuery({ q }), [setQuery]);
  const search = useSearchTerm(query?.q, commitSearch);
  const collectionId = query?.collection ?? '';
  const status = query && isStatus(query.status) ? query.status : '';
  const locale = query?.locale ?? '';
  const path = useMemo(() => {
    if (!query) return null;
    const params = new URLSearchParams();
    if (search.term) params.set('q', search.term);
    if (collectionId) params.set('collectionId', collectionId);
    if (status) params.set('status', status);
    if (locale) params.set('locale', locale);
    else if (!search.term) params.set('group', 'translation');
    const qs = params.toString();
    return `/v1/cms/entries${search.term ? '/search' : ''}${qs ? `?${qs}` : ''}`;
  }, [query, search.term, collectionId, status, locale]);
  const list = usePagedList<CmsEntryRow>(path);
  useConsoleEvents(CMS_EVENT_PREFIXES, () => {
    list.refresh();
    setOverviewTick((n) => n + 1);
  });

  const collections = useMemo(() => overview?.collections ?? [], [overview]);
  const locales = useMemo(() => overview?.locales ?? [], [overview]);
  const selectedCollection = collections.find((c) => c.id === collectionId);
  const statusCounts = useMemo(() => {
    const scope = selectedCollection ? [selectedCollection] : collections;
    const counts: Record<CmsStatus, number> = { draft: 0, published: 0, scheduled: 0, archived: 0 };
    for (const c of scope) for (const s of CMS_STATUSES) counts[s] += c.counts[s];
    return counts;
  }, [collections, selectedCollection]);
  const totalAll = collections.reduce((sum, c) => sum + c.total, 0);
  const multiLocale = locales.length > 1;
  const filtering = Boolean(collectionId || status || locale || search.term);
  const exactCount =
    !locale && !filtering
      ? totalAll
      : !locale && selectedCollection && !status
        ? selectedCollection.total
        : !locale && status
          ? statusCounts[status]
          : null;

  const grouped = !locale;
  const localeOrder = useMemo(
    () =>
      [...locales]
        .sort((a, b) => Number(b.isDefault) - Number(a.isDefault) || a.position - b.position)
        .map((l) => l.code),
    [locales],
  );
  const groups = useMemo(
    () => (grouped ? groupEntries(list.items, localeOrder) : []),
    [grouped, list.items, localeOrder],
  );
  const localeName = (code: string) => locales.find((l) => l.code === code)?.name ?? code.toUpperCase();
  const firstId = (grouped ? groups[0]?.primary.id : list.items[0]?.id) ?? null;
  useEffect(() => {
    if (!autoSelect || selectedId || !list.settled || !firstId) return;
    go(contentPath('cms', firstId), true);
  }, [autoSelect, selectedId, list.settled, firstId, go]);

  if (list.error && !list.loaded) {
    return (
      <div className="flex min-h-[70vh] items-center justify-center px-4 py-12 md:px-10">
        <LoadFailed {...buildLoadFailedProps('content', list.error, list.retry, list.retrying)} />
      </div>
    );
  }

  const header = (
    <ConsoleHeader
      title={t('title')}
      tabs={tabs}
      search={
        <ConsoleSearchInput
          value={search.draft}
          onChange={search.setDraft}
          placeholder={t('cms.searchPlaceholder')}
          label={t('cms.searchLabel')}
        />
      }
      filters={{
        tokens: [
          ...(collectionId
            ? [
                {
                  key: 'collection',
                  dimension: t('cms.collectionLabel'),
                  value: selectedCollection?.name ?? collectionId,
                  onRemove: () => setQuery({ collection: null }),
                },
              ]
            : []),
          ...(status
            ? [
                {
                  key: 'status',
                  dimension: t('cms.statusLabel'),
                  value: t(`cms.status.${status}`),
                  onRemove: () => setQuery({ status: null }),
                },
              ]
            : []),
          ...(locale
            ? [
                {
                  key: 'locale',
                  dimension: t('cms.localeLabel'),
                  value: localeName(locale),
                  onRemove: () => setQuery({ locale: null }),
                },
              ]
            : []),
        ],
        onClear: () => setQuery({ collection: null, status: null, locale: null }),
        panel: (
          <>
            <ConsoleFilterField
              label={t('cms.collectionLabel')}
              value={collectionId}
              onChange={(value) => setQuery({ collection: value || null })}
              wide
            >
              <option value="">{t('cms.allCollections', { count: totalAll })}</option>
              {collections.map((c) => (
                <option key={c.id} value={c.id}>
                  {t('kb.spaceOption', { name: c.name, count: c.total })}
                </option>
              ))}
            </ConsoleFilterField>
            <ConsoleFilterField
              label={t('cms.statusLabel')}
              value={status}
              onChange={(value) => setQuery({ status: value || null })}
              wide={!multiLocale}
            >
              <option value="">{t('cms.allStatuses')}</option>
              {CMS_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {t('kb.spaceOption', { name: t(`cms.status.${s}`), count: statusCounts[s] })}
                </option>
              ))}
            </ConsoleFilterField>
            {multiLocale ? (
              <ConsoleFilterField
                label={t('cms.localeLabel')}
                value={locale}
                onChange={(value) => setQuery({ locale: value || null })}
              >
                <option value="">{t('cms.allLocales')}</option>
                {locales.map((l) => (
                  <option key={l.code} value={l.code}>
                    {t('kb.spaceOption', { name: l.name, count: l.entryCount })}
                  </option>
                ))}
              </ConsoleFilterField>
            ) : null}
          </>
        ),
      }}
    />
  );

  const collectionCount = overview?.collections.length ?? 0;
  const empty =
    list.items.length > 0
      ? null
      : filtering
        ? { title: t('cms.emptyFilteredTitle'), body: t('cms.emptyFilteredBody') }
        : collectionCount > 0
          ? {
              title: t('cms.emptyCollectionsTitle'),
              body: t('cms.emptyCollectionsBody', { count: collectionCount }),
              tone: 'welcome' as const,
            }
          : { title: t('cms.emptyTitle'), body: t('cms.emptyBody'), tone: 'welcome' as const };
  const emptyState =
    search.term && list.items.length === 0
      ? { title: t('searchEmptyTitle', { query: search.term }), body: t('searchEmptyBody') }
      : empty;

  return (
    <ConsoleSplitView
      split={split}
      selectedId={selectedId}
      header={header}
      list={
        <ConsoleList
          busy={!list.settled}
          loaded={list.loaded}
          countLabel={
            list.items.length === 0
              ? null
              : search.term
                ? t('searchCount', { count: grouped ? groups.length : list.items.length })
                : grouped && list.nextCursor === null
                  ? t('cms.groupCount', { groups: groups.length, entries: list.items.length })
                  : exactCount !== null
                    ? t('cms.count', { count: exactCount })
                    : t('cms.countShown')
          }
          empty={emptyState}
          hasMore={list.nextCursor !== null}
          loadingMore={list.loadingMore}
          onLoadMore={() => void list.loadMore()}
        >
          {grouped
            ? groups.map((group) => (
                <CmsGroupRow
                  key={group.id}
                  group={group}
                  selectedId={selectedId}
                  localeName={localeName}
                  showLocale={multiLocale}
                  onSelect={(id) => go(contentPath('cms', id))}
                  glyph={
                    <RowGlyph>
                      <FileText className="size-4" />
                    </RowGlyph>
                  }
                  meta={
                    group.variants.find((v) => v.excerpt)?.excerpt ??
                    (collectionId ? group.primary.slug : group.primary.collectionName)
                  }
                  trailing={
                    <span className="flex flex-col items-end gap-1.5">
                      <RowTime>{relative(group.updatedAt)}</RowTime>
                      {group.notes.map((note) => (
                        <CmsStatusPill
                          key={note.status}
                          status={note.status}
                          locales={note.locales}
                        />
                      ))}
                    </span>
                  }
                />
              ))
            : list.items.map((entry) => (
                <QueueRow
                  key={entry.id}
                  active={entry.id === selectedId}
                  onSelect={() => go(contentPath('cms', entry.id))}
                  codeWidth="icon"
                  code={
                    <RowGlyph>
                      <FileText className="size-4" />
                    </RowGlyph>
                  }
                  title={entry.title}
                  meta={
                    <span className="flex min-w-0 items-center gap-1.5">
                      {multiLocale ? <LocaleTag code={entry.locale} /> : null}
                      <span className="truncate">
                        {entry.excerpt ?? (collectionId ? entry.slug : entry.collectionName)}
                      </span>
                    </span>
                  }
                  trailing={
                    <span className="flex flex-col items-end gap-1.5">
                      <RowTime>{relative(entry.updatedAt)}</RowTime>
                      {entry.status !== 'published' ? <CmsStatusPill status={entry.status} /> : null}
                    </span>
                  }
                />
              ))}
        </ConsoleList>
      }
      pane={
        selectedId ? (
          <CmsEntryPane key={selectedId} entryId={selectedId} go={go} />
        ) : (
          <ConsolePanePlaceholder>
            {list.items.length > 0 ? t('selectEmpty') : null}
          </ConsolePanePlaceholder>
        )
      }
    />
  );
}
