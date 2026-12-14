import { describe, it, expect } from 'vitest';
import { clears, contrastFloor, readableOn, themeFill, INK, PAPER } from './color.ts';

describe('readableOn', () => {
  it('returns paper on dark backgrounds', () => {
    expect(readableOn('#0D0D0D')).toBe(PAPER);
    expect(readableOn('#000')).toBe(PAPER);
    expect(readableOn('#6E2BD9')).toBe(PAPER);
  });

  it('returns ink on light backgrounds', () => {
    expect(readableOn('#FFFFFF')).toBe(INK);
    expect(readableOn('#fff')).toBe(INK);
    expect(readableOn('#FFE066')).toBe(INK);
    expect(readableOn('#F5F5F5')).toBe(INK);
  });

  it('ignores an alpha channel', () => {
    expect(readableOn('#FFFFFF80')).toBe(INK);
    expect(readableOn('#000f')).toBe(PAPER);
  });

  it('falls back to paper on an unparseable color', () => {
    expect(readableOn('rebeccapurple')).toBe(PAPER);
    expect(readableOn('#12')).toBe(PAPER);
  });
});

function ratio(a: string, b: string): number {
  const lum = (hex: string) => {
    const raw = hex.replace('#', '');
    const ch = [0, 2, 4].map((i) => {
      const c = parseInt(raw.slice(i, i + 2), 16) / 255;
      return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    }) as [number, number, number];
    return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
  };
  const [hi, lo] = lum(a) > lum(b) ? [lum(a), lum(b)] : [lum(b), lum(a)];
  return (hi + 0.05) / (lo + 0.05);
}

const SWEEP: string[] = [];
for (let r = 0; r < 256; r += 15)
  for (let g = 0; g < 256; g += 15)
    for (let b = 0; b < 256; b += 15)
      SWEEP.push('#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join(''));

describe('readableOn contrast floor', () => {
  it('never returns a foreground below the 4.5:1 AA threshold', () => {
    for (const bg of SWEEP) expect(ratio(readableOn(bg), bg)).toBeGreaterThanOrEqual(4.5);
  });

  it('prefers the palette over pure black or white when the palette already clears AA', () => {
    expect(readableOn('#0059DE')).toBe(PAPER);
    expect(readableOn('#FFE066')).toBe(INK);
  });

  it('falls back past the palette for a mid-tone that neither ink nor paper can carry', () => {
    expect(readableOn('#0F87AF')).toBe(INK);
    expect(readableOn('#B932F0')).toBe('#000000');
  });
});

describe('clears', () => {
  it('says whether a fill stands out from the surface it sits on at 3:1', () => {
    expect(clears('#0059DE', PAPER)).toBe(true);
    expect(clears('#FFE066', PAPER)).toBe(false);
    expect(clears('#FFE066', INK)).toBe(true);
    expect(clears('#0B1F3A', INK)).toBe(false);
  });

  it('takes a stricter target and lets a color it cannot read through', () => {
    expect(clears('#4577F6', PAPER, 4.5)).toBe(false);
    expect(clears('rebeccapurple', PAPER)).toBe(true);
  });
});

describe('contrastFloor', () => {
  it('returns a colour that already meets the target untouched', () => {
    expect(contrastFloor('#0059DE', PAPER)).toBe('#0059DE');
    expect(contrastFloor('#10B981', INK)).toBe('#10B981');
  });

  it('darkens against a light surface and lightens against a dark one', () => {
    for (const c of SWEEP) {
      expect(ratio(contrastFloor(c, PAPER), PAPER)).toBeGreaterThanOrEqual(3);
      expect(ratio(contrastFloor(c, INK), INK)).toBeGreaterThanOrEqual(3);
    }
  });

  it('moves no further than the target requires', () => {
    expect(contrastFloor('#F59E0B', PAPER)).toBe('#CE8509');
  });

  it('leaves an unparseable colour alone', () => {
    expect(contrastFloor('rebeccapurple', PAPER)).toBe('rebeccapurple');
    expect(contrastFloor('#F59E0B', 'not-a-color')).toBe('#F59E0B');
  });
});

describe('themeFill', () => {
  it('leaves a fill that already carries paper text untouched', () => {
    expect(themeFill('#0059DE')).toBe('#0059DE');
  });

  it('darkens a mid-tone just enough for paper text to reach AA', () => {
    expect(themeFill('#4577F6')).toBe('#416FE6');
    expect(themeFill('#8B5CF6')).toBe('#8659ED');
    expect(ratio(themeFill('#4577F6'), PAPER)).toBeGreaterThanOrEqual(4.5);
    expect(readableOn(themeFill('#4577F6'))).toBe(PAPER);
  });

  it('keeps a light brand colour as-is so it stays on ink text instead of being dragged dark', () => {
    for (const c of ['#FFE066', '#10B981', '#FF5A5F', '#F59E0B']) {
      expect(themeFill(c)).toBe(c);
      expect(readableOn(themeFill(c))).toBe(INK);
    }
  });

  it('leaves an unparseable colour alone', () => {
    expect(themeFill('rebeccapurple')).toBe('rebeccapurple');
  });
});
