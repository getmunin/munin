export type FieldChangeKind = 'added' | 'removed' | 'changed';

export interface FieldChange {
  name: string;
  kind: FieldChangeKind;
  before: unknown;
  after: unknown;
}

function isBlank(value: unknown): boolean {
  if (value === null || value === undefined) return true;
  if (typeof value === 'string') return value.trim() === '';
  if (Array.isArray(value)) return value.length === 0;
  if (typeof value === 'object') return Object.keys(value).length === 0;
  return false;
}

function stable(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stable);
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.keys(value as Record<string, unknown>)
        .sort()
        .map((key) => [key, stable((value as Record<string, unknown>)[key])]),
    );
  }
  return value;
}

export function sameValue(a: unknown, b: unknown): boolean {
  if (isBlank(a) && isBlank(b)) return true;
  return JSON.stringify(stable(a)) === JSON.stringify(stable(b));
}

export function diffEntryData(
  before: Record<string, unknown> | null,
  after: Record<string, unknown>,
  fieldOrder: string[],
): FieldChange[] {
  const previous = before ?? {};
  const known = new Set(fieldOrder);
  const extra = [...new Set([...Object.keys(previous), ...Object.keys(after)])]
    .filter((name) => !known.has(name))
    .sort();
  const changes: FieldChange[] = [];
  for (const name of [...fieldOrder, ...extra]) {
    const a = previous[name];
    const b = after[name];
    if (sameValue(a, b)) continue;
    const kind: FieldChangeKind = isBlank(a) ? 'added' : isBlank(b) ? 'removed' : 'changed';
    changes.push({ name, kind, before: a, after: b });
  }
  return changes;
}

export function valueText(value: unknown): string {
  if (isBlank(value)) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return JSON.stringify(stable(value), null, 2);
}
