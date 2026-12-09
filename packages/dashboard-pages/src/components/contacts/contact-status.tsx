'use client';

import { useTranslations } from 'next-intl';
import { Pill } from '@getmunin/ui';
import type { ContactReach, WaitingOn } from './types';

const REACH_TONE: Record<ContactReach, 'live' | 'draft' | 'warning' | 'danger'> = {
  reachable: 'live',
  no_consent: 'draft',
  undeliverable: 'warning',
  unsubscribed: 'draft',
  do_not_contact: 'danger',
};

export function ReachPill({ reach, className }: { reach: ContactReach; className?: string }) {
  const t = useTranslations('dashboard.contacts.reach');
  return (
    <Pill tone={REACH_TONE[reach]} marker={reach === 'no_consent' ? 'none' : 'dot'} className={className}>
      {t(reach)}
    </Pill>
  );
}

export function WaitingPill({ waitingOn, className }: { waitingOn: WaitingOn; className?: string }) {
  const t = useTranslations('dashboard.contacts.waiting');
  return (
    <Pill
      tone={waitingOn === 'team' ? 'ink' : 'draft'}
      marker={waitingOn === 'team' ? 'dot' : 'none'}
      className={className}
    >
      {t(waitingOn)}
    </Pill>
  );
}
