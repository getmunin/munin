import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { makeId, schema } from '@getmunin/db';
import type { AssetVariant } from '@getmunin/types';
import { and, asc, desc, eq, ilike, inArray, or, sql, type SQL } from 'drizzle-orm';
import { likePattern } from '../../common/contains-search.ts';
import {
  contentHash,
  describeError,
  findResponseTooLarge,
  getCurrentContext,
  PREVIEW_TOKEN_MAX_AGE_SECONDS,
  readApiBaseUrl,
  safeFetch,
  signPreviewToken,
  SsrfBlockedError,
  WebhookDispatcher,
  type AssetStorage,
} from '@getmunin/core';
import { QUOTAS_SERVICE, type QuotasService } from '../../common/quotas/quotas.service.ts';
import {
  AssetUsageRegistry,
  type AssetUsageRef,
} from '../../common/asset-usage/asset-usage.registry.ts';

export interface AssetUsageLookup {
  usageFor(args: { assetId: string; publicUrl: string }): Promise<AssetUsageRef[]>;
}
import {
  toDecidedActor,
  type DecidedQuery,
  type ReviewDecision,
  REVIEW_ROWS_MAX,
  type ReviewOrder,
} from '../../common/review-decision.ts';
import { STORAGE } from '../../common/storage/storage.token.ts';
import {
  decodeKeysetCursor,
  keysetBefore,
  keysetOrder,
  toKeysetPage,
  type KeysetPage,
} from '../../common/keyset-cursor.ts';
import {
  assetExtensionFromName,
  checkCmsAssetType,
  CMS_ASSET_TYPES_SUMMARY,
  normalizeMime,
  randomKeySegment,
} from '../../common/storage/asset-validation.ts';
import {
  applyAssetExpansion,
  applyBlockEdits,
  applyReferenceExpansion,
  asBlock,
  buildInlineAssetSidecar,
  buildReferenceSidecar,
  buildSearchText,
  canCarryInlineRefs,
  collectAssetIds,
  collectInlineReferenceIds,
  collectReferenceIds,
  dropFieldReferences,
  extractAssetReferences,
  extractReferences,
  FIELD_TYPES,
  listIdReferences,
  projectData,
  remapInlineAssetUris,
  replaceFieldText,
  rewriteInlineAssets,
  unrewriteInlineAssets,
  validateEntryData,
  type AssetSummary,
  type BlockEdit,
  type ExpandedEntry,
  type FieldDef,
  type IdReference,
} from './cms.fields.ts';
import {
  fitWithinBudget,
  SUMMARY_LEAD_CHARS,
  summarizeEntryData,
  summarizeValues,
  type FieldSummaryNote,
} from './cms.summary.ts';
import {
  describeReplacementFailure,
  type TextReplacement,
} from '../../common/text-replacements.ts';
import { loadAssetMap } from './cms.asset-loader.ts';
import { entryTitle, readLiveUrlTemplate, renderLiveUrl } from './cms.live-url.ts';
import { deriveVariantColumns, type VariantColumns } from './cms.variants.ts';
import { loadEntryMap } from './cms.entry-loader.ts';
import { EmbeddingProviderHolder } from '../kb/embedding.provider.ts';
import {
  assertPriorTargetsInOrg,
  newImportResult,
  resolveId,
} from '../../common/transfer/transfer.helpers.ts';
import type { IdMap, ImportResult } from '../../common/transfer/transfer.types.ts';

interface ReferenceCheckOptions {
  checkEntryReferences?: boolean;
}

export class CmsInvalidError extends Error {
  readonly code: string;
  readonly fieldErrors?: ReadonlyArray<{ field: string; message: string }>;
  constructor(
    message: string,
    opts?: {
      fieldErrors?: ReadonlyArray<{ field: string; message: string }>;
      code?: string;
    },
  ) {
    const code = opts?.code ?? 'cms_invalid';
    super(`${code}: ${message}`);
    this.code = code;
    this.fieldErrors = opts?.fieldErrors;
  }
}

export class CmsConflictError extends Error {
  readonly code = 'cms_version_conflict';
  constructor(public readonly currentVersion: number, public readonly providedVersion: number) {
    super(`cms_version_conflict: entry is at version ${currentVersion}, write expected ${providedVersion}`);
  }
}

export class CmsTranslationsChangedError extends Error {
  readonly code = 'cms_translations_changed';
  readonly params: { locales: string };
  constructor(public readonly locales: string[]) {
    super(
      `cms_translations_changed: translations changed since they were listed (${locales.join(', ')})`,
    );
    this.params = { locales: locales.map((locale) => locale.toUpperCase()).join(', ') };
  }
}

export const ENTRY_STATUSES = ['draft', 'published', 'scheduled', 'archived'] as const;
export type EntryStatus = (typeof ENTRY_STATUSES)[number];

export interface CollectionDto {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  fields: FieldDef[];
  localized: boolean;
  settings: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export interface EntryDto {
  id: string;
  collectionId: string;
  collectionSlug: string;
  slug: string;
  locale: string;
  translationGroupId: string;
  status: EntryStatus;
  data: Record<string, unknown>;
  assets?: Record<string, AssetSummary>;
  refs?: Record<string, ExpandedEntry>;
  version: number;
  scheduledAt: string | null;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface EntrySummaryDto {
  id: string;
  collectionId: string;
  collectionSlug: string;
  slug: string;
  locale: string;
  translationGroupId: string;
  status: EntryStatus;
  title: string | null;
  titleFieldName: string | null;
  data: Record<string, unknown>;
  fieldSummary: Record<string, FieldSummaryNote>;
  truncated: boolean;
  version: number;
  scheduledAt: string | null;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export const ENTRY_RESPONSE_FORMATS = ['full', 'summary'] as const;
export type EntryResponseFormat = (typeof ENTRY_RESPONSE_FORMATS)[number];

export type EntryTextReplacement = TextReplacement & { field: string };

export type EntryBlockEdit = BlockEdit & { field: string };

export interface EntryListResult {
  entries: EntrySummaryDto[];
  returned: number;
  dropped: number;
  truncated: boolean;
}

export interface CmsTranslationSibling {
  id: string;
  locale: string;
  status: EntryStatus;
  version: number;
  title: string;
  isDefaultLocale: boolean;
}

export interface CmsDraftEntrySummary {
  id: string;
  collectionId: string;
  collectionSlug: string;
  collectionName: string;
  slug: string;
  locale: string;
  translationGroupId: string;
  translations?: CmsTranslationSibling[];
  title: string | null;
  titleFieldName: string | null;
  wordCount: number | null;
  version: number;
  updatedAt: string;
}

export interface TranslationExpectation {
  id: string;
  version: number;
}

export interface CmsScheduledEntrySummary extends CmsDraftEntrySummary {
  scheduledAt: string;
}

export interface PreviewLinkDto {
  url: string | null;
  deliveryUrl: string;
  token: string;
  expiresAt: string;
}

export interface VersionDto {
  id: string;
  entryId: string;
  version: number;
  status: EntryStatus;
  data: Record<string, unknown>;
  createdAt: string;
}

export interface VersionSummaryDto {
  id: string;
  entryId: string;
  version: number;
  status: EntryStatus;
  data: Record<string, unknown>;
  fieldSummary: Record<string, FieldSummaryNote>;
  truncated: boolean;
  createdAt: string;
}

export interface VersionListResult {
  versions: VersionSummaryDto[];
  returned: number;
  dropped: number;
  truncated: boolean;
}

export interface AssetDto {
  id: string;
  name: string;
  mime: string;
  sizeBytes: number;
  width: number | null;
  height: number | null;
  variants: AssetVariant[];
  storageProvider: string;
  storageKey: string;
  publicUrl: string;
  altText: string | null;
  metadata: Record<string, unknown>;
  uploaded: boolean;
  createdAt: string;
}

export const ASSET_KINDS = ['image', 'video', 'audio', 'document'] as const;
export type AssetKind = (typeof ASSET_KINDS)[number];

export interface AssetDirectoryRow {
  id: string;
  name: string;
  mime: string;
  kind: AssetKind;
  sizeBytes: number;
  width: number | null;
  height: number | null;
  altText: string | null;
  publicUrl: string;
  thumbnailUrl: string | null;
  usageCount: number;
  createdAt: string;
}

export interface AssetUsageEntry {
  entryId: string;
  title: string;
  collectionName: string;
  locale: string;
  status: EntryStatus;
  fieldName: string;
}

export interface AssetDetailDto extends AssetDirectoryRow {
  variants: { width: number; height: number; publicUrl: string; sizeBytes: number }[];
  usedIn: AssetUsageEntry[];
}

export interface AssetUploadHandle extends AssetDto {
  uploadUrl: string;
  uploadMethod: 'PUT' | 'POST';
  uploadFields: Record<string, string>;
  uploadExpiresAt: string;
}

export interface LocaleDto {
  id: string;
  code: string;
  name: string;
  isDefault: boolean;
  position: number;
}

export interface EntryTranslationDto {
  id: string;
  locale: string;
  slug: string;
  status: EntryStatus;
  updatedAt: string;
}

export interface EntryTranslationsResult {
  translationGroupId: string;
  collectionSlug: string;
  translations: EntryTranslationDto[];
}

export interface CollectionWithCountsDto {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  localized: boolean;
  total: number;
  counts: Record<EntryStatus, number>;
}

export interface LocaleWithCountDto extends LocaleDto {
  entryCount: number;
}

export interface CmsDirectoryOverview {
  collections: CollectionWithCountsDto[];
  locales: LocaleWithCountDto[];
}

export interface CmsEntryDirectoryRow {
  id: string;
  collectionId: string;
  collectionSlug: string;
  collectionName: string;
  slug: string;
  locale: string;
  translationGroupId: string;
  status: EntryStatus;
  title: string;
  version: number;
  scheduledAt: string | null;
  publishedAt: string | null;
  updatedAt: string;
}

export interface CmsVersionMetaDto {
  version: number;
  status: EntryStatus;
  createdAt: string;
  authorType: string;
  authorName: string | null;
}

export interface CmsEntryTranslationRow extends EntryTranslationDto {
  title: string;
  isDefaultLocale: boolean;
}

export interface CmsEntryDetailDto extends EntryDto {
  collectionName: string;
  fields: FieldDef[];
  title: string;
  titleFieldName: string | null;
  updatedBy: { type: 'agent' | 'user'; name: string | null };
  liveUrl: string | null;
  translations: CmsEntryTranslationRow[];
}

export interface CmsLocaleExport {
  id: string;
  code: string;
  name: string;
  isDefault: boolean;
}

export interface CmsCollectionExport {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  fields: FieldDef[];
  localized: boolean;
  settings: Record<string, unknown>;
}

export interface CmsEntryExport {
  id: string;
  collectionId: string;
  slug: string;
  locale: string;
  translationGroupId?: string;
  status: EntryStatus;
  data: Record<string, unknown>;
  publishedAt: string | null;
  scheduledAt: string | null;
}

export interface CmsAssetExport {
  id: string;
  name: string;
  mime: string;
  sizeBytes: number;
  storageKey: string;
  altText: string | null;
  metadata: Record<string, unknown>;
  sourceUrl: string | null;
  base64Body: string | null;
}

export interface CmsExportOptions {
  collections?: string[];
  includeAssetBytes?: boolean;
}

export interface CmsExportData {
  locales: CmsLocaleExport[];
  collections: CmsCollectionExport[];
  entries: CmsEntryExport[];
  assets: CmsAssetExport[];
}

const EXPORT_ASSET_BYTES_MAX = 5 * 1024 * 1024;

@Injectable()
export class CmsService {
  constructor(
    @Inject(QUOTAS_SERVICE) private readonly quotas: QuotasService,
    @Inject(WebhookDispatcher) private readonly webhooks: WebhookDispatcher,
    @Inject(STORAGE) private readonly storage: AssetStorage,
    @Inject(EmbeddingProviderHolder) private readonly embeddings: EmbeddingProviderHolder,
    @Inject(AssetUsageRegistry) private readonly assetUsage: AssetUsageLookup,
  ) {}

  async listCollections(): Promise<CollectionDto[]> {
    const ctx = getCurrentContext();
    const rows = await ctx.db
      .select()
      .from(schema.cmsCollections)
      .orderBy(asc(schema.cmsCollections.name));
    return rows.map(toCollectionDto);
  }

  async getCollection(idOrSlug: string): Promise<CollectionDto> {
    const ctx = getCurrentContext();
    const actor = ctx.actor!;
    const rows = await ctx.db
      .select()
      .from(schema.cmsCollections)
      .where(
        and(
          eq(schema.cmsCollections.orgId, actor.orgId),
          sql`(${schema.cmsCollections.id} = ${idOrSlug} OR ${schema.cmsCollections.slug} = ${idOrSlug})`,
        ),
      )
      .limit(1);
    if (!rows[0]) throw new NotFoundException(`cms_not_found: collection ${idOrSlug}`);
    return toCollectionDto(rows[0]);
  }

  async createCollection(input: {
    name: string;
    slug: string;
    description?: string;
    fields: FieldDef[];
    localized?: boolean;
    settings?: Record<string, unknown>;
  }): Promise<CollectionDto> {
    const ctx = getCurrentContext();
    const actor = ctx.actor!;
    if (!isValidSlug(input.slug)) {
      throw new CmsInvalidError('slug must be lowercase letters, digits and hyphens (1-64 chars)');
    }
    validateFieldsShape(input.fields);

    await this.quotas.assertCanAdd('cms_collections');
    const dup = await ctx.db
      .select({ id: schema.cmsCollections.id })
      .from(schema.cmsCollections)
      .where(
        and(eq(schema.cmsCollections.orgId, actor.orgId), eq(schema.cmsCollections.slug, input.slug)),
      )
      .limit(1);
    if (dup[0]) throw new ConflictException(`cms_slug_conflict: ${input.slug}`);

    const [row] = await ctx.db
      .insert(schema.cmsCollections)
      .values({
        orgId: actor.orgId,
        name: input.name,
        slug: input.slug,
        description: input.description ?? null,
        fields: input.fields,
        localized: input.localized ?? false,
        settings: input.settings ?? {},
      })
      .returning();
    await this.webhooks.emit({
      type: 'cms.collection.created',
      payload: { collectionId: row!.id, slug: row!.slug },
    });
    return toCollectionDto(row!);
  }

  async updateCollection(
    idOrSlug: string,
    patch: {
      name?: string;
      description?: string | null;
      fields?: FieldDef[];
      localized?: boolean;
      settings?: Record<string, unknown>;
    },
  ): Promise<CollectionDto> {
    const ctx = getCurrentContext();
    const collection = await this.getCollection(idOrSlug);
    const updates: Record<string, unknown> = { updatedAt: new Date() };
    if (patch.name !== undefined) updates.name = patch.name;
    if (patch.description !== undefined) updates.description = patch.description;
    if (patch.fields !== undefined) {
      validateFieldsShape(patch.fields);
      updates.fields = patch.fields;
    }
    if (patch.localized !== undefined && patch.localized !== collection.localized) {
      if (!patch.localized) await this.assertNoExtraLocales(collection.id, collection.slug);
      updates.localized = patch.localized;
    }
    if (patch.settings !== undefined) updates.settings = patch.settings;

    const [row] = await ctx.db
      .update(schema.cmsCollections)
      .set(updates)
      .where(eq(schema.cmsCollections.id, collection.id))
      .returning();

    if (patch.fields !== undefined) {
      await this.webhooks.emit({
        type: 'cms.collection.fields_changed',
        payload: { collectionId: collection.id, slug: collection.slug },
      });
    }
    return toCollectionDto(row!);
  }

  private async assertNoExtraLocales(collectionId: string, slug: string): Promise<void> {
    const ctx = getCurrentContext();
    const rows = await ctx.db
      .select({ locale: schema.cmsEntries.locale })
      .from(schema.cmsEntries)
      .where(eq(schema.cmsEntries.collectionId, collectionId))
      .groupBy(schema.cmsEntries.locale)
      .orderBy(asc(schema.cmsEntries.locale));
    if (rows.length > 1) {
      throw new ConflictException(
        `cms_localized_conflict: collection ${slug} has entries in ${rows.length} locales (${rows
          .map((r) => r.locale)
          .join(', ')}); delete the extra locale variants before turning localization off`,
      );
    }
  }

  async deleteCollection(idOrSlug: string): Promise<{ deleted: true }> {
    const ctx = getCurrentContext();
    const collection = await this.getCollection(idOrSlug);
    await ctx.db.delete(schema.cmsCollections).where(eq(schema.cmsCollections.id, collection.id));
    return { deleted: true };
  }

  async listEntries(input: {
    collection?: string;
    ids?: string[];
    status?: EntryStatus;
    locale?: string;
    limit?: number;
    fields?: string[];
  }): Promise<EntryListResult> {
    const ctx = getCurrentContext();
    const limit = clampLimit(input.limit, 50, 200);
    const filters: SQL[] = [];
    if (input.collection) {
      const col = await this.getCollection(input.collection);
      filters.push(eq(schema.cmsEntries.collectionId, col.id));
    }
    if (input.ids && input.ids.length > 0) {
      filters.push(inArray(schema.cmsEntries.id, input.ids));
    }
    if (input.status) filters.push(eq(schema.cmsEntries.status, input.status));
    if (input.locale) filters.push(eq(schema.cmsEntries.locale, input.locale));

    const rows = await ctx.db
      .select({ entry: schema.cmsEntries, collection: schema.cmsCollections })
      .from(schema.cmsEntries)
      .innerJoin(
        schema.cmsCollections,
        eq(schema.cmsCollections.id, schema.cmsEntries.collectionId),
      )
      .where(filters.length === 0 ? undefined : and(...filters))
      .orderBy(desc(schema.cmsEntries.updatedAt))
      .limit(limit);

    const verbatim = new Set(input.fields ?? []);
    const { items, dropped } = fitWithinBudget((leadChars) =>
      rows.map((r) =>
        toEntrySummaryDto(r.entry, r.collection.slug, r.collection.fields as FieldDef[], {
          leadChars,
          verbatim,
        }),
      ),
    );

    return {
      entries: items,
      returned: items.length,
      dropped,
      truncated: dropped > 0 || items.some((e) => e.truncated),
    };
  }

  async listCollectionsWithCounts(): Promise<CmsDirectoryOverview> {
    const ctx = getCurrentContext();
    const [collections, statusRows, locales, localeRows] = await Promise.all([
      ctx.db.select().from(schema.cmsCollections).orderBy(asc(schema.cmsCollections.name)),
      ctx.db
        .select({
          collectionId: schema.cmsEntries.collectionId,
          status: schema.cmsEntries.status,
          count: sql<number>`count(*)::int`,
        })
        .from(schema.cmsEntries)
        .groupBy(schema.cmsEntries.collectionId, schema.cmsEntries.status),
      this.listLocales(),
      ctx.db
        .select({ locale: schema.cmsEntries.locale, count: sql<number>`count(*)::int` })
        .from(schema.cmsEntries)
        .groupBy(schema.cmsEntries.locale),
    ]);
    const emptyCounts = (): Record<EntryStatus, number> => ({
      draft: 0,
      published: 0,
      scheduled: 0,
      archived: 0,
    });
    const byCollection = new Map<string, Record<EntryStatus, number>>();
    for (const row of statusRows) {
      const counts = byCollection.get(row.collectionId) ?? emptyCounts();
      if ((ENTRY_STATUSES as readonly string[]).includes(row.status)) {
        counts[row.status as EntryStatus] += Number(row.count);
      }
      byCollection.set(row.collectionId, counts);
    }
    const byLocale = new Map(localeRows.map((r) => [r.locale, Number(r.count)]));
    return {
      collections: collections.map((c) => {
        const counts = byCollection.get(c.id) ?? emptyCounts();
        return {
          id: c.id,
          name: c.name,
          slug: c.slug,
          description: c.description,
          localized: c.localized,
          counts,
          total: Object.values(counts).reduce((sum, n) => sum + n, 0),
        };
      }),
      locales: locales.map((l) => ({ ...l, entryCount: byLocale.get(l.code) ?? 0 })),
    };
  }

  async listEntriesPage(input: {
    collectionId?: string;
    status?: EntryStatus;
    locale?: string;
    cursor?: string;
    limit?: number;
  }): Promise<KeysetPage<CmsEntryDirectoryRow>> {
    const limit = clampLimit(input.limit, 50, 200);
    const filters = entryDirectoryFilters(input);
    if (input.cursor !== undefined) {
      const cursor = decodeKeysetCursor(input.cursor);
      if (!cursor) throw new CmsInvalidError('cursor is not valid', { code: 'cms_invalid_cursor' });
      filters.push(keysetBefore(schema.cmsEntries.updatedAt, schema.cmsEntries.id, cursor));
    }
    const rows = await this.selectDirectoryEntries(
      filters,
      keysetOrder(schema.cmsEntries.updatedAt, schema.cmsEntries.id),
      limit + 1,
    );
    const page = toKeysetPage(rows, limit, (r) => ({ at: r.updatedAt, id: r.id }));
    return { nextCursor: page.nextCursor, items: page.items.map((r) => r.row) };
  }

  async listEntryGroupsPage(input: {
    collectionId?: string;
    status?: EntryStatus;
    cursor?: string;
    limit?: number;
  }): Promise<KeysetPage<CmsEntryDirectoryRow>> {
    const ctx = getCurrentContext();
    const limit = clampLimit(input.limit, 50, 200);
    const filters = entryDirectoryFilters(input);
    const groupKey = schema.cmsEntries.translationGroupId;
    const lastChange = sql<string>`max(date_trunc('milliseconds', ${schema.cmsEntries.updatedAt}))`;
    let having: SQL | undefined;
    if (input.cursor !== undefined) {
      const cursor = decodeKeysetCursor(input.cursor);
      if (!cursor) throw new CmsInvalidError('cursor is not valid', { code: 'cms_invalid_cursor' });
      having = sql`(${lastChange}, ${groupKey}) < (${cursor.at}::timestamptz, ${cursor.id}::text)`;
    }
    const groups = await ctx.db
      .select({ key: groupKey, at: lastChange })
      .from(schema.cmsEntries)
      .where(filters.length ? and(...filters) : undefined)
      .groupBy(groupKey)
      .having(having)
      .orderBy(desc(lastChange), desc(groupKey))
      .limit(limit + 1);
    const page = toKeysetPage(groups, limit, (g) => ({ at: g.at, id: g.key }));
    if (page.items.length === 0) return { items: [], nextCursor: null };
    const rank = new Map(page.items.map((g, i) => [g.key, i]));
    const rows = await this.selectDirectoryEntries(
      [...filters, inArray(groupKey, [...rank.keys()])],
      keysetOrder(schema.cmsEntries.updatedAt, schema.cmsEntries.id),
      limit * 50,
    );
    return {
      nextCursor: page.nextCursor,
      items: rows
        .map((r) => r.row)
        .sort((a, b) => rank.get(a.translationGroupId)! - rank.get(b.translationGroupId)!),
    };
  }

  async findDirectoryEntries(input: {
    collectionId?: string;
    status?: EntryStatus;
    locale?: string;
    ids?: string[];
    contains?: string;
    limit: number;
  }): Promise<(CmsEntryDirectoryRow & { searchText: string })[]> {
    const filters = entryDirectoryFilters(input);
    if (input.ids) {
      if (input.ids.length === 0) return [];
      filters.push(inArray(schema.cmsEntries.id, input.ids));
    }
    const pattern = input.contains ? likePattern(input.contains) : null;
    if (pattern) {
      filters.push(
        or(ilike(schema.cmsEntries.searchText, pattern), ilike(schema.cmsEntries.slug, pattern))!,
      );
    }
    const rows = await this.selectDirectoryEntries(
      filters,
      [desc(schema.cmsEntries.updatedAt), desc(schema.cmsEntries.id)],
      clampLimit(input.limit, 30, 200),
    );
    return rows.map((r) => ({ ...r.row, searchText: r.searchText }));
  }

  private async selectDirectoryEntries(
    filters: SQL[],
    orderBy: SQL[],
    limit: number,
  ): Promise<{ id: string; updatedAt: Date; searchText: string; row: CmsEntryDirectoryRow }[]> {
    const ctx = getCurrentContext();
    const rows = await ctx.db
      .select({
        id: schema.cmsEntries.id,
        collectionId: schema.cmsEntries.collectionId,
        slug: schema.cmsEntries.slug,
        locale: schema.cmsEntries.locale,
        translationGroupId: schema.cmsEntries.translationGroupId,
        status: schema.cmsEntries.status,
        data: schema.cmsEntries.data,
        searchText: schema.cmsEntries.searchText,
        version: schema.cmsEntries.version,
        scheduledAt: schema.cmsEntries.scheduledAt,
        publishedAt: schema.cmsEntries.publishedAt,
        updatedAt: schema.cmsEntries.updatedAt,
        collectionSlug: schema.cmsCollections.slug,
        collectionName: schema.cmsCollections.name,
        collectionFields: schema.cmsCollections.fields,
      })
      .from(schema.cmsEntries)
      .innerJoin(
        schema.cmsCollections,
        eq(schema.cmsCollections.id, schema.cmsEntries.collectionId),
      )
      .where(filters.length === 0 ? undefined : and(...filters))
      .orderBy(...orderBy)
      .limit(limit);
    return rows.map((r) => ({
      id: r.id,
      updatedAt: r.updatedAt,
      searchText: r.searchText,
      row: {
        id: r.id,
        collectionId: r.collectionId,
        collectionSlug: r.collectionSlug,
        collectionName: r.collectionName,
        slug: r.slug,
        locale: r.locale,
        translationGroupId: r.translationGroupId,
        status: r.status as EntryStatus,
        title:
          deriveEntryTitle((r.collectionFields ?? []) as FieldDef[], r.data ?? {}).title ?? r.slug,
        version: r.version,
        scheduledAt: r.scheduledAt?.toISOString() ?? null,
        publishedAt: r.publishedAt?.toISOString() ?? null,
        updatedAt: r.updatedAt.toISOString(),
      },
    }));
  }

  async getEntryDetail(id: string): Promise<CmsEntryDetailDto> {
    const ctx = getCurrentContext();
    const entry = await this.getEntry(id, ['references']);
    const collection = await this.getCollectionById(entry.collectionId);
    const [siblings, defaultLocale, editor] = await Promise.all([
      ctx.db
        .select({
          id: schema.cmsEntries.id,
          locale: schema.cmsEntries.locale,
          slug: schema.cmsEntries.slug,
          status: schema.cmsEntries.status,
          data: schema.cmsEntries.data,
          updatedAt: schema.cmsEntries.updatedAt,
        })
        .from(schema.cmsEntries)
        .where(eq(schema.cmsEntries.translationGroupId, entry.translationGroupId))
        .orderBy(asc(schema.cmsEntries.locale)),
      ctx.db
        .select({ code: schema.cmsLocales.code })
        .from(schema.cmsLocales)
        .where(eq(schema.cmsLocales.isDefault, true))
        .limit(1),
      ctx.db
        .select({ type: schema.cmsEntries.updatedByType, name: schema.users.name })
        .from(schema.cmsEntries)
        .leftJoin(
          schema.users,
          and(
            eq(schema.cmsEntries.updatedByType, 'user'),
            eq(schema.users.id, schema.cmsEntries.updatedById),
          ),
        )
        .where(eq(schema.cmsEntries.id, id))
        .limit(1),
    ]);
    const defaultCode = defaultLocale[0]?.code ?? null;
    const derivedTitle = deriveEntryTitle(collection.fields, entry.data ?? {});
    const titleOf = (data: Record<string, unknown> | null, slug: string) =>
      deriveEntryTitle(collection.fields, data ?? {}).title ?? slug;
    return {
      ...entry,
      collectionName: collection.name,
      fields: collection.fields,
      title: derivedTitle.title ?? entry.slug,
      titleFieldName: derivedTitle.fieldName,
      updatedBy: {
        type: editor[0]?.type === 'user' ? 'user' : 'agent',
        name: editor[0]?.name ?? null,
      },
      liveUrl: renderLiveUrl(readLiveUrlTemplate(collection.settings, entry.locale), {
        slug: entry.slug,
        locale: entry.locale,
        collectionSlug: collection.slug,
      }),
      translations: siblings.map((row) => ({
        id: row.id,
        locale: row.locale,
        slug: row.slug,
        status: row.status as EntryStatus,
        updatedAt: row.updatedAt.toISOString(),
        title: titleOf(row.data, row.slug),
        isDefaultLocale: row.locale === defaultCode,
      })),
    };
  }

  async listDraftEntries(
    limit = 50,
    order: ReviewOrder = 'newest',
  ): Promise<CmsDraftEntrySummary[]> {
    const ctx = getCurrentContext();
    const waitingSince = sql`min(${schema.cmsEntries.updatedAt})`;
    const groups = await ctx.db
      .select({ groupId: schema.cmsEntries.translationGroupId })
      .from(schema.cmsEntries)
      .where(eq(schema.cmsEntries.status, 'draft'))
      .groupBy(schema.cmsEntries.translationGroupId)
      .orderBy(order === 'oldest' ? asc(waitingSince) : desc(waitingSince))
      .limit(clampLimit(limit, 50, REVIEW_ROWS_MAX));
    if (groups.length === 0) return [];

    const rows = await ctx.db
      .select({
        id: schema.cmsEntries.id,
        collectionId: schema.cmsEntries.collectionId,
        slug: schema.cmsEntries.slug,
        locale: schema.cmsEntries.locale,
        translationGroupId: schema.cmsEntries.translationGroupId,
        status: schema.cmsEntries.status,
        data: schema.cmsEntries.data,
        version: schema.cmsEntries.version,
        updatedAt: schema.cmsEntries.updatedAt,
        collectionName: schema.cmsCollections.name,
        collectionSlug: schema.cmsCollections.slug,
        collectionFields: schema.cmsCollections.fields,
      })
      .from(schema.cmsEntries)
      .innerJoin(
        schema.cmsCollections,
        eq(schema.cmsCollections.id, schema.cmsEntries.collectionId),
      )
      .where(
        inArray(
          schema.cmsEntries.translationGroupId,
          groups.map((g) => g.groupId),
        ),
      )
      .orderBy(asc(schema.cmsEntries.createdAt), asc(schema.cmsEntries.id));

    const [defaultLocale] = await ctx.db
      .select({ code: schema.cmsLocales.code })
      .from(schema.cmsLocales)
      .where(eq(schema.cmsLocales.isDefault, true))
      .limit(1);

    const siblings = new Map<string, CmsTranslationSibling[]>();
    for (const row of rows) {
      const derived = deriveEntryTitle((row.collectionFields ?? []) as FieldDef[], row.data ?? {});
      const list = siblings.get(row.translationGroupId) ?? [];
      list.push({
        id: row.id,
        locale: row.locale,
        status: row.status as EntryStatus,
        version: row.version,
        title: derived.title ?? row.slug,
        isDefaultLocale: row.locale === defaultLocale?.code,
      });
      siblings.set(row.translationGroupId, list);
    }

    return rows
      .filter((row) => row.status === 'draft')
      .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())
      .map((row) => ({
        ...this.toEntrySummary(row),
        translations: siblings.get(row.translationGroupId) ?? [],
      }));
  }

  async listScheduledEntries(limit = 50): Promise<CmsScheduledEntrySummary[]> {
    const rows = await this.selectEntrySummaryRows('scheduled', limit, 'scheduled');
    return rows.flatMap((r) =>
      r.scheduledAt ? [{ ...this.toEntrySummary(r), scheduledAt: r.scheduledAt.toISOString() }] : [],
    );
  }

  async listDecided(input: DecidedQuery): Promise<ReviewDecision<CmsDraftEntrySummary>[]> {
    const ctx = getCurrentContext();
    const decidedAt = sql<Date>`coalesce(${schema.cmsEntries.publishedAt}, ${schema.cmsEntries.archivedAt})`;
    const filters = [
      inArray(schema.cmsEntries.status, ['published', 'archived']),
      sql`coalesce(${schema.cmsEntries.publishedAt}, ${schema.cmsEntries.archivedAt}) is not null`,
    ];
    if (input.cursor) {
      const at = new Date(input.cursor.decidedAt).toISOString();
      filters.push(
        sql`(coalesce(${schema.cmsEntries.publishedAt}, ${schema.cmsEntries.archivedAt}), ${schema.cmsEntries.id})
            < (${at}::timestamptz, ${input.cursor.id}::text)`,
      );
    }
    const rows = await ctx.db
      .select({
        id: schema.cmsEntries.id,
        collectionId: schema.cmsEntries.collectionId,
        slug: schema.cmsEntries.slug,
        locale: schema.cmsEntries.locale,
        translationGroupId: schema.cmsEntries.translationGroupId,
        data: schema.cmsEntries.data,
        version: schema.cmsEntries.version,
        updatedAt: schema.cmsEntries.updatedAt,
        scheduledAt: schema.cmsEntries.scheduledAt,
        collectionName: schema.cmsCollections.name,
        collectionSlug: schema.cmsCollections.slug,
        collectionFields: schema.cmsCollections.fields,
        status: schema.cmsEntries.status,
        dismissReason: schema.cmsEntries.dismissReason,
        decidedAt,
        decidedByType: schema.cmsEntries.updatedByType,
        decidedById: schema.cmsEntries.updatedById,
        decidedByName: schema.users.name,
      })
      .from(schema.cmsEntries)
      .innerJoin(
        schema.cmsCollections,
        eq(schema.cmsCollections.id, schema.cmsEntries.collectionId),
      )
      .leftJoin(
        schema.users,
        and(
          eq(schema.cmsEntries.updatedByType, 'user'),
          eq(schema.users.id, schema.cmsEntries.updatedById),
        ),
      )
      .where(and(...filters))
      .orderBy(desc(decidedAt), desc(schema.cmsEntries.id))
      .limit(clampLimit(input.limit, 50, 200));

    return rows.map((r) => ({
      id: r.id,
      decidedAt: new Date(r.decidedAt).toISOString(),
      outcome: r.status === 'published' ? ('approved' as const) : ('dismissed' as const),
      reason: r.dismissReason,
      decidedBy: toDecidedActor(r.decidedByType, r.decidedById, r.decidedByName),
      producedRef: { type: 'cms_entry' as const, id: r.id },
      raw: this.toEntrySummary(r),
    }));
  }

  private selectEntrySummaryRows(
    status: EntryStatus,
    limit: number,
    order: 'updated' | 'scheduled',
  ) {
    const ctx = getCurrentContext();
    return ctx.db
      .select({
        id: schema.cmsEntries.id,
        collectionId: schema.cmsEntries.collectionId,
        slug: schema.cmsEntries.slug,
        locale: schema.cmsEntries.locale,
        translationGroupId: schema.cmsEntries.translationGroupId,
        data: schema.cmsEntries.data,
        version: schema.cmsEntries.version,
        updatedAt: schema.cmsEntries.updatedAt,
        scheduledAt: schema.cmsEntries.scheduledAt,
        collectionName: schema.cmsCollections.name,
        collectionSlug: schema.cmsCollections.slug,
        collectionFields: schema.cmsCollections.fields,
      })
      .from(schema.cmsEntries)
      .innerJoin(
        schema.cmsCollections,
        eq(schema.cmsCollections.id, schema.cmsEntries.collectionId),
      )
      .where(eq(schema.cmsEntries.status, status))
      .orderBy(
        order === 'scheduled'
          ? asc(schema.cmsEntries.scheduledAt)
          : desc(schema.cmsEntries.updatedAt),
      )
      .limit(clampLimit(limit, 50, REVIEW_ROWS_MAX));
  }

  private toEntrySummary(r: {
    id: string;
    collectionId: string;
    collectionSlug: string;
    collectionName: string;
    slug: string;
    locale: string;
    translationGroupId: string;
    data: Record<string, unknown> | null;
    version: number;
    updatedAt: Date;
    collectionFields: unknown;
  }): CmsDraftEntrySummary {
    const fields = (r.collectionFields ?? []) as FieldDef[];
    const data = r.data ?? {};
    const derived = deriveEntryTitle(fields, data);
    return {
      id: r.id,
      collectionId: r.collectionId,
      collectionSlug: r.collectionSlug,
      collectionName: r.collectionName,
      slug: r.slug,
      locale: r.locale,
      translationGroupId: r.translationGroupId,
      title: derived.title ?? r.slug,
      titleFieldName: derived.fieldName,
      wordCount: countWordsInBody(data),
      version: r.version,
      updatedAt: r.updatedAt.toISOString(),
    };
  }

  async archiveEntry(input: {
    id: string;
    ifVersion: number;
    reason?: string;
  }): Promise<EntryDto> {
    return this.transition(input, 'archived');
  }

  async getEntry(id: string, include?: string[], onlyFields?: string[]): Promise<EntryDto> {
    const ctx = getCurrentContext();
    const rows = await ctx.db
      .select({ entry: schema.cmsEntries, collection: schema.cmsCollections })
      .from(schema.cmsEntries)
      .innerJoin(
        schema.cmsCollections,
        eq(schema.cmsCollections.id, schema.cmsEntries.collectionId),
      )
      .where(eq(schema.cmsEntries.id, id))
      .limit(1);
    if (!rows[0]) throw new NotFoundException(`cms_not_found: entry ${id}`);
    const fields = rows[0].collection.fields as FieldDef[];
    const dto = toEntryDto(rows[0].entry, rows[0].collection.slug, fields);
    if (onlyFields && onlyFields.length > 0) {
      const keep = new Set(onlyFields);
      dto.data = Object.fromEntries(Object.entries(dto.data).filter(([name]) => keep.has(name)));
    }
    await this.expandAssetsInDtos(
      ctx.actor!.orgId,
      [dto],
      new Map([[rows[0].entry.id, fields]]),
      { expandReferences: wantsReferences(include) },
    );
    return dto;
  }

  async createPreviewLink(entryId: string): Promise<PreviewLinkDto> {
    const ctx = getCurrentContext();
    const rows = await ctx.db
      .select({ entry: schema.cmsEntries, collection: schema.cmsCollections })
      .from(schema.cmsEntries)
      .innerJoin(
        schema.cmsCollections,
        eq(schema.cmsCollections.id, schema.cmsEntries.collectionId),
      )
      .where(eq(schema.cmsEntries.id, entryId))
      .limit(1);
    if (!rows[0]) throw new NotFoundException(`cms_not_found: entry ${entryId}`);
    const { entry, collection } = rows[0];
    const orgId = ctx.actor!.orgId;

    const token = signPreviewToken({ orgId, entryId: entry.id });
    const expiresAt = new Date(Date.now() + PREVIEW_TOKEN_MAX_AGE_SECONDS * 1000).toISOString();
    const deliveryUrl =
      `${readApiBaseUrl()}/v1/cms/${orgId}/${collection.slug}/${encodeURIComponent(entry.slug)}` +
      `?locale=${encodeURIComponent(entry.locale)}&preview=${token}`;

    const template = readPreviewUrlTemplate(collection.settings);
    let url: string | null = null;
    if (template) {
      url = template
        .replaceAll('{slug}', encodeURIComponent(entry.slug))
        .replaceAll('{locale}', encodeURIComponent(entry.locale))
        .replaceAll('{token}', encodeURIComponent(token))
        .replaceAll('{collection}', encodeURIComponent(collection.slug));
      let parsed: URL;
      try {
        parsed = new URL(url);
      } catch {
        throw new CmsInvalidError(
          `collection settings.previewUrl did not produce a valid URL: ${url}`,
        );
      }
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        throw new CmsInvalidError(
          `collection settings.previewUrl must be an http(s) URL, got ${parsed.protocol}`,
        );
      }
    }

    return { url, deliveryUrl, token, expiresAt };
  }

  private async expandAssetsInDtos(
    orgId: string,
    dtos: EntryDto[],
    fieldsByEntryId: Map<string, FieldDef[]>,
    opts?: { expandReferences?: boolean },
  ): Promise<void> {
    const ctx = getCurrentContext();
    const ids = new Set<string>();
    for (const dto of dtos) {
      const fields = fieldsByEntryId.get(dto.id);
      if (!fields) continue;
      for (const id of collectAssetIds(fields, dto.data)) ids.add(id);
    }
    const assets =
      ids.size > 0 ? await loadAssetMap(ctx.db, orgId, ids) : new Map<string, AssetSummary>();

    let entryMap: Awaited<ReturnType<typeof loadEntryMap>> | null = null;
    if (opts?.expandReferences) {
      const refIds = new Set<string>();
      for (const dto of dtos) {
        const fields = fieldsByEntryId.get(dto.id);
        if (!fields) continue;
        for (const id of collectReferenceIds(fields, dto.data)) refIds.add(id);
        for (const id of collectInlineReferenceIds(fields, dto.data)) refIds.add(id);
      }
      entryMap = await loadEntryMap(ctx.db, orgId, refIds, { publishedOnly: false });
    }

    if (ids.size === 0 && !entryMap) return;
    for (const dto of dtos) {
      const fields = fieldsByEntryId.get(dto.id);
      if (!fields) continue;
      dto.data = applyAssetExpansion(fields, dto.data, assets);
      const assetSidecar = buildInlineAssetSidecar(fields, dto.data, assets);
      dto.data = rewriteInlineAssets(fields, dto.data, assets);
      if (entryMap) {
        const refSidecar = buildReferenceSidecar(fields, dto.data, entryMap, dto.locale);
        dto.data = applyReferenceExpansion(fields, dto.data, entryMap);
        if (Object.keys(refSidecar).length > 0) dto.refs = refSidecar;
      }
      if (Object.keys(assetSidecar).length > 0) dto.assets = assetSidecar;
    }
  }

  private async assertEntrySlugFree(
    orgId: string,
    collectionId: string,
    slug: string,
    locale: string,
    exceptId?: string,
  ): Promise<void> {
    const ctx = getCurrentContext();
    const filters = [
      eq(schema.cmsEntries.orgId, orgId),
      eq(schema.cmsEntries.collectionId, collectionId),
      eq(schema.cmsEntries.slug, slug),
      eq(schema.cmsEntries.locale, locale),
    ];
    const rows = await ctx.db
      .select({ id: schema.cmsEntries.id })
      .from(schema.cmsEntries)
      .where(and(...filters))
      .limit(2);
    if (rows.some((r) => r.id !== exceptId)) {
      throw new ConflictException(`cms_slug_conflict: ${slug} (${locale})`);
    }
  }

  private async findTranslationInLocale(
    orgId: string,
    translationGroupId: string,
    locale: string,
    exceptId?: string,
  ): Promise<{ id: string; slug: string } | null> {
    const ctx = getCurrentContext();
    const rows = await ctx.db
      .select({ id: schema.cmsEntries.id, slug: schema.cmsEntries.slug })
      .from(schema.cmsEntries)
      .where(
        and(
          eq(schema.cmsEntries.orgId, orgId),
          eq(schema.cmsEntries.translationGroupId, translationGroupId),
          eq(schema.cmsEntries.locale, locale),
        ),
      )
      .limit(2);
    return rows.find((r) => r.id !== exceptId) ?? null;
  }

  private async assertTranslationLocaleFree(
    orgId: string,
    translationGroupId: string,
    locale: string,
    exceptId?: string,
  ): Promise<void> {
    const clash = await this.findTranslationInLocale(orgId, translationGroupId, locale, exceptId);
    if (clash) {
      throw new ConflictException(
        `cms_translation_conflict: locale ${locale} already exists in this translation group as "${clash.slug}"`,
      );
    }
  }

  private async resolveTranslationGroup(
    orgId: string,
    collectionId: string,
    translationOf: string,
  ): Promise<string> {
    const ctx = getCurrentContext();
    const rows = await ctx.db
      .select({
        collectionId: schema.cmsEntries.collectionId,
        translationGroupId: schema.cmsEntries.translationGroupId,
      })
      .from(schema.cmsEntries)
      .where(and(eq(schema.cmsEntries.orgId, orgId), eq(schema.cmsEntries.id, translationOf)))
      .limit(1);
    const sibling = rows[0];
    if (!sibling) throw new NotFoundException(`cms_not_found: entry ${translationOf}`);
    if (sibling.collectionId !== collectionId) {
      throw new CmsInvalidError(
        `translationOf entry ${translationOf} belongs to a different collection`,
      );
    }
    return sibling.translationGroupId;
  }

  async listEntryTranslations(entryId: string): Promise<EntryTranslationsResult> {
    const ctx = getCurrentContext();
    const entry = await this.loadEntryRow(entryId);
    const collection = await this.getCollectionById(entry.collectionId);
    const rows = await ctx.db
      .select({
        id: schema.cmsEntries.id,
        locale: schema.cmsEntries.locale,
        slug: schema.cmsEntries.slug,
        status: schema.cmsEntries.status,
        updatedAt: schema.cmsEntries.updatedAt,
      })
      .from(schema.cmsEntries)
      .where(
        and(
          eq(schema.cmsEntries.orgId, entry.orgId),
          eq(schema.cmsEntries.translationGroupId, entry.translationGroupId),
        ),
      )
      .orderBy(asc(schema.cmsEntries.locale));
    return {
      translationGroupId: entry.translationGroupId,
      collectionSlug: collection.slug,
      translations: rows.map((r) => ({
        id: r.id,
        locale: r.locale,
        slug: r.slug,
        status: r.status as EntryStatus,
        updatedAt: r.updatedAt.toISOString(),
      })),
    };
  }

  async linkTranslation(input: { id: string; translationOf: string }): Promise<EntryDto> {
    const ctx = getCurrentContext();
    const actor = ctx.actor!;
    if (input.id === input.translationOf) {
      throw new CmsInvalidError('an entry cannot be a translation of itself');
    }
    const entry = await this.loadEntryRow(input.id);
    const collection = await this.getCollectionById(entry.collectionId);
    const groupId = await this.resolveTranslationGroup(
      actor.orgId,
      entry.collectionId,
      input.translationOf,
    );
    if (groupId === entry.translationGroupId) {
      return toEntryDto(entry, collection.slug, collection.fields);
    }
    await this.assertTranslationLocaleFree(actor.orgId, groupId, entry.locale, entry.id);
    const [updated] = await ctx.db
      .update(schema.cmsEntries)
      .set({ translationGroupId: groupId, updatedAt: new Date() })
      .where(eq(schema.cmsEntries.id, entry.id))
      .returning();
    return toEntryDto(updated!, collection.slug, collection.fields);
  }

  async unlinkTranslation(input: { id: string }): Promise<EntryDto> {
    const ctx = getCurrentContext();
    const entry = await this.loadEntryRow(input.id);
    const collection = await this.getCollectionById(entry.collectionId);
    const [updated] = await ctx.db
      .update(schema.cmsEntries)
      .set({ translationGroupId: makeId('cmg'), updatedAt: new Date() })
      .where(eq(schema.cmsEntries.id, entry.id))
      .returning();
    return toEntryDto(updated!, collection.slug, collection.fields);
  }

  async createEntry(input: {
    collection: string;
    slug: string;
    locale?: string;
    translationOf?: string;
    data: Record<string, unknown>;
    status?: 'draft' | 'published';
    publishedAt?: string;
  }, opts: ReferenceCheckOptions = {}): Promise<EntryDto> {
    const ctx = getCurrentContext();
    const actor = ctx.actor!;
    const collection = await this.getCollection(input.collection);
    const locale = input.locale ?? (await this.defaultLocaleCode(actor.orgId));

    const errors = validateEntryData(collection.fields, input.data);
    if (errors.length > 0) {
      throw new CmsInvalidError(
        `validation failed: ${errors.map((e) => `${e.field}: ${e.message}`).join('; ')}`,
        { fieldErrors: errors },
      );
    }
    await this.assertAssetsExist(actor.orgId, collection.fields, input.data);
    await this.assertReferencesInOrg(actor.orgId, collection.fields, input.data, null, opts);
    await this.assertEntrySlugFree(actor.orgId, collection.id, input.slug, locale);

    const translationGroupId = input.translationOf
      ? await this.resolveTranslationGroup(actor.orgId, collection.id, input.translationOf)
      : makeId('cmg');
    if (input.translationOf) {
      await this.assertTranslationLocaleFree(actor.orgId, translationGroupId, locale);
    }

    await this.quotas.assertCanAdd('cms_entries');

    const status: EntryStatus = input.status === 'published' ? 'published' : 'draft';
    if (input.publishedAt !== undefined && status !== 'published') {
      throw new CmsInvalidError('publishedAt requires status "published"');
    }
    const publishedAt = status === 'published' ? parsePublishedAt(input.publishedAt) : null;
    const hash = contentHash(`${input.slug}|${locale}|${status}`, JSON.stringify(input.data));
    const searchText = buildSearchText(
      collection.fields,
      input.data,
      readSearchableFieldsOverride(collection.settings),
    );
    const embedding = await this.computeEmbedding(searchText);

    const tag = actor.type === 'user' ? 'user' : 'agent';
    const [row] = await ctx.db
      .insert(schema.cmsEntries)
      .values({
        orgId: actor.orgId,
        collectionId: collection.id,
        slug: input.slug,
        locale,
        translationGroupId,
        status,
        data: input.data,
        version: 1,
        contentHash: hash,
        searchText,
        embedding,
        publishedAt,
        createdByType: tag,
        createdById: actor.id,
        updatedByType: tag,
        updatedById: actor.id,
      })
      .returning();

    await this.snapshotVersion(row!, actor.id, tag);
    await this.rewriteReferences(row!.id, row!.orgId, collection.fields, input.data);
    await this.rewriteAssetReferences(row!.id, row!.orgId, collection.fields, input.data);

    await this.webhooks.emit({
      type: 'cms.entry.created',
      payload: makePayload(row!, collection.slug),
    });
    if (status === 'published') {
      await this.webhooks.emit({
        type: 'cms.entry.published',
        payload: makePublishedPayload(row!, collection, null),
      });
    }
    return toEntryDto(row!, collection.slug, collection.fields);
  }

  async updateEntry(input: {
    id: string;
    ifVersion: number;
    data?: Record<string, unknown>;
    textReplacements?: EntryTextReplacement[];
    blockEdits?: EntryBlockEdit[];
    slug?: string;
    locale?: string;
    include?: string[];
  }, opts: ReferenceCheckOptions = {}): Promise<EntryDto> {
    const ctx = getCurrentContext();
    const actor = ctx.actor!;
    const existing = await this.loadEntryRow(input.id);
    if (existing.version !== input.ifVersion) {
      throw new CmsConflictError(existing.version, input.ifVersion);
    }
    const collection = await this.getCollectionById(existing.collectionId);

    const existingData = (existing.data ?? {});
    const replacements = input.textReplacements ?? [];
    const blockEdits = input.blockEdits ?? [];
    const touchesData =
      input.data !== undefined || replacements.length > 0 || blockEdits.length > 0;
    let newData = input.data
      ? { ...existingData, ...input.data }
      : existingData;
    if (blockEdits.length > 0) {
      newData = this.applyBlockEditsToData(collection.fields, newData, blockEdits, input.data);
    }
    if (replacements.length > 0) {
      newData = await this.applyTextReplacements(
        actor.orgId,
        collection.fields,
        newData,
        replacements,
        input.data,
      );
    }
    if (touchesData) {
      const errors = validateEntryData(collection.fields, newData);
      if (errors.length > 0) {
        throw new CmsInvalidError(
          `validation failed: ${errors.map((e) => `${e.field}: ${e.message}`).join('; ')}`,
          { fieldErrors: errors },
        );
      }
      await this.assertAssetsExist(actor.orgId, collection.fields, newData);
      await this.assertReferencesInOrg(actor.orgId, collection.fields, newData, existingData, opts);
    }
    const newSlug = input.slug ?? existing.slug;
    const newLocale = input.locale ?? existing.locale;
    if (newSlug !== existing.slug || newLocale !== existing.locale) {
      await this.assertEntrySlugFree(
        actor.orgId,
        existing.collectionId,
        newSlug,
        newLocale,
        existing.id,
      );
    }
    if (newLocale !== existing.locale) {
      await this.assertTranslationLocaleFree(
        actor.orgId,
        existing.translationGroupId,
        newLocale,
        existing.id,
      );
    }
    const hash = contentHash(
      `${newSlug}|${newLocale}|${existing.status}`,
      JSON.stringify(newData),
    );
    const dataChanged = hash !== existing.contentHash;

    const tag = actor.type === 'user' ? 'user' : 'agent';
    const updates: Record<string, unknown> = {
      slug: newSlug,
      locale: newLocale,
      data: newData,
      version: existing.version + 1,
      contentHash: hash,
      updatedAt: new Date(),
      updatedByType: tag,
      updatedById: actor.id,
    };
    if (dataChanged) {
      updates.searchText = buildSearchText(
        collection.fields,
        newData,
        readSearchableFieldsOverride(collection.settings),
      );
      updates.embedding = await this.computeEmbedding(updates.searchText as string);
    }
    const [updated] = await ctx.db
      .update(schema.cmsEntries)
      .set(updates)
      .where(eq(schema.cmsEntries.id, input.id))
      .returning();

    await this.snapshotVersion(updated!, actor.id, tag);
    if (dataChanged) {
      await this.rewriteReferences(updated!.id, updated!.orgId, collection.fields, newData);
      await this.rewriteAssetReferences(updated!.id, updated!.orgId, collection.fields, newData);
    }

    await this.webhooks.emit({
      type: 'cms.entry.updated',
      payload: makePayload(updated!, collection.slug),
    });
    const dto = toEntryDto(updated!, collection.slug, collection.fields);
    await this.expandAssetsInDtos(
      actor.orgId,
      [dto],
      new Map([[dto.id, collection.fields]]),
      { expandReferences: wantsReferences(input.include) },
    );
    return dto;
  }

  private applyBlockEditsToData(
    fields: FieldDef[],
    data: Record<string, unknown>,
    edits: EntryBlockEdit[],
    patch: Record<string, unknown> | undefined,
  ): Record<string, unknown> {
    const out = { ...data };
    const byField = new Map<string, Array<{ index: number; edit: EntryBlockEdit }>>();
    edits.forEach((edit, index) => {
      const group = byField.get(edit.field) ?? [];
      group.push({ index, edit });
      byField.set(edit.field, group);
    });
    for (const [name, group] of byField) {
      const field = fields.find((f) => f.name === name);
      if (!field) {
        throw new CmsInvalidError(`blockEdits: unknown field "${name}"`);
      }
      if (field.type !== 'blocks') {
        throw new CmsInvalidError(
          `blockEdits: field "${name}" (${field.type}) is not a blocks field`,
        );
      }
      if (patch && name in patch) {
        throw new CmsInvalidError(
          `blockEdits: field "${name}" is also present in data — send a field either as a whole value in data or as block edits, not both`,
        );
      }
      const result = applyBlockEdits(
        out[name],
        group.map(({ edit }) => edit),
        () => makeId('cmb'),
      );
      if (!result.ok) {
        const globalIndex = group[result.failure.index]!.index;
        throw new CmsInvalidError(`blockEdits[${globalIndex}]: ${result.failure.message}`, {
          code: result.failure.code,
        });
      }
      out[name] = result.value;
    }
    return out;
  }

  private async applyTextReplacements(
    orgId: string,
    fields: FieldDef[],
    data: Record<string, unknown>,
    replacements: EntryTextReplacement[],
    patch: Record<string, unknown> | undefined,
  ): Promise<Record<string, unknown>> {
    const ctx = getCurrentContext();
    const out = { ...data };
    const byField = new Map<string, Array<{ index: number; edit: EntryTextReplacement }>>();
    replacements.forEach((edit, index) => {
      const group = byField.get(edit.field) ?? [];
      group.push({ index, edit });
      byField.set(edit.field, group);
    });
    for (const [name, group] of byField) {
      const field = fields.find((f) => f.name === name);
      if (!field) {
        throw new CmsInvalidError(`textReplacements: unknown field "${name}"`);
      }
      if (patch && name in patch) {
        throw new CmsInvalidError(
          `textReplacements: field "${name}" is also present in data — send a field either as a whole value in data or as text replacements, not both`,
        );
      }
      const value = out[name];
      const assetIds = collectAssetIds([field], { [name]: value });
      const assets = await loadAssetMap(ctx.db, orgId, assetIds);
      const edits: TextReplacement[] = group.map(({ edit }) => ({
        oldText: unrewriteInlineAssets(edit.oldText, assets),
        newText: unrewriteInlineAssets(edit.newText, assets),
        ...(edit.replaceAll === undefined ? {} : { replaceAll: edit.replaceAll }),
      }));
      const result = replaceFieldText(field, value, edits);
      if (!result.ok) {
        if (result.reason === 'no_text') {
          throw new CmsInvalidError(
            `textReplacements: field "${name}" (${field.type}) holds no editable text`,
          );
        }
        const failure = { ...result.failure, index: group[result.failure.index]!.index };
        throw new CmsInvalidError(describeReplacementFailure(failure, `field "${name}"`), {
          code:
            failure.reason === 'no_match'
              ? 'cms_replacement_no_match'
              : 'cms_replacement_ambiguous',
        });
      }
      out[name] = result.value;
    }
    return out;
  }

  async presentEntry(
    entry: EntryDto,
    format: EntryResponseFormat,
  ): Promise<EntryDto | EntrySummaryDto> {
    if (format === 'full') return entry;
    const collection = await this.getCollectionById(entry.collectionId);
    return summarizeEntryDto(entry, collection.fields);
  }

  async publishEntry(input: {
    id: string;
    ifVersion: number;
    publishedAt?: string;
  }): Promise<EntryDto> {
    const { publishedAt, ...rest } = input;
    return this.transition({ ...rest, publishedAt: parsePublishedAt(publishedAt) }, 'published');
  }

  async unpublishEntry(input: { id: string; ifVersion: number }): Promise<EntryDto> {
    return this.transition(input, 'draft');
  }

  async scheduleEntry(input: {
    id: string;
    ifVersion: number;
    scheduledAt: string;
  }): Promise<EntryDto> {
    return this.transition({ ...input, scheduledAt: parseScheduledAt(input.scheduledAt) }, 'scheduled');
  }

  async publishTranslationGroup(input: {
    groupId: string;
    expected: TranslationExpectation[];
  }): Promise<EntryDto[]> {
    const drafts = await this.loadReviewedDrafts(input.groupId, input.expected);
    const publishedAt = new Date();
    const published: EntryDto[] = [];
    for (const draft of drafts) {
      published.push(
        await this.transition({ id: draft.id, ifVersion: draft.version, publishedAt }, 'published'),
      );
    }
    return published;
  }

  async scheduleTranslationGroup(input: {
    groupId: string;
    expected: TranslationExpectation[];
    scheduledAt: string;
  }): Promise<EntryDto[]> {
    const scheduledAt = parseScheduledAt(input.scheduledAt);
    const drafts = await this.loadReviewedDrafts(input.groupId, input.expected);
    const scheduled: EntryDto[] = [];
    for (const draft of drafts) {
      scheduled.push(
        await this.transition({ id: draft.id, ifVersion: draft.version, scheduledAt }, 'scheduled'),
      );
    }
    return scheduled;
  }

  async archiveTranslationGroup(input: {
    groupId: string;
    expected: TranslationExpectation[];
    reason?: string;
  }): Promise<EntryDto[]> {
    const drafts = await this.loadReviewedDrafts(input.groupId, input.expected);
    const archived: EntryDto[] = [];
    for (const draft of drafts) {
      archived.push(
        await this.transition(
          { id: draft.id, ifVersion: draft.version, ...(input.reason ? { reason: input.reason } : {}) },
          'archived',
        ),
      );
    }
    return archived;
  }

  private async loadReviewedDrafts(
    groupId: string,
    expected: TranslationExpectation[],
  ): Promise<Array<{ id: string; locale: string; version: number }>> {
    const ctx = getCurrentContext();
    const rows = await ctx.db
      .select({
        id: schema.cmsEntries.id,
        locale: schema.cmsEntries.locale,
        version: schema.cmsEntries.version,
        status: schema.cmsEntries.status,
      })
      .from(schema.cmsEntries)
      .where(eq(schema.cmsEntries.translationGroupId, groupId))
      .orderBy(asc(schema.cmsEntries.createdAt), asc(schema.cmsEntries.id));
    if (rows.length === 0) {
      throw new NotFoundException(`cms_not_found: translation group ${groupId}`);
    }

    const byId = new Map(rows.map((row) => [row.id, row]));
    const reviewed = new Set<string>();
    const changed = new Set<string>();
    for (const item of expected) {
      const row = byId.get(item.id);
      if (!row) {
        throw new CmsInvalidError(`entry ${item.id} is not in translation group ${groupId}`);
      }
      reviewed.add(row.id);
      if (row.status !== 'draft' || row.version !== item.version) changed.add(row.locale);
    }
    const drafts = rows.filter((row) => row.status === 'draft');
    for (const draft of drafts) {
      if (!reviewed.has(draft.id)) changed.add(draft.locale);
    }
    if (changed.size > 0) throw new CmsTranslationsChangedError([...changed]);
    return drafts;
  }

  async unscheduleEntry(input: { id: string; ifVersion: number }): Promise<EntryDto> {
    const existing = await this.loadEntryRow(input.id);
    if (existing.status !== 'scheduled') {
      throw new CmsInvalidError(
        `entry ${input.id} is not scheduled (status: ${existing.status})`,
      );
    }
    return this.transition(input, 'draft');
  }

  async deleteEntry(input: { id: string; ifVersion: number }): Promise<{ deleted: true }> {
    const ctx = getCurrentContext();
    const existing = await this.loadEntryRow(input.id);
    if (existing.version !== input.ifVersion) {
      throw new CmsConflictError(existing.version, input.ifVersion);
    }
    const collection = await this.getCollectionById(existing.collectionId);
    await ctx.db.delete(schema.cmsEntries).where(eq(schema.cmsEntries.id, input.id));
    await this.webhooks.emit({
      type: 'cms.entry.deleted',
      payload: { entryId: input.id, slug: existing.slug, collectionSlug: collection.slug },
    });
    return { deleted: true };
  }

  async listVersions(input: { entryId: string; limit?: number }): Promise<VersionListResult> {
    const ctx = getCurrentContext();
    await this.loadEntryRow(input.entryId);
    const rows = await ctx.db
      .select()
      .from(schema.cmsEntryVersions)
      .where(eq(schema.cmsEntryVersions.entryId, input.entryId))
      .orderBy(desc(schema.cmsEntryVersions.version))
      .limit(input.limit ?? 50);
    const { items, dropped } = fitWithinBudget((leadChars) =>
      rows.map((row) => toVersionSummaryDto(row, leadChars)),
    );
    return {
      versions: items,
      returned: items.length,
      dropped,
      truncated: dropped > 0 || items.some((v) => v.truncated),
    };
  }

  async listVersionsMeta(entryId: string): Promise<CmsVersionMetaDto[]> {
    const ctx = getCurrentContext();
    await this.loadEntryRow(entryId);
    const rows = await ctx.db
      .select({
        version: schema.cmsEntryVersions.version,
        status: schema.cmsEntryVersions.status,
        createdAt: schema.cmsEntryVersions.createdAt,
        authorType: schema.cmsEntryVersions.createdByType,
        authorName: schema.users.name,
      })
      .from(schema.cmsEntryVersions)
      .leftJoin(
        schema.users,
        and(
          eq(schema.cmsEntryVersions.createdByType, 'user'),
          eq(schema.users.id, schema.cmsEntryVersions.createdById),
        ),
      )
      .where(eq(schema.cmsEntryVersions.entryId, entryId))
      .orderBy(desc(schema.cmsEntryVersions.version))
      .limit(200);
    return rows.map((r) => ({
      ...r,
      status: r.status as EntryStatus,
      createdAt: r.createdAt.toISOString(),
    }));
  }

  async getVersion(entryId: string, version: number): Promise<VersionDto> {
    const ctx = getCurrentContext();
    await this.loadEntryRow(entryId);
    const rows = await ctx.db
      .select()
      .from(schema.cmsEntryVersions)
      .where(
        and(
          eq(schema.cmsEntryVersions.entryId, entryId),
          eq(schema.cmsEntryVersions.version, version),
        ),
      )
      .limit(1);
    if (!rows[0]) throw new NotFoundException(`cms_not_found: version ${version} of entry ${entryId}`);
    return toVersionDto(rows[0]);
  }

  async restoreVersion(input: {
    entryId: string;
    version: number;
    ifVersion: number;
  }): Promise<EntryDto> {
    const ctx = getCurrentContext();
    const existing = await this.loadEntryRow(input.entryId);
    if (existing.version !== input.ifVersion) {
      throw new CmsConflictError(existing.version, input.ifVersion);
    }
    const target = await ctx.db
      .select()
      .from(schema.cmsEntryVersions)
      .where(
        and(
          eq(schema.cmsEntryVersions.entryId, input.entryId),
          eq(schema.cmsEntryVersions.version, input.version),
        ),
      )
      .limit(1);
    if (!target[0]) {
      throw new NotFoundException(`cms_not_found: version ${input.entryId}@${input.version}`);
    }
    const result = await this.updateEntry({
      id: input.entryId,
      ifVersion: existing.version,
      data: target[0].data,
    });
    return result;
  }

  async listAssets(input: { limit?: number }): Promise<AssetDto[]> {
    const ctx = getCurrentContext();
    const limit = clampLimit(input.limit, 50, 200);
    const rows = await ctx.db
      .select()
      .from(schema.cmsAssets)
      .orderBy(desc(schema.cmsAssets.createdAt))
      .limit(limit);
    return rows.map(toAssetDto);
  }

  async listAssetsPage(input: {
    kind?: AssetKind;
    contains?: string;
    cursor?: string;
    limit?: number;
  }): Promise<KeysetPage<AssetDirectoryRow>> {
    const ctx = getCurrentContext();
    const limit = clampLimit(input.limit, 60, 200);
    const filters: SQL[] = [eq(schema.cmsAssets.uploaded, true)];
    if (input.kind) filters.push(assetKindFilter(input.kind));
    const pattern = input.contains ? likePattern(input.contains) : null;
    if (pattern) {
      filters.push(or(ilike(schema.cmsAssets.name, pattern), ilike(schema.cmsAssets.altText, pattern))!);
    }
    if (input.cursor !== undefined) {
      const cursor = decodeKeysetCursor(input.cursor);
      if (!cursor) throw new CmsInvalidError('cursor is not valid', { code: 'cms_invalid_cursor' });
      filters.push(keysetBefore(schema.cmsAssets.createdAt, schema.cmsAssets.id, cursor));
    }
    const usage = ctx.db
      .select({
        assetId: schema.cmsAssetReferences.assetId,
        count: sql<number>`count(distinct ${schema.cmsAssetReferences.fromEntryId})::int`.as('count'),
      })
      .from(schema.cmsAssetReferences)
      .groupBy(schema.cmsAssetReferences.assetId)
      .as('usage');
    const rows = await ctx.db
      .select({ asset: schema.cmsAssets, usageCount: usage.count })
      .from(schema.cmsAssets)
      .leftJoin(usage, eq(usage.assetId, schema.cmsAssets.id))
      .where(and(...filters))
      .orderBy(...keysetOrder(schema.cmsAssets.createdAt, schema.cmsAssets.id))
      .limit(limit + 1);
    const page = toKeysetPage(rows, limit, (r) => ({ at: r.asset.createdAt, id: r.asset.id }));
    return {
      nextCursor: page.nextCursor,
      items: page.items.map((r) => toAssetDirectoryRow(r.asset, r.usageCount ?? 0)),
    };
  }

  async getAssetDetail(id: string): Promise<AssetDetailDto> {
    const ctx = getCurrentContext();
    const [asset] = await ctx.db
      .select()
      .from(schema.cmsAssets)
      .where(and(eq(schema.cmsAssets.id, id), eq(schema.cmsAssets.uploaded, true)))
      .limit(1);
    if (!asset) throw new NotFoundException(`cms_not_found: asset ${id}`);
    const refs = await ctx.db
      .selectDistinct({
        entryId: schema.cmsAssetReferences.fromEntryId,
        fieldName: schema.cmsAssetReferences.fieldName,
      })
      .from(schema.cmsAssetReferences)
      .where(eq(schema.cmsAssetReferences.assetId, id));
    const entryIds = [...new Set(refs.map((r) => r.entryId))];
    const entries = await this.findDirectoryEntries({ ids: entryIds, limit: entryIds.length || 1 });
    const byId = new Map(entries.map((e) => [e.id, e]));
    const usedIn = refs
      .flatMap((ref) => {
        const entry = byId.get(ref.entryId);
        if (!entry) return [];
        return [
          {
            entryId: entry.id,
            title: entry.title,
            collectionName: entry.collectionName,
            locale: entry.locale,
            status: entry.status,
            fieldName: ref.fieldName,
          },
        ];
      })
      .sort((a, b) => a.title.localeCompare(b.title) || a.fieldName.localeCompare(b.fieldName));
    return {
      ...toAssetDirectoryRow(asset, entryIds.filter((eid) => byId.has(eid)).length),
      variants: [...asset.variants]
        .sort((a, b) => a.width - b.width)
        .map((v) => ({ width: v.width, height: v.height, publicUrl: v.publicUrl, sizeBytes: v.sizeBytes })),
      usedIn,
    };
  }

  async requestAssetUpload(input: {
    name: string;
    mime: string;
    sizeBytes: number;
    altText?: string;
    metadata?: Record<string, unknown>;
  }): Promise<AssetUploadHandle> {
    if (input.sizeBytes <= 0) {
      throw new CmsInvalidError('sizeBytes must be positive');
    }
    if (input.sizeBytes > 50 * 1024 * 1024) {
      throw new CmsInvalidError('sizeBytes exceeds the 50MB limit', {
        code: 'cms_asset_too_large',
      });
    }
    const { mime, ext } = assertCmsAssetType(input.name, input.mime);
    await this.quotas.assertCanAdd('cms_assets');

    const ctx = getCurrentContext();
    const actor = ctx.actor!;
    const key = `cms/${actor.orgId}/${randomKeySegment()}.${ext}`;
    const presigned = await this.storage.presignedUpload({
      key,
      mime,
      sizeBytes: input.sizeBytes,
    });

    const tag = actor.type === 'user' ? 'user' : 'agent';
    const [row] = await ctx.db
      .insert(schema.cmsAssets)
      .values({
        orgId: actor.orgId,
        name: input.name,
        mime,
        sizeBytes: input.sizeBytes,
        storageProvider: this.storage.provider,
        storageKey: key,
        publicUrl: presigned.publicUrl,
        altText: input.altText ?? null,
        metadata: input.metadata ?? {},
        uploaded: false,
        createdByType: tag,
        createdById: actor.id,
      })
      .returning();
    return {
      ...toAssetDto(row!),
      uploadUrl: presigned.uploadUrl,
      uploadMethod: presigned.uploadMethod,
      uploadFields: presigned.uploadFields,
      uploadExpiresAt: presigned.expiresAt.toISOString(),
    };
  }

  async uploadAssetFromBase64(input: {
    name: string;
    mime: string;
    base64Body: string;
    altText?: string;
    metadata?: Record<string, unknown>;
  }): Promise<AssetDto> {
    const body = decodeAssetBody(input.base64Body);
    return this.persistAssetBytes({
      name: input.name,
      mime: input.mime,
      body,
      altText: input.altText,
      metadata: input.metadata,
    });
  }

  async uploadAssetFromUrl(input: {
    sourceUrl: string;
    name?: string;
    mime?: string;
    altText?: string;
    metadata?: Record<string, unknown>;
  }): Promise<AssetDto> {
    const { body, mime } = await this.fetchAssetBytes(input.sourceUrl, input.mime);
    return this.persistAssetBytes({
      name: input.name ?? deriveNameFromUrl(new URL(input.sourceUrl), mime),
      mime,
      body,
      altText: input.altText,
      metadata: { ...(input.metadata ?? {}), sourceUrl: input.sourceUrl },
    });
  }

  private async fetchAssetBytes(
    sourceUrl: string,
    mimeOverride?: string,
  ): Promise<{ body: Buffer; mime: string }> {
    const res = await safeFetch(sourceUrl, {
      method: 'GET',
      headers: { 'user-agent': 'Munin-CMS/1.0 (+https://getmunin.com)' },
      signal: AbortSignal.timeout(15_000),
      maxResponseBytes: FETCH_BYTES_MAX,
    }).catch((err) => {
      throw new CmsInvalidError(
        err instanceof SsrfBlockedError
          ? `sourceUrl blocked: ${err.message}`
          : findResponseTooLarge(err)
            ? `fetched body exceeds ${FETCH_BYTES_MAX} bytes`
            : `fetch failed: ${describeError(err)}`,
      );
    });
    if (!res.ok) throw new CmsInvalidError(`fetch failed with status ${res.status}`);

    const mime = normalizeMime(
      mimeOverride ?? res.headers.get('content-type') ?? 'application/octet-stream',
    );
    if (!checkCmsAssetType('', mime).ok) {
      throw new CmsInvalidError(
        `fetched content-type "${mime}" is not allowed; accepted types are ${CMS_ASSET_TYPES_SUMMARY}`,
        { code: 'cms_asset_type_not_allowed' },
      );
    }

    const body = await readBodyWithCap(res, FETCH_BYTES_MAX);
    if (body.length === 0) throw new CmsInvalidError('fetched body is empty');
    return { body, mime };
  }

  private async persistAssetBytes(input: {
    name: string;
    mime: string;
    body: Buffer;
    altText?: string;
    metadata?: Record<string, unknown>;
    replaceId?: string;
  }): Promise<AssetDto> {
    const { mime, ext } = assertCmsAssetType(input.name, input.mime);
    if (!input.replaceId) await this.quotas.assertCanAdd('cms_assets');

    if (!this.storage.writeDirect) {
      throw new Error('storage backend does not support direct writes');
    }
    const ctx = getCurrentContext();
    const actor = ctx.actor!;
    const key = `cms/${actor.orgId}/${randomKeySegment()}.${ext}`;
    await this.storage.writeDirect(key, input.body, { mime });
    const derived = await this.deriveVariantsOrDefer(mime, key, input.body);

    const stored = {
      mime,
      sizeBytes: input.body.length,
      ...derived,
      storageProvider: this.storage.provider,
      storageKey: key,
      publicUrl: this.storage.publicUrlFor(key),
      altText: input.altText ?? null,
      metadata: input.metadata ?? {},
      uploaded: true,
    };
    if (input.replaceId) {
      const [row] = await ctx.db
        .update(schema.cmsAssets)
        .set({ ...stored, updatedAt: new Date() })
        .where(eq(schema.cmsAssets.id, input.replaceId))
        .returning();
      return toAssetDto(row!);
    }
    const [row] = await ctx.db
      .insert(schema.cmsAssets)
      .values({
        orgId: actor.orgId,
        name: input.name,
        ...stored,
        createdByType: actor.type === 'user' ? 'user' : 'agent',
        createdById: actor.id,
      })
      .returning();
    return toAssetDto(row!);
  }

  async completeAssetUpload(input: { id: string }): Promise<AssetDto> {
    const ctx = getCurrentContext();
    const [existing] = await ctx.db
      .select()
      .from(schema.cmsAssets)
      .where(eq(schema.cmsAssets.id, input.id))
      .limit(1);
    if (!existing) throw new NotFoundException(`cms_not_found: asset ${input.id}`);

    const actualBytes = await this.storage.statBytes(existing.storageKey);
    if (actualBytes == null) {
      throw new BadRequestException(
        `cms_upload_missing: object ${existing.storageKey} not found in storage`,
      );
    }
    if (actualBytes !== existing.sizeBytes) {
      await this.storage.delete(existing.storageKey).catch((err) => {
        console.warn(
          `[cms] failed to delete oversized upload ${existing.storageKey}: ${describeError(err)}`,
        );
      });
      throw new BadRequestException(
        `cms_upload_size_mismatch: declared ${existing.sizeBytes} bytes, uploaded ${actualBytes}`,
      );
    }

    const body = await this.storage.readBytes(existing.storageKey);
    const derived = body
      ? await this.deriveVariantsOrDefer(existing.mime, existing.storageKey, body)
      : {};

    const [row] = await ctx.db
      .update(schema.cmsAssets)
      .set({ uploaded: true, ...derived, updatedAt: new Date() })
      .where(eq(schema.cmsAssets.id, input.id))
      .returning();
    if (!row) throw new NotFoundException(`cms_not_found: asset ${input.id}`);
    return toAssetDto(row);
  }

  private async deriveVariantsOrDefer(
    mime: string,
    storageKey: string,
    body: Buffer,
  ): Promise<Partial<VariantColumns>> {
    try {
      return await deriveVariantColumns(this.storage, { mime, storageKey, body });
    } catch (err) {
      console.warn(
        `[cms] variant generation deferred for ${storageKey}: ${describeError(err)}`,
      );
      return {};
    }
  }

  async deleteAsset(input: { id: string }): Promise<{ deleted: true }> {
    const ctx = getCurrentContext();
    const rows = await ctx.db
      .select()
      .from(schema.cmsAssets)
      .where(eq(schema.cmsAssets.id, input.id))
      .limit(1);
    if (!rows[0]) throw new NotFoundException(`cms_not_found: asset ${input.id}`);

    const usage = await this.listAssetUsage(input.id);
    if (usage.length > 0) {
      const entries = [...new Set(usage.map((u) => u.fromEntryId))];
      const preview = entries.slice(0, 10).join(', ');
      const suffix = entries.length > 10 ? `, +${entries.length - 10} more` : '';
      throw new ConflictException(
        `cms_conflict: asset ${input.id} is referenced by ${entries.length} entr${entries.length === 1 ? 'y' : 'ies'} (${preview}${suffix})`,
      );
    }

    const elsewhere = await this.assetUsage.usageFor({
      assetId: input.id,
      publicUrl: rows[0].publicUrl,
    });
    if (elsewhere.length > 0) {
      const preview = elsewhere
        .slice(0, 10)
        .map((use) => use.description)
        .join(', ');
      const suffix = elsewhere.length > 10 ? `, +${elsewhere.length - 10} more` : '';
      throw new ConflictException(
        `cms_conflict: asset ${input.id} is used by ${elsewhere.length} item${elsewhere.length === 1 ? '' : 's'} outside the CMS (${preview}${suffix})`,
      );
    }

    for (const key of [rows[0].storageKey, ...rows[0].variants.map((v) => v.storageKey)]) {
      if (!key) continue;
      await this.storage.delete(key).catch((err: unknown) => {
        console.warn(`[cms] could not remove ${key} for asset ${input.id}: ${describeError(err)}`);
      });
    }
    await ctx.db.delete(schema.cmsAssets).where(eq(schema.cmsAssets.id, input.id));
    return { deleted: true };
  }

  async listAssetUsage(
    assetId: string,
  ): Promise<{ fromEntryId: string; fieldName: string; kind: string }[]> {
    const ctx = getCurrentContext();
    return ctx.db
      .select({
        fromEntryId: schema.cmsAssetReferences.fromEntryId,
        fieldName: schema.cmsAssetReferences.fieldName,
        kind: schema.cmsAssetReferences.kind,
      })
      .from(schema.cmsAssetReferences)
      .where(eq(schema.cmsAssetReferences.assetId, assetId))
      .orderBy(desc(schema.cmsAssetReferences.createdAt));
  }

  async listExternalAssetUsage(assetId: string): Promise<AssetUsageRef[]> {
    const ctx = getCurrentContext();
    const [row] = await ctx.db
      .select({ publicUrl: schema.cmsAssets.publicUrl })
      .from(schema.cmsAssets)
      .where(eq(schema.cmsAssets.id, assetId))
      .limit(1);
    if (!row) throw new NotFoundException(`cms_not_found: asset ${assetId}`);
    return await this.assetUsage.usageFor({ assetId, publicUrl: row.publicUrl });
  }

  async listLocales(): Promise<LocaleDto[]> {
    const ctx = getCurrentContext();
    const rows = await ctx.db
      .select()
      .from(schema.cmsLocales)
      .orderBy(asc(schema.cmsLocales.position), asc(schema.cmsLocales.code));
    return rows.map(toLocaleDto);
  }

  async createLocale(input: {
    code: string;
    name: string;
    isDefault?: boolean;
  }): Promise<LocaleDto> {
    const ctx = getCurrentContext();
    const actor = ctx.actor!;
    if (!/^[a-z]{2}(-[A-Z]{2})?$/.test(input.code)) {
      throw new CmsInvalidError('code must be ISO 639-1 (e.g. "en") or BCP-47 (e.g. "en-US")');
    }
    const existing = await ctx.db
      .select()
      .from(schema.cmsLocales)
      .where(eq(schema.cmsLocales.orgId, actor.orgId))
      .orderBy(desc(schema.cmsLocales.position));
    if (existing.some((l) => l.code === input.code)) {
      throw new ConflictException(`cms_locale_conflict: ${input.code}`);
    }
    const position = existing[0] ? existing[0].position + 1 : 0;
    const isDefault = input.isDefault ?? existing.length === 0;
    if (isDefault) {
      await ctx.db
        .update(schema.cmsLocales)
        .set({ isDefault: false })
        .where(eq(schema.cmsLocales.orgId, actor.orgId));
    }
    const [row] = await ctx.db
      .insert(schema.cmsLocales)
      .values({
        orgId: actor.orgId,
        code: input.code,
        name: input.name,
        isDefault,
        position,
      })
      .returning();
    return toLocaleDto(row!);
  }

  async setDefaultLocale(input: { code: string }): Promise<LocaleDto> {
    const ctx = getCurrentContext();
    const actor = ctx.actor!;
    const target = await ctx.db
      .select()
      .from(schema.cmsLocales)
      .where(and(eq(schema.cmsLocales.orgId, actor.orgId), eq(schema.cmsLocales.code, input.code)))
      .limit(1);
    if (!target[0]) throw new NotFoundException(`cms_not_found: locale ${input.code}`);
    await ctx.db
      .update(schema.cmsLocales)
      .set({ isDefault: false })
      .where(eq(schema.cmsLocales.orgId, actor.orgId));
    const [row] = await ctx.db
      .update(schema.cmsLocales)
      .set({ isDefault: true })
      .where(eq(schema.cmsLocales.id, target[0].id))
      .returning();
    return toLocaleDto(row!);
  }

  async listInboundReferences(entryId: string): Promise<{ fromEntryId: string; fieldName: string }[]> {
    const ctx = getCurrentContext();
    const rows = await ctx.db
      .select({
        fromEntryId: schema.cmsReferences.fromEntryId,
        fieldName: schema.cmsReferences.fieldName,
      })
      .from(schema.cmsReferences)
      .where(eq(schema.cmsReferences.toEntryId, entryId))
      .orderBy(desc(schema.cmsReferences.createdAt));
    return rows;
  }

  async exportCms(opts: CmsExportOptions = {}): Promise<CmsExportData> {
    const ctx = getCurrentContext();
    const collections = await this.loadCollectionsForExport(opts.collections);
    const collectionIds = collections.map((c) => c.id);
    const entries = opts.collections
      ? collectionIds.length === 0
        ? []
        : await ctx.db
            .select()
            .from(schema.cmsEntries)
            .where(inArray(schema.cmsEntries.collectionId, collectionIds))
            .orderBy(asc(schema.cmsEntries.createdAt))
      : await ctx.db.select().from(schema.cmsEntries).orderBy(asc(schema.cmsEntries.createdAt));

    let locales = await ctx.db
      .select()
      .from(schema.cmsLocales)
      .orderBy(asc(schema.cmsLocales.createdAt));
    let assets: Array<typeof schema.cmsAssets.$inferSelect>;
    if (opts.collections) {
      const usedLocales = new Set(entries.map((e) => e.locale));
      locales = locales.filter((l) => usedLocales.has(l.code));
      const fieldsByCollection = new Map(collections.map((c) => [c.id, c.fields as FieldDef[]]));
      const assetIds = new Set<string>();
      for (const e of entries) {
        for (const ref of extractAssetReferences(fieldsByCollection.get(e.collectionId) ?? [], e.data)) {
          assetIds.add(ref.assetId);
        }
      }
      assets =
        assetIds.size === 0
          ? []
          : await ctx.db
              .select()
              .from(schema.cmsAssets)
              .where(inArray(schema.cmsAssets.id, [...assetIds]))
              .orderBy(asc(schema.cmsAssets.createdAt));
    } else {
      assets = await ctx.db.select().from(schema.cmsAssets).orderBy(asc(schema.cmsAssets.createdAt));
    }

    const assetExports: CmsAssetExport[] = [];
    for (const a of assets) {
      let base64Body: string | null = null;
      if (opts.includeAssetBytes && a.uploaded && a.sizeBytes <= EXPORT_ASSET_BYTES_MAX) {
        const bytes = await this.storage.readBytes(a.storageKey).catch(() => null);
        if (bytes) base64Body = bytes.toString('base64');
      }
      assetExports.push({
        id: a.id,
        name: a.name,
        mime: a.mime,
        sizeBytes: a.sizeBytes,
        storageKey: a.storageKey,
        altText: a.altText,
        metadata: a.metadata,
        sourceUrl: a.uploaded ? a.publicUrl : null,
        base64Body,
      });
    }

    return {
      locales: locales.map((l) => ({
        id: l.id,
        code: l.code,
        name: l.name,
        isDefault: l.isDefault,
      })),
      collections: collections.map((c) => ({
        id: c.id,
        name: c.name,
        slug: c.slug,
        description: c.description,
        fields: c.fields as FieldDef[],
        localized: c.localized,
        settings: c.settings,
      })),
      entries: entries.map((e) => ({
        id: e.id,
        collectionId: e.collectionId,
        slug: e.slug,
        locale: e.locale,
        translationGroupId: e.translationGroupId,
        status: e.status as EntryStatus,
        data: e.data,
        publishedAt: e.publishedAt?.toISOString() ?? null,
        scheduledAt: e.scheduledAt?.toISOString() ?? null,
      })),
      assets: assetExports,
    };
  }

  private async loadCollectionsForExport(
    slugs: string[] | undefined,
  ): Promise<Array<typeof schema.cmsCollections.$inferSelect>> {
    const ctx = getCurrentContext();
    if (!slugs) {
      return ctx.db.select().from(schema.cmsCollections).orderBy(asc(schema.cmsCollections.createdAt));
    }
    const wanted = [...new Set(slugs)];
    const rows = await ctx.db
      .select()
      .from(schema.cmsCollections)
      .where(inArray(schema.cmsCollections.slug, wanted))
      .orderBy(asc(schema.cmsCollections.createdAt));
    const found = new Set(rows.map((r) => r.slug));
    const missing = wanted.filter((slug) => !found.has(slug));
    if (missing.length > 0) {
      throw new NotFoundException(`cms_not_found: collection ${missing.join(', ')}`);
    }
    return rows;
  }

  async importCms(data: CmsExportData, priorIdMap: IdMap = {}): Promise<ImportResult> {
    const ctx = getCurrentContext();
    const actor = ctx.actor!;
    const result = newImportResult();
    result.idMap = { ...priorIdMap };

    for (const locale of data.locales) {
      const existing = await this.findLocaleForImport(actor.orgId, locale.code);
      if (existing) {
        result.idMap[locale.id] = existing.id;
        result.skipped++;
      } else {
        const created = await this.createLocale({
          code: locale.code,
          name: locale.name,
          isDefault: locale.isDefault,
        });
        result.idMap[locale.id] = created.id;
        result.created++;
      }
    }

    for (const collection of data.collections) {
      const existing = await this.findCollectionForImport(actor.orgId, collection.slug);
      if (existing) {
        result.idMap[collection.id] = existing.id;
        result.skipped++;
      } else {
        const created = await this.createCollection({
          name: collection.name,
          slug: collection.slug,
          description: collection.description ?? undefined,
          fields: collection.fields,
          localized: collection.localized,
          settings: collection.settings,
        });
        result.idMap[collection.id] = created.id;
        result.created++;
      }
    }

    for (const asset of data.assets) {
      const existing = await this.findAssetForImport(actor.orgId, asset.name, asset.sizeBytes);
      if (existing && (existing.uploaded || (!asset.base64Body && !asset.sourceUrl))) {
        result.idMap[asset.id] = existing.id;
        result.skipped++;
        continue;
      }
      const recordPlaceholder = async (warning: string) => {
        result.warnings.push(warning);
        if (existing) {
          result.idMap[asset.id] = existing.id;
          result.skipped++;
          return;
        }
        const placeholder = await this.upsertAssetMetadataOnly(asset);
        result.idMap[asset.id] = placeholder.id;
        result.created++;
      };
      let body: Buffer;
      if (asset.base64Body) {
        body = Buffer.from(asset.base64Body, 'base64');
      } else if (asset.sourceUrl) {
        try {
          body = (await this.fetchAssetBytes(asset.sourceUrl)).body;
        } catch (err) {
          await recordPlaceholder(
            `asset "${asset.name}" bytes could not be downloaded from ${asset.sourceUrl} (${describeError(err)}); imported metadata only`,
          );
          continue;
        }
      } else {
        await recordPlaceholder(
          `asset "${asset.name}" imported without bytes: the export carried neither a body nor a sourceUrl (too large or not uploaded on the source)`,
        );
        continue;
      }
      try {
        const stored = await this.persistAssetBytes({
          name: asset.name,
          mime: asset.mime,
          body,
          altText: asset.altText ?? undefined,
          metadata: asset.metadata,
          replaceId: existing?.id,
        });
        result.idMap[asset.id] = stored.id;
        if (existing) result.updated++;
        else result.created++;
      } catch (err) {
        await recordPlaceholder(
          `asset "${asset.name}" bytes could not be re-uploaded (${describeError(err)}); imported metadata only`,
        );
      }
    }

    const remappedInThisImport = new Set([
      ...data.collections.map((c) => c.id),
      ...data.assets.map((a) => a.id),
      ...data.entries.map((e) => e.id),
    ]);
    const sourceFields = new Map(data.collections.map((c) => [c.id, c.fields]));
    const sourceRefs = data.entries
      .flatMap((e) => listIdReferences(sourceFields.get(e.collectionId) ?? [], e.data))
      .filter((r) => !remappedInThisImport.has(r.id));
    await assertPriorTargetsInOrg('cms_import_invalid', result.idMap, priorIdMap, [
      {
        kind: 'collection',
        sourceIds: data.entries.map((e) => e.collectionId).filter((id) => !remappedInThisImport.has(id)),
        findInOrg: (ids) =>
          ctx.db
            .select({ id: schema.cmsCollections.id })
            .from(schema.cmsCollections)
            .where(and(eq(schema.cmsCollections.orgId, actor.orgId), inArray(schema.cmsCollections.id, ids))),
      },
      {
        kind: 'asset',
        sourceIds: sourceRefs.filter((r) => r.target === 'asset').map((r) => r.id),
        findInOrg: (ids) =>
          ctx.db
            .select({ id: schema.cmsAssets.id })
            .from(schema.cmsAssets)
            .where(and(eq(schema.cmsAssets.orgId, actor.orgId), inArray(schema.cmsAssets.id, ids))),
      },
      {
        kind: 'entry',
        sourceIds: sourceRefs.filter((r) => r.target === 'entry').map((r) => r.id),
        findInOrg: (ids) =>
          ctx.db
            .select({ id: schema.cmsEntries.id })
            .from(schema.cmsEntries)
            .where(and(eq(schema.cmsEntries.orgId, actor.orgId), inArray(schema.cmsEntries.id, ids))),
      },
    ]);

    const translationAnchors = new Map<string, { entryId: string; groupId: string }>();
    for (const entry of data.entries) {
      const targetCollectionId = resolveId(result.idMap, entry.collectionId);
      if (!targetCollectionId) {
        result.warnings.push(
          `entry "${entry.slug}" skipped: source collection ${entry.collectionId} was not part of this import`,
        );
        result.skipped++;
        continue;
      }
      const collection = await this.getCollectionById(targetCollectionId);
      const remappedData = await this.dropUnresolvedImportReferences(
        actor.orgId,
        collection.fields,
        entry,
        remapEntryData(collection.fields, entry.data, result.idMap),
        result,
      );

      const sourceGroup = entry.translationGroupId ?? `${entry.collectionId}:${entry.slug}`;
      const existing = await this.findEntryForImport(
        actor.orgId,
        targetCollectionId,
        entry.slug,
        entry.locale,
      );
      if (existing) {
        result.idMap[entry.id] = existing.id;
        if (!translationAnchors.has(sourceGroup)) {
          translationAnchors.set(sourceGroup, {
            entryId: existing.id,
            groupId: existing.translationGroupId,
          });
        }
        if (existing.contentHash !== contentHash(
          `${entry.slug}|${entry.locale}|${existing.status}`,
          JSON.stringify(remappedData),
        )) {
          await this.updateEntry(
            {
              id: existing.id,
              ifVersion: existing.version,
              data: remappedData,
            },
            { checkEntryReferences: false },
          );
          result.updated++;
        } else {
          result.skipped++;
        }
      } else {
        const anchor = translationAnchors.get(sourceGroup);
        let translationOf: string | undefined;
        if (anchor) {
          const taken = await this.findTranslationInLocale(
            actor.orgId,
            anchor.groupId,
            entry.locale,
          );
          if (taken) {
            result.warnings.push(
              `entry "${entry.slug}" (${entry.locale}) imported as a standalone translation group: its siblings' group already has a ${entry.locale} entry ("${taken.slug}")`,
            );
          } else {
            translationOf = anchor.entryId;
          }
        }
        const published = entry.status === 'published';
        const created = await this.createEntry(
          {
            collection: targetCollectionId,
            slug: entry.slug,
            locale: entry.locale,
            translationOf,
            data: remappedData,
            status: published ? 'published' : 'draft',
            publishedAt: published ? entry.publishedAt ?? undefined : undefined,
          },
          { checkEntryReferences: false },
        );
        result.idMap[entry.id] = created.id;
        if (!translationAnchors.has(sourceGroup)) {
          translationAnchors.set(sourceGroup, {
            entryId: created.id,
            groupId: created.translationGroupId,
          });
        }
        result.created++;
        await this.restoreImportedStatus(created, entry, result);
      }
    }

    return result;
  }

  private async dropUnresolvedImportReferences(
    orgId: string,
    fields: FieldDef[],
    entry: CmsEntryExport,
    data: Record<string, unknown>,
    result: ImportResult,
  ): Promise<Record<string, unknown>> {
    const refs = listIdReferences(fields, data).filter((r) => !(r.target === 'asset' && r.inline));
    const missing = await this.findMissingReferences(orgId, refs);
    if (missing.assets.size === 0 && missing.entries.size === 0) return data;
    for (const ref of refs) {
      if (!(ref.target === 'asset' ? missing.assets : missing.entries).has(ref.id)) continue;
      result.warnings.push(
        ref.inline
          ? `entry "${entry.slug}" (${entry.locale}): inline ref://${ref.id} in field "${ref.fieldName}" names no entry in this organization or this import, so it is left unresolved`
          : `entry "${entry.slug}" (${entry.locale}): dropped the ${ref.target} reference ${ref.id} in field "${ref.fieldName}", which is neither part of this import nor in this organization`,
      );
    }
    return dropFieldReferences(fields, data, missing);
  }

  private async restoreImportedStatus(
    created: EntryDto,
    entry: CmsEntryExport,
    result: ImportResult,
  ): Promise<void> {
    if (entry.status === 'archived') {
      await this.transition({ id: created.id, ifVersion: created.version }, 'archived');
      return;
    }
    if (entry.status !== 'scheduled') return;
    const at = entry.scheduledAt ? new Date(entry.scheduledAt) : null;
    if (!at || Number.isNaN(at.getTime()) || at.getTime() <= Date.now()) {
      result.warnings.push(
        `entry "${entry.slug}" imported as a draft: its source publish schedule (${entry.scheduledAt ?? 'none recorded'}) is not in the future, so this server will not publish it unattended`,
      );
      return;
    }
    await this.transition(
      { id: created.id, ifVersion: created.version, scheduledAt: at },
      'scheduled',
    );
  }

  private async findLocaleForImport(
    orgId: string,
    code: string,
  ): Promise<{ id: string } | null> {
    const ctx = getCurrentContext();
    const rows = await ctx.db
      .select({ id: schema.cmsLocales.id })
      .from(schema.cmsLocales)
      .where(and(eq(schema.cmsLocales.orgId, orgId), eq(schema.cmsLocales.code, code)))
      .limit(1);
    return rows[0] ?? null;
  }

  private async findCollectionForImport(
    orgId: string,
    slug: string,
  ): Promise<{ id: string } | null> {
    const ctx = getCurrentContext();
    const rows = await ctx.db
      .select({ id: schema.cmsCollections.id })
      .from(schema.cmsCollections)
      .where(and(eq(schema.cmsCollections.orgId, orgId), eq(schema.cmsCollections.slug, slug)))
      .limit(1);
    return rows[0] ?? null;
  }

  private async findEntryForImport(
    orgId: string,
    collectionId: string,
    slug: string,
    locale: string,
  ): Promise<{
    id: string;
    version: number;
    status: EntryStatus;
    contentHash: string;
    translationGroupId: string;
  } | null> {
    const ctx = getCurrentContext();
    const rows = await ctx.db
      .select({
        id: schema.cmsEntries.id,
        version: schema.cmsEntries.version,
        status: schema.cmsEntries.status,
        contentHash: schema.cmsEntries.contentHash,
        translationGroupId: schema.cmsEntries.translationGroupId,
      })
      .from(schema.cmsEntries)
      .where(
        and(
          eq(schema.cmsEntries.orgId, orgId),
          eq(schema.cmsEntries.collectionId, collectionId),
          eq(schema.cmsEntries.slug, slug),
          eq(schema.cmsEntries.locale, locale),
        ),
      )
      .limit(1);
    const row = rows[0];
    if (!row) return null;
    return {
      id: row.id,
      version: row.version,
      status: row.status as EntryStatus,
      contentHash: row.contentHash,
      translationGroupId: row.translationGroupId,
    };
  }

  private async findAssetForImport(
    orgId: string,
    name: string,
    sizeBytes: number,
  ): Promise<{ id: string; uploaded: boolean } | null> {
    const ctx = getCurrentContext();
    const rows = await ctx.db
      .select({ id: schema.cmsAssets.id, uploaded: schema.cmsAssets.uploaded })
      .from(schema.cmsAssets)
      .where(
        and(
          eq(schema.cmsAssets.orgId, orgId),
          eq(schema.cmsAssets.name, name),
          eq(schema.cmsAssets.sizeBytes, sizeBytes),
        ),
      )
      .orderBy(desc(schema.cmsAssets.uploaded))
      .limit(1);
    return rows[0] ?? null;
  }

  private async upsertAssetMetadataOnly(asset: CmsAssetExport): Promise<AssetDto> {
    const ctx = getCurrentContext();
    const actor = ctx.actor!;
    const key = `cms/${actor.orgId}/${randomKeySegment()}.${assetExtensionFromName(asset.name)}`;
    const [row] = await ctx.db
      .insert(schema.cmsAssets)
      .values({
        orgId: actor.orgId,
        name: asset.name,
        mime: asset.mime,
        sizeBytes: asset.sizeBytes,
        storageProvider: this.storage.provider,
        storageKey: key,
        publicUrl: this.storage.publicUrlFor(key),
        altText: asset.altText ?? null,
        metadata: asset.metadata,
        uploaded: false,
        createdByType: actor.type === 'user' ? 'user' : 'agent',
        createdById: actor.id,
      })
      .returning();
    return toAssetDto(row!);
  }

  async publishById(id: string): Promise<EntryDto> {
    const existing = await this.loadEntryRow(id);
    return this.transition({ id, ifVersion: existing.version }, 'published');
  }

  private async transition(
    input: {
      id: string;
      ifVersion: number;
      scheduledAt?: Date;
      publishedAt?: Date;
      reason?: string;
    },
    status: EntryStatus,
  ): Promise<EntryDto> {
    const ctx = getCurrentContext();
    const actor = ctx.actor!;
    const existing = await this.loadEntryRow(input.id);
    if (existing.version !== input.ifVersion) {
      throw new CmsConflictError(existing.version, input.ifVersion);
    }
    const collection = await this.getCollectionById(existing.collectionId);

    const tag = actor.type === 'user' ? 'user' : 'agent';
    const updates: Record<string, unknown> = {
      status,
      version: existing.version + 1,
      updatedAt: new Date(),
      updatedByType: tag,
      updatedById: actor.id,
    };
    if (status === 'published') {
      updates.publishedAt = input.publishedAt ?? new Date();
      updates.scheduledAt = null;
      updates.archivedAt = null;
    } else if (status === 'scheduled') {
      updates.scheduledAt = input.scheduledAt;
      updates.archivedAt = null;
    } else if (status === 'draft') {
      updates.publishedAt = null;
      updates.scheduledAt = null;
      updates.archivedAt = null;
    } else if (status === 'archived') {
      updates.scheduledAt = null;
      updates.archivedAt = new Date();
      updates.dismissReason = input.reason ?? null;
    }

    const [updated] = await ctx.db
      .update(schema.cmsEntries)
      .set(updates)
      .where(eq(schema.cmsEntries.id, input.id))
      .returning();
    await this.snapshotVersion(updated!, actor.id, tag);

    if (status === 'published') {
      await this.webhooks.emit({
        type: 'cms.entry.published',
        payload: makePublishedPayload(updated!, collection, existing.status),
      });
    } else if (status === 'draft') {
      await this.webhooks.emit({
        type: 'cms.entry.unpublished',
        payload: makePayload(updated!, collection.slug),
      });
    } else if (status === 'scheduled') {
      await this.webhooks.emit({
        type: 'cms.entry.scheduled',
        payload: makePayload(updated!, collection.slug),
      });
    } else if (status === 'archived') {
      await this.webhooks.emit({
        type: 'cms.entry.archived',
        payload: makePayload(updated!, collection.slug),
      });
    }
    return toEntryDto(updated!, collection.slug, collection.fields);
  }

  private async loadEntryRow(id: string): Promise<typeof schema.cmsEntries.$inferSelect> {
    const ctx = getCurrentContext();
    const rows = await ctx.db
      .select()
      .from(schema.cmsEntries)
      .where(eq(schema.cmsEntries.id, id))
      .limit(1);
    if (!rows[0]) throw new NotFoundException(`cms_not_found: entry ${id}`);
    return rows[0];
  }

  private async getCollectionById(id: string): Promise<CollectionDto> {
    const ctx = getCurrentContext();
    const rows = await ctx.db
      .select()
      .from(schema.cmsCollections)
      .where(eq(schema.cmsCollections.id, id))
      .limit(1);
    if (!rows[0]) throw new NotFoundException(`cms_not_found: collection ${id}`);
    return toCollectionDto(rows[0]);
  }

  private async defaultLocaleCode(orgId: string): Promise<string> {
    const ctx = getCurrentContext();
    const rows = await ctx.db
      .select()
      .from(schema.cmsLocales)
      .where(and(eq(schema.cmsLocales.orgId, orgId), eq(schema.cmsLocales.isDefault, true)))
      .limit(1);
    if (rows[0]) return rows[0].code;
    const any = await ctx.db
      .select()
      .from(schema.cmsLocales)
      .where(eq(schema.cmsLocales.orgId, orgId))
      .orderBy(asc(schema.cmsLocales.position))
      .limit(1);
    return any[0]?.code ?? 'en';
  }

  private async snapshotVersion(
    entry: typeof schema.cmsEntries.$inferSelect,
    actorId: string,
    actorTag: 'user' | 'agent',
  ): Promise<void> {
    const ctx = getCurrentContext();
    await ctx.db.insert(schema.cmsEntryVersions).values({
      orgId: entry.orgId,
      entryId: entry.id,
      version: entry.version,
      status: entry.status,
      data: entry.data,
      createdByType: actorTag,
      createdById: actorId,
    });
  }

  private async rewriteReferences(
    entryId: string,
    orgId: string,
    fields: FieldDef[],
    data: Record<string, unknown>,
  ): Promise<void> {
    const ctx = getCurrentContext();
    await ctx.db
      .delete(schema.cmsReferences)
      .where(eq(schema.cmsReferences.fromEntryId, entryId));
    const refs = [...extractReferences(fields, data)];
    if (refs.length === 0) return;
    const referencedIds = [...new Set(refs.map((r) => r.toEntryId))];
    const existing = await ctx.db
      .select({ id: schema.cmsEntries.id })
      .from(schema.cmsEntries)
      .where(
        and(eq(schema.cmsEntries.orgId, orgId), inArray(schema.cmsEntries.id, referencedIds)),
      );
    const known = new Set(existing.map((r) => r.id));
    const trackable = refs.filter((r) => known.has(r.toEntryId));
    if (trackable.length === 0) return;
    await ctx.db.insert(schema.cmsReferences).values(
      trackable.map((r) => ({
        orgId,
        fromEntryId: entryId,
        toEntryId: r.toEntryId,
        fieldName: r.fieldName,
        position: r.position,
      })),
    );
  }

  private async rewriteAssetReferences(
    entryId: string,
    orgId: string,
    fields: FieldDef[],
    data: Record<string, unknown>,
  ): Promise<void> {
    const ctx = getCurrentContext();
    await ctx.db
      .delete(schema.cmsAssetReferences)
      .where(eq(schema.cmsAssetReferences.fromEntryId, entryId));
    const refs = [...extractAssetReferences(fields, data)];
    if (refs.length === 0) return;

    const referencedIds = [...new Set(refs.map((r) => r.assetId))];
    const existing = await ctx.db
      .select({ id: schema.cmsAssets.id })
      .from(schema.cmsAssets)
      .where(
        and(eq(schema.cmsAssets.orgId, orgId), inArray(schema.cmsAssets.id, referencedIds)),
      );
    const known = new Set(existing.map((r) => r.id));
    const trackable = refs.filter((r) => known.has(r.assetId));
    if (trackable.length === 0) return;

    await ctx.db.insert(schema.cmsAssetReferences).values(
      trackable.map((r) => ({
        orgId,
        fromEntryId: entryId,
        assetId: r.assetId,
        fieldName: r.fieldName,
        kind: r.kind,
        position: r.position,
      })),
    );
  }

  private async assertReferencesInOrg(
    orgId: string,
    fields: FieldDef[],
    data: Record<string, unknown>,
    previous: Record<string, unknown> | null,
    opts: ReferenceCheckOptions,
  ): Promise<void> {
    const keyOf = (r: IdReference) => `${r.target}:${r.id}`;
    const kept = new Set(previous ? listIdReferences(fields, previous).map(keyOf) : []);
    const introduced = listIdReferences(fields, data).filter(
      (r) =>
        !kept.has(keyOf(r)) &&
        !(r.target === 'asset' && r.inline) &&
        (r.target === 'asset' || opts.checkEntryReferences !== false),
    );
    const missing = await this.findMissingReferences(orgId, introduced);
    const bad = introduced.find((r) =>
      (r.target === 'asset' ? missing.assets : missing.entries).has(r.id),
    );
    if (!bad) return;
    const message = `field "${bad.fieldName}" points at ${bad.target} ${bad.id}, which does not exist in this organization`;
    throw new CmsInvalidError(message, {
      code: 'cms_invalid_reference',
      fieldErrors: [{ field: bad.fieldName, message }],
    });
  }

  private async findMissingReferences(
    orgId: string,
    refs: readonly IdReference[],
  ): Promise<{ assets: Set<string>; entries: Set<string> }> {
    const ctx = getCurrentContext();
    const assetIds = [...new Set(refs.filter((r) => r.target === 'asset').map((r) => r.id))];
    const entryIds = [...new Set(refs.filter((r) => r.target === 'entry').map((r) => r.id))];
    const assetRows =
      assetIds.length === 0
        ? []
        : await ctx.db
            .select({ id: schema.cmsAssets.id })
            .from(schema.cmsAssets)
            .where(and(eq(schema.cmsAssets.orgId, orgId), inArray(schema.cmsAssets.id, assetIds)));
    const entryRows =
      entryIds.length === 0
        ? []
        : await ctx.db
            .select({ id: schema.cmsEntries.id })
            .from(schema.cmsEntries)
            .where(and(eq(schema.cmsEntries.orgId, orgId), inArray(schema.cmsEntries.id, entryIds)));
    const foundAssets = new Set(assetRows.map((r) => r.id));
    const foundEntries = new Set(entryRows.map((r) => r.id));
    return {
      assets: new Set(assetIds.filter((id) => !foundAssets.has(id))),
      entries: new Set(entryIds.filter((id) => !foundEntries.has(id))),
    };
  }

  private async assertAssetsExist(
    orgId: string,
    fields: FieldDef[],
    data: Record<string, unknown>,
  ): Promise<void> {
    const ids = [
      ...new Set(
        [...extractAssetReferences(fields, data)]
          .filter((r) => r.kind === 'inline')
          .map((r) => r.assetId),
      ),
    ];
    if (ids.length === 0) return;
    const ctx = getCurrentContext();
    const rows = await ctx.db
      .select({ id: schema.cmsAssets.id })
      .from(schema.cmsAssets)
      .where(
        and(
          eq(schema.cmsAssets.orgId, orgId),
          eq(schema.cmsAssets.uploaded, true),
          inArray(schema.cmsAssets.id, ids),
        ),
      );
    const found = new Set(rows.map((r) => r.id));
    const missing = ids.filter((id) => !found.has(id));
    if (missing.length > 0) {
      throw new CmsInvalidError(
        `unknown or unconfirmed inline asset(s): ${missing.join(', ')}`,
      );
    }
  }

  private async computeEmbedding(searchText: string): Promise<number[] | null> {
    if (!searchText.trim()) return null;
    try {
      const provider = this.embeddings.get();
      const [vec] = await provider.embed([searchText.slice(0, 8_000)]);
      return vec ?? null;
    } catch {
      return null;
    }
  }
}

function toCollectionDto(row: typeof schema.cmsCollections.$inferSelect): CollectionDto {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    description: row.description,
    fields: row.fields as FieldDef[],
    localized: row.localized,
    settings: row.settings,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toEntryDto(
  row: typeof schema.cmsEntries.$inferSelect,
  collectionSlug: string,
  fields: FieldDef[],
): EntryDto {
  return {
    id: row.id,
    collectionId: row.collectionId,
    collectionSlug,
    slug: row.slug,
    locale: row.locale,
    translationGroupId: row.translationGroupId,
    status: row.status as EntryStatus,
    data: projectData(fields, row.data),
    version: row.version,
    scheduledAt: row.scheduledAt?.toISOString() ?? null,
    publishedAt: row.publishedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function summarizeEntryDto(dto: EntryDto, fields: FieldDef[]): EntrySummaryDto {
  const derived = deriveEntryTitle(fields, dto.data);
  const summary = summarizeEntryData(fields, dto.data, {
    leadChars: SUMMARY_LEAD_CHARS,
    verbatim: new Set<string>(),
  });
  return {
    id: dto.id,
    collectionId: dto.collectionId,
    collectionSlug: dto.collectionSlug,
    slug: dto.slug,
    locale: dto.locale,
    translationGroupId: dto.translationGroupId,
    status: dto.status,
    title: derived.title,
    titleFieldName: derived.fieldName,
    data: summary.data,
    fieldSummary: summary.fieldSummary,
    truncated: summary.truncated,
    version: dto.version,
    scheduledAt: dto.scheduledAt,
    publishedAt: dto.publishedAt,
    createdAt: dto.createdAt,
    updatedAt: dto.updatedAt,
  };
}

function toEntrySummaryDto(
  row: typeof schema.cmsEntries.$inferSelect,
  collectionSlug: string,
  fields: FieldDef[],
  opts: { leadChars: number; verbatim: ReadonlySet<string> },
): EntrySummaryDto {
  const data = row.data ?? {};
  const derived = deriveEntryTitle(fields, data);
  const summary = summarizeEntryData(fields, data, opts);
  return {
    id: row.id,
    collectionId: row.collectionId,
    collectionSlug,
    slug: row.slug,
    locale: row.locale,
    translationGroupId: row.translationGroupId,
    status: row.status as EntryStatus,
    title: derived.title,
    titleFieldName: derived.fieldName,
    data: summary.data,
    fieldSummary: summary.fieldSummary,
    truncated: summary.truncated,
    version: row.version,
    scheduledAt: row.scheduledAt?.toISOString() ?? null,
    publishedAt: row.publishedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toVersionDto(row: typeof schema.cmsEntryVersions.$inferSelect): VersionDto {
  return {
    id: row.id,
    entryId: row.entryId,
    version: row.version,
    status: row.status as EntryStatus,
    data: row.data,
    createdAt: row.createdAt.toISOString(),
  };
}

function toVersionSummaryDto(
  row: typeof schema.cmsEntryVersions.$inferSelect,
  leadChars: number,
): VersionSummaryDto {
  const summary = summarizeValues(row.data ?? {}, leadChars);
  return {
    id: row.id,
    entryId: row.entryId,
    version: row.version,
    status: row.status as EntryStatus,
    data: summary.data,
    fieldSummary: summary.fieldSummary,
    truncated: summary.truncated,
    createdAt: row.createdAt.toISOString(),
  };
}

export function assetKindOf(mime: string): AssetKind {
  const top = mime.toLowerCase().split('/')[0];
  if (top === 'image' || top === 'video' || top === 'audio') return top;
  return 'document';
}

export function pickAssetThumbnail(
  mime: string,
  publicUrl: string,
  variants: readonly { width: number; publicUrl: string }[],
): string | null {
  if (assetKindOf(mime) !== 'image') return null;
  const sorted = [...variants].sort((a, b) => a.width - b.width);
  return (sorted.find((v) => v.width >= 320) ?? sorted[sorted.length - 1])?.publicUrl ?? publicUrl;
}

function assetKindFilter(kind: AssetKind): SQL {
  if (kind === 'document') {
    return sql`split_part(lower(${schema.cmsAssets.mime}), '/', 1) not in ('image', 'video', 'audio')`;
  }
  return ilike(schema.cmsAssets.mime, `${kind}/%`);
}

function toAssetDirectoryRow(
  row: typeof schema.cmsAssets.$inferSelect,
  usageCount: number,
): AssetDirectoryRow {
  return {
    id: row.id,
    name: row.name,
    mime: row.mime,
    kind: assetKindOf(row.mime),
    sizeBytes: row.sizeBytes,
    width: row.width,
    height: row.height,
    altText: row.altText,
    publicUrl: row.publicUrl,
    thumbnailUrl: pickAssetThumbnail(row.mime, row.publicUrl, row.variants),
    usageCount,
    createdAt: row.createdAt.toISOString(),
  };
}

function toAssetDto(row: typeof schema.cmsAssets.$inferSelect): AssetDto {
  return {
    id: row.id,
    name: row.name,
    mime: row.mime,
    sizeBytes: row.sizeBytes,
    width: row.width,
    height: row.height,
    variants: row.variants,
    storageProvider: row.storageProvider,
    storageKey: row.storageKey,
    publicUrl: row.publicUrl,
    altText: row.altText,
    metadata: row.metadata,
    uploaded: row.uploaded,
    createdAt: row.createdAt.toISOString(),
  };
}

function toLocaleDto(row: typeof schema.cmsLocales.$inferSelect): LocaleDto {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    isDefault: row.isDefault,
    position: row.position,
  };
}

function isValidSlug(slug: string): boolean {
  return /^[a-z0-9][a-z0-9-]{0,63}$/.test(slug);
}

function parsePublishedAt(value: string | undefined): Date {
  if (value === undefined) return new Date();
  const at = new Date(value);
  if (Number.isNaN(at.getTime())) {
    throw new CmsInvalidError('publishedAt must be ISO 8601');
  }
  return at;
}

function remapEntryData(
  fields: FieldDef[],
  data: Record<string, unknown>,
  idMap: IdMap,
): Record<string, unknown> {
  const out: Record<string, unknown> = { ...data };
  const remap = (id: unknown): unknown =>
    typeof id === 'string' && idMap[id] ? idMap[id] : id;
  const remapId = (id: string): string => idMap[id] ?? id;
  for (const field of fields) {
    const value = out[field.name];
    if (value === undefined || value === null) continue;
    if ((field.type === 'rich_text' || field.type === 'markdown') && typeof value === 'string') {
      out[field.name] = remapInlineAssetUris(value, remapId);
      continue;
    }
    if (field.type === 'blocks' && Array.isArray(value)) {
      const blockTypes = field.options?.blockTypes ?? [];
      out[field.name] = (value as unknown[]).map((raw) => {
        const block = asBlock(raw);
        const bt = block ? blockTypes.find((t) => t.name === block.type) : null;
        if (!block || !bt) return raw;
        return { ...(raw as Record<string, unknown>), props: remapEntryData(bt.fields, block.props, idMap) };
      });
      continue;
    }
    if (field.type !== 'asset' && field.type !== 'reference') {
      const isIdArray =
        field.type === 'array' &&
        (field.options?.items?.type === 'asset' || field.options?.items?.type === 'reference');
      if (!isIdArray) continue;
    }
    if ((field.type === 'asset' || field.type === 'reference') && typeof value === 'string') {
      out[field.name] = remap(value);
    } else if (field.type === 'array' && Array.isArray(value)) {
      out[field.name] = value.map((v) => remap(v));
    }
  }
  return out;
}

function entryDirectoryFilters(input: {
  collectionId?: string;
  status?: EntryStatus;
  locale?: string;
}): SQL[] {
  const filters: SQL[] = [];
  if (input.collectionId) filters.push(eq(schema.cmsEntries.collectionId, input.collectionId));
  if (input.status) filters.push(eq(schema.cmsEntries.status, input.status));
  if (input.locale) filters.push(eq(schema.cmsEntries.locale, input.locale));
  return filters;
}

function clampLimit(value: number | undefined, fallback: number, max: number): number {
  if (value === undefined || value <= 0) return fallback;
  return Math.min(value, max);
}

function parseScheduledAt(value: string): Date {
  const at = new Date(value);
  if (Number.isNaN(at.getTime())) {
    throw new CmsInvalidError('scheduledAt must be ISO 8601');
  }
  if (at.getTime() <= Date.now()) {
    throw new CmsInvalidError('scheduledAt must be in the future');
  }
  return at;
}

function wantsReferences(include?: string[]): boolean {
  return !!include && (include.includes('references') || include.includes('*'));
}

function validateFieldsShape(fields: FieldDef[], allowBlocks = true): void {
  const seen = new Set<string>();
  for (const f of fields) {
    if (!f.name || !/^[a-z][a-z0-9_]{0,63}$/.test(f.name)) {
      throw new CmsInvalidError(
        `field name ${JSON.stringify(f.name)} must be lowercase letters, digits, underscores`,
      );
    }
    if (seen.has(f.name)) throw new CmsInvalidError(`duplicate field: ${f.name}`);
    seen.add(f.name);
    if (!FIELD_TYPES.includes(f.type)) {
      throw new CmsInvalidError(`unknown field type: ${f.type}`);
    }
    if (f.type === 'array' && !f.options?.items) {
      throw new CmsInvalidError(`array field ${f.name}: options.items is required`);
    }
    if (f.inlineRefs && !canCarryInlineRefs(f)) {
      throw new CmsInvalidError(
        `field ${f.name}: inlineRefs is only supported on text, rich_text, markdown, or an array of those`,
      );
    }
    if ((f.type === 'select' || f.type === 'multi_select') && !f.options?.choices?.length) {
      throw new CmsInvalidError(`${f.type} field ${f.name}: options.choices is required`);
    }
    if (f.type === 'blocks') {
      if (!allowBlocks) {
        throw new CmsInvalidError(
          `blocks field ${f.name}: blocks cannot be nested inside a block type`,
        );
      }
      const blockTypes = f.options?.blockTypes;
      if (!blockTypes?.length) {
        throw new CmsInvalidError(`blocks field ${f.name}: options.blockTypes is required`);
      }
      const seenBlockType = new Set<string>();
      for (const bt of blockTypes) {
        if (!bt.name || !/^[a-z][a-z0-9_]{0,63}$/.test(bt.name)) {
          throw new CmsInvalidError(
            `blocks field ${f.name}: block type name ${JSON.stringify(bt.name)} must be lowercase letters, digits, underscores`,
          );
        }
        if (seenBlockType.has(bt.name)) {
          throw new CmsInvalidError(`blocks field ${f.name}: duplicate block type: ${bt.name}`);
        }
        seenBlockType.add(bt.name);
        if (!Array.isArray(bt.fields) || bt.fields.length === 0) {
          throw new CmsInvalidError(
            `blocks field ${f.name}: block type ${bt.name} must define at least one field`,
          );
        }
        validateFieldsShape(bt.fields, false);
      }
    }
  }
}

function readPreviewUrlTemplate(settings: Record<string, unknown>): string | undefined {
  const v = (settings as { previewUrl?: unknown }).previewUrl;
  return typeof v === 'string' && v.trim() !== '' ? v : undefined;
}

function readSearchableFieldsOverride(settings: Record<string, unknown>): string[] | undefined {
  const v = (settings as { searchableFields?: unknown }).searchableFields;
  if (!Array.isArray(v)) return undefined;
  return v.filter((x): x is string => typeof x === 'string');
}

function makePayload(
  row: typeof schema.cmsEntries.$inferSelect,
  collectionSlug: string,
): Record<string, unknown> {
  return {
    entryId: row.id,
    collectionSlug,
    slug: row.slug,
    locale: row.locale,
    translationGroupId: row.translationGroupId,
    status: row.status,
    version: row.version,
  };
}

export function makePublishedPayload(
  row: typeof schema.cmsEntries.$inferSelect,
  collection: { slug: string; settings: Record<string, unknown> },
  previousStatus: string | null,
): Record<string, unknown> {
  return {
    ...makePayload(row, collection.slug),
    previousStatus,
    title: entryTitle(row.data, row.slug),
    url: renderLiveUrl(readLiveUrlTemplate(collection.settings, row.locale), {
      slug: row.slug,
      locale: row.locale,
      collectionSlug: collection.slug,
    }),
  };
}

const UPLOAD_BYTES_MAX = 100 * 1024;

function decodeAssetBody(base64Body: string): Buffer {
  let body: Buffer;
  try {
    body = Buffer.from(base64Body, 'base64');
  } catch {
    throw new CmsInvalidError('base64Body is not valid base64');
  }
  if (body.length === 0) {
    throw new CmsInvalidError('base64Body decoded to 0 bytes');
  }
  if (body.length > UPLOAD_BYTES_MAX) {
    throw new CmsInvalidError(
      'base64Body decoded size exceeds 100KB; compress further (WebP/JPEG, smaller dimensions), use cms_upload_asset_from_url with a public HTTPS URL, or use the cms_request_asset_upload presigned flow',
      { code: 'cms_asset_too_large' },
    );
  }
  if (body.toString('base64').replace(/=+$/, '') !== base64Body.replace(/=+$/, '')) {
    throw new CmsInvalidError('base64Body contains invalid characters');
  }
  return body;
}

function readStringField(data: unknown, field: string): string | null {
  if (!data || typeof data !== 'object') return null;
  const value = (data as Record<string, unknown>)[field];
  return typeof value === 'string' && value.length > 0 ? value : null;
}

export function countWordsInBody(data: unknown): number | null {
  const body = readStringField(data, 'body');
  if (body == null) return null;
  const matches = body.match(/\S+/g);
  return matches ? matches.length : 0;
}

const TITLE_FIELD_CANDIDATES = ['title', 'name', 'headline', 'subject'];

export function deriveEntryTitle(
  fields: FieldDef[],
  data: Record<string, unknown>,
): { title: string | null; fieldName: string | null } {
  for (const name of TITLE_FIELD_CANDIDATES) {
    if (!fields.some((f) => f.name === name)) continue;
    const value = readStringField(data, name);
    if (value) return { title: value, fieldName: name };
  }
  const firstShortText = fields.find((f) => f.type === 'text' && f.required);
  if (firstShortText) {
    const value = readStringField(data, firstShortText.name);
    if (value) return { title: value, fieldName: firstShortText.name };
  }
  return { title: null, fieldName: null };
}

function assertCmsAssetType(name: string, rawMime: string): { mime: string; ext: string } {
  const check = checkCmsAssetType(name, rawMime);
  if (check.ok) return { mime: check.mime, ext: check.ext };
  if (check.reason === 'extension_mismatch') {
    throw new CmsInvalidError(
      `file extension ".${check.ext}" does not match mime "${check.mime}"`,
      { code: 'cms_asset_type_not_allowed' },
    );
  }
  throw new CmsInvalidError(
    `mime "${check.mime}" is not allowed; accepted types are ${CMS_ASSET_TYPES_SUMMARY}`,
    { code: 'cms_asset_type_not_allowed' },
  );
}

const FETCH_BYTES_MAX = 50 * 1024 * 1024;

async function readBodyWithCap(
  res: { body: ReadableStream<Uint8Array> | null; arrayBuffer: () => Promise<ArrayBuffer> },
  cap: number,
): Promise<Buffer> {
  if (!res.body) {
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length > cap) {
      throw new CmsInvalidError(`fetched body exceeds ${cap} bytes`);
    }
    return buf;
  }
  const reader = res.body.getReader();
  const chunks: Buffer[] = [];
  let total = 0;
  while (true) {
    const { value, done } = await reader.read().catch((err: unknown) => {
      if (findResponseTooLarge(err)) throw new CmsInvalidError(`fetched body exceeds ${cap} bytes`);
      throw err;
    });
    if (done) break;
    if (!value) continue;
    total += value.byteLength;
    if (total > cap) {
      await reader.cancel().catch(() => {});
      throw new CmsInvalidError(`fetched body exceeds ${cap} bytes`);
    }
    chunks.push(Buffer.from(value));
  }
  return Buffer.concat(chunks, total);
}

const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/gif': 'gif',
  'image/webp': 'webp',
  'image/avif': 'avif',
  'application/pdf': 'pdf',
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'audio/mpeg': 'mp3',
  'audio/ogg': 'ogg',
};

function deriveNameFromUrl(url: URL, mime: string): string {
  const last = url.pathname.split('/').filter(Boolean).pop();
  if (last && last.includes('.')) {
    const decoded = decodeURIComponent(last).slice(0, 200);
    if (checkCmsAssetType(decoded, mime).ok) return decoded;
  }
  const ext = MIME_TO_EXT[mime] ?? mime.split('/')[1] ?? 'bin';
  return `asset.${ext.replace(/[^a-z0-9]/gi, '').slice(0, 16) || 'bin'}`;
}
