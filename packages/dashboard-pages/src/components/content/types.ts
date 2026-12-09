import type { AssetKind } from '../../lib/asset-kind';
import type { CmsFieldDef, CmsRefExpanded } from '../dashboard/queue-panes/types';


export type KbAudience = 'admin' | 'self_service';

export interface KbSpaceSummary {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  documentCount: number;
}

export interface KbDocumentRow {
  id: string;
  spaceId: string;
  slug: string | null;
  title: string;
  sourceUrl: string | null;
  audiences: KbAudience[];
  version: number;
  tags: string[];
  isSystem: boolean;
  createdAt: string;
  updatedAt: string;
  excerpt?: string | null;
}

export interface ContentEditor {
  type: 'agent' | 'user';
  name: string | null;
}

export interface KbDocumentDetail extends KbDocumentRow {
  body: string;
  updatedBy?: ContentEditor;
}

export interface KbDocumentVersion {
  version: number;
  title: string;
  body: string;
  createdAt: string;
}

export interface CmsEntryVersion {
  version: number;
  status: string;
  data: Record<string, unknown>;
  createdAt: string;
}

export const CMS_STATUSES = ['draft', 'published', 'scheduled', 'archived'] as const;
export type CmsStatus = (typeof CMS_STATUSES)[number];

export interface CmsCollectionSummary {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  localized: boolean;
  total: number;
  counts: Record<CmsStatus, number>;
}

export interface CmsLocaleSummary {
  id: string;
  code: string;
  name: string;
  isDefault: boolean;
  position: number;
  entryCount: number;
}

export interface CmsOverview {
  collections: CmsCollectionSummary[];
  locales: CmsLocaleSummary[];
}

export interface CmsEntryRow {
  id: string;
  collectionId: string;
  collectionSlug: string;
  collectionName: string;
  slug: string;
  locale: string;
  translationGroupId: string;
  status: CmsStatus;
  title: string;
  version: number;
  scheduledAt: string | null;
  publishedAt: string | null;
  updatedAt: string;
  excerpt?: string | null;
}

export interface CmsEntryTranslation {
  id: string;
  locale: string;
  slug: string;
  status: CmsStatus;
  updatedAt: string;
  title: string;
  isDefaultLocale: boolean;
}

export interface CmsEntryDetail {
  titleFieldName?: string | null;
  updatedBy?: ContentEditor;
  id: string;
  collectionId: string;
  collectionSlug: string;
  collectionName: string;
  slug: string;
  locale: string;
  translationGroupId: string;
  status: CmsStatus;
  data: Record<string, unknown>;
  refs?: Record<string, CmsRefExpanded>;
  fields: CmsFieldDef[];
  title: string;
  liveUrl: string | null;
  version: number;
  scheduledAt: string | null;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
  translations: CmsEntryTranslation[];
}

export interface AssetRow {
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

export interface AssetUsage {
  entryId: string;
  title: string;
  collectionName: string;
  locale: string;
  status: CmsStatus;
  fieldName: string;
}

export interface AssetDetail extends AssetRow {
  variants: { width: number; height: number; publicUrl: string; sizeBytes: number }[];
  usedIn: AssetUsage[];
}
