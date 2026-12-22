import { describe, expect, it } from 'vitest';
import {
  renderVerificationButtons,
  verificationsOf,
  withVerificationLinks,
} from './verification-link.ts';

const button = {
  type: 'verification' as const,
  source: { connectionId: 'cnc_1', vendor: 'custom-mcp', label: 'Acme Cases' },
  method: 'vipps',
  url: 'https://cases.example.com/verify/abc?a=1&b="><script>',
  expiresAt: null,
};

describe('verification links on text channels', () => {
  it('adds the link under the reply, and nothing when there is none', () => {
    expect(withVerificationLinks('Hei.', verificationsOf({ components: [button] }), 'nb')).toBe(
      `Hei.\n\nBekreft med Vipps:\n${button.url}`,
    );
    expect(withVerificationLinks('Hei.', verificationsOf({ kind: 'reply' }), 'nb')).toBe('Hei.');
    expect(verificationsOf(null)).toEqual([]);
  });

  it('escapes the link in the email button', () => {
    const html = renderVerificationButtons([button], 'en');
    expect(html).not.toContain('<script>');
    expect(html).toContain('&amp;b=&quot;');
  });
});
