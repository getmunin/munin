import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createDb, type Db } from './client.ts';

const TEST_URL = process.env.TEST_DATABASE_URL;
const skipReason = TEST_URL
  ? null
  : 'Set TEST_DATABASE_URL to a Postgres URL to run connection loss tests.';

const APP_NAME = 'connection-loss-test';

(skipReason ? describe.skip : describe)('createDb when the server drops the connection', () => {
  let admin: Db;
  let db: Db;
  const uncaught: unknown[] = [];
  const record = (err: unknown) => uncaught.push(err);

  beforeAll(() => {
    process.on('uncaughtException', record);
    const url = new URL(TEST_URL!);
    url.searchParams.set('application_name', APP_NAME);
    admin = createDb(TEST_URL!, { poolMax: 1 });
    db = createDb(url.toString(), { poolMax: 2 });
  });

  afterAll(async () => {
    await db.$client.end();
    await admin.$client.end();
    process.off('uncaughtException', record);
  });

  it('rejects the open transaction, throws nothing outside it, and serves the next query', async () => {
    const open = db.transaction(async (tx) => {
      await tx.execute(sql`SELECT 1`);
      await admin.execute(
        sql`SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE application_name = ${APP_NAME}`,
      );
      await tx.execute(sql`SELECT 2`);
    });
    await expect(open).rejects.toThrow();
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(uncaught).toEqual([]);

    const rows = await db.execute<{ ok: number }>(sql`SELECT 1 AS ok`);
    expect(rows[0]?.ok).toBe(1);
  });
});
