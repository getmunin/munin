import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ForbiddenException } from '@nestjs/common';
import {
  isOriginAllowedForCookieAuth,
  isRealtimePath,
  parseClientMessage,
  readBearerSubprotocol,
  widgetGateReason,
} from './realtime.gateway.ts';

describe('readBearerSubprotocol', () => {
  it('returns null for undefined', () => {
    expect(readBearerSubprotocol(undefined)).toBeNull();
  });

  it('returns null when only one value is offered', () => {
    expect(readBearerSubprotocol('bearer')).toBeNull();
  });

  it('returns null when bearer marker is absent', () => {
    expect(readBearerSubprotocol('json, foo')).toBeNull();
  });

  it('parses the standard browser form', () => {
    expect(readBearerSubprotocol('bearer, mn_admin_abc')).toBe('mn_admin_abc');
  });

  it('is case-insensitive on the marker', () => {
    expect(readBearerSubprotocol('Bearer, mn_admin_abc')).toBe('mn_admin_abc');
  });

  it('honors the first bearer + token pair when more follow', () => {
    expect(readBearerSubprotocol('bearer, first, bearer, second')).toBe('first');
  });

  it('handles trailing commas and whitespace', () => {
    expect(readBearerSubprotocol('  bearer ,  mn_eu_xyz  , ')).toBe('mn_eu_xyz');
  });
});

describe('isOriginAllowedForCookieAuth', () => {
  const original = process.env.MUNIN_CORS_ORIGINS;

  beforeEach(() => {
    delete process.env.MUNIN_CORS_ORIGINS;
  });
  afterEach(() => {
    if (original === undefined) delete process.env.MUNIN_CORS_ORIGINS;
    else process.env.MUNIN_CORS_ORIGINS = original;
  });

  it('rejects when Origin header is missing', () => {
    expect(isOriginAllowedForCookieAuth(undefined)).toBe(false);
  });

  it('accepts default dev origins when MUNIN_CORS_ORIGINS is unset', () => {
    expect(isOriginAllowedForCookieAuth('http://localhost:3000')).toBe(true);
  });

  it('rejects non-allowlisted origins', () => {
    process.env.MUNIN_CORS_ORIGINS = 'https://app.example.com';
    expect(isOriginAllowedForCookieAuth('https://evil.example')).toBe(false);
  });

  it('accepts explicit allowlist matches', () => {
    process.env.MUNIN_CORS_ORIGINS = 'https://app.example.com,https://www.example.com';
    expect(isOriginAllowedForCookieAuth('https://app.example.com')).toBe(true);
  });

  it('rejects everything when MUNIN_CORS_ORIGINS is * (wildcard never grants cookie origins)', () => {
    process.env.MUNIN_CORS_ORIGINS = '*';
    expect(isOriginAllowedForCookieAuth('https://anywhere.example')).toBe(false);
    expect(isOriginAllowedForCookieAuth('http://localhost:3000')).toBe(false);
  });
});

describe('widgetGateReason', () => {
  it('passes through the code-shaped message a widget gate throws', () => {
    expect(widgetGateReason(new ForbiddenException('identity_verification_failed'))).toBe(
      'identity_verification_failed',
    );
    expect(widgetGateReason(new ForbiddenException('identity_partial'))).toBe('identity_partial');
    expect(widgetGateReason(new Error('widget_channel_inactive'))).toBe(
      'widget_channel_inactive',
    );
  });

  it('never leaks prose or header-breaking characters', () => {
    expect(widgetGateReason(new Error('channel cch_1 is inactive'))).toBe('widget_gate_failed');
    expect(widgetGateReason(new Error('bad\r\nX-Injected: 1'))).toBe('widget_gate_failed');
    expect(widgetGateReason('Identity_Partial')).toBe('widget_gate_failed');
    expect(widgetGateReason(undefined)).toBe('widget_gate_failed');
  });
});

describe('parseClientMessage', () => {
  const frame = (value: unknown) => Buffer.from(typeof value === 'string' ? value : JSON.stringify(value));

  it('accepts the messages clients send', () => {
    expect(parseClientMessage(frame({ type: 'ping' }))).toEqual({ type: 'ping' });
    expect(parseClientMessage(frame({ type: 'subscribe', channel: 'conversation', id: 'cnv_1' }))).toEqual({
      type: 'subscribe',
      channel: 'conversation',
      id: 'cnv_1',
    });
    expect(
      parseClientMessage(
        frame({ type: 'read', channel: 'widget', channelId: 'cch_1', sessionId: 's1', messageIds: ['msg_1'] }),
      )?.messageIds,
    ).toEqual(['msg_1']);
  });

  it('accepts a fragmented frame', () => {
    expect(parseClientMessage([Buffer.from('{"type":'), Buffer.from('"ping"}')])).toEqual({ type: 'ping' });
  });

  it('returns null for anything that is not a well-formed client message', () => {
    for (const raw of ['null', '42', '"ping"', '[]', 'true', '{', '']) {
      expect(parseClientMessage(frame(raw))).toBeNull();
    }
    expect(parseClientMessage(frame({}))).toBeNull();
    expect(parseClientMessage(frame({ type: 'shout' }))).toBeNull();
    expect(parseClientMessage(frame({ type: 'subscribe', channel: 'everything' }))).toBeNull();
    expect(parseClientMessage(frame({ type: 'subscribe', channel: 'conversation', id: { a: 1 } }))).toBeNull();
    expect(parseClientMessage(frame({ type: 'subscribe', channel: 'conversation', id: 'x'.repeat(201) }))).toBeNull();
    expect(parseClientMessage(frame({ type: 'typing', channel: 'conversation', id: 'cnv_1', isTyping: 'yes' }))).toBeNull();
    expect(parseClientMessage(frame({ type: 'read', channel: 'widget', messageIds: 'msg_1' }))).toBeNull();
    expect(parseClientMessage(frame({ type: 'read', channel: 'widget', messageIds: [1, 2] }))).toBeNull();
  });
});

describe('isRealtimePath', () => {
  it('matches the realtime path with or without a query', () => {
    expect(isRealtimePath('/v1/realtime')).toBe(true);
    expect(isRealtimePath('/v1/realtime/')).toBe(true);
    expect(isRealtimePath('/v1/realtime?orgId=org_1')).toBe(true);
  });

  it('does not match other paths', () => {
    expect(isRealtimePath(undefined)).toBe(false);
    expect(isRealtimePath('/')).toBe(false);
    expect(isRealtimePath('/v1/realtimeextra')).toBe(false);
    expect(isRealtimePath('/v1/realtime/other')).toBe(false);
    expect(isRealtimePath('/mcp')).toBe(false);
  });
});
