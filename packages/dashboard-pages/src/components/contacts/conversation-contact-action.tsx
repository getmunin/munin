'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Check, UserRound } from 'lucide-react';
import { Button, buttonVariants, cn } from '@getmunin/ui';
import { api } from '../../api';
import { isOwnerOrAdmin, useActiveRole } from '../../auth/use-active-role';
import { Link } from '../../i18n-navigation';
import { contactHref } from './contact-link';

interface IdentityResult {
  action: 'created' | 'filled' | 'unchanged' | 'skipped';
  contactId: string | null;
}

export function ConversationContactAction({
  conversationId,
  crmContactId,
  endUserId,
  name,
  className,
}: {
  conversationId: string;
  crmContactId: string | null;
  endUserId: string | null;
  name: string | null;
  className?: string;
}) {
  const t = useTranslations('dashboard.contacts.conversationAction');
  const { role } = useActiveRole();
  const [added, setAdded] = useState<{
    conversationId: string;
    contactId: string | null;
    action: IdentityResult['action'];
  } | null>(null);
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);

  if (!isOwnerOrAdmin(role)) return null;

  const justAdded = added?.conversationId === conversationId ? added : null;
  const contactId = crmContactId ?? justAdded?.contactId ?? null;
  if (contactId) {
    const link = (
      <Link
        href={contactHref(contactId)}
        className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), 'shrink-0 gap-1.5')}
      >
        <UserRound aria-hidden className="size-4" />
        {t('open')}
      </Link>
    );
    if (!justAdded?.contactId) return <span className={cn('flex shrink-0', className)}>{link}</span>;
    return (
      <span className={cn('flex shrink-0 items-center gap-2.5', className)}>
        <span role="status" className="flex items-center gap-1 text-[13px] text-ink-mute dark:text-foreground/60">
          <Check aria-hidden className="size-3.5" />
          {justAdded.action === 'created' ? t('added') : t('linked')}
        </span>
        {link}
      </span>
    );
  }
  if (!endUserId) return null;
  if (justAdded) {
    return (
      <span role="status" className={cn('shrink-0 text-[13px] text-ink-mute', className)}>
        {t('skipped')}
      </span>
    );
  }

  const add = async () => {
    setPending(true);
    setFailed(false);
    try {
      const result = await api<IdentityResult>('/v1/crm/contacts/from-conversation', {
        method: 'POST',
        body: JSON.stringify(name ? { conversationId, name } : { conversationId }),
      });
      setAdded({ conversationId, contactId: result.contactId, action: result.action });
    } catch {
      setFailed(true);
    } finally {
      setPending(false);
    }
  };

  return (
    <span className={cn('flex shrink-0 items-center gap-2', className)}>
      {failed ? <span className="text-[13px] text-alert-bad-ink">{t('failed')}</span> : null}
      <Button variant="outline" size="sm" className="gap-1.5" pending={pending} onClick={() => void add()}>
        <UserRound aria-hidden className="size-4" />
        {t('add')}
      </Button>
    </span>
  );
}
