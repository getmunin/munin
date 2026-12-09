'use client';

import type { ReactNode } from 'react';
import { cn } from '@getmunin/ui';

export type LocaleStatus = 'draft' | 'published' | 'scheduled' | 'archived';

const DOT: Record<LocaleStatus, string> = {
  published: 'bg-success',
  scheduled: 'bg-current',
  draft: 'bg-current opacity-45',
  archived: 'border border-current opacity-45',
};

const SIZE = {
  sm: 'h-5 gap-1 px-1.5 text-[11px]',
  md: 'h-7 gap-1.5 px-2.5 text-[12px]',
};

const BASE =
  'inline-flex shrink-0 items-center rounded-[4px] border font-medium uppercase leading-none tracking-wide';
const IDLE = 'border-rule-soft text-ink-label dark:border-rule-on-dark dark:text-foreground/70';
const ACTIVE =
  'border-ink bg-ink text-paper dark:border-foreground dark:bg-foreground dark:text-background';

function LocaleDot({ status }: { status: LocaleStatus }) {
  return <span aria-hidden className={cn('size-[6px] shrink-0 rounded-full', DOT[status])} />;
}

export function LocaleTag({
  code,
  status,
  size = 'sm',
}: {
  code: string;
  status?: LocaleStatus;
  size?: keyof typeof SIZE;
}) {
  return (
    <span className={cn(BASE, SIZE[size], IDLE)}>
      {status ? <LocaleDot status={status} /> : null}
      {code}
    </span>
  );
}

export function LocaleButton({
  code,
  status,
  statusLabel,
  active,
  size = 'md',
  onClick,
  pressed,
  label,
  children,
}: {
  code: string;
  status?: LocaleStatus;
  statusLabel?: string;
  active: boolean;
  size?: keyof typeof SIZE;
  onClick: () => void;
  pressed?: boolean;
  label?: string;
  children?: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={pressed === undefined && active ? 'true' : undefined}
      aria-pressed={pressed}
      aria-label={label ? (statusLabel ? `${label}, ${statusLabel}` : label) : undefined}
      title={statusLabel}
      className={cn(
        BASE,
        SIZE[size],
        'relative transition-colors duration-fast before:absolute before:-inset-x-1 before:-inset-y-[5px] before:content-[""] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        active ? ACTIVE : cn(IDLE, 'hover:border-ink-mute hover:text-ink dark:hover:text-foreground'),
      )}
    >
      {status ? <LocaleDot status={status} /> : null}
      {code}
      {statusLabel && !label ? <span className="sr-only">{`, ${statusLabel}`}</span> : null}
      {children}
    </button>
  );
}
