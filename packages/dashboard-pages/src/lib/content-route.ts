export const CONTENT_VIEWS = ['kb', 'cms', 'media'] as const;
export type ContentView = (typeof CONTENT_VIEWS)[number];

export const CONTENT_BASE = '/dashboard/content';

export interface ContentRoute {
  view: ContentView;
  id: string | null;
}

function isView(value: string | undefined): value is ContentView {
  return value !== undefined && (CONTENT_VIEWS as readonly string[]).includes(value);
}

export function parseContentRoute(pathname: string): ContentRoute {
  const rest = pathname.startsWith(CONTENT_BASE) ? pathname.slice(CONTENT_BASE.length) : '';
  const [view, id] = rest.split('/').filter(Boolean);
  if (!isView(view)) return { view: 'kb', id: null };
  return { view, id: id ? decodeURIComponent(id) : null };
}

export function contentPath(view: ContentView, id?: string | null): string {
  return id ? `${CONTENT_BASE}/${view}/${encodeURIComponent(id)}` : `${CONTENT_BASE}/${view}`;
}

export function mergeSearch(search: string, updates: Record<string, string | null>): string {
  const params = new URLSearchParams(search);
  for (const [key, value] of Object.entries(updates)) {
    if (value === null || value === '') params.delete(key);
    else params.set(key, value);
  }
  const next = params.toString();
  return next ? `?${next}` : '';
}

export function stripLeadingHeading(body: string, title: string): string {
  const match = /^\s*#\s+(.+?)\s*#*\s*(?:\r?\n|$)/.exec(body);
  if (!match) return body;
  const normalise = (value: string) => value.trim().toLocaleLowerCase();
  if (normalise(match[1]!) !== normalise(title)) return body;
  return body.slice(match[0].length).replace(/^\s*\n/, '');
}

export function sourceHost(url: string | null): string | null {
  if (!url) return null;
  try {
    return new URL(url).host.replace(/^www\./, '');
  } catch {
    return null;
  }
}
