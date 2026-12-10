'use client';

import { useEffect, useRef } from 'react';
import { useRealtime, type RealtimeEventRow, type SubscriptionChannel } from '../realtime';

const ORG_CHANNEL: readonly SubscriptionChannel[] = [{ channel: 'org' }];

export const CONSOLE_REFRESH_DELAY_MS = 400;

export function eventTouches(events: readonly RealtimeEventRow[], key: string, id: string): boolean {
  return events.some((event) => event.payload?.[key] === id);
}

export function useConsoleEvents(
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
    }, CONSOLE_REFRESH_DELAY_MS);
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
