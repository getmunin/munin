'use client';

import { useTranslations } from 'next-intl';
import { ViewTab, ViewTabRow } from '../dashboard/queue-panes/shared';
import { useQueryState } from '../../lib/use-query-state';

const TAB_KEYS = ['tab'] as const;

export type PaneTab = 'content' | 'history';

export function usePaneTab(): [PaneTab, (next: PaneTab) => void] {
  const [query, setQuery] = useQueryState(TAB_KEYS);
  const tab: PaneTab = query?.tab === 'history' ? 'history' : 'content';
  return [tab, (next) => setQuery({ tab: next === 'history' ? 'history' : null })];
}

export function PaneTabs({ tab, onChange }: { tab: PaneTab; onChange: (next: PaneTab) => void }) {
  const t = useTranslations('dashboard.content.history');
  return (
    <ViewTabRow>
      <ViewTab active={tab === 'content'} onSelect={() => onChange('content')}>
        {t('tabContent')}
      </ViewTab>
      <ViewTab active={tab === 'history'} onSelect={() => onChange('history')}>
        {t('tabHistory')}
      </ViewTab>
    </ViewTabRow>
  );
}
