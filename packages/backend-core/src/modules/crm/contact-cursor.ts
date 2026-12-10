export interface ContactTimelineCursor {
  at: string;
  key: string;
}

const KEY_PATTERN = /^[a-z_]+:[^|]{1,256}$/;

export function encodeTimelineCursor(cursor: ContactTimelineCursor): string {
  return Buffer.from(`${cursor.at}|${cursor.key}`, 'utf8').toString('base64url');
}

export function decodeTimelineCursor(raw: string): ContactTimelineCursor | null {
  const decoded = Buffer.from(raw, 'base64url').toString('utf8');
  const bar = decoded.indexOf('|');
  if (bar <= 0) return null;
  const at = decoded.slice(0, bar);
  const key = decoded.slice(bar + 1);
  const time = new Date(at);
  if (Number.isNaN(time.valueOf()) || time.toISOString() !== at) return null;
  if (!KEY_PATTERN.test(key)) return null;
  return { at, key };
}
