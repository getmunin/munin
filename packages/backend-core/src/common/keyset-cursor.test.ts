import { describe, expect, it } from 'vitest';
import {
  decodeKeysetCursor,
  decodeTextCursor,
  encodeKeysetCursor,
  encodeTextCursor,
  toKeysetPage,
} from './keyset-cursor.ts';

describe('keyset cursor', () => {
  it('round-trips a timestamp and id', () => {
    const raw = encodeKeysetCursor(new Date('2026-03-01T10:20:30.456Z'), 'kbd_abc123');
    expect(decodeKeysetCursor(raw)).toEqual({ at: '2026-03-01T10:20:30.456Z', id: 'kbd_abc123' });
  });

  it('normalises a string timestamp to ISO with milliseconds', () => {
    const raw = encodeKeysetCursor('2026-03-01T10:20:30Z', 'x');
    expect(decodeKeysetCursor(raw)?.at).toBe('2026-03-01T10:20:30.000Z');
  });

  it.each([
    ['empty', ''],
    ['not base64url', 'a+b/c='],
    ['no separator', Buffer.from('2026-03-01T10:20:30.456Z').toString('base64url')],
    ['bad date', Buffer.from('yesterday|abc').toString('base64url')],
    ['non-canonical date', Buffer.from('2026-03-01|abc').toString('base64url')],
    ['empty id', Buffer.from('2026-03-01T10:20:30.456Z|').toString('base64url')],
    ['sql in id', Buffer.from("2026-03-01T10:20:30.456Z|a'; drop").toString('base64url')],
  ])('rejects a cursor that is %s', (_label, raw) => {
    expect(decodeKeysetCursor(raw)).toBeNull();
  });
});

describe('toKeysetPage', () => {
  const rows = [
    { id: 'a', at: '2026-03-03T00:00:00.000Z' },
    { id: 'b', at: '2026-03-02T00:00:00.000Z' },
    { id: 'c', at: '2026-03-01T00:00:00.000Z' },
  ];

  it('returns no cursor when the extra row is absent', () => {
    expect(toKeysetPage(rows, 3, (r) => r)).toEqual({ items: rows, nextCursor: null });
  });

  it('trims the probe row and points the cursor at the last kept row', () => {
    const page = toKeysetPage(rows, 2, (r) => r);
    expect(page.items.map((r) => r.id)).toEqual(['a', 'b']);
    expect(decodeKeysetCursor(page.nextCursor!)).toEqual({ at: rows[1]!.at, id: 'b' });
  });
});

describe('text cursor', () => {
  it('round-trips a sort label that contains the separator and non-ascii letters', () => {
    const raw = encodeTextCursor('åse | nordmann', 'cct_abc');
    expect(decodeTextCursor(raw)).toEqual({ id: 'cct_abc', text: 'åse | nordmann' });
  });

  it('keeps an empty label for rows without one', () => {
    expect(decodeTextCursor(encodeTextCursor('', 'cct_abc'))).toEqual({ id: 'cct_abc', text: '' });
  });

  it.each([
    ['empty', ''],
    ['not base64url', 'a+b/c='],
    ['no separator', Buffer.from('cct_abc').toString('base64url')],
    ['sql in id', Buffer.from("a'; drop|ola").toString('base64url')],
  ])('rejects a cursor that is %s', (_label, raw) => {
    expect(decodeTextCursor(raw)).toBeNull();
  });
});
