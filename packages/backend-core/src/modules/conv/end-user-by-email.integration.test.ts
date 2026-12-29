import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createDb, runMigrations, schema } from '@getmunin/db';
import { eq } from 'drizzle-orm';
import { findOrCreateEndUserByEmail } from './end-user-by-email.ts';

const TEST_URL = process.env.TEST_DATABASE_URL;

(TEST_URL ? describe : describe.skip)('findOrCreateEndUserByEmail', () => {
  let db: ReturnType<typeof createDb>;
  let orgId: string;

  beforeAll(async () => {
    await runMigrations(TEST_URL!);
    db = createDb(TEST_URL!, { serviceRole: true });
    const [org] = await db.insert(schema.orgs).values({ name: 'Acme' }).returning();
    orgId = org!.id;
  });

  afterAll(async () => {
    await db.delete(schema.orgs).where(eq(schema.orgs.id, orgId));
  });

  async function endUser(email: string, emailSource: string): Promise<string> {
    const [row] = await db
      .insert(schema.endUsers)
      .values({ orgId, email, externalId: `ext-${email}`, metadata: { emailSource } })
      .returning({ id: schema.endUsers.id });
    return row!.id;
  }

  it('creates its own end user when the address was only typed by a chat visitor', async () => {
    const email = 'typed@example.com';
    const visitor = await endUser(email, 'visitor');
    const id = await findOrCreateEndUserByEmail(db, orgId, email, null, 'email-inbound');
    expect(id).not.toBe(visitor);
    const [unchanged] = await db
      .select({ email: schema.endUsers.email, metadata: schema.endUsers.metadata })
      .from(schema.endUsers)
      .where(eq(schema.endUsers.id, visitor));
    expect(unchanged).toEqual({ email, metadata: { emailSource: 'visitor' } });
    expect(await findOrCreateEndUserByEmail(db, orgId, email, null, 'email-inbound')).toBe(id);
  });

  it('reuses the end user the organization vouched for', async () => {
    const email = 'vouched@example.com';
    const known = await endUser(email, 'org-attested');
    expect(await findOrCreateEndUserByEmail(db, orgId, email, null, 'email-inbound')).toBe(known);
  });
});
