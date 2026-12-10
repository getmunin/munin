'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { api, ApiError } from '../../api';

export const PAGE_SIZE = 50;
const MAX_PAGE = 200;
const AUTO_RETRY_MS = 30_000;

interface Page<T> {
  items: T[];
  nextCursor?: string | null;
}

function withParams(path: string, params: Record<string, string>): string {
  const query = new URLSearchParams(params).toString();
  return `${path}${path.includes('?') ? '&' : '?'}${query}`;
}

export interface PagedList<T> {
  items: T[];
  nextCursor: string | null;
  loaded: boolean;
  settled: boolean;
  error: ApiError | null;
  retrying: boolean;
  loadingMore: boolean;
  retry: () => void;
  loadMore: () => Promise<void>;
  refresh: () => void;
}

export function usePagedList<T extends { id: string }>(path: string | null): PagedList<T> {
  const [items, setItems] = useState<T[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loadedPath, setLoadedPath] = useState<string | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [retrying, setRetrying] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const sizeRef = useRef(PAGE_SIZE);
  const itemsRef = useRef<T[]>([]);
  const lastPathRef = useRef<string | null>(null);

  useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  useEffect(() => {
    if (path === null) return;
    if (lastPathRef.current !== path) {
      lastPathRef.current = path;
      sizeRef.current = PAGE_SIZE;
    }
    let cancelled = false;
    api<Page<T>>(withParams(path, { limit: String(sizeRef.current) }))
      .then((page) => {
        if (cancelled) return;
        setItems(page.items);
        setNextCursor(page.nextCursor ?? null);
        setError(null);
        setLoadedPath(path);
      })
      .catch((err: unknown) => {
        if (!cancelled && err instanceof ApiError) setError(err);
      })
      .finally(() => {
        if (!cancelled) setRetrying(false);
      });
    return () => {
      cancelled = true;
    };
  }, [path, attempt]);

  const loaded = loadedPath !== null;

  useEffect(() => {
    if (!error || loaded) return;
    const id = setInterval(() => setAttempt((n) => n + 1), AUTO_RETRY_MS);
    return () => clearInterval(id);
  }, [error, loaded]);

  const loadMore = useCallback(async () => {
    if (!nextCursor || path === null || loadedPath !== path) return;
    setLoadingMore(true);
    try {
      const page = await api<Page<T>>(
        withParams(path, { limit: String(PAGE_SIZE), cursor: nextCursor }),
      );
      if (lastPathRef.current !== path) return;
      setItems((current) => {
        const seen = new Set(current.map((item) => item.id));
        const merged = [...current, ...page.items.filter((item) => !seen.has(item.id))];
        sizeRef.current = Math.min(Math.max(PAGE_SIZE, merged.length), MAX_PAGE);
        return merged;
      });
      setNextCursor(page.nextCursor ?? null);
    } catch (err) {
      if (err instanceof ApiError) setError(err);
    } finally {
      setLoadingMore(false);
    }
  }, [nextCursor, path, loadedPath]);

  const retry = useCallback(() => {
    setRetrying(true);
    setAttempt((n) => n + 1);
  }, []);

  const refresh = useCallback(() => {
    sizeRef.current = Math.min(Math.max(PAGE_SIZE, itemsRef.current.length), MAX_PAGE);
    setAttempt((n) => n + 1);
  }, []);

  return {
    items,
    nextCursor,
    loaded,
    settled: loadedPath === path,
    error,
    retrying,
    loadingMore,
    retry,
    loadMore,
    refresh,
  };
}
