export { api, ApiError } from './api';
export {
  LoadFailed,
  type LoadFailedProps,
  type LoadFailedDetail,
} from './components/load-failed';
export { EmptyCallout, type EmptyCalloutProps } from './components/empty-callout';
export {
  ConfirmDialogProvider,
  useConfirm,
  type ConfirmOptions,
} from './components/confirm-dialog';
export { CopyableSecret, type CopyableSecretProps } from './components/copyable-secret';
export { CopyField, type CopyFieldProps } from './components/copy-field';
export { FormField, type FormFieldProps } from './components/form-field';
export { isValidUrl, isValidHost, isValidEmail, isValidPort } from './lib/validators';
export { FormError, toFormError, type FormErrorDetail } from './components/form-error';
export { useLoadGate } from './lib/use-load-gate';
export { notify } from './lib/notify';
export {
  dialogLabelClass,
  dialogHintClass,
  dialogButtonClass,
  dialogFooterClass,
} from './lib/dialog-style';
export {
  useSettingsLoadFailedProps,
  useInboxLoadFailedProps,
} from './lib/use-load-failed-props';
export { authClient } from './auth-client';
export { PageShell, nativeFieldClass } from './components/page-shell';
export {
  SettingsColumn,
  SettingsPageHeader,
  SettingsSection,
  SettingsRows,
  SettingsRow,
  SettingsRowAction,
  SettingsEditRow,
  SettingsEmptyRow,
  SettingsRowsSkeleton,
  SettingsTable,
  SettingsTableRow,
  SettingsTableCell,
  SettingsTableActions,
  SettingsTableSkeleton,
  type SettingsTableColumn,
  settingsRowActionClassName,
  settingsRowDestructiveActionClassName,
  SettingsLabel,
  SettingsFieldNote,
  SaveButton,
  HairlineRow,
  PickerRow,
  RowGroup,
  RowGroupItem,
  CheckboxRow,
  RadioRow,
  SETTINGS_MEASURE,
  SETTINGS_MEASURE_WIDE,
  SETTINGS_MEASURE_FIELD,
} from './components/settings/scaffold';
export {
  Skeleton,
  TableSkeleton,
  CardSkeleton,
  CardListSkeleton,
  type SkeletonColumn,
} from './components/skeleton';
export { ConsoleEmptyText, ConsoleListEmpty } from './components/console-empty';
export {
  ConsoleHeroSkeleton,
  ConsoleRowsSkeleton,
  ConsoleSplitSkeleton,
  ConsoleTableSkeleton,
} from './components/console-skeleton';
export { NativeSelect } from './components/native-select';
export {
  AuthShell,
  AuthHeading,
  AuthSubheading,
  AuthFootnote,
  AuthDivider,
  AuthEpigraph,
  ErrorAlert,
  AuthField,
  AuthLabel,
  AuthInput,
  AuthSubmit,
  AuthFieldHint,
  AuthOAuthButton,
  AuthInviteCard,
  AUTH_STATES,
  type AuthState,
  type AuthFooter,
  OSS_AUTH_FOOTER,
  CLOUD_AUTH_FOOTER,
  GoogleLogo,
  GithubLogo,
  useAuthProviders,
  fetchAuthProviders,
  type AuthProviders,
  type CaptchaConfig,
  Turnstile,
  type TurnstileHandle,
  type TurnstileProps,
  LoginForm,
  type LoginFormProps,
  SignupForm,
  type SignupFormProps,
  ForgotPasswordPage,
  type ForgotPasswordPageProps,
  ResetPasswordPage,
  type ResetPasswordPageProps,
  VerifyEmailPage,
  type VerifyEmailPageProps,
  AuthLoading,
} from './components/auth-shell';
export { useTranslateError, translateError, getErrorCode } from './i18n/translate-error';
export { clearActiveOrgId, getActiveOrgId, setActiveOrgId } from './auth/active-org';
export { OrgRouteProvider, readRouteOrgId, useRouteOrgId } from './org-route';
export { OutsideOrg } from './components/outside-org';
export { NotFoundPage } from './components/not-found-page';
export { orgHref, useOrgHref, useScopedPathname } from './i18n-navigation';
export {
  useActiveRole,
  useActiveMembership,
  invalidateActiveMembershipCache,
  subscribeActiveMembership,
  isOwnerOrAdmin,
  type OrgRole,
  type ActiveMembership,
} from './auth/use-active-role';
export { useAgentConfigStatus } from './auth/use-agent-config-status';
export {
  DashboardBootstrapProvider,
  useDashboardBootstrap,
  type DashboardBootstrap,
} from './auth/dashboard-bootstrap';
export { useDashboardGate } from './auth/use-dashboard-gate';
export { useSetupGate } from './auth/use-setup-gate';
export { safeRedirect, resumeOauthAuthorizeUrl } from './auth/post-signin-redirect';

export { AcceptInvitePage } from './pages/accept-invite';
export { AccountPage, type AccountPageProps } from './pages/account';
export { AiSettingsPage } from './pages/ai-settings';
export type { ProviderPreset } from './components/agent-config/types';
export {
  OAuthConsentPage,
  type OAuthClientInfo,
  type OAuthConsentDenial,
  type OAuthConsentPageProps,
  type OAuthResourceInfo,
  type OAuthResourcePermission,
} from './pages/oauth-consent';
export { AgentSetupWizard } from './pages/agent-setup-wizard';
export { AgentsPage } from './pages/agents';
export { ApiKeysPage } from './pages/api-keys';
export { AuditLogPage } from './pages/audit-log';
export { ChannelsPage } from './pages/channels';
export { PrivacyPage } from './pages/privacy';
export { SendRulesPage } from './pages/send-rules';
export { IntegrationsPage } from './pages/integrations';
export { CredentialEntryPage } from './pages/credential-entry';
export { TrackersPage } from './pages/trackers';
export { JourneysPage } from './pages/journeys';
export { EndUsersPage } from './pages/end-users';
export { DashboardPage } from './pages/overview';
export { ConversationsPage } from './pages/conversations';
export { AutomationPage } from './pages/automation';
export { ReviewPage } from './pages/review';
export { ContactsPage } from './pages/contacts';
export { ContentPage } from './pages/content';
export { TeamPage } from './pages/team';
export { UsagePage } from './pages/usage';
export { UsageAiTokensPage, UsageCallsPage, UsageLatencyPage } from './pages/usage-breakdown';
export { ActivityPage } from './pages/activity';
export {
  useRealtime,
  type RealtimeEventRow,
  type RealtimeStatus,
  type SubscriptionChannel,
} from './realtime';

export {
  OSS_SETTINGS_GROUPS,
  extendSettingsGroups,
  settingsGroupsForRole,
  type SettingsIcon,
  type SettingsSubNavItem,
  type SettingsSubNavGroup,
  type SettingsGroupExtension,
} from './nav/settings-groups';
export {
  OSS_CONSOLE_GROUPS,
  consoleGroupsForRole,
  consoleGroupsForSetup,
  extendConsoleGroups,
  isConsoleItemActive,
  type ConsoleBadge,
  type ConsoleNavItem,
  type ConsoleNavGroup,
  type ConsoleGroupExtension,
} from './nav/console-groups';
export { SettingsShell, type SettingsShellProps } from './shells/settings-shell';
export { DashboardShell, type DashboardShellProps } from './shells/dashboard-shell';
export { ConsoleShell, type ConsoleShellProps } from './shells/console-shell';
export {
  BrandPill,
  BrandPillContent,
  OrgLogo,
  brandPillClassName,
  type BrandPillClassOptions,
  type BrandPillContentProps,
  type BrandPillProps,
  type OrgLogoProps,
} from './shells/brand-pill';
export {
  useMobileBackAction,
  useProvideMobileBack,
  type MobileBackAction,
} from './shells/mobile-back';
export {
  createSettingsIndexRedirect,
  type CreateSettingsIndexRedirectOptions,
} from './shells/settings-index-redirect';
export {
  loadBaseMessages,
  mergeMessages,
  BASE_LOCALES,
  type BaseLocale,
  type MessagesTree,
} from './messages';
