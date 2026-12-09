export type EntryStatusLike = 'draft' | 'published' | 'scheduled' | 'archived';

export interface GroupableEntry {
  id: string;
  translationGroupId: string;
  locale: string;
  status: EntryStatusLike;
  updatedAt: string;
}

export interface StatusNote {
  status: EntryStatusLike;
  locales: string[];
}

export interface EntryGroup<T extends GroupableEntry> {
  id: string;
  primary: T;
  variants: T[];
  updatedAt: string;
  notes: StatusNote[];
  mixed: boolean;
}

const STATUS_ORDER: EntryStatusLike[] = ['draft', 'scheduled', 'archived', 'published'];

export function localeRank(localeOrder: readonly string[]): (code: string) => number {
  const index = new Map(localeOrder.map((code, i) => [code, i]));
  return (code) => index.get(code) ?? localeOrder.length;
}

export function groupEntries<T extends GroupableEntry>(
  rows: readonly T[],
  localeOrder: readonly string[],
): EntryGroup<T>[] {
  const rank = localeRank(localeOrder);
  const buckets = new Map<string, T[]>();
  for (const row of rows) {
    const bucket = buckets.get(row.translationGroupId);
    if (bucket) bucket.push(row);
    else buckets.set(row.translationGroupId, [row]);
  }
  return [...buckets].map(([id, members]) => {
    const variants = [...members].sort(
      (a, b) => rank(a.locale) - rank(b.locale) || a.locale.localeCompare(b.locale),
    );
    const statuses = new Set(variants.map((v) => v.status));
    const mixed = statuses.size > 1;
    const notes = STATUS_ORDER.filter((status) => status !== 'published' && statuses.has(status)).map((status) => ({
        status,
        locales: mixed ? variants.filter((v) => v.status === status).map((v) => v.locale) : [],
      }));
    const updatedAt = variants.reduce(
      (latest, v) => (v.updatedAt > latest ? v.updatedAt : latest),
      variants[0]!.updatedAt,
    );
    return { id, primary: variants[0]!, variants, updatedAt, notes, mixed };
  });
}
