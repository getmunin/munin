'use client';

import { DashboardShell, useActiveMembership } from '@getmunin/dashboard-pages';

export function DashboardChrome({ children }: { children: React.ReactNode }) {
  const { membership } = useActiveMembership();
  const brand = membership?.name?.trim() || 'Munin';

  return (
    <DashboardShell brand={brand} orgLogoUrl={membership?.logoUrl} withConfirmDialog>
      {children}
    </DashboardShell>
  );
}
