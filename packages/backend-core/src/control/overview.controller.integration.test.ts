import 'reflect-metadata';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { NestFactory } from '@nestjs/core';
import type { INestApplication } from '@nestjs/common';
import type { AddressInfo } from 'node:net';
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { buildApiKey, hashSecret, keyPrefix } from '@getmunin/core';
import { createDb, runMigrations, schema } from '@getmunin/db';
import { AGENT_HOST_ACTOR_PREFIX } from '@getmunin/types';
import { sql } from 'drizzle-orm';
import { AppModule } from '../app.module.ts';

const TEST_URL = process.env.TEST_DATABASE_URL;
const skipReason = TEST_URL
  ? null
  : 'Set TEST_DATABASE_URL to a Postgres URL to run overview integration tests.';

(skipReason ? describe.skip : describe)('Overview backlog controller', () => {
  let app: INestApplication;
  let baseUrl: string;
  let db: ReturnType<typeof createDb>;
  let orgAId: string;
  let orgBId: string;
  let adminKeyA: string;
  let adminKeyB: string;

  beforeAll(async () => {
    process.env.MUNIN_AUTH_SECRET ??= 'test-secret-do-not-use-in-prod-it-must-be-32-chars';
    process.env.MUNIN_KEY_PEPPER ??= 'test-pepper';
    process.env.MUNIN_EMBEDDING_PROVIDER = 'stub';
    process.env.MUNIN_MAIL_PROVIDER = 'stub';
    process.env.MUNIN_WEBHOOK_WORKER_DISABLED = '1';

    await runMigrations(TEST_URL!);
    const appUrl = TEST_URL!.replace(/(postgres(?:ql)?:\/\/)[^:@]+:[^@]+@/, '$1munin_app:munin_app@');
    process.env.DATABASE_URL = appUrl;

    db = createDb(TEST_URL!, { serviceRole: true });
    await db.execute(sql`SELECT set_config('app.bypass_rls', 'on', false)`);

    const [orgA] = await db
      .insert(schema.orgs)
      .values({ name: 'Overview Org A' })
      .returning();
    orgAId = orgA!.id;
    const [orgB] = await db
      .insert(schema.orgs)
      .values({ name: 'Overview Org B' })
      .returning();
    orgBId = orgB!.id;

    adminKeyA = buildApiKey('admin');
    await db.insert(schema.apiKeys).values({
      orgId: orgAId,
      type: 'admin',
      name: 'a',
      keyHash: hashSecret(adminKeyA),
      keyPrefix: keyPrefix(adminKeyA),
      scopes: ['*'],
    });
    adminKeyB = buildApiKey('admin');
    await db.insert(schema.apiKeys).values({
      orgId: orgBId,
      type: 'admin',
      name: 'b',
      keyHash: hashSecret(adminKeyB),
      keyPrefix: keyPrefix(adminKeyB),
      scopes: ['*'],
    });

    app = await NestFactory.create(AppModule, { logger: false });
    await app.listen(0, '127.0.0.1');
    const server = app.getHttpServer() as { address(): AddressInfo | string | null };
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('expected AddressInfo');
    baseUrl = `http://127.0.0.1:${address.port}`;
  });

  afterAll(async () => {
    if (app) await app.close();
    if (db) {
      await db.execute(sql`SELECT set_config('app.bypass_rls', 'on', false)`);
      await db.delete(schema.orgs).where(sql`id IN (${orgAId}, ${orgBId})`);
    }
  });

  async function getBacklog(adminKey: string): Promise<{
    conversationsNeedingAttention: number;
    kbCurationPending: number;
    crmMergeProposalsPending: number;
  }> {
    const res = await fetch(`${baseUrl}/v1/overview/backlog`, {
      headers: { authorization: `Bearer ${adminKey}` },
    });
    expect(res.ok).toBe(true);
    return (await res.json()) as {
      conversationsNeedingAttention: number;
      kbCurationPending: number;
      crmMergeProposalsPending: number;
    };
  }

  interface SetupBody {
    mcpUrl: string;
    channels: Array<{ id: string; type: string; active: boolean }>;
    conversationCount: number;
    topicCount: number;
    knowledgeDocumentCount: number;
    externalMcpCallCount: number;
    lastExternalMcpCallAt: string | null;
    reviewQueue: { hasPendingItems: boolean; lastDecisionAt: string | null } | null;
  }

  async function getSetup(adminKey: string): Promise<SetupBody> {
    const res = await fetch(`${baseUrl}/v1/overview/setup`, {
      headers: { authorization: `Bearer ${adminKey}` },
    });
    expect(res.ok).toBe(true);
    return (await res.json()) as SetupBody;
  }

  async function withClient<T>(token: string, fn: (c: Client) => Promise<T>): Promise<T> {
    const transport = new StreamableHTTPClientTransport(new URL(`${baseUrl}/mcp`), {
      requestInit: { headers: { Authorization: `Bearer ${token}` } },
    });
    const c = new Client({ name: 'overview-it', version: '0.0.0' });
    await c.connect(transport);
    try {
      return await fn(c);
    } finally {
      await transport.close();
      await c.close();
    }
  }

  it('returns zeros for an empty org', async () => {
    const backlog = await getBacklog(adminKeyA);
    expect(backlog).toEqual({
      conversationsNeedingAttention: 0,
      kbCurationPending: 0,
      crmMergeProposalsPending: 0,
    });
  });

  it('agent-status reports zero subscribers when nothing is connected', async () => {
    const res = await fetch(`${baseUrl}/v1/overview/agent-status`, {
      headers: { authorization: `Bearer ${adminKeyA}` },
    });
    expect(res.ok).toBe(true);
    const body = (await res.json()) as {
      selfServiceAgentSubscriberCount: number;
      lastInboundEndUserMessageAt: string | null;
      lastAgentMessageAt: string | null;
    };
    expect(body.selfServiceAgentSubscriberCount).toBe(0);
    expect(body.lastInboundEndUserMessageAt).toBeNull();
    expect(body.lastAgentMessageAt).toBeNull();
  });

  it('setup hands the dashboard the running server\'s MCP endpoint', async () => {
    const setup = await getSetup(adminKeyA);
    expect(setup.mcpUrl).toMatch(/^https?:\/\/\S+[^/]$/);
  });

  it('setup reports a brand-new org as having nothing to listen with', async () => {
    const setup = await getSetup(adminKeyA);
    expect(setup.channels).toEqual([]);
    expect(setup.conversationCount).toBe(0);
    expect(setup.topicCount).toBe(0);
    expect(setup.knowledgeDocumentCount).toBe(0);
    expect(setup.externalMcpCallCount).toBe(0);
    expect(setup.lastExternalMcpCallAt).toBeNull();
    expect(setup.reviewQueue).toEqual({ hasPendingItems: false, lastDecisionAt: null });
  });

  it('setup ignores tool calls made by the in-process agent host', async () => {
    await db.insert(schema.auditLog).values({
      orgId: orgBId,
      actorType: 'admin_agent',
      actorId: `${AGENT_HOST_ACTOR_PREFIX}${orgBId}`,
      tool: 'kb_search',
      result: 'ok',
    });
    await db.insert(schema.auditLog).values({
      orgId: orgBId,
      actorType: 'end_user_agent',
      actorId: `${AGENT_HOST_ACTOR_PREFIX}${orgBId}:eu_someone`,
      tool: 'kb_search',
      result: 'ok',
    });

    const setup = await getSetup(adminKeyB);
    expect(setup.externalMcpCallCount).toBe(0);
    expect(setup.lastExternalMcpCallAt).toBeNull();
  });

  it('counts conversations needing attention scoped to caller org', async () => {
    const [chanA] = await db
      .insert(schema.convChannels)
      .values({ orgId: orgAId, type: 'chat', vendor: 'munin', name: 'A chat', config: {} })
      .returning();
    await db.insert(schema.convConversations).values({
      orgId: orgAId,
      channelId: chanA!.id,
      displayId: 1,
      status: 'open',
      needsHumanAttention: true,
      needsHumanAttentionAt: new Date(),
    });
    await db.insert(schema.convConversations).values({
      orgId: orgAId,
      channelId: chanA!.id,
      displayId: 2,
      status: 'open',
      needsHumanAttention: false,
    });

    const a = await getBacklog(adminKeyA);
    expect(a.conversationsNeedingAttention).toBe(1);

    const b = await getBacklog(adminKeyB);
    expect(b.conversationsNeedingAttention).toBe(0);
  });

  it('counts pending KB curation candidates scoped to caller org', async () => {
    await withClient(adminKeyA, async (c) => {
      await c.callTool({
        name: 'kb_propose_curation_candidate',
        arguments: { subject: 'Refunds', draftBody: 'Refunds within 14 days.' },
      });
      await c.callTool({
        name: 'kb_propose_curation_candidate',
        arguments: { subject: 'Hours', draftBody: '10–18 weekdays.' },
      });
    });
    await withClient(adminKeyB, async (c) => {
      await c.callTool({
        name: 'kb_propose_curation_candidate',
        arguments: { subject: 'Other org thing', draftBody: 'private to B' },
      });
    });

    await expect
      .poll(async () => (await getBacklog(adminKeyA)).kbCurationPending, { timeout: 2000 })
      .toBe(2);
    await expect
      .poll(async () => (await getBacklog(adminKeyB)).kbCurationPending, { timeout: 2000 })
      .toBe(1);
  });

  it('counts pending CRM merge proposals scoped to caller org and ignores applied/dismissed', async () => {
    await withClient(adminKeyA, async (c) => {
      const a = (await c.callTool({
        name: 'crm_create_contact',
        arguments: { name: 'A', email: 'merge@a.org' },
      })) as { content: Array<{ text: string }> };
      const b = (await c.callTool({
        name: 'crm_create_contact',
        arguments: { name: 'B', email: 'merge@a.org' },
      })) as { content: Array<{ text: string }> };
      const aId = (JSON.parse(a.content[0]!.text) as { id: string }).id;
      const bId = (JSON.parse(b.content[0]!.text) as { id: string }).id;
      await c.callTool({
        name: 'crm_propose_merge',
        arguments: {
          contactAId: aId,
          contactBId: bId,
          confidence: 'high',
          evidence: { sameEmail: 'merge@a.org' },
          recommendedKeeperId: aId,
        },
      });
      const c2 = (await c.callTool({
        name: 'crm_create_contact',
        arguments: { name: 'C', email: 'other@a.org' },
      })) as { content: Array<{ text: string }> };
      const d2 = (await c.callTool({
        name: 'crm_create_contact',
        arguments: { name: 'D', email: 'other@a.org' },
      })) as { content: Array<{ text: string }> };
      const cId = (JSON.parse(c2.content[0]!.text) as { id: string }).id;
      const dId = (JSON.parse(d2.content[0]!.text) as { id: string }).id;
      const dismissed = (await c.callTool({
        name: 'crm_propose_merge',
        arguments: {
          contactAId: cId,
          contactBId: dId,
          confidence: 'medium',
          evidence: {},
          recommendedKeeperId: cId,
        },
      })) as { content: Array<{ text: string }> };
      const dismissedId = (JSON.parse(dismissed.content[0]!.text) as { id: string }).id;
      await c.callTool({
        name: 'crm_dismiss_merge_proposal',
        arguments: { id: dismissedId, reason: 'shared inbox' },
      });
    });

    const a = await getBacklog(adminKeyA);
    expect(a.crmMergeProposalsPending).toBe(1);

    const b = await getBacklog(adminKeyB);
    expect(b.crmMergeProposalsPending).toBe(0);
  });

  it('setup sees the channel, the conversations and the MCP traffic, scoped to caller org', async () => {
    const a = await getSetup(adminKeyA);
    expect(a.channels).toHaveLength(1);
    expect(a.channels[0]!.type).toBe('chat');
    expect(a.conversationCount).toBe(2);
    expect(a.externalMcpCallCount).toBeGreaterThan(0);
    expect(a.lastExternalMcpCallAt).not.toBeNull();

    const b = await getSetup(adminKeyB);
    expect(b.channels).toEqual([]);
    expect(b.conversationCount).toBe(0);
  });

  it('setup skips the review-queue scan for an org past first run, and reports it for one still in it', async () => {
    const a = await getSetup(adminKeyA);
    expect(a.reviewQueue).toBeNull();

    const b = await getSetup(adminKeyB);
    expect(b.reviewQueue?.hasPendingItems).toBe(true);
  });

  it('setup reports the latest decision of any kind, not only knowledge-base ones', async () => {
    expect((await getSetup(adminKeyB)).reviewQueue?.lastDecisionAt).toBeNull();

    await withClient(adminKeyB, async (c) => {
      const first = (await c.callTool({
        name: 'crm_create_contact',
        arguments: { name: 'Ola Nordmann', email: 'dup@example.com' },
      })) as { content: Array<{ text: string }> };
      const second = (await c.callTool({
        name: 'crm_create_contact',
        arguments: { name: 'Ola N.', email: 'dup@example.com' },
      })) as { content: Array<{ text: string }> };
      const firstId = (JSON.parse(first.content[0]!.text) as { id: string }).id;
      const secondId = (JSON.parse(second.content[0]!.text) as { id: string }).id;
      const proposal = (await c.callTool({
        name: 'crm_propose_merge',
        arguments: {
          contactAId: firstId,
          contactBId: secondId,
          confidence: 'medium',
          evidence: {},
          recommendedKeeperId: firstId,
        },
      })) as { content: Array<{ text: string }> };
      const proposalId = (JSON.parse(proposal.content[0]!.text) as { id: string }).id;
      await c.callTool({
        name: 'crm_dismiss_merge_proposal',
        arguments: { id: proposalId, reason: 'different people' },
      });
    });

    const b = await getSetup(adminKeyB);
    expect(b.reviewQueue?.lastDecisionAt).not.toBeNull();
  });

  it('setup excludes curation candidates from the knowledge-base count', async () => {
    const a = await getSetup(adminKeyA);
    expect(a.knowledgeDocumentCount).toBe(0);
  });
});
