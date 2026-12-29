import { randomUUID } from 'node:crypto';
import postgres from 'postgres';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { ReplicaLockManager } from './replica-lock.ts';

const TEST_URL = process.env.TEST_DATABASE_URL;
const skipReason = TEST_URL
  ? null
  : 'Set TEST_DATABASE_URL to a Postgres URL to run replica lock tests.';

function namedUrl(name: string): string {
  const url = new URL(TEST_URL!);
  url.searchParams.set('application_name', name);
  return url.toString();
}

(skipReason ? describe.skip : describe)('ReplicaLockManager after a lost connection', () => {
  let admin: postgres.Sql;
  const managers: ReplicaLockManager[] = [];

  function manager(name: string): ReplicaLockManager {
    const created = new ReplicaLockManager(namedUrl(name));
    managers.push(created);
    return created;
  }

  beforeAll(() => {
    admin = postgres(TEST_URL!, { max: 1 });
  });

  afterEach(async () => {
    await Promise.all(managers.splice(0).map((m) => m.stop()));
  });

  afterAll(async () => {
    await admin.end();
  });

  it('stops claiming its locks, so another replica can take them over without both serving the same org', async () => {
    const name = `replica-lock-${randomUUID().slice(0, 8)}`;
    const id = `org_${randomUUID()}`;
    const first = manager(name);
    const second = manager(`${name}-other`);
    expect(await first.tryAcquire(id)).toBe(true);
    expect(await second.tryAcquire(id)).toBe(false);

    await admin`SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE application_name = ${name}`;
    await vi.waitFor(() => expect(first.holds(id)).toBe(false));

    expect(await second.tryAcquire(id)).toBe(true);
    expect(await first.tryAcquire(id)).toBe(false);
  });

  it('acquires its locks again on a new connection', async () => {
    const name = `replica-lock-${randomUUID().slice(0, 8)}`;
    const id = `org_${randomUUID()}`;
    const only = manager(name);
    expect(await only.tryAcquire(id)).toBe(true);

    await admin`SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE application_name = ${name}`;
    await vi.waitFor(() => expect(only.holds(id)).toBe(false));

    expect(await only.tryAcquire(id)).toBe(true);
    expect(only.holds(id)).toBe(true);
  });

  it('reports no lock instead of hanging or throwing while the database is unreachable', async () => {
    const url = new URL(TEST_URL!);
    url.port = '1';
    const unreachable = new ReplicaLockManager(url.toString());
    managers.push(unreachable);
    expect(await unreachable.tryAcquire('org_x')).toBe(false);
  });
});
