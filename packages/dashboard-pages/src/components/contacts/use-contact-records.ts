'use client';

import { useCallback, useEffect, useState } from 'react';
import { api } from '../../api';
import { useRefreshOnFocus } from '../../lib/use-console-events';
import type { ContactRecordsDto } from './types';

export interface ContactRecordsState {
  records: ContactRecordsDto | null;
  failed: boolean;
  retry: () => void;
}

export function useContactRecords(contactId: string, refreshKey: number): ContactRecordsState {
  const [loaded, setLoaded] = useState<{ id: string; records: ContactRecordsDto | null; failed: boolean } | null>(
    null,
  );
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  useRefreshOnFocus(retry);

  useEffect(() => {
    let cancelled = false;
    api<ContactRecordsDto>(`/v1/crm/contacts/${encodeURIComponent(contactId)}/records`)
      .then((records) => {
        if (!cancelled) setLoaded({ id: contactId, records, failed: false });
      })
      .catch(() => {
        if (!cancelled) setLoaded((prev) => ({ id: contactId, records: prev?.id === contactId ? prev.records : null, failed: true }));
      });
    return () => {
      cancelled = true;
    };
  }, [contactId, refreshKey, attempt]);

  const current = loaded?.id === contactId ? loaded : null;
  return { records: current?.records ?? null, failed: current?.failed ?? false, retry };
}
