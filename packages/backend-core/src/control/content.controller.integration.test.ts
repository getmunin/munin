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
    ids['user'] = user!.id;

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

    await db.insert(schema.cmsLocales).values([
      { orgId, code: 'nb', name: 'Norsk', isDefault: true, position: 0 },
      { orgId, code: 'en', name: 'English', position: 1 },
    ]);
    const [collection] = await db
      .insert(schema.cmsCollections)
      .values({
        orgId,
        name: 'Articles',
        slug: 'articles',
        localized: true,
        fields: [
          { name: 'title', type: 'text', required: true },
          { name: 'body', type: 'markdown' },
        ],
        settings: { liveUrl: 'https://acme.example.com/{locale}/{slug}' },
      })
      .returning();
    ids['collection'] = collection!.id;
    const cmsActor = { ...actor, contentHash: 'hash-cms' };
    const [hello] = await db
      .insert(schema.cmsEntries)
      .values({
        orgId,
        collectionId: collection!.id,
        slug: 'hello',
        locale: 'nb',
        status: 'published',
        publishedAt: new Date('2026-02-01T09:00:00Z'),
        data: { title: 'Hei verden', body: 'Velkommen til butikken.' },
        searchText: 'Hei verden Velkommen til butikken.',
        ...cmsActor,
      })
      .returning();
    ids['hello'] = hello!.id;
    const [helloEn] = await db
      .insert(schema.cmsEntries)
      .values({
        orgId,
        collectionId: collection!.id,
        slug: 'hello',
        locale: 'en',
        translationGroupId: hello!.translationGroupId,
        data: { title: 'Hello world', body: 'Welcome.' },
        searchText: 'Hello world Welcome.',
        ...cmsActor,
      })
      .returning();
    ids['helloEn'] = helloEn!.id;
    const [second] = await db
      .insert(schema.cmsEntries)
      .values({
        orgId,
        collectionId: collection!.id,
        slug: 'second',
        locale: 'nb',
        data: { title: 'Andre artikkel' },
        searchText: 'Andre artikkel',
        ...cmsActor,
      })
      .returning();
    ids['second'] = second!.id;

    const assetBase = { orgId, storageProvider: 'local', ...actor };
    const [photo] = await db
      .insert(schema.cmsAssets)
      .values({
        ...assetBase,
        name: 'kitchen.jpg',
        mime: 'image/jpeg',
        sizeBytes: 240_000,
        width: 1600,
        height: 900,
        altText: 'An open kitchen',
        storageKey: `${label}/kitchen.jpg`,
        publicUrl: 'https://cdn.example.com/kitchen.jpg',
        variants: [
          { width: 1280, height: 720, format: 'webp', storageKey: `${label}/k-1280.webp`, publicUrl: 'https://cdn.example.com/k-1280.webp', sizeBytes: 90_000 },
          { width: 320, height: 180, format: 'webp', storageKey: `${label}/k-320.webp`, publicUrl: 'https://cdn.example.com/k-320.webp', sizeBytes: 12_000 },
        ],
        uploaded: true,
      })
      .returning();
    const [manual] = await db
      .insert(schema.cmsAssets)
      .values({
        ...assetBase,
        name: 'manual.pdf',
        mime: 'application/pdf',
        sizeBytes: 50_000,
        storageKey: `${label}/manual.pdf`,
        publicUrl: 'https://cdn.example.com/manual.pdf',
        uploaded: true,
      })
      .returning();
    const [pendingAsset] = await db
      .insert(schema.cmsAssets)
      .values({
        ...assetBase,
        name: 'half-uploaded.png',
        mime: 'image/png',
        storageKey: `${label}/half.png`,
        publicUrl: 'https://cdn.example.com/half.png',
      })
      .returning();
    ids['photo'] = photo!.id;
    ids['manual'] = manual!.id;
    ids['pendingAsset'] = pendingAsset!.id;
    await db.insert(schema.cmsAssetReferences).values([
      { orgId, fromEntryId: ids['hello'], assetId: photo!.id, fieldName: 'cover', kind: 'asset' },
      { orgId, fromEntryId: ids['hello'], assetId: photo!.id, fieldName: 'gallery', kind: 'asset' },
      { orgId, fromEntryId: ids['second'], assetId: photo!.id, fieldName: 'cover', kind: 'asset' },
    ]);

    await db.insert(schema.kbDocumentVersions).values([
      {
        orgId,
        documentId: helpDocIds[0]!,
        version: 1,
        title: 'Help article 0',
        body: 'First draft.',
        createdByType: 'agent',
        createdById: 'agent:test',
      },
      {
        orgId,
        documentId: helpDocIds[0]!,
        version: 2,
        title: 'Help article 0',
        body: 'Body 0',
        createdByType: 'user',
        createdById: ids['user'],
      },
    ]);
    await db.insert(schema.cmsEntryVersions).values([
      {
        orgId,
        entryId: ids['hello'],
        version: 1,
        status: 'draft',
        data: { title: 'Hei', body: 'Velkommen.' },
        createdByType: 'agent',
        createdById: 'agent:test',
      },
      {
        orgId,
        entryId: ids['hello'],
        version: 2,
        status: 'published',
        data: { title: 'Hei verden', body: 'Velkommen til butikken.' },
        createdByType: 'user',
        createdById: ids['user'],
      },
    ]);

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

    it('searches knowledge by part of a word and keeps hidden spaces out', async () => {
      const body = await getJson<{ items: (DocRow & { excerpt: string | null })[] }>(
        '/v1/kb/documents/search?q=artic',
      );
      expect(body.items.map((d) => d.id).sort()).toEqual([...helpDocIds].sort());
      const prompt = await getJson<{ items: DocRow[] }>('/v1/kb/documents/search?q=prompt');
      expect(prompt.items).toEqual([]);
      const nonsense = await getJson<{ items: DocRow[] }>('/v1/kb/documents/search?q=zqxv');
      expect(nonsense.items).toEqual([]);
      const scoped = await getJson<{ items: DocRow[] }>(
        `/v1/kb/documents/search?q=prompt&spaceId=${ids['runtime']}`,
      );
      expect(scoped.items.map((d) => d.id)).toEqual([ids['prompt']]);
      const pending = await getJson<{ items: DocRow[] }>(
        `/v1/kb/documents/search?q=pending&spaceId=${ids['inbox']}`,
      );
      expect(pending.items).toEqual([]);
    });

    it('answers a one-letter search with no hits', async () => {
      const body = await getJson<{ items: DocRow[] }>('/v1/kb/documents/search?q=a');
      expect(body.items).toEqual([]);
    });

    it('says who last changed a document, by name for a person and as agent otherwise', async () => {
      await db
        .update(schema.kbDocuments)
        .set({ updatedByType: 'user', updatedById: ids['user']! })
        .where(eq(schema.kbDocuments.id, helpDocIds[0]!));
      await db
        .update(schema.kbDocuments)
        .set({ updatedByType: 'agent', updatedById: 'agent_curator' })
        .where(eq(schema.kbDocuments.id, helpDocIds[1]!));
      type Doc = { id: string; updatedBy: { type: string; name: string | null } };
      const person = await getJson<Doc>(`/v1/kb/documents/${helpDocIds[0]}`);
      expect(person.updatedBy).toEqual({ type: 'user', name: 'Kari Nordmann' });
      const agent = await getJson<Doc>(`/v1/kb/documents/${helpDocIds[1]}`);
      expect(agent.updatedBy).toEqual({ type: 'agent', name: null });
    });

    it('lists document versions newest first with who made them, without the body', async () => {
      const { versions } = await getJson<{
        versions: { version: number; authorType: string; authorName: string | null }[];
      }>(`/v1/kb/documents/${helpDocIds[0]}/versions`);
      expect(versions).toEqual([
        expect.objectContaining({ version: 2, authorType: 'user', authorName: 'Kari Nordmann' }),
        expect.objectContaining({ version: 1, authorType: 'agent', authorName: null }),
      ]);
      expect(versions[0]).not.toHaveProperty('body');

      const first = await getJson<{ version: number; body: string }>(
        `/v1/kb/documents/${helpDocIds[0]}/versions/1`,
      );
      expect(first).toMatchObject({ version: 1, body: 'First draft.' });

      const missing = await get(`/v1/kb/documents/${helpDocIds[0]}/versions/9`);
      expect(missing.status).toBe(404);
      expect(((await missing.json()) as { code?: string }).code).toBe('kb_not_found');
    });

    it('answers a missing document with a coded 404', async () => {
      const res = await get('/v1/kb/documents/kbd_missing');
      expect(res.status).toBe(404);
      expect(((await res.json()) as { code?: string }).code).toBe('kb_not_found');
    });
  });

  describe('CMS', () => {
    interface EntryRow {
      id: string;
      title: string;
      status: string;
      locale: string;
      collectionName: string;
    }

    it('counts entries per collection, status and locale', async () => {
      const body = await getJson<{
        collections: { slug: string; total: number; counts: Record<string, number> }[];
        locales: { code: string; entryCount: number; isDefault: boolean }[];
      }>('/v1/cms/collections');
      expect(body.collections).toEqual([
        expect.objectContaining({
          slug: 'articles',
          total: 3,
          counts: { draft: 2, published: 1, scheduled: 0, archived: 0 },
        }),
      ]);
      expect(body.locales.map((l) => [l.code, l.entryCount, l.isDefault])).toEqual([
        ['nb', 2, true],
        ['en', 1, false],
      ]);
    });

    it('lists entries with a derived title and filters by status, locale and collection', async () => {
      const all = await getJson<Page<EntryRow>>('/v1/cms/entries');
      expect(all.items).toHaveLength(3);
      expect(all.items.find((e) => e.id === ids['hello'])).toMatchObject({
        title: 'Hei verden',
        collectionName: 'Articles',
      });
      expect(all.items[0]).not.toHaveProperty('data');

      const drafts = await getJson<Page<EntryRow>>('/v1/cms/entries?status=draft');
      expect(drafts.items.map((e) => e.id).sort()).toEqual([ids['helloEn'], ids['second']].sort());

      const english = await getJson<Page<EntryRow>>('/v1/cms/entries?locale=en');
      expect(english.items.map((e) => e.id)).toEqual([ids['helloEn']]);

      const scoped = await getJson<Page<EntryRow>>(
        `/v1/cms/entries?collectionId=${ids['collection']}&limit=2`,
      );
      expect(scoped.items).toHaveLength(2);
      expect(scoped.nextCursor).not.toBeNull();
      const rest = await getJson<Page<EntryRow>>(
        `/v1/cms/entries?collectionId=${ids['collection']}&limit=2&cursor=${scoped.nextCursor}`,
      );
      expect(rest.items).toHaveLength(1);
      expect(rest.nextCursor).toBeNull();
    });

    it('rejects an unknown status and a malformed cursor with coded 400s', async () => {
      const status = await get('/v1/cms/entries?status=deleted');
      expect(status.status).toBe(400);
      expect(((await status.json()) as { code?: string }).code).toBe('cms_invalid');
      const cursor = await get('/v1/cms/entries?cursor=nope');
      expect(cursor.status).toBe(400);
      expect(((await cursor.json()) as { code?: string }).code).toBe('cms_invalid_cursor');
    });

    it('returns an entry with its fields, live link and translations', async () => {
      const entry = await getJson<{
        title: string;
        collectionName: string;
        fields: { name: string }[];
        data: Record<string, unknown>;
        liveUrl: string | null;
        translations: { id: string; locale: string; title: string; isDefaultLocale: boolean }[];
      }>(`/v1/cms/entries/${ids['hello']}`);
      expect(entry.title).toBe('Hei verden');
      expect(entry.collectionName).toBe('Articles');
      expect(entry.fields.map((f) => f.name)).toEqual(['title', 'body']);
      expect(entry.data).toMatchObject({ body: 'Velkommen til butikken.' });
      expect(entry.liveUrl).toBe('https://acme.example.com/nb/hello');
      expect(entry.translations.map((t) => [t.locale, t.title, t.isDefaultLocale])).toEqual([
        ['en', 'Hello world', false],
        ['nb', 'Hei verden', true],
      ]);
    });

    it('names the title field and who last changed the entry', async () => {
      await db
        .update(schema.cmsEntries)
        .set({ updatedByType: 'user', updatedById: ids['user']! })
        .where(eq(schema.cmsEntries.id, ids['hello']!));
      const entry = await getJson<{
        titleFieldName: string | null;
        updatedBy: { type: string; name: string | null };
      }>(`/v1/cms/entries/${ids['hello']}`);
      expect(entry.titleFieldName).toBe('title');
      expect(entry.updatedBy).toEqual({ type: 'user', name: 'Kari Nordmann' });
    });

    it('searches entries by part of a word with an excerpt, inside the active filters', async () => {
      const body = await getJson<{ items: (EntryRow & { excerpt: string | null })[] }>(
        '/v1/cms/entries/search?q=velkom',
      );
      expect(body.items.map((e) => e.id)).toEqual([ids['hello']]);
      expect(body.items[0]!.excerpt).toContain('Velkommen til butikken.');
      const drafts = await getJson<{ items: EntryRow[] }>(
        '/v1/cms/entries/search?q=velkom&status=draft',
      );
      expect(drafts.items).toEqual([]);
      const short = await getJson<{ items: EntryRow[] }>('/v1/cms/entries/search?q=h');
      expect(short.items).toEqual([]);
    });

    it('lists entry versions with status and author, and returns one version with its data', async () => {
      const { versions } = await getJson<{
        versions: { version: number; status: string; authorName: string | null }[];
      }>(`/v1/cms/entries/${ids['hello']}/versions`);
      expect(versions.map((v) => [v.version, v.status, v.authorName])).toEqual([
        [2, 'published', 'Kari Nordmann'],
        [1, 'draft', null],
      ]);
      expect(versions[0]).not.toHaveProperty('data');

      const first = await getJson<{ data: Record<string, unknown> }>(
        `/v1/cms/entries/${ids['hello']}/versions/1`,
      );
      expect(first.data).toEqual({ title: 'Hei', body: 'Velkommen.' });

      const missing = await get(`/v1/cms/entries/${ids['hello']}/versions/9`);
      expect(missing.status).toBe(404);
      expect(((await missing.json()) as { code?: string }).code).toBe('cms_not_found');
    });

    it('lists uploaded assets with kind, thumbnail and how many entries use them', async () => {
      const page = await getJson<{
        items: { id: string; kind: string; thumbnailUrl: string | null; usageCount: number }[];
        nextCursor: string | null;
      }>('/v1/cms/assets');
      const byId = new Map(page.items.map((a) => [a.id, a]));
      expect(byId.has(ids['pendingAsset']!)).toBe(false);
      expect(byId.get(ids['photo']!)).toMatchObject({
        kind: 'image',
        thumbnailUrl: 'https://cdn.example.com/k-320.webp',
        usageCount: 2,
      });
      expect(byId.get(ids['manual']!)).toMatchObject({ kind: 'document', thumbnailUrl: null, usageCount: 0 });

      const docs = await getJson<{ items: { id: string }[] }>('/v1/cms/assets?kind=document');
      expect(docs.items.map((a) => a.id)).toEqual([ids['manual']]);
      const named = await getJson<{ items: { id: string }[] }>('/v1/cms/assets?q=open%20kit');
      expect(named.items.map((a) => a.id)).toEqual([ids['photo']]);

      const first = await getJson<{ items: { id: string }[]; nextCursor: string | null }>(
        '/v1/cms/assets?limit=1',
      );
      expect(first.items).toHaveLength(1);
      const rest = await getJson<{ items: { id: string }[]; nextCursor: string | null }>(
        `/v1/cms/assets?limit=1&cursor=${first.nextCursor}`,
      );
      expect(rest.items[0]!.id).not.toBe(first.items[0]!.id);
      expect(rest.nextCursor).toBeNull();

      const bad = await get('/v1/cms/assets?kind=spreadsheet');
      expect(bad.status).toBe(400);
    });

    it('shows where an asset is used, with entry title, collection and locale', async () => {
      const detail = await getJson<{
        variants: { width: number }[];
        usedIn: { entryId: string; title: string; collectionName: string; locale: string; fieldName: string }[];
      }>(`/v1/cms/assets/${ids['photo']}`);
      expect(detail.variants.map((v) => v.width)).toEqual([320, 1280]);
      expect(detail.usedIn.map((u) => [u.title, u.fieldName, u.locale, u.collectionName])).toEqual([
        ['Andre artikkel', 'cover', 'nb', 'Articles'],
        ['Hei verden', 'cover', 'nb', 'Articles'],
        ['Hei verden', 'gallery', 'nb', 'Articles'],
      ]);

      for (const missing of [ids['pendingAsset'], 'cma_missing']) {
        const res = await get(`/v1/cms/assets/${missing}`);
        expect(res.status).toBe(404);
        expect(((await res.json()) as { code?: string }).code).toBe('cms_not_found');
      }
    });

    it('pages by translation group so an article and its translations stay on one page', async () => {
      type Row = { id: string; translationGroupId: string; locale: string };
      const first = await getJson<{ items: Row[]; nextCursor: string | null }>(
        '/v1/cms/entries?group=translation&limit=1',
      );
      expect(first.nextCursor).not.toBeNull();
      const second = await getJson<{ items: Row[]; nextCursor: string | null }>(
        `/v1/cms/entries?group=translation&limit=1&cursor=${first.nextCursor}`,
      );
      expect(second.nextCursor).toBeNull();
      const pages = [first.items, second.items].map((items) => items.map((r) => r.id).sort());
      expect(pages).toContainEqual([ids['hello'], ids['helloEn']].sort());
      expect(pages).toContainEqual([ids['second']]);
      for (const items of [first.items, second.items]) {
        expect(new Set(items.map((r) => r.translationGroupId)).size).toBe(1);
      }

      const drafts = await getJson<{ items: Row[] }>('/v1/cms/entries?group=translation&status=draft');
      expect(drafts.items.map((r) => r.id).sort()).toEqual([ids['helloEn'], ids['second']].sort());

      const english = await getJson<{ items: Row[] }>('/v1/cms/entries?group=translation&locale=en');
      expect(english.items.map((r) => r.id)).toEqual([ids['helloEn']]);

      const bad = await get('/v1/cms/entries?group=translation&cursor=nope!');
      expect(bad.status).toBe(400);
    });

    it('answers a missing entry with a coded 404', async () => {
      const res = await get('/v1/cms/entries/cme_missing');
      expect(res.status).toBe(404);
      expect(((await res.json()) as { code?: string }).code).toBe('cms_not_found');
    });

    it('requires a session instead of falling through to the public delivery routes', async () => {
      for (const path of [
        '/v1/cms/entries/cme_missing',
        '/v1/cms/entries',
        '/v1/cms/entries/search?q=velkom',
        '/v1/cms/collections',
        '/v1/cms/assets',
        '/v1/cms/assets/cma_missing',
      ]) {
        const res = await fetch(`${baseUrl}${path}`);
        expect(res.status).toBe(401);
      }
    });
  });
});
