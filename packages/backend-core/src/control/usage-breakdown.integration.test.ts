import 'reflect-metadata';
import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { NestFactory } from '@nestjs/core';
import type { INestApplication } from '@nestjs/common';
import type { AddressInfo } from 'node:net';
import { randomUUID } from 'node:crypto';
import { buildApiKey, hashSecret, keyPrefix } from '@getmunin/core';
import { createDb, runMigrations, schema } from '@getmunin/db';
import { sql } from 'drizzle-orm';
import { AppModule } from '../app.module.ts';
import type {
  AiTokensBreakdownDto,
  CallsBreakdownDto,
  LatencyBreakdownDto,
} from './usage-breakdown.service.ts';

const TEST_URL = process.env.TEST_DATABASE_URL;
const skipReason = TEST_URL
  ? null
  : 'Set TEST_DATABASE_URL to a Postgres URL to run usage breakdown integration tests.';

function dayKey(offset: number): string {
  const d = new Date();
  d.setUTCHours(0, 0, 0, 0);
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString().slice(0, 10);
}

function at(offset: number, hour = 12): Date {
  return new Date(`${dayKey(offset)}T${String(hour).padStart(2, '0')}:00:00.000Z`);
}

(skipReason ? describe.skip : describe)('Usage breakdown endpoints', () => {
  let app: INestApplication;
  let baseUrl: string;
  let db: ReturnType<typeof createDb>;
  let orgId: string;
  let otherOrgId: string;
  let adminKey: string;
  let olaId: string;
  const clientId = `client_${randomUUID().slice(0, 8)}`;

  beforeAll(async () => {
    process.env.MUNIN_AUTH_SECRET ??= 'test-secret-do-not-use-in-prod-it-must-be-32-chars';
    process.env.MUNIN_KEY_PEPPER ??= 'test-pepper';
    process.env.MUNIN_EMBEDDING_PROVIDER = 'stub';
    process.env.MUNIN_MAIL_PROVIDER = 'stub';
    process.env.MUNIN_WEBHOOK_WORKER_DISABLED = '1';
    process.env.MUNIN_CMS_SCHEDULE_WORKER_DISABLED = '1';
    process.env.MUNIN_BUILTIN_AGENT = '0';

    await runMigrations(TEST_URL!);
    const appUrl = TEST_URL!.replace(/(postgres(?:ql)?:\/\/)[^:@]+:[^@]+@/, '$1munin_app:munin_app@');
    process.env.DATABASE_URL = appUrl;

    db = createDb(TEST_URL!, { serviceRole: true });
    await db.execute(sql`SELECT set_config('app.bypass_rls', 'on', false)`);

    const [org] = await db.insert(schema.orgs).values({ name: 'Breakdown Org' }).returning();
    orgId = org!.id;
    const [other] = await db.insert(schema.orgs).values({ name: 'Breakdown Other Org' }).returning();
    otherOrgId = other!.id;

    const [ola] = await db
      .insert(schema.users)
      .values({
        id: randomUUID().replace(/-/g, '').slice(0, 32),
        email: `ola-${randomUUID().slice(0, 8)}@test.example`,
        name: 'Ola Nordmann',
      })
      .returning();
    olaId = ola!.id;

    await db
      .insert(schema.oauthClient)
      .values({ clientId, name: 'Claude', redirectUris: ['https://claude.ai/cb'] });

    adminKey = buildApiKey('admin');
    await db.insert(schema.apiKeys).values({
      orgId,
      type: 'admin',
      name: 'Deploy key',
      keyHash: hashSecret(adminKey),
      keyPrefix: keyPrefix(adminKey),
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
      await db.delete(schema.orgs).where(sql`id in (${orgId}, ${otherOrgId})`);
      await db.delete(schema.users).where(sql`id = ${olaId}`);
      await db.delete(schema.oauthClient).where(sql`client_id = ${clientId}`);
      void db.$client.end();
    }
  });

  beforeEach(async () => {
    await db.delete(schema.auditLog).where(sql`org_id in (${orgId}, ${otherOrgId})`);
    await db.delete(schema.curatorJobs).where(sql`org_id in (${orgId}, ${otherOrgId})`);
    await db.delete(schema.rateLimitCounters).where(sql`org_id in (${orgId}, ${otherOrgId})`);
  });

  async function get<T>(path: string, status = 200): Promise<T> {
    const res = await fetch(`${baseUrl}${path}`, {
      headers: { authorization: `Bearer ${adminKey}` },
    });
    expect(res.status).toBe(status);
    return (await res.json()) as T;
  }

  async function counter(bucket: string, offset: number, count: number, org = orgId) {
    await db.insert(schema.rateLimitCounters).values({
      orgId: org,
      bucket,
      windowStart: at(offset, 0),
      count,
    });
  }

  async function job(
    jobUri: string,
    tokens: number,
    offset: number,
    org = orgId,
    status: 'done' | 'dead' = 'done',
  ) {
    const when = at(offset);
    await db.insert(schema.curatorJobs).values({
      orgId: org,
      jobUri,
      userPrompt: 'x',
      status,
      lastTotalTokens: status === 'done' ? tokens : null,
      spentTokens: tokens,
      createdAt: when,
      updatedAt: when,
    });
  }

  async function audit(row: Partial<typeof schema.auditLog.$inferInsert> & { offset?: number }) {
    const { offset = 0, ...rest } = row;
    await db.insert(schema.auditLog).values({
      orgId,
      actorType: 'admin_agent',
      result: 'ok',
      createdAt: at(offset),
      ...rest,
    });
  }

  describe('ai-tokens', () => {
    it('attributes jobs by URI family (failed runs included), agent replies to conversations, and the rest to unattributed', async () => {
      await counter('ai_tokens_day', 0, 10_000);
      await job('skill://kb/review-content', 3_000, 0);
      await job('skill://kb/review-content', 1_000, 0, orgId, 'dead');
      await job('skill://journeys/draft-step', 2_000, 0);
      await job('task://web/scrape-website', 1_500, 0);
      await audit({ method: 'runner:postAgentMessage', totalTokens: 1_200 });
      await audit({ method: 'POST /v1/conversations/conv_abc/messages', totalTokens: 300 });
      await audit({ method: 'runner:ackCuratorJob', totalTokens: 9_999 });
      await job('skill://kb/review-content', 50_000, 0, otherOrgId);

      const body = await get<AiTokensBreakdownDto>('/v1/usage/ai-tokens?period=7d');
      const today = body.range.days.indexOf(dayKey(0));
      const series = Object.fromEntries(body.daily.map((s) => [s.key, s.values[today]]));
      expect(series).toEqual({
        conversations: 1_500,
        background: 4_000,
        journeys: 2_000,
        import: 1_500,
        unattributed: 1_000,
      });
      expect(body.total).toBe(10_000);
      expect(body.rows.map((r) => [r.key, r.runs, r.tokens])).toEqual([
        ['job:skill://kb/review-content', 2, 4_000],
        ['job:skill://journeys/draft-step', 1, 2_000],
        ['job:task://web/scrape-website', 1, 1_500],
        ['conversation_replies', 2, 1_500],
        ['unattributed', null, 1_000],
      ]);
    });

    it('narrows the rows to one day while keeping the daily series and the previous period', async () => {
      await counter('ai_tokens_day', -9, 700);
      await counter('ai_tokens_day', -1, 2_000);
      await counter('ai_tokens_day', 0, 500);
      await job('skill://conv/set-topic-and-title', 2_000, -1);
      await job('skill://crm/clean-contact-data', 500, 0);

      const body = await get<AiTokensBreakdownDto>(
        `/v1/usage/ai-tokens?period=7d&day=${dayKey(-1)}`,
      );
      expect(body.range.day).toBe(dayKey(-1));
      expect(body.range.days).toHaveLength(7);
      expect(body.previousTotal).toBe(700);
      expect(body.total).toBe(2_500);
      expect(body.rows.map((r) => r.key)).toEqual(['job:skill://conv/set-topic-and-title']);
      const background = body.daily.find((s) => s.key === 'background')!;
      expect(background.values.slice(-2)).toEqual([2_000, 500]);
    });

    it('rejects a day outside the period and an unknown period', async () => {
      await get(`/v1/usage/ai-tokens?period=7d&day=${dayKey(-20)}`, 400);
      await get('/v1/usage/ai-tokens?day=yesterday', 400);
      await get('/v1/usage/ai-tokens?period=year', 400);
    });
  });

  describe('calls', () => {
    it('ranks tools including OAuth connector calls, normalises endpoint ids, and leaves dashboard traffic out of the API list', async () => {
      await counter('mcp_calls_day', 0, 3);
      await counter('api_calls_day', 0, 2);
      await audit({ actorType: 'user', actorId: olaId, clientId, tool: 'kb_search', method: 'POST /mcp' });
      await audit({ actorType: 'user', actorId: olaId, clientId, tool: 'kb_search', method: 'POST /mcp' });
      await audit({ tool: 'crm_get_contact', method: 'POST /mcp', result: 'error' });
      await audit({ method: 'GET /v1/conversations/conv_0123456789abcdefghijkl' });
      await audit({ method: 'GET /v1/conversations/conv_abcdefghijkl0123456789', result: 'error' });
      await audit({ actorType: 'user', actorId: olaId, method: 'GET /v1/usage/summary' });
      await audit({ method: 'runner:getConversation' });

      const body = await get<CallsBreakdownDto>('/v1/usage/calls?period=7d');
      expect(body.mcpTotal).toBe(3);
      expect(body.apiTotal).toBe(2);
      expect(body.tools.map((r) => [r.label, r.calls, r.errors])).toEqual([
        ['kb_search', 2, 0],
        ['crm_get_contact', 1, 1],
      ]);
      expect(body.endpoints.map((r) => [r.label, r.calls, r.errors])).toEqual([
        ['GET /v1/conversations/:id', 2, 1],
      ]);
      expect(body.agents.find((a) => a.label === 'Claude')).toMatchObject({ calls: 2 });
      expect(body.errorRate).toBeCloseTo(2 / 5);
    });
  });

  describe('latency', () => {
    it('reports percentiles per tool, slowest first, from successful timed calls only', async () => {
      for (const ms of [10, 20, 30, 40, 1_000]) {
        await audit({ tool: 'commerce_lookup_order', method: 'POST /mcp', durationMs: ms });
      }
      await audit({ tool: 'kb_search', method: 'POST /mcp', durationMs: 50 });
      await audit({ tool: 'kb_search', method: 'POST /mcp', durationMs: 9_000, result: 'error' });

      const body = await get<LatencyBreakdownDto>('/v1/usage/latency');
      expect(body.range.period).toBe('7d');
      expect(body.tools.map((r) => [r.label, r.calls, r.p50, r.max])).toEqual([
        ['commerce_lookup_order', 5, 30, 1_000],
        ['kb_search', 1, 50, 50],
      ]);
      expect(body.tools[0]!.p95).toBeGreaterThan(500);
      const p95 = body.daily.find((s) => s.key === 'p95')!;
      expect(p95.values.at(-1)).not.toBeNull();
      expect(p95.values[0]).toBeNull();
    });
  });
});
