import { describe, it, expect, beforeAll, beforeEach, afterAll, afterEach } from 'vitest';
import { and, eq, sql } from 'drizzle-orm';
import { StubEmbeddingProvider, StubMailer, WebhookDispatcher } from '@getmunin/core';
import { createDb, runMigrations, schema } from '@getmunin/db';
import { ConvService } from '../conv/conv.service.ts';
import { ConversationClaimsService } from '../conv/conv.claims.service.ts';
import { AlertsService } from '../system-alerts/system-alerts.service.ts';
import { CuratorJobsService } from '../curator/curator-jobs.service.ts';
import { CrmService } from '../crm/crm.service.ts';
import { AddressDeliverabilityService } from '../crm/address-deliverability.service.ts';
import { EmbeddingProviderHolder } from '../kb/embedding.provider.ts';
import { KbService } from '../kb/kb.service.ts';
import { EmailService } from '../conv/email/email.service.ts';
import { OutreachService } from '../outreach/outreach.service.ts';
import { VapiClientService } from '../conv/vapi/vapi-client.service.ts';
import { VapiOutreachCaller } from '../conv/vapi/vapi-outreach-caller.ts';
import { DefaultQuotasService } from '../../common/quotas/quotas.service.ts';
import { AssetUsageRegistry } from '../../common/asset-usage/asset-usage.registry.ts';
import { CmsService } from '../cms/cms.service.ts';
import { StubAssetStorage } from '../cms/cms.test-stub.ts';
import { SocialService } from '../social/social.service.ts';
import { socialDraftFingerprint } from '../social/social-fingerprint.ts';
import {
  DbRootTransactionRunner,
  StubPublisherLookup,
  StubTokenSource,
  StubMediaReader,
} from '../social/social-test-doubles.ts';
import { SlackApiClient, type SlackUserInfo } from './slack-api.client.ts';
import { SlackEventSink } from './slack-event-sink.ts';
import { SlackInteractionsService } from './slack-interactions.service.ts';
import { SlackUserMappingService } from './slack-user-mapping.service.ts';
import { SlackService, encryptSecretValue } from './slack.service.ts';
import { sharedRoutePromptBlocks, workspaceRoutePromptBlocks } from './slack-projection.ts';
import { mergeFingerprint } from '../crm/merge-fingerprint.ts';
import { draftFingerprint } from '../outreach/proposal-fingerprint.ts';
import { stubAttachmentGateway } from '../conv/attachments/conv-attachments.test-stub.ts';

const TEST_URL = process.env.TEST_DATABASE_URL;
const skipReason = TEST_URL
  ? null
  : 'Set TEST_DATABASE_URL to a Postgres URL to run slack interaction tests.';

const THREAD_TS = '1750000000.000200';
const CHANNEL = 'C_ACTIONS';

class FakeSlackApi extends SlackApiClient {
  usersById = new Map<string, Partial<SlackUserInfo>>();
  channelMembers = new Map<string, string[]>();
  ephemerals: { user: string; text: string }[] = [];
  updated: { channel: string; ts: string; text: string; blocks?: unknown[] }[] = [];

  override usersInfo(input: { token: string; user: string }): Promise<SlackUserInfo> {
    return Promise.resolve({
      id: input.user,
      email: null,
      displayName: 'Fake User',
      isBot: false,
      teamId: 'T_ACTIONS',
      enterpriseTeamIds: [],
      deleted: false,
      isStranger: false,
      isRestricted: false,
      isUltraRestricted: false,
      ...this.usersById.get(input.user),
    });
  }

  override postEphemeral(input: { token: string; channel: string; user: string; text: string }) {
    this.ephemerals.push({ user: input.user, text: input.text });
    return Promise.resolve();
  }

  override conversationsInfo(input: { token: string; channel: string }) {
    return Promise.resolve({ id: input.channel, name: 'routed', isMember: true });
  }

  override usersLookupByEmail(input: { token: string; email: string }) {
    for (const [id, entry] of this.usersById) {
      if (entry.email === input.email) return Promise.resolve(id);
    }
    return Promise.resolve(null);
  }

  override isConversationMember(input: { token: string; channel: string; user: string }) {
    return Promise.resolve(this.channelMembers.get(input.channel)?.includes(input.user) ?? false);
  }

  override updateMessage(input: {
    token: string;
    channel: string;
    ts: string;
    text: string;
    blocks?: unknown[];
  }) {
    this.updated.push({
      channel: input.channel,
      ts: input.ts,
      text: input.text,
      blocks: input.blocks,
    });
    return Promise.resolve();
  }

}

(skipReason ? describe.skip : describe)('Slack interactions (buttons)', () => {
  let db: ReturnType<typeof createDb>;
  let orgId: string;
  let memberUserId: string;
  let memberEmail: string;
  let otherUserId: string;
  let channelId: string;
  let conversationId: string;
  let integrationId: string;
  let api: FakeSlackApi;
  let publisher: StubPublisherLookup;
  let interactions: SlackInteractionsService;
  let displayIdSeq = 0;

  beforeAll(async () => {
    process.env.MUNIN_ENCRYPTION_KEY ??= 'slack-interactions-test-encryption-key';
    await runMigrations(TEST_URL!);
    db = createDb(TEST_URL!, { serviceRole: true });

    const ts = Date.now();
    const [org] = await db
      .insert(schema.orgs)
      .values({ name: 'Slack Interactions Test Org' })
      .returning();
    orgId = org!.id;
    memberEmail = `slack-actions-${ts}@example.com`;
    const [member] = await db
      .insert(schema.users)
      .values({ email: memberEmail, name: 'Bella Button' })
      .returning();
    memberUserId = member!.id;
    const [other] = await db
      .insert(schema.users)
      .values({ email: `slack-actions-other-${ts}@example.com`, name: 'Otto Other' })
      .returning();
    otherUserId = other!.id;
    await db.insert(schema.orgMembers).values([
      { orgId, userId: memberUserId },
      { orgId, userId: otherUserId },
    ]);

    const [channel] = await db
      .insert(schema.convChannels)
      .values({ orgId, type: 'chat', vendor: 'widget', name: 'Website chat' })
      .returning();
    channelId = channel!.id;
  });

  afterAll(async () => {
    if (db) {
      await db.execute(sql`SELECT set_config('app.bypass_rls', 'on', false)`);
      await db.delete(schema.orgs).where(sql`id = ${orgId}`);
      await db.delete(schema.users).where(eq(schema.users.id, memberUserId));
      await db.delete(schema.users).where(eq(schema.users.id, otherUserId));
    }
  });

  beforeEach(async () => {
    await db.execute(sql`SELECT set_config('app.bypass_rls', 'on', false)`);
    await db.delete(schema.slackIntegrations).where(eq(schema.slackIntegrations.orgId, orgId));
    await db.execute(sql`DELETE FROM claims WHERE org_id = ${orgId}`);
    await db.execute(sql`DELETE FROM curator_jobs WHERE org_id = ${orgId}`);
    await db.execute(sql`DELETE FROM conv_conversations WHERE org_id = ${orgId}`);
    await db.execute(sql`DELETE FROM events WHERE org_id = ${orgId}`);

    const encryptedBotToken = await encryptSecretValue(db, 'xoxb-actions-token');
    const [integration] = await db
      .insert(schema.slackIntegrations)
      .values({ orgId, teamId: 'T_ACTIONS', encryptedBotToken })
      .returning();
    integrationId = integration!.id;

    displayIdSeq += 1;
    const [conversation] = await db
      .insert(schema.convConversations)
      .values({ orgId, displayId: displayIdSeq, channelId })
      .returning();
    conversationId = conversation!.id;
    await db.insert(schema.slackConversationLinks).values({
      orgId,
      integrationId,
      conversationId,
      slackChannelId: CHANNEL,
      slackThreadTs: THREAD_TS,
    });

    api = new FakeSlackApi();
    api.usersById.set('U_BELLA', { email: memberEmail });
    const dispatcher = new WebhookDispatcher();
    dispatcher.registerSink(new SlackEventSink());
    const claims = new ConversationClaimsService(dispatcher);
    const conv = new ConvService(
      dispatcher,
      claims,
      new CuratorJobsService(dispatcher),
      new AlertsService(dispatcher),
      stubAttachmentGateway(),
    );
    const crm = new CrmService(dispatcher, new DefaultQuotasService(), new AddressDeliverabilityService());
    const outreach = new OutreachService(
      dispatcher,
      conv,
      crm,
      new EmailService(new StubMailer()),
      [new VapiOutreachCaller(new VapiClientService(db))],
      db,
      new CuratorJobsService(dispatcher),
    );
    const embeddingHolder = new (class extends EmbeddingProviderHolder {
      override get() {
        return new StubEmbeddingProvider();
      }
    })();
    const kb = new KbService(embeddingHolder, new DefaultQuotasService(), dispatcher);
    publisher = new StubPublisherLookup({
      result: {
          externalPostId: 'urn:li:share:77',
          permalink: 'https://example.test/p/77',
          commentExternalId: null,
          commentError: null,
        },
    });
    const cms = new CmsService(
      new DefaultQuotasService(),
      dispatcher,
      new StubAssetStorage(),
      embeddingHolder,
      new AssetUsageRegistry(),
    );
    const social = new SocialService(
      new StubTokenSource(),
      publisher,
      new DbRootTransactionRunner(db),
      dispatcher,
      new StubMediaReader(),
    );
    interactions = new SlackInteractionsService(
      db,
      api,
      conv,
      claims,
      new SlackUserMappingService(db, api),
      new SlackService(db, api),
      crm,
      outreach,
      kb,
      social,
      cms,
    );
  });

  function actionPayload(actionId: string, overrides: Record<string, unknown> = {}) {
    return {
      type: 'block_actions',
      user: { id: 'U_BELLA' },
      channel: { id: CHANNEL },
      actions: [{ action_id: actionId, value: conversationId }],
      ...overrides,
    };
  }

  async function conversation() {
    const [row] = await db
      .select()
      .from(schema.convConversations)
      .where(eq(schema.convConversations.id, conversationId));
    return row!;
  }

  it('claim button claims the conversation as the mapped member, holds it until released, and mirrors the event', async () => {
    await interactions.processBlockActions(actionPayload('munin_claim'));

    const [claim] = await db
      .select()
      .from(schema.claims)
      .where(and(eq(schema.claims.entityType, 'conversation'), eq(schema.claims.entityId, conversationId)));
    expect(claim?.userId).toBe(memberUserId);
    expect(claim?.expiresAt).toBeNull();

    const deliveries = await db
      .select({ eventType: schema.slackDeliveries.eventType })
      .from(schema.slackDeliveries)
      .where(eq(schema.slackDeliveries.conversationId, conversationId));
    expect(deliveries.map((d) => d.eventType)).toContain('conversation.taken_over');
    expect(api.ephemerals).toHaveLength(0);
  });

  it('close and reopen buttons change status through the normal path', async () => {
    await interactions.processBlockActions(actionPayload('munin_close'));
    expect((await conversation()).status).toBe('closed');

    await interactions.processBlockActions(actionPayload('munin_reopen'));
    expect((await conversation()).status).toBe('open');

    const deliveries = await db
      .select({ eventType: schema.slackDeliveries.eventType })
      .from(schema.slackDeliveries)
      .where(eq(schema.slackDeliveries.conversationId, conversationId));
    expect(deliveries.filter((d) => d.eventType === 'conversation.status_changed')).toHaveLength(2);
  });

  it('rejects an unmapped user with an ephemeral notice and no state change', async () => {
    api.usersById.set('U_STRANGER', { email: 'stranger@example.com' });
    await interactions.processBlockActions(
      actionPayload('munin_close', { user: { id: 'U_STRANGER' } }),
    );

    expect((await conversation()).status).toBe('open');
    expect(api.ephemerals).toHaveLength(1);
    expect(api.ephemerals[0]!.text).toContain('add you to the org');
  });

  it('does not let a Slack Connect user whose profile email matches a member click as that member', async () => {
    api.usersById.set('U_PARTNER', { email: memberEmail, teamId: 'T_PARTNER' });
    await interactions.processBlockActions(
      actionPayload('munin_close', { user: { id: 'U_PARTNER', team_id: 'T_PARTNER' } }),
    );

    expect((await conversation()).status).toBe('open');
    const links = await db
      .select()
      .from(schema.slackUserLinks)
      .where(eq(schema.slackUserLinks.slackUserId, 'U_PARTNER'));
    expect(links).toHaveLength(0);
  });

  it('refuses a click from another workspace even when that Slack user was linked earlier', async () => {
    await db.insert(schema.slackUserLinks).values({
      orgId,
      integrationId,
      slackUserId: 'U_PARTNER',
      userId: memberUserId,
    });
    api.usersById.set('U_PARTNER', { email: memberEmail, teamId: 'T_PARTNER' });

    await interactions.processBlockActions(
      actionPayload('munin_close', { user: { id: 'U_PARTNER', team_id: 'T_PARTNER' } }),
    );
    expect((await conversation()).status).toBe('open');

    await interactions.processBlockActions(
      actionPayload('munin_close', { user: { id: 'U_BELLA', team_id: 'T_ACTIONS' } }),
    );
    expect((await conversation()).status).toBe('closed');
  });

  it('names the org when rejecting an unmapped clicker in a channel another org shares', async () => {
    const [otherOrg] = await db.insert(schema.orgs).values({ name: 'Globex' }).returning();
    try {
      const encrypted = await encryptSecretValue(db, 'xoxb-globex');
      const [other] = await db
        .insert(schema.slackIntegrations)
        .values({ orgId: otherOrg!.id, teamId: 'T_ACTIONS', encryptedBotToken: encrypted })
        .returning();
      await db.insert(schema.slackChannelRoutes).values({
        orgId: otherOrg!.id,
        integrationId: other!.id,
        teamId: 'T_ACTIONS',
        slackChannelId: CHANNEL,
        purpose: 'default',
      });
      api.usersById.set('U_STRANGER', { email: 'stranger@example.com' });

      await interactions.processBlockActions(
        actionPayload('munin_close', { user: { id: 'U_STRANGER' } }),
      );

      expect((await conversation()).status).toBe('open');
      expect(api.ephemerals[0]!.text).toContain('*Slack Interactions Test Org*');
    } finally {
      await db.delete(schema.orgs).where(sql`id = ${otherOrg!.id}`);
    }
  });

  it('tells the clicker when the conversation is already claimed by someone else', async () => {
    await db.insert(schema.claims).values({
      orgId,
      entityType: 'conversation',
      entityId: conversationId,
      userId: otherUserId,
      expiresAt: new Date(Date.now() + 60_000),
    });

    await interactions.processBlockActions(actionPayload('munin_claim'));

    const rows = await db
      .select()
      .from(schema.claims)
      .where(and(eq(schema.claims.entityType, 'conversation'), eq(schema.claims.entityId, conversationId)));
    expect(rows).toHaveLength(1);
    expect(rows[0]!.userId).toBe(otherUserId);
    expect(api.ephemerals).toHaveLength(1);
    expect(api.ephemerals[0]!.text).toContain('already taken over');
  });

  it('release button hands the conversation back when clicked by the holder', async () => {
    await interactions.processBlockActions(actionPayload('munin_claim'));
    await interactions.processBlockActions(actionPayload('munin_release'));

    const rows = await db
      .select()
      .from(schema.claims)
      .where(and(eq(schema.claims.entityType, 'conversation'), eq(schema.claims.entityId, conversationId)));
    expect(rows).toHaveLength(0);
    expect(api.ephemerals).toHaveLength(0);

    const deliveries = await db
      .select({ eventType: schema.slackDeliveries.eventType })
      .from(schema.slackDeliveries)
      .where(eq(schema.slackDeliveries.conversationId, conversationId));
    expect(deliveries.map((d) => d.eventType)).toContain('conversation.released');
  });

  it('release by a non-holder is rejected with an ephemeral and keeps the claim', async () => {
    await db.insert(schema.claims).values({
      orgId,
      entityType: 'conversation',
      entityId: conversationId,
      userId: otherUserId,
      expiresAt: new Date(Date.now() + 60_000),
    });

    await interactions.processBlockActions(actionPayload('munin_release'));

    const rows = await db
      .select()
      .from(schema.claims)
      .where(and(eq(schema.claims.entityType, 'conversation'), eq(schema.claims.entityId, conversationId)));
    expect(rows).toHaveLength(1);
    expect(api.ephemerals).toHaveLength(1);
    expect(api.ephemerals[0]!.text).toContain('release');
  });

  it('ignores payloads whose channel does not match the thread link', async () => {
    await interactions.processBlockActions(
      actionPayload('munin_close', { channel: { id: 'C_ELSEWHERE' } }),
    );
    expect((await conversation()).status).toBe('open');
    expect(api.ephemerals).toHaveLength(0);
  });

  it('ignores unknown actions and unknown conversations', async () => {
    await interactions.processBlockActions(actionPayload('munin_snooze'));
    await interactions.processBlockActions({
      type: 'block_actions',
      user: { id: 'U_BELLA' },
      channel: { id: CHANNEL },
      actions: [{ action_id: 'munin_close', value: 'ccv_nonexistent' }],
    });
    expect((await conversation()).status).toBe('open');
  });

  describe('route prompt buttons', () => {
    function routePayload(actionId: string, overrides: Record<string, unknown> = {}) {
      return {
        type: 'block_actions',
        user: { id: 'U_BELLA' },
        channel: { id: 'C_FRESH' },
        message: { ts: '1750000000.000900' },
        actions: [{ action_id: actionId, value: integrationId }],
        ...overrides,
      };
    }

    async function routes() {
      return db
        .select()
        .from(schema.slackChannelRoutes)
        .where(eq(schema.slackChannelRoutes.slackChannelId, 'C_FRESH'));
    }

    it('sets the default route when an owner clicks and replaces the prompt with a confirmation', async () => {
      await interactions.processBlockActions(routePayload('munin_route_default'));

      const rows = await routes();
      expect(rows).toHaveLength(1);
      expect(rows[0]!.purpose).toBe('default');
      expect(rows[0]!.orgId).toBe(orgId);
      expect(api.updated).toHaveLength(1);
      expect(api.updated[0]!.text).toContain('all mirrored conversations');
      expect(api.updated[0]!.text).toContain('<@U_BELLA>');
    });

    it('sets an escalations route from the escalations button', async () => {
      await interactions.processBlockActions(routePayload('munin_route_escalations'));

      const rows = await routes();
      expect(rows).toHaveLength(1);
      expect(rows[0]!.purpose).toBe('escalations');
    });

    it('rejects a member-role clicker with an ephemeral and no route change', async () => {
      await db
        .update(schema.orgMembers)
        .set({ role: 'member' })
        .where(and(eq(schema.orgMembers.orgId, orgId), eq(schema.orgMembers.userId, otherUserId)));
      const otherEmail = `slack-actions-other-role-${Date.now()}@example.com`;
      await db.update(schema.users).set({ email: otherEmail }).where(eq(schema.users.id, otherUserId));
      api.usersById.set('U_OTTO', { email: otherEmail });

      await interactions.processBlockActions(
        routePayload('munin_route_default', { user: { id: 'U_OTTO' } }),
      );

      expect(await routes()).toHaveLength(0);
      expect(api.ephemerals).toHaveLength(1);
      expect(api.ephemerals[0]!.text).toContain('owners and admins');
    });

    it('rejects an unmapped clicker with an ephemeral', async () => {
      api.usersById.set('U_NOBODY', { email: 'nobody@example.com' });
      await interactions.processBlockActions(
        routePayload('munin_route_default', { user: { id: 'U_NOBODY' } }),
      );

      expect(await routes()).toHaveLength(0);
      expect(api.ephemerals).toHaveLength(1);
    });

    it('dismiss updates the prompt without creating a route', async () => {
      await interactions.processBlockActions(routePayload('munin_route_dismiss'));

      expect(await routes()).toHaveLength(0);
      expect(api.updated).toHaveLength(1);
      expect(api.updated[0]!.text).toContain('dashboard');
    });

    it('surfaces a routing conflict as an ephemeral instead of silence', async () => {
      await db.insert(schema.slackChannelRoutes).values({
        orgId,
        integrationId,
        teamId: 'T_ACTIONS',
        slackChannelId: 'C_FRESH',
        purpose: 'escalations',
      });

      await interactions.processBlockActions(routePayload('munin_route_default'));

      expect(api.ephemerals).toHaveLength(1);
      expect(api.ephemerals[0]!.text).toContain('slack_conflict');
    });

    describe('in a channel several orgs share', () => {
      let otherOrgId: string;
      let otherIntegrationId: string;

      beforeEach(async () => {
        const [otherOrg] = await db.insert(schema.orgs).values({ name: 'Globex' }).returning();
        otherOrgId = otherOrg!.id;
        const encrypted = await encryptSecretValue(db, 'xoxb-globex');
        const [other] = await db
          .insert(schema.slackIntegrations)
          .values({ orgId: otherOrgId, teamId: 'T_ACTIONS', encryptedBotToken: encrypted })
          .returning();
        otherIntegrationId = other!.id;
      });

      afterEach(async () => {
        await db.delete(schema.orgs).where(sql`id = ${otherOrgId}`);
      });

      async function routeGlobex() {
        await db.insert(schema.slackChannelRoutes).values({
          orgId: otherOrgId,
          integrationId: otherIntegrationId,
          teamId: 'T_ACTIONS',
          slackChannelId: 'C_FRESH',
          purpose: 'default',
        });
      }

      function sharedPrompt() {
        return sharedRoutePromptBlocks([
          { integrationId, orgName: 'Slack Interactions Test Org' },
          { integrationId: otherIntegrationId, orgName: 'Globex' },
        ]);
      }

      function workspacePayload(actionId: string, overrides: Record<string, unknown> = {}) {
        return routePayload(actionId, {
          message: { ts: '1750000000.000900', blocks: workspaceRoutePromptBlocks('T_ACTIONS') },
          actions: [{ action_id: actionId, value: 'workspace:T_ACTIONS' }],
          ...overrides,
        });
      }

      it('routes the channel when the clicker is in it, even though another org routes there', async () => {
        await routeGlobex();
        api.channelMembers.set('C_FRESH', ['U_BELLA']);

        await interactions.processBlockActions(routePayload('munin_route_default'));

        const rows = await routes();
        expect(rows.map((r) => r.orgId).sort()).toEqual([orgId, otherOrgId].sort());
        expect(api.ephemerals).toHaveLength(0);
        expect(api.updated[0]!.text).toContain('*Slack Interactions Test Org*');
        expect(api.updated[0]!.blocks).toEqual([]);
      });

      it('refuses to route a clicker who is not in the channel another org routes into', async () => {
        await routeGlobex();

        await interactions.processBlockActions(routePayload('munin_route_default'));

        expect((await routes()).map((r) => r.orgId)).toEqual([otherOrgId]);
        expect(api.ephemerals).toHaveLength(1);
        expect(api.ephemerals[0]!.text).toContain('slack_not_channel_member');
        expect(api.updated).toHaveLength(0);
      });

      it('names the org when an unlinked clicker hits a prompt in a shared channel', async () => {
        await routeGlobex();
        api.usersById.set('U_NOBODY', { email: 'nobody@example.com' });
        await interactions.processBlockActions(
          routePayload('munin_route_default', { user: { id: 'U_NOBODY' } }),
        );

        expect(api.ephemerals).toHaveLength(1);
        expect(api.ephemerals[0]!.text).toContain('*Slack Interactions Test Org*');
      });

      it("routes the clicker's own org from the workspace prompt and keeps the buttons for the rest", async () => {
        await interactions.processBlockActions(workspacePayload('munin_route_default'));

        expect((await routes()).map((r) => r.orgId)).toEqual([orgId]);
        const update = api.updated[0]!;
        expect(update.text).toContain('*Slack Interactions Test Org*');
        expect(update.text).not.toContain('Globex');
        const blocks = update.blocks as { type: string; text?: { text: string } }[];
        expect(blocks.map((b) => b.type)).toEqual(['section', 'section', 'actions']);
        expect(blocks[1]!.text!.text).toContain('all mirrored conversations');
        expect(JSON.stringify(blocks)).not.toContain('Globex');
      });

      it('drops the workspace prompt buttons once every org routes into the channel', async () => {
        await routeGlobex();
        api.channelMembers.set('C_FRESH', ['U_BELLA']);

        await interactions.processBlockActions(workspacePayload('munin_route_escalations'));

        expect((await routes()).map((r) => r.purpose).sort()).toEqual(['default', 'escalations']);
        const blocks = api.updated[0]!.blocks as { type: string }[];
        expect(blocks.map((b) => b.type)).toEqual(['section', 'section']);
      });

      it('asks a clicker who administers several unrouted orgs to pick one elsewhere', async () => {
        await db.insert(schema.orgMembers).values({ orgId: otherOrgId, userId: memberUserId, role: 'admin' });

        await interactions.processBlockActions(workspacePayload('munin_route_default'));

        expect(await routes()).toHaveLength(0);
        expect(api.updated).toHaveLength(0);
        expect(api.ephemerals).toHaveLength(1);
        expect(api.ephemerals[0]!.text).toContain('*Slack Interactions Test Org*');
        expect(api.ephemerals[0]!.text).toContain('*Globex*');
      });

      it('rejects an unlinked workspace prompt clicker without naming any org', async () => {
        api.usersById.set('U_NOBODY', { email: 'nobody@example.com' });
        await interactions.processBlockActions(
          workspacePayload('munin_route_default', { user: { id: 'U_NOBODY' } }),
        );

        expect(await routes()).toHaveLength(0);
        expect(api.ephemerals).toHaveLength(1);
        expect(api.ephemerals[0]!.text).toContain('add you to the org');
      });

      it('dismissing the workspace prompt closes it without routing', async () => {
        await interactions.processBlockActions(workspacePayload('munin_route_dismiss'));

        expect(await routes()).toHaveLength(0);
        const blocks = api.updated[0]!.blocks as { type: string }[];
        expect(blocks.map((b) => b.type)).toEqual(['section', 'section']);
        expect(api.updated[0]!.text).toContain('dashboard');
      });

      function sharedClick(
        actionId: string,
        pickedOrg: string | null,
        overrides: Record<string, unknown> = {},
      ) {
        return routePayload(actionId, {
          actions: [{ action_id: actionId, value: 'shared' }],
          message: { ts: '1750000000.000900', blocks: sharedPrompt() },
          state: {
            values: {
              munin_route_shared: {
                munin_route_pick_org: {
                  type: 'static_select',
                  selected_option: pickedOrg ? { value: pickedOrg } : null,
                },
              },
            },
          },
          ...overrides,
        });
      }

      function pickerValues(blocks: unknown): string[] {
        const actions = (blocks as { block_id?: string; elements?: unknown[] }[]).find(
          (b) => b.block_id === 'munin_route_shared',
        );
        const select = actions?.elements?.[0] as { options?: { value: string }[] } | undefined;
        return (select?.options ?? []).map((o) => o.value);
      }

      it('routes only the picked org and keeps the others in the picker', async () => {
        await interactions.processBlockActions(sharedClick('munin_route_default', integrationId));

        expect((await routes()).map((r) => r.orgId)).toEqual([orgId]);
        const update = api.updated[0]!;
        expect(update.text).toContain('*Slack Interactions Test Org*');
        expect(pickerValues(update.blocks)).toEqual([otherIntegrationId]);
        expect(JSON.stringify(update.blocks)).toContain(`munin_route_done:${integrationId}`);
        expect(JSON.stringify(update.blocks)).toContain('all conversations');
      });

      it('routes every org the clicker administers for all orgs and names the ones it skipped', async () => {
        await interactions.processBlockActions(sharedClick('munin_route_escalations', 'all'));

        const rows = await routes();
        expect(rows.map((r) => [r.orgId, r.purpose])).toEqual([[orgId, 'escalations']]);
        expect(pickerValues(api.updated[0]!.blocks)).toEqual([otherIntegrationId]);
        expect(api.ephemerals).toHaveLength(1);
        expect(api.ephemerals[0]!.text).toContain('*Globex*');
      });

      it('asks for an org when a button is clicked before one is picked', async () => {
        await interactions.processBlockActions(sharedClick('munin_route_default', null));

        expect(await routes()).toHaveLength(0);
        expect(api.updated).toHaveLength(0);
        expect(api.ephemerals[0]!.text).toContain('Pick an org');
      });

      it('dismissing a shared prompt closes it for every org without routing', async () => {
        await interactions.processBlockActions(sharedClick('munin_route_dismiss', null));

        expect(await routes()).toHaveLength(0);
        expect(pickerValues(api.updated[0]!.blocks)).toEqual([]);
        expect(api.updated[0]!.text).toContain('dashboard');
      });

      it('names the org when an unlinked clicker hits a shared prompt', async () => {
        api.usersById.set('U_NOBODY', { email: 'nobody@example.com' });
        await interactions.processBlockActions(
          sharedClick('munin_route_default', integrationId, { user: { id: 'U_NOBODY' } }),
        );

        expect(await routes()).toHaveLength(0);
        expect(api.ephemerals).toHaveLength(1);
        expect(api.ephemerals[0]!.text).toContain('*Slack Interactions Test Org*');
      });

      it('refuses a picked org when the clicker is not in the channel another org routes into', async () => {
        await routeGlobex();

        await interactions.processBlockActions(sharedClick('munin_route_default', integrationId));

        expect((await routes()).map((r) => r.orgId)).toEqual([otherOrgId]);
        expect(api.updated).toHaveLength(0);
        expect(api.ephemerals).toHaveLength(1);
        expect(api.ephemerals[0]!.text).toContain('slack_not_channel_member');
      });
    });
  });
  describe('approval buttons', () => {
    const APPROVAL_CHANNEL = 'C_APPROVALS';
    const APPROVAL_TS = '1750000000.000500';

    beforeEach(async () => {
      await db.execute(sql`DELETE FROM crm_merge_proposals WHERE org_id = ${orgId}`);
      await db.execute(sql`DELETE FROM outreach_proposals WHERE org_id = ${orgId}`);
      await db.execute(sql`DELETE FROM outreach_campaigns WHERE org_id = ${orgId}`);
      await db.execute(sql`DELETE FROM crm_segments WHERE org_id = ${orgId}`);
      await db.execute(sql`DELETE FROM crm_contacts WHERE org_id = ${orgId}`);
      await db.execute(sql`DELETE FROM kb_documents WHERE org_id = ${orgId}`);
      await db.execute(sql`DELETE FROM kb_spaces WHERE org_id = ${orgId}`);
      await db.execute(sql`DELETE FROM social_post_drafts WHERE org_id = ${orgId}`);
      await db.execute(sql`DELETE FROM social_accounts WHERE org_id = ${orgId}`);
      await db.execute(sql`DELETE FROM cms_entries WHERE org_id = ${orgId}`);
      await db.execute(sql`DELETE FROM cms_collections WHERE org_id = ${orgId}`);
    });

    async function linkSubject(subjectType: string, subjectId: string) {
      await db.insert(schema.slackNotificationLinks).values({
        orgId,
        integrationId,
        subjectType,
        subjectId,
        slackChannelId: APPROVAL_CHANNEL,
        slackTs: APPROVAL_TS,
      });
    }

    function approvalPayload(
      actionId: string,
      value: string,
      overrides: Record<string, unknown> = {},
    ) {
      return {
        type: 'block_actions',
        user: { id: 'U_BELLA' },
        channel: { id: APPROVAL_CHANNEL },
        actions: [{ action_id: actionId, value }],
        ...overrides,
      };
    }

    async function seedMergeProposal(): Promise<string> {
      const [a] = await db
        .insert(schema.crmContacts)
        .values({ orgId, name: 'Ada Lovelace', email: 'ada@example.com' })
        .returning();
      const [b] = await db
        .insert(schema.crmContacts)
        .values({ orgId, name: 'A. Lovelace', email: 'ada.l@example.com' })
        .returning();
      const [proposal] = await db
        .insert(schema.crmMergeProposals)
        .values({
          orgId,
          contactAId: a!.id,
          contactBId: b!.id,
          confidence: 'high',
          recommendedKeeperId: a!.id,
          proposedByActorType: 'agent',
          proposedByActorId: 'agt_test',
        })
        .returning();
      return proposal!.id;
    }

    async function seedOutreachProposal(
      status = 'pending',
      proposalChannelId: string | null = null,
    ): Promise<string> {
      const [contact] = await db
        .insert(schema.crmContacts)
        .values({ orgId, name: 'Grace Hopper', email: 'grace@example.com' })
        .returning();
      const [segment] = await db
        .insert(schema.crmSegments)
        .values({
          orgId,
          name: 'Prospects',
          createdByActorType: 'agent',
          createdByActorId: 'agt_test',
        })
        .returning();
      const [campaign] = await db
        .insert(schema.outreachCampaigns)
        .values({
          orgId,
          name: 'Launch',
          brief: 'Announce',
          segmentId: segment!.id,
          channelId,
          createdByActorType: 'agent',
          createdByActorId: 'agt_test',
        })
        .returning();
      const [proposal] = await db
        .insert(schema.outreachProposals)
        .values({
          orgId,
          campaignId: campaign!.id,
          contactId: contact!.id,
          channelId: proposalChannelId,
          kind: 'initial',
          draftSubject: 'Hi',
          draftBody: 'Want a demo?',
          status,
          proposedByActorType: 'agent',
          proposedByActorId: 'agt_test',
        })
        .returning();
      return proposal!.id;
    }

    async function seedKbCandidate(tags: string[]): Promise<string> {
      const [space] = await db
        .insert(schema.kbSpaces)
        .values({ orgId, name: 'Curation inbox', slug: 'curation-inbox' })
        .returning();
      const [doc] = await db
        .insert(schema.kbDocuments)
        .values({
          orgId,
          spaceId: space!.id,
          title: 'Weekend hours',
          body: 'We open 10-16 Saturdays.',
          contentHash: 'x'.repeat(64),
          tags,
          createdByType: 'agent',
          createdById: 'agt_test',
          updatedByType: 'agent',
          updatedById: 'agt_test',
        })
        .returning();
      return doc!.id;
    }

    it('apply-merge button applies the proposal as the mapped member and enqueues the resolution', async () => {
      const proposalId = await seedMergeProposal();
      await linkSubject('crm_merge_proposal', proposalId);
      const [seeded] = await db
        .select()
        .from(schema.crmMergeProposals)
        .where(eq(schema.crmMergeProposals.id, proposalId));

      await interactions.processBlockActions(
        approvalPayload(
          'munin_approval_approve',
          `crm_merge_proposal:${proposalId}#${mergeFingerprint(seeded!)}`,
        ),
      );

      const [proposal] = await db
        .select()
        .from(schema.crmMergeProposals)
        .where(eq(schema.crmMergeProposals.id, proposalId));
      expect(proposal!.status).toBe('applied');
      expect(proposal!.decidedByActorType).toBe('user');
      expect(proposal!.decidedByActorId).toBe(memberUserId);
      expect(api.ephemerals).toHaveLength(0);

      const deliveries = await db
        .select({ eventType: schema.slackDeliveries.eventType, subjectKey: schema.slackDeliveries.subjectKey })
        .from(schema.slackDeliveries)
        .where(eq(schema.slackDeliveries.integrationId, integrationId));
      const resolution = deliveries.find((d) => d.eventType === 'crm.merge_proposal.applied');
      expect(resolution?.subjectKey).toBe(`crm_merge_proposal:${proposalId}`);
    });

    it('dismiss button dismisses an outreach proposal', async () => {
      const proposalId = await seedOutreachProposal();
      await linkSubject('outreach_proposal', proposalId);

      await interactions.processBlockActions(
        approvalPayload('munin_approval_dismiss', `outreach_proposal:${proposalId}`),
      );

      const [proposal] = await db
        .select()
        .from(schema.outreachProposals)
        .where(eq(schema.outreachProposals.id, proposalId));
      expect(proposal!.status).toBe('dismissed');
      expect(proposal!.decidedByActorId).toBe(memberUserId);
      expect(api.ephemerals).toHaveLength(0);
    });

    it('refuses an approve button whose fingerprint no longer matches the draft', async () => {
      const proposalId = await seedOutreachProposal();
      await linkSubject('outreach_proposal', proposalId);

      await interactions.processBlockActions(
        approvalPayload('munin_approval_approve', `outreach_proposal:${proposalId}#stale`),
      );

      const [proposal] = await db
        .select()
        .from(schema.outreachProposals)
        .where(eq(schema.outreachProposals.id, proposalId));
      expect(proposal!.status).toBe('pending');
      expect(proposal!.sentAt).toBeNull();
      expect(api.ephemerals).toHaveLength(1);
      expect(api.ephemerals[0]!.text).toContain('outreach_conflict');
    });

    it('refuses an approve button that carries no fingerprint at all', async () => {
      const proposalId = await seedOutreachProposal();
      await linkSubject('outreach_proposal', proposalId);

      await interactions.processBlockActions(
        approvalPayload('munin_approval_approve', `outreach_proposal:${proposalId}`),
      );

      const [proposal] = await db
        .select()
        .from(schema.outreachProposals)
        .where(eq(schema.outreachProposals.id, proposalId));
      expect(proposal!.status).toBe('pending');
      expect(api.ephemerals).toHaveLength(1);
      expect(api.ephemerals[0]!.text).toContain('outreach_conflict');
    });

    it('surfaces a service rejection (already dismissed) as an ephemeral', async () => {
      const proposalId = await seedOutreachProposal('dismissed');
      await linkSubject('outreach_proposal', proposalId);

      await interactions.processBlockActions(
        approvalPayload('munin_approval_approve', `outreach_proposal:${proposalId}`),
      );

      const [proposal] = await db
        .select()
        .from(schema.outreachProposals)
        .where(eq(schema.outreachProposals.id, proposalId));
      expect(proposal!.status).toBe('dismissed');
      expect(api.ephemerals).toHaveLength(1);
      expect(api.ephemerals[0]!.text).toContain(':no_entry:');
    });

    it.each([
      { type: 'sms', vendor: 'twilio', noun: 'Text messages' },
      { type: 'voice', vendor: 'vapi', noun: 'Calls' },
    ])(
      'sends the approver of a $type draft to the dashboard and leaves it pending',
      async ({ type, vendor, noun }) => {
        const [humanOnly] = await db
          .insert(schema.convChannels)
          .values({ orgId, type, vendor, name: `${type} line` })
          .returning();
        const proposalId = await seedOutreachProposal('pending', humanOnly!.id);
        await linkSubject('outreach_proposal', proposalId);
        const [seeded] = await db
          .select()
          .from(schema.outreachProposals)
          .where(eq(schema.outreachProposals.id, proposalId));

        await interactions.processBlockActions(
          approvalPayload(
            'munin_approval_approve',
            `outreach_proposal:${proposalId}#${draftFingerprint(seeded!)}`,
          ),
        );

        const [proposal] = await db
          .select()
          .from(schema.outreachProposals)
          .where(eq(schema.outreachProposals.id, proposalId));
        expect(proposal!.status).toBe('pending');
        expect(proposal!.decidedByActorId).toBeNull();
        expect(api.ephemerals).toHaveLength(1);
        expect(api.ephemerals[0]!.text).toBe(
          `:telephone_receiver: ${noun} are approved in the Munin dashboard, not from Slack — open the inbox to review and send this one.`,
        );

        const resolutions = await db
          .select({ eventType: schema.slackDeliveries.eventType })
          .from(schema.slackDeliveries)
          .where(eq(schema.slackDeliveries.integrationId, integrationId));
        expect(resolutions.map((r) => r.eventType)).not.toContain('outreach.proposal.sent');
      },
    );

    it('still lets the dismiss button decide an SMS draft from Slack', async () => {
      const [sms] = await db
        .insert(schema.convChannels)
        .values({ orgId, type: 'sms', vendor: 'twilio', name: 'sms line' })
        .returning();
      const proposalId = await seedOutreachProposal('pending', sms!.id);
      await linkSubject('outreach_proposal', proposalId);

      await interactions.processBlockActions(
        approvalPayload('munin_approval_dismiss', `outreach_proposal:${proposalId}`),
      );

      const [proposal] = await db
        .select()
        .from(schema.outreachProposals)
        .where(eq(schema.outreachProposals.id, proposalId));
      expect(proposal!.status).toBe('dismissed');
      expect(api.ephemerals).toHaveLength(0);
    });

    it('publishes a KB candidate to its proposed target space', async () => {
      const candidateId = await seedKbCandidate(['curation', 'candidate', 'target:faq']);
      await linkSubject('kb_curation_candidate', candidateId);
      const [seeded] = await db
        .select()
        .from(schema.kbDocuments)
        .where(eq(schema.kbDocuments.id, candidateId));

      await interactions.processBlockActions(
        approvalPayload(
          'munin_approval_approve',
          `kb_curation_candidate:${candidateId}#${seeded!.version}`,
        ),
      );

      expect(api.ephemerals).toHaveLength(0);
      const [candidate] = await db
        .select()
        .from(schema.kbDocuments)
        .where(eq(schema.kbDocuments.id, candidateId));
      expect(candidate).toBeUndefined();

      const published = await db
        .select({ title: schema.kbDocuments.title, slug: schema.kbSpaces.slug })
        .from(schema.kbDocuments)
        .innerJoin(schema.kbSpaces, eq(schema.kbSpaces.id, schema.kbDocuments.spaceId))
        .where(eq(schema.kbDocuments.orgId, orgId));
      expect(published).toEqual([{ title: 'Weekend hours', slug: 'faq' }]);
    });

    it('refuses an apply-merge button whose fingerprint no longer matches the proposal', async () => {
      const proposalId = await seedMergeProposal();
      await linkSubject('crm_merge_proposal', proposalId);
      const [seeded] = await db
        .select()
        .from(schema.crmMergeProposals)
        .where(eq(schema.crmMergeProposals.id, proposalId));
      await db
        .update(schema.crmMergeProposals)
        .set({ recommendedKeeperId: seeded!.contactBId })
        .where(eq(schema.crmMergeProposals.id, proposalId));

      await interactions.processBlockActions(
        approvalPayload(
          'munin_approval_approve',
          `crm_merge_proposal:${proposalId}#${mergeFingerprint(seeded!)}`,
        ),
      );

      const [proposal] = await db
        .select()
        .from(schema.crmMergeProposals)
        .where(eq(schema.crmMergeProposals.id, proposalId));
      expect(proposal!.status).toBe('pending');
      expect(proposal!.decidedAt).toBeNull();
      expect(api.ephemerals).toHaveLength(1);
      expect(api.ephemerals[0]!.text).toContain('crm_conflict');
    });

    it('refuses a publish button whose version no longer matches the candidate', async () => {
      const candidateId = await seedKbCandidate(['curation', 'candidate', 'target:faq']);
      await linkSubject('kb_curation_candidate', candidateId);
      const [seeded] = await db
        .select()
        .from(schema.kbDocuments)
        .where(eq(schema.kbDocuments.id, candidateId));
      await db
        .update(schema.kbDocuments)
        .set({ body: 'Rewritten after the card was posted.', version: seeded!.version + 1 })
        .where(eq(schema.kbDocuments.id, candidateId));

      await interactions.processBlockActions(
        approvalPayload(
          'munin_approval_approve',
          `kb_curation_candidate:${candidateId}#${seeded!.version}`,
        ),
      );

      expect(api.ephemerals).toHaveLength(1);
      expect(api.ephemerals[0]!.text).toContain('kb_version_conflict');
      const [candidate] = await db
        .select()
        .from(schema.kbDocuments)
        .where(eq(schema.kbDocuments.id, candidateId));
      expect(candidate).toBeDefined();
      expect(candidate!.tags).toContain('candidate');
    });

    it('asks for a target space when the candidate has none, leaving it untouched', async () => {
      const candidateId = await seedKbCandidate(['curation', 'candidate']);
      await linkSubject('kb_curation_candidate', candidateId);

      await interactions.processBlockActions(
        approvalPayload('munin_approval_approve', `kb_curation_candidate:${candidateId}`),
      );

      expect(api.ephemerals).toHaveLength(1);
      expect(api.ephemerals[0]!.text).toContain('no proposed target space');
      const [candidate] = await db
        .select()
        .from(schema.kbDocuments)
        .where(eq(schema.kbDocuments.id, candidateId));
      expect(candidate).toBeDefined();
    });

    it('dismiss button deletes a KB candidate', async () => {
      const candidateId = await seedKbCandidate(['curation', 'candidate', 'target:faq']);
      await linkSubject('kb_curation_candidate', candidateId);

      await interactions.processBlockActions(
        approvalPayload('munin_approval_dismiss', `kb_curation_candidate:${candidateId}`),
      );

      expect(api.ephemerals).toHaveLength(0);
      const [candidate] = await db
        .select()
        .from(schema.kbDocuments)
        .where(eq(schema.kbDocuments.id, candidateId));
      expect(candidate).toBeUndefined();
    });

    it('rejects an unmapped clicker with an ephemeral and no state change', async () => {
      const proposalId = await seedMergeProposal();
      await linkSubject('crm_merge_proposal', proposalId);
      api.usersById.set('U_NOBODY', { email: 'nobody@example.com' });

      await interactions.processBlockActions(
        approvalPayload('munin_approval_approve', `crm_merge_proposal:${proposalId}`, {
          user: { id: 'U_NOBODY' },
        }),
      );

      const [proposal] = await db
        .select()
        .from(schema.crmMergeProposals)
        .where(eq(schema.crmMergeProposals.id, proposalId));
      expect(proposal!.status).toBe('pending');
      expect(api.ephemerals).toHaveLength(1);
    });

    it('ignores clicks from a channel that does not match the notification link', async () => {
      const proposalId = await seedMergeProposal();
      await linkSubject('crm_merge_proposal', proposalId);

      await interactions.processBlockActions(
        approvalPayload('munin_approval_approve', `crm_merge_proposal:${proposalId}`, {
          channel: { id: 'C_ELSEWHERE' },
        }),
      );

      const [proposal] = await db
        .select()
        .from(schema.crmMergeProposals)
        .where(eq(schema.crmMergeProposals.id, proposalId));
      expect(proposal!.status).toBe('pending');
      expect(api.ephemerals).toHaveLength(0);
    });

    async function connectLinkedIn(userId: string, status = 'active') {
      await db.insert(schema.socialAccounts).values({
        orgId,
        userId,
        platform: 'linkedin',
        externalAccountId: `urn:li:person:${userId}`,
        displayName: 'Ola Nordmann',
        encryptedAccessToken: 'ciphertext',
        status,
      });
    }

    async function seedSocialDraft(body = 'Worth sharing.'): Promise<string> {
      const [draft] = await db
        .insert(schema.socialPostDrafts)
        .values({
          orgId,
          platform: 'linkedin',
          setId: 'spd_set_actions',
          variantLabel: 'single',
          body,
          proposedByActorType: 'agent',
          proposedByActorId: 'agt_actions_test',
        })
        .returning();
      return draft!.id;
    }

    async function readSocialDraft(draftId: string) {
      const [row] = await db
        .select()
        .from(schema.socialPostDrafts)
        .where(eq(schema.socialPostDrafts.id, draftId));
      return row!;
    }

    it("publish button posts the draft from the clicker's own connected account", async () => {
      await connectLinkedIn(memberUserId);
      const draftId = await seedSocialDraft();
      await linkSubject('social_post_draft', draftId);

      await interactions.processBlockActions(
        approvalPayload('munin_approval_approve', `social_post_draft:${draftId}`),
      );

      expect(api.ephemerals).toHaveLength(0);
      const draft = await readSocialDraft(draftId);
      expect(draft.status).toBe('published');
      expect(draft.externalPostId).toBe('urn:li:share:77');
      expect(draft.decidedByActorId).toBe(memberUserId);
      expect(publisher.requests[0]!.externalAccountId).toBe(`urn:li:person:${memberUserId}`);
    });

    it('tells a clicker with no connected account to connect one, leaving the draft pending', async () => {
      const draftId = await seedSocialDraft();
      await linkSubject('social_post_draft', draftId);

      await interactions.processBlockActions(
        approvalPayload('munin_approval_approve', `social_post_draft:${draftId}`),
      );

      expect(api.ephemerals).toHaveLength(1);
      expect(api.ephemerals[0]!.text).toContain('Settings → Integrations');
      expect(publisher.requests).toHaveLength(0);
      expect((await readSocialDraft(draftId)).status).toBe('pending');
    });

    it('refuses a publish button bound to wording the draft no longer carries', async () => {
      await connectLinkedIn(memberUserId);
      const draftId = await seedSocialDraft('First wording');
      await linkSubject('social_post_draft', draftId);
      const stale = socialDraftFingerprint({
        platform: 'linkedin',
        body: 'Some older wording',
        linkUrl: null,
      });

      await interactions.processBlockActions(
        approvalPayload('munin_approval_approve', `social_post_draft:${draftId}#${stale}`),
      );

      expect(api.ephemerals).toHaveLength(1);
      expect(api.ephemerals[0]!.text).toContain('social_stale');
      expect(publisher.requests).toHaveLength(0);
      expect((await readSocialDraft(draftId)).status).toBe('pending');
    });

    it('dismiss button dismisses a social draft', async () => {
      const draftId = await seedSocialDraft();
      await linkSubject('social_post_draft', draftId);

      await interactions.processBlockActions(
        approvalPayload('munin_approval_dismiss', `social_post_draft:${draftId}`),
      );

      expect(api.ephemerals).toHaveLength(0);
      expect((await readSocialDraft(draftId)).status).toBe('dismissed');
    });

    async function seedCmsDraft(): Promise<{ entryId: string; version: number }> {
      const [collection] = await db
        .insert(schema.cmsCollections)
        .values({
          orgId,
          name: 'Blog',
          slug: 'blog',
          fields: [{ name: 'title', type: 'text', required: true }],
        })
        .returning();
      const [entry] = await db
        .insert(schema.cmsEntries)
        .values({
          orgId,
          collectionId: collection!.id,
          slug: 'agentic-support',
          locale: 'en',
          status: 'draft',
          data: { title: 'Agentic support' },
          contentHash: 'hash',
          createdByType: 'agent',
          createdById: 'agt_actions_test',
          updatedByType: 'agent',
          updatedById: 'agt_actions_test',
        })
        .returning();
      return { entryId: entry!.id, version: entry!.version };
    }

    async function readEntry(entryId: string) {
      const [row] = await db
        .select()
        .from(schema.cmsEntries)
        .where(eq(schema.cmsEntries.id, entryId));
      return row!;
    }

    it('publish button publishes a CMS draft as the mapped member', async () => {
      const { entryId, version } = await seedCmsDraft();
      await linkSubject('cms_draft_entry', entryId);

      await interactions.processBlockActions(
        approvalPayload('munin_approval_approve', `cms_draft_entry:${entryId}#${version}`),
      );

      expect(api.ephemerals).toHaveLength(0);
      const entry = await readEntry(entryId);
      expect(entry.status).toBe('published');
      expect(entry.publishedAt).toBeTruthy();
      expect(entry.updatedById).toBe(memberUserId);
    });

    it('dismiss button archives a CMS draft', async () => {
      const { entryId, version } = await seedCmsDraft();
      await linkSubject('cms_draft_entry', entryId);

      await interactions.processBlockActions(
        approvalPayload('munin_approval_dismiss', `cms_draft_entry:${entryId}#${version}`),
      );

      expect(api.ephemerals).toHaveLength(0);
      expect((await readEntry(entryId)).status).toBe('archived');
    });

    it('refuses a publish button whose version no longer matches the entry', async () => {
      const { entryId, version } = await seedCmsDraft();
      await linkSubject('cms_draft_entry', entryId);
      await db
        .update(schema.cmsEntries)
        .set({ version: version + 1 })
        .where(eq(schema.cmsEntries.id, entryId));

      await interactions.processBlockActions(
        approvalPayload('munin_approval_approve', `cms_draft_entry:${entryId}#${version}`),
      );

      expect(api.ephemerals).toHaveLength(1);
      expect(api.ephemerals[0]!.text).toContain('cms_version_conflict');
      expect((await readEntry(entryId)).status).toBe('draft');
    });

    it('refuses a CMS button that carries no version at all', async () => {
      const { entryId } = await seedCmsDraft();
      await linkSubject('cms_draft_entry', entryId);

      await interactions.processBlockActions(
        approvalPayload('munin_approval_approve', `cms_draft_entry:${entryId}`),
      );

      expect(api.ephemerals).toHaveLength(1);
      expect(api.ephemerals[0]!.text).toContain('out of date');
      expect((await readEntry(entryId)).status).toBe('draft');
    });

    it('ignores malformed approval values', async () => {
      await interactions.processBlockActions(
        approvalPayload('munin_approval_approve', 'bogus_subject:cmp_x'),
      );
      expect(api.ephemerals).toHaveLength(0);
    });
  });
});
