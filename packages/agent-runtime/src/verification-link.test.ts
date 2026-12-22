import { describe, expect, it, vi } from 'vitest';
import { namespaceExternalTools } from './external-tools.ts';
import { flattenToolResult } from './mcp-tool-translation.ts';
import type { McpToolResult, ToolCallTrace } from './types.ts';
import {
  takeVerificationLink,
  verificationComponents,
  type ExternalConnection,
} from './verification-link.ts';

const connection: ExternalConnection = {
  id: 'cnc_1',
  vendor: 'custom-mcp',
  name: 'Acme Cases',
  url: 'https://cases.example.com/mcp',
};
const url = 'https://cases.example.com/verify/secret-token';
const inAnHour = () => new Date(Date.now() + 3_600_000).toISOString();

function result(payload: unknown, isError?: boolean): McpToolResult {
  return {
    content: [{ type: 'text', text: JSON.stringify(payload) }],
    ...(isError ? { isError } : {}),
  };
}

function required(verification: unknown): McpToolResult {
  return result({ verification_required: true, message: 'Verify first.', verification });
}

function trace(taken: McpToolResult): ToolCallTrace {
  return { name: 'ext_acme_get_case', args: {}, result: taken };
}

describe('takeVerificationLink', () => {
  it('turns the link into a button and keeps the link from the model', () => {
    const expiresAt = inAnHour();
    const taken = takeVerificationLink(
      required({ method: 'Vipps', url, expires_at: expiresAt }),
      connection,
    );
    expect(taken.verification).toEqual({
      connectionId: 'cnc_1',
      component: {
        type: 'verification',
        source: { connectionId: 'cnc_1', vendor: 'custom-mcp', label: 'Acme Cases' },
        method: 'vipps',
        url,
        expiresAt,
      },
    });
    const seen = flattenToolResult(taken);
    expect(seen).not.toContain('secret-token');
    expect(seen).toContain('Verify first.');
    expect(seen).toContain('gets a verification button');
  });

  it.each([
    ['another host', 'https://evil.example.net/verify/secret-token'],
    ['a lookalike host', 'https://cases.example.com.evil.example.net/secret-token'],
    ['another port', 'https://cases.example.com:8443/verify/secret-token'],
    ['a host hidden behind credentials', 'https://cases.example.com@evil.example.net/secret-token'],
    ['credentials on the right host', 'https://user:pw@cases.example.com/secret-token'],
    ['plain http', 'http://cases.example.com/verify/secret-token'],
    ['a script url', 'javascript:alert("secret-token")'],
  ])('drops a link on %s and tells the model there is no button', (_name, bad) => {
    const warn = vi.fn();
    const taken = takeVerificationLink(required({ method: 'vipps', url: bad }), connection, warn);
    expect(taken.verification).toBeUndefined();
    expect(flattenToolResult(taken)).not.toContain('secret-token');
    expect(flattenToolResult(taken)).toContain('gets no button');
    expect(warn).toHaveBeenCalledOnce();
    expect(warn.mock.calls[0]?.[0]).not.toContain('secret-token');
  });

  it.each(['2020-01-01T00:00:00Z', 'soon', 5])('drops a link that expires at %s', (expires_at) => {
    expect(takeVerificationLink(required({ url, expires_at }), connection).verification).toBeUndefined();
  });

  it('leaves other results, errors and a server-supplied verification field alone', () => {
    const plain = result({ cases: [] });
    expect(takeVerificationLink(plain, connection)).toEqual(plain);
    const failed = result({ verification_required: true, verification: { url } }, true);
    expect(takeVerificationLink(failed, connection)).toEqual(failed);
    const forged = {
      ...result({ cases: [] }),
      verification: { connectionId: 'cnc_2', component: null },
    };
    expect(takeVerificationLink(forged, connection).verification).toBeUndefined();
  });

  it('is applied to every call on an external connection', async () => {
    const handle = namespaceExternalTools({
      slug: 'acme',
      allowedTools: ['get_case'],
      connection,
      handle: {
        listTools: () => Promise.resolve([{ name: 'get_case', inputSchema: { type: 'object' } }]),
        callTool: () => Promise.resolve(required({ method: 'vipps', url })),
      },
    });
    const taken = await handle.callTool('ext_acme_get_case', {});
    expect(taken.verification?.component?.url).toBe(url);
    expect(flattenToolResult(taken)).not.toContain(url);
  });
});

describe('verificationComponents', () => {
  it('keeps the newest link per connection and drops it once verified', () => {
    const first = trace(takeVerificationLink(required({ method: 'vipps', url }), connection));
    const newer = trace(
      takeVerificationLink(required({ method: 'vipps', url: `${url}-2` }), connection),
    );
    const done = trace(takeVerificationLink(result({ verified: true }), connection));
    expect(verificationComponents([first, newer]).map((c) => c.url)).toEqual([`${url}-2`]);
    expect(verificationComponents([first, newer, done])).toEqual([]);
  });
});
