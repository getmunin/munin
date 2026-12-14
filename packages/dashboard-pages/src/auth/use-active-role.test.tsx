import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

const memberships = vi.fn<() => Promise<unknown[]>>();

vi.mock('../auth-client', () => ({
  authClient: { useSession: () => ({ data: { user: { id: 'usr_1' } }, isPending: false }) },
}));
vi.mock('./dashboard-bootstrap', () => ({ useDashboardBootstrap: () => null }));
vi.mock('../api', () => ({ api: (): Promise<unknown[]> => memberships() }));

const { clearActiveOrgId } = await import('./active-org');
const { invalidateActiveMembershipCache, useActiveMembership } = await import('./use-active-role');

const ACME = {
  orgId: 'org_acme',
  name: 'Acme',
  slug: 'acme',
  role: 'owner',
  isDefault: true,
  logoUrl: null,
};

function Probe() {
  const { membership, loading } = useActiveMembership();
  return (
    <>
      <span data-testid="name">{membership?.name ?? ''}</span>
      <span data-testid="logo">{membership?.logoUrl ?? 'none'}</span>
      <span data-testid="loading">{String(loading)}</span>
    </>
  );
}

async function flush() {
  await act(() => Promise.resolve());
}

describe('useActiveMembership', () => {
  beforeEach(() => {
    clearActiveOrgId();
    invalidateActiveMembershipCache();
    memberships.mockReset();
  });

  afterEach(() => {
    invalidateActiveMembershipCache();
  });

  it('carries the org logo url from the memberships response', async () => {
    memberships.mockResolvedValue([{ ...ACME, logoUrl: 'https://api.example.com/logo?v=1' }]);
    render(<Probe />);
    await flush();
    expect(screen.getByTestId('logo').textContent).toBe('https://api.example.com/logo?v=1');
  });

  it('treats a response without logoUrl as no logo', async () => {
    const { logoUrl: _omit, ...withoutLogo } = ACME;
    memberships.mockResolvedValue([withoutLogo]);
    render(<Probe />);
    await flush();
    expect(screen.getByTestId('logo').textContent).toBe('none');
  });

  it('refetches mounted readers on invalidate, so a new logo or name reaches the header without a reload', async () => {
    memberships.mockResolvedValue([ACME]);
    render(<Probe />);
    await flush();
    expect(screen.getByTestId('name').textContent).toBe('Acme');

    memberships.mockResolvedValue([
      { ...ACME, name: 'Acme Two', logoUrl: 'https://api.example.com/logo?v=2' },
    ]);
    await act(() => {
      invalidateActiveMembershipCache();
      return Promise.resolve();
    });
    expect(screen.getByTestId('loading').textContent).toBe('false');
    await flush();

    expect(screen.getByTestId('name').textContent).toBe('Acme Two');
    expect(screen.getByTestId('logo').textContent).toBe('https://api.example.com/logo?v=2');
  });
});
