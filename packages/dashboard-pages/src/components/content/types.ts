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
}

export interface KbDocumentDetail extends KbDocumentRow {
  body: string;
}
