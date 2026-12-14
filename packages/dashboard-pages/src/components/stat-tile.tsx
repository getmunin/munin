'use client';

import type { ReactNode } from 'react';
import { ArrowDownRight, ArrowUpRight, ChevronRight } from 'lucide-react';
import { cn } from '@getmunin/ui';
import { Figure } from './figure';
import { Skeleton } from './skeleton';
import { Link } from '../i18n-navigation';

export type TrendTone = 'good' | 'bad' | 'neutral';

export interface StatTrend {
  direction: 'up' | 'down';
  tone: TrendTone;
  text: ReactNode;
}

const TREND_TEXT: Record<TrendTone, string> = {
  good: 'text-success',
  bad: 'text-destructive',
  neutral: 'text-ink-mute',
};

const TILE_SURFACE = 'flex flex-col rounded-panel bg-paper-deep px-7 py-6 dark:bg-secondary';
const TILE_LINK =
  'group outline-none transition-colors duration-fast ease-munin hover:bg-paper-deeper focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background dark:hover:bg-white/[0.1]';

export function StatTileGrid({
  columns = 3,
  className,
  children,
}: {
  columns?: 3 | 4;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        'grid grid-cols-1 gap-3 sm:grid-cols-2',
        columns === 4 ? 'xl:grid-cols-4' : 'lg:grid-cols-3',
        className,
      )}
    >
      {children}
    </div>
  );
}

export function StatTile({
  label,
  meta,
  value,
  valueTone = 'neutral',
  trend,
  note,
  sparkline,
  href,
}: {
  label: ReactNode;
  meta?: ReactNode;
  value: ReactNode;
  valueTone?: TrendTone;
  trend?: StatTrend;
  note?: ReactNode;
  sparkline?: { values: number[]; tone: TrendTone };
  href?: string;
}) {
  const Arrow = trend?.direction === 'down' ? ArrowDownRight : ArrowUpRight;
  const body = (
    <>
      <div className="flex items-start justify-between gap-4">
        <p className="min-w-0 pt-1 text-base text-ink-mute">
          {label}
          {meta ? <span className="whitespace-nowrap text-[13px]"> · {meta}</span> : null}
          {href ? (
            <ChevronRight
              aria-hidden
              className="ml-0.5 inline size-4 -translate-y-px align-middle transition-transform duration-fast ease-munin group-hover:translate-x-0.5"
              strokeWidth={2}
            />
          ) : null}
        </p>
        {sparkline ? <Sparkline values={sparkline.values} tone={sparkline.tone} /> : null}
      </div>
      <p
        className={cn(
          'mt-4 font-mono text-[44px] font-medium leading-none tracking-[-0.02em] tabular-nums',
          valueTone === 'neutral' ? 'text-ink dark:text-foreground' : TREND_TEXT[valueTone],
        )}
      >
        <Figure value={value} />
      </p>
      {trend || note ? (
        <p className="mt-4 flex flex-wrap items-center gap-x-1.5 text-[14.5px] text-ink-mute">
          {trend ? (
            <span className={cn('inline-flex items-center gap-1 font-medium', TREND_TEXT[trend.tone])}>
              <Arrow aria-hidden className="size-4" strokeWidth={2} />
              {trend.text}
            </span>
          ) : null}
          {note}
        </p>
      ) : null}
    </>
  );
  if (href) {
    return (
      <Link href={href} className={cn(TILE_SURFACE, TILE_LINK)}>
        {body}
      </Link>
    );
  }
  return <div className={TILE_SURFACE}>{body}</div>;
}

export function StatTileSkeleton({ sparkline = false }: { sparkline?: boolean }) {
  return (
    <div className={cn(TILE_SURFACE, 'gap-3')}>
      <div className="flex justify-between gap-4">
        <Skeleton className="h-4 w-28 bg-paper dark:bg-background" />
        {sparkline ? <Skeleton className="h-[30px] w-[92px] bg-paper dark:bg-background" /> : null}
      </div>
      <Skeleton className="h-11 w-24 bg-paper dark:bg-background" />
      <Skeleton className="h-4 w-44 bg-paper dark:bg-background" />
    </div>
  );
}

function Sparkline({ values, tone }: { values: number[]; tone: TrendTone }) {
  const width = 92;
  const height = 30;
  if (values.length < 2 || values.every((v) => v === 0)) {
    return <div className="h-[30px] w-[92px] shrink-0" aria-hidden="true" />;
  }
  const pad = 3;
  const max = Math.max(...values);
  const min = Math.min(...values);
  const span = max - min || 1;
  const stepX = (width - pad * 2) / (values.length - 1);
  const coords = values.map((v, i) => ({
    x: pad + i * stepX,
    y: height - pad - ((v - min) / span) * (height - pad * 2),
  }));
  const points = coords.map((c) => `${c.x.toFixed(2)},${c.y.toFixed(2)}`).join(' ');
  const last = coords[coords.length - 1]!;

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className={cn('block shrink-0', TREND_TEXT[tone])}
      aria-hidden="true"
    >
      <polyline
        fill="none"
        stroke="currentColor"
        strokeWidth={1.5}
        strokeLinejoin="round"
        strokeLinecap="round"
        points={points}
      />
      <circle cx={last.x} cy={last.y} r={2.75} fill="currentColor" />
    </svg>
  );
}
