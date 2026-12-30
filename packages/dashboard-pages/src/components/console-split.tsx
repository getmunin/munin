'use client';

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from 'react';
import { ArrowDownUp } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { cn } from '@getmunin/ui';
import {
  SPLIT_LIST_MIN,
  SPLIT_STORAGE_KEY,
  clampSplitWidth,
  keyboardSplitWidth,
  parseStoredSplitWidth,
  splitListMax,
} from '../lib/split-width';

export const CONSOLE_SPLIT_GRID =
  'md:grid-cols-[minmax(300px,360px)_minmax(0,1fr)] lg:grid-cols-[400px_minmax(0,1fr)] 2xl:grid-cols-[440px_minmax(0,1fr)]';

const CUSTOM_SPLIT_GRID =
  'md:grid-cols-[clamp(280px,var(--console-list-width),calc(100%_-_420px))_minmax(0,1fr)]';

export interface ConsoleSplit {
  width: number | null;
  gridClassName: string;
  style: CSSProperties | undefined;
  preview: (width: number) => void;
  commit: (width: number | null) => void;
}

export function useConsoleSplit(): ConsoleSplit {
  const [width, setWidth] = useState<number | null>(null);

  useEffect(() => {
    try {
      setWidth(parseStoredSplitWidth(window.localStorage.getItem(SPLIT_STORAGE_KEY)));
    } catch {
      setWidth(null);
    }
  }, []);

  const commit = useCallback((next: number | null) => {
    setWidth(next);
    try {
      if (next === null) window.localStorage.removeItem(SPLIT_STORAGE_KEY);
      else window.localStorage.setItem(SPLIT_STORAGE_KEY, String(next));
    } catch {
      return;
    }
  }, []);

  return {
    width,
    gridClassName: width === null ? CONSOLE_SPLIT_GRID : CUSTOM_SPLIT_GRID,
    style: width === null ? undefined : ({ '--console-list-width': `${width}px` } as CSSProperties),
    preview: setWidth,
    commit,
  };
}

interface DragState {
  startX: number;
  startWidth: number;
  container: number;
  last: number;
}

export function ConsoleSplitHandle({ split }: { split: ConsoleSplit }) {
  const t = useTranslations('common');
  const ref = useRef<HTMLDivElement>(null);
  const drag = useRef<DragState | null>(null);
  const [dragging, setDragging] = useState(false);
  const [size, setSize] = useState<{ list: number; container: number } | null>(null);

  useEffect(() => {
    const list = ref.current?.parentElement;
    const container = list?.parentElement;
    if (!list || !container) return;
    const measure = () => setSize({ list: list.getBoundingClientRect().width, container: container.clientWidth });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(list);
    observer.observe(container);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!dragging) return;
    const root = document.documentElement;
    const previous = root.style.cursor;
    root.style.cursor = 'col-resize';
    return () => {
      root.style.cursor = previous;
    };
  }, [dragging]);

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || !size) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { startX: event.clientX, startWidth: size.list, container: size.container, last: size.list };
    setDragging(true);
  };

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const state = drag.current;
    if (!state) return;
    state.last = clampSplitWidth(state.startWidth + event.clientX - state.startX, state.container);
    split.preview(state.last);
  };

  const endDrag = () => {
    const state = drag.current;
    if (!state) return;
    drag.current = null;
    setDragging(false);
    split.commit(state.last);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!size) return;
    const next = keyboardSplitWidth(event.key, event.shiftKey, size.list, size.container);
    if (next === null) return;
    event.preventDefault();
    split.commit(next);
  };

  return (
    <div
      ref={ref}
      role="separator"
      aria-orientation="vertical"
      aria-label={t('resizeList')}
      aria-valuemin={SPLIT_LIST_MIN}
      aria-valuemax={size ? splitListMax(size.container) : undefined}
      aria-valuenow={size ? Math.round(size.list) : undefined}
      title={t('resizeListHint')}
      tabIndex={0}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onDoubleClick={() => split.commit(null)}
      onKeyDown={onKeyDown}
      className="group/split absolute inset-y-0 -right-[5px] z-20 hidden w-[9px] cursor-col-resize touch-none outline-none md:block"
    >
      <span
        aria-hidden
        className={cn(
          'absolute inset-y-0 left-1/2 w-[3px] -translate-x-1/2 rounded-full transition-colors duration-fast ease-munin group-hover/split:bg-ink-mute/50 group-focus-visible/split:bg-ring',
          dragging ? 'bg-ink-mute/70' : 'bg-transparent',
        )}
      />
    </div>
  );
}

export function ConsoleListHeader({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <header className={cn('shrink-0 px-5 pt-5', children ? 'pb-3' : 'pb-0')}>
      <h1 className="sr-only">{title}</h1>
      {children}
    </header>
  );
}

export interface ConsolePillTab<T extends string> {
  value: T;
  label: ReactNode;
  count?: number;
}

export function ConsolePillTabs<T extends string>({
  label,
  value,
  onChange,
  tabs,
  aside,
}: {
  label: string;
  value: T;
  onChange: (next: T) => void;
  tabs: ConsolePillTab<T>[];
  aside?: ReactNode;
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (step === 0) return;
    event.preventDefault();
    const nextIndex = (index + step + tabs.length) % tabs.length;
    const next = tabs[nextIndex];
    if (!next) return;
    onChange(next.value);
    refs.current[nextIndex]?.focus();
  };

  return (
    <div className="flex shrink-0 items-center gap-3 border-b border-rule-soft px-5 pb-3.5 [container-type:inline-size] dark:border-rule-on-dark">
      <div role="tablist" aria-label={label} className="-m-1 flex min-w-0 gap-1.5 overflow-x-auto p-1">
        {tabs.map((tab, index) => {
          const selected = tab.value === value;
          return (
            <button
              key={tab.value}
              ref={(el) => {
                refs.current[index] = el;
              }}
              type="button"
              role="tab"
              aria-selected={selected}
              tabIndex={selected ? 0 : -1}
              onClick={() => onChange(tab.value)}
              onKeyDown={(event) => onKeyDown(event, index)}
              className={cn(
                'inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 text-[14.5px] font-medium outline-none transition-colors duration-fast ease-munin focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
                selected
                  ? 'bg-ink text-paper dark:bg-foreground dark:text-background'
                  : 'bg-paper-deep text-ink-soft hover:bg-ink/[0.08] hover:text-ink dark:bg-secondary dark:text-foreground/75 dark:hover:bg-white/[0.1] dark:hover:text-foreground',
              )}
            >
              {tab.label}
              {tab.count !== undefined && tab.count > 0 ? (
                <span
                  className={cn(
                    'font-mono text-[13px] tabular-nums',
                    selected ? 'opacity-70' : 'text-ink-mute dark:text-foreground/55',
                  )}
                >
                  {tab.count}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
      {aside ? <div className="ml-auto shrink-0">{aside}</div> : null}
    </div>
  );
}

export function ConsoleSortToggle({
  label,
  hint,
  onToggle,
}: {
  label: string;
  hint: string;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      title={hint}
      className="-mr-2 inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-full px-2 text-[13px] text-ink-mute outline-none transition-colors duration-fast ease-munin hover:bg-paper-deep hover:text-ink focus-visible:ring-2 focus-visible:ring-ring dark:hover:bg-white/[0.08] dark:hover:text-foreground"
    >
      <span className="sr-only [@container(min-width:24.5rem)]:not-sr-only">{label}</span>
      <ArrowDownUp aria-hidden className="size-3.5" />
    </button>
  );
}
