'use client';

import { useTranslations } from 'next-intl';
import { Pill } from '@getmunin/ui';
import type { CmsStatus } from './types';

const TONE: Record<CmsStatus, 'live' | 'draft' | 'ink'> = {
  published: 'live',
  draft: 'draft',
  scheduled: 'ink',
  archived: 'draft',
};

export function CmsStatusPill({ status, locales }: { status: CmsStatus; locales?: string[] }) {
  const t = useTranslations('dashboard.content.cms.status');
  return (
    <Pill tone={TONE[status]} marker={status === 'archived' ? 'none' : 'dot'}>
      {t(status)}
      {locales && locales.length > 0 ? (
        <span className="uppercase"> · {locales.join(', ')}</span>
      ) : null}
    </Pill>
  );
}

export function useLocaleStatusLabel() {
  const t = useTranslations('dashboard.content.cms.localeStatus');
  return (status: CmsStatus, locale: string) => t(status, { locale: locale.toUpperCase() });
}
