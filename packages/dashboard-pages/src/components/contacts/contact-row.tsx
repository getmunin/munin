'use client';

import { useTranslations } from 'next-intl';
import { Avatar, AvatarFallback, cn } from '@getmunin/ui';
import { initialsOf } from '../../lib/initials';
import { contactLabel, contactSubline, rowReachFlag, rowTime } from '../../lib/contact-status';
import { useRelative } from '../../lib/use-relative';
import { RowTime } from '../dashboard/queue-row';
import { ReachPill, WaitingPill } from './contact-status';
import type { ContactRow as Row, ContactSort } from './types';

export function ContactRow({
  contact,
  sort,
  active,
  onSelect,
  onCompany,
}: {
  contact: Row;
  sort: ContactSort;
  active: boolean;
  onSelect: () => void;
  onCompany: (companyId: string) => void;
}) {
  const t = useTranslations('dashboard.contacts');
  const relative = useRelative();
  const label = contactLabel(contact);
  const sub = contactSubline(contact);
  const flag = rowReachFlag(contact.reach);
  const time = rowTime(sort, contact);
  const hasSub = Boolean(sub.title || sub.company || sub.fallback);
  return (
    <li>
      <div
        className={cn(
          'relative grid grid-cols-[36px_minmax(0,1fr)_auto] gap-3.5 border-b border-rule-soft px-5 py-3.5 transition-colors duration-fast ease-munin dark:border-rule-on-dark',
          hasSub ? 'items-start' : 'items-center',
          active ? 'bg-cobalt-tint dark:bg-cobalt/15' : 'hover:bg-ink/[0.04] dark:hover:bg-white/[0.04]',
        )}
      >
        <Avatar size="lg" className="self-center !size-9">
          <AvatarFallback>{initialsOf(label, '?')}</AvatarFallback>
        </Avatar>
        <span className="flex min-w-0 flex-col gap-0.5">
          <button
            type="button"
            aria-current={active ? 'true' : undefined}
            onClick={onSelect}
            className={cn(
              'truncate text-left text-base font-medium outline-none after:absolute after:inset-0 after:content-[\'\'] focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-ring',
              label ? 'text-ink dark:text-foreground' : 'text-ink-mute',
            )}
          >
            {label ?? t('unnamed')}
          </button>
          {hasSub ? (
            <span
              title={[sub.title, sub.company, sub.fallback].filter(Boolean).join(' · ') || undefined}
              className="flex min-w-0 items-center gap-1 truncate text-[14.5px] text-ink-mute dark:text-foreground/50"
            >
              {sub.title ? (
                <span className={cn('truncate', sub.company ? 'max-w-[60%] shrink-0' : null)}>{sub.title}</span>
              ) : null}
              {sub.title && sub.company ? <span aria-hidden>·</span> : null}
              {sub.company && contact.companyId ? (
                <button
                  type="button"
                  onClick={() => onCompany(contact.companyId!)}
                  title={t('showCompany', { company: sub.company })}
                  className="relative z-10 truncate rounded-sm text-left underline-offset-2 hover:text-ink hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:hover:text-foreground"
                >
                  {sub.company}
                </button>
              ) : sub.company ? (
                <span className="truncate">{sub.company}</span>
              ) : null}
              {sub.fallback ? <span className="truncate">{sub.fallback}</span> : null}
            </span>
          ) : null}
        </span>
        <span className="flex min-w-[56px] flex-col items-end gap-1.5">
          <RowTime>
            {time.at ? relative(time.at) : t('neverContacted')}
          </RowTime>
          {contact.waitingOn === 'team' ? <WaitingPill waitingOn="team" /> : null}
          {flag ? <ReachPill reach={flag} /> : null}
        </span>
      </div>
    </li>
  );
}
