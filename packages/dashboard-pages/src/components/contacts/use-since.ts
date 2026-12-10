'use client';

import { useCallback } from 'react';
import { useTranslations } from 'next-intl';
import { useRelative } from '../../lib/use-relative';

export function useSince(): (iso: string) => string {
  const tRelative = useTranslations('dashboard.overview.relative');
  const t = useTranslations('dashboard.contacts');
  const age = useRelative();
  return useCallback(
    (iso: string) =>
      Date.now() - new Date(iso).getTime() < 60_000 ? tRelative('justNow') : t('ago', { when: age(iso) }),
    [tRelative, t, age],
  );
}
