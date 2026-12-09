'use client';

import { useCallback, useEffect, useMemo, type ReactNode } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { cn } from '@getmunin/ui';
import { useConsoleSplit } from '../console-split';
import { ConsoleSearchInput } from '../console-search-input';
import { ConsoleFilterField } from '../console-filters';
import { LoadFailed } from '../load-failed';
import { useSettingsLoadFailedProps } from '../../lib/use-load-failed-props';
import { contentPath } from '../../lib/content-route';
import { ASSET_KINDS, fileExtension, formatBytes, isAssetKind } from '../../lib/asset-kind';
import { ContentHeader, ContentList, ContentPanePlaceholder, ContentSplit } from './content-shell';
import { AssetKindIcon } from './asset-glyph';
import { AssetPane } from './asset-pane';
import { usePagedList } from './use-paged-list';
import { useRefreshOnFocus } from './use-content-events';
import { useQueryState, useSearchTerm } from './use-query-state';
import type { AssetRow } from './types';

const QUERY_KEYS = ['kind', 'q'] as const;

function AssetTile({
  asset,
  active,
  onSelect,
}: {
  asset: AssetRow;
  active: boolean;
  onSelect: () => void;
}) {
  const t = useTranslations('dashboard.content.media');
  const locale = useLocale();
  const usage = asset.usageCount > 0 ? t('usedCount', { count: asset.usageCount }) : t('unused');
  return (
    <li className="min-w-0">
      <button
        type="button"
        onClick={onSelect}
        aria-current={active ? 'true' : undefined}
        className={cn(
          'group flex w-full flex-col overflow-hidden rounded-input border bg-paper text-left transition-colors duration-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:bg-card',
          active
            ? 'border-cobalt ring-1 ring-cobalt'
            : 'border-rule-soft hover:border-rule-field dark:border-rule-on-dark',
        )}
      >
        <span className="relative flex aspect-[4/3] w-full items-center justify-center overflow-hidden bg-bone dark:bg-secondary">
          {asset.thumbnailUrl ? (
            <img
              src={asset.thumbnailUrl}
              alt=""
              loading="lazy"
              decoding="async"
              className="size-full object-cover"
            />
          ) : (
            <span aria-hidden className="flex flex-col items-center gap-1.5 text-ink-mute">
              <AssetKindIcon kind={asset.kind} className="size-6" />
              <span className="text-[12px] font-medium tracking-wide">
                {fileExtension(asset.name, asset.mime)}
              </span>
            </span>
          )}
        </span>
        <span className="flex min-w-0 flex-col gap-0.5 px-2.5 py-2">
          <span className="truncate text-[13.5px] font-medium text-ink dark:text-foreground">
            {asset.name}
          </span>
          <span className="truncate text-[12.5px] text-ink-mute">
            {usage} · {formatBytes(asset.sizeBytes, locale)}
          </span>
        </span>
      </button>
    </li>
  );
}

export function MediaView({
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
  const buildLoadFailedProps = useSettingsLoadFailedProps();
  const [query, setQuery] = useQueryState(QUERY_KEYS);
  const commitSearch = useCallback((q: string | null) => setQuery({ q }), [setQuery]);
  const search = useSearchTerm(query?.q, commitSearch);
  const kind = query && isAssetKind(query.kind) ? query.kind : '';
  const path = useMemo(() => {
    if (!query) return null;
    const params = new URLSearchParams();
    if (search.term) params.set('q', search.term);
    if (kind) params.set('kind', kind);
    const qs = params.toString();
    return `/v1/cms/assets${qs ? `?${qs}` : ''}`;
  }, [query, search.term, kind]);
  const list = usePagedList<AssetRow>(path);
  useRefreshOnFocus(list.refresh);
  const filtering = Boolean(kind || search.term);

  const firstId = list.items[0]?.id ?? null;
  useEffect(() => {
    if (!autoSelect || selectedId || !list.settled || !firstId) return;
    go(contentPath('media', firstId), true);
  }, [autoSelect, selectedId, list.settled, firstId, go]);

  if (list.error && !list.loaded) {
    return (
      <div className="flex min-h-[70vh] items-center justify-center px-4 py-12 md:px-10">
        <LoadFailed {...buildLoadFailedProps('content', list.error, list.retry, list.retrying)} />
      </div>
    );
  }

  const header = (
    <ContentHeader
      title={t('title')}
      tabs={tabs}
      search={
        <ConsoleSearchInput
          value={search.draft}
          onChange={search.setDraft}
          placeholder={t('media.searchPlaceholder')}
          label={t('media.searchLabel')}
        />
      }
      filters={{
        tokens: kind
          ? [
              {
                key: 'kind',
                dimension: t('media.kindLabel'),
                value: t(`media.kind.${kind}`),
                onRemove: () => setQuery({ kind: null }),
              },
            ]
          : [],
        onClear: () => setQuery({ kind: null }),
        panel: (
          <ConsoleFilterField
            label={t('media.kindLabel')}
            value={kind}
            onChange={(value) => setQuery({ kind: value || null })}
            wide
          >
            <option value="">{t('media.allKinds')}</option>
            {ASSET_KINDS.map((k) => (
              <option key={k} value={k}>
                {t(`media.kind.${k}`)}
              </option>
            ))}
          </ConsoleFilterField>
        ),
      }}
    />
  );

  const empty =
    list.items.length > 0
      ? null
      : search.term
        ? { title: t('searchEmptyTitle', { query: search.term }), body: t('searchEmptyBody') }
        : filtering
          ? { title: t('media.emptyFilteredTitle'), body: t('media.emptyFilteredBody') }
          : { title: t('media.emptyTitle'), body: t('media.emptyBody'), tone: 'welcome' as const };

  return (
    <ContentSplit
      split={split}
      selectedId={selectedId}
      header={header}
      list={
        <ContentList
          busy={!list.settled}
          loaded={list.loaded}
          countLabel={
            list.items.length === 0
              ? null
              : search.term
                ? t('searchCount', { count: list.items.length })
                : list.nextCursor
                  ? t('media.countShown', { count: list.items.length })
                  : t('media.count', { count: list.items.length })
          }
          empty={empty}
          hasMore={list.nextCursor !== null}
          loadingMore={list.loadingMore}
          onLoadMore={() => void list.loadMore()}
        >
          {list.items.length > 0 ? (
            <li className="px-4 pb-2 md:px-5">
              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-[repeat(auto-fill,minmax(9rem,1fr))]">
                {list.items.map((asset) => (
                  <AssetTile
                    key={asset.id}
                    asset={asset}
                    active={asset.id === selectedId}
                    onSelect={() => go(contentPath('media', asset.id))}
                  />
                ))}
              </ul>
            </li>
          ) : null}
        </ContentList>
      }
      pane={
        selectedId ? (
          <AssetPane key={selectedId} assetId={selectedId} go={go} />
        ) : (
          <ContentPanePlaceholder>
            {list.loaded && list.items.length === 0 ? t('selectNone') : t('selectEmpty')}
          </ContentPanePlaceholder>
        )
      }
    />
  );
}
