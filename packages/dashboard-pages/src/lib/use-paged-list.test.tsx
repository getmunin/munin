import { StrictMode, type ReactNode } from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type * as ApiModule from '../api';

interface Row {
  id: string;
}

const net = vi.hoisted(() => ({
  calls: [] as {
    path: string;
    resolve: (page: { items: Row[]; nextCursor: string | null; total?: number }) => void;
  }[],
}));

vi.mock('../api', async (importOriginal) => ({
  ...(await importOriginal<typeof ApiModule>()),
  api: (path: string) =>
    new Promise((resolve) => {
      net.calls.push({ path, resolve });
    }),
}));

import { usePagedList } from './use-paged-list';

function wrapper({ children }: { children: ReactNode }) {
  return <StrictMode>{children}</StrictMode>;
}

function answer(
  prefix: string,
  items: Row[],
  nextCursor: string | null = null,
  extra: { total?: number } = {},
) {
  for (const call of net.calls.filter((c) => c.path.startsWith(prefix))) {
    call.resolve({ items, nextCursor, ...extra });
  }
}

describe('usePagedList', () => {
  beforeEach(() => {
    net.calls = [];
  });

  it('keeps the newest filter when an older response arrives last', async () => {
    const { result, rerender } = renderHook(({ path }) => usePagedList<Row>(path), {
      wrapper,
      initialProps: { path: '/v1/kb/documents?spaceId=a' },
    });
    rerender({ path: '/v1/kb/documents?spaceId=b' });

    await act(async () => {
      answer('/v1/kb/documents?spaceId=b', [{ id: 'from-b' }]);
      await Promise.resolve();
    });
    await act(async () => {
      answer('/v1/kb/documents?spaceId=a', [{ id: 'from-a' }]);
      await Promise.resolve();
    });

    await waitFor(() => expect(result.current.settled).toBe(true));
    expect(result.current.items.map((r) => r.id)).toEqual(['from-b']);
  });

  it('appends the next page and drops rows it already has', async () => {
    const { result } = renderHook(() => usePagedList<Row>('/v1/cms/assets'), { wrapper });
    await act(async () => {
      answer('/v1/cms/assets?limit', [{ id: 'one' }, { id: 'two' }], 'c1');
      await Promise.resolve();
    });
    await waitFor(() => expect(result.current.nextCursor).toBe('c1'));

    let more: Promise<void> = Promise.resolve();
    act(() => {
      more = result.current.loadMore();
    });
    await act(async () => {
      answer('/v1/cms/assets?limit=50&cursor=c1', [{ id: 'two' }, { id: 'three' }]);
      await more;
    });

    expect(result.current.items.map((r) => r.id)).toEqual(['one', 'two', 'three']);
    expect(result.current.nextCursor).toBeNull();
  });

  it('keeps the first page head across load-more and replaces it on a new filter', async () => {
    const { result, rerender } = renderHook(
      ({ path }) => usePagedList<Row, { total?: number }>(path),
      { wrapper, initialProps: { path: '/v1/crm/contacts?q=ola' } },
    );
    await act(async () => {
      answer('/v1/crm/contacts?q=ola&limit', [{ id: 'one' }], 'c1', { total: 3 });
      await Promise.resolve();
    });
    await waitFor(() => expect(result.current.head?.total).toBe(3));

    let more: Promise<void> = Promise.resolve();
    act(() => {
      more = result.current.loadMore();
    });
    await act(async () => {
      answer('/v1/crm/contacts?q=ola&limit=50&cursor=c1', [{ id: 'two' }]);
      await more;
    });
    expect(result.current.head?.total).toBe(3);
    expect(result.current.head).not.toHaveProperty('items');

    rerender({ path: '/v1/crm/contacts?q=kari' });
    await act(async () => {
      answer('/v1/crm/contacts?q=kari', [], null, { total: 0 });
      await Promise.resolve();
    });
    await waitFor(() => expect(result.current.head?.total).toBe(0));
  });
});
