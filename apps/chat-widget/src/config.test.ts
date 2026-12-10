import { describe, it, expect, beforeEach, vi } from 'vitest';
import { parseConfig } from './config.ts';

function makeScript(attrs: Record<string, string>): HTMLElement {
  const el = document.createElement('script');
  for (const [k, v] of Object.entries(attrs)) {
    el.setAttribute(k, v);
  }
  document.body.appendChild(el);
  return el;
}

describe('parseConfig', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  it('parses a minimal valid config and applies defaults', () => {
    const el = makeScript({
      'data-munin-host': 'https://munin.example.com/',
      'data-widget-key': 'mn_widget_abc',
      'data-channel-id': 'cnv_001',
    });
    const result = parseConfig(el);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.config).toMatchObject({
      host: 'https://munin.example.com',
      widgetKey: 'mn_widget_abc',
      channelId: 'cnv_001',
      themeColor: '#0059DE',
      position: 'bottom-right',
      greeting: null,
      title: null,
      eyebrow: null,
      locale: null,
      size: 'standard',
      fonts: 'bundled',
      corners: 'rounded',
      colorScheme: 'auto',
      showHistory: true,
      nudge: null,
      nudgeDelayMs: 8000,
    });
    expect(result.config.visitor).toBeUndefined();
    expect(result.config.externalId).toBeUndefined();
    expect(result.config.userHash).toBeUndefined();
    expect(result.warnings).toEqual([]);
  });

  it('reports each missing required attribute', () => {
    const el = makeScript({});
    const result = parseConfig(el);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    const attrs = result.errors.map((e) => e.attr).sort();
    expect(attrs).toEqual(['data-channel-id', 'data-munin-host', 'data-widget-key']);
  });

  it('treats blank required attrs as missing', () => {
    const el = makeScript({
      'data-munin-host': '   ',
      'data-widget-key': '',
      'data-channel-id': 'cnv_001',
    });
    const result = parseConfig(el);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    const attrs = result.errors.map((e) => e.attr).sort();
    expect(attrs).toEqual(['data-munin-host', 'data-widget-key']);
  });

  it('accepts a valid (externalId, userHash) pair', () => {
    const el = makeScript({
      'data-munin-host': 'https://h.example',
      'data-widget-key': 'mn_widget_x',
      'data-channel-id': 'c',
      'data-external-id': 'user_42',
      'data-user-hash': 'a'.repeat(64),
    });
    const result = parseConfig(el);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.config.externalId).toBe('user_42');
    expect(result.config.userHash).toBe('a'.repeat(64));
  });

  it('rejects a partial identity pair (externalId without userHash, and vice versa)', () => {
    const e1 = makeScript({
      'data-munin-host': 'https://h.example',
      'data-widget-key': 'mn_widget_x',
      'data-channel-id': 'c',
      'data-external-id': 'user_42',
    });
    const r1 = parseConfig(e1);
    expect(r1.ok).toBe(false);
    if (r1.ok) return;
    expect(r1.errors.some((e) => e.attr.includes('data-external-id'))).toBe(true);

    document.body.innerHTML = '';
    const e2 = makeScript({
      'data-munin-host': 'https://h.example',
      'data-widget-key': 'mn_widget_x',
      'data-channel-id': 'c',
      'data-user-hash': 'a'.repeat(64),
    });
    const r2 = parseConfig(e2);
    expect(r2.ok).toBe(false);
  });

  it('reads a signed email from data-verified-email', () => {
    const el = makeScript({
      'data-munin-host': 'https://h.example',
      'data-widget-key': 'mn_widget_x',
      'data-channel-id': 'c',
      'data-external-id': 'user_42',
      'data-user-hash': 'a'.repeat(64),
      'data-verified-email': 'ola@example.test',
    });
    const result = parseConfig(el);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.config.verifiedEmail).toBe('ola@example.test');
  });

  it('rejects a signed email without the identity it was signed with', () => {
    const el = makeScript({
      'data-munin-host': 'https://h.example',
      'data-widget-key': 'mn_widget_x',
      'data-channel-id': 'c',
      'data-verified-email': 'ola@example.test',
    });
    const result = parseConfig(el);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors.some((e) => e.attr === 'data-verified-email')).toBe(true);
  });

  it('rejects a userHash that is not 64 hex chars', () => {
    const el = makeScript({
      'data-munin-host': 'https://h.example',
      'data-widget-key': 'mn_widget_x',
      'data-channel-id': 'c',
      'data-external-id': 'user_42',
      'data-user-hash': 'not-hex',
    });
    const result = parseConfig(el);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors.some((e) => e.attr === 'data-user-hash')).toBe(true);
  });

  it('demotes a malformed theme color to a warning and falls back to default', () => {
    const el = makeScript({
      'data-munin-host': 'https://h.example',
      'data-widget-key': 'mn_widget_x',
      'data-channel-id': 'c',
      'data-munin-theme-color': 'periwinkle',
    });
    const result = parseConfig(el);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.config.themeColor).toBe('#0059DE');
    expect(result.warnings.some((w) => w.attr === 'data-munin-theme-color')).toBe(true);
  });

  it('demotes invalid position to default with warning', () => {
    const el = makeScript({
      'data-munin-host': 'https://h.example',
      'data-widget-key': 'mn_widget_x',
      'data-channel-id': 'c',
      'data-munin-position': 'inline',
    });
    const result = parseConfig(el);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.config.position).toBe('bottom-right');
    expect(result.warnings.some((w) => w.attr === 'data-munin-position')).toBe(true);
  });

  it('parses launcher colors and drops malformed ones with a warning', () => {
    const el = makeScript({
      'data-munin-host': 'https://h.example',
      'data-widget-key': 'mn_widget_x',
      'data-channel-id': 'c',
      'data-munin-launcher-color': '#6E2BD9',
      'data-munin-launcher-icon-color': 'white',
    });
    const result = parseConfig(el);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.config.launcherColor).toBe('#6E2BD9');
    expect(result.config.launcherIconColor).toBeUndefined();
    expect(result.warnings.some((w) => w.attr === 'data-munin-launcher-icon-color')).toBe(true);
  });

  it('rejects hex lengths CSS cannot parse, so a color never reaches CSS as an invalid token', () => {
    for (const bad of ['#12345', '#1234567', '#1', '#12']) {
      const el = makeScript({
        'data-munin-host': 'https://h.example',
        'data-widget-key': 'mn_widget_x',
        'data-channel-id': 'c',
        'data-munin-header-color': bad,
        'data-munin-theme-color': bad,
      });
      const result = parseConfig(el);
      expect(result.ok).toBe(true);
      if (!result.ok) return;
      expect(result.config.headerColor).toBeUndefined();
      expect(result.config.themeColor).toBe('#0059DE');
      expect(result.warnings.some((w) => w.attr === 'data-munin-header-color')).toBe(true);
    }
  });

  it('accepts every hex length CSS does accept', () => {
    for (const good of ['#abc', '#abcd', '#aabbcc', '#aabbccdd']) {
      const el = makeScript({
        'data-munin-host': 'https://h.example',
        'data-widget-key': 'mn_widget_x',
        'data-channel-id': 'c',
        'data-munin-header-color': good,
      });
      const result = parseConfig(el);
      expect(result.ok).toBe(true);
      if (!result.ok) return;
      expect(result.config.headerColor).toBe(good);
      expect(result.warnings).toEqual([]);
    }
  });

  it('parses the header color and drops a malformed one with a warning', () => {
    const el = makeScript({
      'data-munin-host': 'https://h.example',
      'data-widget-key': 'mn_widget_x',
      'data-channel-id': 'c',
      'data-munin-header-color': '#123456',
    });
    const result = parseConfig(el);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.config.headerColor).toBe('#123456');

    const bad = makeScript({
      'data-munin-host': 'https://h.example',
      'data-widget-key': 'mn_widget_x',
      'data-channel-id': 'c',
      'data-munin-header-color': 'papayawhip',
    });
    const badResult = parseConfig(bad);
    expect(badResult.ok).toBe(true);
    if (!badResult.ok) return;
    expect(badResult.config.headerColor).toBeUndefined();
    expect(badResult.warnings.some((w) => w.attr === 'data-munin-header-color')).toBe(true);
  });

  it('accepts a valid data-munin-color-scheme and defaults to auto', () => {
    const withScheme = makeScript({
      'data-munin-host': 'https://h.example',
      'data-widget-key': 'mn_widget_x',
      'data-channel-id': 'c',
      'data-munin-color-scheme': 'dark',
    });
    const result = parseConfig(withScheme);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.config.colorScheme).toBe('dark');

    const withoutScheme = makeScript({
      'data-munin-host': 'https://h.example',
      'data-widget-key': 'mn_widget_x',
      'data-channel-id': 'c',
    });
    const defaultResult = parseConfig(withoutScheme);
    expect(defaultResult.ok).toBe(true);
    if (!defaultResult.ok) return;
    expect(defaultResult.config.colorScheme).toBe('auto');
  });

  it('defaults corners to rounded and keeps square as an explicit opt-out', () => {
    const square = makeScript({
      'data-munin-host': 'https://h.example',
      'data-widget-key': 'mn_widget_x',
      'data-channel-id': 'c',
      'data-munin-corners': 'square',
    });
    const result = parseConfig(square);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.config.corners).toBe('square');
    expect(result.warnings.some((w) => w.attr === 'data-munin-corners')).toBe(false);

    const bare = makeScript({
      'data-munin-host': 'https://h.example',
      'data-widget-key': 'mn_widget_x',
      'data-channel-id': 'c',
    });
    const bareResult = parseConfig(bare);
    expect(bareResult.ok).toBe(true);
    if (!bareResult.ok) return;
    expect(bareResult.config.corners).toBe('rounded');
  });

  it('demotes invalid corners to rounded with a warning', () => {
    const el = makeScript({
      'data-munin-host': 'https://h.example',
      'data-widget-key': 'mn_widget_x',
      'data-channel-id': 'c',
      'data-munin-corners': 'pill',
    });
    const result = parseConfig(el);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.config.corners).toBe('rounded');
    expect(result.warnings.some((w) => w.attr === 'data-munin-corners')).toBe(true);
  });

  it('demotes an invalid color scheme to auto with a warning', () => {
    const el = makeScript({
      'data-munin-host': 'https://h.example',
      'data-widget-key': 'mn_widget_x',
      'data-channel-id': 'c',
      'data-munin-color-scheme': 'midnight',
    });
    const result = parseConfig(el);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.config.colorScheme).toBe('auto');
    expect(result.warnings.some((w) => w.attr === 'data-munin-color-scheme')).toBe(true);
  });

  it('accepts fonts=inherit', () => {
    const el = makeScript({
      'data-munin-host': 'https://h.example',
      'data-widget-key': 'mn_widget_x',
      'data-channel-id': 'c',
      'data-munin-fonts': 'inherit',
    });
    const result = parseConfig(el);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.config.fonts).toBe('inherit');
    expect(result.warnings).toEqual([]);
  });

  it('warns on the removed fonts=system and falls back to bundled', () => {
    const el = makeScript({
      'data-munin-host': 'https://h.example',
      'data-widget-key': 'mn_widget_x',
      'data-channel-id': 'c',
      'data-munin-fonts': 'system',
    });
    const result = parseConfig(el);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.config.fonts).toBe('bundled');
    expect(result.warnings.some((w) => w.attr === 'data-munin-fonts')).toBe(true);
  });

  it('parses visitor name + valid email; drops invalid email with warning', () => {
    const el = makeScript({
      'data-munin-host': 'https://h.example',
      'data-widget-key': 'mn_widget_x',
      'data-channel-id': 'c',
      'data-munin-visitor-name': 'Ada Lovelace',
      'data-munin-visitor-email': 'not-an-email',
    });
    const result = parseConfig(el);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.config.visitor?.name).toBe('Ada Lovelace');
    expect(result.config.visitor?.email).toBeUndefined();
    expect(result.warnings.some((w) => w.attr === 'data-munin-visitor-email')).toBe(true);
  });

  it('parses sugar-form metadata: data-munin-meta-<key>="<value>"', () => {
    const el = makeScript({
      'data-munin-host': 'https://h.example',
      'data-widget-key': 'mn_widget_x',
      'data-channel-id': 'c',
      'data-munin-meta-plan': 'pro',
      'data-munin-meta-account-id': 'acc_42',
    });
    const result = parseConfig(el);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.config.visitor?.metadata).toEqual({ plan: 'pro', accountId: 'acc_42' });
  });

  it('parses explicit JSON metadata; explicit wins on key collision', () => {
    const el = makeScript({
      'data-munin-host': 'https://h.example',
      'data-widget-key': 'mn_widget_x',
      'data-channel-id': 'c',
      'data-munin-meta-plan': 'free',
      'data-munin-visitor-meta': JSON.stringify({ plan: 'pro', tier: 5, beta: true }),
    });
    const result = parseConfig(el);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.config.visitor?.metadata).toEqual({ plan: 'pro', tier: 5, beta: true });
  });

  it('drops malformed JSON metadata with a warning, keeps the rest of the config', () => {
    const el = makeScript({
      'data-munin-host': 'https://h.example',
      'data-widget-key': 'mn_widget_x',
      'data-channel-id': 'c',
      'data-munin-visitor-meta': '{not json',
    });
    const result = parseConfig(el);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.config.visitor?.metadata).toBeUndefined();
    expect(result.warnings.some((w) => w.attr === 'data-munin-visitor-meta')).toBe(true);
  });

  it('rejects oversized visitor-meta JSON with a warning', () => {
    const big = JSON.stringify({ pad: 'x'.repeat(5000) });
    const el = makeScript({
      'data-munin-host': 'https://h.example',
      'data-widget-key': 'mn_widget_x',
      'data-channel-id': 'c',
      'data-munin-visitor-meta': big,
    });
    const result = parseConfig(el);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.config.visitor?.metadata).toBeUndefined();
    expect(result.warnings.some((w) => w.attr === 'data-munin-visitor-meta')).toBe(true);
  });

  it('drops non-primitive metadata values with a warning', () => {
    const el = makeScript({
      'data-munin-host': 'https://h.example',
      'data-widget-key': 'mn_widget_x',
      'data-channel-id': 'c',
      'data-munin-visitor-meta': JSON.stringify({ plan: 'pro', tags: ['a', 'b'] }),
    });
    const result = parseConfig(el);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.config.visitor?.metadata).toEqual({ plan: 'pro' });
    expect(result.warnings.some((w) => w.attr === 'data-munin-visitor-meta')).toBe(true);
  });

  it('rejects a non-object JSON metadata payload', () => {
    const el = makeScript({
      'data-munin-host': 'https://h.example',
      'data-widget-key': 'mn_widget_x',
      'data-channel-id': 'c',
      'data-munin-visitor-meta': '"just-a-string"',
    });
    const result = parseConfig(el);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.config.visitor?.metadata).toBeUndefined();
    expect(result.warnings.some((w) => w.attr === 'data-munin-visitor-meta')).toBe(true);
  });

  it('parses a cookie domain that is a suffix of the current host', () => {
    vi.stubGlobal('location', { hostname: 'app.getmunin.com', protocol: 'https:' });
    try {
      const el = makeScript({
        'data-munin-host': 'https://h.example',
        'data-widget-key': 'mn_widget_x',
        'data-channel-id': 'c',
        'data-munin-cookie-domain': '.getmunin.com',
      });
      const result = parseConfig(el);
      expect(result.ok).toBe(true);
      if (!result.ok) return;
      expect(result.config.cookieDomain).toBe('.getmunin.com');
      expect(result.warnings).toEqual([]);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('drops a cookie domain the current host does not fall under', () => {
    vi.stubGlobal('location', { hostname: 'app.example.org', protocol: 'https:' });
    try {
      const el = makeScript({
        'data-munin-host': 'https://h.example',
        'data-widget-key': 'mn_widget_x',
        'data-channel-id': 'c',
        'data-munin-cookie-domain': '.getmunin.com',
      });
      const result = parseConfig(el);
      expect(result.ok).toBe(true);
      if (!result.ok) return;
      expect(result.config.cookieDomain).toBeUndefined();
      expect(result.warnings.some((w) => w.attr === 'data-munin-cookie-domain')).toBe(true);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('drops a malformed cookie domain with a warning', () => {
    const el = makeScript({
      'data-munin-host': 'https://h.example',
      'data-widget-key': 'mn_widget_x',
      'data-channel-id': 'c',
      'data-munin-cookie-domain': 'https://getmunin.com/path',
    });
    const result = parseConfig(el);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.config.cookieDomain).toBeUndefined();
    expect(result.warnings.some((w) => w.attr === 'data-munin-cookie-domain')).toBe(true);
  });

  it('truncates visitor name to 120 chars to match the BE schema', () => {
    const el = makeScript({
      'data-munin-host': 'https://h.example',
      'data-widget-key': 'mn_widget_x',
      'data-channel-id': 'c',
      'data-munin-visitor-name': 'x'.repeat(200),
    });
    const result = parseConfig(el);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.config.visitor?.name).toHaveLength(120);
  });
});

describe('parseConfig nudge', () => {
  const required = {
    'data-munin-host': 'https://munin.example.com',
    'data-widget-key': 'mn_widget_abc',
    'data-channel-id': 'cnv_001',
  };

  beforeEach(() => {
    document.body.innerHTML = '';
  });

  function parse(attrs: Record<string, string>) {
    const result = parseConfig(makeScript({ ...required, ...attrs }));
    if (!result.ok) throw new Error('expected a valid config');
    return result;
  }

  it('leaves the nudge off when the attribute is absent', () => {
    expect(parse({}).config.nudge).toBeNull();
  });

  it('uses the localized default for an empty or boolean-true value', () => {
    expect(parse({ 'data-munin-nudge': '' }).config.nudge).toBe('');
    expect(parse({ 'data-munin-nudge': 'true' }).config.nudge).toBe('');
  });

  it('treats an explicit false as off', () => {
    expect(parse({ 'data-munin-nudge': 'false' }).config.nudge).toBeNull();
  });

  it('keeps custom text, trimmed and capped at 280 chars', () => {
    expect(parse({ 'data-munin-nudge': '  Need a hand?  ' }).config.nudge).toBe('Need a hand?');
    expect(parse({ 'data-munin-nudge': 'x'.repeat(400) }).config.nudge).toHaveLength(280);
  });

  it('accepts a hex nudge color and warns on anything else', () => {
    expect(parse({}).config.nudgeColor).toBeUndefined();
    expect(parse({ 'data-munin-nudge-color': '#FFE8CC' }).config.nudgeColor).toBe('#FFE8CC');
    const bad = parse({ 'data-munin-nudge-color': 'peach' });
    expect(bad.config.nudgeColor).toBeUndefined();
    expect(bad.warnings.map((w) => w.attr)).toContain('data-munin-nudge-color');
  });

  it('reads the delay in seconds and defaults to 8', () => {
    expect(parse({}).config.nudgeDelayMs).toBe(8000);
    expect(parse({ 'data-munin-nudge-delay': '2.5' }).config.nudgeDelayMs).toBe(2500);
    expect(parse({ 'data-munin-nudge-delay': '0' }).config.nudgeDelayMs).toBe(0);
  });

  it('warns and falls back on an out-of-range or non-numeric delay', () => {
    for (const bad of ['-1', 'soon', '', '9999']) {
      const result = parse({ 'data-munin-nudge-delay': bad });
      expect(result.config.nudgeDelayMs).toBe(8000);
      expect(result.warnings.map((w) => w.attr)).toContain('data-munin-nudge-delay');
    }
  });
});
