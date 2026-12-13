'use client';

import { useEffect, useState } from 'react';
import { api } from '../../api';
import { isOwnerOrAdmin, useActiveRole } from '../../auth/use-active-role';
import { formatPhoneNumber } from '../../lib/format-phone';
import type { ContactProfileDto } from './types';

export function useContactName(contactId: string | null): string | null {
  const { role } = useActiveRole();
  const canRead = isOwnerOrAdmin(role);
  const [loaded, setLoaded] = useState<{ id: string; name: string | null } | null>(null);

  useEffect(() => {
    if (!contactId || !canRead) return;
    let cancelled = false;
    api<ContactProfileDto>(`/v1/crm/contacts/${encodeURIComponent(contactId)}`)
      .then((profile) => {
        if (cancelled) return;
        const { name, email, phone } = profile.contact;
        setLoaded({ id: contactId, name: name ?? email ?? (phone ? formatPhoneNumber(phone) : null) });
      })
      .catch(() => {
        if (!cancelled) setLoaded({ id: contactId, name: null });
      });
    return () => {
      cancelled = true;
    };
  }, [contactId, canRead]);

  return loaded && loaded.id === contactId ? loaded.name : null;
}
