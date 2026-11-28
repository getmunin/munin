import { afterEach, describe, it, expect, vi } from 'vitest';
import type { Db } from '@getmunin/db';
import { ThrellClientService, threllErrorDetail } from './threll-client.service.ts';

describe('threllErrorDetail', () => {
  it('reads a string message', () => {
    expect(threllErrorDetail({ message: 'worker has no outbound number' })).toBe(
      'worker has no outbound number',
    );
  });

  it('joins a validation message array', () => {
    expect(threllErrorDetail({ message: ['phoneNumber must be E.164', 'workerId is required'] })).toBe(
      'phoneNumber must be E.164; workerId is required',
    );
  });

  it('falls back to an error string when message is absent', () => {
    expect(threllErrorDetail({ error: 'Bad Request' })).toBe('Bad Request');
  });

  it('reads a nested error object message', () => {
    expect(threllErrorDetail({ error: { code: 'no_outbound', message: 'No outbound number' } })).toBe(
      'No outbound number',
    );
  });

  it('collects messages from an errors list of objects', () => {
    expect(threllErrorDetail({ errors: [{ message: 'a' }, { detail: 'b' }] })).toBe('a; b');
  });

  it('returns undefined for an empty or unrecognised body', () => {
    expect(threllErrorDetail({})).toBeUndefined();
    expect(threllErrorDetail({ message: '   ' })).toBeUndefined();
    expect(threllErrorDetail('not json')).toBeUndefined();
  });
});

function sentBody(init: RequestInit | undefined): Record<string, unknown> {
  const body = init?.body;
  if (typeof body !== 'string') throw new Error('expected a JSON string body');
  return JSON.parse(body) as Record<string, unknown>;
}

describe('ThrellClientService.createWebCall', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('sends the composed prompt as callScript, never as instructions', async () => {
    const fetchMock = vi.fn((_url: unknown, _init?: RequestInit) =>
      Promise.resolve(
        new Response(JSON.stringify({ callId: 'call_1', sessionId: 'sess_1', signalingUrl: 'wss://signal.example/x' }), {
          status: 201,
          headers: { 'content-type': 'application/json' },
        }),
      ),
    );
    vi.stubGlobal('fetch', fetchMock);

    const client = new ThrellClientService({} as Db);
    const result = await client.createWebCall({
      apiKey: 'key',
      accountId: 'acc_1',
      workerId: 'wrk_1',
      callScript: 'You answer the Acme support line.',
      context: 'Caller: hi',
    });

    expect(result.ok).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(String(url)).toMatch(/\/accounts\/acc_1\/web-calls$/);
    const body = sentBody(init);
    expect(body.callScript).toBe('You answer the Acme support line.');
    expect(body).not.toHaveProperty('instructions');
    expect(body.context).toBe('Caller: hi');
  });

  it('leaves callScript out when none is given', async () => {
    const fetchMock = vi.fn((_url: unknown, _init?: RequestInit) =>
      Promise.resolve(new Response(JSON.stringify({ callId: 'call_2' }), { status: 201 })),
    );
    vi.stubGlobal('fetch', fetchMock);

    await new ThrellClientService({} as Db).createWebCall({ apiKey: 'key', accountId: 'acc_1', workerId: 'wrk_1' });

    const body = sentBody(fetchMock.mock.calls[0]![1]);
    expect(body).not.toHaveProperty('callScript');
    expect(body).not.toHaveProperty('instructions');
  });
});
