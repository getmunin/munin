import { describe, expect, it } from 'vitest';
import { dimensionsLabel, fileExtension, formatBytes, isAssetKind } from './asset-kind';

describe('formatBytes', () => {
  it('steps up through decimal units and keeps one decimal below 100', () => {
    expect(formatBytes(512, 'en')).toBe('512 byte');
    expect(formatBytes(240_000, 'en')).toBe('240 kB');
    expect(formatBytes(1_250_000, 'en')).toBe('1.3 MB');
    expect(formatBytes(3_000_000_000, 'en')).toBe('3 GB');
  });

  it('uses the locale decimal separator', () => {
    expect(formatBytes(1_250_000, 'nb')).toBe('1,3 MB');
  });

  it('treats a negative size as zero', () => {
    expect(formatBytes(-5, 'en')).toBe('0 byte');
  });
});

describe('fileExtension', () => {
  it('prefers the extension in the file name', () => {
    expect(fileExtension('manual.pdf', 'application/octet-stream')).toBe('PDF');
  });

  it('falls back to the mime subtype when the name has none', () => {
    expect(fileExtension('scan', 'image/svg+xml')).toBe('SVG');
    expect(fileExtension('notes.', 'text/plain')).toBe('PLAIN');
    expect(fileExtension('blob', 'weird')).toBe('');
  });
});

describe('dimensionsLabel', () => {
  it('needs both sides', () => {
    expect(dimensionsLabel(1600, 900)).toBe('1600 × 900');
    expect(dimensionsLabel(1600, null)).toBeNull();
  });
});

describe('isAssetKind', () => {
  it('accepts only the four kinds', () => {
    expect(isAssetKind('video')).toBe(true);
    expect(isAssetKind('spreadsheet')).toBe(false);
    expect(isAssetKind(undefined)).toBe(false);
  });
});
