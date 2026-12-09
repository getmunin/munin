'use client';

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import { BookOpen, Bot, Globe } from 'lucide-react';
import { api } from '../../api';
import { useConsoleSplit } from '../console-split';
import { ConsoleFilterSelect } from '../console-search-input';
import { LoadFailed } from '../load-failed';
import { QueueRow, RowTime } from '../dashboard/queue-row';
import { useSettingsLoadFailedProps } from '../../lib/use-load-failed-props';
import { useRelative } from '../../lib/use-relative';
import { classifySpace, type SpaceKind } from '../../lib/kb-spaces';
import { contentPath, sourceHost } from '../../lib/content-route';
import {
  ContentHeader,
  ContentList,
  ContentPanePlaceholder,
  ContentSplit,
  RowGlyph,
} from './content-shell';
import { KbDocumentPane } from './kb-document-pane';
import { usePagedList } from './use-paged-list';
import { useQueryState } from './use-query-state';
import type { KbDocumentRow, KbSpaceSummary } from './types';

const QUERY_KEYS = ['space'] as const;

export function SpaceGlyph({ kind }: { kind: SpaceKind }) {
  const Icon = kind === 'agent' ? Bot : kind === 'imported' ? Globe : BookOpen;
  return (
    <RowGlyph>
      <Icon className="size-4" />
    </RowGlyph>
  );
}

export function KbView({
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
  const [spaces, setSpaces] = useState<KbSpaceSummary[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    void api<{ spaces: KbSpaceSummary[] }>('/v1/kb/spaces/summary')
      .then((res) => {
        if (!cancelled) setSpaces(res.spaces);
      })
      .catch(() => {
        if (!cancelled) setSpaces([]);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const spaceId = query?.space ?? '';
  const path = query
    ? `/v1/kb/documents${spaceId ? `?spaceId=${encodeURIComponent(spaceId)}` : ''}`
    : null;
  const list = usePagedList<KbDocumentRow>(path);

  const spaceById = useMemo(
    () => new Map((spaces ?? []).map((space) => [space.id, space])),
    [spaces],
  );
  const grouped = useMemo(() => {
    const groups: Record<SpaceKind, KbSpaceSummary[]> = { knowledge: [], imported: [], agent: [] };
    for (const space of spaces ?? []) groups[classifySpace(space.slug)].push(space);
    return groups;
  }, [spaces]);
  const allCount = [...grouped.knowledge, ...grouped.imported].reduce(
    (sum, space) => sum + space.documentCount,
    0,
  );
  const selectedSpace = spaceId ? spaceById.get(spaceId) : undefined;
  const listCount = selectedSpace ? selectedSpace.documentCount : allCount;

  const firstId = list.items[0]?.id ?? null;
  useEffect(() => {
    if (!autoSelect || selectedId || !list.settled || !firstId) return;
    go(contentPath('kb', firstId), true);
  }, [autoSelect, selectedId, list.settled, firstId, go]);

  if (list.error && !list.loaded) {
    return (
      <div className="flex min-h-[70vh] items-center justify-center px-4 py-12 md:px-10">
        <LoadFailed {...buildLoadFailedProps('content', list.error, list.retry, list.retrying)} />
      </div>
    );
  }

  const option = (space: KbSpaceSummary) => (
    <option key={space.id} value={space.id}>
      {t('kb.spaceOption', { name: space.name, count: space.documentCount })}
    </option>
  );

  const header = (
    <ContentHeader title={t('title')} tabs={tabs}>
      <ConsoleFilterSelect
        value={spaceId}
        onChange={(value) => setQuery({ space: value || null })}
        label={t('kb.spaceLabel')}
      >
        <option value="">{t('kb.allSpaces', { count: allCount })}</option>
        {grouped.knowledge.length > 0 ? (
          <optgroup label={t('kb.groupKnowledge')}>{grouped.knowledge.map(option)}</optgroup>
        ) : null}
        {grouped.imported.length > 0 ? (
          <optgroup label={t('kb.groupImported')}>{grouped.imported.map(option)}</optgroup>
        ) : null}
        {grouped.agent.length > 0 ? (
          <optgroup label={t('kb.groupAgent')}>{grouped.agent.map(option)}</optgroup>
        ) : null}
      </ConsoleFilterSelect>
    </ContentHeader>
  );

  const filtering = spaceId.length > 0;
  const empty =
    list.items.length > 0
      ? null
      : filtering
        ? { title: t('kb.emptyFilteredTitle'), body: t('kb.emptyFilteredBody') }
        : { title: t('kb.emptyTitle'), body: t('kb.emptyBody'), tone: 'welcome' as const };

  return (
    <ContentSplit
      split={split}
      selectedId={selectedId}
      header={header}
      list={
        <ContentList
          busy={!list.settled}
          loaded={list.loaded}
          countLabel={list.items.length > 0 ? t('kb.count', { count: listCount }) : null}
          empty={empty}
          hasMore={list.nextCursor !== null}
          loadingMore={list.loadingMore}
          onLoadMore={() => void list.loadMore()}
        >
          {list.items.map((doc) => {
            const space = spaceById.get(doc.spaceId);
            const meta = [filtering ? null : space?.name, sourceHost(doc.sourceUrl)]
              .filter((v): v is string => !!v)
              .join(' · ');
            return (
              <QueueRow
                key={doc.id}
                active={doc.id === selectedId}
                onSelect={() => go(contentPath('kb', doc.id))}
                codeWidth="icon"
                code={<SpaceGlyph kind={space ? classifySpace(space.slug) : 'knowledge'} />}
                title={doc.title || t('kb.untitled')}
                meta={meta || undefined}
                trailing={<RowTime>{relative(doc.updatedAt)}</RowTime>}
              />
            );
          })}
        </ContentList>
      }
      pane={
        selectedId ? (
          <KbDocumentPane key={selectedId} documentId={selectedId} spaces={spaceById} />
        ) : (
          <ContentPanePlaceholder>
            {list.loaded && list.items.length === 0 ? t('selectNone') : t('selectEmpty')}
          </ContentPanePlaceholder>
        )
      }
    />
  );
}
