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

export function ReachPill({ reach }: { reach: ContactReach }) {
  const t = useTranslations('dashboard.contacts.reach');
  return (
    <Pill tone={REACH_TONE[reach]} marker={reach === 'no_consent' ? 'none' : 'dot'}>
      {t(reach)}
    </Pill>
  );
}

export function WaitingPill({ waitingOn }: { waitingOn: WaitingOn }) {
  const t = useTranslations('dashboard.contacts.waiting');
  return (
    <Pill tone={waitingOn === 'team' ? 'ink' : 'draft'} marker={waitingOn === 'team' ? 'dot' : 'none'}>
      {t(waitingOn)}
    </Pill>
  );
}
