'use client';

import type { ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import { cn } from '@getmunin/ui';
import type { EntryGroup } from '../../lib/cms-entry-groups';
import { LocaleButton, LocaleTag } from '../locale-tag';
import { useLocaleStatusLabel } from './cms-status';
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
  const tStatus = useLocaleStatusLabel();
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
              <span role="group" aria-label={t('translationsLabel')} className="relative z-10 flex shrink-0 gap-2">
                {group.variants.map((variant) => (
                  <LocaleButton
                    key={variant.id}
                    size="sm"
                    code={variant.locale}
                    status={variant.status}
                    statusLabel={tStatus(variant.status, variant.locale)}
                    label={t('openLocale', { locale: localeName(variant.locale) })}
                    active={variant.id === selectedId}
                    onClick={() => onSelect(variant.id)}
                  />
                ))}
              </span>
            ) : showLocale ? (
              <LocaleTag code={group.primary.locale} />
            ) : null}
            <span className="truncate">{meta}</span>
          </span>
        </span>
        <span className="flex min-w-[56px] flex-col items-end gap-1.5">{trailing}</span>
      </div>
    </li>
  );
}
