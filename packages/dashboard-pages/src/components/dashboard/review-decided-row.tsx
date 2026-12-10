'use client';

import { useTranslations } from 'next-intl';
import { ChevronDown } from 'lucide-react';
import { cn } from '@getmunin/ui';
import { useRelative } from '../../lib/use-relative';
import type { ReviewDecidedItem } from './review-decided';
import { decidedOutcomeLabel, decidedTitle } from './review-decided-labels';
import { QueueKindIcon } from './queue-kind-icon';
import { QueueRow, RowTime } from './queue-row';

export function ReviewDecidedRow({
  item,
  active,
  onSelect,
  count,
  expanded,
  nested = false,
}: {
  item: ReviewDecidedItem;
  active: boolean;
  onSelect: () => void;
  count?: number;
  expanded?: boolean;
  nested?: boolean;
}) {
  const t = useTranslations('dashboard.console.review');
  const age = useRelative();
  const decidedBy =
    item.decidedBy.actorType === 'user'
      ? (item.decidedBy.name ?? t('decidedByUnknown'))
      : t('decidedByAgent');

  return (
    <QueueRow
      active={active}
      onSelect={onSelect}
      codeWidth="icon"
      expanded={count !== undefined ? expanded : undefined}
      code={nested ? null : <QueueKindIcon kind={item.kind} />}
      title={nested && item.kind === 'outreach' ? recipient(item, decidedTitle(item, t)) : decidedTitle(item, t)}
      meta={
        <>
          <span
            className={cn(
              item.outcome === 'approved' && 'text-ink dark:text-foreground',
              item.outcome === 'failed' && 'text-alert-bad-ink',
            )}
          >
            {item.outcome === 'failed' ? (
              <span
                aria-hidden
                className="mr-1.5 inline-block size-[6px] rounded-full bg-alert-bad-border align-[0.05em]"
              />
            ) : null}
            {decidedOutcomeLabel(item, t)}
          </span>
          {count !== undefined
            ? ` · ${t(item.kind === 'outreach' ? 'decidedGroupMessages' : 'decidedGroupCount', { count })}`
            : ` · ${decidedBy}`}
        </>
      }
      trailing={
        <>
          <RowTime>{age(item.at)}</RowTime>
          {count !== undefined ? (
            <ChevronDown
              aria-hidden
              className={cn(
                'size-4 text-ink-mute transition-transform duration-fast ease-munin',
                expanded && 'rotate-180',
              )}
            />
          ) : null}
        </>
      }
    />
  );
}

function recipient(item: Extract<ReviewDecidedItem, { kind: 'outreach' }>, fallback: string): string {
  const contact = item.raw.contact;
  return contact?.name ?? contact?.email ?? fallback;
}
