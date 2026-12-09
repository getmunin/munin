import { Inject, Injectable, Logger } from '@nestjs/common';
import { sql, type SQL, and, eq } from 'drizzle-orm';
import { describeError, embeddingColumnType, getCurrentContext } from '@getmunin/core';
import { CONTAINS_QUERY_MIN, snippetAround } from '../../common/contains-search.ts';
import type { Db, Tx } from '@getmunin/db';
import { schema } from '@getmunin/db';
import { DB } from '../../common/db/db.module.ts';
import { EmbeddingProviderHolder } from '../kb/embedding.provider.ts';
import {
  CmsService,
  deriveEntryTitle,
  type CmsEntryDirectoryRow,
  type EntryStatus,
} from './cms.service.ts';
import type { FieldDef } from './cms.fields.ts';
import {
  fitWithinBudget,
  summarizeEntryData,
  summarizeValues,
  type FieldSummaryNote,
} from './cms.summary.ts';
import {
  applyAssetExpansion,
  applyReferenceExpansion,
  buildInlineAssetSidecar,
  buildReferenceSidecar,
  collectAssetIds,
  collectInlineReferenceIds,
  collectReferenceIds,
  projectData,
  rewriteInlineAssets,
  type AssetSummary,
  type ExpandedEntry,
} from './cms.fields.ts';
import { loadAssetMap } from './cms.asset-loader.ts';
import { loadEntryMap } from './cms.entry-loader.ts';

export interface SearchHit {
  entryId: string;
  collectionId: string;
  collectionSlug: string;
  slug: string;
  locale: string;
  status: EntryStatus;
  data: Record<string, unknown>;
  assets?: Record<string, AssetSummary>;
  refs?: Record<string, ExpandedEntry>;
  excerpt: string;
  score: number;
  source: 'fts' | 'vector' | 'both';
  title?: string | null;
  fieldSummary?: Record<string, FieldSummaryNote>;
  truncated?: boolean;
}

export interface EntrySearchRow extends CmsEntryDirectoryRow {
  excerpt: string | null;
}

export interface SearchInput {
  query: string;
  lexicalOnly?: boolean;
  collection?: string;
  status?: EntryStatus;
  locale?: string;
  publishedOnly?: boolean;
  limit?: number;
  include?: string[];
  projection?: 'summary' | 'full';
}

const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 50;
const RRF_K = 60;
const VECTOR_CANDIDATES = 50;
const FTS_CANDIDATES = 50;

type FtsRow = {
  entry_id: string;
  collection_id: string;
  collection_slug: string;
  slug: string;
  locale: string;
  status: string;
  data: Record<string, unknown>;
  fields: FieldDef[];
  excerpt: string;
  rank: number;
  rn: number;
} & Record<string, unknown>;

type VectorRow = {
  entry_id: string;
  collection_id: string;
  collection_slug: string;
  slug: string;
  locale: string;
  status: string;
  data: Record<string, unknown>;
  fields: FieldDef[];
  excerpt: string;
  similarity: number;
  rn: number;
} & Record<string, unknown>;

@Injectable()
export class CmsSearchService {
  private readonly logger = new Logger(CmsSearchService.name);

  constructor(
    @Inject(EmbeddingProviderHolder) private readonly embeddings: EmbeddingProviderHolder,
    @Inject(CmsService) private readonly cms: CmsService,
    @Inject(DB) private readonly serviceDb: Db,
  ) {}

  async searchDirectory(input: {
    query: string;
    collectionId?: string;
    status?: EntryStatus;
    locale?: string;
    limit?: number;
  }): Promise<{ items: EntrySearchRow[] }> {
    const query = input.query.trim();
    if (query.length < CONTAINS_QUERY_MIN) return { items: [] };
    const limit = clampLimit(input.limit, 30, MAX_LIMIT);
    const scope = {
      collectionId: input.collectionId,
      status: input.status,
      locale: input.locale,
    };
    const contains = await this.cms.findDirectoryEntries({ ...scope, contains: query, limit });
    const seen = new Set(contains.map((row) => row.id));
    const related = (
      await this.search({
        query,
        collection: input.collectionId,
        status: input.status,
        locale: input.locale,
        limit,
        projection: 'summary',
        lexicalOnly: true,
      })
    ).filter((hit) => !seen.has(hit.entryId));
    const relatedRows = new Map(
      (
        await this.cms.findDirectoryEntries({
          ...scope,
          ids: related.map((hit) => hit.entryId),
          limit,
        })
      ).map((row) => [row.id, row]),
    );
    const items: EntrySearchRow[] = [
      ...contains.map(({ searchText, ...row }) => ({
        ...row,
        excerpt: snippetAround(searchText, query),
      })),
      ...related.flatMap((hit) => {
        const row = relatedRows.get(hit.entryId);
        if (!row) return [];
        const { searchText: _searchText, ...rest } = row;
        return [{ ...rest, excerpt: hit.excerpt || null }];
      }),
    ];
    return { items: items.slice(0, limit) };
  }

  async search(input: SearchInput, opts?: { orgId?: string }): Promise<SearchHit[]> {
    const limit = clampLimit(input.limit, DEFAULT_LIMIT, MAX_LIMIT);
    const trimmed = input.query.trim();
    if (!trimmed) return [];

    const db: Db | Tx = opts?.orgId ? this.serviceDb : getCurrentContext().db;

    const filters: SQL[] = [];
    if (opts?.orgId) {
      filters.push(sql`e.org_id = ${opts.orgId}`);
    }
    if (input.collection) {
      const col = opts?.orgId
        ? await this.lookupCollection(db, opts.orgId, input.collection)
        : await this.cms.getCollection(input.collection);
      if (!col) return [];
      filters.push(sql`e.collection_id = ${col.id}`);
    }
    if (input.status && !input.publishedOnly) {
      filters.push(sql`e.status = ${input.status}`);
    }
    if (input.publishedOnly) {
      filters.push(sql`e.status = 'published'`);
    }
    if (input.locale) {
      filters.push(sql`e.locale = ${input.locale}`);
    }
    const whereExpr =
      filters.length === 0
        ? sql`TRUE`
        : sql.join(filters, sql` AND `);

    const ftsRows = await db.execute<FtsRow>(sql`
      WITH q AS (SELECT websearch_to_tsquery('english', ${trimmed}) AS tsq),
      ranked AS (
        SELECT
          e.id              AS entry_id,
          e.collection_id   AS collection_id,
          c.slug            AS collection_slug,
          e.slug            AS slug,
          e.locale          AS locale,
          e.status          AS status,
          e.data            AS data,
          c.fields          AS fields,
          ts_headline('english', left(e.search_text, 600), q.tsq,
            'StartSel=,StopSel=,MaxWords=40,MinWords=15,ShortWord=3') AS excerpt,
          ts_rank_cd(e.fts, q.tsq) AS rank,
          ROW_NUMBER() OVER (ORDER BY ts_rank_cd(e.fts, q.tsq) DESC) AS rn
        FROM cms_entries e
        JOIN cms_collections c ON c.id = e.collection_id,
        q
        WHERE e.fts @@ q.tsq AND ${whereExpr}
      )
      SELECT * FROM ranked WHERE rank > 0 ORDER BY rank DESC LIMIT ${FTS_CANDIDATES}
    `);

    const queryVec = input.lexicalOnly ? undefined : await this.embedQuery(trimmed);
    const colType = sql.raw(embeddingColumnType());
    const vectorRows = queryVec
      ? await db.execute<VectorRow>(sql`
          SELECT
            e.id              AS entry_id,
            e.collection_id   AS collection_id,
            c.slug            AS collection_slug,
            e.slug            AS slug,
            e.locale          AS locale,
            e.status          AS status,
            e.data            AS data,
            c.fields          AS fields,
            left(e.search_text, 400) AS excerpt,
            1 - (e.embedding <=> ${formatVector(queryVec)}::${colType}) AS similarity,
            ROW_NUMBER() OVER (ORDER BY e.embedding <=> ${formatVector(queryVec)}::${colType} ASC) AS rn
          FROM cms_entries e
          JOIN cms_collections c ON c.id = e.collection_id
          WHERE e.embedding IS NOT NULL AND ${whereExpr}
          ORDER BY similarity DESC
          LIMIT ${VECTOR_CANDIDATES}
        `)
      : [];

    const fused = reciprocalRankFuse(ftsRows, vectorRows, limit);
    if (fused.length === 0) return fused;

    const fieldsByEntryId = new Map<string, FieldDef[]>();
    for (const row of ftsRows) fieldsByEntryId.set(row.entry_id, row.fields);
    for (const row of vectorRows) {
      if (!fieldsByEntryId.has(row.entry_id)) fieldsByEntryId.set(row.entry_id, row.fields);
    }

    const orgId = opts?.orgId ?? getCurrentContext().actor!.orgId;
    const ids = new Set<string>();
    for (const hit of fused) {
      const fields = fieldsByEntryId.get(hit.entryId);
      if (!fields) continue;
      for (const id of collectAssetIds(fields, hit.data)) ids.add(id);
    }
    const assets = await loadAssetMap(db, orgId, ids);
    for (const hit of fused) {
      const fields = fieldsByEntryId.get(hit.entryId);
      if (!fields) continue;
      const expanded = applyAssetExpansion(fields, hit.data, assets);
      const assetSidecar = buildInlineAssetSidecar(fields, expanded, assets);
      hit.data = rewriteInlineAssets(fields, expanded, assets);
      if (Object.keys(assetSidecar).length > 0) hit.assets = assetSidecar;
    }

    if (input.include?.includes('references') || input.include?.includes('*')) {
      const refIds = new Set<string>();
      for (const hit of fused) {
        const fields = fieldsByEntryId.get(hit.entryId);
        if (!fields) continue;
        for (const id of collectReferenceIds(fields, hit.data)) refIds.add(id);
        for (const id of collectInlineReferenceIds(fields, hit.data)) refIds.add(id);
      }
      const entryMap = await loadEntryMap(db, orgId, refIds, {
        publishedOnly: !!input.publishedOnly,
      });
      for (const hit of fused) {
        const fields = fieldsByEntryId.get(hit.entryId);
        if (!fields) continue;
        const refSidecar = buildReferenceSidecar(fields, hit.data, entryMap, hit.locale);
        hit.data = applyReferenceExpansion(fields, hit.data, entryMap);
        if (Object.keys(refSidecar).length > 0) hit.refs = refSidecar;
      }
    }

    if (input.projection === 'summary') {
      return summarizeHits(fused, fieldsByEntryId);
    }
    return fused;
  }

  private async embedQuery(query: string): Promise<number[] | undefined> {
    try {
      const [vector] = await this.embeddings.get().embed([query]);
      return vector;
    } catch (err) {
      this.logger.warn(`cms search fell back to full-text only: ${describeError(err)}`);
      return undefined;
    }
  }

  private async lookupCollection(
    db: Db | Tx,
    orgId: string,
    idOrSlug: string,
  ): Promise<{ id: string } | null> {
    const rows = await db
      .select({ id: schema.cmsCollections.id })
      .from(schema.cmsCollections)
      .where(
        and(
          eq(schema.cmsCollections.orgId, orgId),
          sql`(${schema.cmsCollections.id} = ${idOrSlug} OR ${schema.cmsCollections.slug} = ${idOrSlug})`,
        ),
      )
      .limit(1);
    return rows[0] ?? null;
  }
}

function summarizeHits(
  hits: SearchHit[],
  fieldsByEntryId: Map<string, FieldDef[]>,
): SearchHit[] {
  const { items } = fitWithinBudget((leadChars) =>
    hits.map((hit) => {
      const fields = fieldsByEntryId.get(hit.entryId) ?? [];
      const summary = summarizeEntryData(fields, hit.data, { leadChars });
      const derived = deriveEntryTitle(fields, hit.data);
      return {
        entryId: hit.entryId,
        collectionId: hit.collectionId,
        collectionSlug: hit.collectionSlug,
        slug: hit.slug,
        locale: hit.locale,
        status: hit.status,
        excerpt: hit.excerpt,
        score: hit.score,
        source: hit.source,
        title: derived.title,
        data: summary.data,
        fieldSummary: summary.fieldSummary,
        truncated: summary.truncated,
        ...(hit.assets ? { assets: hit.assets } : {}),
        ...(hit.refs ? { refs: summarizeRefs(hit.refs, leadChars) } : {}),
      };
    }),
  );
  return items;
}

function summarizeRefs(
  refs: Record<string, ExpandedEntry>,
  leadChars: number,
): Record<string, ExpandedEntry> {
  const out: Record<string, ExpandedEntry> = {};
  for (const [id, ref] of Object.entries(refs)) {
    out[id] = { ...ref, data: summarizeValues(ref.data, leadChars).data };
  }
  return out;
}

function reciprocalRankFuse(
  ftsRows: readonly FtsRow[],
  vectorRows: readonly VectorRow[],
  limit: number,
): SearchHit[] {
  const merged = new Map<
    string,
    {
      hit: Omit<SearchHit, 'score' | 'source'>;
      ftsScore: number;
      vectorScore: number;
    }
  >();

  function recordHit(
    row: FtsRow | VectorRow,
    score: number,
    isFts: boolean,
  ): void {
    const existing = merged.get(row.entry_id);
    if (existing) {
      if (isFts) existing.ftsScore = score;
      else existing.vectorScore = score;
      if (!existing.hit.excerpt) existing.hit.excerpt = row.excerpt;
      return;
    }
    merged.set(row.entry_id, {
      hit: {
        entryId: row.entry_id,
        collectionId: row.collection_id,
        collectionSlug: row.collection_slug,
        slug: row.slug,
        locale: row.locale,
        status: row.status as EntryStatus,
        data: projectData(row.fields, row.data),
        excerpt: row.excerpt,
      },
      ftsScore: isFts ? score : 0,
      vectorScore: isFts ? 0 : score,
    });
  }

  for (const row of ftsRows) recordHit(row, 1 / (RRF_K + row.rn), true);
  for (const row of vectorRows) recordHit(row, 1 / (RRF_K + row.rn), false);

  return [...merged.values()]
    .map(({ hit, ftsScore, vectorScore }): SearchHit => ({
      ...hit,
      score: ftsScore + vectorScore,
      source: ftsScore > 0 && vectorScore > 0 ? 'both' : ftsScore > 0 ? 'fts' : 'vector',
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

function formatVector(vec: number[]): string {
  return `[${vec.join(',')}]`;
}

function clampLimit(value: number | undefined, fallback: number, max: number): number {
  if (value === undefined || value <= 0) return fallback;
  return Math.min(value, max);
}
