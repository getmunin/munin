export const CONTAINS_QUERY_MIN = 2;
export const CONTAINS_QUERY_MAX = 200;

export function likePattern(query: string): string {
  return `%${query.replace(/[\\%_]/g, (ch) => `\\${ch}`)}%`;
}

export function snippetAround(text: string, query: string, radius = 90): string | null {
  const flat = text.replace(/\s+/g, ' ').trim();
  if (!flat) return null;
  const at = flat.toLocaleLowerCase().indexOf(query.trim().toLocaleLowerCase());
  if (at < 0) return null;
  const start = Math.max(0, at - radius);
  const end = Math.min(flat.length, at + query.trim().length + radius);
  let slice = flat.slice(start, end);
  if (start > 0) slice = slice.replace(/^\S*\s/, '');
  if (end < flat.length) slice = slice.replace(/\s\S*$/, '');
  return `${start > 0 ? '… ' : ''}${slice.trim()}${end < flat.length ? ' …' : ''}`;
}
