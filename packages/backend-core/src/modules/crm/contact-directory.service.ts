import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { schema } from '@getmunin/db';
import { getCurrentContext } from '@getmunin/core';
import { and, asc, eq, ilike, inArray, or, sql, type SQL } from 'drizzle-orm';
import {
  decodeKeysetCursor,
  decodeTextCursor,
  encodeKeysetCursor,
  encodeTextCursor,
  keysetBefore,
  keysetOrder,
  type KeysetPage,
} from '../../common/keyset-cursor.ts';
import { CONTAINS_QUERY_MIN, likePattern } from '../../common/contains-search.ts';
import { CrmService } from './crm.service.ts';
import { CrmInvalidError } from './crm.errors.ts';
import { segmentMatchFilters } from './segment-filter.ts';
import {
  contactReachSql,
  nextMovesByContact,
  notMergedSql,
  type ContactReach,
  type WaitingOn,
} from './contact-match.ts';

export const CONTACT_SORTS = ['updated', 'contacted', 'name'] as const;
export type ContactSort = (typeof CONTACT_SORTS)[number];

export interface ContactDirectoryRow {
  id: string;
  name: string | null;
  email: string | null;
  phone: string | null;
  title: string | null;
  companyId: string | null;
  companyName: string | null;
  tags: string[];
  reach: ContactReach;
  waitingOn: WaitingOn | null;
  lastContactedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ContactDirectoryPage extends KeysetPage<ContactDirectoryRow> {
  total?: number;
  company?: { id: string; name: string } | null;
}

export interface ContactDirectoryQuery {
  query?: string;
  segmentId?: string;
  companyId?: string;
  reach?: ContactReach;
  waitingOn?: WaitingOn;
  sort?: ContactSort;
  cursor?: string;
  limit?: number;
}

type SegmentReader = Pick<CrmService, 'getSegment'>;

const EPOCH = new Date(0);

function clampLimit(value: number | undefined): number {
  if (value === undefined || !Number.isFinite(value) || value <= 0) return 50;
  return Math.min(Math.floor(value), 200);
}

function invalidCursor(): CrmInvalidError {
  return new CrmInvalidError('cursor is not valid', { code: 'crm_invalid_cursor' });
}

@Injectable()
export class ContactDirectoryService {
  constructor(@Inject(CrmService) private readonly crm: SegmentReader) {}

  async listContactDirectory(input: ContactDirectoryQuery): Promise<ContactDirectoryPage> {
    const ctx = getCurrentContext();
    const orgId = ctx.actor!.orgId;
    const limit = clampLimit(input.limit);
    const sort = input.sort ?? 'updated';
    const c = schema.crmContacts;
    const companies = schema.crmCompanies;
    const reach = contactReachSql();
    const label = sql<string | null>`coalesce(
      nullif(lower(btrim(${c.name})), ''),
      nullif(lower(btrim(${c.email})), ''),
      nullif(btrim(${c.phone}), '')
    )`;
    const contacted = sql`coalesce(${c.lastContactedAt}, 'epoch'::timestamptz)`;

    const filters: SQL[] = [notMergedSql()];
    const query = input.query?.trim();
    if (query && query.length >= CONTAINS_QUERY_MIN) {
      const pattern = likePattern(query);
      filters.push(
        or(
          ilike(c.name, pattern),
          ilike(c.email, pattern),
          ilike(c.phone, pattern),
          ilike(c.title, pattern),
          ilike(companies.name, pattern),
        )!,
      );
    }
    if (input.segmentId) {
      const segment = await this.crm.getSegment(input.segmentId).catch((err: unknown) => {
        if (err instanceof NotFoundException) {
          throw new CrmInvalidError(`segment ${input.segmentId} not found`, {
            code: 'crm_segment_not_found',
          });
        }
        throw err;
      });
      filters.push(...segmentMatchFilters(segment.filterDefinition));
    }
    if (input.companyId) filters.push(eq(c.companyId, input.companyId));
    if (input.reach) filters.push(sql`(${reach}) = ${input.reach}`);

    let moves: Map<string, { waitingOn: WaitingOn }> | null = null;
    if (input.waitingOn) {
      moves = await nextMovesByContact(orgId);
      const ids = [...moves].filter(([, move]) => move.waitingOn === input.waitingOn).map(([id]) => id);
      if (ids.length === 0) {
        return {
          items: [],
          nextCursor: null,
          ...(input.cursor ? {} : { total: 0, company: await this.companyChip(input.companyId) }),
        };
      }
      filters.push(inArray(c.id, ids));
    }

    const where = and(...filters);
    let pageWhere: SQL | undefined = where;
    let order: SQL[];
    if (sort === 'name') {
      order = [asc(sql`(${label}) IS NULL`), asc(sql`coalesce(${label}, '')`), asc(c.id)];
      if (input.cursor) {
        const cursor = decodeTextCursor(input.cursor);
        if (!cursor) throw invalidCursor();
        pageWhere = and(
          where,
          sql`((${label}) IS NULL, coalesce(${label}, ''), ${c.id}) > (${cursor.text === ''}::boolean, ${cursor.text}::text, ${cursor.id}::text)`,
        );
      }
    } else {
      const time = sort === 'contacted' ? contacted : c.updatedAt;
      order = keysetOrder(time, c.id);
      if (input.cursor) {
        const cursor = decodeKeysetCursor(input.cursor);
        if (!cursor) throw invalidCursor();
        pageWhere = and(where, keysetBefore(time, c.id, cursor));
      }
    }

    const [rows, totalRows, company] = await Promise.all([
      ctx.db
        .select({
          id: c.id,
          name: c.name,
          email: c.email,
          phone: c.phone,
          title: c.title,
          companyId: c.companyId,
          companyName: companies.name,
          tags: c.tags,
          reach,
          sortLabel: label,
          lastContactedAt: c.lastContactedAt,
          createdAt: c.createdAt,
          updatedAt: c.updatedAt,
        })
        .from(c)
        .leftJoin(companies, eq(companies.id, c.companyId))
        .where(pageWhere)
        .orderBy(...order)
        .limit(limit + 1),
      input.cursor
        ? Promise.resolve(null)
        : ctx.db
            .select({ n: sql<number>`count(*)::int` })
            .from(c)
            .leftJoin(companies, eq(companies.id, c.companyId))
            .where(where),
      input.cursor ? Promise.resolve(undefined) : this.companyChip(input.companyId),
    ]);

    const page = rows.slice(0, limit);
    const pageMoves = moves ?? (await nextMovesByContact(orgId, page.map((row) => row.id)));
    const last = page[page.length - 1];
    let nextCursor: string | null = null;
    if (rows.length > limit && last) {
      if (sort === 'name') nextCursor = encodeTextCursor(last.sortLabel ?? '', last.id);
      else if (sort === 'contacted') nextCursor = encodeKeysetCursor(last.lastContactedAt ?? EPOCH, last.id);
      else nextCursor = encodeKeysetCursor(last.updatedAt, last.id);
    }

    return {
      items: page.map((row) => ({
        id: row.id,
        name: row.name,
        email: row.email,
        phone: row.phone,
        title: row.title,
        companyId: row.companyId,
        companyName: row.companyName,
        tags: row.tags ?? [],
        reach: row.reach,
        waitingOn: pageMoves.get(row.id)?.waitingOn ?? null,
        lastContactedAt: row.lastContactedAt ? row.lastContactedAt.toISOString() : null,
        createdAt: row.createdAt.toISOString(),
        updatedAt: row.updatedAt.toISOString(),
      })),
      nextCursor,
      ...(totalRows ? { total: totalRows[0]?.n ?? 0 } : {}),
      ...(company === undefined ? {} : { company }),
    };
  }

  private async companyChip(companyId: string | undefined): Promise<{ id: string; name: string } | null> {
    if (!companyId) return null;
    const ctx = getCurrentContext();
    const rows = await ctx.db
      .select({ id: schema.crmCompanies.id, name: schema.crmCompanies.name })
      .from(schema.crmCompanies)
      .where(eq(schema.crmCompanies.id, companyId))
      .limit(1);
    return rows[0] ?? null;
  }
}
