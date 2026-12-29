import 'reflect-metadata';
import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { NestFactory } from '@nestjs/core';
import type { INestApplication } from '@nestjs/common';
import type { AddressInfo } from 'node:net';
import { buildApiKey, hashSecret, keyPrefix } from '@getmunin/core';
import { createDb, runMigrations, schema } from '@getmunin/db';
import { sql } from 'drizzle-orm';
import { AppModule } from '../../app.module.ts';
import { PROVIDER_FAILURE_LIMIT, PROVIDER_TIMED_RETRIES } from './curator-jobs.service.ts';

const TEST_URL = process.env.TEST_DATABASE_URL;
const skipReason = TEST_URL
  ? null
  : 'Set TEST_DATABASE_URL to run curator-jobs integration tests.';

(skipReason ? describe.skip : describe)('curator_jobs queue', () => {
  let app: INestApplication;
  let baseUrl: string;
  let db: ReturnType<typeof createDb>;
  let orgId: string;
  let otherOrgId: string;
  let adminKey: string;
  let otherAdminKey: string;

  beforeAll(async () => {
    process.env.MUNIN_AUTH_SECRET ??= 'test-secret-do-not-use-in-prod';
    process.env.MUNIN_KEY_PEPPER ??= 'test-pepper';
    process.env.MUNIN_EMBEDDING_PROVIDER = 'stub';
    process.env.MUNIN_MAIL_PROVIDER = 'stub';
    process.env.MUNIN_WEBHOOK_WORKER_DISABLED = '1';

    await runMigrations(TEST_URL!);

    const appUrl = TEST_URL!.replace(/(postgres(?:ql)?:\/\/)[^:@]+:[^@]+@/, '$1munin_app:munin_app@');
    process.env.DATABASE_URL = appUrl;

    db = createDb(TEST_URL!, { serviceRole: true });
    await db.execute(sql`SELECT set_config('app.bypass_rls', 'on', false)`);

    const [org] = await db
      .insert(schema.orgs)
      .values({ name: 'Curator Q Org' })
      .returning();
    orgId = org!.id;

    const [otherOrg] = await db
      .insert(schema.orgs)
      .values({ name: 'Curator Q Other Org' })
      .returning();
    otherOrgId = otherOrg!.id;

    adminKey = buildApiKey('admin');
    await db.insert(schema.apiKeys).values({
      orgId,
      type: 'admin',
      name: 'cjq-admin',
      keyHash: hashSecret(adminKey),
      keyPrefix: keyPrefix(adminKey),
      scopes: ['*'],
    });

    otherAdminKey = buildApiKey('admin');
    await db.insert(schema.apiKeys).values({
      orgId: otherOrgId,
      type: 'admin',
      name: 'cjq-other-admin',
      keyHash: hashSecret(otherAdminKey),
      keyPrefix: keyPrefix(otherAdminKey),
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
    await app?.close();
    if (db) {
      await db.execute(sql`SELECT set_config('app.bypass_rls', 'on', false)`);
      await db.delete(schema.orgs).where(sql`id IN (${orgId}, ${otherOrgId})`);
    }
  });

  beforeEach(async () => {
    await db.execute(sql`DELETE FROM curator_jobs`);
  });

  async function call(
    path: string,
    init: { method?: string; body?: unknown; key?: string } = {},
  ): Promise<{ status: number; body: unknown }> {
    const res = await fetch(`${baseUrl}${path}`, {
      method: init.method ?? 'GET',
      headers: {
        authorization: `Bearer ${init.key ?? adminKey}`,
        'content-type': 'application/json',
      },
      body: init.body ? JSON.stringify(init.body) : undefined,
    });
    const text = await res.text();
    let body: unknown = null;
    try {
      body = text ? JSON.parse(text) : null;
    } catch {
      body = text;
    }
    return { status: res.status, body };
  }

  it('enqueues a job, claims it, and acks it', async () => {
    const enq = await call('/v1/curator/jobs', {
      method: 'POST',
      body: {
        jobUri: 'skill://kb/review-content',
        userPrompt: 'Run a KB curation pass for ccv_x',
        sourceEventType: 'conversation.handover_resolved',
        sourceEventPayload: { conversationId: 'ccv_x', messageId: 'cvm_x', authorType: 'user' },
        dedupeKey: 'kb-curation:msg:cvm_x',
      },
    });
    expect(enq.status).toBe(201);
    const enqBody = enq.body as { job: { id: string; status: string }; alreadyPending: boolean };
    expect(enqBody.alreadyPending).toBe(false);
    expect(enqBody.job.status).toBe('pending');

    const claim = await call('/v1/curator/jobs/claim', {
      method: 'POST',
      body: { holder: 'sidecar-test', limit: 5, leaseSeconds: 60 },
    });
    expect(claim.status).toBe(200);
    const claimBody = claim.body as { items: Array<{ id: string; attempts: number; leaseHolder: string | null }> };
    expect(claimBody.items).toHaveLength(1);
    expect(claimBody.items[0]?.id).toBe(enqBody.job.id);
    expect(claimBody.items[0]?.attempts).toBe(1);
    expect(claimBody.items[0]?.leaseHolder).toBe('sidecar-test');

    const ack = await call(`/v1/curator/jobs/${enqBody.job.id}/acknowledge`, {
      method: 'POST',
      body: { replyText: 'done', toolCalls: 3, totalTokens: 200 },
    });
    expect(ack.status).toBe(200);
    const ackBody = ack.body as { status: string; lastReplyText: string; lastToolCalls: number };
    expect(ackBody.status).toBe('done');
    expect(ackBody.lastReplyText).toBe('done');
    expect(ackBody.lastToolCalls).toBe(3);

    const reclaim = await call('/v1/curator/jobs/claim', {
      method: 'POST',
      body: { holder: 'sidecar-test' },
    });
    const reclaimBody = reclaim.body as { items: unknown[] };
    expect(reclaimBody.items).toHaveLength(0);
  });

  it('claims higher-priority jobs ahead of older lower-priority ones', async () => {
    const background = await call('/v1/curator/jobs', {
      method: 'POST',
      body: { jobUri: 'skill://kb/review-content', userPrompt: 'old background sweep' },
    });
    const backgroundJob = (background.body as { job: { id: string; priority: number } }).job;
    expect(backgroundJob.priority).toBe(0);

    await db
      .update(schema.curatorJobs)
      .set({ nextAttemptAt: new Date(Date.now() - 60_000) })
      .where(sql`id = ${backgroundJob.id}`);

    const interactive = await call('/v1/curator/jobs', {
      method: 'POST',
      body: {
        jobUri: 'skill://kb/review-content',
        userPrompt: 'interactive onboarding work',
        priority: 100,
      },
    });
    const interactiveJob = (interactive.body as { job: { id: string; priority: number } }).job;
    expect(interactiveJob.priority).toBe(100);

    const claim = await call('/v1/curator/jobs/claim', {
      method: 'POST',
      body: { holder: 'sidecar-test', limit: 1, leaseSeconds: 60 },
    });
    const items = (claim.body as { items: Array<{ id: string; priority: number }> }).items;
    expect(items).toHaveLength(1);
    expect(items[0]?.id).toBe(interactiveJob.id);
    expect(items[0]?.priority).toBe(100);
  });

  it('round-trips web-import progress through the progress endpoint and DTO', async () => {
    const enq = await call('/v1/curator/jobs', {
      method: 'POST',
      body: { jobUri: 'task://web/scrape-website', userPrompt: 'https://example.com/' },
    });
    expect(enq.status).toBe(201);
    const jobId = (enq.body as { job: { id: string } }).job.id;

    const before = await call(`/v1/curator/jobs/${jobId}`);
    expect((before.body as { progress: unknown }).progress).toBeNull();

    const progress = { total: 12, done: 5, recentPaths: ['/pricing', '/docs/mcp'] };
    const update = await call(`/v1/curator/jobs/${jobId}/progress`, {
      method: 'POST',
      body: { progress },
    });
    expect(update.status).toBe(204);

    const after = await call(`/v1/curator/jobs/${jobId}`);
    expect((after.body as { progress: unknown }).progress).toEqual(progress);
    expect((after.body as { status: string }).status).toBe('pending');

    const bad = await call(`/v1/curator/jobs/${jobId}/progress`, {
      method: 'POST',
      body: { progress: { total: -1, done: 0, recentPaths: [] } },
    });
    expect(bad.status).toBe(400);
  });

  it('returns existing job when same dedupeKey is enqueued twice', async () => {
    const first = await call('/v1/curator/jobs', {
      method: 'POST',
      body: {
        jobUri: 'skill://kb/review-content',
        userPrompt: 'pass A',
        dedupeKey: 'kb-curation:msg:cvm_dup',
      },
    });
    const firstBody = first.body as { job: { id: string }; alreadyPending: boolean };
    expect(firstBody.alreadyPending).toBe(false);

    const second = await call('/v1/curator/jobs', {
      method: 'POST',
      body: {
        jobUri: 'skill://kb/review-content',
        userPrompt: 'pass B (should be ignored)',
        dedupeKey: 'kb-curation:msg:cvm_dup',
      },
    });
    const secondBody = second.body as { job: { id: string; userPrompt: string }; alreadyPending: boolean };
    expect(secondBody.alreadyPending).toBe(true);
    expect(secondBody.job.id).toBe(firstBody.job.id);
    expect(secondBody.job.userPrompt).toBe('pass A');
  });

  it('fail with retryable=true bumps next_attempt_at and stays pending', async () => {
    const enq = await call('/v1/curator/jobs', {
      method: 'POST',
      body: { jobUri: 'skill://kb/review-content', userPrompt: 'will fail' },
    });
    const job = (enq.body as { job: { id: string } }).job;

    await call('/v1/curator/jobs/claim', {
      method: 'POST',
      body: { holder: 'sidecar-test' },
    });

    const fail = await call(`/v1/curator/jobs/${job.id}/fail`, {
      method: 'POST',
      body: { error: 'transient network error', retryable: true },
    });
    const failBody = fail.body as { status: string; nextAttemptAt: string; lastError: string; attempts: number };
    expect(failBody.status).toBe('pending');
    expect(failBody.lastError).toBe('transient network error');
    expect(failBody.attempts).toBe(1);
    expect(new Date(failBody.nextAttemptAt).getTime()).toBeGreaterThan(Date.now() + 10_000);
  });

  it('adds up the tokens of failed attempts and the successful one', async () => {
    const enq = await call('/v1/curator/jobs', {
      method: 'POST',
      body: { jobUri: 'skill://kb/review-content', userPrompt: 'fails then succeeds' },
    });
    const job = (enq.body as { job: { id: string } }).job;

    await call('/v1/curator/jobs/claim', { method: 'POST', body: { holder: 'sidecar-test' } });
    await call(`/v1/curator/jobs/${job.id}/fail`, {
      method: 'POST',
      body: { error: 'agent_error: socket hang up', retryable: true, totalTokens: 700 },
    });
    await call(`/v1/curator/jobs/${job.id}/fail`, {
      method: 'POST',
      body: { error: 'agent_error: socket hang up', retryable: true },
    });
    await call(`/v1/curator/jobs/${job.id}/acknowledge`, {
      method: 'POST',
      body: { replyText: 'ok', totalTokens: 300 },
    });

    const [row] = await db
      .select({ spent: schema.curatorJobs.spentTokens, last: schema.curatorJobs.lastTotalTokens })
      .from(schema.curatorJobs)
      .where(sql`id = ${job.id}`);
    expect(row).toEqual({ spent: 1_000, last: 300 });
  });

  it('fail with retryable=false marks the job failed (not retried)', async () => {
    const enq = await call('/v1/curator/jobs', {
      method: 'POST',
      body: { jobUri: 'skill://kb/review-content', userPrompt: 'permanent fail' },
    });
    const job = (enq.body as { job: { id: string } }).job;

    await call('/v1/curator/jobs/claim', {
      method: 'POST',
      body: { holder: 'sidecar-test' },
    });

    const fail = await call(`/v1/curator/jobs/${job.id}/fail`, {
      method: 'POST',
      body: { error: 'skill missing', retryable: false },
    });
    expect((fail.body as { status: string }).status).toBe('failed');

    const reclaim = await call('/v1/curator/jobs/claim', {
      method: 'POST',
      body: { holder: 'sidecar-test' },
    });
    expect((reclaim.body as { items: unknown[] }).items).toHaveLength(0);
  });

  it('retryable fail beyond maxAttempts marks the job dead', async () => {
    const enq = await call('/v1/curator/jobs', {
      method: 'POST',
      body: { jobUri: 'skill://kb/review-content', userPrompt: 'eventual dead', maxAttempts: 2 },
    });
    const job = (enq.body as { job: { id: string } }).job;

    await db
      .update(schema.curatorJobs)
      .set({ attempts: 2, leaseExpiresAt: null, leaseHolder: null })
      .where(sql`id = ${job.id}`);

    const fail = await call(`/v1/curator/jobs/${job.id}/fail`, {
      method: 'POST',
      body: { error: 'still broken', retryable: true },
    });
    expect((fail.body as { status: string }).status).toBe('dead');
  });

  it('parks a provider failure without spending an attempt', async () => {
    const enq = await call('/v1/curator/jobs', {
      method: 'POST',
      body: { jobUri: 'skill://kb/review-content', userPrompt: 'provider mismatch' },
    });
    const job = (enq.body as { job: { id: string } }).job;

    await call('/v1/curator/jobs/claim', {
      method: 'POST',
      body: { holder: 'sidecar-test' },
    });

    const fail = await call(`/v1/curator/jobs/${job.id}/fail`, {
      method: 'POST',
      body: {
        error: 'provider returned 404: model gpt-oss-120b',
        retryable: true,
        code: 'provider_model_not_found',
      },
    });
    const failBody = fail.body as { status: string; attempts: number };
    expect(failBody.status).toBe('failed_retryable');
    expect(failBody.attempts).toBe(0);
  });

  async function failWithOutage(jobId: string) {
    const res = await call(`/v1/curator/jobs/${jobId}/fail`, {
      method: 'POST',
      body: {
        error: 'provider returned 504: stream timeout',
        retryable: true,
        code: 'provider_unavailable',
      },
    });
    return res.body as { status: string; attempts: number; nextAttemptAt: string };
  }

  it('retries a provider outage on a timer without spending an attempt', async () => {
    const enq = await call('/v1/curator/jobs', {
      method: 'POST',
      body: { jobUri: 'skill://kb/review-content', userPrompt: 'outage' },
    });
    const job = (enq.body as { job: { id: string } }).job;
    await call('/v1/curator/jobs/claim', { method: 'POST', body: { holder: 'sidecar-test' } });

    const failed = await failWithOutage(job.id);
    expect(failed.status).toBe('pending');
    expect(failed.attempts).toBe(0);
    const delay = new Date(failed.nextAttemptAt).getTime() - Date.now();
    expect(delay).toBeGreaterThan(110_000);
    expect(delay).toBeLessThanOrEqual(240_000);
  });

  it('parks a job after its timed outage retries and drops it at the failure limit', async () => {
    const enq = await call('/v1/curator/jobs', {
      method: 'POST',
      body: { jobUri: 'skill://kb/review-content', userPrompt: 'always times out' },
    });
    const job = (enq.body as { job: { id: string } }).job;

    const statuses: string[] = [];
    for (let i = 0; i < PROVIDER_FAILURE_LIMIT; i++) {
      statuses.push((await failWithOutage(job.id)).status);
    }
    expect(statuses.slice(0, PROVIDER_TIMED_RETRIES)).toEqual(
      Array<string>(PROVIDER_TIMED_RETRIES).fill('pending'),
    );
    expect(statuses.slice(PROVIDER_TIMED_RETRIES, -1).every((s) => s === 'failed_retryable')).toBe(true);
    expect(statuses.at(-1)).toBe('dead');
  });

  it('still lets a job die once its own attempts are exhausted', async () => {
    const enq = await call('/v1/curator/jobs', {
      method: 'POST',
      body: {
        jobUri: 'skill://kb/review-content',
        userPrompt: 'provider then genuine failure',
        maxAttempts: 2,
      },
    });
    const job = (enq.body as { job: { id: string } }).job;

    await db
      .update(schema.curatorJobs)
      .set({ attempts: 2, leaseExpiresAt: null, leaseHolder: null })
      .where(sql`id = ${job.id}`);

    const parked = await call(`/v1/curator/jobs/${job.id}/fail`, {
      method: 'POST',
      body: { error: 'provider auth failing', retryable: true, code: 'provider_auth' },
    });
    expect((parked.body as { attempts: number }).attempts).toBe(1);

    const dead = await call(`/v1/curator/jobs/${job.id}/fail`, {
      method: 'POST',
      body: { error: 'still broken', retryable: true },
    });
    expect((dead.body as { status: string }).status).toBe('pending');

    await db
      .update(schema.curatorJobs)
      .set({ attempts: 2 })
      .where(sql`id = ${job.id}`);
    const finalFail = await call(`/v1/curator/jobs/${job.id}/fail`, {
      method: 'POST',
      body: { error: 'still broken', retryable: true },
    });
    expect((finalFail.body as { status: string }).status).toBe('dead');
  });

  it('isolates jobs across orgs (RLS)', async () => {
    await call('/v1/curator/jobs', {
      method: 'POST',
      body: { jobUri: 'skill://kb/review-content', userPrompt: 'org A job' },
    });

    const otherList = await call('/v1/curator/jobs', { key: otherAdminKey });
    expect((otherList.body as { items: unknown[] }).items).toHaveLength(0);

    const otherClaim = await call('/v1/curator/jobs/claim', {
      method: 'POST',
      key: otherAdminKey,
      body: { holder: 'sidecar-other' },
    });
    expect((otherClaim.body as { items: unknown[] }).items).toHaveLength(0);
  });

  it('rejects unknown skill:// URIs', async () => {
    const res = await call('/v1/curator/jobs', {
      method: 'POST',
      body: { jobUri: 'skill://kb/not-a-real-skill', userPrompt: 'x' },
    });
    expect(res.status).toBe(400);
  });

  it('rejects unknown task:// URIs', async () => {
    const res = await call('/v1/curator/jobs', {
      method: 'POST',
      body: { jobUri: 'task://web/run-arbitrary-code', userPrompt: 'x' },
    });
    expect(res.status).toBe(400);
  });

  it('rejects web-scrape jobs targeting the cloud metadata IP', async () => {
    const res = await call('/v1/curator/jobs', {
      method: 'POST',
      body: { jobUri: 'task://web/scrape-website', userPrompt: 'http://169.254.169.254/' },
    });
    expect(res.status).toBe(400);
    expect(JSON.stringify(res.body)).toMatch(/private|reserved|169\.254/);
  });

  it('rejects web-scrape jobs targeting localhost', async () => {
    const res = await call('/v1/curator/jobs', {
      method: 'POST',
      body: { jobUri: 'task://web/scrape-website', userPrompt: 'http://localhost:6379' },
    });
    expect(res.status).toBe(400);
  });

  it('rejects web-scrape jobs with an unsupported scheme', async () => {
    const res = await call('/v1/curator/jobs', {
      method: 'POST',
      body: { jobUri: 'task://web/scrape-website', userPrompt: 'ftp://example.com' },
    });
    expect(res.status).toBe(400);
  });
});
