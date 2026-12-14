'use client';

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { api } from '../api';
import { authClient } from '../auth-client';
import { getActiveOrgId } from './active-org';
import { readRouteOrgId, useRouteOrgId } from '../org-route';
import { useDashboardBootstrap } from './dashboard-bootstrap';

export type OrgRole = 'owner' | 'admin' | 'member';

interface MembershipDto {
  orgId: string;
  name: string;
  slug: string;
  role: string;
  isDefault: boolean;
  logoUrl?: string | null;
}

export interface ActiveMembership {
  orgId: string;
  name: string;
  slug: string;
  role: OrgRole;
  isDefault: boolean;
  logoUrl?: string | null;
}

interface CacheEntry {
  userId: string | null;
  promise: Promise<MembershipDto[]>;
  rows: MembershipDto[] | undefined;
}

let cache: CacheEntry | null = null;
let generation = 0;
const listeners = new Set<() => void>();

export function invalidateActiveMembershipCache(): void {
  cache = null;
  generation += 1;
  for (const listener of listeners) listener();
}

export function subscribeActiveMembership(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function readGeneration(): number {
  return generation;
}

function fetchMemberships(userId: string | null): Promise<MembershipDto[]> {
  if (cache && cache.userId === userId) return cache.promise;
  const promise = api<MembershipDto[]>('/v1/me/memberships', { crossOrg: true }).then((rows) => {
    if (cache?.promise === promise) cache.rows = rows;
    return rows;
  });
  cache = { userId, promise, rows: undefined };
  promise.catch(() => {
    if (cache?.promise === promise) cache = null;
  });
  return promise;
}

function toMembership(row: MembershipDto | undefined): ActiveMembership | null {
  if (!row || !isOrgRole(row.role)) return null;
  return {
    orgId: row.orgId,
    name: row.name,
    slug: row.slug,
    role: row.role,
    isDefault: row.isDefault,
    logoUrl: row.logoUrl ?? null,
  };
}

function selectPinned(rows: MembershipDto[]): ActiveMembership | null {
  const pinnedOrgId = getActiveOrgId();
  const pinned = pinnedOrgId ? rows.find((m) => m.orgId === pinnedOrgId) : undefined;
  if (!pinned && readRouteOrgId()) return null;
  return toMembership(pinned ?? rows.find((m) => m.isDefault) ?? rows[0]);
}

function selectDefault(rows: MembershipDto[]): ActiveMembership | null {
  return toMembership(rows.find((m) => m.isDefault) ?? rows[0]);
}

function isOrgRole(value: string): value is OrgRole {
  return value === 'owner' || value === 'admin' || value === 'member';
}

function useMembership(select: (rows: MembershipDto[]) => ActiveMembership | null): {
  membership: ActiveMembership | null;
  loading: boolean;
  error: string | null;
} {
  const bootstrap = useDashboardBootstrap();
  const seeded = bootstrap !== null;
  const { data: session, isPending } = authClient.useSession();
  const userId = session?.user?.id ?? null;
  const cacheGeneration = useSyncExternalStore(
    subscribeActiveMembership,
    readGeneration,
    readGeneration,
  );
  const [membership, setMembership] = useState<ActiveMembership | null>(
    bootstrap?.membership ?? null,
  );
  const [loading, setLoading] = useState(!seeded);
  const loadedRef = useRef(seeded);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isPending) return;
    let cancelled = false;
    if (cache?.userId === userId && cache.rows !== undefined) {
      setMembership(select(cache.rows));
      setLoading(false);
      return;
    }
    if (!loadedRef.current) setLoading(true);
    setError(null);
    fetchMemberships(userId)
      .then((rows) => {
        if (!cancelled) {
          loadedRef.current = true;
          setMembership(select(rows));
          setLoading(false);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'unknown error');
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [userId, isPending, seeded, select, cacheGeneration]);

  return { membership, loading, error };
}

export function useActiveMembership(): {
  membership: ActiveMembership | null;
  loading: boolean;
  error: string | null;
  outsideOrg: boolean;
} {
  const routeOrgId = useRouteOrgId();
  const result = useMembership(selectPinned);
  return {
    ...result,
    outsideOrg: !!routeOrgId && !result.loading && !result.error && result.membership === null,
  };
}

export function useDefaultMembership(): {
  membership: ActiveMembership | null;
  loading: boolean;
  error: string | null;
} {
  return useMembership(selectDefault);
}

export function useActiveRole(): { role: OrgRole | null; loading: boolean; error: string | null } {
  const { membership, loading, error } = useActiveMembership();
  return { role: membership?.role ?? null, loading, error };
}

export function isOwnerOrAdmin(role: OrgRole | null): boolean {
  return role === 'owner' || role === 'admin';
}
