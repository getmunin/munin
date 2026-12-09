'use client';

import type { ReactNode } from 'react';
import { cn } from '@getmunin/ui';
import { isOwnerOrAdmin, useActiveRole } from '../../auth/use-active-role';
import { Link } from '../../i18n-navigation';

export function contactHref(contactId: string): string {
  return `/dashboard/contacts/${contactId}`;
}

export function ContactLink({
  contactId,
  children,
  className,
}: {
  contactId: string | null | undefined;
  children: ReactNode;
  className?: string;
}) {
  const { role } = useActiveRole();
  if (!contactId || !isOwnerOrAdmin(role)) return <>{children}</>;
  return (
    <Link
      href={contactHref(contactId)}
      onClick={(event) => event.stopPropagation()}
      className={cn(
        'underline decoration-rule-field decoration-1 underline-offset-[3px] transition-colors duration-fast hover:decoration-current',
        className,
      )}
    >
      {children}
    </Link>
  );
}
