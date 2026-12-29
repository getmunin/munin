import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { sql } from 'drizzle-orm';
import { createDb } from '@getmunin/db';
import { DbListenerService } from './db-listener.service.ts';
import { RealtimeEventBus } from './realtime-event-bus.ts';

const TEST_URL = process.env.TEST_DATABASE_URL;
const skipReason = TEST_URL
  ? null
  : 'Set TEST_DATABASE_URL to a Postgres URL to run database listener tests.';

const APP_NAME = 'db-listener-reconnect-test';

(skipReason ? describe.skip : describe)('DbListenerService after a lost connection', () => {
  const originalUrl = process.env.DATABASE_URL;
  let admin: ReturnType<typeof createDb>;
  let listener: DbListenerService;

  beforeAll(async () => {
    const url = new URL(TEST_URL!);
    url.searchParams.set('application_name', APP_NAME);
    process.env.DATABASE_URL = url.toString();
    admin = createDb(TEST_URL!, { poolMax: 1 });
    listener = new DbListenerService();
    await listener.onModuleInit();
  });

  afterAll(async () => {
    if (originalUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = originalUrl;
    await listener.onModuleDestroy();
    await admin.$client.end();
  });

  it('listens again, tells subscribers to catch up, and stops telling them once they unsubscribe', async () => {
    const received: string[] = [];
    listener.subscribe((event) => received.push(event.id));
    const bus = new RealtimeEventBus(listener, admin);
    const onConnected = vi.fn();
    const subscription = bus.subscribe({ orgId: 'org_reconnect' }, { onConnected });
    await vi.waitFor(() => expect(onConnected).toHaveBeenCalledTimes(1));

    const killListener = async () => {
      const killed = await admin.execute(
        sql`SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE application_name = ${APP_NAME}`,
      );
      expect(killed.length).toBeGreaterThan(0);
    };

    await killListener();
    await vi.waitFor(() => expect(onConnected).toHaveBeenCalledTimes(2), { timeout: 10_000 });

    await admin.execute(
      sql`SELECT pg_notify('munin_events', ${JSON.stringify({ id: 'evt_after', org_id: 'org_reconnect', type: 'x', payload: {} })})`,
    );
    await vi.waitFor(() => expect(received).toContain('evt_after'));

    subscription.unsubscribe();
    const relistened = vi.fn();
    listener.onReconnect(relistened);
    await killListener();
    await vi.waitFor(() => expect(relistened).toHaveBeenCalledTimes(1), { timeout: 10_000 });
    expect(onConnected).toHaveBeenCalledTimes(2);
  }, 30_000);
});
