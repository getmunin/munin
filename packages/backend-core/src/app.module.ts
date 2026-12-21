import { Module, type Provider } from '@nestjs/common';
import { APP_PIPE } from '@nestjs/core';
import { ZodValidationPipe } from './common/zod-validation.pipe.ts';
import { DbModule } from './common/db/db.module.ts';
import { HealthController } from './common/health.controller.ts';
import { WhoamiController } from './common/whoami.controller.ts';
import { AuthGuard } from './common/auth/auth.guard.ts';
import { TenancyInterceptor } from './common/tenancy/tenancy.interceptor.ts';
import { AuditInterceptor } from './common/audit/audit.interceptor.ts';
import { AuditModule } from './common/audit/audit.module.ts';
import { McpModule } from './mcp/mcp.module.ts';
import { ControlModule } from './control/control.module.ts';
import { KbModule } from './modules/kb/kb.module.ts';
import { ConvModule } from './modules/conv/conv.module.ts';
import { CrmModule } from './modules/crm/crm.module.ts';
import { CmsModule } from './modules/cms/cms.module.ts';
import { RateLimitModule } from './common/rate-limit/rate-limit.module.ts';
import { PublicThrottleModule } from './common/rate-limit/public-throttle.module.ts';
import { QuotasModule } from './common/quotas/quotas.module.ts';
import { ErrorReporterModule } from './common/error-reporter/error-reporter.module.ts';
import { MailModule } from './common/mail/mail.module.ts';
import { WebhookModule } from './common/webhooks/webhook.module.ts';
import { AssetUsageModule } from './common/asset-usage/asset-usage.module.ts';
import { StorageModule } from './common/storage/storage.module.ts';
import { RealtimeModule } from './realtime/realtime.module.ts';
import { OAuthModule } from './oauth/oauth.module.ts';
import { SystemAlertsModule } from './modules/system-alerts/system-alerts.module.ts';
import { SlackModule } from './modules/slack/slack.module.ts';
import { TeamsModule } from './modules/teams/teams.module.ts';
import { PushModule } from './modules/push/push.module.ts';
import { CredentialHandoffModule } from './modules/credential-handoff/credential-handoff.module.ts';
import { ConnectorsModule } from './modules/connectors/connectors.module.ts';
import { CommerceModule } from './modules/commerce/commerce.module.ts';
import { BookingsModule } from './modules/bookings/bookings.module.ts';
import { SeoModule } from './modules/seo/seo.module.ts';
import { SocialModule } from './modules/social/social.module.ts';
import { IdentityModule } from './modules/identity/identity.module.ts';

export const BACKEND_FEATURE_MODULES = [
  DbModule,
  MailModule,
  StorageModule,
  WebhookModule,
  AssetUsageModule,
  RateLimitModule,
  PublicThrottleModule,
  QuotasModule,
  ErrorReporterModule,
  McpModule,
  IdentityModule,
  ControlModule,
  KbModule,
  ConvModule,
  CrmModule,
  CmsModule,
  RealtimeModule,
  OAuthModule,
  SystemAlertsModule,
  SlackModule,
  TeamsModule,
  PushModule,
  CredentialHandoffModule,
  ConnectorsModule,
  CommerceModule,
  BookingsModule,
  SeoModule,
  SocialModule,
  AuditModule,
];

export const BACKEND_BASE_CONTROLLERS = [HealthController, WhoamiController];
export const BACKEND_BASE_PROVIDERS: Provider[] = [
  AuthGuard,
  TenancyInterceptor,
  AuditInterceptor,
  { provide: APP_PIPE, useClass: ZodValidationPipe },
];

@Module({
  imports: BACKEND_FEATURE_MODULES,
  controllers: BACKEND_BASE_CONTROLLERS,
  providers: BACKEND_BASE_PROVIDERS,
})
export class AppModule {}
