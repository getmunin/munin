'use client';

import Image from 'next/image';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import { ArrowLeft, LogOut, Menu, Settings } from 'lucide-react';
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  Sheet,
  SheetContent,
  SheetTitle,
  cn,
} from '@getmunin/ui';
import { api } from '../api';
import { authClient } from '../auth-client';
import { initialsOf } from '../lib/initials';
import { MUNIN_LOGO_SRC, logoDarkClass } from '../lib/brand-logo';
import { clearActiveOrgId } from '../auth/active-org';
import { isOwnerOrAdmin, useActiveRole } from '../auth/use-active-role';
import { Link, usePathname, useRouter } from '../i18n-navigation';
import { useRealtime, type RealtimeEventRow } from '../realtime';
import {
  consoleGroupsForRole,
  consoleGroupsForSetup,
  isConsoleItemActive,
  OSS_CONSOLE_GROUPS,
  type ConsoleBadge,
  type ConsoleNavGroup,
  type ConsoleNavItem,
} from '../nav/console-groups';
import type { QueueCounts } from '../components/dashboard/conversation-queue';
import type { InboxQueueResponse } from '../components/dashboard/inbox-types';
import { countReviewDecisions } from '../components/dashboard/review-queue';
import { useSetupState } from '../components/first-run';
import { BrandHead, BrandMark } from './brand-head';
import { BrandPill, OrgLogo } from './brand-pill';
import { MobileBackProvider, useMobileBackAction } from './mobile-back';
import { DocumentTitleDetailContext, useDocumentTitle } from '../components/document-title';
import { documentTitle } from '../lib/document-title';

interface ConsoleBadges {
  queue: number;
  review: number;
}

const EMPTY_BADGES: ConsoleBadges = { queue: 0, review: 0 };

const FULL_BLEED_PREFIXES = [
  '/dashboard/conversations',
  '/dashboard/review',
  '/dashboard/contacts',
  '/dashboard/content',
];

function isFullBleed(pathname: string): boolean {
  return FULL_BLEED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

const REFRESH_PREFIXES = [
  'conversation.',
  'kb.',
  'crm.merge_proposal.',
  'outreach.proposal.',
  'outreach.broadcast.',
  'cms.entry.',
];

function useConsoleData(isAdmin: boolean, roleLoading: boolean): { badges: ConsoleBadges } {
  const [badges, setBadges] = useState<ConsoleBadges>(EMPTY_BADGES);

  const load = useCallback(() => {
    if (roleLoading) return;
    if (!isAdmin) {
      void api<QueueCounts>('/v1/conversations/queue/counts')
        .then((res) => setBadges({ queue: res.total, review: 0 }))
        .catch(() => undefined);
      return;
    }
    void api<InboxQueueResponse>('/v1/inbox')
      .then((res) =>
        setBadges({
          queue: res.liveTotal,
          review: countReviewDecisions(res.waiting),
        }),
      )
      .catch(() => undefined);
  }, [isAdmin, roleLoading]);

  useEffect(() => {
    load();
  }, [load]);

  const onEvent = useCallback(
    (event: RealtimeEventRow) => {
      if (REFRESH_PREFIXES.some((prefix) => event.type.startsWith(prefix))) load();
    },
    [load],
  );
  const subscriptions = useMemo(() => [{ channel: 'org' } as const], []);
  useRealtime(subscriptions, onEvent);

  return { badges };
}

function badgeValue(badge: ConsoleBadge | undefined, badges: ConsoleBadges): number {
  return badge ? badges[badge] : 0;
}

function NavCount({ count }: { count: number }) {
  return (
    <span className="inline-flex min-w-[20px] shrink-0 items-center justify-center rounded-full bg-cobalt px-1.5 font-mono text-[11px] leading-[18px] text-paper dark:bg-cobalt-soft dark:text-ink">
      {count}
    </span>
  );
}

function TopNav({
  items,
  badges,
}: {
  items: ConsoleNavItem[];
  badges: ConsoleBadges;
}) {
  const tNav = useTranslations('nav');
  const pathname = usePathname();

  return (
    <nav aria-label={tNav('primary')} className="hidden min-w-0 lg:block">
      <ul className="flex items-center gap-1">
        {items.map((item) => {
          const active = isConsoleItemActive(pathname, item.href);
          const count = badgeValue(item.badge, badges);
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'flex h-9 items-center gap-2 whitespace-nowrap rounded-full px-3 text-[14.5px] transition-colors duration-fast ease-munin',
                  active
                    ? 'font-semibold text-ink dark:text-foreground'
                    : 'text-ink-mute hover:bg-paper-deep hover:text-ink dark:hover:bg-white/[0.08] dark:hover:text-foreground',
                )}
              >
                {tNav(item.labelKey)}
                {count > 0 ? <NavCount count={count} /> : null}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

function NavList({
  groups,
  badges,
  onNavigate,
}: {
  groups: ConsoleNavGroup[];
  badges: ConsoleBadges;
  onNavigate?: () => void;
}) {
  const tNav = useTranslations('nav');
  const pathname = usePathname();

  return (
    <nav>
      <ul className="space-y-0.5 px-3">
        {groups
          .flatMap((group) => group.items)
          .map((item) => {
            const active = isConsoleItemActive(pathname, item.href);
            const count = badgeValue(item.badge, badges);
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  onClick={onNavigate}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'flex items-center justify-between gap-2 rounded-full px-4 py-2.5 text-[14.5px] transition-colors duration-fast ease-munin',
                    active
                      ? 'bg-paper-deep font-semibold text-ink dark:bg-white/[0.08] dark:text-foreground'
                      : 'text-ink-soft hover:bg-paper-deep hover:text-ink dark:text-foreground/70 dark:hover:bg-white/[0.08] dark:hover:text-foreground',
                  )}
                >
                  <span className="truncate">{tNav(item.labelKey)}</span>
                  {count > 0 ? <NavCount count={count} /> : null}
                </Link>
              </li>
            );
          })}
      </ul>
    </nav>
  );
}

function UserMenu({
  name,
  email,
  onSignOut,
}: {
  name: string | null | undefined;
  email: string | null | undefined;
  onSignOut: () => void;
}) {
  const tNav = useTranslations('nav');
  const tCommon = useTranslations('common');

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <button
            type="button"
            aria-label={tNav('openUserMenu')}
            className="flex size-9 shrink-0 items-center justify-center rounded-full bg-ink text-[13px] font-medium text-paper outline-none transition-transform duration-fast ease-munin focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background active:scale-[0.97] dark:bg-foreground dark:text-background"
          />
        }
      >
        {initialsOf(name ?? null, email ?? '?')}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <div className="px-2 py-2">
          {name ? (
            <p className="truncate text-[14.5px] font-medium text-ink dark:text-foreground">{name}</p>
          ) : null}
          {email ? <p className="truncate text-[13px] text-ink-mute">{email}</p> : null}
        </div>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={onSignOut}>
          <LogOut aria-hidden className="size-4" />
          {tCommon('signOut')}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function SheetUserFooter({
  name,
  email,
  onSignOut,
}: {
  name: string | null | undefined;
  email: string | null | undefined;
  onSignOut: () => void;
}) {
  const tCommon = useTranslations('common');
  const label = name ?? email ?? '';

  return (
    <div className="flex shrink-0 items-center gap-3 border-t border-rule-soft px-5 py-4 dark:border-rule-on-dark">
      <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-ink text-[13px] font-medium text-paper dark:bg-foreground dark:text-background">
        {initialsOf(name ?? null, email ?? '?')}
      </span>
      <span className="min-w-0 flex-1 truncate text-[14.5px] text-ink dark:text-foreground">
        {label}
      </span>
      <Button variant="ghost" size="sm" onClick={onSignOut}>
        <LogOut aria-hidden />
        {tCommon('signOut')}
      </Button>
    </div>
  );
}

export interface ConsoleShellProps {
  brand: string;
  brandHref?: string;
  logoSrc?: string;
  orgLogoUrl?: string | null;
  headSlot?: ReactNode;
  brandSlot?: ReactNode;
  children: ReactNode;
}

export function ConsoleShell(props: ConsoleShellProps) {
  return (
    <MobileBackProvider>
      <ConsoleShellInner {...props} />
    </MobileBackProvider>
  );
}

function ConsoleShellInner({
  brand,
  brandHref = '/dashboard',
  logoSrc = MUNIN_LOGO_SRC,
  orgLogoUrl,
  headSlot,
  brandSlot,
  children,
}: ConsoleShellProps) {
  const tNav = useTranslations('nav');
  const pathname = usePathname();
  const router = useRouter();
  const { data: session } = authClient.useSession();
  const { role, loading: roleLoading } = useActiveRole();
  const { badges } = useConsoleData(isOwnerOrAdmin(role), roleLoading);
  const waitingTotal = badges.queue + badges.review;
  const backAction = useMobileBackAction();
  const [menuOpen, setMenuOpen] = useState(false);
  const [titleDetail, setTitleDetail] = useState<string | null>(null);

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!roleLoading && role && !isOwnerOrAdmin(role) && pathname === '/dashboard') {
      router.replace('/dashboard/conversations');
    }
  }, [roleLoading, role, pathname, router]);

  const setup = useSetupState();
  const groups = consoleGroupsForSetup(
    consoleGroupsForRole(OSS_CONSOLE_GROUPS, isOwnerOrAdmin(role)),
    !setup.loading && setup.isFirstRun,
  );
  const width = isFullBleed(pathname) ? 'max-w-none' : 'max-w-[1440px]';
  const activeItem = groups
    .flatMap((g) => g.items)
    .find((item) => isConsoleItemActive(pathname, item.href));

  const signOut = () => {
    void (async () => {
      await authClient.signOut();
      clearActiveOrgId();
      router.push('/login');
    })();
  };

  const sectionLabel = activeItem ? tNav(activeItem.labelKey) : null;
  useDocumentTitle(documentTitle([titleDetail, sectionLabel, brand], 'Munin'));

  const allItems = groups.flatMap((g) => g.items);
  const primaryItems = allItems.filter((item) => !item.trailingArrow);
  const utilityItems = allItems.filter((item) => item.trailingArrow);

  return (
    <div className="flex h-full min-h-0 flex-col bg-background">
      <a
        href="#main-content"
        className="fixed left-4 top-3 z-50 -translate-y-[200%] rounded-full bg-ink px-4 py-2 text-[14.5px] font-medium text-paper outline-none focus:translate-y-0 focus:ring-2 focus:ring-ring focus:ring-offset-2 focus:ring-offset-background dark:bg-foreground dark:text-background"
      >
        {tNav('skipToContent')}
      </a>
      <header className="z-30 shrink-0 border-b border-rule-soft bg-background dark:border-rule-on-dark">
        <div className={cn('mx-auto flex h-[62px] w-full items-center gap-3 px-5 md:gap-4 md:px-8', width)}>
          {backAction ? (
            <button
              type="button"
              onClick={backAction.onBack}
              aria-label={backAction.label}
              className="flex min-w-0 flex-1 items-center gap-2.5 text-left md:hidden"
            >
              <ArrowLeft aria-hidden className="size-4 shrink-0 text-ink dark:text-foreground" />
              {backAction.title ? (
                <span className="flex min-w-0 flex-col">
                  <span className="truncate text-sm font-medium leading-tight text-ink dark:text-foreground">
                    {backAction.title}
                  </span>
                  {backAction.meta ? (
                    <span className="truncate text-[13px] font-medium text-ink-mute">
                      {backAction.meta}
                    </span>
                  ) : null}
                </span>
              ) : (
                <span className="text-[13px] font-medium text-ink-label">{backAction.label}</span>
              )}
            </button>
          ) : null}
          {brandSlot ? (
            <div className={cn('min-w-0 shrink md:shrink-0', backAction ? 'hidden md:block' : 'block')}>
              {brandSlot}
            </div>
          ) : headSlot ? (
            <div
              className={cn(
                'flex h-10 min-w-0 shrink items-center gap-2.5 rounded-full bg-paper-deep py-1 pl-1.5 pr-3 md:shrink-0 md:pr-4 dark:bg-white/[0.06]',
                backAction ? 'hidden md:flex' : 'flex',
              )}
            >
              <BrandHead
                brand={brand}
                brandHref={brandHref}
                logoSrc={logoSrc}
                logoSize={28}
                logoClassName="size-7"
                headSlot={headSlot}
                brandClassName="max-w-[200px] text-[14.5px] font-semibold text-ink max-sm:hidden dark:text-foreground"
              />
            </div>
          ) : (
            <BrandPill
              name={brand}
              href={brandHref}
              logoUrl={orgLogoUrl}
              logoSrc={logoSrc}
              nameClassName="max-sm:hidden"
              className={cn('max-sm:pr-2 md:shrink-0', backAction ? 'hidden md:flex' : 'flex')}
            />
          )}

          <TopNav items={primaryItems} badges={badges} />

          <div className="ml-auto flex min-w-0 items-center gap-1.5">
            {utilityItems.map((item) => {
              const active = isConsoleItemActive(pathname, item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'hidden h-9 items-center gap-2 whitespace-nowrap rounded-full px-3 text-[14.5px] transition-colors duration-fast ease-munin lg:flex',
                    active
                      ? 'font-semibold text-ink dark:text-foreground'
                      : 'text-ink-mute hover:bg-paper-deep hover:text-ink dark:hover:bg-white/[0.08] dark:hover:text-foreground',
                  )}
                >
                  <Settings aria-hidden className="size-4" />
                  {tNav(item.labelKey)}
                </Link>
              );
            })}
            <div className="hidden lg:block">
              <UserMenu
                name={session?.user?.name}
                email={session?.user?.email}
                onSignOut={signOut}
              />
            </div>
            <button
              type="button"
              onClick={() => setMenuOpen(true)}
              aria-label={
                waitingTotal > 0 ? tNav('openMenuWaiting', { count: waitingTotal }) : tNav('openMenu')
              }
              className="flex h-9 min-w-0 items-center gap-2 rounded-full px-2.5 text-[14.5px] font-medium text-ink hover:bg-paper-deep lg:hidden dark:text-foreground dark:hover:bg-white/[0.08]"
            >
              {activeItem ? <span className="truncate">{tNav(activeItem.labelKey)}</span> : null}
              <span className="relative flex shrink-0">
                <Menu aria-hidden className="size-5 text-ink dark:text-foreground" />
                {waitingTotal > 0 ? (
                  <span
                    aria-hidden
                    className="absolute -right-2.5 -top-2 rounded-full ring-2 ring-background"
                  >
                    <NavCount count={waitingTotal} />
                  </span>
                ) : null}
              </span>
            </button>
          </div>
        </div>
      </header>

      <main
        id="main-content"
        tabIndex={-1}
        className="min-h-0 min-w-0 flex-1 overflow-y-auto overflow-x-clip bg-background outline-none"
      >
        <DocumentTitleDetailContext.Provider value={setTitleDetail}>
          <div className={cn('mx-auto h-full w-full', width)}>{children}</div>
        </DocumentTitleDetailContext.Provider>
      </main>

      <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
        <SheetContent side="left" className="max-w-[320px] border-0 p-0">
          <div className="flex h-full flex-col bg-background">
            {brandSlot ? (
              <div className="flex items-center px-4 pb-4 pt-4">
                <SheetTitle className="sr-only">{brand}</SheetTitle>
                <div className="min-w-0">{brandSlot}</div>
              </div>
            ) : (
            <div className="flex items-center gap-2.5 px-5 pb-4 pt-5 font-sans text-[14.5px] font-semibold tracking-normal text-ink dark:text-foreground">
              <BrandMark href={brandHref} label={brand}>
                {headSlot ? (
                  <Image src={logoSrc} alt="" aria-hidden width={26} height={26} className={cn('block size-[26px] shrink-0 object-contain', logoDarkClass(logoSrc))} />
                ) : (
                  <OrgLogo src={orgLogoUrl} name={brand} fallbackSrc={logoSrc} className="size-[26px]" />
                )}
              </BrandMark>
              {headSlot ? (
                <>
                  <SheetTitle className="sr-only">{brand}</SheetTitle>
                  <div className="min-w-0">{headSlot}</div>
                </>
              ) : (
                <SheetTitle className="min-w-0 truncate font-sans text-[14.5px] font-semibold tracking-normal">
                  {brand}
                </SheetTitle>
              )}
            </div>
            )}
            <div className="min-h-0 flex-1 overflow-y-auto py-2">
              <NavList groups={groups} badges={badges} onNavigate={() => setMenuOpen(false)} />
            </div>
            <SheetUserFooter
              name={session?.user?.name}
              email={session?.user?.email}
              onSignOut={signOut}
            />
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}
