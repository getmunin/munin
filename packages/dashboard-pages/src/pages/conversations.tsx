'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Button, cn } from '@getmunin/ui';
import { authClient } from '../auth-client';
import { LoadFailed } from '../components/load-failed';
import { useInboxLoadFailedProps } from '../lib/use-load-failed-props';
import { useOrgHref, usePathname, useRouter } from '../i18n-navigation';
import {
  DEFAULT_QUEUE_FILTERS,
  partitionQueue,
  useConversationQueue,
  type QueueFilters,
  type QueueItemDto,
} from '../components/dashboard/conversation-queue';
import {
  ConversationFiltersPanel,
  ConversationFiltersReceipt,
  ConversationFiltersTrigger,
  type TopicOption,
} from '../components/dashboard/conversation-filters';
import { api } from '../api';
import { useQueryState } from '../lib/use-query-state';
import { useContactName } from '../components/contacts/use-contact-name';
import { ConversationRow } from '../components/dashboard/conversation-row';
import { ConversationPane } from '../components/dashboard/conversation-pane';
import { ConsoleSectionLabel } from '../components/console-section-label';
import { ConsoleSearchInput } from '../components/console-search-input';
import {
  ConsoleSplitHandle,
  useConsoleSplit,
  ConsoleListHeader,
  ConsolePillTabs,
} from '../components/console-split';
import { ConsoleListEmpty } from '../components/console-empty';
import { ConsolePanePlaceholder } from '../components/console-list';
import { ConsoleRowsSkeleton, ConsoleSplitSkeleton } from '../components/console-skeleton';
import { ConversationsFirstRun, useFirstRunGate } from '../components/first-run';
import { useProvideMobileBack } from '../shells/mobile-back';

const SPLIT_BREAKPOINT = '(min-width: 768px)';

const CONVERSATION_QUERY_KEYS = ['contact'] as const;

type QueueTab = 'needsYou' | 'inProgress' | 'finished';
const QUEUE_TABS: readonly QueueTab[] = ['needsYou', 'inProgress', 'finished'];
const TAB_EMPTY = {
  needsYou: 'tabEmptyNeedsYou',
  inProgress: 'tabEmptyInProgress',
  finished: 'tabEmptyFinished',
} as const satisfies Record<QueueTab, string>;

const TAB_EMPTY_TITLE = {
  needsYou: 'title',
  inProgress: 'tabEmptyInProgressTitle',
  finished: 'tabEmptyFinishedTitle',
} as const satisfies Record<QueueTab, string>;

export function ConversationsPage({ selectedId = null }: { selectedId?: string | null }) {
  const t = useTranslations('dashboard.console.queue');
  const tCommon = useTranslations('common');
  const router = useRouter();
  const pathname = usePathname();
  const toHref = useOrgHref();
  const onQueueRoute = /^\/dashboard\/conversations\/?$/.test(pathname);
  const routeSelectedId =
    pathname.match(/^\/dashboard\/conversations\/([^/]+)/)?.[1] ??
    (onQueueRoute ? null : selectedId);
  const [baseFilters, setBaseFilters] = useState<QueueFilters>(DEFAULT_QUEUE_FILTERS);
  const [contactQuery, setContactQuery] = useQueryState(CONVERSATION_QUERY_KEYS);
  const contactId = contactQuery?.contact || null;
  const filters = useMemo<QueueFilters>(
    () => ({ ...baseFilters, contactId: contactId ?? 'any' }),
    [baseFilters, contactId],
  );
  const setFilters = useCallback(
    (next: QueueFilters) => {
      setBaseFilters({ ...next, contactId: 'any' });
      if (next.contactId !== filters.contactId) {
        setContactQuery({ contact: next.contactId === 'any' ? null : next.contactId });
      }
    },
    [filters.contactId, setContactQuery],
  );
  const contactName = useContactName(contactId);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [topics, setTopics] = useState<TopicOption[]>([]);
  const [search, setSearch] = useState('');
  const [chosenTab, setChosenTab] = useState<QueueTab | null>(null);
  const queue = useConversationQueue(routeSelectedId, filters, search);
  const split = useConsoleSplit();
  const gate = useFirstRunGate();
  const setup = gate.setup;
  const buildLoadFailedProps = useInboxLoadFailedProps();
  const { data: session } = authClient.useSession();
  const viewerUserId = session?.user?.id ?? null;

  useEffect(() => {
    if (!filtersOpen || topics.length > 0) return;
    let cancelled = false;
    void api<TopicOption[]>('/v1/conversations/topics')
      .then((rows) => {
        if (!cancelled) setTopics(rows.map((t) => ({ id: t.id, name: t.name })));
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [filtersOpen, topics.length]);

  const sections = useMemo(() => {
    const parts = partitionQueue(queue.open, queue.finished, viewerUserId);
    return { ...parts, results: queue.results };
  }, [queue.open, queue.finished, queue.results, viewerUserId]);

  const shallowGo = useCallback(
    (path: string, replace = false) => {
      const { pathname: full } = window.location;
      const cut = full.indexOf(toHref('/dashboard/conversations'));
      if (cut < 0) {
        if (replace) router.replace(path);
        else router.push(path);
        return;
      }
      const contact = new URLSearchParams(window.location.search).get('contact');
      const next =
        full.slice(0, cut) + toHref(path) + (contact ? `?contact=${encodeURIComponent(contact)}` : '');
      if (replace) window.history.replaceState(null, '', next);
      else window.history.pushState(null, '', next);
    },
    [router, toHref],
  );
  const goToQueue = useCallback(
    () => shallowGo('/dashboard/conversations'),
    [shallowGo],
  );

  const onTestDeleted = useCallback(async () => {
    goToQueue();
    await Promise.all([queue.retryLoad(), setup.reload()]);
  }, [goToQueue, queue, setup]);

  const loaded = queue.hasLoadedOnce;
  const searching = search.trim().length > 0;
  const resultsMode = searching || queue.filtersActive;
  const counts = resultsMode ? null : queue.counts;
  const needsYouCount = counts ? counts.needsYou : sections.needsYou.length;
  const inProgressCount = counts ? counts.inProgress : sections.inProgress.length;
  const finishedCount = sections.finished.length;
  const nothingToShow =
    loaded &&
    needsYouCount === 0 &&
    inProgressCount === 0 &&
    finishedCount === 0 &&
    sections.results.length === 0;

  const tabItems: Record<QueueTab, QueueItemDto[]> = {
    needsYou: sections.needsYou,
    inProgress: sections.inProgress,
    finished: sections.finished,
  };
  const owningTab = routeSelectedId
    ? QUEUE_TABS.find((key) => tabItems[key].some((item) => item.id === routeSelectedId))
    : undefined;
  const autoTab: QueueTab =
    needsYouCount > 0
      ? 'needsYou'
      : inProgressCount > 0
        ? 'inProgress'
        : finishedCount > 0
          ? 'finished'
          : 'needsYou';
  const tab = chosenTab ?? owningTab ?? autoTab;
  const tabRows = tabItems[tab];

  const firstInTab = tabRows[0]?.id ?? null;

  const activeId = routeSelectedId ?? (resultsMode ? queue.selectedId : firstInTab);
  const selectedItem = activeId
    ? [...queue.open, ...queue.finished, ...queue.results].find((i) => i.id === activeId)
    : undefined;
  const backAction = useMemo(() => {
    if (!routeSelectedId) return null;
    const customer = selectedItem?.customerName ?? null;
    const title =
      selectedItem?.translatedSubject ?? selectedItem?.subject ?? customer ?? undefined;
    const meta = [selectedItem?.topicName, selectedItem?.subject ? customer : null]
      .filter((v): v is string => !!v)
      .join(' · ');
    return { label: t('backToQueue'), title, meta: meta || undefined, onBack: goToQueue };
  }, [routeSelectedId, selectedItem, goToQueue, t]);
  useProvideMobileBack(backAction);

  useEffect(() => {
    if (routeSelectedId || resultsMode || !loaded || !firstInTab) return;
    if (!window.matchMedia(SPLIT_BREAKPOINT).matches) return;
    shallowGo(`/dashboard/conversations/${firstInTab}`, true);
  }, [routeSelectedId, resultsMode, loaded, firstInTab, shallowGo]);

  if (queue.loadError && !queue.hasLoadedOnce) {
    return (
      <div className="flex min-h-[70vh] items-center justify-center px-4 py-12 md:px-10">
        <LoadFailed
          {...buildLoadFailedProps(queue.loadError, () => void queue.retryLoad(), queue.retrying)}
        />
      </div>
    );
  }

  if (gate.view === 'loading') return <ConsoleSplitSkeleton grid={split.gridClassName} style={split.style} search />;
  if (gate.view === 'firstRun') return <ConversationsFirstRun setup={gate.setup} />;

  const select = (id: string) => shallowGo(`/dashboard/conversations/${id}`);

  const renderRows = (items: QueueItemDto[]) =>
    items.map((item) => (
      <ConversationRow
        key={item.id}
        item={item}
        active={item.id === activeId}
        viewerUserId={viewerUserId}
        onSelect={() => select(item.id)}
      />
    ));

  const changeTab = (next: QueueTab) => {
    setChosenTab(next);
    const first = tabItems[next][0];
    if (first && window.matchMedia(SPLIT_BREAKPOINT).matches) select(first.id);
    else goToQueue();
  };

  return (
    <div className={cn('grid h-full min-h-0 grid-cols-1', split.gridClassName)} style={split.style}>
      <section
        className={cn(
          'relative flex min-h-0 flex-col border-r border-rule-soft max-md:overflow-y-auto dark:border-rule-on-dark',
          routeSelectedId ? 'max-md:hidden' : '',
        )}
      >
        <ConsoleListHeader title={t('eyebrow')}>
          <div className="flex items-stretch gap-2">
            <ConsoleSearchInput
              value={search}
              onChange={setSearch}
              placeholder={t('searchPlaceholder')}
              label={t('searchLabel')}
            />
            <ConversationFiltersTrigger
              filters={filters}
              open={filtersOpen}
              onToggle={() => setFiltersOpen((v) => !v)}
            />
          </div>
          <ConversationFiltersReceipt
            filters={filters}
            topics={topics}
            onChange={setFilters}
            contactName={contactName}
            onClear={() => setFilters(DEFAULT_QUEUE_FILTERS)}
          />
        </ConsoleListHeader>
        {resultsMode ? (
          <div className="shrink-0 border-b border-rule-soft dark:border-rule-on-dark" />
        ) : (
          <ConsolePillTabs
            label={t('tabsLabel')}
            value={tab}
            onChange={changeTab}
            tabs={[
              { value: 'needsYou', label: t('tabNeedsYou'), count: needsYouCount },
              { value: 'inProgress', label: t('tabInProgress'), count: inProgressCount },
              { value: 'finished', label: t('tabFinished'), count: finishedCount },
            ]}
          />
        )}
        {filtersOpen ? (
          <ConversationFiltersPanel filters={filters} topics={topics} onChange={setFilters} />
        ) : null}
        <ul className="pb-6 md:min-h-0 md:flex-1 md:overflow-y-auto">
          {!loaded ? <ConsoleRowsSkeleton /> : null}
          {nothingToShow ? (
            <ConsoleListEmpty
              title={
                queue.filtersActive
                  ? t('filters.emptyFilteredTitle')
                  : search
                    ? t('emptySearchTitle')
                    : t('emptyTitle')
              }
              body={
                queue.filtersActive
                  ? t('filters.emptyFilteredBody')
                  : search
                    ? t('emptySearchBody')
                    : t('emptyBody')
              }
              tone={queue.filtersActive || search ? 'quiet' : 'welcome'}
            />
          ) : null}
          {resultsMode && sections.results.length > 0 ? (
            <>
              <ConsoleSectionLabel>
                {t('filters.results', { count: sections.results.length })}
              </ConsoleSectionLabel>
              {renderRows(sections.results)}
            </>
          ) : null}
          {!resultsMode && loaded && !nothingToShow ? (
            tabRows.length > 0 ? (
              renderRows(tabRows)
            ) : (
              <ConsoleListEmpty
                tone="welcome"
                title={t.rich(TAB_EMPTY_TITLE[tab], {
                  em: (chunks) => <em className="not-italic">{chunks}</em>,
                })}
                body={t(TAB_EMPTY[tab])}
              />
            )
          ) : null}
          {queue.hasMore && (resultsMode || tab !== 'finished') ? (
            <li className="flex justify-center border-b border-rule-soft px-5 py-3 dark:border-rule-on-dark">
              <Button
                variant="outline"
                size="sm"
                disabled={queue.loadingMore}
                onClick={() => void queue.loadMore()}
              >
                {tCommon('loadMore')}
              </Button>
            </li>
          ) : null}
        </ul>
        <ConsoleSplitHandle split={split} />
      </section>

      <div
        className={cn('min-h-0 min-w-0 grid-cols-[minmax(0,1fr)]', routeSelectedId ? 'grid' : 'hidden md:grid')}
      >
        {activeId ? (
          <ConversationPane
            selectedId={activeId}
            item={selectedItem}
            detail={queue.details[activeId]}
            controller={queue}
            viewerUserId={viewerUserId}
            onTestDeleted={onTestDeleted}
          />
        ) : (
          <ConsolePanePlaceholder>
            {(resultsMode ? sections.results.length : tabRows.length) > 0 ? t('selectEmpty') : null}
          </ConsolePanePlaceholder>
        )}
      </div>
    </div>
  );
}
