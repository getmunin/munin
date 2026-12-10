'use client';

import { useTranslations } from 'next-intl';
import {
  ConsoleFilterField,
  ConsoleFiltersPanel,
  ConsoleFiltersReceipt,
  ConsoleFiltersTrigger,
  type ConsoleFilterToken,
} from '../console-filters';
import {
  DEFAULT_QUEUE_FILTERS,
  QUEUE_CHANNEL_FILTERS,
  QUEUE_ORIGIN_FILTERS,
  QUEUE_SINCE_FILTERS,
  QUEUE_STATUS_FILTERS,
  activeQueueFilterCount,
  withQueueOrigin,
  type QueueChannelFilter,
  type QueueFilters,
  type QueueOriginFilter,
  type QueueSinceFilter,
  type QueueStatusFilter,
} from './conversation-queue';

export interface TopicOption {
  id: string;
  name: string;
}

export function ConversationFiltersTrigger({
  filters,
  open,
  onToggle,
}: {
  filters: QueueFilters;
  open: boolean;
  onToggle: () => void;
}) {
  return (
    <ConsoleFiltersTrigger
      active={activeQueueFilterCount(filters) > 0}
      open={open}
      onToggle={onToggle}
    />
  );
}

export function ConversationFiltersReceipt({
  filters,
  topics,
  contactName = null,
  onChange,
  onClear,
}: {
  filters: QueueFilters;
  topics: TopicOption[];
  contactName?: string | null;
  onChange: (next: QueueFilters) => void;
  onClear: () => void;
}) {
  const t = useTranslations('dashboard.console.queue.filters');
  const tokens: ConsoleFilterToken[] = [];
  const reset = (key: keyof QueueFilters) => () =>
    onChange({ ...filters, [key]: DEFAULT_QUEUE_FILTERS[key] });

  if (filters.status !== 'any') {
    tokens.push({
      key: 'status',
      dimension: t('status'),
      value: t(`statusOption.${filters.status}`),
      onRemove: reset('status'),
    });
  }
  if (filters.origin !== 'any') {
    tokens.push({
      key: 'origin',
      dimension: t('origin'),
      value: t(`originOption.${filters.origin}`),
      onRemove: reset('origin'),
    });
  }
  if (filters.channelType !== 'any') {
    tokens.push({
      key: 'channelType',
      dimension: t('channel'),
      value: t(`channelOption.${filters.channelType}`),
      onRemove: reset('channelType'),
    });
  }
  if (filters.since !== 'any') {
    tokens.push({
      key: 'since',
      dimension: t('since'),
      value: t(`sinceOption.${filters.since}`),
      onRemove: reset('since'),
    });
  }
  if (filters.topicId !== 'any') {
    tokens.push({
      key: 'topicId',
      dimension: t('topic'),
      value: topics.find((topic) => topic.id === filters.topicId)?.name ?? filters.topicId,
      onRemove: reset('topicId'),
    });
  }

  if (filters.contactId !== 'any') {
    tokens.push({
      key: 'contactId',
      dimension: t('contact'),
      value: contactName ?? t('contactUnknown'),
      onRemove: reset('contactId'),
    });
  }

  return <ConsoleFiltersReceipt tokens={tokens} onClear={onClear} />;
}

export function ConversationFiltersPanel({
  filters,
  topics,
  onChange,
}: {
  filters: QueueFilters;
  topics: TopicOption[];
  onChange: (next: QueueFilters) => void;
}) {
  const t = useTranslations('dashboard.console.queue.filters');
  const set = <K extends keyof QueueFilters>(key: K, value: QueueFilters[K]) =>
    onChange({ ...filters, [key]: value });

  return (
    <ConsoleFiltersPanel>
      <ConsoleFilterField
        label={t('status')}
        value={filters.status}
        onChange={(value) => set('status', value as QueueStatusFilter)}
      >
        {QUEUE_STATUS_FILTERS.map((value) => (
          <option key={value} value={value}>
            {t(`statusOption.${value}`)}
          </option>
        ))}
      </ConsoleFilterField>
      <ConsoleFilterField
        label={t('origin')}
        value={filters.origin}
        onChange={(value) => onChange(withQueueOrigin(filters, value as QueueOriginFilter))}
      >
        {QUEUE_ORIGIN_FILTERS.map((value) => (
          <option key={value} value={value}>
            {t(`originOption.${value}`)}
          </option>
        ))}
      </ConsoleFilterField>
      <ConsoleFilterField
        label={t('channel')}
        value={filters.channelType}
        onChange={(value) => set('channelType', value as QueueChannelFilter)}
      >
        {QUEUE_CHANNEL_FILTERS.map((value) => (
          <option key={value} value={value}>
            {t(`channelOption.${value}`)}
          </option>
        ))}
      </ConsoleFilterField>
      <ConsoleFilterField
        label={t('since')}
        value={filters.since}
        onChange={(value) => set('since', value as QueueSinceFilter)}
      >
        {QUEUE_SINCE_FILTERS.map((value) => (
          <option key={value} value={value}>
            {t(`sinceOption.${value}`)}
          </option>
        ))}
      </ConsoleFilterField>
      {topics.length > 0 ? (
        <ConsoleFilterField
          label={t('topic')}
          value={filters.topicId}
          onChange={(value) => set('topicId', value)}
          wide
        >
          <option value="any">{t('topicOption.any')}</option>
          {topics.map((topic) => (
            <option key={topic.id} value={topic.id}>
              {topic.name}
            </option>
          ))}
        </ConsoleFilterField>
      ) : null}
    </ConsoleFiltersPanel>
  );
}
