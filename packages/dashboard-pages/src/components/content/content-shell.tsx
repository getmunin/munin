'use client';

import { useState, type ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import { Button, cn } from '@getmunin/ui';
import { ConsoleListHeader, ConsoleSplitHandle, type ConsoleSplit } from '../console-split';
import { ConsoleRowsSkeleton } from '../console-skeleton';
import { ConsoleSectionLabel } from '../console-section-label';
import { ConsoleListEmpty } from '../console-empty';
import {
  ConsoleFiltersPanel,
  ConsoleFiltersReceipt,
  ConsoleFiltersTrigger,
  type ConsoleFilterToken,
} from '../console-filters';

export function ContentSplit({
  split,
  selectedId,
  header,
  list,
  pane,
}: {
  split: ConsoleSplit;
  selectedId: string | null;
  header: ReactNode;
  list: ReactNode;
  pane: ReactNode;
}) {
  return (
    <div className={cn('grid h-full min-h-0 grid-cols-1', split.gridClassName)} style={split.style}>
      <section
        className={cn(
          'relative flex min-h-0 flex-col border-r border-rule-soft max-md:overflow-y-auto dark:border-rule-on-dark',
          selectedId ? 'max-md:hidden' : '',
        )}
      >
        {header}
        {list}
        <ConsoleSplitHandle split={split} />
      </section>
      <div
        className={cn(
          'min-h-0 min-w-0 grid-cols-[minmax(0,1fr)]',
          selectedId ? 'grid' : 'hidden md:grid',
        )}
      >
        {pane}
      </div>
    </div>
  );
}

export function ContentList({
  busy,
  loaded,
  countLabel,
  countNote,
  empty,
  hasMore,
  loadingMore,
  onLoadMore,
  children,
}: {
  busy: boolean;
  loaded: boolean;
  countLabel: string | null;
  countNote?: ReactNode;
  empty: { title: string; body: string; tone?: 'quiet' | 'welcome' } | null;
  hasMore: boolean;
  loadingMore: boolean;
  onLoadMore: () => void;
  children: ReactNode;
}) {
  const tCommon = useTranslations('common');
  return (
    <ul
      aria-busy={busy}
      className="relative pb-6 md:min-h-0 md:flex-1 md:overflow-y-auto"
    >
      {!loaded ? <ConsoleRowsSkeleton /> : null}
      {loaded && countLabel ? (
        <ConsoleSectionLabel note={countNote}>{countLabel}</ConsoleSectionLabel>
      ) : null}
      {loaded && empty ? (
        <ConsoleListEmpty title={empty.title} body={empty.body} tone={empty.tone} />
      ) : null}
      {children}
      {hasMore ? (
        <li className="flex justify-center border-b border-rule-soft px-5 py-3 dark:border-rule-on-dark">
          <Button variant="outline" size="sm" disabled={loadingMore} onClick={onLoadMore}>
            {tCommon('loadMore')}
          </Button>
        </li>
      ) : null}
    </ul>
  );
}

export function ContentPanePlaceholder({ children }: { children: ReactNode }) {
  return (
    <section className="hidden min-h-0 flex-col items-start bg-paper p-8 md:flex dark:bg-background">
      <span className="text-[13px] font-medium text-ink-label">{children}</span>
    </section>
  );
}

export function RowGlyph({ children }: { children: ReactNode }) {
  return (
    <span
      aria-hidden
      className="flex size-9 shrink-0 items-center justify-center rounded-full bg-paper-deep text-ink dark:bg-white/[0.08] dark:text-foreground"
    >
      {children}
    </span>
  );
}

export function ReadOnlyHint() {
  const t = useTranslations('dashboard.content');
  return (
    <p className="border-t border-rule-soft px-5 py-4 text-[13px] text-ink-mute md:px-7 dark:border-rule-on-dark">
      {t('readOnlyHint')}
    </p>
  );
}

export function ContentGone({ children }: { children: ReactNode }) {
  return (
    <section
      className="flex min-h-0 flex-col items-start bg-paper p-8 dark:bg-background"
      role="status"
    >
      <span className="text-[14.5px] text-ink-mute">{children}</span>
    </section>
  );
}

export function ContentHeader({
  title,
  tabs,
  search,
  filters,
}: {
  title: string;
  tabs: ReactNode;
  search: ReactNode;
  filters?: { tokens: ConsoleFilterToken[]; onClear: () => void; panel: ReactNode };
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <ConsoleListHeader title={title}>
        <div className="flex items-stretch gap-2">
          {search}
          {filters ? (
            <ConsoleFiltersTrigger
              active={filters.tokens.length > 0}
              open={open}
              onToggle={() => setOpen((v) => !v)}
            />
          ) : null}
        </div>
        {filters ? <ConsoleFiltersReceipt tokens={filters.tokens} onClear={filters.onClear} /> : null}
      </ConsoleListHeader>
      {tabs}
      {filters && open ? <ConsoleFiltersPanel>{filters.panel}</ConsoleFiltersPanel> : null}
    </>
  );
}

export function useEditorName() {
  const t = useTranslations('dashboard.content.editor');
  return (editor: { type: 'agent' | 'user'; name: string | null } | undefined) =>
    editor?.type === 'user' ? (editor.name ?? t('person')) : t('agent');
}
