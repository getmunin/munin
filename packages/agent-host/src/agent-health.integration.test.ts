import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createDb, runMigrations, schema } from '@getmunin/db';
import { eq, sql } from 'drizzle-orm';
import { AgentHealthService } from './agent-health.service.ts';
import { AGENT_HEALTH_SINGLETON_DDL } from './agent-health.schema.ts';
import type { AgentConfigRepository } from './config.repository.ts';
import type { AlertRecorder } from './alert-recorder.ts';
import { runWithServiceContext } from './service-context.ts';

const url = process.env.TEST_DATABASE_URL;
const ID = 'singleton';

describe.skipIf(!url)('AgentHealthService against Postgres', () => {
  let db: ReturnType<typeof createDb>;
  let orgId: string;
  let alerts: AlertRecorder;
  let service: AgentHealthService;

  const unused = (): never => {
    throw new Error('not used');
  };

  beforeAll(async () => {
    await runMigrations(url!);
    db = createDb(url!);
    await db.execute(AGENT_HEALTH_SINGLETON_DDL);
    const [org] = await db
      .insert(schema.orgs)
      .values({ name: 'Acme' })
      .returning();
    orgId = org!.id;
  }, 60_000);

  afterAll(async () => {
    await db.delete(schema.orgs).where(eq(schema.orgs.id, orgId));
    await db.$client.end();
  });

  beforeEach(async () => {
    await db.delete(schema.curatorJobs).where(eq(schema.curatorJobs.orgId, orgId));
    await db.execute(sql`UPDATE agent_health SET failing_since = NULL WHERE id = ${ID}`);
    alerts = {
      openAlert: vi.fn(() => Promise.resolve({ alertId: 'alr_1', opened: true, occurrenceCount: 1 })),
      resolveAlert: vi.fn(() => Promise.resolve({ alertId: null, resolved: false })),
    };
    const configRepo: AgentConfigRepository = {
      resolveCurrentId: unused,
      resolveOrgId: () => Promise.resolve(orgId),
      read: unused,
      update: unused,
      listProvisionedIds: unused,
      readDecryptedProviderKey: unused,
    };
    service = new AgentHealthService(configRepo, alerts);
  });

  const run = <T>(fn: () => Promise<T>): Promise<T> => runWithServiceContext(db, ID, fn, { orgId });

  const outage = () => run(() => service.recordFailure(ID, 'provider_unavailable', '504'));

  const ageRun = (minutes: number) =>
    db.execute(
      sql`UPDATE agent_health SET failing_since = now() - ${minutes} * interval '1 minute' WHERE id = ${ID}`,
    );

  async function job(values: Partial<typeof schema.curatorJobs.$inferInsert>): Promise<string> {
    const [row] = await db
      .insert(schema.curatorJobs)
      .values({
        orgId,
        jobUri: 'skill://kb/review-content',
        userPrompt: 'x',
        status: 'failed_retryable',
        lastErrorCode: 'provider_unavailable',
        ...values,
      })
      .returning();
    return row!.id;
  }

  const statusOf = async (id: string) =>
    (await db.select().from(schema.curatorJobs).where(eq(schema.curatorJobs.id, id)))[0]!.status;

  it('alerts on an outage only once it has lasted five minutes without a success', async () => {
    await outage();
    await outage();
    expect(alerts.openAlert).not.toHaveBeenCalled();

    await ageRun(6);
    await outage();
    expect(alerts.openAlert).toHaveBeenCalledTimes(1);
  });

  it('starts the five minutes over after a success', async () => {
    await outage();
    await ageRun(6);
    await run(() => service.recordSuccess(ID));
    await outage();
    expect(alerts.openAlert).not.toHaveBeenCalled();
  });

  it('alerts at once on a rejected key', async () => {
    await run(() => service.recordFailure(ID, 'provider_auth', '401'));
    expect(alerts.openAlert).toHaveBeenCalledTimes(1);
  });

  it('re-queues parked jobs after an outage that never opened an alert', async () => {
    const parked = await job({});
    await outage();

    await expect(run(() => service.recordSuccess(ID))).resolves.toEqual({ flipped: true });
    expect(await statusOf(parked)).toBe('pending');
  });

  it('recovers when several parked jobs share a dedupe key', async () => {
    const older = await job({ dedupeKey: 'sweep:scheduled', createdAt: new Date(Date.now() - 60_000) });
    const newer = await job({ dedupeKey: 'sweep:scheduled' });
    const replaced = await job({ dedupeKey: 'other:scheduled' });
    const live = await job({ dedupeKey: 'other:scheduled', status: 'pending', lastErrorCode: null });
    await outage();

    await run(() => service.recordSuccess(ID));
    expect(await statusOf(older)).toBe('dead');
    expect(await statusOf(newer)).toBe('pending');
    expect(await statusOf(replaced)).toBe('dead');
    expect(await statusOf(live)).toBe('pending');
  });

  it('lists only orgs whose provider retry has just come due', async () => {
    const due = () => run(() => service.listOrgsDueForProviderRetry());

    await job({ status: 'pending', nextAttemptAt: new Date(Date.now() + 60_000) });
    await job({ status: 'pending', lastErrorCode: null, nextAttemptAt: new Date(Date.now() - 1_000) });
    await job({ status: 'pending', nextAttemptAt: new Date(Date.now() - 10 * 60_000) });
    expect(await due()).not.toContain(orgId);

    await job({ status: 'pending', nextAttemptAt: new Date(Date.now() - 1_000) });
    expect(await due()).toContain(orgId);
  });
});
