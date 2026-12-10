'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
import { api } from '../api';
import { useOrgHref, usePathname, useRouter } from '../i18n-navigation';
import { useConsoleSplit } from '../components/console-split';
import { ConsoleSearchInput } from '../components/console-search-input';
import { ConsoleFilterField } from '../components/console-filters';
import { LoadFailed } from '../components/load-failed';
import {
  ConsoleHeader,
  ConsoleList,
  ConsolePanePlaceholder,
  ConsoleSplitView,
} from '../components/console-list';
import { ContactPane } from '../components/contacts/contact-pane';
import { ContactRow } from '../components/contacts/contact-row';
import { ContactSortSelect } from '../components/contacts/contact-sort';
import {
  CONTACT_REACH,
  WAITING_ON,
  type ContactDirectoryHead,
  type ContactRow as Row,
  type SegmentOption,
} from '../components/contacts/types';
import { usePagedList } from '../lib/use-paged-list';
import { useConsoleEvents, useRefreshOnFocus } from '../lib/use-console-events';
import { CONTACT_LIST_EVENT_PREFIXES } from '../lib/contact-events';
import { useQueryState, useSearchTerm } from '../lib/use-query-state';
import { useSettingsLoadFailedProps } from '../lib/use-load-failed-props';
import {
  CONTACT_QUERY_KEYS,
  CONTACTS_BASE,
  contactPath,
  contactsListPath,
  parseContactId,
  readContactFilters,
} from '../lib/contacts-route';
import { useProvideMobileBack } from '../shells/mobile-back';

const SPLIT_BREAKPOINT = '(min-width: 768px)';

function useSegments(): SegmentOption[] {
  const [segments, setSegments] = useState<SegmentOption[]>([]);
  useEffect(() => {
    let cancelled = false;
    void api<{ items: SegmentOption[] }>('/v1/crm/segments')
      .then((res) => {
        if (!cancelled) setSegments(res.items);
      })
      .catch(() => {
        if (!cancelled) setSegments([]);
      });
    return () => {
      cancelled = true;
    };
  }, []);
  return segments;
}

export function ContactsPage({ selectedId = null }: { selectedId?: string | null }) {
  const t = useTranslations('dashboard.contacts');
  const router = useRouter();
  const pathname = usePathname();
  const toHref = useOrgHref();
  const split = useConsoleSplit();
  const buildLoadFailedProps = useSettingsLoadFailedProps();
  const routeSelectedId =
    parseContactId(pathname) ?? (pathname.startsWith(CONTACTS_BASE) ? null : selectedId);
  const [wide, setWide] = useState(false);

  useEffect(() => {
    const media = window.matchMedia(SPLIT_BREAKPOINT);
    const sync = () => setWide(media.matches);
    sync();
    media.addEventListener('change', sync);
    return () => media.removeEventListener('change', sync);
  }, []);

  const go = useCallback(
    (path: string, replace = false) => {
      const { pathname: full, search } = window.location;
      const cut = full.indexOf(toHref(CONTACTS_BASE));
      if (cut < 0) {
        if (replace) router.replace(`${path}${search}`);
        else router.push(`${path}${search}`);
        return;
      }
      const next = `${full.slice(0, cut)}${toHref(path)}${search}`;
      if (replace) window.history.replaceState(null, '', next);
      else window.history.pushState(null, '', next);
    },
    [router, toHref],
  );

  const goToList = useCallback(() => go(contactPath()), [go]);
  const backAction = useMemo(
    () => (routeSelectedId ? { label: t('backToList'), onBack: goToList } : null),
    [routeSelectedId, goToList, t],
  );
  useProvideMobileBack(backAction);

  const segments = useSegments();
  const [query, setQuery] = useQueryState(CONTACT_QUERY_KEYS);
  const commitSearch = useCallback((q: string | null) => setQuery({ q }), [setQuery]);
  const search = useSearchTerm(query?.q, commitSearch);
  const filters = query ? readContactFilters(query) : null;
  const path = useMemo(
    () => (query ? contactsListPath(readContactFilters(query), search.term) : null),
    [query, search.term],
  );
  const list = usePagedList<Row, ContactDirectoryHead>(path);
  useRefreshOnFocus(list.refresh);
  useConsoleEvents(CONTACT_LIST_EVENT_PREFIXES, list.refresh);

  const firstId = list.items[0]?.id ?? null;
  useEffect(() => {
    if (!wide || routeSelectedId || !list.settled || !firstId) return;
    go(contactPath(firstId), true);
  }, [wide, routeSelectedId, list.settled, firstId, go]);

  if (list.error && !list.loaded) {
    return (
      <div className="flex min-h-[70vh] items-center justify-center px-4 py-12 md:px-10">
        <LoadFailed {...buildLoadFailedProps('contacts', list.error, list.retry, list.retrying)} />
      </div>
    );
  }

  const segment = filters?.segment ?? '';
  const status = filters?.status ?? '';
  const waiting = filters?.waiting ?? '';
  const company = filters?.company ?? '';
  const sort = filters?.sort ?? 'updated';
  const head = list.head;
  const companyName = head?.company?.name ?? null;
  const filtering = Boolean(segment || status || waiting || company || search.term);

  const header = (
    <ConsoleHeader
      title={t('title')}
      tabs={null}
      search={
        <ConsoleSearchInput
          value={search.draft}
          onChange={search.setDraft}
          placeholder={t('searchPlaceholder')}
          label={t('searchLabel')}
        />
      }
      filters={{
        tokens: [
          ...(company
            ? [
                {
                  key: 'company',
                  dimension: t('filters.company'),
                  value: companyName ?? '…',
                  onRemove: () => setQuery({ company: null }),
                },
              ]
            : []),
          ...(segment
            ? [
                {
                  key: 'segment',
                  dimension: t('filters.segment'),
                  value: segments.find((s) => s.id === segment)?.name ?? '…',
                  onRemove: () => setQuery({ segment: null }),
                },
              ]
            : []),
          ...(status
            ? [
                {
                  key: 'status',
                  dimension: t('filters.status'),
                  value: t(`reach.${status}`),
                  onRemove: () => setQuery({ status: null }),
                },
              ]
            : []),
          ...(waiting
            ? [
                {
                  key: 'waiting',
                  dimension: t('filters.waiting'),
                  value: t(`waiting.${waiting}`),
                  onRemove: () => setQuery({ waiting: null }),
                },
              ]
            : []),
        ],
        onClear: () => setQuery({ segment: null, status: null, waiting: null, company: null }),
        panel: (
          <>
            <ConsoleFilterField
              label={t('filters.segment')}
              value={segment}
              onChange={(value) => setQuery({ segment: value || null })}
              wide
            >
              <option value="">{t('filters.allSegments')}</option>
              {segments.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </ConsoleFilterField>
            <ConsoleFilterField
              label={t('filters.status')}
              value={status}
              onChange={(value) => setQuery({ status: value || null })}
            >
              <option value="">{t('filters.allStatuses')}</option>
              {CONTACT_REACH.map((reach) => (
                <option key={reach} value={reach}>
                  {t(`reach.${reach}`)}
                </option>
              ))}
            </ConsoleFilterField>
            <ConsoleFilterField
              label={t('filters.waiting')}
              value={waiting}
              onChange={(value) => setQuery({ waiting: value || null })}
            >
              <option value="">{t('filters.anyWaiting')}</option>
              {WAITING_ON.map((side) => (
                <option key={side} value={side}>
                  {t(`waiting.${side}`)}
                </option>
              ))}
            </ConsoleFilterField>
          </>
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
          ? { title: t('emptyFilteredTitle'), body: t('emptyFilteredBody') }
          : { title: t('emptyTitle'), body: t('emptyBody'), tone: 'welcome' as const };
  const total = head?.total ?? list.items.length;

  return (
    <ConsoleSplitView
      split={split}
      selectedId={routeSelectedId}
      header={header}
      list={
        <ConsoleList
          busy={!list.settled}
          loaded={list.loaded}
          countLabel={list.items.length === 0 ? null : t('count', { count: total })}
          countNote={
            list.items.length > 0 ? (
              <ContactSortSelect
                value={sort}
                onChange={(next) => setQuery({ sort: next === 'updated' ? null : next })}
              />
            ) : null
          }
          empty={empty}
          hasMore={list.nextCursor !== null}
          loadingMore={list.loadingMore}
          onLoadMore={() => void list.loadMore()}
        >
          {list.items.map((contact) => (
            <ContactRow
              key={contact.id}
              contact={contact}
              sort={sort}
              active={contact.id === routeSelectedId}
              onSelect={() => go(contactPath(contact.id))}
              onCompany={(companyId) => setQuery({ company: companyId })}
            />
          ))}
        </ConsoleList>
      }
      pane={
        routeSelectedId ? (
          <ContactPane
            key={routeSelectedId}
            contactId={routeSelectedId}
            onCompany={(companyId) => {
              setQuery({ company: companyId });
              go(contactPath());
            }}
          />
        ) : (
          <ConsolePanePlaceholder>
            {list.items.length > 0 ? t('selectEmpty') : empty?.tone === 'welcome' ? t('selectNone') : null}
          </ConsolePanePlaceholder>
        )
      }
    />
  );
}
