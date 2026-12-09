'use client';

import type { ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import { cn } from '@getmunin/ui';
import type { EntryGroup } from '../../lib/cms-entry-groups';
import { LocaleChip } from './cms-status';
import type { CmsEntryRow } from './types';

export function CmsGroupRow({
  group,
  selectedId,
  glyph,
  meta,
  trailing,
  localeName,
  showLocale,
  onSelect,
}: {
  group: EntryGroup<CmsEntryRow>;
  selectedId: string | null;
  glyph: ReactNode;
  meta: ReactNode;
  trailing: ReactNode;
  localeName: (code: string) => string;
  showLocale: boolean;
  onSelect: (entryId: string) => void;
}) {
  const t = useTranslations('dashboard.content.cms');
  const active = group.variants.some((v) => v.id === selectedId);
  const several = group.variants.length > 1;
  return (
    <li>
      <div
        className={cn(
          'relative grid grid-cols-[36px_minmax(0,1fr)_auto] items-start gap-3.5 border-b border-rule-soft px-5 py-3.5 transition-colors duration-fast ease-munin dark:border-rule-on-dark',
          active ? 'bg-cobalt-tint dark:bg-cobalt/15' : 'hover:bg-ink/[0.04] dark:hover:bg-white/[0.04]',
        )}
      >
        <span className="flex self-center justify-self-start">{glyph}</span>
        <span className="flex min-w-0 flex-col gap-0.5">
          <button
            type="button"
            aria-current={active ? 'true' : undefined}
            onClick={() => onSelect(active && selectedId ? selectedId : group.primary.id)}
            className="truncate text-left text-base font-medium text-ink outline-none after:absolute after:inset-0 after:content-[''] focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-ring dark:text-foreground"
          >
            {group.primary.title}
          </button>
          <span className="flex min-w-0 items-center gap-1.5 text-[14.5px] text-ink-mute dark:text-foreground/50">
            {several ? (
              <span role="group" aria-label={t('translationsLabel')} className="relative z-10 flex shrink-0 gap-1">
                {group.variants.map((variant) => {
                  const current = variant.id === selectedId;
                  return (
                    <button
                      key={variant.id}
                      type="button"
                      aria-label={t('openLocale', { locale: localeName(variant.locale) })}
                      aria-current={current ? 'true' : undefined}
                      onClick={() => onSelect(variant.id)}
                      className={cn(
                        'rounded-[4px] border px-1 py-px text-[11px] font-medium uppercase leading-none tracking-wide transition-colors duration-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                        current
                          ? 'border-ink bg-ink text-paper dark:border-foreground dark:bg-foreground dark:text-background'
                          : 'border-rule-soft text-ink-label hover:border-ink-mute hover:text-ink dark:border-rule-on-dark dark:hover:text-foreground',
                      )}
                    >
                      {variant.locale}
                    </button>
                  );
                })}
              </span>
            ) : showLocale ? (
              <LocaleChip code={group.primary.locale} />
            ) : null}
            <span className="truncate">{meta}</span>
          </span>
        </span>
        <span className="flex min-w-[56px] flex-col items-end gap-1.5">{trailing}</span>
      </div>
    </li>
  );
}
