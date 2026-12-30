'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { cn } from '@getmunin/ui';
import { LoadFailed } from '../components/load-failed';
import { useInboxLoadFailedProps } from '../lib/use-load-failed-props';
import { useOrgHref, usePathname, useRouter } from '../i18n-navigation';
import { useInboxData } from '../components/dashboard/inbox-data';
import { ScheduledCancelDialog } from '../components/dashboard/scheduled-cancel-dialog';
import {
  orderedReviewEntries,
  nextAfterDecision,
  resolveReviewFirstRun,
  reviewEntryIds,
  type ReviewDecisionOutcome,
  type ReviewOrder,
} from '../components/dashboard/review-queue';
import {
  ReviewCmsGroupPane,
  type ReviewDecideOptions,
} from '../components/dashboard/review-cms-group-pane';
import {
  ReviewDecisionNotice,
  type ReviewDecisionNoticeValue,
} from '../components/dashboard/review-decision-notice';
import type { QueueItem } from '../components/dashboard/queue-panes/types';
import { ReviewGroupRow, ReviewRow } from '../components/dashboard/review-row';
import { ReviewKbPane } from '../components/dashboard/review-kb-pane';
import { ReviewBlockingPane } from '../components/dashboard/review-blocking-pane';
import { ReviewDecidedRow } from '../components/dashboard/review-decided-row';
import { decidedTitle } from '../components/dashboard/review-decided-labels';
import { groupDecided } from '../components/dashboard/review-decided-groups';
import { ReviewDecidedPane } from '../components/dashboard/review-decided-pane';
import { ReviewScheduledRow } from '../components/dashboard/review-scheduled-row';
import { ReviewScheduledPane } from '../components/dashboard/review-scheduled-pane';
import { useReviewDecided } from '../components/dashboard/review-decided';
import { useProvideMobileBack } from '../shells/mobile-back';
import {
  ConsoleSplitHandle,
  useConsoleSplit,
  ConsoleListHeader,
  ConsolePillTabs,
  ConsoleSortToggle,
} from '../components/console-split';
import { ConsoleLoadMore } from '../components/console-list';
import { ConsoleListEmpty } from '../components/console-empty';
import { ConsoleRowsSkeleton, ConsoleSplitSkeleton } from '../components/console-skeleton';
import { ReviewFirstRun, useFirstRunGate } from '../components/first-run';

const ROOT = '/dashboard/review';
const SPLIT_BREAKPOINT = '(min-width: 768px)';

type ReviewTab = 'waiting' | 'scheduled' | 'decided';

export function ReviewPage({ selectedId = null }: { selectedId?: string | null }) {
  const t = useTranslations('dashboard.console.review');
  const locale = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const [order, setOrder] = useState<ReviewOrder>('oldest');
  const inbox = useInboxData(order);
  const decisions = useReviewDecided();
  const buildLoadFailedProps = useInboxLoadFailedProps();
  const toHref = useOrgHref();
  const { setActiveQueueItem, setActiveScheduledItem } = inbox;

  const isDesktop = useIsDesktopSplit();

  const onListRoute = pathname === ROOT || pathname === `${ROOT}/`;
  const urlSelectedId =
    pathname.match(/^\/dashboard\/review\/([^/]+)\/?$/)?.[1] ?? (onListRoute ? null : selectedId);

  const waiting = inbox.queue;
  const waitingEntries = useMemo(
    () => orderedReviewEntries(waiting, locale, order),
    [waiting, locale, order],
  );
  const recentDecisions = decisions.items;
  const decidedEntries = useMemo(
    () => groupDecided(recentDecisions, (item) => decidedTitle(item, t)),
    [recentDecisions, t],
  );
  const [openDecidedGroup, setOpenDecidedGroup] = useState<string | null>(null);
  const [closedDecidedGroup, setClosedDecidedGroup] = useState<string | null>(null);

  const scheduled = inbox.scheduled;

  const idsByTab: Record<ReviewTab, string[]> = useMemo(
    () => ({
      waiting: reviewEntryIds(waitingEntries),
      scheduled: scheduled.map((s) => s.id),
      decided: recentDecisions.map((d) => d.id),
    }),
    [waitingEntries, scheduled, recentDecisions],
  );
  const waitingCount = inbox.waitingTotal;

  const [handoff, setHandoff] = useState<{
    from: string;
    to: string | null;
    settled: boolean;
  } | null>(null);
  const inFlightRef = useRef<string | null>(null);
  const handingOff =
    handoff !== null &&
    urlSelectedId === handoff.from &&
    (handoff.settled || !idsByTab.waiting.includes(handoff.from));
  const routeSelectedId = handingOff ? handoff.to : urlSelectedId;
  const [notice, setNotice] = useState<ReviewDecisionNoticeValue | null>(null);
  const [arrival, setArrival] = useState<{
    id: string;
    from: string;
    direction: 'down' | 'up';
  } | null>(null);

  useEffect(() => {
    if (arrival && routeSelectedId !== arrival.id && routeSelectedId !== arrival.from) {
      setArrival(null);
    }
  }, [arrival, routeSelectedId]);

  useEffect(() => {
    if (handoff && urlSelectedId !== handoff.from) {
      inFlightRef.current = null;
      setHandoff(null);
    }
  }, [handoff, urlSelectedId]);

  useEffect(() => {
    if (notice && routeSelectedId !== notice.shownOn) setNotice(null);
  }, [notice, routeSelectedId]);


  const shallowGo = useCallback(
    (path: string, replace = false) => {
      const { pathname: full } = window.location;
      const cut = full.indexOf(toHref(ROOT));
      if (cut < 0) {
        router.push(path);
        return;
      }
      const url = full.slice(0, cut) + toHref(path);
      if (replace) window.history.replaceState(null, '', url);
      else window.history.pushState(null, '', url);
    },
    [router, toHref],
  );
  const goToList = useCallback(() => shallowGo(ROOT), [shallowGo]);
  const select = useCallback(
    (id: string, replace = false) => shallowGo(`${ROOT}/${id}`, replace),
    [shallowGo],
  );

  const activeId = routeSelectedId;
  const selectedWaiting = activeId ? waiting.find((item) => item.id === activeId) : undefined;
  const selectedCandidate = selectedWaiting?.kind === 'kb' ? selectedWaiting : undefined;
  const selectedBlocking = selectedWaiting?.kind === 'kb' ? undefined : selectedWaiting;
  const selectedGroup =
    selectedBlocking?.kind === 'cms'
      ? waitingEntries.flatMap((entry) =>
          entry.type === 'group' && entry.group.members.some((m) => m.id === selectedBlocking.id)
            ? [entry.group]
            : [],
        )[0]
      : undefined;
  const selectedScheduled = activeId ? scheduled.find((s) => s.id === activeId) : undefined;
  const selectedDecision = activeId ? recentDecisions.find((d) => d.id === activeId) : undefined;

  useEffect(() => {
    setActiveQueueItem(selectedBlocking ?? null);
  }, [selectedBlocking, setActiveQueueItem]);

  useEffect(() => {
    setActiveScheduledItem(selectedScheduled ?? null);
  }, [selectedScheduled, setActiveScheduledItem]);

  const listLoaded = inbox.hasLoadedOnce && decisions.hasLoadedOnce;
  const nothingToReview =
    waiting.length === 0 &&
    scheduled.length === 0 &&
    recentDecisions.length === 0;
  const split = useConsoleSplit();
  const gate = useFirstRunGate({
    firstRun: (setup) =>
      resolveReviewFirstRun(setup.reviewQueue, { loaded: listLoaded, empty: nothingToReview }),
  });
  const owningTab = useMemo(() => {
    if (!routeSelectedId) return null;
    const found = (['waiting', 'scheduled', 'decided'] as const).find((key) =>
      idsByTab[key].includes(routeSelectedId),
    );
    return found ?? null;
  }, [routeSelectedId, idsByTab]);

  const [chosenTab, setChosenTab] = useState<ReviewTab>('waiting');
  const tab = owningTab ?? chosenTab;

  useEffect(() => {
    if (owningTab) setChosenTab(owningTab);
  }, [owningTab]);

  const { loadMore, loadingMore } = inbox;
  const canLoadMore = inbox.waitingHasMore || inbox.scheduledHasMore;
  const foundIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (!routeSelectedId) return;
    if (!listLoaded) return;
    if (owningTab) {
      foundIdRef.current = routeSelectedId;
      return;
    }
    if (foundIdRef.current !== routeSelectedId) {
      if (loadingMore) return;
      if (canLoadMore) {
        loadMore();
        return;
      }
    }
    goToList();
  }, [routeSelectedId, owningTab, listLoaded, goToList, loadingMore, canLoadMore, loadMore]);

  const activeIds = idsByTab[tab];
  useEffect(() => {
    if (routeSelectedId) return;
    if (!listLoaded) return;
    if (!isDesktop) return;
    const first = activeIds[0];
    if (!first) return;
    select(first, true);
  }, [routeSelectedId, listLoaded, isDesktop, activeIds, select]);

  const changeTab = useCallback(
    (next: ReviewTab) => {
      setChosenTab(next);
      goToList();
    },
    [goToList],
  );

  const backAction = useMemo(() => {
    if (!routeSelectedId) return null;
    const title =
      selectedBlocking?.title ??
      selectedCandidate?.title ??
      selectedScheduled?.title ??
      (selectedDecision ? decidedTitle(selectedDecision, t) : undefined);
    return { label: t('backToList'), title, onBack: goToList };
  }, [
    routeSelectedId,
    selectedBlocking,
    selectedCandidate,
    selectedScheduled,
    selectedDecision,
    goToList,
    t,
  ]);
  useProvideMobileBack(backAction);

  if (inbox.loadError && !inbox.hasLoadedOnce) {
    return (
      <div className="flex min-h-[70vh] items-center justify-center px-4 py-12 md:px-10">
        <LoadFailed
          {...buildLoadFailedProps(inbox.loadError, () => void inbox.retryLoad(), inbox.retrying)}
        />
      </div>
    );
  }

  if (gate.view === 'loading') return <ConsoleSplitSkeleton grid={split.gridClassName} style={split.style} />;
  if (gate.view === 'firstRun') {
    return <ReviewFirstRun setup={gate.setup} decidedCount={decisions.items.length} />;
  }

  const decide =
    (decided: QueueItem) =>
    (
      outcome: ReviewDecisionOutcome,
      run: () => Promise<boolean>,
      options: ReviewDecideOptions = {},
    ): Promise<boolean> => {
      const next =
        options.next !== undefined
          ? options.next
          : nextAfterDecision(idsByTab.waiting, decided.id);
      const abandon = () => {
        if (inFlightRef.current !== decided.id) return;
        inFlightRef.current = null;
        setHandoff(null);
        setArrival(null);
      };
      inFlightRef.current = decided.id;
      setHandoff({ from: decided.id, to: next, settled: false });
      setArrival(
        next && !options.withinGroup
          ? {
              id: next,
              from: decided.id,
              direction:
                idsByTab.waiting.indexOf(next) > idsByTab.waiting.indexOf(decided.id)
                  ? 'down'
                  : 'up',
            }
          : null,
      );
      const result = run();
      void result.then((ok) => {
        if (inFlightRef.current !== decided.id) return;
        if (!ok) {
          abandon();
          return;
        }
        void decisions.reload();
        setHandoff({ from: decided.id, to: next, settled: true });
        setNotice({
          id: decided.id,
          kind: decided.kind,
          title: options.title ?? decided.title,
          outcome,
          platform: decided.kind === 'social' ? decided.raw.platform : null,
          languages: options.languages ?? null,
          shownOn: next,
        });
        if (next) select(next, true);
        else shallowGo(ROOT, true);
      }, abandon);
      return result;
    };
  const viewDecided = (id: string) => select(id);
  const expireNotice = () => setNotice(null);
  const arrived = arrival !== null && activeId === arrival.id;

  return (
    <div className={cn('grid h-full min-h-0 grid-cols-1', split.gridClassName)} style={split.style}>
      <section
        className={cn(
          'relative flex min-h-0 flex-col border-r border-rule-soft max-md:overflow-y-auto dark:border-rule-on-dark',
          routeSelectedId ? 'max-md:hidden' : '',
        )}
      >
        <ConsoleListHeader title={t('eyebrow')} />

        <ConsolePillTabs
          label={t('tabsLabel')}
          value={tab}
          onChange={changeTab}
          tabs={[
            { value: 'waiting', label: t('tabWaiting'), count: waitingCount },
            { value: 'scheduled', label: t('tabScheduled'), count: inbox.scheduledTotal },
            { value: 'decided', label: t('tabDecided') },
          ]}
          aside={
            tab === 'waiting' && waitingCount > 1 ? (
              <ConsoleSortToggle
                label={t(order === 'oldest' ? 'sortOldestFirst' : 'sortNewestFirst')}
                hint={t(order === 'oldest' ? 'showNewestFirst' : 'showOldestFirst')}
                onToggle={() => setOrder(order === 'oldest' ? 'newest' : 'oldest')}
              />
            ) : undefined
          }
        />

        <ReviewDecisionNotice
          notice={routeSelectedId ? null : notice}
          onView={viewDecided}
          onExpire={expireNotice}
          className="shrink-0 md:hidden"
        />

        <div className="flex min-h-0 flex-col md:flex-1">
          {tab === 'waiting' ? (
            <div role="tabpanel" className="md:min-h-0 md:flex-1 md:overflow-y-auto">
              <ul className="pb-6">
                {!listLoaded ? (
                  <ConsoleRowsSkeleton />
                ) : (
                  <>
                    {waitingEntries.length === 0 ? (
                      <ConsoleListEmpty
                        tone="welcome"
                        title={t.rich('title', {
                          em: (chunks) => <em className="not-italic">{chunks}</em>,
                        })}
                        body={t('lede')}
                      />
                    ) : null}
                    {waitingEntries.map((entry) =>
                      entry.type === 'group' ? (
                        <ReviewGroupRow
                          key={`group-${entry.group.groupId}`}
                          group={entry.group}
                          active={entry.group.members.some((m) => m.id === activeId)}
                          onSelect={() => {
                            const first = entry.group.members[0];
                            if (first && !entry.group.members.some((m) => m.id === activeId)) {
                              select(first.id);
                            }
                          }}
                        />
                      ) : (
                        <ReviewRow
                          key={`${entry.item.kind}-${entry.item.id}`}
                          item={entry.item}
                          active={entry.item.id === activeId}
                          onSelect={() => select(entry.item.id)}
                        />
                      ),
                    )}
                    {inbox.waitingHasMore ? (
                      <ConsoleLoadMore loading={loadingMore} onLoadMore={loadMore} />
                    ) : null}
                  </>
                )}
              </ul>
            </div>
          ) : null}

          {tab === 'scheduled' ? (
            <div role="tabpanel" className="md:min-h-0 md:flex-1 md:overflow-y-auto">
              <ul className="pb-6">
                {!listLoaded ? (
                  <ConsoleRowsSkeleton rows={3} />
                ) : scheduled.length === 0 ? (
                  <ConsoleListEmpty
                    tone="welcome"
                    title={t('emptyScheduledTitle')}
                    body={t('emptyScheduledBody')}
                  />
                ) : (
                  <>
                    {scheduled.map((item) => (
                      <ReviewScheduledRow
                        key={`${item.kind}-${item.id}`}
                        item={item}
                        active={item.id === activeId}
                        onSelect={() => select(item.id)}
                      />
                    ))}
                    {inbox.scheduledHasMore ? (
                      <ConsoleLoadMore loading={loadingMore} onLoadMore={loadMore} />
                    ) : null}
                  </>
                )}
              </ul>
            </div>
          ) : null}

          {tab === 'decided' ? (
            <div role="tabpanel" className="md:min-h-0 md:flex-1 md:overflow-y-auto">
              <ul className="pb-6">
                {!listLoaded ? (
                  <ConsoleRowsSkeleton rows={3} />
                ) : recentDecisions.length === 0 ? (
                  <ConsoleListEmpty
                    tone="welcome"
                    title={t('emptyDecidedTitle')}
                    body={t('emptyDecidedBody')}
                  />
                ) : (
                  decidedEntries.map((entry) => {
                    if (entry.type === 'item') {
                      return (
                        <ReviewDecidedRow
                          key={entry.item.id}
                          item={entry.item}
                          active={entry.item.id === activeId}
                          onSelect={() => select(entry.item.id)}
                        />
                      );
                    }
                    const lead = entry.items[0]!;
                    const open =
                      openDecidedGroup === entry.key ||
                      (closedDecidedGroup !== entry.key &&
                        entry.items.some((member) => member.id === activeId));
                    return (
                      <li key={entry.key} className="contents">
                        <ul>
                          <ReviewDecidedRow
                            item={lead}
                            count={entry.items.length}
                            expanded={open}
                            active={!open && lead.id === activeId}
                            onSelect={() => {
                              if (open) {
                                setOpenDecidedGroup(null);
                                setClosedDecidedGroup(entry.key);
                                return;
                              }
                              setOpenDecidedGroup(entry.key);
                              setClosedDecidedGroup(null);
                              select(lead.id);
                            }}
                          />
                          {open
                            ? entry.items.map((member) => (
                                <ReviewDecidedRow
                                  key={member.id}
                                  item={member}
                                  nested
                                  active={member.id === activeId}
                                  onSelect={() => select(member.id)}
                                />
                              ))
                            : null}
                        </ul>
                      </li>
                    );
                  })
                )}
              </ul>
            </div>
          ) : null}
        </div>
        <ConsoleSplitHandle split={split} />
      </section>

      <div
        className={cn(
          'min-h-0 min-w-0 grid-cols-[minmax(0,1fr)] grid-rows-[auto_minmax(0,1fr)]',
          routeSelectedId ? 'grid' : 'hidden md:grid',
        )}
      >
        <ReviewDecisionNotice notice={notice} onView={viewDecided} onExpire={expireNotice} />
        <div
          key={arrived ? `arrived:${arrival.from}` : 'pane'}
          className={cn(
            'grid min-h-0 min-w-0 grid-cols-[minmax(0,1fr)] grid-rows-[minmax(0,1fr)]',
            arrived &&
              (arrival.direction === 'down' ? 'animate-arrive-down' : 'animate-arrive-up'),
          )}
        >
        {!activeId ? (
          <section className="hidden min-h-0 flex-col bg-paper md:flex dark:bg-background">
            {activeIds.length > 0 ? (
              <span className="p-8 text-base text-ink-mute dark:text-foreground/60">
                {t('selectEmpty')}
              </span>
            ) : null}
          </section>
        ) : selectedBlocking?.kind === 'cms' && selectedGroup ? (
          <ReviewCmsGroupPane
            group={selectedGroup}
            item={selectedBlocking}
            controller={inbox}
            waitingIds={idsByTab.waiting}
            decide={decide(selectedBlocking)}
            onSelect={(id) => select(id, true)}
          />
        ) : selectedBlocking ? (
          <ReviewBlockingPane
            item={selectedBlocking}
            controller={inbox}
            decide={decide(selectedBlocking)}
          />
        ) : selectedScheduled ? (
          <ReviewScheduledPane item={selectedScheduled} controller={inbox} />
        ) : selectedDecision ? (
          <ReviewDecidedPane item={selectedDecision} controller={decisions} />
        ) : (
          <ReviewKbPane
            item={selectedCandidate}
            pending={selectedCandidate ? inbox.isPending(selectedCandidate.id) : false}
            actionError={inbox.queueActionError}
            onClearActionError={inbox.clearQueueActionError}
            onPublish={() => {
              if (selectedCandidate) {
                void decide(selectedCandidate)('approved', () =>
                  inbox.approveQueue(selectedCandidate),
                );
              }
            }}
            onDismiss={() => {
              if (selectedCandidate) {
                void decide(selectedCandidate)('dismissed', () =>
                  inbox.dismissQueue(selectedCandidate),
                );
              }
            }}
          />
        )}
        </div>
      </div>

      <ScheduledCancelDialog controller={inbox} />
    </div>
  );
}

function useIsDesktopSplit(): boolean {
  const [isDesktop, setIsDesktop] = useState(false);

  useEffect(() => {
    const query = window.matchMedia(SPLIT_BREAKPOINT);
    const sync = () => setIsDesktop(query.matches);
    sync();
    query.addEventListener('change', sync);
    return () => query.removeEventListener('change', sync);
  }, []);

  return isDesktop;
}
