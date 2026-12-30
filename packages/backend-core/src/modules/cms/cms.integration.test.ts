import 'reflect-metadata';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import type { AddressInfo } from 'node:net';
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { buildApiKey, hashSecret, keyPrefix, signPreviewToken } from '@getmunin/core';
import { createDb, runMigrations, schema } from '@getmunin/db';
import { sql } from 'drizzle-orm';
import sharp from 'sharp';
import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createApp } from '../../bootstrap-app.ts';
import { AppModule } from '../../app.module.ts';
import { CmsScheduleWorker } from './cms.schedule.worker.ts';
import { VARIANT_LADDER_VERSION } from './cms.variants.ts';

const TEST_URL = process.env.TEST_DATABASE_URL;
const skipReason = TEST_URL
  ? null
  : 'Set TEST_DATABASE_URL to a Postgres URL to run CMS integration tests.';

(skipReason ? describe.skip : describe)('CMS integration: admin authoring + public delivery', () => {
  let app: INestApplication;
  let baseUrl: string;
  let db: ReturnType<typeof createDb>;
  let orgId: string;
  let adminKey: string;
  let endUserToken: string;
  let storageDir: string;

  beforeAll(async () => {
    process.env.MUNIN_AUTH_SECRET ??= 'test-secret-do-not-use-in-prod';
    process.env.MUNIN_KEY_PEPPER ??= 'test-pepper';
    process.env.MUNIN_EMBEDDING_PROVIDER = 'stub';
    process.env.MUNIN_MAIL_PROVIDER = 'stub';
    process.env.MUNIN_WEBHOOK_WORKER_DISABLED = '1';
    process.env.MUNIN_CMS_SCHEDULE_WORKER_DISABLED = '1';
    process.env.MUNIN_STORAGE_PROVIDER = 'local';
    storageDir = await mkdtemp(join(tmpdir(), 'munin-cms-test-'));
    process.env.MUNIN_STORAGE_LOCAL_PATH = storageDir;
    process.env.MUNIN_STORAGE_LOCAL_BASE_URL = 'http://127.0.0.1:0/static/assets';

    await runMigrations(TEST_URL!);

    const appUrl = TEST_URL!.replace(/(postgres(?:ql)?:\/\/)[^:@]+:[^@]+@/, '$1munin_app:munin_app@');
    process.env.DATABASE_URL = appUrl;

    db = createDb(TEST_URL!, { serviceRole: true });
    await db.execute(sql`SELECT set_config('app.bypass_rls', 'on', false)`);

    const [org] = await db
      .insert(schema.orgs)
      .values({ name: 'CMS IT Org' })
      .returning();
    orgId = org!.id;

    adminKey = buildApiKey('admin');
    await db.insert(schema.apiKeys).values({
      orgId,
      type: 'admin',
      name: 'cms-it-admin',
      keyHash: hashSecret(adminKey),
      keyPrefix: keyPrefix(adminKey),
      scopes: ['*'],
    });

    const [eu] = await db
      .insert(schema.endUsers)
      .values({ orgId, externalId: 'eu-1', name: 'Alice' })
      .returning();
    endUserToken = buildApiKey('dlg');
    await db.insert(schema.tokens).values({
      orgId,
      type: 'delegated_end_user',
      tokenHash: hashSecret(endUserToken),
      scopes: ['cms:read'],
      audiences: ['self_service'],
      endUserId: eu!.id,
      expiresAt: new Date(Date.now() + 60 * 60 * 1000),
    });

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
      await db.delete(schema.orgs).where(sql`id = ${orgId}`);
    }
    if (storageDir) await rm(storageDir, { recursive: true, force: true });
  });

  async function withClient<T>(token: string, fn: (c: Client) => Promise<T>): Promise<T> {
    const transport = new StreamableHTTPClientTransport(new URL(`${baseUrl}/mcp`), {
      requestInit: { headers: { Authorization: `Bearer ${token}` } },
    });
    const c = new Client({ name: 'munin-it', version: '0.0.0' });
    await c.connect(transport);
    try {
      return await fn(c);
    } finally {
      await transport.close();
      await c.close();
    }
  }

  it('admin creates locale + collection → publish entry → fetched anonymously over delivery API', async () => {
    await withClient(adminKey, async (c) => {
      await c.callTool({
        name: 'cms_create_locale',
        arguments: { code: 'en', name: 'English', isDefault: true },
      });
      await c.callTool({
        name: 'cms_create_collection',
        arguments: {
          name: 'Pages',
          slug: 'pages',
          fields: [
            { name: 'title', type: 'text', required: true },
            { name: 'slug', type: 'text', required: true },
            { name: 'body', type: 'markdown' },
            { name: 'hero_image', type: 'asset' },
            { name: 'published_at', type: 'datetime' },
          ],
        },
      });

      const collections = parseToolResult<Array<{ id: string; slug: string; fields: unknown[] }>>(
        await c.callTool({ name: 'cms_list_collections', arguments: {} }),
      );
      expect(collections.find((c) => c.slug === 'pages')).toBeTruthy();

      const entry = parseToolResult<{ id: string; slug: string; version: number; status: string }>(
        await c.callTool({
          name: 'cms_create_entry',
          arguments: {
            collection: 'pages',
            slug: 'hello-world',
            data: { title: 'Hello, world', slug: 'hello-world', body: 'Welcome to Munin.' },
            status: 'published',
          },
        }),
      );
      expect(entry.status).toBe('published');
    });

    const single = await fetchUntil(
      `${baseUrl}/v1/cms/${orgId}/pages/hello-world`,
      (r) => r.status === 200,
    );
    expect(single.status).toBe(200);
    expect(single.headers.get('etag')).toBeTruthy();
    const singleJson = (await single.json()) as { slug: string; data: Record<string, unknown> };
    expect(singleJson.slug).toBe('hello-world');
    expect(singleJson.data.title).toBe('Hello, world');

    const cached = await fetch(`${baseUrl}/v1/cms/${orgId}/pages/hello-world`, {
      headers: { 'if-none-match': single.headers.get('etag')! },
    });
    expect(cached.status).toBe(304);

    const list = await fetch(`${baseUrl}/v1/cms/${orgId}/pages`);
    expect(list.status).toBe(200);
    const listJson = (await list.json()) as { items: Array<{ slug: string }> };
    expect(listJson.items.find((i) => i.slug === 'hello-world')).toBeTruthy();
  }, 30_000);

  describe('paging through a delivery list', () => {
    type ListPage = { items: Array<{ slug: string }>; nextCursor: string | null };
    const ENTRY_COUNT = 103;
    const TIED_FROM = 98;

    function slugAt(index: number) {
      return `paged-${String(index).padStart(3, '0')}`;
    }

    beforeAll(async () => {
      const [collection] = await db
        .insert(schema.cmsCollections)
        .values({
          orgId,
          name: 'Paged',
          slug: 'paged',
          fields: [{ name: 'title', type: 'text', required: true }],
        })
        .returning();
      const newest = Date.UTC(2026, 0, 1);
      await db.insert(schema.cmsEntries).values(
        Array.from({ length: ENTRY_COUNT }, (_, index) => ({
          orgId,
          collectionId: collection!.id,
          slug: slugAt(index),
          locale: 'en',
          status: 'published',
          data: { title: `Entry ${index}` },
          contentHash: `paged-${index}`,
          publishedAt: new Date(newest - Math.min(index, TIED_FROM) * 60_000),
          createdByType: 'system',
          createdById: 'test',
          updatedByType: 'system',
          updatedById: 'test',
        })),
      );
    });

    async function listPage(query: string): Promise<ListPage> {
      const res = await fetch(`${baseUrl}/v1/cms/${orgId}/paged?${query}`);
      expect(res.status).toBe(200);
      return (await res.json()) as ListPage;
    }

    it('caps a page at 100 and reaches entries tied with the last one through nextCursor', async () => {
      const first = await listPage('locale=en&limit=200');
      expect(first.items).toHaveLength(100);
      expect(first.nextCursor).not.toBeNull();

      const second = await listPage(`locale=en&limit=200&cursor=${first.nextCursor}`);
      expect(second.items).toHaveLength(ENTRY_COUNT - 100);
      expect(second.nextCursor).toBeNull();

      const slugs = [...first.items, ...second.items].map((item) => item.slug);
      expect([...slugs].sort()).toEqual(
        Array.from({ length: ENTRY_COUNT }, (_, index) => slugAt(index)),
      );
      expect(slugs.slice(0, TIED_FROM)).toEqual(
        Array.from({ length: TIED_FROM }, (_, index) => slugAt(index)),
      );
    });

    it('reports no next page when the last page is exactly full', async () => {
      const lastFull = await listPage(
        `locale=en&limit=10&before=${new Date(Date.UTC(2026, 0, 1) - 88 * 60_000 + 1).toISOString()}`,
      );
      expect(lastFull.items).toHaveLength(10);
      expect(lastFull.nextCursor).not.toBeNull();

      const rest = await listPage(`locale=en&limit=5&cursor=${lastFull.nextCursor}`);
      expect(rest.items).toHaveLength(5);
      expect(rest.nextCursor).toBeNull();
    });

    it('rejects a cursor it did not issue', async () => {
      const res = await fetch(`${baseUrl}/v1/cms/${orgId}/paged?cursor=nope`);
      expect(res.status).toBe(400);
      expect(await res.text()).toContain('cms_invalid_cursor');
    });

    it('changes the etag when a page goes from having a next page to being the last', async () => {
      const newest = slugAt(0);
      const url = `${baseUrl}/v1/cms/${orgId}/paged?locale=en&limit=1&before=${new Date(Date.UTC(2026, 0, 1) + 1).toISOString()}`;
      const withMore = await fetch(url);
      const withMoreEtag = withMore.headers.get('etag')!;
      expect(((await withMore.json()) as ListPage).nextCursor).not.toBeNull();

      await db.execute(
        sql`update cms_entries set status = 'archived' where org_id = ${orgId} and slug like 'paged-%' and slug <> ${newest}`,
      );
      const alone = await fetch(url, { headers: { 'if-none-match': withMoreEtag } });
      expect(alone.status).toBe(200);
      const page = (await alone.json()) as ListPage;
      expect(page.items.map((item) => item.slug)).toEqual([newest]);
      expect(page.nextCursor).toBeNull();
    });
  });

  it('drafts are NOT visible on the delivery API; cms_search_entries admin sees them; public search hides them', async () => {
    await withClient(adminKey, async (c) => {
      await c.callTool({
        name: 'cms_create_entry',
        arguments: {
          collection: 'pages',
          slug: 'draft-only',
          data: { title: 'Secret draft', slug: 'draft-only', body: 'Draft body.' },
          status: 'draft',
        },
      });

      const adminHits = parseToolResult<Array<{ slug: string }>>(
        await c.callTool({
          name: 'cms_search_entries',
          arguments: { query: 'secret', collection: 'pages' },
        }),
      );
      expect(adminHits.find((h) => h.slug === 'draft-only')).toBeTruthy();
    });

    const search = await fetch(
      `${baseUrl}/v1/cms/${orgId}/search?q=${encodeURIComponent('secret')}&collection=pages`,
    );
    expect(search.status).toBe(200);
    const hits = (await search.json()) as Array<{ slug: string }>;
    expect(hits.find((h) => h.slug === 'draft-only')).toBeFalsy();

    const fetched = await fetch(`${baseUrl}/v1/cms/${orgId}/pages/draft-only`);
    expect(fetched.status).toBe(404);
  }, 30_000);

  it('admin drafts route is not shadowed by the public delivery wildcard', async () => {
    let draftId = '';
    await withClient(adminKey, async (c) => {
      const created = parseToolResult<{ id: string }>(
        await c.callTool({
          name: 'cms_create_entry',
          arguments: {
            collection: 'pages',
            slug: 'draft-for-review',
            data: { title: 'Pending review', slug: 'draft-for-review', body: 'Body.' },
            status: 'draft',
          },
        }),
      );
      draftId = created.id;
    });

    const anon = await fetch(`${baseUrl}/v1/cms/drafts/${draftId}`);
    expect(anon.status).toBe(401);

    const authed = await fetch(`${baseUrl}/v1/cms/drafts/${draftId}`, {
      headers: { Authorization: `Bearer ${adminKey}` },
    });
    expect(authed.status).toBe(200);
    const body = (await authed.json()) as { id: string; status: string };
    expect(body.id).toBe(draftId);
    expect(body.status).toBe('draft');
  }, 30_000);

  it('preview: a signed link exposes exactly one draft on the delivery API; bad tokens never fall back to published', async () => {
    let draftId = '';
    await withClient(adminKey, async (c) => {
      const created = parseToolResult<{ id: string }>(
        await c.callTool({
          name: 'cms_create_entry',
          arguments: {
            collection: 'pages',
            slug: 'preview-draft',
            data: { title: 'Preview me', slug: 'preview-draft', body: 'Draft body.' },
            status: 'draft',
          },
        }),
      );
      draftId = created.id;
    });

    const anonMint = await fetch(`${baseUrl}/v1/cms/drafts/${draftId}/preview-link`, {
      method: 'POST',
    });
    expect(anonMint.status).toBe(401);

    const mint = await fetch(`${baseUrl}/v1/cms/drafts/${draftId}/preview-link`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminKey}`, 'content-type': 'application/json' },
      body: '{}',
    });
    expect(mint.status).toBe(200);
    const link = (await mint.json()) as {
      url: string | null;
      deliveryUrl: string;
      token: string;
      expiresAt: string;
    };
    expect(link.url).toBeNull();
    expect(link.token).toMatch(/^pv1\./);
    expect(link.deliveryUrl).toContain(`/v1/cms/${orgId}/pages/preview-draft?locale=en&preview=`);

    const hidden = await fetch(`${baseUrl}/v1/cms/${orgId}/pages/preview-draft`);
    expect(hidden.status).toBe(404);

    const previewUrl = `${baseUrl}/v1/cms/${orgId}/pages/preview-draft?locale=en&preview=${link.token}`;
    const preview = await fetchUntil(previewUrl, (r) => r.status === 200);
    expect(preview.status).toBe(200);
    expect(preview.headers.get('cache-control')).toBe('no-store');
    const previewJson = (await preview.json()) as {
      slug: string;
      status: string;
      data: Record<string, unknown>;
    };
    expect(previewJson.slug).toBe('preview-draft');
    expect(previewJson.status).toBe('draft');
    expect(previewJson.data.title).toBe('Preview me');

    const conditional = await fetch(previewUrl, { headers: { 'if-none-match': '"anything"' } });
    expect(conditional.status).toBe(200);

    const flipped = link.token.slice(0, -1) + (link.token.endsWith('0') ? '1' : '0');
    const tampered = await fetch(
      `${baseUrl}/v1/cms/${orgId}/pages/preview-draft?preview=${flipped}`,
    );
    expect(tampered.status).toBe(403);
    const garbage = await fetch(`${baseUrl}/v1/cms/${orgId}/pages/preview-draft?preview=garbage`);
    expect(garbage.status).toBe(403);

    const expiredToken = signPreviewToken(
      { orgId, entryId: draftId, issuedAt: Math.floor(Date.now() / 1000) - 2 * 60 * 60 },
      process.env.MUNIN_KEY_PEPPER,
    );
    const expired = await fetch(
      `${baseUrl}/v1/cms/${orgId}/pages/preview-draft?preview=${expiredToken}`,
    );
    expect(expired.status).toBe(403);

    const foreignToken = signPreviewToken(
      { orgId: 'org_other', entryId: draftId },
      process.env.MUNIN_KEY_PEPPER,
    );
    const foreign = await fetch(
      `${baseUrl}/v1/cms/${orgId}/pages/preview-draft?preview=${foreignToken}`,
    );
    expect(foreign.status).toBe(403);

    const wrongSlug = await fetch(
      `${baseUrl}/v1/cms/${orgId}/pages/hello-world?preview=${link.token}`,
    );
    expect(wrongSlug.status).toBe(404);

    const wrongLocale = await fetch(
      `${baseUrl}/v1/cms/${orgId}/pages/preview-draft?locale=es&preview=${link.token}`,
    );
    expect(wrongLocale.status).toBe(404);
  }, 30_000);

  it('preview: previewUrl template substitution, invalid templates, MCP tool, and draft refs in _refs', async () => {
    let sourceId = '';
    let targetId = '';
    await withClient(adminKey, async (c) => {
      await c.callTool({
        name: 'cms_create_collection',
        arguments: {
          name: 'Preview notes',
          slug: 'preview-notes',
          fields: [
            { name: 'title', type: 'text', required: true },
            { name: 'related', type: 'reference', options: { targetCollection: 'preview-notes' } },
          ],
        },
      });
      const target = parseToolResult<{ id: string }>(
        await c.callTool({
          name: 'cms_create_entry',
          arguments: {
            collection: 'preview-notes',
            slug: 'target-draft',
            data: { title: 'Target draft' },
            status: 'draft',
          },
        }),
      );
      targetId = target.id;
      const source = parseToolResult<{ id: string }>(
        await c.callTool({
          name: 'cms_create_entry',
          arguments: {
            collection: 'preview-notes',
            slug: 'source-draft',
            data: { title: 'Source draft', related: targetId },
            status: 'draft',
          },
        }),
      );
      sourceId = source.id;

      await c.callTool({
        name: 'cms_update_collection',
        arguments: {
          idOrSlug: 'preview-notes',
          patch: {
            settings: {
              previewUrl: 'https://site.example/api/preview?token={token}&slug={slug}&locale={locale}&c={collection}',
            },
          },
        },
      });

      const minted = parseToolResult<{ url: string | null; token: string }>(
        await c.callTool({ name: 'cms_get_preview_link', arguments: { id: sourceId } }),
      );
      expect(minted.url).toBe(
        `https://site.example/api/preview?token=${encodeURIComponent(minted.token)}&slug=source-draft&locale=en&c=preview-notes`,
      );

      const withRefs = await fetchUntil(
        `${baseUrl}/v1/cms/${orgId}/preview-notes/source-draft?preview=${minted.token}&include=references`,
        (r) => r.status === 200,
      );
      const refsJson = (await withRefs.json()) as {
        data: { related: { id: string; data: { title: string } } };
      };
      expect(refsJson.data.related).toMatchObject({
        id: targetId,
        data: { title: 'Target draft' },
      });

      await c.callTool({
        name: 'cms_update_collection',
        arguments: {
          idOrSlug: 'preview-notes',
          patch: { settings: { previewUrl: 'notaurl-{token}' } },
        },
      });
    });

    const badTemplate = await fetch(`${baseUrl}/v1/cms/drafts/${sourceId}/preview-link`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminKey}`, 'content-type': 'application/json' },
      body: '{}',
    });
    expect(badTemplate.status).toBe(400);
  }, 30_000);

  it('schedule worker promotes due scheduled entries', async () => {
    let entryId = '';
    let entryVersion = 0;
    await withClient(adminKey, async (c) => {
      const created = parseToolResult<{ id: string; version: number }>(
        await c.callTool({
          name: 'cms_create_entry',
          arguments: {
            collection: 'pages',
            slug: 'scheduled-page',
            data: { title: 'Scheduled', slug: 'scheduled-page', body: 'Body.' },
          },
        }),
      );
      entryId = created.id;
      const scheduledAt = new Date(Date.now() + 1000).toISOString();
      const scheduled = parseToolResult<{ status: string; version: number }>(
        await c.callTool({
          name: 'cms_schedule_publish',
          arguments: { id: entryId, ifVersion: created.version, scheduledAt },
        }),
      );
      expect(scheduled.status).toBe('scheduled');
      entryVersion = scheduled.version;
    });

    await db
      .update(schema.cmsEntries)
      .set({ scheduledAt: new Date(Date.now() - 1000) })
      .where(sql`id = ${entryId}`);
    const worker = app.get(CmsScheduleWorker);
    const result = await worker.tick();
    expect(result.promoted).toBe(1);

    const fetched = await fetch(`${baseUrl}/v1/cms/${orgId}/pages/scheduled-page`);
    expect(fetched.status).toBe(200);
    void entryVersion;
  }, 30_000);

  it('delivery: a locale-specific draft is 404; published siblings in another locale are not silently substituted', async () => {
    await withClient(adminKey, async (c) => {
      await c.callTool({
        name: 'cms_create_locale',
        arguments: { code: 'es', name: 'Spanish' },
      });
      await c.callTool({
        name: 'cms_create_entry',
        arguments: {
          collection: 'pages',
          slug: 'localized',
          locale: 'en',
          data: { title: 'EN', slug: 'localized', body: 'English body.' },
          status: 'published',
        },
      });
      await c.callTool({
        name: 'cms_create_entry',
        arguments: {
          collection: 'pages',
          slug: 'localized',
          locale: 'es',
          data: { title: 'ES', slug: 'localized', body: 'Cuerpo español.' },
          status: 'draft',
        },
      });
    });

    const noLocale = await fetch(`${baseUrl}/v1/cms/${orgId}/pages/localized`);
    expect(noLocale.status).toBe(200);
    expect(((await noLocale.json()) as { locale: string }).locale).toBe('en');

    const esQuery = await fetch(`${baseUrl}/v1/cms/${orgId}/pages/localized?locale=es`);
    expect(esQuery.status).toBe(404);

    const enQuery = await fetch(`${baseUrl}/v1/cms/${orgId}/pages/localized?locale=en`);
    expect(enQuery.status).toBe(200);
    expect(((await enQuery.json()) as { locale: string }).locale).toBe('en');
  }, 30_000);

  it('locale variants keep their own slugs, stay linked through the translation group, and surface as _locales on both the entry and list endpoints', async () => {
    const { en, nb } = await withClient(adminKey, async (c) => {
      await c.callTool({ name: 'cms_create_locale', arguments: { code: 'nb', name: 'Norsk' } });
      const enEntry = parseToolResult<{ id: string; translationGroupId: string }>(
        await c.callTool({
          name: 'cms_create_entry',
          arguments: {
            collection: 'pages',
            slug: 'spring-launch',
            locale: 'en',
            data: { title: 'Spring Launch', slug: 'spring-launch', body: 'English body.' },
            status: 'published',
          },
        }),
      );
      const nbEntry = parseToolResult<{ id: string; translationGroupId: string; slug: string }>(
        await c.callTool({
          name: 'cms_create_entry',
          arguments: {
            collection: 'pages',
            slug: 'varlansering',
            locale: 'nb',
            translationOf: enEntry.id,
            data: { title: 'Vårlansering', slug: 'varlansering', body: 'Norsk brødtekst.' },
            status: 'published',
          },
        }),
      );
      return { en: enEntry, nb: nbEntry };
    });

    expect(nb.slug).toBe('varlansering');
    expect(nb.translationGroupId).toBe(en.translationGroupId);

    const translations = await withClient(adminKey, async (c) =>
      parseToolResult<{
        translationGroupId: string;
        translations: Array<{
          id: string;
          locale: string;
          slug: string;
          status: string;
          updatedAt: string;
        }>;
      }>(
        await c.callTool({
          name: 'cms_list_entry_translations',
          arguments: { entryId: en.id },
        }),
      ),
    );
    expect(
      translations.translations.map((t) => ({
        id: t.id,
        locale: t.locale,
        slug: t.slug,
        status: t.status,
      })),
    ).toEqual([
      { id: en.id, locale: 'en', slug: 'spring-launch', status: 'published' },
      { id: nb.id, locale: 'nb', slug: 'varlansering', status: 'published' },
    ]);
    expect(translations.translations.every((t) => typeof t.updatedAt === 'string')).toBe(true);

    const delivered = await fetch(`${baseUrl}/v1/cms/${orgId}/pages/varlansering?locale=nb`);
    expect(delivered.status).toBe(200);
    const body = (await delivered.json()) as {
      slug: string;
      locale: string;
      _locales: Array<{ locale: string; slug: string }>;
    };
    expect(body.slug).toBe('varlansering');
    expect(body._locales).toEqual([
      { locale: 'en', slug: 'spring-launch' },
      { locale: 'nb', slug: 'varlansering' },
    ]);

    const listed = await fetch(`${baseUrl}/v1/cms/${orgId}/pages?locale=nb`);
    expect(listed.status).toBe(200);
    const listBody = (await listed.json()) as {
      items: Array<{ slug: string; _locales?: Array<{ locale: string; slug: string }> }>;
    };
    const listedNb = listBody.items.find((i) => i.slug === 'varlansering');
    expect(listedNb?._locales).toEqual(body._locales);

    const listedEn = await fetch(`${baseUrl}/v1/cms/${orgId}/pages?locale=en`);
    const enItems = ((await listedEn.json()) as {
      items: Array<{ slug: string; _locales?: Array<{ locale: string; slug: string }> }>;
    }).items;
    expect(enItems.find((i) => i.slug === 'spring-launch')?._locales).toEqual([
      { locale: 'en', slug: 'spring-launch' },
      { locale: 'nb', slug: 'varlansering' },
    ]);

    const crossLocale = await fetch(`${baseUrl}/v1/cms/${orgId}/pages/varlansering?locale=en`);
    expect(crossLocale.status).toBe(404);
  }, 30_000);

  it('a second entry for a locale already in the translation group conflicts instead of 500', async () => {
    const conflict = await withClient(adminKey, async (c) => {
      const first = parseToolResult<{ id: string }>(
        await c.callTool({
          name: 'cms_create_entry',
          arguments: {
            collection: 'pages',
            slug: 'group-dup-en',
            locale: 'en',
            data: { title: 'Group dup', slug: 'group-dup-en', body: 'Body.' },
          },
        }),
      );
      return (await c.callTool({
        name: 'cms_create_entry',
        arguments: {
          collection: 'pages',
          slug: 'group-dup-en-other',
          locale: 'en',
          translationOf: first.id,
          data: { title: 'Group dup other', slug: 'group-dup-en-other', body: 'Body.' },
        },
      })) as { isError?: boolean; content?: Array<{ text: string }> };
    });
    expect(conflict.isError).toBe(true);
    expect(conflict.content?.[0]?.text).toContain('cms_translation_conflict');
  }, 30_000);

  it('separately authored entries can be linked and unlinked after the fact', async () => {
    const { first, second } = await withClient(adminKey, async (c) => {
      await c.callTool({ name: 'cms_create_locale', arguments: { code: 'de', name: 'Deutsch' } });
      const a = parseToolResult<{ id: string; translationGroupId: string }>(
        await c.callTool({
          name: 'cms_create_entry',
          arguments: {
            collection: 'pages',
            slug: 'late-link-en',
            locale: 'en',
            data: { title: 'Late link', slug: 'late-link-en', body: 'Body.' },
          },
        }),
      );
      const b = parseToolResult<{ id: string; translationGroupId: string }>(
        await c.callTool({
          name: 'cms_create_entry',
          arguments: {
            collection: 'pages',
            slug: 'spaeter-verlinken',
            locale: 'de',
            data: { title: 'Später verlinken', slug: 'spaeter-verlinken', body: 'Körper.' },
          },
        }),
      );
      return { first: a, second: b };
    });
    expect(second.translationGroupId).not.toBe(first.translationGroupId);

    const linked = await withClient(adminKey, async (c) =>
      parseToolResult<{ translationGroupId: string }>(
        await c.callTool({
          name: 'cms_link_translation',
          arguments: { id: second.id, translationOf: first.id },
        }),
      ),
    );
    expect(linked.translationGroupId).toBe(first.translationGroupId);

    const unlinked = await withClient(adminKey, async (c) =>
      parseToolResult<{ translationGroupId: string }>(
        await c.callTool({ name: 'cms_unlink_translation', arguments: { id: second.id } }),
      ),
    );
    expect(unlinked.translationGroupId).not.toBe(first.translationGroupId);

    const remaining = await withClient(adminKey, async (c) =>
      parseToolResult<{ translations: Array<{ locale: string }> }>(
        await c.callTool({ name: 'cms_list_entry_translations', arguments: { entryId: first.id } }),
      ),
    );
    expect(remaining.translations.map((t) => t.locale)).toEqual(['en']);
  }, 30_000);

  it('delivery: asset fields are expanded inline with publicUrl/mime/altText', async () => {
    const [asset] = await db
      .insert(schema.cmsAssets)
      .values({
        orgId,
        name: 'hero.png',
        mime: 'image/png',
        sizeBytes: 4096,
        storageProvider: 'local',
        storageKey: `cms/${orgId}/it-hero.png`,
        publicUrl: 'https://assets.test/hero.png',
        altText: 'Hero image',
        uploaded: true,
        createdByType: 'user',
        createdById: 'usr_test',
      })
      .returning();
    const assetId = asset!.id;

    await withClient(adminKey, async (c) => {
      await c.callTool({
        name: 'cms_create_entry',
        arguments: {
          collection: 'pages',
          slug: 'with-hero',
          data: {
            title: 'With hero',
            slug: 'with-hero',
            body: 'Body.',
            hero_image: assetId,
          },
          status: 'published',
        },
      });
    });

    const res = await fetchUntil(
      `${baseUrl}/v1/cms/${orgId}/pages/with-hero`,
      (r) => r.status === 200,
    );
    expect(res.status).toBe(200);
    const json = (await res.json()) as { data: { hero_image: unknown } };
    expect(json.data.hero_image).toMatchObject({
      id: assetId,
      publicUrl: 'https://assets.test/hero.png',
      altText: 'Hero image',
      mime: 'image/png',
      sizeBytes: 4096,
    });

    const list = await fetch(`${baseUrl}/v1/cms/${orgId}/pages`);
    const listJson = (await list.json()) as {
      items: Array<{ slug: string; data: { hero_image: unknown } }>;
    };
    const item = listJson.items.find((i) => i.slug === 'with-hero');
    expect(item?.data.hero_image).toMatchObject({ id: assetId });
  }, 30_000);

  it('delivery: pending (not-yet-uploaded) and unknown asset ids surface as null', async () => {
    const [pending] = await db
      .insert(schema.cmsAssets)
      .values({
        orgId,
        name: 'pending.png',
        mime: 'image/png',
        sizeBytes: 100,
        storageProvider: 'local',
        storageKey: `cms/${orgId}/it-pending.png`,
        publicUrl: 'https://assets.test/pending.png',
        uploaded: false,
        createdByType: 'user',
        createdById: 'usr_test',
      })
      .returning();

    await withClient(adminKey, async (c) => {
      await c.callTool({
        name: 'cms_create_entry',
        arguments: {
          collection: 'pages',
          slug: 'with-pending-hero',
          data: {
            title: 'Pending',
            slug: 'with-pending-hero',
            body: 'b',
            hero_image: pending!.id,
          },
          status: 'published',
        },
      });
      const refused = (await c.callTool({
        name: 'cms_create_entry',
        arguments: {
          collection: 'pages',
          slug: 'with-missing-hero',
          data: {
            title: 'Missing',
            slug: 'with-missing-hero',
            body: 'b',
            hero_image: 'cma_nope_does_not_exist',
          },
          status: 'published',
        },
      })) as { isError?: boolean; content?: Array<{ text?: string }> };
      expect(refused.isError).toBe(true);
      expect(refused.content?.[0]?.text).toContain('cms_invalid_reference');
      await c.callTool({
        name: 'cms_create_entry',
        arguments: {
          collection: 'pages',
          slug: 'with-missing-hero',
          data: { title: 'Missing', slug: 'with-missing-hero', body: 'b' },
          status: 'published',
        },
      });
    });
    await db.execute(sql`
      UPDATE cms_entries
      SET data = data || '{"hero_image": "cma_nope_does_not_exist"}'::jsonb
      WHERE org_id = ${orgId} AND slug = 'with-missing-hero'
    `);

    const pendingRes = await fetchUntil(
      `${baseUrl}/v1/cms/${orgId}/pages/with-pending-hero`,
      (r) => r.status === 200,
    );
    expect(((await pendingRes.json()) as { data: { hero_image: unknown } }).data.hero_image).toBeNull();

    const missingRes = await fetchUntil(
      `${baseUrl}/v1/cms/${orgId}/pages/with-missing-hero`,
      (r) => r.status === 200,
    );
    expect(((await missingRes.json()) as { data: { hero_image: unknown } }).data.hero_image).toBeNull();
  }, 30_000);

  it('end-user agent has no cms_* tools (CMS is admin-only)', async () => {
    await withClient(endUserToken, async (c) => {
      const { tools } = await c.listTools();
      const names = tools.map((t) => t.name);
      expect(names.find((n) => n.startsWith('cms_'))).toBeFalsy();
    });
  }, 30_000);

  it('analytics: delivery returns _tracking, pixel records a view, beacon records rich attrs', async () => {
    await withClient(adminKey, async (c) => {
      await c.callTool({
        name: 'cms_create_entry',
        arguments: {
          collection: 'pages',
          slug: 'tracked-page',
          data: { title: 'Tracked', slug: 'tracked-page', body: 'Body.' },
          status: 'published',
        },
      });
    });

    const res = await fetchUntil(
      `${baseUrl}/v1/cms/${orgId}/pages/tracked-page`,
      (r) => r.status === 200,
    );
    const entry = (await res.json()) as {
      _tracking?: { pixelUrl: string; beaconUrl: string };
    };
    expect(entry._tracking?.pixelUrl).toMatch(/\/v1\/a\/v\/.+\.gif$/);
    expect(entry._tracking?.beaconUrl).toMatch(/\/v1\/a\/v$/);

    const pixelUrl = retarget(entry._tracking!.pixelUrl, baseUrl);
    const beaconUrl = retarget(entry._tracking!.beaconUrl, baseUrl);

    const beforePixel = await countViewEvents(db, orgId, 'pixel');
    const pixel = await fetch(pixelUrl);
    expect(pixel.status).toBe(200);
    expect(pixel.headers.get('content-type')).toBe('image/gif');
    await waitFor(async () => (await countViewEvents(db, orgId, 'pixel')) > beforePixel);

    const pixelBot = await fetch(pixelUrl, {
      headers: { 'user-agent': 'Googlebot/2.1' },
    });
    expect(pixelBot.status).toBe(200);
    const afterBot = await countViewEvents(db, orgId, 'pixel');
    expect(afterBot).toBe(beforePixel + 1);

    const beforeBeacon = await countViewEvents(db, orgId, 'beacon');
    const tokenMatch = pixelUrl.match(/\/v1\/a\/v\/(.+)\.gif$/);
    const token = tokenMatch![1]!;
    const beacon = await fetch(beaconUrl, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        token,
        referrer: 'https://example.com/blog',
        visitorId: 'visitor-xyz',
        dwellMs: 42_000,
        readDepth: 75,
        utm: { source: 'twitter', medium: 'social', campaign: 'launch' },
      }),
    });
    expect(beacon.status).toBe(204);
    await waitFor(async () => (await countViewEvents(db, orgId, 'beacon')) > beforeBeacon);

    const beaconRow = await db
      .select()
      .from(schema.analyticsViewEvents)
      .where(sql`org_id = ${orgId} AND source = 'beacon' AND visitor_id = 'visitor-xyz'`)
      .limit(1);
    expect(beaconRow[0]?.dwellMs).toBe(42_000);
    expect(beaconRow[0]?.readDepth).toBe(75);
    expect(beaconRow[0]?.utmSource).toBe('twitter');
    expect(beaconRow[0]?.subjectType).toBe('cms_entry');

    const tampered = token.replace(/.$/, (c) => (c === 'a' ? 'b' : 'a'));
    const bad = await fetch(beaconUrl, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ token: tampered, visitorId: 'should-not-write' }),
    });
    expect(bad.status).toBe(204);
    const tamperedCount = await db
      .select({ n: sql<number>`count(*)::int` })
      .from(schema.analyticsViewEvents)
      .where(sql`org_id = ${orgId} AND visitor_id = 'should-not-write'`);
    expect(tamperedCount[0]?.n ?? 0).toBe(0);
  }, 30_000);

  it('analytics: ?tracking=0 suppresses the _tracking block', async () => {
    const res = await fetch(`${baseUrl}/v1/cms/${orgId}/pages/tracked-page?tracking=0`);
    expect(res.status).toBe(200);
    const json = (await res.json()) as { _tracking?: unknown };
    expect(json._tracking).toBeUndefined();
  }, 30_000);

  it('analytics: public search logs every query with its result_count', async () => {
    const q = `analytics_probe_${Date.now()}`;
    const res = await fetch(
      `${baseUrl}/v1/cms/${orgId}/search?q=${encodeURIComponent(q)}&collection=pages&visitor_id=probe-v`,
    );
    expect(res.status).toBe(200);
    const hits = (await res.json()) as unknown[];
    await waitFor(async () => {
      const rows = await db
        .select()
        .from(schema.analyticsSearchEvents)
        .where(sql`org_id = ${orgId} AND query = ${q}`)
        .limit(1);
      return (
        rows.length > 0 &&
        rows[0]!.resultCount === hits.length &&
        rows[0]!.subjectType === 'cms' &&
        rows[0]!.visitorId === 'probe-v'
      );
    });
  }, 30_000);

  it('createLocale returns an actionable conflict on a duplicate code (not a 500)', async () => {
    await withClient(adminKey, async (c) => {
      await c.callTool({ name: 'cms_create_locale', arguments: { code: 'nl', name: 'Dutch' } });
      const dup = (await c.callTool({
        name: 'cms_create_locale',
        arguments: { code: 'nl', name: 'Dutch (dup)' },
      })) as { isError?: boolean; content?: Array<{ text?: string }> };
      expect(dup.isError).toBe(true);
      expect(dup.content?.[0]?.text).toContain('cms_locale_conflict');
    });
  }, 30_000);

  it('delivery: inline asset:// tokens in a body resolve to publicUrl and a _assets sidecar', async () => {
    const [asset] = await db
      .insert(schema.cmsAssets)
      .values({
        orgId,
        name: 'inline.png',
        mime: 'image/png',
        sizeBytes: 2048,
        storageProvider: 'local',
        storageKey: `cms/${orgId}/it-inline.png`,
        publicUrl: 'https://assets.test/inline.png',
        altText: 'Inline image',
        uploaded: true,
        createdByType: 'user',
        createdById: 'usr_test',
      })
      .returning();
    const assetId = asset!.id;

    await withClient(adminKey, async (c) => {
      await c.callTool({
        name: 'cms_create_entry',
        arguments: {
          collection: 'pages',
          slug: 'inline-img',
          data: {
            title: 'Inline',
            slug: 'inline-img',
            body: `Intro.\n\n![diagram](asset://${assetId})\n\nOutro.`,
          },
          status: 'published',
        },
      });
    });

    const res = await fetchUntil(
      `${baseUrl}/v1/cms/${orgId}/pages/inline-img`,
      (r) => r.status === 200,
    );
    const json = (await res.json()) as {
      data: { body: string };
      _assets?: Record<string, { publicUrl: string }>;
    };
    expect(json.data.body).toContain('https://assets.test/inline.png');
    expect(json.data.body).not.toContain('asset://');
    expect(json._assets?.[assetId]).toMatchObject({ publicUrl: 'https://assets.test/inline.png' });
  }, 30_000);

  it('uploading an image derives variants, and delivery serves the widest one inline', async () => {
    const png = await sharp({
      create: { width: 900, height: 600, channels: 3, background: { r: 20, g: 90, b: 160 } },
    })
      .png()
      .toBuffer();

    const uploaded = await withClient(adminKey, async (c) => {
      const res = (await c.callTool({
        name: 'cms_upload_asset_from_base64',
        arguments: {
          name: 'variant-hero.png',
          mime: 'image/png',
          base64Body: png.toString('base64'),
          altText: 'Variant hero',
        },
      })) as { content: Array<{ text: string }> };
      return JSON.parse(res.content[0]!.text) as {
        id: string;
        width: number;
        height: number;
        variants: Array<{ width: number; publicUrl: string; sizeBytes: number }>;
      };
    });

    expect(uploaded.width).toBe(900);
    expect(uploaded.height).toBe(600);
    expect(uploaded.variants.map((v) => v.width)).toEqual([320, 640, 900]);
    for (const variant of uploaded.variants) {
      expect(variant.sizeBytes).toBeGreaterThan(0);
      expect(variant.sizeBytes).toBeLessThan(png.length);
    }

    await withClient(adminKey, async (c) => {
      await c.callTool({
        name: 'cms_create_entry',
        arguments: {
          collection: 'pages',
          slug: 'variant-body',
          data: {
            title: 'Variants',
            slug: 'variant-body',
            body: `![hero](asset://${uploaded.id})`,
          },
          status: 'published',
        },
      });
    });

    const res = await fetchUntil(
      `${baseUrl}/v1/cms/${orgId}/pages/variant-body`,
      (r) => r.status === 200,
    );
    const json = (await res.json()) as { data: { body: string } };
    expect(json.data.body).toContain('-900w.webp');
    expect(json.data.body).not.toContain('asset://');
  }, 60_000);

  it('the worker reconciles assets left at an older ladder version', async () => {
    const png = await sharp({
      create: { width: 800, height: 400, channels: 3, background: { r: 200, g: 60, b: 40 } },
    })
      .png()
      .toBuffer();

    const assetId = await withClient(adminKey, async (c) => {
      const res = (await c.callTool({
        name: 'cms_upload_asset_from_base64',
        arguments: {
          name: 'reconcile-me.png',
          mime: 'image/png',
          base64Body: png.toString('base64'),
          altText: 'Reconcile me',
        },
      })) as { content: Array<{ text: string }> };
      return (JSON.parse(res.content[0]!.text) as { id: string }).id;
    });

    await db.execute(sql`SELECT set_config('app.bypass_rls', 'on', false)`);
    await db
      .update(schema.cmsAssets)
      .set({ variants: [], variantsVersion: 0, width: null, height: null })
      .where(sql`id = ${assetId}`);

    const result = await app.get(CmsScheduleWorker).reconcileVariants();
    expect(result.reconciled).toBeGreaterThanOrEqual(1);

    const [row] = await db
      .select()
      .from(schema.cmsAssets)
      .where(sql`id = ${assetId}`)
      .limit(1);
    expect(row!.variantsVersion).toBe(VARIANT_LADDER_VERSION);
    expect(row!.width).toBe(800);
    expect(row!.variants.map((v) => v.width)).toEqual([320, 640, 800]);
  }, 60_000);

  it('a non-image asset is settled once so the worker stops reclaiming it', async () => {
    const [asset] = await db
      .insert(schema.cmsAssets)
      .values({
        orgId,
        name: 'brochure.pdf',
        mime: 'application/pdf',
        sizeBytes: 900,
        storageProvider: 'local',
        storageKey: `cms/${orgId}/brochure-${Date.now()}.pdf`,
        publicUrl: 'https://assets.test/brochure.pdf',
        uploaded: true,
        createdByType: 'agent',
        createdById: 'test',
      })
      .returning();

    await app.get(CmsScheduleWorker).reconcileVariants();

    const [row] = await db
      .select()
      .from(schema.cmsAssets)
      .where(sql`id = ${asset!.id}`)
      .limit(1);
    expect(row!.variantsVersion).toBe(VARIANT_LADDER_VERSION);
    expect(row!.variants).toEqual([]);
  }, 60_000);

  it('an inline reference to an unknown asset is rejected (not a 500)', async () => {
    await withClient(adminKey, async (c) => {
      const bad = (await c.callTool({
        name: 'cms_create_entry',
        arguments: {
          collection: 'pages',
          slug: 'inline-bad',
          data: {
            title: 'Bad',
            slug: 'inline-bad',
            body: 'oops ![x](asset://cma_does_not_exist)',
          },
          status: 'draft',
        },
      })) as { isError?: boolean; content?: Array<{ text?: string }> };
      expect(bad.isError).toBe(true);
      expect(bad.content?.[0]?.text).toContain('cms_invalid');
    });
  }, 30_000);

  it('cms_delete_asset is blocked while referenced; cms_list_asset_usage shows the user; delete succeeds once freed', async () => {
    const [asset] = await db
      .insert(schema.cmsAssets)
      .values({
        orgId,
        name: 'guarded.png',
        mime: 'image/png',
        sizeBytes: 512,
        storageProvider: 'local',
        storageKey: `cms/${orgId}/it-guarded.png`,
        publicUrl: 'https://assets.test/guarded.png',
        uploaded: true,
        createdByType: 'user',
        createdById: 'usr_test',
      })
      .returning();
    const assetId = asset!.id;

    await withClient(adminKey, async (c) => {
      const entry = parseToolResult<{ id: string; version: number }>(
        await c.callTool({
          name: 'cms_create_entry',
          arguments: {
            collection: 'pages',
            slug: 'guarded-page',
            data: {
              title: 'Guarded',
              slug: 'guarded-page',
              body: `![g](asset://${assetId})`,
            },
            status: 'draft',
          },
        }),
      );

      const usage = parseToolResult<{
        entries: Array<{ fromEntryId: string; kind: string }>;
        elsewhere: Array<{ kind: string; id: string }>;
      }>(await c.callTool({ name: 'cms_list_asset_usage', arguments: { assetId } }));
      expect(usage.entries).toEqual([
        expect.objectContaining({ fromEntryId: entry.id, kind: 'inline' }),
      ]);
      expect(usage.elsewhere).toEqual([]);

      const blocked = (await c.callTool({
        name: 'cms_delete_asset',
        arguments: { id: assetId },
      })) as { isError?: boolean; content?: Array<{ text?: string }> };
      expect(blocked.isError).toBe(true);
      expect(blocked.content?.[0]?.text).toContain('cms_conflict');

      await c.callTool({
        name: 'cms_update_entry',
        arguments: {
          id: entry.id,
          ifVersion: entry.version,
          data: { body: 'no image anymore' },
        },
      });

      const freed = parseToolResult<{ deleted: boolean }>(
        await c.callTool({ name: 'cms_delete_asset', arguments: { id: assetId } }),
      );
      expect(freed.deleted).toBe(true);
    });
  }, 30_000);

  it('blocks: authored block content expands assets on delivery and is guarded against asset deletion', async () => {
    const [asset] = await db
      .insert(schema.cmsAssets)
      .values({
        orgId,
        name: 'block.png',
        mime: 'image/png',
        sizeBytes: 256,
        storageProvider: 'local',
        storageKey: `cms/${orgId}/it-block.png`,
        publicUrl: 'https://assets.test/block.png',
        altText: 'Block image',
        uploaded: true,
        createdByType: 'user',
        createdById: 'usr_test',
      })
      .returning();
    const assetId = asset!.id;

    await withClient(adminKey, async (c) => {
      await c.callTool({
        name: 'cms_create_collection',
        arguments: {
          name: 'Articles',
          slug: 'articles',
          fields: [
            { name: 'title', type: 'text', required: true },
            { name: 'slug', type: 'text', required: true },
            {
              name: 'body',
              type: 'blocks',
              options: {
                blockTypes: [
                  {
                    name: 'callout',
                    fields: [
                      { name: 'text', type: 'markdown' },
                      { name: 'icon', type: 'asset' },
                    ],
                  },
                ],
              },
            },
          ],
        },
      });

      const entry = parseToolResult<{ id: string; version: number }>(
        await c.callTool({
          name: 'cms_create_entry',
          arguments: {
            collection: 'articles',
            slug: 'blocky',
            data: {
              title: 'Blocky',
              slug: 'blocky',
              body: [
                {
                  type: 'callout',
                  key: 'c1',
                  props: { text: `hi ![x](asset://${assetId})`, icon: assetId },
                },
              ],
            },
            status: 'published',
          },
        }),
      );

      const usage = parseToolResult<{
        entries: Array<{ fromEntryId: string; kind: string }>;
      }>(await c.callTool({ name: 'cms_list_asset_usage', arguments: { assetId } }));
      expect(usage.entries.length).toBeGreaterThanOrEqual(1);
      expect(usage.entries.every((u) => u.fromEntryId === entry.id)).toBe(true);

      const blocked = (await c.callTool({
        name: 'cms_delete_asset',
        arguments: { id: assetId },
      })) as { isError?: boolean; content?: Array<{ text?: string }> };
      expect(blocked.isError).toBe(true);
      expect(blocked.content?.[0]?.text).toContain('cms_conflict');

      const bad = (await c.callTool({
        name: 'cms_create_entry',
        arguments: {
          collection: 'articles',
          slug: 'bad-block',
          data: {
            title: 'Bad',
            slug: 'bad-block',
            body: [{ type: 'callout', props: { text: 'oops ![y](asset://cma_missing)' } }],
          },
        },
      })) as { isError?: boolean; content?: Array<{ text?: string }> };
      expect(bad.isError).toBe(true);
      expect(bad.content?.[0]?.text).toContain('cms_invalid');
    });

    const res = await fetchUntil(
      `${baseUrl}/v1/cms/${orgId}/articles/blocky`,
      (r) => r.status === 200,
    );
    const json = (await res.json()) as {
      data: { body: Array<{ props: { text: string; icon: unknown } }> };
      _assets?: Record<string, { publicUrl: string }>;
    };
    expect(json.data.body[0]!.props.text).toContain('https://assets.test/block.png');
    expect(json.data.body[0]!.props.icon).toMatchObject({ id: assetId });
    expect(json._assets?.[assetId]).toMatchObject({ publicUrl: 'https://assets.test/block.png' });
  }, 30_000);

  it('delivery: ?include=references expands reference fields one level; default returns raw ids', async () => {
    let authorId = '';
    await withClient(adminKey, async (c) => {
      await c.callTool({
        name: 'cms_create_collection',
        arguments: {
          name: 'Authors',
          slug: 'authors',
          fields: [
            { name: 'name', type: 'text', required: true },
            { name: 'slug', type: 'text', required: true },
          ],
        },
      });
      await c.callTool({
        name: 'cms_create_collection',
        arguments: {
          name: 'Posts',
          slug: 'posts',
          fields: [
            { name: 'title', type: 'text', required: true },
            { name: 'slug', type: 'text', required: true },
            { name: 'author', type: 'reference', options: { targetCollection: 'authors' } },
          ],
        },
      });
      const author = parseToolResult<{ id: string }>(
        await c.callTool({
          name: 'cms_create_entry',
          arguments: {
            collection: 'authors',
            slug: 'ada',
            data: { name: 'Ada', slug: 'ada' },
            status: 'published',
          },
        }),
      );
      authorId = author.id;
      await c.callTool({
        name: 'cms_create_entry',
        arguments: {
          collection: 'posts',
          slug: 'hello',
          data: { title: 'Hello', slug: 'hello', author: author.id },
          status: 'published',
        },
      });
    });

    const raw = await fetchUntil(`${baseUrl}/v1/cms/${orgId}/posts/hello`, (r) => r.status === 200);
    const rawJson = (await raw.json()) as { data: { author: unknown } };
    expect(rawJson.data.author).toBe(authorId);

    const inc = await fetch(`${baseUrl}/v1/cms/${orgId}/posts/hello?include=references`);
    const incJson = (await inc.json()) as {
      data: { author: { id: string; collection: string; data: { name: string } } };
    };
    expect(incJson.data.author).toMatchObject({
      id: authorId,
      collection: 'authors',
      data: { name: 'Ada' },
    });
  }, 30_000);

  it('delivery: inline ref:// tokens resolve to a _refs sidecar (token left in place) under ?include', async () => {
    let targetId = '';
    await withClient(adminKey, async (c) => {
      await c.callTool({
        name: 'cms_create_collection',
        arguments: {
          name: 'Notes',
          slug: 'notes',
          fields: [
            { name: 'title', type: 'text', required: true },
            { name: 'slug', type: 'text', required: true },
            { name: 'body', type: 'markdown' },
          ],
        },
      });
      const target = parseToolResult<{ id: string }>(
        await c.callTool({
          name: 'cms_create_entry',
          arguments: {
            collection: 'notes',
            slug: 'target',
            data: { title: 'Target', slug: 'target', body: 'I am the target' },
            status: 'published',
          },
        }),
      );
      targetId = target.id;
      await c.callTool({
        name: 'cms_create_entry',
        arguments: {
          collection: 'notes',
          slug: 'source',
          data: {
            title: 'Source',
            slug: 'source',
            body: `see [the target](ref://${target.id}) for details`,
          },
          status: 'published',
        },
      });
    });

    const res = await fetchUntil(
      `${baseUrl}/v1/cms/${orgId}/notes/source?include=references`,
      (r) => r.status === 200,
    );
    const json = (await res.json()) as {
      data: { body: string };
      _refs?: Record<string, { slug: string; collection: string; data: { title: string } }>;
    };
    expect(json.data.body).toContain(`ref://${targetId}`);
    expect(json._refs?.[targetId]).toMatchObject({
      slug: 'target',
      collection: 'notes',
      data: { title: 'Target' },
    });

    const noInc = await fetch(`${baseUrl}/v1/cms/${orgId}/notes/source`);
    const noIncJson = (await noInc.json()) as { _refs?: unknown };
    expect(noIncJson._refs).toBeUndefined();
  }, 30_000);

  it('delivery: a ref:// to any sibling resolves to the entry in the delivered locale', async () => {
    let enTargetId = '';
    await withClient(adminKey, async (c) => {
      await c.callTool({
        name: 'cms_create_collection',
        arguments: {
          name: 'Guides',
          slug: 'guides',
          localized: true,
          fields: [
            { name: 'title', type: 'text', required: true },
            { name: 'slug', type: 'text', required: true },
            { name: 'body', type: 'markdown' },
            { name: 'lead', type: 'text', inlineRefs: true },
          ],
        },
      });
      const enTarget = parseToolResult<{ id: string }>(
        await c.callTool({
          name: 'cms_create_entry',
          arguments: {
            collection: 'guides',
            slug: 'pricing',
            locale: 'en',
            data: { title: 'Pricing', slug: 'pricing' },
            status: 'published',
          },
        }),
      );
      enTargetId = enTarget.id;
      await c.callTool({
        name: 'cms_create_entry',
        arguments: {
          collection: 'guides',
          slug: 'priser',
          locale: 'nb',
          translationOf: enTarget.id,
          data: { title: 'Priser', slug: 'priser' },
          status: 'published',
        },
      });
      const enSource = parseToolResult<{ id: string }>(
        await c.callTool({
          name: 'cms_create_entry',
          arguments: {
            collection: 'guides',
            slug: 'intro',
            locale: 'en',
            data: {
              title: 'Intro',
              slug: 'intro',
              body: `see [pricing](ref://${enTarget.id})`,
              lead: `start at [pricing](ref://${enTarget.id})`,
            },
            status: 'published',
          },
        }),
      );
      await c.callTool({
        name: 'cms_create_entry',
        arguments: {
          collection: 'guides',
          slug: 'introduksjon',
          locale: 'nb',
          translationOf: enSource.id,
          data: {
            title: 'Introduksjon',
            slug: 'introduksjon',
            body: `se [priser](ref://${enTarget.id})`,
            lead: `start med [priser](ref://${enTarget.id})`,
          },
          status: 'published',
        },
      });
    });

    type Delivered = {
      _refs?: Record<string, { id: string; slug: string; locale: string }>;
    };
    const nb = (await (
      await fetchUntil(
        `${baseUrl}/v1/cms/${orgId}/guides/introduksjon?locale=nb&include=references`,
        (r) => r.status === 200,
      )
    ).json()) as Delivered;
    expect(nb._refs?.[enTargetId]).toMatchObject({ slug: 'priser', locale: 'nb' });
    expect(nb._refs?.[enTargetId]?.id).not.toBe(enTargetId);

    const en = (await (
      await fetch(`${baseUrl}/v1/cms/${orgId}/guides/intro?locale=en&include=references`)
    ).json()) as Delivered;
    expect(en._refs?.[enTargetId]).toMatchObject({ id: enTargetId, slug: 'pricing', locale: 'en' });
  }, 30_000);

  it('a ref:// token is rejected where it would be silently dropped', async () => {
    await withClient(adminKey, async (c) => {
      const stray = (await c.callTool({
        name: 'cms_create_entry',
        arguments: {
          collection: 'guides',
          slug: 'stray-ref',
          locale: 'en',
          data: { title: 'see ref://cme_nope', slug: 'stray-ref' },
          status: 'draft',
        },
      })) as { isError?: boolean; content?: Array<{ text?: string }> };
      expect(stray.isError).toBe(true);
      expect(stray.content?.[0]?.text).toContain('inlineRefs');

      const badField = (await c.callTool({
        name: 'cms_update_collection',
        arguments: {
          idOrSlug: 'guides',
          patch: {
            fields: [
              { name: 'title', type: 'text', required: true },
              { name: 'slug', type: 'text', required: true },
              { name: 'body', type: 'markdown' },
              { name: 'lead', type: 'text', inlineRefs: true },
              { name: 'count', type: 'number', inlineRefs: true },
            ],
          },
        },
      })) as { isError?: boolean; content?: Array<{ text?: string }> };
      expect(badField.isError).toBe(true);
      expect(badField.content?.[0]?.text).toContain('inlineRefs');
    });
  }, 30_000);

  it('the drafts route carries a locale-resolved _refs sidecar on read and on patch', async () => {
    let enTargetId = '';
    let nbDraftId = '';
    await withClient(adminKey, async (c) => {
      await c.callTool({
        name: 'cms_create_collection',
        arguments: {
          name: 'Handbook',
          slug: 'handbook',
          localized: true,
          fields: [
            { name: 'title', type: 'text', required: true },
            { name: 'slug', type: 'text', required: true },
            { name: 'body', type: 'markdown' },
          ],
        },
      });
      const enTarget = parseToolResult<{ id: string }>(
        await c.callTool({
          name: 'cms_create_entry',
          arguments: {
            collection: 'handbook',
            slug: 'leave-policy',
            locale: 'en',
            data: { title: 'Leave policy', slug: 'leave-policy' },
            status: 'published',
          },
        }),
      );
      enTargetId = enTarget.id;
      await c.callTool({
        name: 'cms_create_entry',
        arguments: {
          collection: 'handbook',
          slug: 'permisjon',
          locale: 'nb',
          translationOf: enTarget.id,
          data: { title: 'Permisjonsreglement', slug: 'permisjon' },
          status: 'published',
        },
      });
      const draft = parseToolResult<{ id: string }>(
        await c.callTool({
          name: 'cms_create_entry',
          arguments: {
            collection: 'handbook',
            slug: 'onboarding-nb',
            locale: 'nb',
            data: {
              title: 'Onboarding',
              slug: 'onboarding-nb',
              body: `se [reglene](ref://${enTargetId})`,
            },
            status: 'draft',
          },
        }),
      );
      nbDraftId = draft.id;
    });

    type DraftBody = { refs?: Record<string, { id: string; slug: string; locale: string }> };
    const read = await fetch(`${baseUrl}/v1/cms/drafts/${nbDraftId}`, {
      headers: { Authorization: `Bearer ${adminKey}` },
    });
    expect(read.status).toBe(200);
    const readBody = (await read.json()) as DraftBody;
    expect(readBody.refs?.[enTargetId]).toMatchObject({ slug: 'permisjon', locale: 'nb' });

    const patched = await fetch(`${baseUrl}/v1/cms/drafts/${nbDraftId}`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${adminKey}`, 'content-type': 'application/json' },
      body: JSON.stringify({ data: { title: 'Onboarding, revidert' } }),
    });
    expect(patched.status).toBe(200);
    const patchedBody = (await patched.json()) as DraftBody;
    expect(patchedBody.refs?.[enTargetId]).toMatchObject({ slug: 'permisjon', locale: 'nb' });
  }, 30_000);

  it('the drafts group routes decide every waiting locale together and refuse a stale list with a named locale', async () => {
    const ids: Record<string, string> = {};
    await withClient(adminKey, async (c) => {
      await c.callTool({
        name: 'cms_create_collection',
        arguments: {
          name: 'Release notes',
          slug: 'release-notes',
          localized: true,
          fields: [{ name: 'title', type: 'text', required: true }],
        },
      });
      const en = parseToolResult<{ id: string }>(
        await c.callTool({
          name: 'cms_create_entry',
          arguments: {
            collection: 'release-notes',
            slug: 'roles',
            locale: 'en',
            data: { title: 'Pick a role' },
          },
        }),
      );
      ids.en = en.id;
      const nb = parseToolResult<{ id: string }>(
        await c.callTool({
          name: 'cms_create_entry',
          arguments: {
            collection: 'release-notes',
            slug: 'roller',
            locale: 'nb',
            translationOf: en.id,
            data: { title: 'Velg en rolle' },
          },
        }),
      );
      ids.nb = nb.id;
    });

    const headers = { Authorization: `Bearer ${adminKey}`, 'content-type': 'application/json' };
    type Draft = { translationGroupId: string; version: number; status: string };
    const readDraft = async (id: string) =>
      (await (await fetch(`${baseUrl}/v1/cms/drafts/${id}`, { headers })).json()) as Draft;
    const decide = (groupId: string, action: string, body: unknown) =>
      fetch(`${baseUrl}/v1/cms/drafts/groups/${groupId}/${action}`, {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
      });

    const en = await readDraft(ids.en!);
    const nb = await readDraft(ids.nb!);
    expect(nb.translationGroupId).toBe(en.translationGroupId);
    const groupId = en.translationGroupId;

    const stale = await decide(groupId, 'approve', {
      expected: [
        { id: ids.en, version: en.version },
        { id: ids.nb, version: nb.version + 1 },
      ],
    });
    expect(stale.status).toBe(409);
    expect(await stale.json()).toMatchObject({
      code: 'cms_translations_changed',
      params: { locales: 'NB' },
    });
    expect((await readDraft(ids.en!)).status).toBe('draft');

    const unseen = await decide(groupId, 'approve', {
      expected: [{ id: ids.en, version: en.version }],
    });
    expect(unseen.status).toBe(409);
    expect(await unseen.json()).toMatchObject({ params: { locales: 'NB' } });

    expect((await decide(groupId, 'approve', { expected: [] })).status).toBe(400);
    expect(
      (await decide('cmg_missing', 'approve', { expected: [{ id: ids.en, version: en.version }] }))
        .status,
    ).toBe(404);
    expect(
      (
        await decide(groupId, 'schedule', {
          expected: [
            { id: ids.en, version: en.version },
            { id: ids.nb, version: nb.version },
          ],
          scheduledAt: '2001-01-01T00:00:00.000Z',
        })
      ).status,
    ).toBe(400);

    const approved = await decide(groupId, 'approve', {
      expected: [
        { id: ids.en, version: en.version },
        { id: ids.nb, version: nb.version },
      ],
    });
    expect(approved.status).toBe(200);
    expect(await approved.json()).toEqual({
      groupId,
      entries: [
        { id: ids.en, locale: 'en', status: 'published', version: en.version + 1 },
        { id: ids.nb, locale: 'nb', status: 'published', version: nb.version + 1 },
      ],
    });

    const again = await decide(groupId, 'dismiss', {
      expected: [
        { id: ids.en, version: en.version + 1 },
        { id: ids.nb, version: nb.version + 1 },
      ],
    });
    expect(again.status).toBe(409);
    expect(await again.json()).toMatchObject({ params: { locales: 'EN, NB' } });
  }, 30_000);

  it('cms_search_entries with include:["references"] expands reference fields and inline ref:// tokens', async () => {
    let targetId = '';
    await withClient(adminKey, async (c) => {
      await c.callTool({
        name: 'cms_create_collection',
        arguments: {
          name: 'Docs',
          slug: 'docs',
          fields: [
            { name: 'title', type: 'text', required: true },
            { name: 'slug', type: 'text', required: true },
            { name: 'body', type: 'markdown' },
            { name: 'related', type: 'reference', options: { targetCollection: 'docs' } },
          ],
        },
      });
      const target = parseToolResult<{ id: string }>(
        await c.callTool({
          name: 'cms_create_entry',
          arguments: {
            collection: 'docs',
            slug: 'target-doc',
            data: { title: 'Target Doc', slug: 'target-doc', body: 'target' },
            status: 'published',
          },
        }),
      );
      targetId = target.id;
      await c.callTool({
        name: 'cms_create_entry',
        arguments: {
          collection: 'docs',
          slug: 'searchabledoc',
          data: {
            title: 'Searchabledoc unique',
            slug: 'searchabledoc',
            body: `see [target](ref://${target.id})`,
            related: target.id,
          },
          status: 'published',
        },
      });
    });

    await withClient(adminKey, async (c) => {
      const hits = parseToolResult<
        Array<{
          slug: string;
          data: { related: unknown };
          refs?: Record<string, { slug: string }>;
        }>
      >(
        await c.callTool({
          name: 'cms_search_entries',
          arguments: { query: 'Searchabledoc', include: ['references'] },
        }),
      );
      const hit = hits.find((h) => h.slug === 'searchabledoc');
      expect(hit).toBeTruthy();
      expect(hit!.data.related).toMatchObject({ id: targetId, collection: 'docs' });
      expect(hit!.refs?.[targetId]).toMatchObject({ slug: 'target-doc' });

      const plain = parseToolResult<Array<{ slug: string; data: { related: unknown }; refs?: unknown }>>(
        await c.callTool({ name: 'cms_search_entries', arguments: { query: 'Searchabledoc' } }),
      );
      const plainHit = plain.find((h) => h.slug === 'searchabledoc');
      expect(plainHit!.data.related).toBe(targetId);
      expect(plainHit!.refs).toBeUndefined();
    });
  }, 30_000);

  it('cms_list_entries summarizes long bodies, honours ids + fields, and stays within the result budget', async () => {
    const longBody = 'Rannsaka djupt i kjelda '.repeat(400);
    const ids: string[] = [];

    await withClient(adminKey, async (c) => {
      await c.callTool({
        name: 'cms_create_collection',
        arguments: {
          name: 'Journal',
          slug: 'journal',
          fields: [
            { name: 'title', type: 'text', required: true },
            { name: 'slug', type: 'text', required: true },
            { name: 'body', type: 'markdown' },
          ],
        },
      });
      for (let i = 0; i < 30; i += 1) {
        const created = parseToolResult<{ id: string }>(
          await c.callTool({
            name: 'cms_create_entry',
            arguments: {
              collection: 'journal',
              slug: `journal-${i}`,
              data: { title: `Journal ${i}`, slug: `journal-${i}`, body: longBody },
              status: 'published',
            },
          }),
        );
        ids.push(created.id);
      }
    });

    await withClient(adminKey, async (c) => {
      const raw = await c.callTool({
        name: 'cms_list_entries',
        arguments: { collection: 'journal', limit: 100 },
      });
      const serialized = JSON.stringify(raw);
      expect(serialized.length).toBeLessThan(40_000);

      const listed = parseToolResult<{
        entries: Array<{
          id: string;
          slug: string;
          title: string | null;
          data: Record<string, unknown>;
          fieldSummary: Record<string, { words?: number; truncated?: boolean }>;
          truncated: boolean;
        }>;
        returned: number;
        dropped: number;
        truncated: boolean;
      }>(raw);

      expect(listed.returned).toBe(listed.entries.length);
      expect(listed.truncated).toBe(true);

      const first = listed.entries[0]!;
      expect(first.title).toMatch(/^Journal /);
      expect(first.data.slug).toBe(first.slug);
      expect((first.data.body as string).length).toBeLessThan(longBody.length);
      expect(first.fieldSummary.body?.words).toBe(1600);
      expect(first.truncated).toBe(true);

      const byIds = parseToolResult<{ entries: Array<{ id: string }>; returned: number }>(
        await c.callTool({
          name: 'cms_list_entries',
          arguments: { ids: [ids[0]!, ids[1]!, ids[2]!] },
        }),
      );
      expect(byIds.returned).toBe(3);
      expect(byIds.entries.map((e) => e.id).sort()).toEqual([ids[0]!, ids[1]!, ids[2]!].sort());

      const verbatim = parseToolResult<{
        entries: Array<{ data: { body: string }; fieldSummary: Record<string, unknown> }>;
      }>(
        await c.callTool({
          name: 'cms_list_entries',
          arguments: { ids: [ids[0]!], fields: ['body'] },
        }),
      );
      expect(verbatim.entries[0]!.data.body).toBe(longBody);
      expect(verbatim.entries[0]!.fieldSummary.body).toBeUndefined();

      const hits = parseToolResult<
        Array<{ slug: string; excerpt: string; data: { body?: string }; truncated?: boolean }>
      >(
        await c.callTool({
          name: 'cms_search_entries',
          arguments: { query: 'Rannsaka', collection: 'journal' },
        }),
      );
      expect(hits.length).toBeGreaterThan(0);
      expect(hits[0]!.excerpt).toBeTruthy();
      expect(hits[0]!.data.body?.length ?? 0).toBeLessThan(longBody.length);
      expect(hits[0]!.truncated).toBe(true);
    });
  }, 60_000);

  it('cms_update_entry textReplacements edit in place, responseFormat picks the shape, and cms_get_entry projects fields', async () => {
    const longBody = 'Paragraph one about Munin. '.repeat(40) + 'The closing line.';

    await withClient(adminKey, async (c) => {
      await c.callTool({
        name: 'cms_create_collection',
        arguments: {
          name: 'Revisions',
          slug: 'revisions',
          fields: [
            { name: 'title', type: 'text', required: true },
            { name: 'body', type: 'markdown' },
          ],
        },
      });

      const created = parseToolResult<{
        id: string;
        version: number;
        data: Record<string, unknown>;
        fieldSummary?: Record<string, { words?: number; truncated?: boolean }>;
      }>(
        await c.callTool({
          name: 'cms_create_entry',
          arguments: {
            collection: 'revisions',
            slug: 'revision-1',
            data: { title: 'Note', body: longBody },
            responseFormat: 'summary',
          },
        }),
      );
      expect(created.fieldSummary?.body?.truncated).toBe(true);
      expect((created.data.body as string).length).toBeLessThan(longBody.length);

      const edited = parseToolResult<{ version: number; data: { body: string } }>(
        await c.callTool({
          name: 'cms_update_entry',
          arguments: {
            id: created.id,
            ifVersion: created.version,
            textReplacements: [
              { field: 'body', oldText: 'The closing line.', newText: 'The final line.' },
            ],
          },
        }),
      );
      expect(edited.version).toBe(created.version + 1);
      expect(edited.data.body.endsWith('The final line.')).toBe(true);
      expect(edited.data.body.startsWith('Paragraph one about Munin.')).toBe(true);

      const noMatch = (await c.callTool({
        name: 'cms_update_entry',
        arguments: {
          id: created.id,
          ifVersion: edited.version,
          textReplacements: [{ field: 'body', oldText: 'not in the text', newText: 'x' }],
        },
      })) as { isError?: boolean; content?: Array<{ text?: string }> };
      expect(noMatch.isError).toBe(true);
      expect(noMatch.content?.[0]?.text).toContain('cms_replacement_no_match');

      const ambiguous = (await c.callTool({
        name: 'cms_update_entry',
        arguments: {
          id: created.id,
          ifVersion: edited.version,
          textReplacements: [{ field: 'body', oldText: 'Munin', newText: 'Hugin' }],
        },
      })) as { isError?: boolean; content?: Array<{ text?: string }> };
      expect(ambiguous.isError).toBe(true);
      expect(ambiguous.content?.[0]?.text).toContain('cms_replacement_ambiguous');

      const overlap = (await c.callTool({
        name: 'cms_update_entry',
        arguments: {
          id: created.id,
          ifVersion: edited.version,
          data: { body: 'whole' },
          textReplacements: [{ field: 'body', oldText: 'final', newText: 'last' }],
        },
      })) as { isError?: boolean; content?: Array<{ text?: string }> };
      expect(overlap.isError).toBe(true);
      expect(overlap.content?.[0]?.text).toContain('also present in data');

      const published = parseToolResult<{
        status: string;
        version: number;
        data: Record<string, unknown>;
        fieldSummary?: Record<string, unknown>;
      }>(
        await c.callTool({
          name: 'cms_publish_entry',
          arguments: { id: created.id, ifVersion: edited.version },
        }),
      );
      expect(published.status).toBe('published');
      expect(published.fieldSummary).toBeDefined();
      expect((published.data.body as string).length).toBeLessThan(longBody.length);

      const unpublished = parseToolResult<{
        status: string;
        data: Record<string, unknown>;
        fieldSummary?: Record<string, unknown>;
      }>(
        await c.callTool({
          name: 'cms_unpublish_entry',
          arguments: { id: created.id, ifVersion: published.version, responseFormat: 'full' },
        }),
      );
      expect(unpublished.status).toBe('draft');
      expect(unpublished.fieldSummary).toBeUndefined();
      expect((unpublished.data.body as string).endsWith('The final line.')).toBe(true);

      const projected = parseToolResult<{ data: Record<string, unknown> }>(
        await c.callTool({
          name: 'cms_get_entry',
          arguments: { id: created.id, fields: ['title'] },
        }),
      );
      expect(projected.data).toEqual({ title: 'Note' });
    });
  }, 60_000);

  it('cms_update_entry blockEdits add, move and delete blocks by key, and rewire asset references', async () => {
    const [asset] = await db
      .insert(schema.cmsAssets)
      .values({
        orgId,
        name: 'inserted.png',
        mime: 'image/png',
        sizeBytes: 128,
        storageProvider: 'local',
        storageKey: `cms/${orgId}/it-inserted.png`,
        publicUrl: 'https://assets.test/inserted.png',
        altText: 'Inserted image',
        uploaded: true,
        createdByType: 'user',
        createdById: 'usr_test',
      })
      .returning();
    const assetId = asset!.id;

    await withClient(adminKey, async (c) => {
      await c.callTool({
        name: 'cms_create_collection',
        arguments: {
          name: 'Chapters',
          slug: 'chapters',
          fields: [
            { name: 'title', type: 'text', required: true },
            {
              name: 'body',
              type: 'blocks',
              options: {
                blockTypes: [
                  { name: 'prose', fields: [{ name: 'markdown', type: 'markdown', required: true }] },
                  { name: 'figure', fields: [{ name: 'image', type: 'asset', required: true }] },
                ],
              },
            },
          ],
        },
      });

      const created = parseToolResult<{ id: string; version: number }>(
        await c.callTool({
          name: 'cms_create_entry',
          arguments: {
            collection: 'chapters',
            slug: 'chapter-1',
            data: {
              title: 'Chapter one',
              body: [
                { type: 'prose', key: 'one', props: { markdown: 'First' } },
                { type: 'prose', key: 'two', props: { markdown: 'Second' } },
              ],
            },
            responseFormat: 'summary',
          },
        }),
      );

      const usageBefore = parseToolResult<{ entries: Array<unknown> }>(
        await c.callTool({ name: 'cms_list_asset_usage', arguments: { assetId } }),
      );
      expect(usageBefore.entries).toHaveLength(0);

      const edited = parseToolResult<{
        version: number;
        data: { body: Array<{ type: string; key: string; props: Record<string, unknown> }> };
      }>(
        await c.callTool({
          name: 'cms_update_entry',
          arguments: {
            id: created.id,
            ifVersion: created.version,
            blockEdits: [
              {
                field: 'body',
                op: 'set',
                key: 'plate',
                block: { type: 'figure', props: { image: assetId } },
                after: 'one',
              },
              { field: 'body', op: 'delete', key: 'two' },
              { field: 'body', op: 'move', key: 'plate', position: 'start' },
            ],
          },
        }),
      );
      expect(edited.version).toBe(created.version + 1);
      expect(edited.data.body.map((b) => b.key)).toEqual(['plate', 'one']);
      expect((edited.data.body[0]!.props.image as { id: string }).id).toBe(assetId);

      const usageAfter = parseToolResult<{
        entries: Array<{ fromEntryId: string; fieldName: string }>;
      }>(
        await c.callTool({ name: 'cms_list_asset_usage', arguments: { assetId } }),
      );
      expect(usageAfter.entries).toHaveLength(1);
      expect(usageAfter.entries[0]!.fromEntryId).toBe(created.id);
      expect(usageAfter.entries[0]!.fieldName).toBe('body');

      const blocked = (await c.callTool({
        name: 'cms_delete_asset',
        arguments: { id: assetId },
      })) as { isError?: boolean; content?: Array<{ text?: string }> };
      expect(blocked.isError).toBe(true);

      const missing = (await c.callTool({
        name: 'cms_update_entry',
        arguments: {
          id: created.id,
          ifVersion: edited.version,
          blockEdits: [{ field: 'body', op: 'move', key: 'gone', position: 'end' }],
        },
      })) as { isError?: boolean; content?: Array<{ text?: string }> };
      expect(missing.isError).toBe(true);
      expect(missing.content?.[0]?.text).toContain('cms_block_not_found');
    });
  }, 60_000);

  it('rich field types: array, multi_select, and array-of-text block props round-trip and validate', async () => {
    await withClient(adminKey, async (c) => {
      await c.callTool({
        name: 'cms_create_collection',
        arguments: {
          name: 'Stat cards',
          slug: 'stat-cards',
          fields: [
            { name: 'title', type: 'text', required: true },
            { name: 'slug', type: 'text', required: true },
            { name: 'bullets', type: 'array', options: { items: { name: 'item', type: 'text' } } },
            { name: 'tags', type: 'multi_select', options: { choices: ['pricing', 'lock-in', 'oss'] } },
            {
              name: 'figures',
              type: 'blocks',
              options: {
                blockTypes: [
                  {
                    name: 'stat',
                    fields: [
                      { name: 'heading', type: 'text' },
                      { name: 'items', type: 'array', options: { items: { name: 'item', type: 'text' } } },
                    ],
                  },
                ],
              },
            },
          ],
        },
      });

      const bullets = ['~44x | price jump from Starter to Professional', '~$3,000 | onboarding fee'];
      const statItems = ['20–30% | budget on top of list price', 'free | self-host tier'];

      const created = parseToolResult<{ id: string; version: number }>(
        await c.callTool({
          name: 'cms_create_entry',
          arguments: {
            collection: 'stat-cards',
            slug: 'comparison',
            data: {
              title: 'Comparison',
              slug: 'comparison',
              bullets,
              tags: ['pricing', 'oss'],
              figures: [
                { type: 'stat', key: 's1', props: { heading: 'Stat figures', items: statItems } },
              ],
            },
            status: 'draft',
          },
        }),
      );
      expect(created.id).toBeTruthy();

      const got = parseToolResult<{
        data: {
          bullets: string[];
          tags: string[];
          figures: Array<{ type: string; props: { heading: string; items: string[] } }>;
        };
      }>(await c.callTool({ name: 'cms_get_entry', arguments: { id: created.id } }));
      expect(got.data.bullets).toEqual(bullets);
      expect(got.data.tags).toEqual(['pricing', 'oss']);
      expect(got.data.figures[0]!.props.items).toEqual(statItems);

      const editedBullets = [...bullets, 'new bullet'];
      const editedItems = ['20–30% | budget on top of list price'];
      const updated = parseToolResult<{ version: number }>(
        await c.callTool({
          name: 'cms_update_entry',
          arguments: {
            id: created.id,
            ifVersion: created.version,
            data: {
              bullets: editedBullets,
              tags: ['lock-in'],
              figures: [
                { type: 'stat', key: 's1', props: { heading: 'Stat figures', items: editedItems } },
              ],
            },
          },
        }),
      );
      expect(updated.version).toBeGreaterThan(created.version);

      const reread = parseToolResult<{
        data: { bullets: string[]; tags: string[]; figures: Array<{ props: { items: string[] } }> };
      }>(await c.callTool({ name: 'cms_get_entry', arguments: { id: created.id } }));
      expect(reread.data.bullets).toEqual(editedBullets);
      expect(reread.data.tags).toEqual(['lock-in']);
      expect(reread.data.figures[0]!.props.items).toEqual(editedItems);

      const badSelect = (await c.callTool({
        name: 'cms_create_entry',
        arguments: {
          collection: 'stat-cards',
          slug: 'bad-select',
          data: { title: 'Bad', slug: 'bad-select', tags: ['not-a-choice'] },
        },
      })) as { isError?: boolean; content?: Array<{ text?: string }> };
      expect(badSelect.isError).toBe(true);
      expect(badSelect.content?.[0]?.text).toContain('cms_invalid');

      const badArray = (await c.callTool({
        name: 'cms_create_entry',
        arguments: {
          collection: 'stat-cards',
          slug: 'bad-array',
          data: { title: 'Bad', slug: 'bad-array', bullets: 'not an array' },
        },
      })) as { isError?: boolean; content?: Array<{ text?: string }> };
      expect(badArray.isError).toBe(true);
      expect(badArray.content?.[0]?.text).toContain('cms_invalid');
    });
  }, 30_000);
});

function retarget(url: string, baseUrl: string): string {
  return url.replace(/^https?:\/\/[^/]+/, baseUrl);
}

async function countViewEvents(
  db: ReturnType<typeof createDb>,
  orgId: string,
  source: 'pixel' | 'beacon',
): Promise<number> {
  const r = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(schema.analyticsViewEvents)
    .where(sql`org_id = ${orgId} AND source = ${source}`);
  return r[0]?.n ?? 0;
}

async function waitFor(check: () => Promise<boolean>, timeoutMs = 2000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await check()) return;
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error('waitFor: condition not met before timeout');
}

function parseToolResult<T>(result: unknown): T {
  const r = result as { content?: Array<{ type: string; text?: string }> };
  const text = r.content?.[0]?.text ?? '';
  return JSON.parse(text) as T;
}

async function fetchUntil(
  url: string,
  predicate: (r: Response) => boolean,
  timeoutMs = 2000,
): Promise<Response> {
  const deadline = Date.now() + timeoutMs;
  let last = await fetch(url);
  while (!predicate(last) && Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 50));
    last = await fetch(url);
  }
  return last;
}
