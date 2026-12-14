import { describe, it, expect, beforeAll, beforeEach, afterAll } from 'vitest';
import { randomUUID } from 'node:crypto';
import { sql, eq } from 'drizzle-orm';
import { ActorIdentity, WebhookDispatcher, withContext, type RequestContext } from '@getmunin/core';
import { createDb, runMigrations, schema } from '@getmunin/db';
import { SlackApiClient, SlackApiError } from './slack-api.client.ts';
import { SlackBridgeWorker } from './slack-bridge.worker.ts';
import { SlackEventSink } from './slack-event-sink.ts';
import { encryptSecretValue } from './slack.service.ts';

const TEST_URL = process.env.TEST_DATABASE_URL;
const skipReason = TEST_URL
  ? null
  : 'Set TEST_DATABASE_URL to a Postgres URL to run slack journey notice tests.';

class FakeSlackApi extends SlackApiClient {
  posted: { channel: string; text: string; blocks?: unknown[]; threadTs?: string; ts: string }[] = [];
  notInChannel = new Set<string>();
  private counter = 0;

  override postMessage(input: {
    token: string;
    channel: string;
    text: string;
    blocks?: unknown[];
    threadTs?: string;
  }): Promise<{ ts: string; channel: string }> {
    if (this.notInChannel.has(input.channel)) throw new SlackApiError('not_in_channel');
    this.counter += 1;
    const ts = `${Math.floor(Date.now() / 1000)}.${String(this.counter).padStart(6, '0')}`;
    this.posted.push({
      channel: input.channel,
      text: input.text,
      blocks: input.blocks,
      threadTs: input.threadTs,
      ts,
    });
    return Promise.resolve({ ts, channel: input.channel });
  }
}

(skipReason ? describe.skip : describe)('Slack journey notices', () => {
  let db: ReturnType<typeof createDb>;
  let appDb: ReturnType<typeof createDb>;
  let orgId: string;
  let integrationId: string;
  let journeyId: string;
  let actor: ActorIdentity;
  let dispatcher: WebhookDispatcher;

  beforeAll(async () => {
    process.env.MUNIN_ENCRYPTION_KEY ??= 'slack-journey-notices-test-encryption-key';
    await runMigrations(TEST_URL!);
    db = createDb(TEST_URL!, { serviceRole: true });
    const appUrl = TEST_URL!.replace(
      /(postgres(?:ql)?:\/\/)[^:@]+:[^@]+@/,
      '$1munin_app:munin_app@',
    );
    appDb = createDb(appUrl);

    const [org] = await db
      .insert(schema.orgs)
      .values({ name: 'Slack Journey Notices Test Org' })
      .returning();
    orgId = org!.id;
    actor = new ActorIdentity('admin_agent', 'agt_journey_notices_test', orgId, ['*'], ['admin']);

    const [journey] = await db
      .insert(schema.journeys)
      .values({
        orgId,
        name: 'Trial onboarding',
        status: 'live',
        createdByActorType: 'agent',
        createdByActorId: 'agt_journey_notices_test',
      })
      .returning();
    journeyId = journey!.id;
  });

  afterAll(async () => {
    if (db) {
      await db.execute(sql`SELECT set_config('app.bypass_rls', 'on', false)`);
      await db.delete(schema.orgs).where(sql`id = ${orgId}`);
    }
  });

  beforeEach(async () => {
    await db.execute(sql`SELECT set_config('app.bypass_rls', 'on', false)`);
    await db.delete(schema.slackIntegrations).where(eq(schema.slackIntegrations.orgId, orgId));
    await db.execute(sql`DELETE FROM events WHERE org_id = ${orgId}`);

    const encryptedBotToken = await encryptSecretValue(db, 'xoxb-journey-notices-token');
    const [integration] = await db
      .insert(schema.slackIntegrations)
      .values({ orgId, teamId: 'T_JOURNEYS', teamName: 'Journeyspace', encryptedBotToken })
      .returning();
    integrationId = integration!.id;
    await addRoute('default', 'C_DEFAULT');

    dispatcher = new WebhookDispatcher();
    dispatcher.registerSink(new SlackEventSink());
  });

  async function addRoute(purpose: string, slackChannelId: string) {
    await db.insert(schema.slackChannelRoutes).values({
      orgId,
      integrationId,
      teamId: 'T_JOURNEYS',
      slackChannelId,
      purpose,
    });
  }

  function emit(type: string, payload: Record<string, unknown>): Promise<string> {
    return appDb.transaction(async (tx) => {
      await tx.execute(sql`SELECT set_config('app.bypass_rls', 'off', true)`);
      await tx.execute(sql`SELECT set_config('app.org_id', ${orgId}, true)`);
      const ctx: RequestContext = { db: tx, actor, correlationId: randomUUID() };
      return withContext(ctx, () => dispatcher.emit({ type, payload }));
    });
  }

  async function deliveries() {
    return await db
      .select()
      .from(schema.slackDeliveries)
      .where(eq(schema.slackDeliveries.integrationId, integrationId));
  }

  it('announces a guardrail pause on a step in the content channel, with the metric and a journey link', async () => {
    const api = new FakeSlackApi();
    const worker = new SlackBridgeWorker(db, api);
    await addRoute('content', 'C_CONTENT');

    await emit('journey.node.paused', {
      journeyId,
      nodeId: 'welcome',
      reason: 'guardrail',
      metric: 'bounce',
      rate: 12.5,
    });

    const rows = await deliveries();
    expect(rows.map((r) => r.subjectKey)).toEqual([`journey_notice:${journeyId}.welcome`]);
    expect(rows[0]!.conversationId).toBeNull();

    const result = await worker.tick();
    expect(result.delivered).toBe(1);
    expect(api.posted).toHaveLength(1);
    const posted = api.posted[0]!;
    expect(posted.channel).toBe('C_CONTENT');
    expect(posted.threadTs).toBeUndefined();
    expect(posted.blocks).toBeUndefined();
    expect(posted.text).toContain(
      ':octagonal_sign: *Journey paused by its guardrails* — step `welcome` of *Trial onboarding*',
    );
    expect(posted.text).toContain(
      'bounce rate reached 12.5%. Nothing more is sent from it until someone resumes it.',
    );
    expect(posted.text).toContain(`/dashboard/journeys/${journeyId}|Review in Munin>`);
  });

  it('falls back to the default channel when no content channel is routed', async () => {
    const api = new FakeSlackApi();
    const worker = new SlackBridgeWorker(db, api);

    await emit('journey.node.paused', {
      journeyId,
      nodeId: 'welcome',
      reason: 'guardrail',
      metric: 'failed_step',
      rate: 30,
    });
    await worker.tick();

    expect(api.posted).toHaveLength(1);
    expect(api.posted[0]!.channel).toBe('C_DEFAULT');
    expect(api.posted[0]!.text).toContain('failed-step rate reached 30%');
  });

  it('names the whole journey when the pause is not on a step', async () => {
    const api = new FakeSlackApi();
    const worker = new SlackBridgeWorker(db, api);

    await emit('journey.paused', {
      journeyId,
      from: 'live',
      to: 'paused',
      reason: 'guardrail',
      metric: 'unsubscribe',
      rate: 4,
    });

    const rows = await deliveries();
    expect(rows.map((r) => r.subjectKey)).toEqual([`journey_notice:${journeyId}.journey`]);

    await worker.tick();
    expect(api.posted[0]!.text).toContain(
      ':octagonal_sign: *Journey paused by its guardrails* — *Trial onboarding*',
    );
    expect(api.posted[0]!.text).toContain('unsubscribe rate reached 4%');
  });

  it('stays quiet about a pause a person made', async () => {
    await emit('journey.paused', { journeyId, from: 'live', to: 'paused', reason: 'manual' });
    await emit('journey.node.paused', { journeyId, nodeId: 'welcome', reason: 'manual' });
    await emit('journey.paused', { journeyId, from: 'live', to: 'paused' });

    expect(await deliveries()).toHaveLength(0);
  });

  it('announces an approval request with the step title and a decide link, but no buttons', async () => {
    const api = new FakeSlackApi();
    const worker = new SlackBridgeWorker(db, api);

    await emit('journey.approval.requested', {
      approvalId: 'japr_characterize_1',
      journeyId,
      enrollmentId: 'jenr_characterize_1',
      nodeId: 'sign-off',
      contactId: 'cct_characterize_1',
      title: 'Approve the discount offer',
    });

    const rows = await deliveries();
    expect(rows.map((r) => r.subjectKey)).toEqual(['journey_notice:japr_characterize_1']);

    await worker.tick();
    const posted = api.posted[0]!;
    expect(posted.channel).toBe('C_DEFAULT');
    expect(posted.blocks).toBeUndefined();
    const lines = posted.text.split('\n');
    expect(lines).toHaveLength(3);
    expect(lines.slice(0, 2)).toEqual([
      ':raised_hand: *Journey approval needed* — *Trial onboarding*',
      'Approve the discount offer',
    ]);
    expect(lines[2]).toMatch(new RegExp(`^<\\S+/dashboard/journeys/${journeyId}\\|Decide in Munin>$`));
  });

  it('falls back to a generic line for an approval with no title, and a generic name for an unknown journey', async () => {
    const api = new FakeSlackApi();
    const worker = new SlackBridgeWorker(db, api);

    await emit('journey.approval.requested', {
      approvalId: 'japr_characterize_2',
      journeyId: 'jrn_does_not_exist',
    });
    await worker.tick();

    expect(api.posted[0]!.text).toContain(':raised_hand: *Journey approval needed* — *a journey*');
    expect(api.posted[0]!.text).toContain('\nA step needs approval\n');
  });

  it('ignores an approval request that carries no approval id', async () => {
    await emit('journey.approval.requested', { journeyId, title: 'Approve the discount offer' });

    expect(await deliveries()).toHaveLength(0);
  });

  it('fails terminally, with no retry, when the bot is not in the routed channel', async () => {
    const api = new FakeSlackApi();
    api.notInChannel.add('C_DEFAULT');
    const worker = new SlackBridgeWorker(db, api);

    await emit('journey.node.paused', {
      journeyId,
      nodeId: 'welcome',
      reason: 'guardrail',
      metric: 'bounce',
      rate: 12.5,
    });
    const result = await worker.tick();

    expect(result.failed).toBe(1);
    const [delivery] = await deliveries();
    expect(delivery!.error).toBe('bot_not_in_channel');
    expect(delivery!.attempt).toBe(1);
    expect(delivery!.nextAttemptAt).toBeNull();
    expect(delivery!.deliveredAt).not.toBeNull();
  });

  it('fails terminally when no channel is routed at all', async () => {
    const api = new FakeSlackApi();
    const worker = new SlackBridgeWorker(db, api);
    await db
      .delete(schema.slackChannelRoutes)
      .where(eq(schema.slackChannelRoutes.integrationId, integrationId));

    await emit('journey.node.paused', {
      journeyId,
      nodeId: 'welcome',
      reason: 'guardrail',
      metric: 'bounce',
      rate: 12.5,
    });
    await worker.tick();

    const [delivery] = await deliveries();
    expect(delivery!.error).toBe('no_route');
    expect(api.posted).toHaveLength(0);
  });
});
