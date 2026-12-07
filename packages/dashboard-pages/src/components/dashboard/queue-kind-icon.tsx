'use client';

import { useTranslations } from 'next-intl';
import {
  BookOpen,
  FileText,
  GitMerge,
  Megaphone,
  MessageSquareText,
  Send,
  Share2,
  type LucideIcon,
} from 'lucide-react';
import { cn } from '@getmunin/ui';
import type { QueueItem } from './queue-panes/types';

export const QUEUE_KIND_ICONS: Record<QueueItem['kind'], LucideIcon> = {
  kb: BookOpen,
  crm: GitMerge,
  outreach: Send,
  broadcast: Megaphone,
  cms: FileText,
  feedback: MessageSquareText,
  social: Share2,
};

export function QueueKindIcon({ kind, className }: { kind: QueueItem['kind']; className?: string }) {
  const t = useTranslations('dashboard.console.review.kindLabel');
  const Icon = QUEUE_KIND_ICONS[kind];
  const label = t(kind);
  return (
    <span
      role="img"
      aria-label={label}
      title={label}
      className={cn(
        'flex size-9 shrink-0 items-center justify-center rounded-full bg-paper-deep text-ink-soft dark:bg-white/[0.08] dark:text-foreground/80',
        className,
      )}
    >
      <Icon aria-hidden className="size-[18px]" strokeWidth={1.75} />
    </span>
  );
}
