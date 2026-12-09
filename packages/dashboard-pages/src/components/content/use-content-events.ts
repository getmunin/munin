'use client';

import { useEffect, useRef } from 'react';
import { useRealtime, type RealtimeEventRow, type SubscriptionChannel } from '../../realtime';

const ORG_CHANNEL: readonly SubscriptionChannel[] = [{ channel: 'org' }];

export const CONTENT_REFRESH_DELAY_MS = 400;
export const KB_EVENT_PREFIXES = ['kb.document.'] as const;
export const CMS_EVENT_PREFIXES = ['cms.entry.', 'cms.collection.'] as const;

export function eventTouches(events: readonly RealtimeEventRow[], key: string, id: string): boolean {
  return events.some((event) => event.payload?.[key] === id);
}

export function useContentEvents(
  prefixes: readonly string[],
  onChange: (events: RealtimeEventRow[]) => void,
): void {
  const handlerRef = useRef(onChange);
  const pending = useRef<RealtimeEventRow[]>([]);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    handlerRef.current = onChange;
  }, [onChange]);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  useRealtime(ORG_CHANNEL, (event) => {
    if (!prefixes.some((prefix) => event.type.startsWith(prefix))) return;
    pending.current.push(event);
    if (timer.current) return;
    timer.current = setTimeout(() => {
      timer.current = null;
      const batch = pending.current;
      pending.current = [];
      handlerRef.current(batch);
    }, CONTENT_REFRESH_DELAY_MS);
  });
}

export function useRefreshOnFocus(onFocus: () => void): void {
  const handlerRef = useRef(onFocus);
  useEffect(() => {
    handlerRef.current = onFocus;
  }, [onFocus]);
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') handlerRef.current();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, []);
}
