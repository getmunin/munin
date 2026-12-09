export const AGENT_RUNTIME_SPACE_SLUG = 'agent-runtime';
export const WEBSITE_IMPORT_SPACE_SLUG = 'website-import';
export const CURATION_INBOX_SPACE_SLUG = 'kb-curation-inbox';
export const COMPANY_PROFILE_DOC_SLUG = 'company-profile';

export const HIDDEN_SPACE_SLUGS: ReadonlySet<string> = new Set([
  AGENT_RUNTIME_SPACE_SLUG,
  CURATION_INBOX_SPACE_SLUG,
]);

export type SpaceKind = 'knowledge' | 'imported' | 'agent';

export function classifySpace(slug: string): SpaceKind {
  if (slug === AGENT_RUNTIME_SPACE_SLUG) return 'agent';
  if (slug === WEBSITE_IMPORT_SPACE_SLUG) return 'imported';
  return 'knowledge';
}

export function isAgentConfigDoc(
  spaceSlug: string | undefined,
  docSlug: string | null,
  isSystem: boolean,
): boolean {
  if (isSystem) return true;
  if (spaceSlug === AGENT_RUNTIME_SPACE_SLUG) return true;
  return spaceSlug === WEBSITE_IMPORT_SPACE_SLUG && docSlug === COMPANY_PROFILE_DOC_SLUG;
}
