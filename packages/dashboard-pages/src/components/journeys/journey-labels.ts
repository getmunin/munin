export interface DurationParts {
  weeks: number;
  days: number;
  hours: number;
  minutes: number;
}

export const DURATION_UNITS = ['weeks', 'days', 'hours', 'minutes'] as const;

export function parseIsoDuration(value: string): DurationParts | null {
  const match = /^P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?)?$/.exec(value);
  if (!match || value === 'P' || value.endsWith('T')) return null;
  return {
    weeks: Number(match[1] ?? 0),
    days: Number(match[2] ?? 0),
    hours: Number(match[3] ?? 0),
    minutes: Number(match[4] ?? 0),
  };
}

export const KNOWN_EDGE_LABELS = [
  'on_reply',
  'on_unseen',
  'on_timeout',
  'on_reject',
  'on_goal',
  'default',
] as const;

export type KnownEdgeLabel = (typeof KNOWN_EDGE_LABELS)[number];

export type EdgeLabelKind =
  | { kind: 'hidden' }
  | { kind: 'known'; key: KnownEdgeLabel }
  | { kind: 'rule'; n: number }
  | { kind: 'name'; text: string };

export function classifyEdgeLabel(label: string): EdgeLabelKind {
  if (label === 'next' || label === 'jump') return { kind: 'hidden' };
  if ((KNOWN_EDGE_LABELS as readonly string[]).includes(label)) {
    return { kind: 'known', key: label as KnownEdgeLabel };
  }
  const rule = /^rule_(\d+)$/.exec(label);
  if (rule) return { kind: 'rule', n: Number(rule[1]) };
  const name = label.startsWith('outcome_') ? label.slice('outcome_'.length) : label;
  return { kind: 'name', text: humanize(name) };
}

export function humanize(value: string): string {
  return value.replace(/[_.]+/g, ' ').trim();
}

export function capitalize(value: string): string {
  return value.charAt(0).toLocaleUpperCase() + value.slice(1);
}

export function fieldName(path: string): string {
  const last = path.split('.').pop() ?? path;
  return humanize(last.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase());
}
