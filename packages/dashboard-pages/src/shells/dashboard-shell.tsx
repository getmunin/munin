'use client';

import type { ReactNode } from 'react';
import { PageSpinner } from '@getmunin/ui';
import { useDashboardGate } from '../auth/use-dashboard-gate';
import { SystemAlertsBanner } from '../components/system-alerts-banner';
import { SetupStateProvider } from '../components/first-run';
import { ConfirmDialogProvider } from '../components/confirm-dialog';
import { usePathname } from '../i18n-navigation';
import { useActiveMembership } from '../auth/use-active-role';
import { useRouteOrgId } from '../org-route';
import { OutsideOrg } from '../components/outside-org';
import { MUNIN_LOGO_SRC } from '../lib/brand-logo';
import { BrandHead } from './brand-head';
import { BrandPill } from './brand-pill';
import { ConsoleShell } from './console-shell';

export interface DashboardShellProps {
  brand: string;
  brandHref?: string;
  logoSrc?: string;
  orgLogoUrl?: string | null;
  leftSlot?: ReactNode;
  brandSlot?: ReactNode;
  withConfirmDialog?: boolean;
  children: ReactNode;
}

const HEAD_ONLY_PREFIXES = ['/dashboard/oauth/consent'];

export function DashboardShell(props: DashboardShellProps) {
  const pathname = usePathname();
  if (HEAD_ONLY_PREFIXES.some((prefix) => pathname.startsWith(prefix))) {
    return <HeadOnlyShell {...props} />;
  }
  return <ConsoleDashboardShell {...props} />;
}

function HeadOnlyShell({
  brand,
  brandHref = '/dashboard',
  logoSrc = MUNIN_LOGO_SRC,
  orgLogoUrl,
  leftSlot,
  brandSlot,
  children,
}: DashboardShellProps) {
  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <header className="sticky top-0 z-20 flex h-[62px] shrink-0 items-center gap-3 border-b border-rule-soft bg-background px-5 md:px-8 dark:border-rule-on-dark">
        {brandSlot ? (
          <div className="min-w-0">{brandSlot}</div>
        ) : leftSlot ? (
          <BrandHead
            brand={brand}
            brandHref={brandHref}
            logoSrc={logoSrc}
            logoSize={28}
            logoClassName="size-7"
            headSlot={leftSlot}
            brandClassName="text-[14.5px] font-semibold text-ink dark:text-foreground"
          />
        ) : (
          <BrandPill name={brand} href={brandHref} logoUrl={orgLogoUrl} logoSrc={logoSrc} />
        )}
      </header>
      <div className="min-h-0 flex-1">{children}</div>
    </div>
  );
}

function ConsoleDashboardShell({
  brand,
  brandHref,
  logoSrc = MUNIN_LOGO_SRC,
  orgLogoUrl,
  leftSlot,
  brandSlot,
  withConfirmDialog = false,
  children,
}: DashboardShellProps) {
  const { ready, signedIn } = useDashboardGate();
  const routeOrgId = useRouteOrgId();
  const { outsideOrg } = useActiveMembership();

  if (signedIn && outsideOrg && routeOrgId) {
    return <OutsideOrg orgId={routeOrgId} />;
  }

  const content = (
    <SetupStateProvider enabled={signedIn}>
      {ready ? (
        <div className="group flex h-dvh flex-col bg-background">
          <SystemAlertsBanner />
          <div className="min-h-0 flex-1">
            <ConsoleShell
              brand={brand}
              brandHref={brandHref}
              logoSrc={logoSrc}
              orgLogoUrl={orgLogoUrl}
              headSlot={leftSlot}
              brandSlot={brandSlot}
            >
              {children}
            </ConsoleShell>
          </div>
        </div>
      ) : (
        <PageSpinner className="min-h-screen bg-background" />
      )}
    </SetupStateProvider>
  );

  return withConfirmDialog ? <ConfirmDialogProvider>{content}</ConfirmDialogProvider> : content;
}
