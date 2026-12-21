'use client';

import { useMemo } from 'react';
import { useFormatter, useTranslations } from 'next-intl';
import {
  BellOff,
  Briefcase,
  CircleX,
  Flag,
  Globe,
  LogOut,
  Megaphone,
  MessagesSquare,
  NotebookPen,
  Route,
  Send,
  ShieldCheck,
  Trophy,
  UserPlus,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import { Button, cn } from '@getmunin/ui';
import { Link } from '../../i18n-navigation';
import { ChannelIcon } from '../dashboard/channel-icon';
import {
  groupTimelineByDay,
  relativeDay,
  timelineHref,
  type ContactTimelineItem,
  type TimelineActor,
  type TimelineEntry,
  type ContactTimelineKind,
} from '../../lib/contact-timeline';

const KIND_ICONS: Record<ContactTimelineKind, LucideIcon> = {
  conversation: MessagesSquare,
  contact_created: UserPlus,
  consent_given: ShieldCheck,
  unsubscribed: BellOff,
  activity: NotebookPen,
  outreach_sent: Send,
  broadcast: Megaphone,
  journey_entered: Route,
  journey_goal: Flag,
  journey_exited: LogOut,
  deal_opened: Briefcase,
  deal_closed: Trophy,
  product_event: Zap,
  web_visits: Globe,
};

const ACTOR_ICON: Record<TimelineActor, string> = {
  contact: 'bg-ink text-paper dark:bg-foreground dark:text-background',
  team: 'bg-paper-deep text-ink-soft dark:bg-white/[0.08] dark:text-foreground/80',
  system:
    'border border-rule-soft bg-paper text-ink-mute dark:border-rule-on-dark dark:bg-background dark:text-foreground/50',
};

function EventIcon({
  item,
  actor,
  compact = false,
}: {
  item: ContactTimelineItem;
  actor: TimelineActor;
  compact?: boolean;
}) {
  if (item.kind === 'conversation' && item.detail) {
    return (
      <ChannelIcon
        channelType={item.detail}
        className={cn('size-8 [&>svg]:size-4', ACTOR_ICON[actor])}
      />
    );
  }
  const Icon = item.kind === 'deal_closed' && item.status === 'lost' ? CircleX : KIND_ICONS[item.kind];
  return (
    <span
      aria-hidden
      className={cn(
        'flex shrink-0 items-center justify-center rounded-full',
        compact ? 'size-6' : 'size-8',
        ACTOR_ICON[actor],
      )}
    >
      <Icon className={compact ? 'size-3.5' : 'size-4'} strokeWidth={1.75} />
    </span>
  );
}

interface Described {
  title: string;
  meta: string[];
  body?: string | null;
  flag?: string | null;
}

function useDescribe() {
  const t = useTranslations('dashboard.contacts.timeline');
  const tChannel = useTranslations('dashboard.console.queue.filters.channelOption');

  return (item: TimelineEntry, awaitingTeam: boolean): Described => {
    const label = t(`kind.${item.kind}`);
    const known = (key: string, value: string | null) =>
      value && t.has(`${key}.${value}`) ? t(`${key}.${value}`) : null;
    const withTitle = (meta: (string | null)[]): Described =>
      item.title
        ? { title: item.title, meta: [label, ...meta].filter((v): v is string => !!v) }
        : { title: label, meta: meta.filter((v): v is string => !!v) };

    switch (item.kind) {
      case 'conversation': {
        const channel = item.detail && tChannel.has(item.detail) ? tChannel(item.detail) : item.detail;
        const replies = item.count ? t('messagesFromContact', { count: item.count }) : t('noReply');
        const status = awaitingTeam ? null : known('conversationStatus', item.status);
        const flag = awaitingTeam ? t('awaitingTeam') : null;
        if (item.startedBy) {
          const meta = [t('kind.outreach_sent'), item.startedBy.detail, replies, status];
          return {
            title: item.title ?? t('kind.outreach_sent'),
            meta: meta.filter((v): v is string => !!v),
            flag,
          };
        }
        return { ...withTitle([channel, replies, status]), flag };
      }
      case 'activity': {
        const type = known('activityType', item.status) ?? label;
        return item.title
          ? { title: item.title, meta: [type], body: item.detail }
          : { title: type, meta: [], body: item.detail };
      }
      case 'outreach_sent':
      case 'broadcast':
        return withTitle([item.detail]);
      case 'journey_exited':
        return withTitle([known('exitReason', item.detail)]);
      case 'deal_opened':
        return withTitle([item.detail]);
      case 'deal_closed':
        return {
          title: item.title ?? label,
          meta: [known('dealOutcome', item.status) ?? label, item.detail].filter(
            (v): v is string => !!v,
          ),
        };
      case 'consent_given':
        return withTitle([known('lawfulBasis', item.status)]);
      case 'product_event':
        return withTitle([item.count !== null ? t('times', { count: item.count }) : null]);
      case 'web_visits':
        return {
          title: t('pageViews', { count: item.count ?? 0 }),
          meta: [label, item.detail ? t('topPage', { path: item.detail }) : null].filter(
            (v): v is string => !!v,
          ),
        };
      default:
        return withTitle([]);
    }
  };
}

function TimelineEvent({ item, awaitingTeam }: { item: TimelineEntry; awaitingTeam: boolean }) {
  const t = useTranslations('dashboard.contacts.timeline');
  const format = useFormatter();
  const describe = useDescribe();
  const { title, meta, body, flag } = describe(item, awaitingTeam);
  const href = timelineHref(item);
  const actor = item.actor;
  const titleNode = href ? (
    <Link
      href={href}
      className="rounded-sm underline-offset-[3px] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      {title}
    </Link>
  ) : (
    title
  );
  const time = (
    <time dateTime={item.at} className="whitespace-nowrap pt-0.5 text-sm tabular-nums text-ink-mute dark:text-foreground/60">
      {format.dateTime(new Date(item.at), { hour: '2-digit', minute: '2-digit' })}
    </time>
  );

  if (actor === 'system') {
    return (
      <li className="relative grid grid-cols-[32px_minmax(0,1fr)_auto] items-start gap-x-3.5 py-1">
        <span className="relative z-10 flex w-8 justify-center pt-0.5" title={t(`actor.${actor}`)}>
          <EventIcon item={item} actor={actor} compact />
        </span>
        <p className="min-w-0 pt-0.5 text-sm leading-snug text-ink-mute dark:text-foreground/60">
          <span className="sr-only">{t(`actor.${actor}`)}: </span>
          <span className="text-ink-soft dark:text-foreground/75">{titleNode}</span>
          {meta.length > 0 ? ` · ${meta.join(' · ')}` : null}
        </p>
        {time}
      </li>
    );
  }

  const titleOnly = meta.length === 0 && !flag && !body;
  return (
    <li
      className={cn(
        'relative grid grid-cols-[32px_minmax(0,1fr)_auto] gap-x-3.5 py-2.5',
        titleOnly ? 'items-center' : 'items-start',
      )}
    >
      <span className="relative z-10 flex" title={t(`actor.${actor}`)}>
        <EventIcon item={item} actor={actor} />
      </span>
      <div className={cn('min-w-0', !titleOnly && 'pt-1')}>
        <p className="text-base font-medium leading-snug text-ink dark:text-foreground">
          <span className="sr-only">{t(`actor.${actor}`)}: </span>
          {titleNode}
        </p>
        {meta.length > 0 || flag ? (
          <p className="mt-0.5 text-sm leading-snug text-ink-mute dark:text-foreground/60">
            {meta.join(' · ')}
            {meta.length > 0 && flag ? ' · ' : null}
            {flag ? <span className="font-medium text-ink dark:text-foreground">{flag}</span> : null}
          </p>
        ) : null}
        {body ? (
          <p className="mt-1.5 line-clamp-3 whitespace-pre-line text-[14.5px] leading-relaxed text-ink-soft dark:text-foreground/80">
            {body}
          </p>
        ) : null}
      </div>
      {time}
    </li>
  );
}

const ACTOR_DOT: Record<TimelineActor, string> = {
  contact: 'bg-ink dark:bg-foreground',
  team: 'bg-ink-mute/45 dark:bg-foreground/45',
  system: 'bg-transparent ring-1 ring-inset ring-ink-mute dark:ring-foreground/50',
};

export function TimelineFilter({
  value,
  onChange,
}: {
  value: TimelineActor | null;
  onChange: (actor: TimelineActor | null) => void;
}) {
  const t = useTranslations('dashboard.contacts.timeline.legend');
  const options: (TimelineActor | null)[] = [null, 'contact', 'team', 'system'];
  return (
    <div role="group" aria-label={t('label')} className="flex flex-wrap items-center gap-1">
      {options.map((actor) => {
        const selected = value === actor;
        return (
          <button
            key={actor ?? 'all'}
            type="button"
            aria-pressed={selected}
            onClick={() => onChange(actor)}
            className={cn(
              'inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-sm font-medium outline-none transition-colors duration-fast ease-munin focus-visible:ring-2 focus-visible:ring-ring',
              selected
                ? 'bg-ink text-paper dark:bg-foreground dark:text-background'
                : 'text-ink-soft hover:bg-paper-deep hover:text-ink dark:text-foreground/70 dark:hover:bg-white/[0.08] dark:hover:text-foreground',
            )}
          >
            {actor ? (
              <span
                aria-hidden
                className={cn(
                  'size-2.5 rounded-full',
                  ACTOR_DOT[actor],
                  selected ? 'ring-1 ring-paper/70 dark:ring-background/70' : '',
                  selected && actor === 'contact' ? 'bg-paper dark:bg-background' : '',
                )}
              />
            ) : null}
            {actor ? t(actor) : t('all')}
          </button>
        );
      })}
    </div>
  );
}

export function ContactTimeline({
  items,
  hasMore,
  loadingMore,
  moreFailed = false,
  onLoadMore,
  filtered = false,
  awaitingConversationId = null,
}: {
  items: TimelineEntry[];
  hasMore: boolean;
  loadingMore: boolean;
  moreFailed?: boolean;
  onLoadMore: () => void;
  filtered?: boolean;
  awaitingConversationId?: string | null;
}) {
  const t = useTranslations('dashboard.contacts.timeline');
  const tCommon = useTranslations('common');
  const format = useFormatter();
  const days = useMemo(() => groupTimelineByDay(items), [items]);
  const now = new Date();

  const more = hasMore ? (
    <div className="flex flex-wrap items-center gap-3">
      <Button variant="outline" size="sm" disabled={loadingMore} onClick={onLoadMore}>
        {moreFailed ? tCommon('retry') : tCommon('loadMore')}
      </Button>
      {moreFailed ? (
        <p role="alert" className="text-sm text-ink-mute dark:text-foreground/60">
          {t('moreFailed')}
        </p>
      ) : null}
    </div>
  ) : null;

  if (items.length === 0) {
    return (
      <div className="space-y-4">
        <p className="text-base text-ink-mute dark:text-foreground/60">{filtered ? t('filteredEmpty') : t('empty')}</p>
        {more}
      </div>
    );
  }

  const dayLabel = (day: string) => {
    const near = relativeDay(day, now);
    if (near) return t(near);
    const date = new Date(`${day}T12:00:00`);
    return format.dateTime(date, {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: date.getFullYear() === now.getFullYear() ? undefined : 'numeric',
    });
  };

  return (
    <div className="space-y-5">
      {days.map((group) => (
        <section key={group.day} aria-label={dayLabel(group.day)}>
          <h4 className="mb-2 text-sm font-semibold text-ink first-letter:uppercase dark:text-foreground">
            {dayLabel(group.day)}
          </h4>
          <ol
            className={cn(
              'relative',
              group.items.length > 1
                ? 'before:absolute before:bottom-6 before:left-4 before:top-6 before:w-px before:bg-rule-soft dark:before:bg-rule-on-dark'
                : '',
            )}
          >
            {group.items.map((item) => (
              <TimelineEvent
                key={item.key}
                item={item}
                awaitingTeam={item.kind === 'conversation' && item.refId !== null && item.refId === awaitingConversationId}
              />
            ))}
          </ol>
        </section>
      ))}
      {more}
    </div>
  );
}
