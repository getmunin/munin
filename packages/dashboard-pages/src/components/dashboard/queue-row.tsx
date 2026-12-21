'use client';

import type { ReactNode } from 'react';
import { cn } from '@getmunin/ui';

export function QueueRow({
  code,
  codeWidth = 'label',
  title,
  meta,
  trailing,
  active,
  expanded,
  onSelect,
}: {
  code?: ReactNode;
  codeWidth?: 'label' | 'icon';
  title: ReactNode;
  meta?: ReactNode;
  trailing?: ReactNode;
  active: boolean;
  expanded?: boolean;
  onSelect: () => void;
}) {
  return (
    <li>
      <div
        role="button"
        tabIndex={0}
        aria-current={active ? 'true' : undefined}
        aria-expanded={expanded}
        onClick={onSelect}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onSelect();
          }
        }}
        className={cn(
          codeWidth === 'icon'
            ? 'grid-cols-[36px_minmax(0,1fr)_auto]'
            : 'grid-cols-[52px_minmax(0,1fr)_auto]',
          meta ? 'items-start' : 'items-center',
          'grid cursor-pointer gap-3.5 border-b border-rule-soft px-5 py-3.5 transition-colors duration-fast ease-munin dark:border-rule-on-dark',
          active
            ? 'bg-cobalt-tint dark:bg-cobalt/15'
            : 'hover:bg-ink/[0.04] dark:hover:bg-white/[0.04]',
        )}
      >
        <span className="flex self-center justify-self-start">{code}</span>
        <span className="flex min-w-0 flex-col gap-0.5">
          <span className="truncate text-base font-medium text-ink dark:text-foreground">
            {title}
          </span>
          {meta ? (
            <span className="truncate text-[14.5px] text-ink-mute dark:text-foreground/50">
              {meta}
            </span>
          ) : null}
        </span>
        <span className="flex min-w-[56px] flex-col items-end gap-1.5">{trailing}</span>
      </div>
    </li>
  );
}

export function RowTime({
  children,
  tone = 'mute',
}: {
  children: ReactNode;
  tone?: 'mute' | 'ink';
}) {
  return (
    <span
      className={cn(
        'whitespace-nowrap text-sm tabular-nums',
        tone === 'ink' ? 'text-ink dark:text-foreground' : 'text-ink-mute',
      )}
    >
      {children}
    </span>
  );
}

