import { Inject, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { schema, type Db } from '@getmunin/db';
import { asc, eq, inArray, sql } from 'drizzle-orm';
import {
  describeError,
  parseEnvDisableFlag,
  parseEnvInt,
  safeFetch,
  WebhookDispatcher,
} from '@getmunin/core';
import { DB } from '../db/db.module.ts';
import { runScheduledTick } from '../scheduler-lock/index.ts';
import { runByGroup } from '../concurrency/run-by-group.ts';

const POLL_INTERVAL_MS = parseEnvInt({ name: 'MUNIN_WEBHOOK_POLL_MS', default: 5000 });
const MAX_ATTEMPTS = 5;
const BATCH_SIZE = 100;
const MAX_PER_ORG = 10;
const ORG_CONCURRENCY = 5;
const ORG_BUDGET_MS = 10_000;
const BACKOFF_BASE_MS = 30_000;

@Injectable()
export class WebhookWorker implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(WebhookWorker.name);
  private timer: NodeJS.Timeout | null = null;
  private running = false;
  private disabled =
    parseEnvDisableFlag('MUNIN_WEBHOOK_WORKER_DISABLED') ||
    process.env.NODE_ENV === 'test';

  constructor(@Inject(DB) private readonly db: Db) {}

  onModuleInit(): void {
    if (this.disabled) return;
    this.timer = setInterval(() => {
      void runScheduledTick(this.db, 'webhook-worker', this.logger, () => this.tick());
    }, POLL_INTERVAL_MS);
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  async tick(): Promise<{ attempted: number; delivered: number; failed: number }> {
    if (this.running) return { attempted: 0, delivered: 0, failed: 0 };
    this.running = true;
    try {
      return await this.drain();
    } finally {
      this.running = false;
    }
  }

  private async drain(): Promise<{ attempted: number; delivered: number; failed: number }> {
    const now = new Date();
    const rows = await this.db
      .select({
        id: schema.webhookDeliveries.id,
        webhookId: schema.webhookDeliveries.webhookId,
        eventId: schema.webhookDeliveries.eventId,
        attempt: schema.webhookDeliveries.attempt,
        orgId: schema.webhooks.orgId,
      })
      .from(schema.webhookDeliveries)
      .innerJoin(schema.webhooks, eq(schema.webhooks.id, schema.webhookDeliveries.webhookId))
      .where(
        inArray(
          schema.webhookDeliveries.id,
          sql`(
            SELECT due.id FROM (
              SELECT d.id, d.next_attempt_at,
                row_number() OVER (PARTITION BY w.org_id ORDER BY d.next_attempt_at, d.id) AS position
              FROM webhook_deliveries d
              JOIN webhooks w ON w.id = d.webhook_id
              WHERE d.delivered_at IS NULL
                AND d.attempt < ${MAX_ATTEMPTS}
                AND d.next_attempt_at <= ${now.toISOString()}::timestamptz
            ) due
            WHERE due.position <= ${MAX_PER_ORG}
            ORDER BY due.position, due.next_attempt_at
            LIMIT ${BATCH_SIZE}
          )`,
        ),
      )
      .orderBy(asc(schema.webhookDeliveries.nextAttemptAt), asc(schema.webhookDeliveries.id));

    let delivered = 0;
    let failed = 0;
    const { started } = await runByGroup(
      rows,
      { groupOf: (row) => row.orgId, concurrency: ORG_CONCURRENCY, groupBudgetMs: ORG_BUDGET_MS },
      async (row) => {
        const result = await this.attemptOne(row.id, row.webhookId, row.eventId, row.attempt);
        if (result === 'delivered') delivered += 1;
        else failed += 1;
      },
    );
    return { attempted: started, delivered, failed };
  }

  private async attemptOne(
    deliveryId: string,
    webhookId: string,
    eventId: string,
    priorAttempts: number,
  ): Promise<'delivered' | 'failed'> {
    const [webhookRow] = await this.db
      .select()
      .from(schema.webhooks)
      .where(eq(schema.webhooks.id, webhookId))
      .limit(1);
    const [eventRow] = await this.db
      .select()
      .from(schema.events)
      .where(eq(schema.events.id, eventId))
      .limit(1);

    if (!webhookRow || !eventRow || !webhookRow.active) {
      await this.db
        .update(schema.webhookDeliveries)
        .set({
          deliveredAt: new Date(),
          error: webhookRow?.active === false ? 'webhook_disabled' : 'webhook_or_event_missing',
        })
        .where(eq(schema.webhookDeliveries.id, deliveryId));
      return 'failed';
    }

    const { body, signature } = WebhookDispatcher.buildSignedRequest(
      eventRow.type,
      {
        id: eventRow.id,
        orgId: eventRow.orgId,
        correlationId: eventRow.correlationId,
        createdAt: eventRow.createdAt.toISOString(),
        payload: eventRow.payload,
      },
      webhookRow.secret,
    );

    const start = Date.now();
    let statusCode: number | null = null;
    let error: string | null = null;
    try {
      const res = await safeFetch(webhookRow.url, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-munin-signature': signature,
          'x-munin-event': eventRow.type,
          'x-munin-delivery-id': deliveryId,
        },
        body,
        signal: AbortSignal.timeout(15_000),
      });
      statusCode = res.status;
      await res.body?.cancel().catch(() => undefined);
      if (!res.ok) error = `non-2xx: ${res.status}`;
    } catch (err) {
      error = describeError(err);
    }
    const durationMs = Date.now() - start;

    if (error === null) {
      await this.db
        .update(schema.webhookDeliveries)
        .set({
          attempt: priorAttempts + 1,
          statusCode,
          durationMs,
          deliveredAt: new Date(),
          error: null,
        })
        .where(eq(schema.webhookDeliveries.id, deliveryId));
      return 'delivered';
    }

    const nextAttempt = priorAttempts + 1;
    const final = nextAttempt >= MAX_ATTEMPTS;
    const backoff = BACKOFF_BASE_MS * 2 ** priorAttempts;
    const jitter = Math.floor(backoff * 0.1 * Math.random());
    await this.db
      .update(schema.webhookDeliveries)
      .set({
        attempt: nextAttempt,
        statusCode,
        durationMs,
        error,
        nextAttemptAt: final ? null : new Date(Date.now() + backoff + jitter),
        deliveredAt: final ? new Date() : null,
      })
      .where(eq(schema.webhookDeliveries.id, deliveryId));
    return 'failed';
  }
}

export { POLL_INTERVAL_MS };
