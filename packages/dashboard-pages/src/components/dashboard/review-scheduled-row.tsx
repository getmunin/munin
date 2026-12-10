'use client';

import { useCountdown } from '../../lib/use-relative';
import { QueueKindIcon } from './queue-kind-icon';
import { QueueRow, RowTime } from './queue-row';
import type { ScheduledItem } from './queue-panes/types';

export function ReviewScheduledRow({
  item,
  active,
  onSelect,
}: {
  item: ScheduledItem;
  active: boolean;
  onSelect: () => void;
}) {
  const countdown = useCountdown();

  return (
    <QueueRow
      active={active}
      onSelect={onSelect}
      codeWidth="icon"
      code={<QueueKindIcon kind={item.kind} />}
      title={item.title}
      meta={item.snippet}
      trailing={<RowTime tone="ink">{countdown(item.at)}</RowTime>}
    />
  );
}
