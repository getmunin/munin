import { Injectable, Inject } from '@nestjs/common';
import {
  and,
  asc,
  desc,
  eq,
  ilike,
  inArray,
  isNull,
  ne,
  notInArray,
  or,
  sql,
  type SQL,
} from 'drizzle-orm';
import { likePattern } from '../../common/contains-search.ts';
import { schema } from '@getmunin/db';
import { newImportResult, resolveId } from '../../common/transfer/transfer.helpers.ts';
import {
  byReviewOrder,
  REVIEW_ROWS_MAX,
  decidedBefore,
  toDecidedActor,
  type DecidedQuery,
  type ReviewDecision,
  type ReviewOrder,
} from '../../common/review-decision.ts';
import type { IdMap, ImportResult } from '../../common/transfer/transfer.types.ts';
import {
  chunkDocument,
  contentHash,
  AGENT_RUNTIME_PROMPT_SPACE_SLUG,
  getCurrentContext,
  isSystemRuntimeDoc,
  WebhookDispatcher,
} from '@getmunin/core';
import type { ActorIdentity, Audience } from '@getmunin/core';
import { EmbeddingProviderHolder } from './embedding.provider.ts';
import { QUOTAS_SERVICE, type QuotasService } from '../../common/quotas/quotas.service.ts';
import {
  applyTextReplacements,
  describeReplacementFailure,
  type TextReplacement,
} from '../../common/text-replacements.ts';
import { countWords, SUMMARY_LEAD_CHARS } from '../cms/cms.summary.ts';
import {
  decodeKeysetCursor,
  keysetBefore,
  keysetOrder,
  toKeysetPage,
  type KeysetPage,
} from '../../common/keyset-cursor.ts';

const AUDIENCES: readonly Audience[] = ['admin', 'self_service'];

function normaliseAudiences(input: readonly string[] | undefined, fallback: readonly Audience[] = ['admin']): Audience[] {
  if (!input) return [...fallback];
  const dedup = new Set<Audience>();
  for (const v of input) {
    if ((AUDIENCES as readonly string[]).includes(v)) dedup.add(v as Audience);
  }
  if (dedup.size === 0) {
    throw new KbInvalidError(`audiences must be a non-empty subset of ${AUDIENCES.join(', ')}`);
  }
  return Array.from(dedup);
}

export class KbConflictError extends Error {
  readonly code = 'kb_version_conflict';
  constructor(public readonly currentVersion: number, public readonly providedVersion: number) {
    super(
      `kb_version_conflict: document is at version ${currentVersion}, write expected ${providedVersion}`,
    );
  }
}

export class KbNotFoundError extends Error {
  readonly code = 'kb_not_found';
  constructor(kind: string, id: string) {
    super(`kb_not_found: no ${kind} with id ${id} in this org`);
  }
}

export class KbInvalidError extends Error {
  readonly code: string;
  constructor(message: string, code = 'kb_invalid') {
    super(`${code}: ${message}`);
    this.code = code;
  }
}

export class KbCurationDecidedError extends Error {
  readonly code = 'kb_curation_decided';
  constructor(
    public readonly sourceConversationId: string,
    public readonly outcome: string,
    decidedAt: string,
    sourceMessageId?: string | null,
  ) {
    const from = sourceMessageId
      ? `message ${sourceMessageId} of conversation ${sourceConversationId}`
      : `conversation ${sourceConversationId}`;
    super(
      outcome === 'published'
        ? `kb_curation_decided: a candidate from ${from} was already published on ${decidedAt} — that knowledge is in the KB, so do not refile it. Create a document directly with kb_create_document if something genuinely new came up.`
        : `kb_curation_decided: a candidate from ${from} was dismissed on ${decidedAt} and dismissals are permanent — do not refile it. Read the decision with kb_list_curation_decisions.`,
    );
  }
}

export interface SpaceDto {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DocumentDto {
  id: string;
  spaceId: string;
  slug: string | null;
  title: string;
  body: string;
  sourceUrl: string | null;
  audiences: Audience[];
  version: number;
  tags: string[];
  isSystem: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface DocumentSummaryDto extends Omit<DocumentDto, 'body'> {
  body: string;
  bodySummary: { words: number; truncated: boolean };
}

export const DOCUMENT_RESPONSE_FORMATS = ['full', 'summary'] as const;
export type DocumentResponseFormat = (typeof DOCUMENT_RESPONSE_FORMATS)[number];

export interface CurationCandidateRefs {
  proposedTargetSpaceSlug: string | null;
  sourceConversationId: string | null;
  sourceMessageId: string | null;
  revisesDocumentId: string | null;
}

export interface RevisedDocumentRef {
  revisesDocumentTitle: string | null;
  revisesDocumentVersion: number | null;
}

export interface CurationCandidateSummary
  extends DocumentSummary,
    CurationCandidateRefs,
    RevisedDocumentRef {
  body: string;
  revisesDocumentBody: string | null;
}

export interface CurationCandidateDto extends DocumentDto, CurationCandidateRefs, RevisedDocumentRef {
  revisesDocumentBody: string | null;
}

export type CurationOutcome = 'dismissed' | 'published';

export interface CurationDecisionDto {
  id: string;
  sourceConversationId: string | null;
  sourceMessageId: string | null;
  candidateDocumentId: string;
  title: string;
  outcome: CurationOutcome;
  reason: string | null;
  publishedDocumentId: string | null;
  decidedByActorType: string;
  decidedByActorId: string;
  decidedByName: string | null;
  decidedAt: string;
}

export interface DocumentSummary {
  id: string;
  spaceId: string;
  slug: string | null;
  title: string;
  sourceUrl: string | null;
  audiences: Audience[];
  version: number;
  tags: string[];
  updatedAt: string;
}

export interface LastEditorDto {
  type: 'agent' | 'user';
  name: string | null;
}

export interface KbDocumentDetailDto extends DocumentDto {
  updatedBy: LastEditorDto;
}

export interface VersionMetaDto {
  version: number;
  title: string;
  createdAt: string;
  authorType: string;
  authorName: string | null;
}

export interface SpaceWithCountDto extends SpaceDto {
  documentCount: number;
}

export interface DocumentDirectoryRow extends DocumentSummary {
  isSystem: boolean;
  createdAt: string;
}

export interface VersionDto {
  id: string;
  documentId: string;
  version: number;
  title: string;
  body: string;
  audiences: Audience[];
  tags: string[];
  createdAt: string;
}

export interface KbSpaceExport {
  id: string;
  name: string;
  slug: string;
  description: string | null;
}

export interface KbDocumentExport {
  id: string;
  spaceId: string;
  slug: string | null;
  title: string;
  body: string;
  sourceUrl: string | null;
  audiences: Audience[];
  tags: string[];
}

export interface KbExportData {
  spaces: KbSpaceExport[];
  documents: KbDocumentExport[];
}

@Injectable()
export class KbService {
  constructor(
    @Inject(EmbeddingProviderHolder) private readonly embeddings: EmbeddingProviderHolder,
    @Inject(QUOTAS_SERVICE) private readonly quotas: QuotasService,
    @Inject(WebhookDispatcher) private readonly webhooks: WebhookDispatcher,
  ) {}

  async listSpaces(): Promise<SpaceDto[]> {
    const ctx = getCurrentContext();
    const rows = await ctx.db
      .select()
      .from(schema.kbSpaces)
      .orderBy(asc(schema.kbSpaces.name));
    return rows.map(toSpaceDto);
  }

  async createSpace(input: {
    name: string;
    slug: string;
    description?: string;
  }): Promise<SpaceDto> {
    const ctx = getCurrentContext();
    const actor = ctx.actor!;
    if (!isValidSlug(input.slug)) {
      throw new KbInvalidError('slug must be lowercase letters, digits and hyphens (1-64 chars)');
    }
    await this.quotas.assertCanAdd('kb_spaces');
    const existing = await ctx.db
      .select({ id: schema.kbSpaces.id })
      .from(schema.kbSpaces)
      .where(and(eq(schema.kbSpaces.orgId, actor.orgId), eq(schema.kbSpaces.slug, input.slug)))
      .limit(1);
    if (existing[0]) {
      throw new KbInvalidError(`a space with slug "${input.slug}" already exists`);
    }
    const [row] = await ctx.db
      .insert(schema.kbSpaces)
      .values({
        orgId: actor.orgId,
        name: input.name,
        slug: input.slug,
        description: input.description ?? null,
      })
      .returning();
    return toSpaceDto(row!);
  }

  async listDocuments(input: {
    spaceId?: string;
    tag?: string;
    limit?: number;
    order?: ReviewOrder;
  }): Promise<DocumentSummary[]> {
    const ctx = getCurrentContext();
    const limit = clampLimit(input.limit, 50, REVIEW_ROWS_MAX);
    const filters = [];
    if (input.spaceId) filters.push(eq(schema.kbDocuments.spaceId, input.spaceId));
    if (input.tag) {
      filters.push(sql`${schema.kbDocuments.tags} @> ${JSON.stringify([input.tag])}::jsonb`);
    }
    const rows = await ctx.db
      .select({
        id: schema.kbDocuments.id,
        spaceId: schema.kbDocuments.spaceId,
        slug: schema.kbDocuments.slug,
        title: schema.kbDocuments.title,
        sourceUrl: schema.kbDocuments.sourceUrl,
        audiences: schema.kbDocuments.audiences,
        version: schema.kbDocuments.version,
        tags: schema.kbDocuments.tags,
        updatedAt: schema.kbDocuments.updatedAt,
      })
      .from(schema.kbDocuments)
      .where(filters.length === 0 ? undefined : and(...filters))
      .orderBy(byReviewOrder(schema.kbDocuments.updatedAt, input.order))
      .limit(limit);
    return rows.map((r) => ({
      id: r.id,
      spaceId: r.spaceId,
      slug: r.slug,
      title: r.title,
      sourceUrl: r.sourceUrl,
      audiences: r.audiences,
      version: r.version,
      tags: r.tags,
      updatedAt: r.updatedAt.toISOString(),
    }));
  }

  async listSpacesWithCounts(): Promise<SpaceWithCountDto[]> {
    const ctx = getCurrentContext();
    const documentCount = sql<number>`count(${schema.kbDocuments.id})::int`;
    const rows = await ctx.db
      .select({ space: schema.kbSpaces, documentCount })
      .from(schema.kbSpaces)
      .leftJoin(schema.kbDocuments, eq(schema.kbDocuments.spaceId, schema.kbSpaces.id))
      .where(ne(schema.kbSpaces.slug, CURATION_INBOX_SLUG))
      .groupBy(schema.kbSpaces.id)
      .orderBy(asc(schema.kbSpaces.name));
    return rows.map((r) => ({ ...toSpaceDto(r.space), documentCount: Number(r.documentCount) }));
  }

  async listDocumentsPage(input: {
    spaceId?: string;
    tag?: string;
    cursor?: string;
    limit?: number;
  }): Promise<KeysetPage<DocumentDirectoryRow>> {
    const ctx = getCurrentContext();
    const limit = clampLimit(input.limit, 50, 200);
    const filters = this.visibleDocumentFilters(input.spaceId);
    if (input.tag) {
      filters.push(sql`${schema.kbDocuments.tags} @> ${JSON.stringify([input.tag])}::jsonb`);
    }
    if (input.cursor !== undefined) {
      const cursor = decodeKeysetCursor(input.cursor);
      if (!cursor) throw new KbInvalidError('cursor is not valid', 'kb_invalid_cursor');
      filters.push(keysetBefore(schema.kbDocuments.updatedAt, schema.kbDocuments.id, cursor));
    }
    const rows = await ctx.db
      .select(DIRECTORY_COLUMNS)
      .from(schema.kbDocuments)
      .where(and(...filters))
      .orderBy(...keysetOrder(schema.kbDocuments.updatedAt, schema.kbDocuments.id))
      .limit(limit + 1);
    const page = toKeysetPage(rows, limit, (r) => ({ at: r.updatedAt, id: r.id }));
    return { nextCursor: page.nextCursor, items: page.items.map(toDirectoryRow) };
  }

  async findDirectoryDocuments(input: {
    spaceId?: string;
    ids?: string[];
    contains?: string;
    limit: number;
  }): Promise<(DocumentDirectoryRow & { body: string })[]> {
    const ctx = getCurrentContext();
    const filters = this.visibleDocumentFilters(input.spaceId);
    if (input.ids) {
      if (input.ids.length === 0) return [];
      filters.push(inArray(schema.kbDocuments.id, input.ids));
    }
    const pattern = input.contains ? likePattern(input.contains) : null;
    if (pattern) {
      filters.push(
        or(ilike(schema.kbDocuments.title, pattern), ilike(schema.kbDocuments.body, pattern))!,
      );
    }
    const rows = await ctx.db
      .select({ ...DIRECTORY_COLUMNS, body: schema.kbDocuments.body })
      .from(schema.kbDocuments)
      .where(and(...filters))
      .orderBy(
        ...(pattern ? [sql`(${schema.kbDocuments.title} ILIKE ${pattern}) DESC`] : []),
        desc(schema.kbDocuments.updatedAt),
        desc(schema.kbDocuments.id),
      )
      .limit(clampLimit(input.limit, 30, 200));
    return rows.map((r) => ({ ...toDirectoryRow(r), body: r.body }));
  }

  private visibleDocumentFilters(spaceId: string | undefined): SQL[] {
    const ctx = getCurrentContext();
    const hiddenSlugs = spaceId
      ? [CURATION_INBOX_SLUG]
      : [CURATION_INBOX_SLUG, AGENT_RUNTIME_PROMPT_SPACE_SLUG];
    const filters: SQL[] = [
      notInArray(
        schema.kbDocuments.spaceId,
        ctx.db
          .select({ id: schema.kbSpaces.id })
          .from(schema.kbSpaces)
          .where(inArray(schema.kbSpaces.slug, hiddenSlugs)),
      ),
    ];
    if (spaceId) filters.push(eq(schema.kbDocuments.spaceId, spaceId));
    return filters;
  }

  async getDocument(id: string): Promise<DocumentDto> {
    const ctx = getCurrentContext();
    const rows = await ctx.db
      .select()
      .from(schema.kbDocuments)
      .where(eq(schema.kbDocuments.id, id))
      .limit(1);
    const row = rows[0];
    if (!row) throw new KbNotFoundError('document', id);
    return toDocumentDto(row);
  }

  async getDocumentDetail(id: string): Promise<KbDocumentDetailDto> {
    const ctx = getCurrentContext();
    const rows = await ctx.db
      .select({ document: schema.kbDocuments, editorName: schema.users.name })
      .from(schema.kbDocuments)
      .leftJoin(
        schema.users,
        and(
          eq(schema.kbDocuments.updatedByType, 'user'),
          eq(schema.users.id, schema.kbDocuments.updatedById),
        ),
      )
      .where(eq(schema.kbDocuments.id, id))
      .limit(1);
    const row = rows[0];
    if (!row) throw new KbNotFoundError('document', id);
    return {
      ...toDocumentDto(row.document),
      updatedBy: {
        type: row.document.updatedByType === 'user' ? 'user' : 'agent',
        name: row.editorName,
      },
    };
  }

  async createDocument(input: {
    spaceId: string;
    title: string;
    body: string;
    sourceUrl?: string | null;
    audiences?: readonly string[];
    tags?: string[];
    slug?: string;
  }): Promise<DocumentDto> {
    const ctx = getCurrentContext();
    const actor = ctx.actor!;
    const space = await this.loadSpace(input.spaceId);
    await this.quotas.assertCanAdd('kb_documents');
    if (input.slug !== undefined && !isValidSlug(input.slug)) {
      throw new KbInvalidError(`slug must match [a-z0-9][a-z0-9-]{0,63}`);
    }
    const sourceUrl = normaliseSourceUrl(input.sourceUrl);
    const audiences = normaliseAudiences(input.audiences);
    const hash = contentHash(input.title, input.body);
    const isSystem = isSystemRuntimeDoc(space.slug, input.slug ?? null);
    const [doc] = await ctx.db
      .insert(schema.kbDocuments)
      .values({
        orgId: actor.orgId,
        spaceId: input.spaceId,
        slug: input.slug ?? null,
        title: input.title,
        body: input.body,
        sourceUrl,
        audiences,
        version: 1,
        contentHash: hash,
        tags: input.tags ?? [],
        isSystem,
        ...stampCreator(actor),
      })
      .returning();
    await this.snapshotVersion(doc!, actor);
    await this.regenerateChunks(doc!);
    await this.webhooks.emit({
      type: 'kb.document.created',
      payload: {
        spaceId: doc!.spaceId,
        documentId: doc!.id,
        slug: doc!.slug,
        version: doc!.version,
      },
    });
    return toDocumentDto(doc!);
  }

  async getDocumentBySlug(
    spaceSlug: string,
    docSlug: string,
  ): Promise<DocumentDto | null> {
    const ctx = getCurrentContext();
    const rows = await ctx.db
      .select({ doc: schema.kbDocuments })
      .from(schema.kbDocuments)
      .innerJoin(schema.kbSpaces, eq(schema.kbSpaces.id, schema.kbDocuments.spaceId))
      .where(and(eq(schema.kbSpaces.slug, spaceSlug), eq(schema.kbDocuments.slug, docSlug)))
      .limit(1);
    const row = rows[0];
    return row ? toDocumentDto(row.doc) : null;
  }

  async updateDocument(input: {
    id: string;
    ifVersion: number;
    title?: string;
    body?: string;
    textReplacements?: TextReplacement[];
    sourceUrl?: string | null;
    audiences?: readonly string[];
    tags?: string[];
  }): Promise<DocumentDto> {
    const ctx = getCurrentContext();
    const actor = ctx.actor!;
    const existing = await this.loadForUpdate(input.id);
    if (existing.version !== input.ifVersion) {
      throw new KbConflictError(existing.version, input.ifVersion);
    }
    const newTitle = input.title ?? existing.title;
    const newBody = replaceBodyText(existing.body, input.body, input.textReplacements);
    const newSourceUrl =
      input.sourceUrl === undefined ? existing.sourceUrl : normaliseSourceUrl(input.sourceUrl);
    const newAudiences = input.audiences === undefined
      ? existing.audiences
      : normaliseAudiences(input.audiences);
    const newTags = input.tags ?? existing.tags;
    const newHash = contentHash(newTitle, newBody);
    const contentChanged = newHash !== existing.contentHash;

    const [updated] = await ctx.db
      .update(schema.kbDocuments)
      .set({
        title: newTitle,
        body: newBody,
        sourceUrl: newSourceUrl,
        audiences: newAudiences,
        tags: newTags,
        contentHash: newHash,
        version: existing.version + 1,
        updatedAt: new Date(),
        ...stampUpdater(actor),
      })
      .where(eq(schema.kbDocuments.id, input.id))
      .returning();

    await this.snapshotVersion(updated!, actor);
    if (contentChanged) {
      await this.regenerateChunks(updated!);
    }
    await this.webhooks.emit({
      type: 'kb.document.updated',
      payload: {
        spaceId: updated!.spaceId,
        documentId: updated!.id,
        slug: updated!.slug,
        version: updated!.version,
      },
    });
    return toDocumentDto(updated!);
  }

  presentDocument(
    doc: DocumentDto,
    format: DocumentResponseFormat,
  ): DocumentDto | DocumentSummaryDto {
    return format === 'full' ? doc : summarizeDocumentDto(doc);
  }

  async deleteDocument(input: { id: string; ifVersion: number }): Promise<{ deleted: true }> {
    const existing = await this.loadForUpdate(input.id);
    if (existing.isSystem) {
      throw new KbInvalidError(
        `document ${input.id} is system-managed and cannot be deleted (content can still be edited via kb_update_document)`,
      );
    }
    if (existing.version !== input.ifVersion) {
      throw new KbConflictError(existing.version, input.ifVersion);
    }
    return this.removeDocument(existing, { emitCandidateDismissed: true });
  }

  private async removeDocument(
    existing: typeof schema.kbDocuments.$inferSelect,
    opts: { emitCandidateDismissed: boolean; reason?: string },
  ): Promise<{ deleted: true }> {
    const ctx = getCurrentContext();
    await ctx.db.delete(schema.kbDocuments).where(eq(schema.kbDocuments.id, existing.id));
    await this.webhooks.emit({
      type: 'kb.document.deleted',
      payload: {
        spaceId: existing.spaceId,
        documentId: existing.id,
        slug: existing.slug,
      },
    });
    if (opts.emitCandidateDismissed && existing.tags.includes('candidate')) {
      const refs = extractCandidateRefs(existing.tags);
      await this.recordCurationDecision({
        sourceConversationId: refs.sourceConversationId,
        sourceMessageId: refs.sourceMessageId,
        candidateDocumentId: existing.id,
        title: existing.title,
        outcome: 'dismissed',
        reason: opts.reason ?? null,
        publishedDocumentId: null,
      });
      await this.webhooks.emit({
        type: 'kb.curation_candidate.dismissed',
        payload: {
          candidateDocumentId: existing.id,
          title: existing.title,
          reason: opts.reason ?? null,
          ...refs,
        },
      });
    }
    return { deleted: true };
  }

  private async recordCurationDecision(input: {
    sourceConversationId: string | null;
    sourceMessageId?: string | null;
    candidateDocumentId: string;
    title: string;
    outcome: CurationOutcome;
    reason: string | null;
    publishedDocumentId: string | null;
  }): Promise<void> {
    const ctx = getCurrentContext();
    const actor = ctx.actor!;
    await ctx.db.insert(schema.kbCurationDecisions).values({
      orgId: actor.orgId,
      sourceConversationId: input.sourceConversationId,
      sourceMessageId: input.sourceMessageId ?? null,
      candidateDocumentId: input.candidateDocumentId,
      title: input.title,
      outcome: input.outcome,
      reason: input.reason,
      publishedDocumentId: input.publishedDocumentId,
      decidedByActorType: actor.type === 'user' ? 'user' : 'agent',
      decidedByActorId: actor.id,
      decidedAt: new Date(),
    });
  }

  async dismissCurationCandidate(input: {
    id: string;
    ifVersion: number;
    reason?: string;
  }): Promise<{ dismissed: true; id: string; sourceConversationId: string | null }> {
    const existing = await this.loadForUpdate(input.id);
    if (!existing.tags.includes('candidate')) {
      throw new KbInvalidError(
        `document ${input.id} is not a curation candidate (missing 'candidate' tag)`,
      );
    }
    if (existing.version !== input.ifVersion) {
      throw new KbConflictError(existing.version, input.ifVersion);
    }
    await this.removeDocument(existing, {
      emitCandidateDismissed: true,
      reason: input.reason,
    });
    return {
      dismissed: true,
      id: input.id,
      sourceConversationId: extractCandidateRefs(existing.tags).sourceConversationId,
    };
  }

  async listCurationDecisions(input?: {
    outcome?: CurationOutcome;
    sourceConversationId?: string;
    limit?: number;
  }): Promise<CurationDecisionDto[]> {
    const ctx = getCurrentContext();
    const filters = [];
    if (input?.outcome) filters.push(eq(schema.kbCurationDecisions.outcome, input.outcome));
    if (input?.sourceConversationId) {
      filters.push(
        eq(schema.kbCurationDecisions.sourceConversationId, input.sourceConversationId),
      );
    }
    const rows = await ctx.db
      .select({
        decision: schema.kbCurationDecisions,
        decidedByName: schema.users.name,
      })
      .from(schema.kbCurationDecisions)
      .leftJoin(
        schema.users,
        and(
          eq(schema.kbCurationDecisions.decidedByActorType, 'user'),
          eq(schema.users.id, schema.kbCurationDecisions.decidedByActorId),
        ),
      )
      .where(filters.length ? and(...filters) : undefined)
      .orderBy(desc(schema.kbCurationDecisions.decidedAt))
      .limit(clampLimit(input?.limit, 50, 200));
    return rows.map((row) => toCurationDecisionDto(row.decision, row.decidedByName));
  }

  async listDecided(input: DecidedQuery): Promise<ReviewDecision<CurationDecisionDto>[]> {
    const ctx = getCurrentContext();
    const rows = await ctx.db
      .select({
        decision: schema.kbCurationDecisions,
        decidedByName: schema.users.name,
      })
      .from(schema.kbCurationDecisions)
      .leftJoin(
        schema.users,
        and(
          eq(schema.kbCurationDecisions.decidedByActorType, 'user'),
          eq(schema.users.id, schema.kbCurationDecisions.decidedByActorId),
        ),
      )
      .where(
        decidedBefore(
          schema.kbCurationDecisions.decidedAt,
          schema.kbCurationDecisions.id,
          input.cursor,
        ),
      )
      .orderBy(desc(schema.kbCurationDecisions.decidedAt), desc(schema.kbCurationDecisions.id))
      .limit(clampLimit(input.limit, 50, 200));

    return rows.map(({ decision, decidedByName }) => ({
      id: decision.id,
      decidedAt: decision.decidedAt.toISOString(),
      outcome: decision.outcome === 'published' ? ('approved' as const) : ('dismissed' as const),
      reason: decision.reason,
      decidedBy: toDecidedActor(
        decision.decidedByActorType,
        decision.decidedByActorId,
        decidedByName,
      ),
      producedRef: decision.publishedDocumentId
        ? { type: 'kb_document' as const, id: decision.publishedDocumentId }
        : null,
      raw: toCurationDecisionDto(decision, decidedByName),
    }));
  }

  async listCurationCandidates(
    limit?: number,
    order?: ReviewOrder,
  ): Promise<CurationCandidateSummary[]> {
    const items = await this.listDocuments({ tag: 'candidate', limit: limit ?? 200, order });
    const withRefs = items.map((d) => ({ ...d, ...extractCandidateRefs(d.tags) }));
    const docs = await this.loadDocumentBodies([
      ...withRefs.map((c) => c.id),
      ...withRefs.map((c) => c.revisesDocumentId).filter((id): id is string => id !== null),
    ]);
    return withRefs.map((c) => ({
      ...c,
      ...revisedRefOf(docs, c.revisesDocumentId),
      body: docs.get(c.id)?.body ?? '',
      revisesDocumentBody: c.revisesDocumentId
        ? (docs.get(c.revisesDocumentId)?.body ?? null)
        : null,
    }));
  }

  async getCurationCandidate(id: string): Promise<CurationCandidateDto> {
    const doc = await this.getDocument(id);
    if (!doc.tags.includes('candidate')) {
      throw new KbInvalidError(`document ${id} is not a curation candidate`);
    }
    const refs = extractCandidateRefs(doc.tags);
    const revised = await this.loadDocumentBodies(
      refs.revisesDocumentId ? [refs.revisesDocumentId] : [],
    );
    const hit = refs.revisesDocumentId ? revised.get(refs.revisesDocumentId) : undefined;
    return {
      ...doc,
      ...refs,
      ...revisedRefOf(revised, refs.revisesDocumentId),
      revisesDocumentBody: hit?.body ?? null,
    };
  }

  private async loadDocumentBodies(
    ids: string[],
  ): Promise<Map<string, { title: string; version: number; body: string }>> {
    const unique = Array.from(new Set(ids));
    if (unique.length === 0) return new Map();
    const ctx = getCurrentContext();
    const rows = await ctx.db
      .select({
        id: schema.kbDocuments.id,
        title: schema.kbDocuments.title,
        version: schema.kbDocuments.version,
        body: schema.kbDocuments.body,
      })
      .from(schema.kbDocuments)
      .where(inArray(schema.kbDocuments.id, unique));
    return new Map(
      rows.map((r) => [r.id, { title: r.title, version: r.version, body: r.body }]),
    );
  }

  async proposeCurationCandidate(input: {
    subject: string;
    draftBody: string;
    sourceConversationId?: string;
    sourceMessageIds?: string[];
    proposedTargetSpaceSlug?: string;
  }): Promise<DocumentDto> {
    const sourceMessageId = input.sourceMessageIds?.[0];
    if (input.sourceConversationId) {
      await this.assertSourceNotDecided(input.sourceConversationId, sourceMessageId);
    }
    const space = await this.ensureCurationInboxSpace();
    const doc = await this.createDocument({
      spaceId: space.id,
      title: input.subject,
      body: input.draftBody,
      audiences: ['admin'],
      tags: dedupeTags([
        'curation',
        'candidate',
        ...(input.sourceConversationId ? [`source:${input.sourceConversationId}`] : []),
        ...(sourceMessageId ? [`source-msg:${sourceMessageId}`] : []),
        ...(input.proposedTargetSpaceSlug ? [`target:${input.proposedTargetSpaceSlug}`] : []),
      ]),
    });
    await this.webhooks.emit({
      type: 'kb.curation_candidate.proposed',
      payload: {
        candidateDocumentId: doc.id,
        title: doc.title,
        proposedTargetSpaceSlug: input.proposedTargetSpaceSlug ?? null,
        sourceConversationId: input.sourceConversationId ?? null,
        spaceId: doc.spaceId,
      },
    });
    return doc;
  }

  async proposeCurationRevision(input: {
    revisesDocumentId: string;
    draftBody: string;
    subject?: string;
    sourceConversationId?: string;
    sourceMessageId?: string;
  }): Promise<DocumentDto> {
    const revised = await this.loadForUpdate(input.revisesDocumentId);
    if (revised.tags.includes('candidate')) {
      throw new KbInvalidError(
        `document ${input.revisesDocumentId} is itself a curation candidate — revise the published document instead`,
      );
    }
    if (revised.isSystem) {
      throw new KbInvalidError(
        `document ${input.revisesDocumentId} is agent-runtime configuration, not reference material — edit it directly with kb_update_document`,
      );
    }
    if (input.sourceConversationId) {
      await this.assertSourceNotDecided(input.sourceConversationId, input.sourceMessageId);
    }
    const space = await this.ensureCurationInboxSpace();
    const doc = await this.createDocument({
      spaceId: space.id,
      title: input.subject ?? revised.title,
      body: input.draftBody,
      audiences: ['admin'],
      tags: dedupeTags([
        'curation',
        'candidate',
        'revision',
        `revises:${revised.id}`,
        ...(input.sourceConversationId ? [`source:${input.sourceConversationId}`] : []),
        ...(input.sourceMessageId ? [`source-msg:${input.sourceMessageId}`] : []),
      ]),
    });
    await this.webhooks.emit({
      type: 'kb.curation_candidate.proposed',
      payload: {
        candidateDocumentId: doc.id,
        title: doc.title,
        proposedTargetSpaceSlug: null,
        sourceConversationId: input.sourceConversationId ?? null,
        revisesDocumentId: revised.id,
        spaceId: doc.spaceId,
      },
    });
    return doc;
  }

  async publishCurationCandidate(input: {
    candidateDocumentId: string;
    targetSpaceSlug: string;
    ifVersion: number;
    audiences?: readonly string[];
  }): Promise<DocumentDto> {
    const ctx = getCurrentContext();
    const candidate = await this.loadForUpdate(input.candidateDocumentId);
    if (!candidate.tags.includes('candidate')) {
      throw new KbInvalidError(
        `document ${input.candidateDocumentId} is not a curation candidate (missing 'candidate' tag)`,
      );
    }
    if (candidate.tags.includes('revision')) {
      throw new KbInvalidError(
        `candidate ${input.candidateDocumentId} proposes a revision to an existing document — publish it with kb_publish_curation_revision, which writes a new version of that document instead of creating a second one`,
      );
    }
    if (candidate.version !== input.ifVersion) {
      throw new KbConflictError(candidate.version, input.ifVersion);
    }
    const targetSpaceRows = await ctx.db
      .select()
      .from(schema.kbSpaces)
      .where(eq(schema.kbSpaces.slug, input.targetSpaceSlug))
      .limit(1);
    let targetSpace = targetSpaceRows[0];
    if (!targetSpace) {
      if (!isValidSlug(input.targetSpaceSlug)) {
        throw new KbInvalidError(
          `cannot auto-create space: slug "${input.targetSpaceSlug}" must be lowercase letters, digits and hyphens (1-64 chars)`,
        );
      }
      const created = await this.createSpace({
        name: humaniseSlug(input.targetSpaceSlug),
        slug: input.targetSpaceSlug,
        description: 'Auto-created from KB curation.',
      });
      const rows = await ctx.db
        .select()
        .from(schema.kbSpaces)
        .where(eq(schema.kbSpaces.id, created.id))
        .limit(1);
      targetSpace = rows[0];
      if (!targetSpace) throw new KbInvalidError('failed to auto-create target space');
    }
    const audiences = input.audiences
      ? normaliseAudiences(input.audiences)
      : (['admin', 'self_service'] as Audience[]);
    const carriedTags = stripCandidateTags(candidate.tags);
    const published = await this.createDocument({
      spaceId: targetSpace.id,
      title: candidate.title,
      body: candidate.body,
      sourceUrl: candidate.sourceUrl,
      audiences,
      tags: carriedTags,
    });
    await this.removeDocument(candidate, { emitCandidateDismissed: false });
    await this.recordCurationDecision({
      sourceConversationId: extractCandidateRefs(candidate.tags).sourceConversationId,
      candidateDocumentId: candidate.id,
      title: candidate.title,
      outcome: 'published',
      reason: null,
      publishedDocumentId: published.id,
    });
    await this.webhooks.emit({
      type: 'kb.curation_candidate.published',
      payload: {
        candidateDocumentId: candidate.id,
        publishedDocumentId: published.id,
        targetSpaceSlug: input.targetSpaceSlug,
        targetSpaceId: targetSpace.id,
        title: candidate.title,
      },
    });
    return published;
  }

  async publishCurationRevision(input: {
    candidateDocumentId: string;
    ifCandidateVersion: number;
    ifDocumentVersion: number;
  }): Promise<DocumentDto> {
    const candidate = await this.loadForUpdate(input.candidateDocumentId);
    if (!candidate.tags.includes('candidate')) {
      throw new KbInvalidError(
        `document ${input.candidateDocumentId} is not a curation candidate (missing 'candidate' tag)`,
      );
    }
    const refs = extractCandidateRefs(candidate.tags);
    if (!refs.revisesDocumentId) {
      throw new KbInvalidError(
        `candidate ${input.candidateDocumentId} does not revise an existing document — publish it with kb_publish_curation_candidate and a target space`,
      );
    }
    if (candidate.version !== input.ifCandidateVersion) {
      throw new KbConflictError(candidate.version, input.ifCandidateVersion);
    }
    const revised = await this.loadForUpdate(refs.revisesDocumentId);
    if (revised.version !== input.ifDocumentVersion) {
      throw new KbConflictError(revised.version, input.ifDocumentVersion);
    }
    const published = await this.updateDocument({
      id: revised.id,
      ifVersion: input.ifDocumentVersion,
      body: candidate.body,
    });
    await this.removeDocument(candidate, { emitCandidateDismissed: false });
    await this.recordCurationDecision({
      sourceConversationId: refs.sourceConversationId,
      sourceMessageId: refs.sourceMessageId,
      candidateDocumentId: candidate.id,
      title: candidate.title,
      outcome: 'published',
      reason: null,
      publishedDocumentId: published.id,
    });
    await this.webhooks.emit({
      type: 'kb.curation_candidate.published',
      payload: {
        candidateDocumentId: candidate.id,
        publishedDocumentId: published.id,
        revisedDocumentId: published.id,
        revisedToVersion: published.version,
        targetSpaceId: published.spaceId,
        title: published.title,
      },
    });
    return published;
  }

  private async assertSourceNotDecided(
    sourceConversationId: string,
    sourceMessageId?: string,
  ): Promise<void> {
    const ctx = getCurrentContext();
    const [decided] = await ctx.db
      .select({
        outcome: schema.kbCurationDecisions.outcome,
        decidedAt: schema.kbCurationDecisions.decidedAt,
        sourceMessageId: schema.kbCurationDecisions.sourceMessageId,
      })
      .from(schema.kbCurationDecisions)
      .where(
        and(
          eq(schema.kbCurationDecisions.sourceConversationId, sourceConversationId),
          sourceMessageId
            ? or(
                isNull(schema.kbCurationDecisions.sourceMessageId),
                eq(schema.kbCurationDecisions.sourceMessageId, sourceMessageId),
              )
            : undefined,
        ),
      )
      .orderBy(desc(schema.kbCurationDecisions.decidedAt))
      .limit(1);
    if (!decided) return;
    throw new KbCurationDecidedError(
      sourceConversationId,
      decided.outcome,
      decided.decidedAt.toISOString(),
      decided.sourceMessageId,
    );
  }

  private async ensureCurationInboxSpace(): Promise<SpaceDto> {
    const ctx = getCurrentContext();
    const rows = await ctx.db
      .select()
      .from(schema.kbSpaces)
      .where(eq(schema.kbSpaces.slug, CURATION_INBOX_SLUG))
      .limit(1);
    const existing = rows[0];
    if (existing) return toSpaceDto(existing);
    return this.createSpace({
      name: 'Curation inbox',
      slug: CURATION_INBOX_SLUG,
      description:
        'Drafted KB-document candidates from resolved-handover conversations. Review with kb_list_documents tag=candidate, then promote with kb_publish_curation_candidate.',
    });
  }

  async listVersions(documentId: string): Promise<VersionDto[]> {
    const ctx = getCurrentContext();
    await this.assertDocumentExists(documentId);
    const rows = await ctx.db
      .select()
      .from(schema.kbDocumentVersions)
      .where(eq(schema.kbDocumentVersions.documentId, documentId))
      .orderBy(desc(schema.kbDocumentVersions.version));
    return rows.map(toVersionDto);
  }

  async listVersionsMeta(documentId: string): Promise<VersionMetaDto[]> {
    const ctx = getCurrentContext();
    await this.assertDocumentExists(documentId);
    const rows = await ctx.db
      .select({
        version: schema.kbDocumentVersions.version,
        title: schema.kbDocumentVersions.title,
        createdAt: schema.kbDocumentVersions.createdAt,
        authorType: schema.kbDocumentVersions.createdByType,
        authorName: schema.users.name,
      })
      .from(schema.kbDocumentVersions)
      .leftJoin(
        schema.users,
        and(
          eq(schema.kbDocumentVersions.createdByType, 'user'),
          eq(schema.users.id, schema.kbDocumentVersions.createdById),
        ),
      )
      .where(eq(schema.kbDocumentVersions.documentId, documentId))
      .orderBy(desc(schema.kbDocumentVersions.version))
      .limit(200);
    return rows.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() }));
  }

  async getVersion(documentId: string, version: number): Promise<VersionDto> {
    const ctx = getCurrentContext();
    await this.assertDocumentExists(documentId);
    const rows = await ctx.db
      .select()
      .from(schema.kbDocumentVersions)
      .where(
        and(
          eq(schema.kbDocumentVersions.documentId, documentId),
          eq(schema.kbDocumentVersions.version, version),
        ),
      )
      .limit(1);
    if (!rows[0]) throw new KbNotFoundError('version', `${documentId}@${version}`);
    return toVersionDto(rows[0]);
  }

  async restoreVersion(input: {
    documentId: string;
    version: number;
    ifVersion: number;
  }): Promise<DocumentDto> {
    const ctx = getCurrentContext();
    const actor = ctx.actor!;
    const existing = await this.loadForUpdate(input.documentId);
    if (existing.version !== input.ifVersion) {
      throw new KbConflictError(existing.version, input.ifVersion);
    }
    const target = await ctx.db
      .select()
      .from(schema.kbDocumentVersions)
      .where(
        and(
          eq(schema.kbDocumentVersions.documentId, input.documentId),
          eq(schema.kbDocumentVersions.version, input.version),
        ),
      )
      .limit(1);
    const snap = target[0];
    if (!snap) throw new KbNotFoundError('version', `${input.documentId}@${input.version}`);

    const newHash = contentHash(snap.title, snap.body);
    const [updated] = await ctx.db
      .update(schema.kbDocuments)
      .set({
        title: snap.title,
        body: snap.body,
        audiences: snap.audiences,
        tags: snap.tags,
        contentHash: newHash,
        version: existing.version + 1,
        updatedAt: new Date(),
        ...stampUpdater(actor),
      })
      .where(eq(schema.kbDocuments.id, input.documentId))
      .returning();
    await this.snapshotVersion(updated!, actor);
    await this.regenerateChunks(updated!);
    await this.webhooks.emit({
      type: 'kb.document.updated',
      payload: {
        spaceId: updated!.spaceId,
        documentId: updated!.id,
        slug: updated!.slug,
        version: updated!.version,
      },
    });
    return toDocumentDto(updated!);
  }

  async exportKb(): Promise<KbExportData> {
    const ctx = getCurrentContext();
    const [spaces, documents] = await Promise.all([
      ctx.db.select().from(schema.kbSpaces).orderBy(asc(schema.kbSpaces.createdAt)),
      ctx.db
        .select()
        .from(schema.kbDocuments)
        .where(eq(schema.kbDocuments.isSystem, false))
        .orderBy(asc(schema.kbDocuments.createdAt)),
    ]);
    return {
      spaces: spaces.map((s) => ({ id: s.id, name: s.name, slug: s.slug, description: s.description })),
      documents: documents.map((d) => ({
        id: d.id,
        spaceId: d.spaceId,
        slug: d.slug,
        title: d.title,
        body: d.body,
        sourceUrl: d.sourceUrl,
        audiences: d.audiences,
        tags: d.tags,
      })),
    };
  }

  async importKb(data: KbExportData, priorIdMap: IdMap = {}): Promise<ImportResult> {
    const ctx = getCurrentContext();
    const actor = ctx.actor!;
    const result = newImportResult();
    result.idMap = { ...priorIdMap };

    for (const space of data.spaces) {
      const existing = await ctx.db
        .select({ id: schema.kbSpaces.id })
        .from(schema.kbSpaces)
        .where(and(eq(schema.kbSpaces.orgId, actor.orgId), eq(schema.kbSpaces.slug, space.slug)))
        .limit(1);
      if (existing[0]) {
        result.idMap[space.id] = existing[0].id;
        result.skipped++;
      } else {
        const created = await this.createSpace({
          name: space.name,
          slug: space.slug,
          description: space.description ?? undefined,
        });
        result.idMap[space.id] = created.id;
        result.created++;
      }
    }

    for (const doc of data.documents) {
      const targetSpaceId = resolveId(result.idMap, doc.spaceId);
      if (!targetSpaceId) {
        result.warnings.push(
          `document "${doc.title}" skipped: source space ${doc.spaceId} was not part of this import`,
        );
        result.skipped++;
        continue;
      }
      const existing = await this.findDocumentForImport(targetSpaceId, doc.slug, doc.title);
      if (existing) {
        result.idMap[doc.id] = existing.id;
        if (
          existing.title !== doc.title ||
          existing.body !== doc.body ||
          existing.sourceUrl !== (doc.sourceUrl ?? null)
        ) {
          await this.updateDocument({
            id: existing.id,
            ifVersion: existing.version,
            title: doc.title,
            body: doc.body,
            sourceUrl: doc.sourceUrl ?? null,
            audiences: doc.audiences,
            tags: doc.tags,
          });
          result.updated++;
        } else {
          result.skipped++;
        }
      } else {
        const createdDoc = await this.createDocument({
          spaceId: targetSpaceId,
          title: doc.title,
          body: doc.body,
          sourceUrl: doc.sourceUrl ?? null,
          audiences: doc.audiences,
          tags: doc.tags,
          slug: doc.slug ?? undefined,
        });
        result.idMap[doc.id] = createdDoc.id;
        result.created++;
      }
    }
    return result;
  }

  private async findDocumentForImport(
    spaceId: string,
    slug: string | null,
    title: string,
  ): Promise<{
    id: string;
    title: string;
    body: string;
    sourceUrl: string | null;
    version: number;
  } | null> {
    const ctx = getCurrentContext();
    const cond = slug
      ? and(eq(schema.kbDocuments.spaceId, spaceId), eq(schema.kbDocuments.slug, slug))
      : and(
          eq(schema.kbDocuments.spaceId, spaceId),
          eq(schema.kbDocuments.title, title),
          isNull(schema.kbDocuments.slug),
        );
    const rows = await ctx.db
      .select({
        id: schema.kbDocuments.id,
        title: schema.kbDocuments.title,
        body: schema.kbDocuments.body,
        sourceUrl: schema.kbDocuments.sourceUrl,
        version: schema.kbDocuments.version,
      })
      .from(schema.kbDocuments)
      .where(cond)
      .limit(1);
    return rows[0] ?? null;
  }

  private async loadSpace(spaceId: string): Promise<typeof schema.kbSpaces.$inferSelect> {
    const ctx = getCurrentContext();
    const rows = await ctx.db
      .select()
      .from(schema.kbSpaces)
      .where(eq(schema.kbSpaces.id, spaceId))
      .limit(1);
    const row = rows[0];
    if (!row) throw new KbNotFoundError('space', spaceId);
    return row;
  }

  private async assertDocumentExists(documentId: string): Promise<void> {
    const ctx = getCurrentContext();
    const rows = await ctx.db
      .select({ id: schema.kbDocuments.id })
      .from(schema.kbDocuments)
      .where(eq(schema.kbDocuments.id, documentId))
      .limit(1);
    if (!rows[0]) throw new KbNotFoundError('document', documentId);
  }

  private async loadForUpdate(id: string): Promise<typeof schema.kbDocuments.$inferSelect> {
    const ctx = getCurrentContext();
    const rows = await ctx.db
      .select()
      .from(schema.kbDocuments)
      .where(eq(schema.kbDocuments.id, id))
      .limit(1);
    const row = rows[0];
    if (!row) throw new KbNotFoundError('document', id);
    return row;
  }

  private async snapshotVersion(
    doc: typeof schema.kbDocuments.$inferSelect,
    actor: ActorIdentity,
  ): Promise<void> {
    const ctx = getCurrentContext();
    await ctx.db.insert(schema.kbDocumentVersions).values({
      orgId: doc.orgId,
      documentId: doc.id,
      version: doc.version,
      title: doc.title,
      body: doc.body,
      audiences: doc.audiences,
      tags: doc.tags,
      createdByType: actorTypeToCreatorTag(actor),
      createdById: actor.id,
    });
  }

  private async regenerateChunks(doc: typeof schema.kbDocuments.$inferSelect): Promise<void> {
    const ctx = getCurrentContext();
    await ctx.db.delete(schema.kbDocumentChunks).where(eq(schema.kbDocumentChunks.documentId, doc.id));
    const chunks = chunkDocument(`${doc.title}\n\n${doc.body}`);
    if (chunks.length === 0) return;

    const provider = this.embeddings.get();
    let vectors: (number[] | null)[];
    try {
      vectors = await provider.embed(chunks.map((c) => c.content));
    } catch {
      vectors = chunks.map(() => null);
    }
    await ctx.db.insert(schema.kbDocumentChunks).values(
      chunks.map((c, i) => ({
        orgId: doc.orgId,
        documentId: doc.id,
        chunkIndex: c.index,
        content: c.content,
        tokenCount: c.tokenCount,
        embedding: vectors[i] ?? null,
      })),
    );
  }
}

function toSpaceDto(row: typeof schema.kbSpaces.$inferSelect): SpaceDto {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    description: row.description,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function replaceBodyText(
  current: string,
  whole: string | undefined,
  replacements: TextReplacement[] | undefined,
): string {
  if (!replacements || replacements.length === 0) return whole ?? current;
  if (whole !== undefined) {
    throw new KbInvalidError(
      'textReplacements: body is also present — send the body either whole or as text replacements, not both',
    );
  }
  const result = applyTextReplacements([current], replacements);
  if (!result.ok) {
    throw new KbInvalidError(
      describeReplacementFailure(result.failure, 'the document body'),
      result.failure.reason === 'no_match' ? 'kb_replacement_no_match' : 'kb_replacement_ambiguous',
    );
  }
  return result.texts[0]!;
}

function summarizeDocumentDto(doc: DocumentDto): DocumentSummaryDto {
  const truncated = doc.body.length > SUMMARY_LEAD_CHARS;
  return {
    ...doc,
    body: truncated ? `${doc.body.slice(0, SUMMARY_LEAD_CHARS).trimEnd()}…` : doc.body,
    bodySummary: { words: countWords(doc.body), truncated },
  };
}

function toDocumentDto(row: typeof schema.kbDocuments.$inferSelect): DocumentDto {
  return {
    id: row.id,
    spaceId: row.spaceId,
    slug: row.slug,
    title: row.title,
    body: row.body,
    sourceUrl: row.sourceUrl,
    audiences: row.audiences,
    version: row.version,
    tags: row.tags,
    isSystem: row.isSystem,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toVersionDto(row: typeof schema.kbDocumentVersions.$inferSelect): VersionDto {
  return {
    id: row.id,
    documentId: row.documentId,
    version: row.version,
    title: row.title,
    body: row.body,
    audiences: row.audiences,
    tags: row.tags,
    createdAt: row.createdAt.toISOString(),
  };
}

function toCurationDecisionDto(
  row: typeof schema.kbCurationDecisions.$inferSelect,
  decidedByName: string | null,
): CurationDecisionDto {
  return {
    id: row.id,
    sourceConversationId: row.sourceConversationId,
    sourceMessageId: row.sourceMessageId,
    candidateDocumentId: row.candidateDocumentId,
    title: row.title,
    outcome: row.outcome as CurationOutcome,
    reason: row.reason,
    publishedDocumentId: row.publishedDocumentId,
    decidedByActorType: row.decidedByActorType,
    decidedByActorId: row.decidedByActorId,
    decidedByName,
    decidedAt: row.decidedAt.toISOString(),
  };
}

function actorTypeToCreatorTag(actor: ActorIdentity): 'agent' | 'user' {
  return actor.type === 'user' ? 'user' : 'agent';
}

function stampCreator(actor: ActorIdentity): {
  createdByType: 'agent' | 'user';
  createdById: string;
  updatedByType: 'agent' | 'user';
  updatedById: string;
} {
  const tag = actorTypeToCreatorTag(actor);
  return { createdByType: tag, createdById: actor.id, updatedByType: tag, updatedById: actor.id };
}

function stampUpdater(actor: ActorIdentity): {
  updatedByType: 'agent' | 'user';
  updatedById: string;
} {
  const tag = actorTypeToCreatorTag(actor);
  return { updatedByType: tag, updatedById: actor.id };
}

function isValidSlug(slug: string): boolean {
  return /^[a-z0-9][a-z0-9-]{0,63}$/.test(slug);
}

const MAX_SOURCE_URL_LENGTH = 2048;

function normaliseSourceUrl(value: string | null | undefined): string | null {
  if (value === undefined || value === null) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (trimmed.length > MAX_SOURCE_URL_LENGTH) {
    throw new KbInvalidError(`sourceUrl must be at most ${MAX_SOURCE_URL_LENGTH} characters`);
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new KbInvalidError(`sourceUrl must be an absolute http(s) URL, got "${trimmed}"`);
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new KbInvalidError(`sourceUrl must use http or https, got "${parsed.protocol}"`);
  }
  return trimmed;
}

function humaniseSlug(slug: string): string {
  return slug
    .split('-')
    .filter((p) => p.length > 0)
    .map((p) => p[0]!.toUpperCase() + p.slice(1))
    .join(' ');
}

function clampLimit(value: number | undefined, fallback: number, max: number): number {
  if (value === undefined || value <= 0) return fallback;
  return Math.min(value, max);
}

export const CURATION_INBOX_SLUG = 'kb-curation-inbox';

const DIRECTORY_COLUMNS = {
  id: schema.kbDocuments.id,
  spaceId: schema.kbDocuments.spaceId,
  slug: schema.kbDocuments.slug,
  title: schema.kbDocuments.title,
  sourceUrl: schema.kbDocuments.sourceUrl,
  audiences: schema.kbDocuments.audiences,
  version: schema.kbDocuments.version,
  tags: schema.kbDocuments.tags,
  isSystem: schema.kbDocuments.isSystem,
  createdAt: schema.kbDocuments.createdAt,
  updatedAt: schema.kbDocuments.updatedAt,
};

function toDirectoryRow(r: {
  id: string;
  spaceId: string;
  slug: string | null;
  title: string;
  sourceUrl: string | null;
  audiences: Audience[];
  version: number;
  tags: string[];
  isSystem: boolean;
  createdAt: Date;
  updatedAt: Date;
}): DocumentDirectoryRow {
  return {
    id: r.id,
    spaceId: r.spaceId,
    slug: r.slug,
    title: r.title,
    sourceUrl: r.sourceUrl,
    audiences: r.audiences,
    version: r.version,
    tags: r.tags,
    isSystem: r.isSystem,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
  };
}


function extractCandidateRefs(tags: string[]): {
  proposedTargetSpaceSlug: string | null;
  sourceConversationId: string | null;
  sourceMessageId: string | null;
  revisesDocumentId: string | null;
} {
  let proposedTargetSpaceSlug: string | null = null;
  let sourceConversationId: string | null = null;
  let sourceMessageId: string | null = null;
  let revisesDocumentId: string | null = null;
  for (const t of tags) {
    if (t.startsWith('target:') && !proposedTargetSpaceSlug) {
      proposedTargetSpaceSlug = t.slice('target:'.length);
    } else if (t.startsWith('source-msg:') && !sourceMessageId) {
      sourceMessageId = t.slice('source-msg:'.length);
    } else if (t.startsWith('source:') && !sourceConversationId) {
      sourceConversationId = t.slice('source:'.length);
    } else if (t.startsWith('revises:') && !revisesDocumentId) {
      revisesDocumentId = t.slice('revises:'.length);
    }
  }
  return { proposedTargetSpaceSlug, sourceConversationId, sourceMessageId, revisesDocumentId };
}

function dedupeTags(tags: string[]): string[] {
  return Array.from(new Set(tags));
}

function revisedRefOf(
  revised: Map<string, { title: string; version: number; body: string }>,
  revisesDocumentId: string | null,
): RevisedDocumentRef {
  const hit = revisesDocumentId ? revised.get(revisesDocumentId) : undefined;
  return {
    revisesDocumentTitle: hit?.title ?? null,
    revisesDocumentVersion: hit?.version ?? null,
  };
}

function stripCandidateTags(tags: string[]): string[] {
  return tags.filter(
    (t) =>
      t !== 'curation' &&
      t !== 'candidate' &&
      t !== 'revision' &&
      !t.startsWith('source:') &&
      !t.startsWith('source-msg:') &&
      !t.startsWith('target:') &&
      !t.startsWith('revises:'),
  );
}
