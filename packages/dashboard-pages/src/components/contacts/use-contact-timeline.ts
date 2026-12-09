'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { api, ApiError } from '../../api';
import {
  mergeTimelinePages,
  refreshTimelinePage,
  timelinePath,
  type ContactTimelineItem,
  type ContactTimelinePage,
  type TimelineActor,
} from '../../lib/contact-timeline';

export interface ContactTimelineState {
  items: ContactTimelineItem[];
  nextCursor: string | null;
  loaded: boolean;
  error: ApiError | null;
  loadingMore: boolean;
  moreFailed: boolean;
  loadMore: () => Promise<void>;
  retry: () => void;
}

export function useContactTimeline(
  contactId: string,
  actor: TimelineActor | null,
  refreshKey: number,
): ContactTimelineState {
  const [items, setItems] = useState<ContactTimelineItem[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loadedPath, setLoadedPath] = useState<string | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreFailed, setMoreFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const path = timelinePath(contactId, actor);
  const pathRef = useRef(path);
  const loadedPathRef = useRef<string | null>(null);

  useEffect(() => {
    pathRef.current = path;
  }, [path]);

  useEffect(() => {
    loadedPathRef.current = loadedPath;
  }, [loadedPath]);

  useEffect(() => {
    let cancelled = false;
    api<ContactTimelinePage>(path)
      .then((page) => {
        if (cancelled) return;
        const refreshing = loadedPathRef.current === path;
        setItems((current) =>
          refreshing ? refreshTimelinePage(current, page.items, page.nextCursor !== null) : page.items,
        );
        setNextCursor((cursor) => (refreshing && page.nextCursor !== null && cursor !== null ? cursor : page.nextCursor));
        setError(null);
        setMoreFailed(false);
        setLoadedPath(path);
      })
      .catch((err: unknown) => {
        if (!cancelled && err instanceof ApiError) setError(err);
      });
    return () => {
      cancelled = true;
    };
  }, [path, refreshKey, attempt]);

  const loadMore = useCallback(async () => {
    if (!nextCursor || loadedPath !== path) return;
    setLoadingMore(true);
    setMoreFailed(false);
    try {
      const page = await api<ContactTimelinePage>(timelinePath(contactId, actor, nextCursor));
      if (pathRef.current !== path) return;
      setItems((current) => mergeTimelinePages(current, page.items));
      setNextCursor(page.nextCursor);
    } catch (err) {
      if (err instanceof ApiError) setMoreFailed(true);
    } finally {
      setLoadingMore(false);
    }
  }, [actor, contactId, loadedPath, nextCursor, path]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  return {
    items: loadedPath === path ? items : [],
    nextCursor: loadedPath === path ? nextCursor : null,
    loaded: loadedPath === path,
    error,
    loadingMore,
    moreFailed,
    loadMore,
    retry,
  };
}
