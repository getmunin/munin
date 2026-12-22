import { describe, it, expect } from 'vitest';
import { buildWidgetCss } from './styles.ts';
import { PAPER } from './color.ts';

interface Rule {
  selector: string;
  body: string;
}

function rulesOf(text: string): Rule[] {
  const out: Rule[] = [];
  let cursor = 0;
  while (cursor < text.length) {
    const open = text.indexOf('{', cursor);
    if (open === -1) break;
    let depth = 1;
    let close = open + 1;
    while (close < text.length && depth > 0) {
      const ch = text[close];
      if (ch === '{') depth += 1;
      if (ch === '}') depth -= 1;
      close += 1;
    }
    const selector = text.slice(cursor, open).replace(/\s+/g, ' ').trim();
    const body = text.slice(open + 1, close - 1);
    if (selector.startsWith('@media') || selector.startsWith('@supports')) out.push(...rulesOf(body));
    else if (!selector.startsWith('@')) out.push({ selector, body });
    cursor = close;
  }
  return out;
}

function selectorParts(selector: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let current = '';
  for (const ch of selector) {
    if (ch === '(') depth += 1;
    if (ch === ')') depth -= 1;
    if (ch === ',' && depth === 0) {
      parts.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  if (current.trim() !== '') parts.push(current.trim());
  return parts;
}

function tokensOf(body: string): Map<string, string> {
  const tokens = new Map<string, string>();
  for (const match of body.matchAll(/(--munin-[a-z0-9-]+):\s*([^;]+);/g)) {
    const [, name, value] = match;
    if (name && value) tokens.set(name, value.trim());
  }
  return tokens;
}

type Rgb = [number, number, number];

function parseColor(value: string, under: Rgb): Rgb {
  const hex = /^#([0-9a-f]{6})$/i.exec(value);
  if (hex?.[1]) {
    const raw = hex[1];
    return [0, 2, 4].map((i) => parseInt(raw.slice(i, i + 2), 16)) as Rgb;
  }
  const rgba = /^rgba\((\d+),\s*(\d+),\s*(\d+),\s*([\d.]+)\)$/.exec(value);
  if (rgba) {
    const alpha = Number(rgba[4]);
    return [1, 2, 3].map((i, at) => Number(rgba[i]) * alpha + (under[at] ?? 0) * (1 - alpha)) as Rgb;
  }
  throw new Error(`unparseable colour ${value}`);
}

function luminance(rgb: Rgb): number {
  const [r, g, b] = rgb.map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  }) as Rgb;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function ratio(a: Rgb, b: Rgb): number {
  const [hi, lo] = luminance(a) > luminance(b) ? [luminance(a), luminance(b)] : [luminance(b), luminance(a)];
  return (hi + 0.05) / (lo + 0.05);
}

const css = buildWidgetCss('bundled').replace(/\/\*[\s\S]*?\*\//g, '');
const rules = rulesOf(css);

const light = tokensOf(rules.find((r) => r.selector === ':host')?.body ?? '');
const dark = new Map([
  ...light,
  ...tokensOf(rules.find((r) => r.selector === ":host([data-scheme='dark'])")?.body ?? ''),
]);

const SCHEMES: [string, Map<string, string>][] = [
  ['light', light],
  ['dark', dark],
];

function token(scheme: Map<string, string>, name: string): string {
  const value = scheme.get(name);
  if (!value) throw new Error(`missing token ${name}`);
  return value;
}

function contrast(scheme: Map<string, string>, fg: string, bg: string): number {
  const surface = parseColor(token(scheme, bg), [0, 0, 0]);
  return ratio(parseColor(token(scheme, fg), surface), surface);
}

function selectorsUsing(pattern: RegExp): string[] {
  return rules.filter((r) => pattern.test(r.body)).flatMap((r) => selectorParts(r.selector));
}

const TEXT_PAIRS: [string, string][] = [
  ['--munin-ink', '--munin-paper'],
  ['--munin-ink', '--munin-paper-deep'],
  ['--munin-ink', '--munin-paper-deeper'],
  ['--munin-ink', '--munin-agent-tint'],
  ['--munin-ink', '--munin-verdigris-tint'],
  ['--munin-paper', '--munin-ink'],
  ['--munin-ink-soft', '--munin-paper'],
  ['--munin-ink-soft', '--munin-paper-deep'],
  ['--munin-ink-soft', '--munin-paper-deeper'],
  ['--munin-ink-mute', '--munin-paper'],
  ['--munin-ink-mute', '--munin-paper-deep'],
  ['--munin-ink-mute', '--munin-paper-deeper'],
  ['--munin-verdigris', '--munin-paper'],
  ['--munin-success', '--munin-paper'],
  ['--munin-success', '--munin-paper-deep'],
  ['--munin-success', '--munin-success-tint'],
  ['--munin-warn-fg', '--munin-warn-bg'],
  ['--munin-danger', '--munin-paper'],
  ['--munin-danger', '--munin-paper-deep'],
  ['--munin-chrome-fg', '--munin-chrome'],
  ['--munin-chrome-success', '--munin-chrome'],
  ['--munin-chrome-warn', '--munin-chrome'],
  ['--munin-chrome-danger', '--munin-chrome'],
  ['--munin-chrome-fg', '--munin-chrome-end'],
  ['--munin-chrome-fg', '--munin-chrome-end-hover'],
];

const BOUNDARY_PAIRS: [string, string][] = [
  ['--munin-field-border', '--munin-paper'],
  ['--munin-field-border', '--munin-paper-deep'],
  ['--munin-theme', '--munin-paper'],
];

describe('widget stylesheet: Threll type rules', () => {
  it('sets no text below 13px except the unread count on the launcher', () => {
    const small = rules
      .filter((r) => [...r.body.matchAll(/font-size:\s*([\d.]+)px/g)].some((m) => Number(m[1]) < 13))
      .flatMap((r) => selectorParts(r.selector));
    expect(small).toEqual(['.launcher-badge']);
  });

  it('never uppercases a label, only the first letter of the conversation status', () => {
    expect(selectorsUsing(/text-transform:\s*uppercase/)).toEqual(['.tag::first-letter']);
  });

  it('never tracks text out with positive letter-spacing', () => {
    expect(selectorsUsing(/letter-spacing:\s*(?!-)[\d.]/)).toEqual([]);
  });

  it('keeps mono for figures and code, never for labels', () => {
    expect(selectorsUsing(/var\(--munin-mono\)/).sort()).toEqual(
      [
        '.att-chip-badge',
        '.bubble code',
        '.bubble pre',
        '.launcher-badge',
        '.pcard-price',
        '.section-meta',
        '.voice-banner-timer',
        '.voice-call-status .voice-call-timer',
      ].sort(),
    );
  });

  it('ships no serif stack', () => {
    expect(css.replace(/sans-serif/g, '')).not.toMatch(/serif/);
    expect(css).not.toMatch(/--munin-serif/);
  });
});

describe('widget stylesheet: colour budget', () => {
  it('spends the theme colour only on focus, the send actions, the unread badge and the nudge', () => {
    expect(selectorsUsing(/var\(--munin-theme/).sort()).toEqual(
      [
        ':host',
        ":host([data-scheme='dark'])",
        ":host([data-scheme='auto'])",
        ':where(button, a, input, textarea):focus-visible',
        '.launcher-badge',
        '.nudge-message',
        '.nudge-form:focus-within',
        '.nudge-send',
        '.nudge-send:hover',
        '.card-form input:focus',
        '.composer textarea:focus',
        '.send.active',
        '.send.active:hover:not(:disabled)',
        '.verify:focus-visible',
      'a.pcard:focus-visible',
      ].sort(),
    );
  });

  it('gives no bubble or card a stroke', () => {
    for (const selector of ['.bubble', '.msg.mine .bubble', '.msg.human .bubble', '.card', '.pcard', '.empty', '.cta']) {
      const body = rules.find((r) => r.selector === selector)?.body ?? '';
      expect(body, selector).not.toBe('');
      expect(body, selector).not.toMatch(/border(-color|-width|-style)?:/);
    }
  });

  it('paints the visitor bubble ink, the AI bubble the agent tint and the teammate bubble verdigris', () => {
    const bodyOf = (selector: string) => rules.find((r) => r.selector === selector)?.body ?? '';
    expect(bodyOf('.msg.mine .bubble')).toMatch(/background:\s*var\(--munin-ink\)/);
    expect(bodyOf('.msg.mine .bubble')).toMatch(/color:\s*var\(--munin-paper\)/);
    expect(bodyOf('.bubble')).toMatch(/background:\s*var\(--munin-agent-tint\)/);
    expect(bodyOf('.msg.human .bubble')).toMatch(/background:\s*var\(--munin-verdigris-tint\)/);
  });

  it('keeps the chrome palette out of the scheme-flipped tokens', () => {
    const overrides = tokensOf(rules.find((r) => r.selector === ":host([data-scheme='dark'])")?.body ?? '');
    expect([...overrides.keys()].filter((name) => name.startsWith('--munin-chrome'))).toEqual([]);
  });

  it('applies the same dark tokens to an explicit dark scheme and to auto under a dark OS', () => {
    const explicit = rules.find((r) => r.selector === ":host([data-scheme='dark'])")?.body ?? '';
    const auto = rules.find((r) => r.selector === ":host([data-scheme='auto'])")?.body ?? '';
    expect([...tokensOf(auto)]).toEqual([...tokensOf(explicit)]);
  });
});

describe('widget stylesheet: WCAG 2.1 AA contrast', () => {
  for (const [name, scheme] of SCHEMES) {
    it(`clears 4.5:1 for every text and surface pair in the ${name} scheme`, () => {
      for (const [fg, bg] of TEXT_PAIRS) {
        expect(contrast(scheme, fg, bg), `${fg} on ${bg}`).toBeGreaterThanOrEqual(4.5);
      }
    });

    it(`clears 3:1 for the field border and the default focus ring in the ${name} scheme`, () => {
      for (const [fg, bg] of BOUNDARY_PAIRS) {
        expect(contrast(scheme, fg, bg), `${fg} on ${bg}`).toBeGreaterThanOrEqual(3);
      }
    });
  }

  it('keeps the price chip readable whichever scheme the card sits in', () => {
    const body = rules.find((r) => r.selector === '.pcard-price')?.body ?? '';
    expect(body).toMatch(new RegExp(`background:\\s*${PAPER}`));
    expect(body).not.toMatch(/color:\s*var\(/);
  });

  it('blends a product photo into the card in light and only dims it in dark', () => {
    const shot = rules.find((r) => r.selector === '.pcard-shot')?.body ?? '';
    expect(shot).toMatch(/mix-blend-mode:\s*var\(--munin-shot-blend\)/);
    expect(shot).toMatch(/filter:\s*var\(--munin-shot-filter\)/);
    expect(light.get('--munin-shot-blend')).toBe('multiply');
    const dark = tokensOf(rules.find((r) => r.selector === ":host([data-scheme='dark'])")?.body ?? '');
    expect(dark.get('--munin-shot-blend')).toBe('normal');
    expect(dark.get('--munin-shot-filter')).toBe('brightness(0.9)');
  });

  it('rings the price chip so it stays a chip on a white product photo', () => {
    const body = rules.find((r) => r.selector === '.pcard-price')?.body ?? '';
    expect(body).toMatch(/box-shadow:\s*0 0 0 1px/);
  });

  it('never dims the send arrow below text contrast while the composer is empty', () => {
    const disabled = rules.find((r) => r.selector === '.send:disabled')?.body ?? '';
    expect(disabled).not.toMatch(/opacity/);
    expect(rules.find((r) => r.selector === '.send')?.body ?? '').toMatch(/color:\s*var\(--munin-ink-mute\)/);
    expect(rules.find((r) => r.selector === '.send')?.body ?? '').toMatch(/background:\s*var\(--munin-paper-deep\)/);
  });

  it('draws a rule under the chrome only where the chrome and the page share a colour', () => {
    expect(light.get('--munin-head-rule')).toBe('transparent');
    expect(dark.get('--munin-head-rule')).toMatch(/^rgba\(/);
    expect(rules.find((r) => r.selector === '.panel-head')?.body ?? '').toMatch(/var\(--munin-head-rule\)/);
  });
});

describe('widget stylesheet: brand colors at the extremes', () => {
  it('rings the filled send controls so a theme color close to the panel still reads as a button', () => {
    for (const selector of ['.send.active', '.nudge-send']) {
      const body = rules.find((r) => r.selector === selector)?.body ?? '';
      expect(body).toMatch(/box-shadow:\s*inset 0 0 0 1\.5px var\(--munin-fill-ring\)/);
    }
    expect(light.get('--munin-fill-ring')).toBe('var(--munin-fill-ring-light, transparent)');
  });
});

describe('widget stylesheet: focus and touch', () => {
  it('draws a solid two-pixel focus ring on every interactive element', () => {
    const body = rules.find((r) => r.selector === ':where(button, a, input, textarea):focus-visible')?.body ?? '';
    expect(body).toMatch(/outline:\s*2px solid var\(--munin-theme-edge\)/);
    expect(body).toMatch(/outline-offset:\s*2px/);
  });

  it('swaps the ring to the surface foreground on dark chrome so it stays visible', () => {
    const bodyOf = (selector: string) => rules.find((r) => r.selector === selector)?.body ?? '';
    expect(bodyOf('.panel-head :focus-visible')).toMatch(/outline-color:\s*var\(--munin-header-fg\)/);
    expect(bodyOf('.voice-call :focus-visible')).toMatch(/outline-color:\s*var\(--munin-chrome-fg\)/);
    expect(bodyOf('.voice-banner:focus-visible')).toMatch(/outline-color:\s*var\(--munin-chrome-fg\)/);
  });

  it('grows icon buttons to 44px on touch screens', () => {
    const coarse = /@media \(hover: none\) and \(pointer: coarse\) \{([\s\S]*?)\n\}/.exec(css)?.[1] ?? '';
    expect(coarse).toMatch(/\.icon-btn,\s*\.back-btn \{[^}]*width:\s*44px;[^}]*height:\s*44px/);
    expect(coarse).toMatch(/\.nudge-close,\s*\.lightbox-close \{[^}]*width:\s*44px;[^}]*height:\s*44px/);
  });

  it('draws the header close icon at full strength so it holds 3:1 on any header color', () => {
    const body = rules.find((r) => r.selector === '.icon-btn')?.body ?? '';
    expect(body).toMatch(/color:\s*var\(--munin-header-fg\);/);
  });

  it('gives the attachment remove button a 24px target', () => {
    const body = rules.find((r) => r.selector === '.att-chip-drop')?.body ?? '';
    expect(body).toMatch(/width:\s*24px;[^}]*height:\s*24px/);
  });

  it('docks the panel to the full window height when the window is too short to float it', () => {
    const short = /@media \(min-width: 601px\) and \(max-height: 480px\) \{([\s\S]*?)\n\}/.exec(css)?.[1] ?? '';
    expect(short).toMatch(/\.panel \{[^}]*top:\s*0;[^}]*bottom:\s*0;[^}]*max-height:\s*none/);
  });

  it('turns the entrance animation off under reduced motion', () => {
    const reduced = /@media \(prefers-reduced-motion: reduce\) \{([\s\S]*?)\n\}/.exec(css)?.[1] ?? '';
    expect(reduced).toMatch(/\.screen,\s*\.msg,\s*\.system,\s*\.card,[^}]*\{[^}]*animation:\s*none/);
  });

  it('squares every corner by default and rounds them only under data-corners=rounded', () => {
    const radii = [...light].filter(([name]) => name.startsWith('--munin-r-'));
    expect(radii.length).toBeGreaterThan(0);
    for (const [name, value] of radii) expect(value, name).toBe('0');
    const rounded = tokensOf(rules.find((r) => r.selector === ".root[data-corners='rounded']")?.body ?? '');
    expect([...rounded.keys()].sort()).toEqual(radii.map(([name]) => name).sort());
    expect(rounded.get('--munin-r-bubble')).toBe('18px');
    expect(rounded.get('--munin-r-panel')).toBe('22px');
  });
});
