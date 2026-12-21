import { Inject, Injectable, Logger } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { and, eq, sql } from 'drizzle-orm';
import { schema, type Db } from '@getmunin/db';
import { ActorIdentity, describeError, withContext, type RequestContext } from '@getmunin/core';
import { DB } from '../../common/db/db.module.ts';
import { CmsService } from '../cms/cms.service.ts';
import { ClaimedByOtherError, ConversationClaimsService } from '../conv/conv.claims.service.ts';
import { ConvService } from '../conv/conv.service.ts';
import { CrmService } from '../crm/crm.service.ts';
import { KbService } from '../kb/kb.service.ts';
import {
  BridgeApprovalExecutor,
  type CmsDraftDecider,
  type KbCandidateDecider,
  type MergeProposalDecider,
  type OutreachProposalDecider,
  type SocialDraftDecider,
} from '../operator-bridge/bridge-approval-executor.ts';
import { BridgeApprovalReader } from '../operator-bridge/bridge-approval-reader.ts';
import { parseApprovalValue } from '../operator-bridge/bridge-approvals.ts';
import { BridgeConversationReader } from '../operator-bridge/bridge-conversation-reader.ts';
import { OutreachService } from '../outreach/outreach.service.ts';
import { SocialService } from '../social/social.service.ts';
import { CardActionValueSchema, activityThreadRef, type TeamsInboundActivity } from './teams-activity.ts';
import { approvalCard } from './teams-approval-cards.ts';
import {
  invokeCard,
  invokeMessage,
  threadParentActivity,
  type InvokeResponse,
} from './teams-projection.ts';
import { TeamsUserMappingService } from './teams-user-mapping.service.ts';
import { teamsBotCredentials } from './teams.service.ts';
import {
  TEAMS_APPROVAL_VERBS,
  TEAMS_CONVERSATION_VERBS,
  TEAMS_VERB_APPROVE,
  TEAMS_VERB_CLAIM,
  TEAMS_VERB_CLOSE,
  TEAMS_VERB_RELEASE,
  TEAMS_VERB_REOPEN,
} from './teams.constants.ts';

type IntegrationRow = typeof schema.teamsIntegrations.$inferSelect;

const UNLINKED_TEXT =
  'That action needs a linked Munin account — ask an admin to invite you to the org with your work email.';

export interface ConversationStatusChanger {
  changeStatus(input: { id: string; status: 'open' | 'closed' }): Promise<unknown>;
}

export interface ConversationClaimer {
  claim(input: { conversationId: string }): Promise<unknown>;
  release(input: { conversationId: string }): Promise<unknown>;
}

@Injectable()
export class TeamsInteractionsService {
  private readonly logger = new Logger(TeamsInteractionsService.name);
  private readonly reader: BridgeConversationReader;
  private readonly approvalReader: BridgeApprovalReader;
  private readonly approvals: BridgeApprovalExecutor;

  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(ConvService) private readonly conv: ConversationStatusChanger,
    @Inject(ConversationClaimsService) private readonly claims: ConversationClaimer,
    @Inject(TeamsUserMappingService) private readonly mapping: TeamsUserMappingService,
    @Inject(CrmService) crm: MergeProposalDecider,
    @Inject(OutreachService) outreach: OutreachProposalDecider,
    @Inject(KbService) kb: KbCandidateDecider,
    @Inject(SocialService) social: SocialDraftDecider,
    @Inject(CmsService) cms: CmsDraftDecider,
  ) {
    this.reader = new BridgeConversationReader(db);
    this.approvalReader = new BridgeApprovalReader(db, this.reader);
    this.approvals = new BridgeApprovalExecutor(db, { crm, outreach, kb, social, cms });
  }

  async handleInvoke(
    integration: IntegrationRow,
    activity: TeamsInboundActivity,
  ): Promise<InvokeResponse> {
    if (activity.name !== 'adaptiveCard/action') return { status: 200, body: {} };
    const parsed = CardActionValueSchema.safeParse(activity.value);
    if (!parsed.success) return invokeMessage('This action is not supported.');
    const verb = parsed.data.action.verb;
    const { conversationId, approval } = parsed.data.action.data;
    if (TEAMS_APPROVAL_VERBS.includes(verb) && approval) {
      return await this.handleApproval(integration, activity, verb, approval);
    }
    if (!TEAMS_CONVERSATION_VERBS.includes(verb) || !conversationId) {
      return invokeMessage('This action is not supported.');
    }

    const [link] = await this.db
      .select()
      .from(schema.teamsConversationLinks)
      .where(eq(schema.teamsConversationLinks.conversationId, conversationId))
      .limit(1);
    const { channelId } = activityThreadRef(activity);
    if (!link || link.integrationId !== integration.id || link.teamsChannelId !== channelId) {
      return invokeMessage('This conversation is no longer mirrored here.');
    }

    const userId = await this.actingUser(integration, activity);
    if (!userId) return invokeMessage(UNLINKED_TEXT);

    const actor = new ActorIdentity(
      'user',
      userId,
      integration.orgId,
      ['*'],
      ['admin'],
      undefined,
      undefined,
      undefined,
      userId,
    );
    try {
      await this.db.transaction(async (tx) => {
        await tx.execute(sql`SELECT set_config('app.bypass_rls', 'on', true)`);
        const ctx: RequestContext = { db: tx, actor, correlationId: randomUUID() };
        await withContext(ctx, async () => {
          switch (verb) {
            case TEAMS_VERB_CLAIM:
              await this.claims.claim({ conversationId });
              return;
            case TEAMS_VERB_RELEASE:
              await this.claims.release({ conversationId });
              return;
            case TEAMS_VERB_CLOSE:
              await this.conv.changeStatus({ id: conversationId, status: 'closed' });
              return;
            case TEAMS_VERB_REOPEN:
              await this.conv.changeStatus({ id: conversationId, status: 'open' });
              return;
          }
        });
      });
    } catch (err) {
      if (err instanceof ClaimedByOtherError) {
        return invokeMessage(
          verb === TEAMS_VERB_RELEASE
            ? 'Only the person who took over this conversation can release it.'
            : 'Someone else has already taken over this conversation.',
        );
      }
      this.logger.error(`teams action ${verb} failed for ${conversationId}: ${describeError(err)}`);
      return invokeMessage('That action failed — try again from the Munin dashboard.');
    }

    const context = await this.reader.loadConversation(conversationId);
    if (!context) return invokeMessage('Done.');
    const state = await this.reader.loadParentState(context);
    return invokeCard(
      threadParentActivity(context.snapshot, state, conversationId).attachments![0]!.content as Record<
        string,
        unknown
      >,
    );
  }

  private async handleApproval(
    integration: IntegrationRow,
    activity: TeamsInboundActivity,
    verb: string,
    value: string,
  ): Promise<InvokeResponse> {
    const subject = parseApprovalValue(value);
    if (!subject) return invokeMessage('This action is not supported.');

    const [card] = await this.db
      .select()
      .from(schema.teamsNotificationLinks)
      .where(
        and(
          eq(schema.teamsNotificationLinks.integrationId, integration.id),
          eq(schema.teamsNotificationLinks.subjectType, subject.subjectType),
          eq(schema.teamsNotificationLinks.subjectId, subject.subjectId),
        ),
      )
      .limit(1);
    const { channelId } = activityThreadRef(activity);
    if (!card || card.teamsChannelId !== channelId) {
      return invokeMessage('This card is no longer tracked here — decide it in Munin.');
    }

    const userId = await this.actingUser(integration, activity);
    if (!userId) return invokeMessage(UNLINKED_TEXT);

    const result = await this.approvals.execute({
      orgId: integration.orgId,
      userId,
      subject,
      decision: verb === TEAMS_VERB_APPROVE ? 'approve' : 'dismiss',
    });
    switch (result.kind) {
      case 'done':
        break;
      case 'needs_dashboard':
        return invokeMessage(
          `${result.channelType === 'voice' ? 'Calls' : 'Text messages'} are approved in the Munin dashboard, not from Teams — open the inbox to review and send this one.`,
        );
      case 'stale_card':
        return invokeMessage('This card is out of date — open the entry in Munin and decide it there.');
      case 'rejected':
        return invokeMessage(result.message);
      case 'failed':
        this.logger.error(
          `teams approval ${verb} failed for ${subject.subjectType}:${subject.subjectId}: ${describeError(result.error)}`,
        );
        return invokeMessage('That action failed — try again from the Munin dashboard.');
    }

    const view = await this.approvalReader.read({
      orgId: integration.orgId,
      subject,
      payload: {},
      actorId: userId,
      outcome: null,
    });
    return view?.resolution
      ? invokeCard(approvalCard(view))
      : invokeMessage('Done — this card updates in a moment.');
  }

  private async actingUser(
    integration: IntegrationRow,
    activity: TeamsInboundActivity,
  ): Promise<string | null> {
    const creds = await teamsBotCredentials(this.db, integration);
    const sender = activity.from;
    if (!creds || !sender) return null;
    return await this.mapping.resolveMuninUser({
      integration,
      creds,
      serviceUrl: activity.serviceUrl,
      conversationId: activity.conversation.id,
      sender,
    });
  }
}
