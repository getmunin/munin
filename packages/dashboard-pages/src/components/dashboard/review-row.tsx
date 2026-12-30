'use client';

import { useTranslations } from 'next-intl';
import { LocaleTag } from '../locale-tag';
import { useRelative } from '../../lib/use-relative';
import { QueueKindIcon } from './queue-kind-icon';
import { QueueRow, RowTime } from './queue-row';
import type { QueueItem } from './queue-panes/types';
import type { ReviewGroup } from './review-queue';

export function ReviewRow({
  item,
  active,
  onSelect,
}: {
  item: QueueItem;
  active: boolean;
  onSelect: () => void;
}) {
  const age = useRelative();

  return (
    <QueueRow
      active={active}
      onSelect={onSelect}
      codeWidth="icon"
      code={<QueueKindIcon kind={item.kind} />}
      title={item.title}
      meta={item.snippet}
      trailing={<RowTime>{age(item.createdAt)}</RowTime>}
    />
  );
}

export function ReviewGroupRow({
  group,
  active,
  onSelect,
}: {
  group: ReviewGroup;
  active: boolean;
  onSelect: () => void;
}) {
  const t = useTranslations('dashboard.console.review');
  const age = useRelative();
  const collectionName = group.members[0]?.raw.collectionName;

  return (
    <QueueRow
      active={active}
      onSelect={onSelect}
      codeWidth="icon"
      code={<QueueKindIcon kind="cms" />}
      title={group.lead.title}
      meta={
        <span className="flex items-center gap-1.5">
          <span className="truncate">{collectionName}</span>
          <span
            role="img"
            className="flex shrink-0 items-center gap-1"
            aria-label={t('groupLanguages', {
              waiting: group.members.length,
              total: group.translations.length,
            })}
          >
            {group.translations.map((tr) => (
              <LocaleTag key={tr.id} code={tr.locale} status={tr.status} />
            ))}
          </span>
        </span>
      }
      trailing={<RowTime>{age(group.waitingSince)}</RowTime>}
    />
  );
}
