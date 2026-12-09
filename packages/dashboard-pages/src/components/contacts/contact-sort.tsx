'use client';

import { useTranslations } from 'next-intl';
import { ChevronDown } from 'lucide-react';
import { isContactSort } from '../../lib/contacts-route';
import { CONTACT_SORTS, type ContactSort } from './types';

export function ContactSortSelect({
  value,
  onChange,
}: {
  value: ContactSort;
  onChange: (next: ContactSort) => void;
}) {
  const t = useTranslations('dashboard.contacts.sort');
  return (
    <label className="relative -my-1 inline-flex items-center">
      <span className="sr-only">{t('label')}</span>
      <select
        value={value}
        onChange={(e) => {
          if (isContactSort(e.target.value)) onChange(e.target.value);
        }}
        className="cursor-pointer appearance-none rounded-full bg-transparent py-1 pl-2.5 pr-6 text-[13px] font-medium text-ink-mute transition-colors duration-fast hover:bg-ink/[0.06] hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:hover:bg-white/[0.08] dark:hover:text-foreground"
      >
        {CONTACT_SORTS.map((sort) => (
          <option key={sort} value={sort}>
            {t(sort)}
          </option>
        ))}
      </select>
      <ChevronDown aria-hidden className="pointer-events-none absolute right-1.5 size-3.5 text-ink-mute" />
    </label>
  );
}
