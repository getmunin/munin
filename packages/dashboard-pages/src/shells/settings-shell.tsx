'use client';

import { useEffect, type ReactNode } from 'react';
import {
  Activity,
  Blocks,
  Bot,
  Building2,
  ChartLine,
  Gauge,
  KeyRound,
  MessagesSquare,
  ScrollText,
  Send,
  ShieldCheck,
  Sparkles,
  UserRound,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { PageSpinner, cn } from '@getmunin/ui';
import { isOwnerOrAdmin, useActiveRole } from '../auth/use-active-role';
import { Link, usePathname, useRouter } from '../i18n-navigation';
import { useDocumentTitleDetail } from '../components/document-title';
import {
  settingsGroupsForRole,
  type SettingsIcon,
  type SettingsSubNavGroup,
} from '../nav/settings-groups';
import { useOpenAlertSources } from '../lib/use-open-alert-sources';

const SETTINGS_ICONS: Record<SettingsIcon, LucideIcon> = {
  account: Building2,
  team: Users,
  ai: Sparkles,
  channels: MessagesSquare,
  sending: Send,
  integrations: Blocks,
  trackers: ChartLine,
  privacy: ShieldCheck,
  apiKeys: KeyRound,
  agents: Bot,
  endUsers: UserRound,
  usage: Gauge,
  activity: Activity,
  auditLog: ScrollText,
};

export interface SettingsShellProps {
  groups: SettingsSubNavGroup[];
  children: ReactNode;
}

function scrollActiveIntoView(el: HTMLAnchorElement | null) {
  el?.scrollIntoView({ block: 'nearest', inline: 'center' });
}

export function SettingsShell({ groups, children }: SettingsShellProps) {
  const router = useRouter();
  const pathname = usePathname();
  const tNav = useTranslations('nav');
  const tGroups = useTranslations('dashboard.settings.groups');
  const { role, loading } = useActiveRole();

  const isAdmin = isOwnerOrAdmin(role);
  const visibleGroups = settingsGroupsForRole(groups, isAdmin);
  const openAlertSources = useOpenAlertSources(!loading && isAdmin);
  const activeSetting = visibleGroups
    .flatMap((group) => group.items)
    .find((item) => pathname.startsWith(item.href));
  useDocumentTitleDetail(activeSetting ? tNav(activeSetting.labelKey) : null);

  useEffect(() => {
    if (loading || isAdmin) return;
    router.replace('/dashboard/conversations');
  }, [loading, isAdmin, router]);

  if (loading || !isAdmin) {
    return <PageSpinner className="min-h-screen bg-background" />;
  }

  const navTree = (
    <nav aria-label={tNav('settings')} className="flex flex-col">
      {visibleGroups.map((group, index) => (
        <div
          key={group.groupKey}
          className={cn(
            index > 0 && 'mt-5 border-t border-rule-soft pt-5 dark:border-rule-on-dark',
          )}
        >
          <p className="mb-2 px-3 text-[13px] font-semibold text-ink-label dark:text-foreground/70">
            {tGroups(group.groupKey)}
          </p>
          <ul className="space-y-0.5">
            {group.items.map((item) => {
              const active = pathname.startsWith(item.href);
              const needsAttention = !!item.alertSource && openAlertSources.has(item.alertSource);
              const Icon = item.icon ? SETTINGS_ICONS[item.icon] : null;
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={active ? 'page' : undefined}
                    className={cn(
                      'flex items-center gap-2.5 rounded-full px-3 py-2 text-[14.5px] transition-colors duration-fast ease-munin',
                      active
                        ? 'bg-paper-deep font-medium text-ink dark:bg-white/[0.08] dark:text-foreground'
                        : 'text-ink-soft hover:bg-paper-deep hover:text-ink dark:text-foreground/70 dark:hover:bg-white/[0.08] dark:hover:text-foreground',
                    )}
                  >
                    {Icon ? (
                      <Icon
                        aria-hidden
                        strokeWidth={1.75}
                        className={cn(
                          'size-4 shrink-0',
                          active ? 'text-ink dark:text-foreground' : 'text-ink-mute dark:text-foreground/55',
                        )}
                      />
                    ) : (
                      <span aria-hidden className="size-4 shrink-0" />
                    )}
                    <span className="min-w-0 flex-1 truncate">{tNav(item.labelKey)}</span>
                    {needsAttention ? (
                      <span className="flex items-center">
                        <span
                          aria-hidden
                          className="size-[7px] rounded-full bg-warning"
                        />
                        <span className="sr-only">{tNav('needsAttention')}</span>
                      </span>
                    ) : null}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );

  return (
    <div className="flex min-h-full gap-10 px-5 pb-[90px] pt-[26px] md:px-8">
      <aside className="sticky top-[26px] hidden w-[232px] shrink-0 self-start lg:block">
        <p className="mb-5 px-3 text-[22px] font-semibold leading-tight tracking-title text-ink dark:text-foreground">
          {tNav('settings')}
        </p>
        {navTree}
      </aside>

      <div className="min-w-0 flex-1 space-y-8">
        <nav
          aria-label={tNav('settings')}
          className="-mx-5 overflow-x-auto px-5 [mask-image:linear-gradient(to_right,transparent,black_20px,black_calc(100%-20px),transparent)] [scrollbar-width:none] md:-mx-8 md:px-8 lg:hidden [&::-webkit-scrollbar]:hidden"
        >
          <ul className="flex w-max gap-1.5 py-0.5">
            {visibleGroups.flatMap((group) => group.items).map((item) => {
              const active = pathname.startsWith(item.href);
              const Icon = item.icon ? SETTINGS_ICONS[item.icon] : null;
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={active ? 'page' : undefined}
                    ref={active ? scrollActiveIntoView : undefined}
                    className={cn(
                      'flex h-9 items-center gap-2 whitespace-nowrap rounded-full px-3.5 text-[14.5px] transition-colors duration-fast ease-munin',
                      active
                        ? 'bg-ink font-medium text-paper dark:bg-foreground dark:text-background'
                        : 'bg-paper-deep text-ink-soft hover:text-ink dark:bg-white/[0.08] dark:text-foreground/75 dark:hover:text-foreground',
                    )}
                  >
                    {Icon ? <Icon aria-hidden strokeWidth={1.75} className="size-4 shrink-0" /> : null}
                    {tNav(item.labelKey)}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        {children}
      </div>

    </div>
  );
}
