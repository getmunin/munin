import { describe, expect, it } from 'vitest';
import { decodeTimelineCursor, encodeTimelineCursor } from './contact-cursor.ts';

describe('timeline cursor', () => {
  it('round-trips a timestamp and a key that contains colons', () => {
    const cursor = { at: '2026-03-01T09:00:00.123Z', key: 'product_event:signup:2026-03-01' };
    expect(decodeTimelineCursor(encodeTimelineCursor(cursor))).toEqual(cursor);
  });

  it('rejects anything it did not issue', () => {
    expect(decodeTimelineCursor('not-a-cursor')).toBeNull();
    expect(decodeTimelineCursor(Buffer.from('yesterday|activity:x').toString('base64url'))).toBeNull();
    expect(
      decodeTimelineCursor(Buffer.from('2026-03-01T09:00:00.000Z|no colon').toString('base64url')),
    ).toBeNull();
    expect(decodeTimelineCursor(Buffer.from('2026-03-01T09:00:00.000Z|').toString('base64url'))).toBeNull();
  });
});
