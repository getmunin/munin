'use client';

import { useCallback } from 'react';
import { useTranslations } from 'next-intl';

export function useRelative(): (iso: string) => string {
  const t = useTranslations('dashboard.overview.relative');
  return useCallback(
    (iso: string): string => {
      const d = new Date(iso).getTime();
      const diff = Date.now() - d;
      if (diff < 60_000) return t('justNow');
      if (diff < 3_600_000) return t('minutes', { n: Math.floor(diff / 60_000) });
      if (diff < 86_400_000) return t('hours', { n: Math.floor(diff / 3_600_000) });
      return t('days', { n: Math.floor(diff / 86_400_000) });
    },
    [t],
  );
}

export function useRelativeAgo(): (iso: string) => string {
  const t = useTranslations('dashboard.overview.relative');
  const relative = useRelative();
  return useCallback(
    (iso: string): string =>
      Date.now() - new Date(iso).getTime() < 60_000 ? t('justNow') : t('ago', { when: relative(iso) }),
    [t, relative],
  );
}

export function useCountdown(): (iso: string) => string {
  const t = useTranslations('dashboard.overview.relative');
  return useCallback(
    (iso: string): string => {
      const diff = new Date(iso).getTime() - Date.now();
      if (diff <= 60_000) return t('imminent');
      if (diff < 3_600_000) return t('inMinutes', { n: Math.floor(diff / 60_000) });
      if (diff < 86_400_000) return t('inHours', { n: Math.floor(diff / 3_600_000) });
      return t('inDays', { n: Math.floor(diff / 86_400_000) });
    },
    [t],
  );
}
