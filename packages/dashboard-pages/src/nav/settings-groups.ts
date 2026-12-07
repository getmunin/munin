import { extendNavGroups } from './extend-groups';

export type SettingsIcon =
  | 'account'
  | 'team'
  | 'ai'
  | 'channels'
  | 'sending'
  | 'integrations'
  | 'trackers'
  | 'privacy'
  | 'apiKeys'
  | 'agents'
  | 'endUsers'
  | 'usage'
  | 'activity'
  | 'auditLog';

export interface SettingsSubNavItem {
  href: string;
  labelKey: string;
  icon?: SettingsIcon;
  alertSource?: string;
}

export interface SettingsSubNavGroup {
  groupKey: string;
  items: SettingsSubNavItem[];
}

export const OSS_SETTINGS_GROUPS: SettingsSubNavGroup[] = [
  {
    groupKey: 'workspace',
    items: [
      { href: '/dashboard/settings/account', labelKey: 'account', icon: 'account' },
      { href: '/dashboard/settings/team', labelKey: 'team', icon: 'team' },
      { href: '/dashboard/settings/ai', labelKey: 'ai', icon: 'ai' },
      { href: '/dashboard/settings/channels', labelKey: 'channels', icon: 'channels' },
      { href: '/dashboard/settings/sending', labelKey: 'sending', icon: 'sending' },
      { href: '/dashboard/settings/integrations', labelKey: 'integrations', icon: 'integrations' },
      { href: '/dashboard/settings/trackers', labelKey: 'trackers', icon: 'trackers' },
      { href: '/dashboard/settings/privacy', labelKey: 'privacy', icon: 'privacy', alertSource: 'data_protection' },
    ],
  },
  {
    groupKey: 'access',
    items: [
      { href: '/dashboard/settings/api-keys', labelKey: 'apiKeys', icon: 'apiKeys' },
      { href: '/dashboard/settings/agents', labelKey: 'agents', icon: 'agents' },
      { href: '/dashboard/settings/end-users', labelKey: 'endUsers', icon: 'endUsers' },
    ],
  },
  {
    groupKey: 'monitoring',
    items: [
      { href: '/dashboard/settings/usage', labelKey: 'usage', icon: 'usage' },
      { href: '/dashboard/settings/activity', labelKey: 'activity', icon: 'activity' },
      { href: '/dashboard/settings/audit-log', labelKey: 'auditLog', icon: 'auditLog' },
    ],
  },
];

export const FIRST_SETTINGS_HREF =
  OSS_SETTINGS_GROUPS[0]?.items[0]?.href ?? '/dashboard/settings/account';

export function settingsGroupsForRole(
  groups: SettingsSubNavGroup[],
  isAdmin: boolean,
): SettingsSubNavGroup[] {
  return isAdmin ? groups : [];
}

export interface SettingsGroupExtension {
  groupKey: string;
  items: SettingsSubNavItem[];
  insertAfter?: string;
  insertBefore?: string;
  position?: 'start' | 'end';
}

export function extendSettingsGroups(
  base: SettingsSubNavGroup[],
  extensions: SettingsGroupExtension[],
): SettingsSubNavGroup[] {
  return extendNavGroups(base, extensions);
}
