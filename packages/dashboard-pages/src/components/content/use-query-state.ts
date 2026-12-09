'use client';

import { useCallback, useEffect, useState } from 'react';
import { mergeSearch } from '../../lib/content-route';

export function useQueryState<K extends string>(
  keys: readonly K[],
): [Record<K, string> | null, (updates: Partial<Record<K, string | null>>) => void] {
  const [state, setState] = useState<Record<K, string> | null>(null);
  const signature = keys.join('|');

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const next = {} as Record<K, string>;
    for (const key of signature.split('|') as K[]) next[key] = params.get(key) ?? '';
    setState(next);
  }, [signature]);

  const update = useCallback((updates: Partial<Record<K, string | null>>) => {
    setState((current) => {
      if (!current) return current;
      const next = { ...current };
      for (const [key, value] of Object.entries(updates) as [K, string | null][]) {
        next[key] = value ?? '';
      }
      return next;
    });
    const search = mergeSearch(
      window.location.search,
      updates as Record<string, string | null>,
    );
    window.history.replaceState(
      window.history.state,
      '',
      `${window.location.pathname}${search}${window.location.hash}`,
    );
  }, []);

  return [state, update];
}
