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
  : 'Set TEST_DATABASE_URL to a Postgres URL to run contacts controller tests.';

const HOUR = 60 * 60 * 1000;

interface Row {
  id: string;
  name: string | null;
  email: string | null;
  companyName: string | null;
  reach: string;
  waitingOn: string | null;
  lastContactedAt: string | null;
}

interface DirectoryPage {
  items: Row[];
  nextCursor: string | null;
  total?: number;
  company?: { id: string; name: string } | null;
}

(skipReason ? describe.skip : describe)('contacts directory routes', () => {
  let app: INestApplication;
  let baseUrl: string;
  let db: ReturnType<typeof createDb>;
  let orgId: string;
  let sessionToken: string;
  const ids: Record<string, string> = {};

  beforeAll(async () => {
    process.env.MUNIN_AUTH_SECRET ??= 'test-secret-do-not-use-in-prod';
    process.env.MUNIN_KEY_PEPPER ??= 'test-pepper';
    process.env.MUNIN_EMBEDDING_PROVIDER = 'stub';
    process.env.MUNIN_MAIL_PROVIDER = 'stub';
    process.env.MUNIN_WEBHOOK_WORKER_DISABLED = '1';
    process.env.MUNIN_CMS_SCHEDULE_WORKER_DISABLED = '1';

    await runMigrations(TEST_URL!);
    process.env.DATABASE_URL = TEST_URL!.replace(
      /(postgres(?:ql)?:\/\/)[^:@]+:[^@]+@/,
      '$1munin_app:munin_app@',
    );

    db = createDb(TEST_URL!, { serviceRole: true });
    await db.execute(sql`SELECT set_config('app.bypass_rls', 'on', false)`);

    const label = `contacts-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
    const [org] = await db.insert(schema.orgs).values({ name: `Org ${label}` }).returning();
    orgId = org!.id;
    const [user] = await db
      .insert(schema.users)
      .values({ email: `${label}@example.com`, name: 'Kari Nordmann' })
      .returning();
    await db.insert(schema.orgMembers).values({ orgId, userId: user!.id, role: 'owner', isDefault: true });
    sessionToken = randomToken(32);
    await db.insert(schema.sessions).values({
      userId: user!.id,
      token: sessionToken,
      expiresAt: new Date(Date.now() + HOUR),
    });

    const [acme, globex] = await db
      .insert(schema.crmCompanies)
      .values([
        { orgId, name: 'Acme' },
        { orgId, name: 'Globex' },
      ])
      .returning();
    ids['acme'] = acme!.id;
    ids['globex'] = globex!.id;

    const [eu] = await db.insert(schema.endUsers).values({ orgId, name: 'Ola' }).returning();

    const consent = { consentLawfulBasis: 'consent', consentGivenAt: new Date('2026-01-01T00:00:00Z') };
    const seed: Array<[string, typeof schema.crmContacts.$inferInsert]> = [
      ['kari', { orgId, name: 'Kari Nordmann', email: 'kari@example.com', companyId: ids['acme'], tags: ['vip'], ...consent }],
      ['ola', { orgId, name: 'Ola Nordmann', email: 'ola@example.com', endUserId: eu!.id, companyId: ids['globex'] }],
      ['ola2', { orgId, name: 'Ola Nordmann', email: 'ola.two@example.com', ...consent }],
      ['per', { orgId, name: 'Per Hansen', email: 'per@example.com', doNotContact: true, unsubscribedAt: new Date(), ...consent }],
      ['lise', { orgId, name: 'Lise Berg', email: 'lise@example.com', doNotContact: true, unsubscribedAt: new Date(), tags: ['vip'], ...consent }],
      ['nils', { orgId, name: 'Nils Dahl', email: 'nils@example.com', unsubscribedAt: new Date(), ...consent }],
      ['bounce', { orgId, name: 'Berit Bounce', email: 'Bounce@example.com', ...consent }],
      ['promo', { orgId, name: 'Kampanje 10% rabatt', ...consent }],
      ['plain', { orgId, name: 'Kampanje 100 rabatt', ...consent }],
      ['phoneOnly', { orgId, phone: '+4712345678', ...consent }],
      ['blank', { orgId, ...consent }],
      ['merged', { orgId, name: 'Kari Duplikat', email: 'kari.dup@example.com', customFields: { mergedInto: 'cct_keeper' } }],
    ];
    for (const [key, values] of seed) {
      const [row] = await db.insert(schema.crmContacts).values(values).returning();
      ids[key] = row!.id;
    }

    await db.insert(schema.crmActivities).values({
      orgId,
      type: 'note',
      subject: 'Unsubscribed',
      contactId: ids['lise'],
      actorType: 'agent',
      actorId: 'outreach-unsubscribe',
      metadata: { unsubscribe: { campaignId: 'ocmp_x', method: 'link' } },
    });
    await db.insert(schema.crmAddressDeliverability).values({
      orgId,
      address: 'bounce@example.com',
      state: 'undeliverable',
      reason: 'hard_bounce',
    });
    const [segment] = await db
      .insert(schema.crmSegments)
      .values({
        orgId,
        name: 'VIP',
        filterDefinition: { tagsAny: ['vip'] },
        createdByActorType: 'user',
        createdByActorId: user!.id,
      })
      .returning();
    ids['segment'] = segment!.id;

    await db.execute(
      sql`UPDATE crm_contacts SET custom_fields = jsonb_build_object('mergedInto', ${ids['kari']}::text) WHERE id = ${ids['merged']}`,
    );
    const [proposal] = await db
      .insert(schema.crmMergeProposals)
      .values({
        orgId,
        contactAId: ids['ola']!,
        contactBId: ids['ola2']!,
        confidence: 'high',
        recommendedKeeperId: ids['ola']!,
        proposedByActorType: 'agent',
        proposedByActorId: 'agent:test',
      })
      .returning();
    ids['proposal'] = proposal!.id;

    const [channel] = await db
      .insert(schema.convChannels)
      .values({ orgId, type: 'email', vendor: 'munin', name: 'Support inbox' })
      .returning();
    const [sender] = await db
      .insert(schema.convContacts)
      .values({ orgId, name: 'Kari', email: 'KARI@example.com' })
      .returning();
    const [kariConv] = await db
      .insert(schema.convConversations)
      .values({ orgId, displayId: 1, channelId: channel!.id, contactId: sender!.id, subject: 'Invoice' })
      .returning();
    ids['kariConv'] = kariConv!.id;
    const [olaConv] = await db
      .insert(schema.convConversations)
      .values({ orgId, displayId: 2, channelId: channel!.id, endUserId: eu!.id, subject: 'Delivery' })
      .returning();
    ids['olaConv'] = olaConv!.id;
    ids['channel'] = channel!.id;
    const t0 = Date.parse('2026-03-01T09:00:00Z');
    await db.insert(schema.convMessages).values([
      { orgId, conversationId: kariConv!.id, authorType: 'end_user', authorId: sender!.id, body: 'Hi', createdAt: new Date(t0) },
      { orgId, conversationId: kariConv!.id, authorType: 'user', authorId: user!.id, body: 'Note', internal: true, createdAt: new Date(t0 + 60_000) },
      { orgId, conversationId: olaConv!.id, authorType: 'end_user', authorId: eu!.id, body: 'Where is it?', createdAt: new Date(t0) },
      { orgId, conversationId: olaConv!.id, authorType: 'user', authorId: user!.id, body: 'On its way', createdAt: new Date(t0 + 60_000) },
    ]);

    const sameMs = ['000101', '000202', '000303', '000404'];
    for (const [i, key] of ['promo', 'plain', 'phoneOnly', 'blank'].entries()) {
      await db.execute(
        sql`UPDATE crm_contacts SET updated_at = ${`2026-02-01T10:00:00.${sameMs[i]}Z`}::timestamptz WHERE id = ${ids[key]}`,
      );
    }
    await db.execute(
      sql`UPDATE crm_contacts SET last_contacted_at = '2026-02-10T10:00:00Z' WHERE id = ${ids['kari']}`,
    );
    await db.execute(
      sql`UPDATE crm_contacts SET last_contacted_at = '2026-02-12T10:00:00Z' WHERE id = ${ids['per']}`,
    );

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

  async function list(query = ''): Promise<DirectoryPage> {
    const res = await get(`/v1/crm/contacts${query ? `?${query}` : ''}`);
    expect(res.status).toBe(200);
    return (await res.json()) as DirectoryPage;
  }

  async function walk(query: string, limit: number): Promise<{ pages: DirectoryPage[]; ids: string[] }> {
    const pages: DirectoryPage[] = [];
    let cursor: string | null = null;
    do {
      const page = await list(
        `${query}${query ? '&' : ''}limit=${limit}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`,
      );
      pages.push(page);
      cursor = page.nextCursor;
    } while (cursor && pages.length < 50);
    return { pages, ids: pages.flatMap((page) => page.items.map((row) => row.id)) };
  }

  const visible = () =>
    ['kari', 'ola', 'ola2', 'per', 'lise', 'nils', 'bounce', 'promo', 'plain', 'phoneOnly', 'blank'].map(
      (key) => ids[key]!,
    );

  it('lists every contact except merged duplicates, with the total on the first page only', async () => {
    const page = await list('limit=200');
    expect(page.items.map((row) => row.id).sort()).toEqual(visible().sort());
    expect(page.items.map((row) => row.id)).not.toContain(ids['merged']);
    expect(page.total).toBe(11);
    expect(page.company).toBeNull();

    const { pages } = await walk('', 4);
    expect(pages[0]!.total).toBe(11);
    for (const later of pages.slice(1)) expect(later).not.toHaveProperty('total');
  });

  it.each(['updated', 'contacted', 'name'])(
    'pages through sort=%s without repeating or skipping rows',
    async (sort) => {
      const all = (await list(`sort=${sort}&limit=200`)).items.map((row) => row.id);
      const { ids: walked } = await walk(`sort=${sort}`, 2);
      expect(walked).toEqual(all);
      expect(new Set(walked).size).toBe(walked.length);
    },
  );

  it('sorts by name with rows that have no name, email or phone last', async () => {
    const rows = (await list('sort=name&limit=200')).items;
    expect(rows[rows.length - 1]!.id).toBe(ids['blank']);
    const olaAt = rows.flatMap((row, i) => (row.name === 'Ola Nordmann' ? [i] : []));
    expect(olaAt).toHaveLength(2);
    expect(olaAt[1]! - olaAt[0]!).toBe(1);
  });

  it('sorts by last contacted with never-contacted contacts after the rest', async () => {
    const rows = (await list('sort=contacted&limit=200')).items.map((row) => row.id);
    expect(rows.slice(0, 2)).toEqual([ids['per'], ids['kari']]);
  });

  it('searches name, email, phone, title and company name, and treats % literally', async () => {
    const byName = (await list('q=nordmann')).items.map((row) => row.id).sort();
    expect(byName).toEqual([ids['kari'], ids['ola'], ids['ola2']].sort());
    expect((await list('q=acme')).items.map((row) => row.id)).toEqual([ids['kari']]);
    expect((await list('q=4712345')).items.map((row) => row.id)).toEqual([ids['phoneOnly']]);
    expect((await list(`q=${encodeURIComponent('0%')}`)).items.map((row) => row.id)).toEqual([
      ids['promo'],
    ]);
  });

  it('derives reachability and filters on it', async () => {
    const reach = Object.fromEntries((await list('limit=200')).items.map((row) => [row.id, row.reach]));
    expect(reach[ids['kari']!]).toBe('reachable');
    expect(reach[ids['ola']!]).toBe('no_consent');
    expect(reach[ids['per']!]).toBe('do_not_contact');
    expect(reach[ids['lise']!]).toBe('unsubscribed');
    expect(reach[ids['nils']!]).toBe('unsubscribed');
    expect(reach[ids['bounce']!]).toBe('undeliverable');

    const unsubscribedPage = await list('status=unsubscribed');
    expect(unsubscribedPage.items.map((row) => row.id).sort()).toEqual([ids['lise'], ids['nils']].sort());
    expect(unsubscribedPage.total).toBe(2);
    expect((await list('status=do_not_contact')).items.map((row) => row.id)).toEqual([ids['per']]);
    expect((await list('status=undeliverable')).items.map((row) => row.id)).toEqual([ids['bounce']]);
  });

  it('says who has the next move and filters on it', async () => {
    const waiting = Object.fromEntries((await list('limit=200')).items.map((row) => [row.id, row.waitingOn]));
    expect(waiting[ids['kari']!]).toBe('team');
    expect(waiting[ids['ola']!]).toBe('contact');
    expect(waiting[ids['ola2']!]).toBeNull();

    const team = await list('waiting=team');
    expect(team.items.map((row) => row.id)).toEqual([ids['kari']]);
    expect(team.total).toBe(1);
    expect((await list('waiting=contact')).items.map((row) => row.id)).toEqual([ids['ola']]);
    expect((await list('waiting=team&status=no_consent')).items).toEqual([]);
  });

  it('filters by segment and by company, and names the company on the first page', async () => {
    const vip = (await list(`segmentId=${ids['segment']}`)).items.map((row) => row.id).sort();
    expect(vip).toEqual([ids['kari'], ids['lise']].sort());

    const acme = await list(`companyId=${ids['acme']}`);
    expect(acme.items.map((row) => row.id)).toEqual([ids['kari']]);
    expect(acme.company).toEqual({ id: ids['acme'], name: 'Acme' });
    expect(acme.items[0]!.companyName).toBe('Acme');
  });

  it('combines search with filters', async () => {
    const rows = (await list(`q=nordmann&status=reachable`)).items.map((row) => row.id).sort();
    expect(rows).toEqual([ids['kari'], ids['ola2']].sort());
  });

  it('refuses a cursor it did not issue, an unknown status and a missing segment with codes', async () => {
    const badCursor = await get('/v1/crm/contacts?cursor=not-a-cursor');
    expect(badCursor.status).toBe(400);
    expect(((await badCursor.json()) as { code: string }).code).toBe('crm_invalid_cursor');

    const badStatus = await get('/v1/crm/contacts?status=vip');
    expect(badStatus.status).toBe(400);
    expect(((await badStatus.json()) as { code: string }).code).toBe('crm_invalid');

    const missing = await get('/v1/crm/contacts?segmentId=cseg_missing');
    expect(missing.status).toBe(400);
    expect(((await missing.json()) as { code: string }).code).toBe('crm_segment_not_found');
  });

  describe('profile', () => {
    interface Profile {
      contact: { id: string; name: string | null };
      reach: string;
      nextMove: { waitingOn: string; conversationId: string } | null;
      mergedInto: { id: string; name: string | null } | null;
      duplicates: Array<{ proposalId: string; otherId: string; otherName: string | null }>;
      company: { id: string; name: string } | null;
      segments: Array<{ id: string; name: string }>;
      stats: {
        conversations: number;
        openConversations: number;
        latestOpenConversationId: string | null;
        messagesFromContact: number;
      };
    }

    async function profile(key: string): Promise<Profile> {
      const res = await get(`/v1/crm/contacts/${ids[key]}`);
      expect(res.status).toBe(200);
      return (await res.json()) as Profile;
    }

    it('shows company, segments, reachability, conversation counts and the next move', async () => {
      const kari = await profile('kari');
      expect(kari.contact.id).toBe(ids['kari']);
      expect(kari.reach).toBe('reachable');
      expect(kari.company).toMatchObject({ id: ids['acme'], name: 'Acme' });
      expect(kari.segments).toEqual([{ id: ids['segment'], name: 'VIP' }]);
      expect(kari.nextMove).toMatchObject({ waitingOn: 'team', conversationId: ids['kariConv'] });
      expect(kari.stats).toMatchObject({
        conversations: 1,
        openConversations: 1,
        latestOpenConversationId: ids['kariConv'],
        messagesFromContact: 1,
      });
      expect(kari.duplicates).toEqual([]);
      expect(kari.mergedInto).toBeNull();
    });

    it('names the pending duplicate on both sides of a merge proposal', async () => {
      const ola = await profile('ola');
      expect(ola.duplicates).toEqual([
        { proposalId: ids['proposal'], otherId: ids['ola2'], otherName: 'Ola Nordmann', otherEmail: 'ola.two@example.com' },
      ]);
      expect(ola.nextMove).toMatchObject({ waitingOn: 'contact' });
      const ola2 = await profile('ola2');
      expect(ola2.duplicates.map((d) => d.otherId)).toEqual([ids['ola']]);
      expect(ola2.segments).toEqual([]);
    });

    it('points a merged duplicate at the contact that was kept', async () => {
      const merged = await profile('merged');
      expect(merged.mergedInto).toEqual({ id: ids['kari'], name: 'Kari Nordmann' });
    });

    it('tells unsubscribed apart from do-not-contact', async () => {
      expect((await profile('lise')).reach).toBe('unsubscribed');
      expect((await profile('per')).reach).toBe('do_not_contact');
      expect((await profile('bounce')).reach).toBe('undeliverable');
    });

    it('answers 404 with a translatable code for an unknown contact', async () => {
      const res = await get('/v1/crm/contacts/cct_missing');
      expect(res.status).toBe(404);
      expect(((await res.json()) as { code: string }).code).toBe('crm_contact_not_found');
    });
  });

  describe('timeline', () => {
    interface TimelineItem {
      key: string;
      kind: string;
      actor: string;
      at: string;
      refId: string | null;
      count: number | null;
    }
    interface TimelinePage {
      items: TimelineItem[];
      nextCursor: string | null;
    }

    beforeAll(async () => {
      const stamps = [
        '2026-03-02T10:00:00.123456Z',
        '2026-03-02T10:00:00.123789Z',
        '2026-03-02T10:00:00.123999Z',
        '2026-03-03T10:00:00.000000Z',
        '2026-03-04T10:00:00.000000Z',
        '2026-03-05T10:00:00.000000Z',
      ];
      for (const [i, at] of stamps.entries()) {
        await db.execute(sql`SELECT set_config('app.bypass_rls', 'on', false)`);
        await db.execute(
          sql`INSERT INTO crm_activities (id, org_id, type, subject, contact_id, actor_type, actor_id, created_at)
              VALUES (${`cac_tl_${i}`}, ${orgId}, 'note', ${`Note ${i}`}, ${ids['kari']}, 'agent', 'agent:test', ${at}::timestamptz)`,
        );
      }
    });

    async function timeline(key: string, query = ''): Promise<TimelinePage> {
      const res = await get(`/v1/crm/contacts/${ids[key]}/timeline${query ? `?${query}` : ''}`);
      expect(res.status).toBe(200);
      return (await res.json()) as TimelinePage;
    }

    async function walk(key: string, query: string): Promise<string[]> {
      const keys: string[] = [];
      let cursor: string | null = null;
      for (let guard = 0; guard < 20; guard += 1) {
        const page: TimelinePage = await timeline(
          key,
          [query, cursor ? `before=${encodeURIComponent(cursor)}` : ''].filter(Boolean).join('&'),
        );
        keys.push(...page.items.map((item) => item.key));
        cursor = page.nextCursor;
        if (!cursor) break;
      }
      return keys;
    }

    it('stitches the contact record, consent, conversations and activities newest first', async () => {
      const page = await timeline('kari');
      const kinds = page.items.map((item) => item.kind);
      expect(new Set(kinds)).toEqual(new Set(['contact_created', 'consent_given', 'conversation', 'activity']));
      expect(kinds.filter((kind) => kind === 'activity')).toHaveLength(6);
      const times = page.items.map((item) => Date.parse(item.at));
      expect([...times].sort((a, b) => b - a)).toEqual(times);
      const conversation = page.items.find((item) => item.kind === 'conversation');
      expect(conversation).toMatchObject({ refId: ids['kariConv'], count: 1, actor: 'contact' });
      expect(page.items.find((item) => item.kind === 'consent_given')?.actor).toBe('contact');
      expect(page.items.find((item) => item.kind === 'contact_created')?.actor).toBe('system');
      expect(page.nextCursor).toBeNull();
    });

    it('pages through rows that share a millisecond without repeating or skipping one', async () => {
      const all = (await timeline('kari')).items.map((item) => item.key);
      expect(await walk('kari', 'limit=2')).toEqual(all);
    });

    it('filters on who acted on the server, across pages', async () => {
      const team = await walk('kari', 'actor=team&limit=4');
      expect(team).toHaveLength(6);
      expect(team.every((key) => key.startsWith('activity:'))).toBe(true);
      const contact = (await timeline('kari', 'actor=contact')).items.map((item) => item.kind).sort();
      expect(contact).toEqual(['consent_given', 'conversation']);
    });

    it('refuses a cursor it did not issue and an unknown contact with codes', async () => {
      const bad = await get(`/v1/crm/contacts/${ids['kari']}/timeline?before=bm9wZQ`);
      expect(bad.status).toBe(400);
      expect(((await bad.json()) as { code: string }).code).toBe('crm_invalid_cursor');
      const missing = await get('/v1/crm/contacts/cct_missing/timeline');
      expect(missing.status).toBe(404);
      expect(((await missing.json()) as { code: string }).code).toBe('crm_contact_not_found');
      expect((await get(`/v1/crm/contacts/${ids['kari']}/timeline?actor=robot`)).status).toBe(400);
    });
  });

  describe('records', () => {
    it('reports no connection per domain without calling any vendor, and 404s an unknown contact', async () => {
      const res = await get(`/v1/crm/contacts/${ids['kari']}/records`);
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({ orders: { state: 'none' }, bookings: { state: 'none' } });
      const missing = await get('/v1/crm/contacts/cct_missing/records');
      expect(missing.status).toBe(404);
      expect(((await missing.json()) as { code: string }).code).toBe('crm_contact_not_found');
    });

    it('keeps a connection whose stored secret cannot be read to its own group instead of failing the request', async () => {
      await db.insert(schema.connectorConnections).values({
        id: 'cco_records_broken',
        orgId,
        vendor: 'shopify',
        domain: 'commerce',
        name: 'Acme shop',
        config: { shopDomain: 'acme-shop.invalid', apiVersion: '2025-01', encryptedAccessToken: 'x' },
        active: true,
        credentialState: 'active',
      });
      try {
        const res = await get(`/v1/crm/contacts/${ids['kari']}/records`);
        expect(res.status).toBe(200);
        expect(await res.json()).toEqual({
          orders: {
            state: 'ready',
            groups: [{ connection: { id: 'cco_records_broken', name: 'Acme shop', vendor: 'shopify' }, state: 'error' }],
          },
          bookings: { state: 'none' },
        });
      } finally {
        await db.delete(schema.connectorConnections).where(eq(schema.connectorConnections.id, 'cco_records_broken'));
      }
    });
  });

  describe('conversations', () => {
    async function post(path: string, body: unknown): Promise<Response> {
      return fetch(`${baseUrl}${path}`, {
        method: 'POST',
        headers: {
          Cookie: `better-auth.session_token=${sessionToken}.placeholder-sig`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
      });
    }

    async function detail(id: string): Promise<{ crmContactId: string | null }> {
      const res = await get(`/v1/conversations/${id}`);
      expect(res.status).toBe(200);
      return (await res.json()) as { crmContactId: string | null };
    }

    async function conversationIds(path: string): Promise<string[]> {
      const res = await get(path);
      expect(res.status).toBe(200);
      return ((await res.json()) as { items: Array<{ id: string }> }).items.map((item) => item.id);
    }

    it('names the CRM contact behind a conversation by sender email, ignoring case, or by end user', async () => {
      expect((await detail(ids['kariConv']!)).crmContactId).toBe(ids['kari']);
      expect((await detail(ids['olaConv']!)).crmContactId).toBe(ids['ola']);
    });

    it('filters the conversation list and the queue to one contact', async () => {
      expect(await conversationIds(`/v1/conversations?contactId=${ids['kari']}`)).toEqual([ids['kariConv']]);
      expect(await conversationIds(`/v1/conversations/queue?contactId=${ids['ola']}`)).toEqual([ids['olaConv']]);
      expect(await conversationIds(`/v1/conversations/queue?contactId=${ids['blank']}`)).toEqual([]);
    });

    it('refuses a contactId given more than once on the list and the queue', async () => {
      const twice = `contactId=${ids['kari']}&contactId=${ids['ola']}`;
      expect((await get(`/v1/conversations?${twice}`)).status).toBe(400);
      expect((await get(`/v1/conversations/queue?${twice}`)).status).toBe(400);
    });

    it('adds the sender of a conversation as a contact and links the conversation to it', async () => {
      const [stranger] = await db
        .insert(schema.endUsers)
        .values({ orgId, name: 'Per' })
        .returning();
      const [conv] = await db
        .insert(schema.convConversations)
        .values({ orgId, displayId: 3, channelId: ids['channel']!, endUserId: stranger!.id, subject: 'Hello' })
        .returning();
      await db.insert(schema.convMessages).values({
        orgId,
        conversationId: conv!.id,
        authorType: 'end_user',
        authorId: stranger!.id,
        body: 'Hei',
      });
      expect((await detail(conv!.id)).crmContactId).toBeNull();

      const res = await post('/v1/crm/contacts/from-conversation', { conversationId: conv!.id, name: 'Per Nordmann' });
      expect(res.status).toBe(200);
      const result = (await res.json()) as { action: string; contactId: string | null };
      expect(result.action).toBe('created');
      expect(result.contactId).not.toBeNull();
      expect((await detail(conv!.id)).crmContactId).toBe(result.contactId);
    });

    it('refuses an unknown conversation and a bad body with codes', async () => {
      const missing = await post('/v1/crm/contacts/from-conversation', { conversationId: 'ccv_missing' });
      expect(missing.status).toBe(404);
      expect(((await missing.json()) as { code: string }).code).toBe('conv_not_found');
      expect((await post('/v1/crm/contacts/from-conversation', {})).status).toBe(400);
    });
  });

  it('answers 401 without a session', async () => {
    const res = await fetch(`${baseUrl}/v1/crm/contacts`);
    expect(res.status).toBe(401);
  });
});
