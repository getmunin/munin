'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { mergeSearch } from '../../lib/content-route';
import { useDebounced } from '../../lib/use-debounced';

export const SEARCH_DEBOUNCE_MS = 300;
export const SEARCH_MIN_CHARS = 2;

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

export function useSearchTerm(
  committed: string | undefined,
  commit: (next: string | null) => void,
): { draft: string; setDraft: (next: string) => void; term: string } {
  const [draft, setDraft] = useState<string | null>(null);
  const touched = draft !== null;
  const shown = draft ?? committed ?? '';
  const debounced = useDebounced(shown.trim(), SEARCH_DEBOUNCE_MS);
  const commitRef = useRef(commit);

  useEffect(() => {
    commitRef.current = commit;
  }, [commit]);

  useEffect(() => {
    if (touched) commitRef.current(debounced || null);
  }, [debounced, touched]);

  const term = touched ? debounced : (committed ?? '').trim();
  return { draft: shown, setDraft, term: term.length >= SEARCH_MIN_CHARS ? term : '' };
}
