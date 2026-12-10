import { desc, sql, type AnyColumn, type SQL } from 'drizzle-orm';

export interface KeysetCursor {
  at: string;
  id: string;
}

export interface KeysetPage<T> {
  items: T[];
  nextCursor: string | null;
}

const ID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;

export function encodeKeysetCursor(at: Date | string, id: string): string {
  const iso = typeof at === 'string' ? new Date(at).toISOString() : at.toISOString();
  return Buffer.from(`${iso}|${id}`, 'utf8').toString('base64url');
}

export function decodeKeysetCursor(raw: string): KeysetCursor | null {
  if (!/^[A-Za-z0-9_-]+$/.test(raw)) return null;
  const decoded = Buffer.from(raw, 'base64url').toString('utf8');
  const sep = decoded.lastIndexOf('|');
  if (sep <= 0) return null;
  const iso = decoded.slice(0, sep);
  const id = decoded.slice(sep + 1);
  const at = new Date(iso);
  if (Number.isNaN(at.getTime()) || at.toISOString() !== iso) return null;
  if (!ID_PATTERN.test(id)) return null;
  return { at: iso, id };
}

type KeysetTime = AnyColumn | SQL;

export function keysetOrder(timeColumn: KeysetTime, idColumn: AnyColumn): SQL[] {
  return [desc(sql`date_trunc('milliseconds', ${timeColumn})`), desc(idColumn)];
}

export function keysetBefore(
  timeColumn: KeysetTime,
  idColumn: AnyColumn,
  cursor: KeysetCursor,
): SQL {
  return sql`(date_trunc('milliseconds', ${timeColumn}), ${idColumn}) < (${cursor.at}::timestamptz, ${cursor.id}::text)`;
}

export function toKeysetPage<T>(
  rows: T[],
  limit: number,
  key: (row: T) => { at: Date | string; id: string },
): KeysetPage<T> {
  if (rows.length <= limit) return { items: rows, nextCursor: null };
  const items = rows.slice(0, limit);
  const last = key(items[items.length - 1]!);
  return { items, nextCursor: encodeKeysetCursor(last.at, last.id) };
}

export interface TextKeysetCursor {
  text: string;
  id: string;
}

export function encodeTextCursor(text: string, id: string): string {
  return Buffer.from(`${id}|${text}`, 'utf8').toString('base64url');
}

export function decodeTextCursor(raw: string): TextKeysetCursor | null {
  if (!/^[A-Za-z0-9_-]+$/.test(raw)) return null;
  const decoded = Buffer.from(raw, 'base64url').toString('utf8');
  const sep = decoded.indexOf('|');
  if (sep <= 0) return null;
  const id = decoded.slice(0, sep);
  if (!ID_PATTERN.test(id)) return null;
  return { id, text: decoded.slice(sep + 1) };
}
