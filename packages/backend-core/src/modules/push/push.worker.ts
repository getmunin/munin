import { Inject, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { and, asc, eq, inArray, isNull, lt, lte, sql } from 'drizzle-orm';
import { schema, type Db } from '@getmunin/db';
import { parseEnvDisableFlag, parseEnvInt } from '@getmunin/core';
import { DB } from '../../common/db/db.module.ts';
import { withSchedulerLock } from '../../common/scheduler-lock/index.ts';
import { ApnsClient, type ApnsMessage, type ApnsResult } from './apns.client.ts';
import { readApnsConfig, type PushEnvironment, type PushKind } from './push.constants.ts';

const DEFAULT_INTERVAL_MS = 3_000;
const BATCH_SIZE = 50;
const BACKOFF_BASE_SECONDS = 10;
const KEEP_FINISHED_DAYS = 7;
export const MAX_PUSH_ATTEMPTS = 5;

interface ApnsSender {
  send(messages: readonly ApnsMessage[]): Promise<ApnsResult[]>;
}

@Injectable()
export class PushWorker implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PushWorker.name);
  private timer: NodeJS.Timeout | null = null;
  private running = false;
  private readonly disabled =
    parseEnvDisableFlag('MUNIN_PUSH_WORKER_DISABLED') || process.env.NODE_ENV === 'test';
  private readonly intervalMs = parseEnvInt({
    name: 'MUNIN_PUSH_POLL_MS',
    default: DEFAULT_INTERVAL_MS,
  });

  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(ApnsClient) private readonly apns: ApnsSender,
  ) {}

  onModuleInit(): void {
    if (this.disabled || !readApnsConfig()) return;
    this.logger.log(`push worker starting (every ${this.intervalMs}ms)`);
    this.timer = setInterval(() => {
      void withSchedulerLock(this.db, 'push-worker', () => this.tick()).catch((err: unknown) => {
        this.logger.warn(`push tick failed: ${err instanceof Error ? err.message : String(err)}`);
      });
    }, this.intervalMs);
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  async tick(): Promise<{ sent: number; failed: number }> {
    if (this.running) return { sent: 0, failed: 0 };
    this.running = true;
    try {
      return await this.drain();
    } finally {
      this.running = false;
    }
  }

  private async drain(): Promise<{ sent: number; failed: number }> {
    const due = await this.due();
    if (due.length === 0) return { sent: 0, failed: 0 };
    const relevant = due.filter(isStillRelevant);
    const stale = due.filter((row) => !isStillRelevant(row)).map((row) => row.id);
    if (stale.length > 0) {
      await this.db
        .update(schema.pushDeliveries)
        .set({ finishedAt: sql`now()`, error: 'no_longer_relevant' })
        .where(inArray(schema.pushDeliveries.id, stale));
    }
    const results = await this.apns.send(relevant.map(toMessage));
    let sent = 0;
    for (const [index, row] of relevant.entries()) {
      const result = results[index]!;
      if (result.outcome === 'sent') sent += 1;
      else this.logger.warn(`push ${row.id} ${result.outcome}: ${result.reason}`);
      await this.settle(row, result);
    }
    await this.db
      .delete(schema.pushDeliveries)
      .where(
        lt(
          schema.pushDeliveries.finishedAt,
          sql`now() - ${KEEP_FINISHED_DAYS} * interval '1 day'`,
        ),
      );
    return { sent, failed: relevant.length - sent };
  }

  async due() {
    return await this.db
      .select({
        id: schema.pushDeliveries.id,
        orgId: schema.pushDeliveries.orgId,
        orgName: schema.orgs.name,
        deviceId: schema.pushDeliveries.deviceId,
        userId: schema.pushDevices.userId,
        token: schema.pushDevices.token,
        environment: schema.pushDevices.environment,
        kind: schema.pushDeliveries.kind,
        conversationId: schema.pushDeliveries.conversationId,
        attempt: schema.pushDeliveries.attempt,
        displayId: schema.convConversations.displayId,
        status: schema.convConversations.status,
        assigneeUserId: schema.convConversations.assigneeUserId,
        needsHumanAttention: schema.convConversations.needsHumanAttention,
      })
      .from(schema.pushDeliveries)
      .innerJoin(schema.pushDevices, eq(schema.pushDevices.id, schema.pushDeliveries.deviceId))
      .innerJoin(schema.orgs, eq(schema.orgs.id, schema.pushDeliveries.orgId))
      .leftJoin(
        schema.convConversations,
        eq(schema.convConversations.id, schema.pushDeliveries.conversationId),
      )
      .where(
        and(
          isNull(schema.pushDeliveries.finishedAt),
          lte(schema.pushDeliveries.nextAttemptAt, sql`now()`),
        ),
      )
      .orderBy(asc(schema.pushDeliveries.nextAttemptAt))
      .limit(BATCH_SIZE);
  }

  private async settle(row: DueDelivery, result: ApnsResult): Promise<void> {
    if (result.outcome === 'gone') {
      await this.db.delete(schema.pushDevices).where(eq(schema.pushDevices.id, row.deviceId));
      return;
    }
    const attempt = row.attempt + 1;
    const retry = result.outcome === 'retry' && attempt < MAX_PUSH_ATTEMPTS;
    await this.db
      .update(schema.pushDeliveries)
      .set({
        attempt,
        error: result.outcome === 'sent' ? null : result.reason,
        finishedAt: retry ? null : sql`now()`,
        ...(retry
          ? {
              nextAttemptAt: sql`now() + ${BACKOFF_BASE_SECONDS * 2 ** row.attempt} * interval '1 second'`,
            }
          : {}),
      })
      .where(eq(schema.pushDeliveries.id, row.id));
  }
}

type DueDelivery = Awaited<ReturnType<PushWorker['due']>>[number];

function isStillRelevant(row: DueDelivery): boolean {
  if (row.kind === 'approvals') return true;
  if (row.status !== 'open') return false;
  if (row.kind === 'assigned') return row.assigneeUserId === row.userId;
  if (row.assigneeUserId && row.assigneeUserId !== row.userId) return false;
  return row.kind !== 'handover' || row.needsHumanAttention === true;
}

function toMessage(row: DueDelivery): ApnsMessage {
  const kind = row.kind as PushKind;
  return {
    token: row.token,
    environment: row.environment as PushEnvironment,
    collapseId: row.conversationId ?? `${row.orgId}:${kind}`,
    payload: {
      aps: {
        alert: {
          title: row.orgName,
          'loc-key': `push.${kind}`,
          'loc-args': row.displayId === null ? [] : [String(row.displayId)],
        },
        sound: 'default',
        'thread-id': row.conversationId ?? `${row.orgId}:${kind}`,
      },
      munin: {
        orgId: row.orgId,
        kind,
        ...(row.conversationId ? { conversationId: row.conversationId } : {}),
      },
    },
  };
}
