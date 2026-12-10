'use client';

import type { ReactNode } from 'react';
import { Funnel, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { cn } from '@getmunin/ui';
import { NativeSelect } from './native-select';

export interface ConsoleFilterToken {
  key: string;
  dimension: string;
  value: string;
  onRemove: () => void;
}

export function ConsoleFiltersTrigger({
  active,
  open,
  onToggle,
}: {
  active: boolean;
  open: boolean;
  onToggle: () => void;
}) {
  const t = useTranslations('dashboard.console.filterBar');
  const highlight = open || active;
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={open}
      aria-label={t('label')}
      title={t('label')}
      className={cn(
        'flex size-9 shrink-0 items-center justify-center rounded-full transition-colors duration-fast',
        highlight
          ? 'bg-cobalt-tint text-cobalt dark:text-cobalt-soft'
          : 'bg-paper-deep text-ink-mute hover:bg-paper-deeper hover:text-ink dark:bg-secondary dark:hover:text-foreground',
      )}
    >
      <Funnel aria-hidden className="size-4" />
    </button>
  );
}

export function ConsoleFiltersReceipt({
  tokens,
  onClear,
}: {
  tokens: ConsoleFilterToken[];
  onClear: () => void;
}) {
  const t = useTranslations('dashboard.console.filterBar');
  if (tokens.length === 0) return null;
  return (
    <div className="mt-2.5 flex flex-wrap items-center gap-x-2.5 gap-y-2">
      <span className="shrink-0 text-[13px] font-medium text-ink-mute">{t('showing')}</span>
      {tokens.map((token) => (
        <span
          key={token.key}
          className="inline-flex items-center gap-2 rounded-full bg-cobalt-tint px-3 py-1 text-[13px] font-medium text-cobalt dark:text-cobalt-soft"
        >
          {token.dimension} · {token.value}
          <button
            type="button"
            onClick={token.onRemove}
            aria-label={t('removeFilter', { dimension: token.dimension })}
            className="-mr-0.5 opacity-70 transition-opacity duration-fast hover:opacity-100"
          >
            <X aria-hidden className="size-3" />
          </button>
        </span>
      ))}
      <button
        type="button"
        onClick={onClear}
        className="shrink-0 text-[13px] font-medium text-ink-mute transition-colors duration-fast hover:text-ink dark:hover:text-foreground"
      >
        {t('clearAll')}
      </button>
    </div>
  );
}

export function ConsoleFiltersPanel({ children }: { children: ReactNode }) {
  return (
    <div className="shrink-0 border-b border-rule-soft bg-paper-deep px-5 py-4 dark:border-rule-on-dark dark:bg-secondary">
      <div className="grid grid-cols-1 gap-x-4 gap-y-3 sm:grid-cols-2">{children}</div>
    </div>
  );
}

export function ConsoleFilterField({
  label,
  value,
  onChange,
  wide,
  children,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <label className={cn('flex flex-col gap-1.5', wide && 'sm:col-span-2')}>
      <span className="text-[13px] font-medium text-ink-label">{label}</span>
      <NativeSelect className="h-10 w-full text-sm" value={value} onChange={(e) => onChange(e.target.value)}>
        {children}
      </NativeSelect>
    </label>
  );
}
