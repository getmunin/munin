export const INK = '#0D0D0D';
export const PAPER = '#FFFFFF';
export const PLANE = '#F5F5F5';
export const PLANE_DARK = '#191919';

const BLACK = '#000000';
const WHITE = '#FFFFFF';
const AA_TEXT = 4.5;
const STEPS = 200;
const FILL_SHIFT = 0.12;

type Rgb = [number, number, number];

export function readableOn(background: string): string {
  const bg = luminance(background);
  if (bg === null) return PAPER;
  const onInk = contrastRatio(bg, luminance(INK)!);
  const onPaper = contrastRatio(bg, luminance(PAPER)!);
  if (onInk >= AA_TEXT || onPaper >= AA_TEXT) return onInk > onPaper ? INK : PAPER;
  return contrastRatio(bg, 0) >= contrastRatio(bg, 1) ? BLACK : WHITE;
}

export function clears(color: string, on: string, target = 3): boolean {
  const fg = luminance(color);
  const bg = luminance(on);
  if (fg === null || bg === null) return true;
  return contrastRatio(fg, bg) >= target;
}

export function contrastFloor(color: string, on: string, target = 3): string {
  const fg = parseHex(color);
  const bgRgb = parseHex(on);
  if (fg === null || bgRgb === null) return color;
  const bg = relativeLuminance(bgRgb);
  if (contrastRatio(bg, relativeLuminance(fg)) >= target) return color;

  const toward = contrastRatio(bg, 0) >= contrastRatio(bg, 1) ? 0 : 255;
  for (let step = 1; step <= STEPS; step += 1) {
    const moved = fg.map((c) => Math.round(c + (toward - c) * (step / STEPS))) as Rgb;
    if (contrastRatio(bg, relativeLuminance(moved)) >= target) return toHex(moved);
  }
  return toward === 0 ? BLACK : WHITE;
}

export function themeFill(color: string): string {
  const rgb = parseHex(color);
  if (rgb === null) return color;
  const paper = luminance(PAPER)!;
  if (contrastRatio(relativeLuminance(rgb), paper) >= AA_TEXT) return color;
  const maxStep = Math.round(STEPS * FILL_SHIFT);
  for (let step = 1; step <= maxStep; step += 1) {
    const moved = rgb.map((c) => Math.round(c - c * (step / STEPS))) as Rgb;
    if (contrastRatio(relativeLuminance(moved), paper) >= AA_TEXT) return toHex(moved);
  }
  return color;
}

function luminance(hex: string): number | null {
  const rgb = parseHex(hex);
  if (!rgb) return null;
  return relativeLuminance(rgb);
}

function relativeLuminance(rgb: Rgb): number {
  const [r, g, b] = rgb.map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  }) as Rgb;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(a: number, b: number): number {
  const [hi, lo] = a > b ? [a, b] : [b, a];
  return (hi + 0.05) / (lo + 0.05);
}

function toHex(rgb: Rgb): string {
  return (
    '#' +
    rgb
      .map((c) =>
        Math.max(0, Math.min(255, Math.round(c)))
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')
      .toUpperCase()
  );
}

function parseHex(hex: string): Rgb | null {
  const raw = hex.trim().replace(/^#/, '');
  const full =
    raw.length === 3 || raw.length === 4
      ? raw
          .slice(0, 3)
          .split('')
          .map((c) => c + c)
          .join('')
      : raw.length === 6 || raw.length === 8
        ? raw.slice(0, 6)
        : null;
  if (full === null || !/^[0-9a-f]{6}$/i.test(full)) return null;
  return [
    parseInt(full.slice(0, 2), 16),
    parseInt(full.slice(2, 4), 16),
    parseInt(full.slice(4, 6), 16),
  ];
}
