import 'reflect-metadata';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import type { AddressInfo } from 'node:net';
import { randomToken } from '@getmunin/core';
import { createDb, runMigrations, schema } from '@getmunin/db';
import { eq, sql } from 'drizzle-orm';
import { createApp } from '../bootstrap-app.ts';
import { AppModule } from '../app.module.ts';

const TEST_URL = process.env.TEST_DATABASE_URL;
const skipReason = TEST_URL
  ? null
  : 'Set TEST_DATABASE_URL to a Postgres URL to run content controller tests.';

const HOUR = 60 * 60 * 1000;

interface Page<T> {
  items: T[];
  nextCursor: string | null;
}

interface DocRow {
  id: string;
  spaceId: string;
  title: string;
  isSystem: boolean;
  createdAt: string;
  updatedAt: string;
}

(skipReason ? describe.skip : describe)('content browser routes', () => {
  let app: INestApplication;
  let baseUrl: string;
  let db: ReturnType<typeof createDb>;
  let orgId: string;
  let sessionToken: string;
  const ids: Record<string, string> = {};
  const helpDocIds: string[] = [];

  beforeAll(async () => {
    process.env.MUNIN_AUTH_SECRET ??= 'test-secret-do-not-use-in-prod';
    process.env.MUNIN_KEY_PEPPER ??= 'test-pepper';
    process.env.MUNIN_EMBEDDING_PROVIDER = 'stub';
    process.env.MUNIN_MAIL_PROVIDER = 'stub';
    process.env.MUNIN_WEBHOOK_WORKER_DISABLED = '1';
    process.env.MUNIN_CMS_SCHEDULE_WORKER_DISABLED = '1';
    process.env.MUNIN_STORAGE_PROVIDER = 'local';

    await runMigrations(TEST_URL!);

    const appUrl = TEST_URL!.replace(
      /(postgres(?:ql)?:\/\/)[^:@]+:[^@]+@/,
      '$1munin_app:munin_app@',
    );
    process.env.DATABASE_URL = appUrl;

    db = createDb(TEST_URL!, { serviceRole: true });
    await db.execute(sql`SELECT set_config('app.bypass_rls', 'on', false)`);

    const label = `content-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
    const [org] = await db.insert(schema.orgs).values({ name: `Org ${label}` }).returning();
    orgId = org!.id;

    const [user] = await db
      .insert(schema.users)
      .values({ email: `${label}@example.com`, name: 'Kari Nordmann' })
      .returning();
    await db
      .insert(schema.orgMembers)
      .values({ orgId, userId: user!.id, role: 'owner', isDefault: true });

    sessionToken = randomToken(32);
    await db.insert(schema.sessions).values({
      userId: user!.id,
      token: sessionToken,
      expiresAt: new Date(Date.now() + HOUR),
    });

    const spaces = await db
      .insert(schema.kbSpaces)
      .values([
        { orgId, name: 'Help center', slug: 'help-center' },
        { orgId, name: 'Agent runtime', slug: 'agent-runtime' },
        { orgId, name: 'Curation inbox', slug: 'kb-curation-inbox' },
      ])
      .returning();
    ids['help'] = spaces[0]!.id;
    ids['runtime'] = spaces[1]!.id;
    ids['inbox'] = spaces[2]!.id;

    const actor = {
      createdByType: 'agent' as const,
      createdById: 'agent:test',
      updatedByType: 'agent' as const,
      updatedById: 'agent:test',
    };
    for (let i = 0; i < 5; i += 1) {
      const [doc] = await db
        .insert(schema.kbDocuments)
        .values({
          orgId,
          spaceId: ids['help'],
          title: `Help article ${i}`,
          body: `Body ${i}`,
          contentHash: `hash-help-${i}`,
          ...actor,
        })
        .returning();
      helpDocIds.push(doc!.id);
    }
    const micros = ['000101', '000202', '000303', '000404'];
    for (let i = 0; i < 4; i += 1) {
      await db.execute(
        sql`UPDATE kb_documents SET updated_at = ${`2026-02-01T10:00:00.${micros[i]}Z`}::timestamptz WHERE id = ${helpDocIds[i]}`,
      );
    }
    await db.execute(
      sql`UPDATE kb_documents SET updated_at = '2026-01-15T10:00:00Z'::timestamptz WHERE id = ${helpDocIds[4]}`,
    );

    const [prompt] = await db
      .insert(schema.kbDocuments)
      .values({
        orgId,
        spaceId: ids['runtime'],
        slug: 'system-prompt',
        title: 'System prompt',
        body: 'You are helpful.',
        contentHash: 'hash-prompt',
        isSystem: true,
        ...actor,
      })
      .returning();
    ids['prompt'] = prompt!.id;

    const [candidate] = await db
      .insert(schema.kbDocuments)
      .values({
        orgId,
        spaceId: ids['inbox'],
        title: 'Candidate',
        body: 'Pending review.',
        tags: ['curation', 'candidate'],
        contentHash: 'hash-candidate',
        ...actor,
      })
      .returning();
    ids['candidate'] = candidate!.id;

    app = await createApp(AppModule, { logger: false });
    await app.listen(0, '127.0.0.1');
    const server = app.getHttpServer() as { address(): AddressInfo | string | null };
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('expected AddressInfo');
    baseUrl = `http://127.0.0.1:${address.port}`;
  });

  afterAll(async () => {
    if (app) await app.close();
    if (db) {
      await db.execute(sql`SELECT set_config('app.bypass_rls', 'on', false)`);
      if (orgId) await db.delete(schema.orgs).where(eq(schema.orgs.id, orgId));
    }
  });

  async function get(path: string): Promise<Response> {
    return fetch(`${baseUrl}${path}`, {
      headers: { Cookie: `better-auth.session_token=${sessionToken}.placeholder-sig` },
    });
  }

  async function getJson<T>(path: string): Promise<T> {
    const res = await get(path);
    expect(res.status).toBe(200);
    return (await res.json()) as T;
  }

  describe('KB', () => {
    it('counts documents per space and leaves the curation inbox out', async () => {
      const body = await getJson<{ spaces: { slug: string; documentCount: number }[] }>(
        '/v1/kb/spaces/summary',
      );
      const counts = Object.fromEntries(body.spaces.map((s) => [s.slug, s.documentCount]));
      expect(counts).toEqual({ 'help-center': 5, 'agent-runtime': 1 });
    });

    it('lists knowledge without the runtime prompts or curation candidates', async () => {
      const page = await getJson<Page<DocRow>>('/v1/kb/documents');
      expect(page.items.map((d) => d.id).sort()).toEqual([...helpDocIds].sort());
      expect(page.nextCursor).toBeNull();
      expect(page.items[0]).toMatchObject({ isSystem: false });
      expect(typeof page.items[0]!.createdAt).toBe('string');
    });

    it('shows the runtime prompts when that space is selected', async () => {
      const page = await getJson<Page<DocRow>>(`/v1/kb/documents?spaceId=${ids['runtime']}`);
      expect(page.items.map((d) => d.id)).toEqual([ids['prompt']]);
      expect(page.items[0]!.isSystem).toBe(true);
    });

    it('never lists the curation inbox, even when asked for directly', async () => {
      const page = await getJson<Page<DocRow>>(`/v1/kb/documents?spaceId=${ids['inbox']}`);
      expect(page.items).toEqual([]);
    });

    it('pages through rows that share a millisecond without skipping or repeating', async () => {
      const seen: string[] = [];
      let cursor: string | null = null;
      let pages = 0;
      do {
        const query: string = cursor ? `&cursor=${cursor}` : '';
        const page: Page<DocRow> = await getJson<Page<DocRow>>(`/v1/kb/documents?limit=2${query}`);
        seen.push(...page.items.map((d) => d.id));
        cursor = page.nextCursor;
        pages += 1;
      } while (cursor && pages < 10);
      expect(pages).toBe(3);
      expect(new Set(seen).size).toBe(5);
      expect(seen[4]).toBe(helpDocIds[4]);
    });

    it('rejects a malformed cursor with a coded 400', async () => {
      const res = await get('/v1/kb/documents?cursor=not-a-cursor');
      expect(res.status).toBe(400);
      expect(((await res.json()) as { code?: string }).code).toBe('kb_invalid_cursor');
    });

    it('answers a missing document with a coded 404', async () => {
      const res = await get('/v1/kb/documents/kbd_missing');
      expect(res.status).toBe(404);
      expect(((await res.json()) as { code?: string }).code).toBe('kb_not_found');
    });
  });
});
