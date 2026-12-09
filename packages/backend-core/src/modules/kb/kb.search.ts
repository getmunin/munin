import { Injectable, Inject, Logger } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import {
  describeError,
  embeddingColumnType,
  getCurrentContext,
  type Audience,
} from '@getmunin/core';
import { CONTAINS_QUERY_MIN, snippetAround } from '../../common/contains-search.ts';
import { EmbeddingProviderHolder } from './embedding.provider.ts';
import { KbService, type DocumentDirectoryRow } from './kb.service.ts';

export interface DirectoryDocumentSource {
  findDirectoryDocuments: KbService['findDirectoryDocuments'];
}

export interface SearchHit {
  documentId: string;
  spaceId: string;
  title: string;
  excerpt: string;
  sourceUrl: string | null;
  audiences: Audience[];
  score: number;
  source: 'fts' | 'vector' | 'both';
}

export interface DocumentSearchRow extends DocumentDirectoryRow {
  excerpt: string | null;
}

export interface SearchInput {
  query: string;
  lexicalOnly?: boolean;
  spaceId?: string;
  limit?: number;
}

const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 50;
const RRF_K = 60;
const VECTOR_CANDIDATES = 50;
const FTS_CANDIDATES = 50;

type FtsRow = {
  document_id: string;
  space_id: string;
  title: string;
  source_url: string | null;
  audiences: Audience[];
  excerpt: string;
  rank: number;
  rn: number;
} & Record<string, unknown>;

type VectorRow = {
  document_id: string;
  space_id: string;
  title: string;
  source_url: string | null;
  audiences: Audience[];
  excerpt: string;
  similarity: number;
  rn: number;
} & Record<string, unknown>;

@Injectable()
export class KbSearchService {
  private readonly logger = new Logger(KbSearchService.name);

  constructor(
    @Inject(EmbeddingProviderHolder) private readonly embeddings: EmbeddingProviderHolder,
    @Inject(KbService) private readonly kb: DirectoryDocumentSource,
  ) {}

  async searchDirectory(input: {
    query: string;
    spaceId?: string;
    limit?: number;
  }): Promise<{ items: DocumentSearchRow[] }> {
    const query = input.query.trim();
    if (query.length < CONTAINS_QUERY_MIN) return { items: [] };
    const limit = clampLimit(input.limit, 30, MAX_LIMIT);
    const contains = await this.kb.findDirectoryDocuments({
      spaceId: input.spaceId,
      contains: query,
      limit,
    });
    const seen = new Set(contains.map((row) => row.id));
    const related = (
      await this.search({ query, spaceId: input.spaceId, limit, lexicalOnly: true })
    ).filter(
      (hit) => !seen.has(hit.documentId),
    );
    const relatedRows = new Map(
      (
        await this.kb.findDirectoryDocuments({
          spaceId: input.spaceId,
          ids: related.map((hit) => hit.documentId),
          limit,
        })
      ).map((row) => [row.id, row]),
    );
    const items: DocumentSearchRow[] = [
      ...contains.map(({ body, ...row }) => ({ ...row, excerpt: snippetAround(body, query) })),
      ...related.flatMap((hit) => {
        const row = relatedRows.get(hit.documentId);
        if (!row) return [];
        const { body: _body, ...rest } = row;
        return [{ ...rest, excerpt: hit.excerpt || null }];
      }),
    ];
    return { items: items.slice(0, limit) };
  }

  async search(input: SearchInput): Promise<SearchHit[]> {
    const ctx = getCurrentContext();
    const limit = clampLimit(input.limit, DEFAULT_LIMIT, MAX_LIMIT);
    const trimmed = input.query.trim();
    if (!trimmed) return [];

    const ftsRows = await ctx.db.execute<FtsRow>(sql`
      WITH q AS (SELECT websearch_to_tsquery('english', ${trimmed}) AS tsq),
      ranked AS (
        SELECT
          d.id            AS document_id,
          d.space_id      AS space_id,
          d.title         AS title,
          d.source_url    AS source_url,
          d.audiences     AS audiences,
          ts_headline('english', left(d.body, 600), q.tsq,
            'StartSel=,StopSel=,MaxWords=40,MinWords=15,ShortWord=3') AS excerpt,
          ts_rank_cd(d.fts, q.tsq) AS rank,
          ROW_NUMBER() OVER (ORDER BY ts_rank_cd(d.fts, q.tsq) DESC) AS rn
        FROM kb_documents d, q
        WHERE d.fts @@ q.tsq
          ${input.spaceId ? sql`AND d.space_id = ${input.spaceId}` : sql``}
      )
      SELECT * FROM ranked
      WHERE rank > 0
      ORDER BY rank DESC
      LIMIT ${FTS_CANDIDATES}
    `);

    const queryVec = input.lexicalOnly ? undefined : await this.embedQuery(trimmed);
    const colType = sql.raw(embeddingColumnType());
    const vectorRows = queryVec
      ? await ctx.db.execute<VectorRow>(sql`
          WITH ranked AS (
            SELECT
              d.id            AS document_id,
              d.space_id      AS space_id,
              d.title         AS title,
              d.source_url    AS source_url,
              d.audiences     AS audiences,
              left(c.content, 400) AS excerpt,
              1 - (c.embedding <=> ${formatVector(queryVec)}::${colType}) AS similarity,
              ROW_NUMBER() OVER (
                PARTITION BY c.document_id
                ORDER BY c.embedding <=> ${formatVector(queryVec)}::${colType} ASC
              ) AS chunk_rn
            FROM kb_document_chunks c
            JOIN kb_documents d ON d.id = c.document_id
            WHERE c.embedding IS NOT NULL
              ${input.spaceId ? sql`AND d.space_id = ${input.spaceId}` : sql``}
          )
          SELECT
            document_id, space_id, title, source_url, audiences, excerpt, similarity,
            ROW_NUMBER() OVER (ORDER BY similarity DESC) AS rn
          FROM ranked
          WHERE chunk_rn = 1
          ORDER BY similarity DESC
          LIMIT ${VECTOR_CANDIDATES}
        `)
      : [];

    return reciprocalRankFuse(ftsRows, vectorRows, limit);
  }

  private async embedQuery(query: string): Promise<number[] | undefined> {
    try {
      const [vector] = await this.embeddings.get().embed([query]);
      return vector;
    } catch (err) {
      this.logger.warn(`kb search fell back to full-text only: ${describeError(err)}`);
      return undefined;
    }
  }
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

  for (const row of ftsRows) {
    const score = 1 / (RRF_K + row.rn);
    merged.set(row.document_id, {
      hit: {
        documentId: row.document_id,
        spaceId: row.space_id,
        title: row.title,
        excerpt: row.excerpt,
        sourceUrl: row.source_url,
        audiences: row.audiences,
      },
      ftsScore: score,
      vectorScore: 0,
    });
  }
  for (const row of vectorRows) {
    const score = 1 / (RRF_K + row.rn);
    const existing = merged.get(row.document_id);
    if (existing) {
      existing.vectorScore = score;
      if (!existing.hit.excerpt) existing.hit.excerpt = row.excerpt;
    } else {
      merged.set(row.document_id, {
        hit: {
          documentId: row.document_id,
          spaceId: row.space_id,
          title: row.title,
          excerpt: row.excerpt,
          sourceUrl: row.source_url,
          audiences: row.audiences,
        },
        ftsScore: 0,
        vectorScore: score,
      });
    }
  }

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
