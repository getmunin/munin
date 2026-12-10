'use client';

import { useTranslations } from 'next-intl';
import { Mail, MessageCircle, MessagesSquare, Phone, Smartphone, type LucideIcon } from 'lucide-react';
import { cn } from '@getmunin/ui';

const CHANNEL_ICONS: Record<string, LucideIcon> = {
  email: Mail,
  chat: MessageCircle,
  sms: Smartphone,
  voice: Phone,
};

const KNOWN_CHANNELS = ['email', 'chat', 'sms', 'voice'] as const;

function isKnownChannel(value: string): value is (typeof KNOWN_CHANNELS)[number] {
  return (KNOWN_CHANNELS as readonly string[]).includes(value);
}

export function ChannelIcon({
  channelType,
  size = 'md',
  className,
}: {
  channelType: string;
  size?: 'md' | 'lg';
  className?: string;
}) {
  const t = useTranslations('dashboard.console.queue.filters.channelOption');
  const Icon = CHANNEL_ICONS[channelType] ?? MessagesSquare;
  const label = isKnownChannel(channelType) ? t(channelType) : channelType;
  return (
    <span
      role="img"
      aria-label={label}
      title={label}
      className={cn(
        'flex shrink-0 items-center justify-center rounded-full bg-paper-deep text-ink-soft dark:bg-white/[0.08] dark:text-foreground/80',
        size === 'lg' ? 'size-10' : 'size-9',
        className,
      )}
    >
      <Icon aria-hidden className={size === 'lg' ? 'size-5' : 'size-[18px]'} strokeWidth={1.75} />
    </span>
  );
}
