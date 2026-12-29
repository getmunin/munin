import { Inject, Injectable, Logger } from '@nestjs/common';
import { getCurrentContext } from '@getmunin/core';
import { sql } from 'drizzle-orm';
import {
  isTransientProviderCode,
  type GenerateBlockNotice,
  type ProviderErrorCode,
} from '@getmunin/agent-runtime';
import { AGENT_CONFIG_REPOSITORY, ALERT_RECORDER } from './injection-tokens.ts';
import type { AgentConfigRepository } from './config.repository.ts';
import type { AlertRecorder, AlertRecorderSeverity } from './alert-recorder.ts';

const TRANSIENT_ALERT_AFTER_MS = 5 * 60_000;
const RETRY_WAKE_WINDOW_MS = 2 * 60_000;

export type AgentHealthStatus = 'ok' | 'degraded';

export interface AgentHealthDto {
  id: string;
  lastErrorAt: string | null;
  lastOkAt: string | null;
}

export interface AgentHealthRecorder {
  recordSuccess(id: string): Promise<{ flipped: boolean }>;
  recordFailure(id: string, code: ProviderErrorCode, message: string): Promise<void>;
}

@Injectable()
export class AgentHealthService implements AgentHealthRecorder {
  private readonly log = new Logger('AgentHealthService');

  constructor(
    @Inject(AGENT_CONFIG_REPOSITORY) private readonly configRepo: AgentConfigRepository,
    @Inject(ALERT_RECORDER) private readonly alerts: AlertRecorder,
  ) {}

  async recordSuccess(id: string): Promise<{ flipped: boolean }> {
    await this.ensureRow(id);
    const prior = await getCurrentContext().db.execute<{ was_failing: boolean }>(sql`
      WITH prior AS (
        SELECT id, failing_since FROM agent_health WHERE id = ${id} FOR UPDATE
      )
      UPDATE agent_health h
      SET last_ok_at = now(), failing_since = NULL, updated_at = now()
      FROM prior
      WHERE h.id = prior.id
      RETURNING prior.failing_since IS NOT NULL AS was_failing
    `);
    const wasFailing = prior[0]?.was_failing === true;
    await this.alerts.resolveAlert({ source: 'quota', subjectId: id });
    const { resolved } = await this.alerts.resolveAlert({ source: 'llm_provider', subjectId: id });
    if (resolved || wasFailing) {
      this.log.log(`agent-health ${id} recovered`);
      await this.sweepRetryable(id);
      return { flipped: true };
    }
    return { flipped: false };
  }

  async recordFailure(
    id: string,
    code: ProviderErrorCode,
    message: string,
  ): Promise<void> {
    await this.ensureRow(id);
    const run = await getCurrentContext().db.execute<{ sustained: boolean }>(sql`
      UPDATE agent_health
      SET last_error_at = now(),
          failing_since = coalesce(failing_since, now()),
          updated_at = now()
      WHERE id = ${id}
      RETURNING failing_since <= now() - ${TRANSIENT_ALERT_AFTER_MS} * interval '1 millisecond' AS sustained
    `);
    if (isTransientProviderCode(code) && run[0]?.sustained !== true) {
      this.log.warn(`agent-health ${id} transient failure, no alert yet (${code}): ${message}`);
      return;
    }
    await this.alerts.openAlert({
      source: 'llm_provider',
      subjectId: id,
      severity: severityFor(code),
      title: titleFor(code),
      detail: message,
      metadata: { code },
    });
    this.log.warn(`agent-health ${id} degraded (${code})`);
  }

  async recordBlocked(id: string, notice: GenerateBlockNotice, reason?: string): Promise<void> {
    const { opened } = await this.alerts.openAlert({
      source: 'quota',
      subjectId: id,
      severity: 'error',
      title: notice.title,
      detail: notice.detail ?? null,
      metadata: reason ? { reason } : {},
    });
    if (opened) this.log.warn(`agent-health ${id} generation blocked (${reason ?? 'gate denied'})`);
  }

  private async sweepRetryable(id: string): Promise<void> {
    const orgId = await this.configRepo.resolveOrgId(id);
    const result = await getCurrentContext().db.execute<{ status: string }>(sql`
      WITH parked AS (
        SELECT id,
               row_number() OVER (
                 PARTITION BY coalesce(dedupe_key, id) ORDER BY created_at DESC, id
               ) > 1
               OR EXISTS (
                 SELECT 1 FROM curator_jobs twin
                 WHERE twin.org_id = job.org_id
                   AND twin.dedupe_key = job.dedupe_key
                   AND twin.status = 'pending'
               ) AS superseded
        FROM curator_jobs job
        WHERE org_id = ${orgId}
          AND status = 'failed_retryable'
          AND last_error_code LIKE 'provider_%'
      )
      UPDATE curator_jobs j
      SET status = CASE WHEN parked.superseded THEN 'dead' ELSE 'pending' END,
          next_attempt_at = now(),
          updated_at = now()
      FROM parked
      WHERE j.id = parked.id
      RETURNING j.status
    `);
    const requeued = result.filter((row) => row.status === 'pending').length;
    if (result.length > 0) {
      this.log.log(
        `agent-health ${id} sweep re-enqueued ${requeued} curator job(s), dropped ${result.length - requeued} superseded`,
      );
    }
  }

  async listOrgsDueForProviderRetry(): Promise<string[]> {
    const rows = await getCurrentContext().db.execute<{ org_id: string }>(sql`
      SELECT DISTINCT org_id
      FROM curator_jobs
      WHERE status = 'pending'
        AND last_error_code LIKE 'provider_%'
        AND next_attempt_at <= now()
        AND next_attempt_at > now() - ${RETRY_WAKE_WINDOW_MS} * interval '1 millisecond'
        AND (lease_expires_at IS NULL OR lease_expires_at < now())
    `);
    return rows.map((row) => row.org_id);
  }

  private async ensureRow(id: string): Promise<void> {
    await getCurrentContext().db.execute(sql`
      INSERT INTO agent_health (id) VALUES (${id}) ON CONFLICT (id) DO NOTHING
    `);
  }
}

function severityFor(code: ProviderErrorCode): AlertRecorderSeverity {
  return code === 'provider_rate_limit' ? 'warning' : 'error';
}

function titleFor(code: ProviderErrorCode): string {
  switch (code) {
    case 'provider_auth':
      return 'AI provider auth failing';
    case 'provider_regional':
      return 'AI provider region not enabled';
    case 'provider_rate_limit':
      return 'AI provider rate limited';
    case 'provider_model_not_found':
      return 'AI provider model not found';
    case 'provider_unavailable':
      return 'AI provider unavailable';
    case 'provider_other':
    default:
      return 'AI provider error';
  }
}
