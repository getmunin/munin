export const ASSET_KINDS = ['image', 'video', 'audio', 'document'] as const;
export type AssetKind = (typeof ASSET_KINDS)[number];

export function isAssetKind(value: string | undefined): value is AssetKind {
  return value !== undefined && (ASSET_KINDS as readonly string[]).includes(value);
}

const UNITS = ['byte', 'kilobyte', 'megabyte', 'gigabyte'] as const;

export function formatBytes(bytes: number, locale: string): string {
  let value = Math.max(0, bytes);
  let unit = 0;
  while (value >= 1000 && unit < UNITS.length - 1) {
    value /= 1000;
    unit += 1;
  }
  return new Intl.NumberFormat(locale, {
    style: 'unit',
    unit: UNITS[unit],
    unitDisplay: 'short',
    maximumFractionDigits: unit === 0 || value >= 100 ? 0 : 1,
  }).format(value);
}

export function fileExtension(name: string, mime: string): string {
  const dot = name.lastIndexOf('.');
  if (dot > 0 && dot < name.length - 1) {
    const ext = name.slice(dot + 1);
    if (/^[a-z0-9]{1,6}$/i.test(ext)) return ext.toUpperCase();
  }
  const subtype = mime.split('/')[1]?.split(/[+;.-]/)[0] ?? '';
  return subtype ? subtype.slice(0, 6).toUpperCase() : '';
}

export function dimensionsLabel(width: number | null, height: number | null): string | null {
  return width && height ? `${width} × ${height}` : null;
}
