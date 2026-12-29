import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { schema, type Db } from '@getmunin/db';
import { and, eq, isNull, lte, or, sql } from 'drizzle-orm';
import {
  redactQueryParams,
  assertPublicHost,
  getCurrentContext,
  SsrfBlockedError,
  WebhookDispatcher,
} from '@getmunin/core';
import { isTransientProviderCode } from '@getmunin/agent-runtime';
import {
  KNOWN_SKILL_URIS,
  KNOWN_TASK_URIS,
  priorityFor,
  WEB_SCRAPE_SITE_TASK_URI,
  type WebImportProgress,
} from '@getmunin/types';

export const CURATOR_JOB_STATUSES = [
  'pending',
  'done',
  'failed',
  'dead',
  'failed_retryable',
] as const;
export type CuratorJobStatus = (typeof CURATOR_JOB_STATUSES)[number];

const BACKOFF_BASE_MS = 30_000;
const PROVIDER_RETRY_BASE_MS = 2 * 60_000;
const PROVIDER_RETRY_MAX_MS = 30 * 60_000;
export const PROVIDER_TIMED_RETRIES = 8;
export const PROVIDER_FAILURE_LIMIT = 12;

export function providerRetryDelayMs(
  providerFailures: number,
  random: () => number = Math.random,
): number {
  const base = Math.min(
    PROVIDER_RETRY_BASE_MS * 2 ** Math.max(0, providerFailures - 1),
    PROVIDER_RETRY_MAX_MS,
  );
  return Math.round(base * (1 + random()));
}

function providerFailureStatus(transient: boolean, providerFailures: number): CuratorJobStatus {
  if (!transient) return 'failed_retryable';
  if (providerFailures >= PROVIDER_FAILURE_LIMIT) return 'dead';
  return providerFailures <= PROVIDER_TIMED_RETRIES ? 'pending' : 'failed_retryable';
}

export function jitteredBackoffMs(attempts: number, random: () => number = Math.random): number {
  const base = BACKOFF_BASE_MS * Math.pow(2, Math.max(0, attempts - 1));
  return Math.round(base * (1 + random()));
}

export interface CuratorJobDto {
  id: string;
  orgId: string;
  jobUri: string;
  userPrompt: string;
  sourceEventType: string | null;
  sourceEventPayload: unknown;
  dedupeKey: string | null;
  status: CuratorJobStatus;
  priority: number;
  attempts: number;
  maxAttempts: number;
  nextAttemptAt: string;
  leaseExpiresAt: string | null;
  leaseHolder: string | null;
  lastError: string | null;
  lastErrorCode: string | null;
  failedStep: string | null;
  lastReplyText: string | null;
  lastToolCalls: number | null;
  lastTotalTokens: number | null;
  progress: WebImportProgress | null;
  createdAt: string;
  updatedAt: string;
  doneAt: string | null;
  assistantName: string | null;
}

export interface EnqueueInput {
  jobUri: string;
  userPrompt: string;
  sourceEventType?: string;
  sourceEventPayload?: unknown;
  dedupeKey?: string;
  maxAttempts?: number;
  delaySeconds?: number;
  priority?: number;
}

export interface EnqueueResult {
  job: CuratorJobDto;
  alreadyPending: boolean;
}

export interface ClaimInput {
  limit?: number;
  leaseSeconds?: number;
  holder: string;
}

export interface AckInput {
  id: string;
  replyText?: string;
  toolCalls?: number;
  totalTokens?: number;
}

export interface FailInput {
  id: string;
  error: string;
  retryable?: boolean;
  code?: string;
  failedStep?: string;
  totalTokens?: number;
}

@Injectable()
export class CuratorJobsService {
  constructor(
    @Inject(WebhookDispatcher) private readonly webhooks: WebhookDispatcher,
  ) {}

  async enqueue(input: EnqueueInput): Promise<EnqueueResult> {
    if (input.jobUri.startsWith('skill://')) {
      if (!KNOWN_SKILL_URIS.has(input.jobUri)) {
        throw new BadRequestException(`unknown jobUri ${input.jobUri}`);
      }
    } else if (input.jobUri.startsWith('task://')) {
      if (!KNOWN_TASK_URIS.has(input.jobUri)) {
        throw new BadRequestException(`unknown jobUri ${input.jobUri}`);
      }
    } else {
      throw new BadRequestException('jobUri must start with skill:// or task://');
    }
    if (!input.userPrompt.trim()) {
      throw new BadRequestException('userPrompt is required');
    }
    if (input.jobUri === WEB_SCRAPE_SITE_TASK_URI) {
      await assertWebScrapeUrlIsPublic(input.userPrompt);
    }
    const ctx = getCurrentContext();
    if (!ctx.actor?.orgId) throw new BadRequestException('actor org required to enqueue');

    const nextAt = new Date(Date.now() + (input.delaySeconds ?? 0) * 1000);
    let row: Row | null = null;
    try {
      row = await (ctx.db as Db).transaction(async (sp) => {
        const inserted = await sp
          .insert(schema.curatorJobs)
          .values({
            orgId: ctx.actor!.orgId,
            jobUri: input.jobUri,
            userPrompt: input.userPrompt,
            sourceEventType: input.sourceEventType ?? null,
            sourceEventPayload: input.sourceEventPayload ?? null,
            dedupeKey: input.dedupeKey ?? null,
            status: 'pending',
            priority: input.priority ?? priorityFor(input.jobUri),
            attempts: 0,
            maxAttempts: input.maxAttempts ?? 5,
            nextAttemptAt: nextAt,
          })
          .returning();
        const first = inserted[0];
        if (!first) throw new Error('curator_jobs insert returned no row');
        return first;
      });
    } catch (err) {
      if (!(input.dedupeKey && isUniqueViolation(err, 'curator_jobs_dedupe_uq'))) {
        throw err;
      }
    }
    if (!row) {
      const [existing] = await ctx.db
        .select()
        .from(schema.curatorJobs)
        .where(
          and(
            eq(schema.curatorJobs.orgId, ctx.actor.orgId),
            eq(schema.curatorJobs.dedupeKey, input.dedupeKey!),
            eq(schema.curatorJobs.status, 'pending'),
          ),
        )
        .limit(1);
      if (!existing) throw new Error('curator_jobs dedup race but no existing row');
      return { job: toDto(existing), alreadyPending: true };
    }
    await this.webhooks.emit({
      type: 'curator_job.pending',
      payload: {
        jobId: row.id,
        jobUri: row.jobUri,
        dedupeKey: row.dedupeKey,
        nextAttemptAt: toIso(row.nextAttemptAt),
      },
    });
    return { job: toDto(row), alreadyPending: false };
  }

  async claim(input: ClaimInput): Promise<CuratorJobDto[]> {
    const ctx = getCurrentContext();
    if (!ctx.actor?.orgId) throw new BadRequestException('actor org required to claim');
    const limit = Math.max(1, Math.min(input.limit ?? 1, 25));
    const leaseSeconds = Math.max(30, Math.min(input.leaseSeconds ?? 600, 3600));
    const nowIso = new Date().toISOString();
    const leaseUntilIso = new Date(Date.now() + leaseSeconds * 1000).toISOString();

    const rows = await ctx.db.execute<Record<string, unknown>>(sql`
      WITH due AS (
        SELECT id FROM curator_jobs
        WHERE org_id = ${ctx.actor.orgId}
          AND status = 'pending'
          AND next_attempt_at <= ${nowIso}::timestamptz
          AND (lease_expires_at IS NULL OR lease_expires_at < ${nowIso}::timestamptz)
        ORDER BY priority DESC, next_attempt_at ASC
        LIMIT ${limit}
        FOR UPDATE SKIP LOCKED
      )
      UPDATE curator_jobs
      SET lease_expires_at = ${leaseUntilIso}::timestamptz,
          lease_holder = ${input.holder},
          attempts = attempts + 1,
          updated_at = now()
      WHERE id IN (SELECT id FROM due)
      RETURNING *;
    `);
    const list = Array.isArray(rows) ? rows : (rows as { rows?: unknown[] }).rows ?? [];
    const claimed = (list as Record<string, unknown>[]).map(rowFromSql);
    if (claimed.length === 0) return [];
    const [assistant] = await ctx.db
      .select({ name: schema.assistants.name })
      .from(schema.assistants)
      .where(eq(schema.assistants.orgId, ctx.actor.orgId))
      .limit(1);
    const assistantName = assistant?.name ?? null;
    return claimed.map((row) => toDto(row, assistantName));
  }

  async ack(input: AckInput): Promise<CuratorJobDto> {
    const ctx = getCurrentContext();
    const [row] = await ctx.db
      .update(schema.curatorJobs)
      .set({
        status: 'done',
        leaseExpiresAt: null,
        leaseHolder: null,
        lastError: null,
        lastReplyText: input.replyText ?? null,
        lastToolCalls: input.toolCalls ?? null,
        lastTotalTokens: input.totalTokens ?? null,
        spentTokens: sql`${schema.curatorJobs.spentTokens} + ${input.totalTokens ?? 0}`,
        doneAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(schema.curatorJobs.id, input.id))
      .returning();
    if (!row) throw new NotFoundException(`curator_job ${input.id} not found`);
    return toDto(row);
  }

  async fail(input: FailInput): Promise<CuratorJobDto> {
    const ctx = getCurrentContext();
    const [current] = await ctx.db
      .select()
      .from(schema.curatorJobs)
      .where(eq(schema.curatorJobs.id, input.id))
      .limit(1);
    if (!current) throw new NotFoundException(`curator_job ${input.id} not found`);

    const retryable = input.retryable !== false;
    const reachedMax = current.attempts >= current.maxAttempts;
    const providerError = typeof input.code === 'string' && input.code.startsWith('provider_');
    const transient = providerError && isTransientProviderCode(input.code ?? '');
    const providerFailures = current.providerFailures + (transient ? 1 : 0);
    const status: CuratorJobStatus = !retryable
      ? 'failed'
      : providerError
        ? providerFailureStatus(transient, providerFailures)
        : reachedMax
          ? 'dead'
          : 'pending';
    const backoffMs = transient
      ? providerRetryDelayMs(providerFailures)
      : jitteredBackoffMs(current.attempts);
    const nextAt = status === 'pending' ? new Date(Date.now() + backoffMs) : current.nextAttemptAt;
    const attempts =
      retryable && providerError ? Math.max(0, current.attempts - 1) : current.attempts;

    const [row] = await ctx.db
      .update(schema.curatorJobs)
      .set({
        status,
        attempts,
        providerFailures,
        nextAttemptAt: nextAt,
        leaseExpiresAt: null,
        leaseHolder: null,
        lastError: redactQueryParams(input.error).slice(0, 4000),
        lastErrorCode: input.code ?? null,
        failedStep: input.failedStep ?? null,
        spentTokens: sql`${schema.curatorJobs.spentTokens} + ${input.totalTokens ?? 0}`,
        updatedAt: new Date(),
      })
      .where(eq(schema.curatorJobs.id, input.id))
      .returning();
    if (!row) throw new NotFoundException(`curator_job ${input.id} not found`);
    if (row.status === 'pending') {
      await this.webhooks.emit({
        type: 'curator_job.pending',
        payload: {
          jobId: row.id,
          jobUri: row.jobUri,
          dedupeKey: row.dedupeKey,
          nextAttemptAt: toIso(row.nextAttemptAt),
        },
      });
    }
    return toDto(row);
  }

  async releaseStaleLeases(): Promise<number> {
    const ctx = getCurrentContext();
    const now = new Date();
    const result = await ctx.db
      .update(schema.curatorJobs)
      .set({ leaseExpiresAt: null, leaseHolder: null, updatedAt: new Date() })
      .where(
        and(
          eq(schema.curatorJobs.status, 'pending'),
          or(
            isNull(schema.curatorJobs.leaseExpiresAt),
            lte(schema.curatorJobs.leaseExpiresAt, now),
          ),
        ),
      )
      .returning({ id: schema.curatorJobs.id });
    return result.length;
  }

  async updateProgress(input: { id: string; progress: WebImportProgress }): Promise<void> {
    const ctx = getCurrentContext();
    await ctx.db
      .update(schema.curatorJobs)
      .set({ progress: input.progress, updatedAt: new Date() })
      .where(eq(schema.curatorJobs.id, input.id));
  }

  async get(id: string): Promise<CuratorJobDto> {
    const ctx = getCurrentContext();
    const [row] = await ctx.db
      .select()
      .from(schema.curatorJobs)
      .where(eq(schema.curatorJobs.id, id))
      .limit(1);
    if (!row) throw new NotFoundException(`curator_job ${id} not found`);
    return toDto(row);
  }

  async list(input: { status?: CuratorJobStatus; limit?: number }): Promise<CuratorJobDto[]> {
    const ctx = getCurrentContext();
    const limit = Math.max(1, Math.min(input.limit ?? 50, 200));
    const where = input.status ? eq(schema.curatorJobs.status, input.status) : undefined;
    const rows = await ctx.db
      .select()
      .from(schema.curatorJobs)
      .where(where)
      .orderBy(schema.curatorJobs.createdAt)
      .limit(limit);
    return rows.map((row) => toDto(row));
  }
}

type Row = typeof schema.curatorJobs.$inferSelect;

function toDto(row: Row, assistantName: string | null = null): CuratorJobDto {
  return {
    id: row.id,
    orgId: row.orgId,
    jobUri: row.jobUri,
    userPrompt: row.userPrompt,
    sourceEventType: row.sourceEventType,
    sourceEventPayload: row.sourceEventPayload ?? null,
    dedupeKey: row.dedupeKey,
    status: row.status as CuratorJobStatus,
    priority: row.priority,
    attempts: row.attempts,
    maxAttempts: row.maxAttempts,
    nextAttemptAt: toIso(row.nextAttemptAt),
    leaseExpiresAt: row.leaseExpiresAt ? toIso(row.leaseExpiresAt) : null,
    leaseHolder: row.leaseHolder,
    lastError: row.lastError,
    lastErrorCode: row.lastErrorCode,
    failedStep: row.failedStep,
    lastReplyText: row.lastReplyText,
    lastToolCalls: row.lastToolCalls,
    lastTotalTokens: row.lastTotalTokens,
    progress: row.progress ?? null,
    createdAt: toIso(row.createdAt),
    updatedAt: toIso(row.updatedAt),
    doneAt: row.doneAt ? toIso(row.doneAt) : null,
    assistantName,
  };
}

function toIso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

async function assertWebScrapeUrlIsPublic(rawPrompt: string): Promise<void> {
  const trimmed = rawPrompt.trim();
  const candidate = trimmed.includes('://') ? trimmed : `https://${trimmed}`;
  let url: URL;
  try {
    url = new URL(candidate);
  } catch {
    throw new BadRequestException(`web scrape jobUri requires a valid URL: got "${rawPrompt}"`);
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new BadRequestException(`web scrape URL must be http(s): got ${url.protocol}`);
  }
  try {
    await assertPublicHost(url.hostname);
  } catch (err) {
    if (err instanceof SsrfBlockedError) throw new BadRequestException(err.message);
    throw err;
  }
}

function isUniqueViolation(err: unknown, constraint: string): boolean {
  if (!err || typeof err !== 'object') return false;
  const cause = (err as { cause?: unknown }).cause;
  const target = (cause && typeof cause === 'object' ? cause : err) as {
    code?: string;
    constraint_name?: string;
  };
  return target.code === '23505' && target.constraint_name === constraint;
}

function rowFromSql(raw: Record<string, unknown>): Row {
  return {
    id: raw.id as string,
    orgId: raw.org_id as string,
    jobUri: raw.job_uri as string,
    userPrompt: raw.user_prompt as string,
    sourceEventType: (raw.source_event_type as string | null) ?? null,
    sourceEventPayload: raw.source_event_payload ?? null,
    dedupeKey: (raw.dedupe_key as string | null) ?? null,
    status: raw.status as string,
    priority: Number(raw.priority),
    attempts: Number(raw.attempts),
    maxAttempts: Number(raw.max_attempts),
    providerFailures: Number(raw.provider_failures ?? 0),
    nextAttemptAt: raw.next_attempt_at as Date,
    leaseExpiresAt: (raw.lease_expires_at as Date | null) ?? null,
    leaseHolder: (raw.lease_holder as string | null) ?? null,
    lastError: (raw.last_error as string | null) ?? null,
    lastErrorCode: (raw.last_error_code as string | null) ?? null,
    failedStep: (raw.failed_step as string | null) ?? null,
    lastReplyText: (raw.last_reply_text as string | null) ?? null,
    lastToolCalls: raw.last_tool_calls != null ? Number(raw.last_tool_calls) : null,
    lastTotalTokens: raw.last_total_tokens != null ? Number(raw.last_total_tokens) : null,
    spentTokens: Number(raw.spent_tokens ?? 0),
    progress: (raw.progress as WebImportProgress | null) ?? null,
    createdAt: raw.created_at as Date,
    updatedAt: raw.updated_at as Date,
    doneAt: (raw.done_at as Date | null) ?? null,
  };
}
