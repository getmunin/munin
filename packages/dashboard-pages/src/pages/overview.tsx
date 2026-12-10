'use client';

import { useEffect } from 'react';
import { useTranslations } from 'next-intl';
import { PageSpinner } from '@getmunin/ui';
import { OverviewFirstRun, useFirstRunGate } from '../components/first-run';
import { useRouter } from '../i18n-navigation';

export function DashboardPage() {
  const gate = useFirstRunGate();
  const router = useRouter();

  useEffect(() => {
    if (gate.view === 'content') router.replace('/dashboard/conversations');
  }, [gate.view, router]);

  if (gate.view === 'firstRun') return <OverviewFirstRun setup={gate.setup} />;
  return <OverviewPending />;
}

function OverviewPending() {
  const t = useTranslations('common');
  return <PageSpinner className="h-full" label={t('loading')} />;
}
