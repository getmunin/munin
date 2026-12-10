import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import {
  ActorIdentity,
  StubEmbeddingProvider,
  WebhookDispatcher,
  withContext,
  type RequestContext,
} from '@getmunin/core';
import { createDb, runMigrations, schema } from '@getmunin/db';
import { sql } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { KbService } from './kb.service.ts';
import { KbSearchService } from './kb.search.ts';
import { EmbeddingProviderHolder } from './embedding.provider.ts';
import { DefaultQuotasService } from '../../common/quotas/quotas.service.ts';

const TEST_URL = process.env.TEST_DATABASE_URL;
const skipReason = TEST_URL
  ? null
  : 'Set TEST_DATABASE_URL to a Postgres URL to run KB search tests.';

(skipReason ? describe.skip : describe)('KbSearchService', () => {
  let db: ReturnType<typeof createDb>;
  let appDb: ReturnType<typeof createDb>;
  let kb: KbService;
  let search: KbSearchService;
  let orgId: string;
  let admin: ActorIdentity;
  let endUser: ActorIdentity;
  let endUserId: string;
  let spaceId: string;

  beforeAll(async () => {
    await runMigrations(TEST_URL!);
    db = createDb(TEST_URL!, { serviceRole: true });
    const appUrl = TEST_URL!.replace(/(postgres(?:ql)?:\/\/)[^:@]+:[^@]+@/, '$1munin_app:munin_app@');
    appDb = createDb(appUrl);

    const [org] = await db
      .insert(schema.orgs)
      .values({ name: 'Search Test Org' })
      .returning();
    orgId = org!.id;

    const [eu] = await db
      .insert(schema.endUsers)
      .values({ orgId, externalId: 'external-1', name: 'End User' })
      .returning();
    endUserId = eu!.id;

    admin = new ActorIdentity('admin_agent', 'agt_admin', orgId, ['*'], ['admin']);
    endUser = new ActorIdentity(
      'end_user_agent',
      'agt_eu',
      orgId,
      ['kb:read'],
      ['self_service'],
      endUserId,
    );

    const holder = new (class extends EmbeddingProviderHolder {
      override get() {
        return new StubEmbeddingProvider();
      }
    })();
    kb = new KbService(holder, new DefaultQuotasService(), new WebhookDispatcher());
    search = new KbSearchService(holder, kb);
  });

  afterAll(async () => {
    if (db) {
      await db.execute(sql`SELECT set_config('app.bypass_rls', 'on', false)`);
      await db.delete(schema.orgs).where(sql`id = ${orgId}`);
    }
  });

  beforeEach(async () => {
    await db.execute(sql`SELECT set_config('app.bypass_rls', 'on', false)`);
    await db.execute(sql`DELETE FROM kb_documents WHERE org_id = ${orgId}`);
    await db.execute(sql`DELETE FROM kb_spaces WHERE org_id = ${orgId}`);

    spaceId = await runAs(admin, async () => {
      const space = await kb.createSpace({ name: 'Docs', slug: 'docs' });
      return space.id;
    });
  });

  function runAs<T>(actor: ActorIdentity, fn: () => Promise<T>): Promise<T> {
    return appDb.transaction(async (tx) => {
      await tx.execute(sql`SELECT set_config('app.bypass_rls', 'off', true)`);
      await tx.execute(sql`SELECT set_config('app.org_id', ${orgId}, true)`);
      if (actor.endUserId) {
        await tx.execute(sql`SELECT set_config('app.end_user_id', ${actor.endUserId}, true)`);
      } else {
        await tx.execute(sql`SELECT set_config('app.end_user_id', '', true)`);
      }
      const ctx: RequestContext = {
        db: tx,
        actor,
        correlationId: randomUUID(),
      };
      return withContext(ctx, fn);
    });
  }

  it('returns FTS hits ranked by relevance', async () => {
    await runAs(admin, () =>
      kb.createDocument({
        spaceId,
        title: 'Setting up the staging environment',
        body: 'Use docker compose with the staging profile.',
      }),
    );
    await runAs(admin, () =>
      kb.createDocument({ spaceId, title: 'Office snacks policy', body: 'No nuts in the kitchen.' }),
    );
    const hits = await runAs(admin, () => search.search({ query: 'staging environment' }));
    expect(hits.length).toBeGreaterThan(0);
    expect(hits[0]!.title).toMatch(/staging/i);
  });

  it('returns vector hits when FTS misses', async () => {
    await runAs(admin, () =>
      kb.createDocument({ spaceId, title: 'Apple', body: 'Apple is a fruit.' }),
    );
    const hits = await runAs(admin, () => search.search({ query: 'Apple' }));
    expect(hits.length).toBeGreaterThan(0);
    expect(['fts', 'vector', 'both']).toContain(hits[0]!.source);
  });

  it('end-user audience cannot see private documents', async () => {
    await runAs(admin, () =>
      kb.createDocument({
        spaceId,
        title: 'Internal runbook',
        body: 'Do not share this with customers.',
        audiences: ['admin'],
      }),
    );
    await runAs(admin, () =>
      kb.createDocument({
        spaceId,
        title: 'Public help article',
        body: 'How to reset your password.',
        audiences: ['admin', 'self_service'],
      }),
    );
    const hits = await runAs(endUser, () => search.search({ query: 'password reset' }));
    const titles = hits.map((h) => h.title);
    expect(titles).toContain('Public help article');
    expect(titles).not.toContain('Internal runbook');
  });

  it('carries sourceUrl on hits from both the FTS and the vector side', async () => {
    await runAs(admin, () =>
      kb.createDocument({
        spaceId,
        title: 'Refund window',
        body: 'Refunds are accepted within 30 days of delivery.',
        sourceUrl: 'https://example.com/help/refunds',
      }),
    );
    await runAs(admin, () =>
      kb.createDocument({
        spaceId,
        title: 'Handwritten note',
        body: 'This one has no public page behind it.',
      }),
    );

    const ftsHits = await runAs(admin, () => search.search({ query: 'refund window' }));
    const refund = ftsHits.find((h) => h.title === 'Refund window');
    expect(refund?.sourceUrl).toBe('https://example.com/help/refunds');

    const vectorHits = await runAs(admin, () => search.search({ query: 'handwritten note' }));
    const note = vectorHits.find((h) => h.title === 'Handwritten note');
    expect(note).toBeDefined();
    expect(note!.sourceUrl).toBeNull();
  });

  it('respects spaceId filter', async () => {
    const otherSpaceId = await runAs(admin, async () => {
      const s = await kb.createSpace({ name: 'Other', slug: 'other' });
      return s.id;
    });
    await runAs(admin, () =>
      kb.createDocument({ spaceId, title: 'Findme primary', body: 'Findme primary body.' }),
    );
    await runAs(admin, () =>
      kb.createDocument({
        spaceId: otherSpaceId,
        title: 'Findme other',
        body: 'Findme other body.',
      }),
    );
    const hits = await runAs(admin, () => search.search({ query: 'Findme', spaceId }));
    expect(hits.every((h) => h.spaceId === spaceId)).toBe(true);
  });

  describe('searchDirectory', () => {
    it('finds part of a word that full-text search misses, and ranks it first', async () => {
      await runAs(admin, () =>
        kb.createDocument({
          spaceId,
          title: 'Retur og bytte',
          body: 'Varer kan returneres innen 30 dager etter levering.',
        }),
      );
      await runAs(admin, () =>
        kb.createDocument({ spaceId, title: 'Åpningstider', body: 'Vi har åpent fra ni til fire.' }),
      );
      const fts = await runAs(admin, () => search.search({ query: 'returner' }));
      expect(fts.some((h) => h.source !== 'vector')).toBe(false);

      const { items } = await runAs(admin, () => search.searchDirectory({ query: 'returner' }));
      expect(items[0]).toMatchObject({ title: 'Retur og bytte', isSystem: false });
      expect(items[0]!.excerpt).toContain('returneres innen 30 dager');
      expect(new Set(items.map((i) => i.id)).size).toBe(items.length);
    });

    it('keeps the curation inbox and agent setup out unless that space is chosen', async () => {
      const inbox = await runAs(admin, () =>
        kb.createSpace({ name: 'Inbox', slug: 'kb-curation-inbox' }),
      );
      const runtime = await runAs(admin, () =>
        kb.createSpace({ name: 'Agent runtime', slug: 'agent-runtime' }),
      );
      await runAs(admin, () =>
        kb.createDocument({ spaceId: inbox.id, title: 'Kandidat om frakt', body: 'Frakt koster 99.' }),
      );
      await runAs(admin, () =>
        kb.createDocument({ spaceId: runtime.id, title: 'Instruks om frakt', body: 'Svar om frakt.' }),
      );
      await runAs(admin, () =>
        kb.createDocument({ spaceId, title: 'Frakt og levering', body: 'Vi sender med posten.' }),
      );

      const all = await runAs(admin, () => search.searchDirectory({ query: 'frakt' }));
      expect(all.items.map((i) => i.title)).toEqual(['Frakt og levering']);

      const agent = await runAs(admin, () =>
        search.searchDirectory({ query: 'frakt', spaceId: runtime.id }),
      );
      expect(agent.items.map((i) => i.title)).toEqual(['Instruks om frakt']);

      const inboxOnly = await runAs(admin, () =>
        search.searchDirectory({ query: 'frakt', spaceId: inbox.id }),
      );
      expect(inboxOnly.items).toEqual([]);
    });

    it('ignores a query shorter than two characters', async () => {
      await runAs(admin, () => kb.createDocument({ spaceId, title: 'A', body: 'a' }));
      const { items } = await runAs(admin, () => search.searchDirectory({ query: ' a ' }));
      expect(items).toEqual([]);
    });

    it('falls back to text matching when the embedding provider fails', async () => {
      class DownProvider extends StubEmbeddingProvider {
        override embed(): Promise<number[][]> {
          return Promise.reject(new Error('provider down'));
        }
      }
      const failing = new (class extends EmbeddingProviderHolder {
        override get() {
          return new DownProvider();
        }
      })();
      const offline = new KbSearchService(failing, kb);
      await runAs(admin, () =>
        kb.createDocument({ spaceId, title: 'Staging setup', body: 'Use the staging profile.' }),
      );
      const hits = await runAs(admin, () => offline.search({ query: 'staging profile' }));
      expect(hits.map((h) => h.title)).toEqual(['Staging setup']);
      const { items } = await runAs(admin, () => offline.searchDirectory({ query: 'stag' }));
      expect(items.map((i) => i.title)).toEqual(['Staging setup']);
    });
  });
});
