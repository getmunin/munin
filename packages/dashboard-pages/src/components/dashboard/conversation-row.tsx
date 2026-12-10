'use client';

import { useTranslations } from 'next-intl';
import { UserRound } from 'lucide-react';
import { cn } from '@getmunin/ui';
import { useRelative } from '../../lib/use-relative';
import type { QueueItemDto } from './conversation-queue';
import { initialsOf } from '../../lib/initials';
import { customerLabel } from './inbox-helpers';
import { QueueRow, RowTime } from './queue-row';
import { ChannelIcon } from './channel-icon';

function ClaimFace({
  claim,
  viewerUserId,
  showUnclaimed,
}: {
  claim: QueueItemDto['claim'];
  viewerUserId: string | null;
  showUnclaimed?: boolean;
}) {
  const t = useTranslations('dashboard.console.queue');
  if (!claim) {
    if (!showUnclaimed) return null;
    const label = t('stateUnclaimed');
    return (
      <span
        role="img"
        aria-label={label}
        title={label}
        className="flex size-7 shrink-0 items-center justify-center rounded-full border border-dashed border-ink-mute text-ink-mute"
      >
        <UserRound aria-hidden className="size-3.5" strokeWidth={1.75} />
      </span>
    );
  }
  const isYou = claim.holderId === viewerUserId;
  const label = isYou ? t('claimYou') : t('stateOwnedBy', { name: claim.holderName ?? t('teammate') });
  return (
    <span
      role="img"
      aria-label={label}
      title={label}
      className={cn(
        'flex size-7 shrink-0 items-center justify-center rounded-full text-[13px] font-medium',
        isYou
          ? 'bg-ink text-paper dark:bg-foreground dark:text-background'
          : 'bg-ink-mute text-paper dark:text-ink',
      )}
    >
      {initialsOf(claim.holderName)}
    </span>
  );
}

export function ConversationRow({
  item,
  active,
  viewerUserId,
  onSelect,
}: {
  item: QueueItemDto;
  active: boolean;
  viewerUserId: string | null;
  onSelect: () => void;
}) {
  const t = useTranslations('dashboard.console.queue');
  const age = useRelative();
  const showsAttention = item.status === 'open' && item.needsHumanAttention;

  return (
    <QueueRow
      active={active}
      onSelect={onSelect}
      codeWidth="icon"
      code={<ChannelIcon channelType={item.channelType} />}
      title={`${customerLabel(
        { name: item.customerName, email: item.customerEmail, phone: item.customerPhone },
        t('anonymous'),
      )}${(item.translatedSubject ?? item.subject) ? ` — ${item.translatedSubject ?? item.subject}` : ''}`}
      meta={
        item.lastInboundPreview || (
          <span className="text-ink-mute/80 dark:text-foreground/40">{t('noMessage')}</span>
        )
      }
      trailing={
        <>
          {item.lastMessageAt ? <RowTime>{age(item.lastMessageAt)}</RowTime> : null}
          <ClaimFace
            claim={item.claim}
            viewerUserId={viewerUserId}
            showUnclaimed={showsAttention}
          />
        </>
      }
    />
  );
}
