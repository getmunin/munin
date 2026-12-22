import { Module } from '@nestjs/common';
import { ApiKeysController } from './api-keys.controller.ts';
import { EndUsersController } from './end-users.controller.ts';
import { DelegatedTokenController } from './delegated-token.controller.ts';
import { TokensController } from './tokens.controller.ts';
import { OrgsController } from './orgs.controller.ts';
import { OrgLogoPublicController } from './org-logo-public.controller.ts';
import { OrgLogoService } from './org-logo.service.ts';
import { SkillsController } from './skills.controller.ts';
import { AssistantsController } from './assistants.controller.ts';
import { AuditLogController } from './audit-log.controller.ts';
import { UsageController } from './usage.controller.ts';
import { UsageBreakdownService } from './usage-breakdown.service.ts';
import { WebhooksController } from './webhooks.controller.ts';
import { CmsContentController } from './cms-content.controller.ts';
import { CmsDeliveryController } from './cms-delivery.controller.ts';
import { CmsDraftsController } from './cms-drafts.controller.ts';
import { SocialDraftsController } from './social-drafts.controller.ts';
import { SocialAccountsController } from './social-accounts.controller.ts';
import { SocialModule } from '../modules/social/social.module.ts';
import { AnalyticsViewsController } from './analytics-views.controller.ts';
import { ProductEventsController } from './product-events.controller.ts';
import { AnalyticsTrackerController } from './analytics-tracker.controller.ts';
import { AnalyticsTrackersController } from './analytics-trackers.controller.ts';
import { AnalyticsModule } from '../modules/analytics/analytics.module.ts';
import { CmsModule } from '../modules/cms/cms.module.ts';
import { ConvModule } from '../modules/conv/conv.module.ts';
import { CrmModule } from '../modules/crm/crm.module.ts';
import { ContactRecordsModule } from '../modules/crm/contact-records.module.ts';
import { KbModule } from '../modules/kb/kb.module.ts';
import { CuratorModule } from '../modules/curator/curator.module.ts';
import { CuratorJobsController } from './curator-jobs.controller.ts';
import { ConvChannelsController } from './conv-channels.controller.ts';
import { ConvRedactionController } from './conv-redaction.controller.ts';
import { OutreachSendRulesController } from './outreach-send-rules.controller.ts';
import { KbCandidatesController, KbCurationDecisionsController, KbSpacesController,
  KbDocumentsController,
} from './kb-candidates.controller.ts';
import { KbTransferController } from './kb-transfer.controller.ts';
import { CrmTransferController } from './crm-transfer.controller.ts';
import { ConvTransferController } from './conv-transfer.controller.ts';
import { CmsTransferController } from './cms-transfer.controller.ts';
import { AnalyticsTransferController } from './analytics-transfer.controller.ts';
import { OutreachTransferController } from './outreach-transfer.controller.ts';
import { McpModule } from '../mcp/mcp.module.ts';
import { RealtimeModule } from '../realtime/realtime.module.ts';
import { CrmMergeProposalsController } from './crm-merge-proposals.controller.ts';
import { CrmSegmentsController } from './crm-segments.controller.ts';
import { CrmContactsController } from './crm-contacts.controller.ts';
import { OutreachUnsubscribeController } from './outreach-unsubscribe.controller.ts';
import { ConvAttachmentsController } from './conv-attachments.controller.ts';
import { EmailOpensController } from './email-opens.controller.ts';
import { OutreachProposalsController } from './outreach-proposals.controller.ts';
import { OutreachEmailTemplatesController } from './outreach-email-templates.controller.ts';
import { OutreachBroadcastsController } from './outreach-broadcasts.controller.ts';
import { OutreachModule } from '../modules/outreach/outreach.module.ts';
import { JourneysModule } from '../modules/journeys/journeys.module.ts';
import { JourneysController } from './journeys.controller.ts';
import { JourneyApprovalsController } from './journey-approvals.controller.ts';
import { WebhooksModule } from '../modules/webhooks/webhooks.module.ts';
import { PublicSkillsController } from './public-skills.controller.ts';
import { PublicMcpToolsController } from './public-mcp-tools.controller.ts';
import { ConnectorJwksController } from './connector-jwks.controller.ts';
import { ConnectorVerificationController } from './connector-verification.controller.ts';
import { InvitationsController } from './invitations.controller.ts';
import { AcceptInvitationController } from './accept-invitation.controller.ts';
import { InvitationsService } from './invitations.service.ts';
import { SetupStateService } from './setup-state.service.ts';
import { MembersController } from './members.controller.ts';
import { RosterController } from './roster.controller.ts';
import { MembershipsController } from './memberships.controller.ts';
import { ConversationsController } from './conversations.controller.ts';
import { ActivityController } from './activity.controller.ts';
import { EndUserConversationsController } from './end-user-conversations.controller.ts';
import { OverviewController } from './overview.controller.ts';
import { InboxController } from './inbox.controller.ts';
import { AuthProvidersController } from './auth-providers.controller.ts';
import { SlackController } from './slack.controller.ts';
import { SlackModule } from '../modules/slack/slack.module.ts';
import { TeamsController } from './teams.controller.ts';
import { TeamsModule } from '../modules/teams/teams.module.ts';
import { ConnectorsController } from './connectors.controller.ts';
import { ThrellSetupsController } from './threll-setups.controller.ts';
import { ConnectorsModule } from '../modules/connectors/connectors.module.ts';
import { ReviewController } from './review.controller.ts';
import { ReviewModule } from '../modules/review/review.module.ts';

@Module({
  imports: [
    AnalyticsModule,
    CmsModule,
    ConvModule,
    CrmModule,
    ContactRecordsModule,
    CuratorModule,
    KbModule,
    McpModule,
    OutreachModule,
    JourneysModule,
    RealtimeModule,
    WebhooksModule,
    SlackModule,
    TeamsModule,
    ConnectorsModule,
    ReviewModule,
    SocialModule,
  ],
  controllers: [
    ApiKeysController,
    EndUsersController,
    DelegatedTokenController,
    TokensController,
    OrgsController,
    OrgLogoPublicController,
    SkillsController,
    AssistantsController,
    AuditLogController,
    UsageController,
    WebhooksController,
    CmsContentController,
    CmsDraftsController,
    SocialDraftsController,
    SocialAccountsController,
    CmsTransferController,
    CmsDeliveryController,
    AnalyticsViewsController,
    ProductEventsController,
    JourneysController,
    JourneyApprovalsController,
    AnalyticsTrackerController,
    AnalyticsTrackersController,
    InvitationsController,
    AcceptInvitationController,
    MembersController,
    RosterController,
    MembershipsController,
    PublicSkillsController,
    PublicMcpToolsController,
    ConnectorJwksController,
    ConnectorVerificationController,
    ConvChannelsController,
    ConvRedactionController,
    OutreachSendRulesController,
    ConversationsController,
    ActivityController,
    EndUserConversationsController,
    OverviewController,
    InboxController,
    ReviewController,
    CrmMergeProposalsController,
    CrmSegmentsController,
    CrmContactsController,
    OutreachUnsubscribeController,
    ConvAttachmentsController,
    EmailOpensController,
    OutreachProposalsController,
    OutreachEmailTemplatesController,
    OutreachBroadcastsController,
    CuratorJobsController,
    KbCandidatesController,
    KbCurationDecisionsController,
    KbSpacesController,
    KbDocumentsController,
    KbTransferController,
    CrmTransferController,
    ConvTransferController,
    AnalyticsTransferController,
    OutreachTransferController,
    AuthProvidersController,
    SlackController,
    TeamsController,
    ConnectorsController,
    ThrellSetupsController,
  ],
  providers: [InvitationsService, SetupStateService, OrgLogoService, UsageBreakdownService],
})
export class ControlModule {}
