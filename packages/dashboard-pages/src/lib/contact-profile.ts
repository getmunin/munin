import { humanizeFieldName } from '../components/dashboard/queue-panes/types';

export interface CustomFieldRow {
  key: string;
  label: string;
  value: string;
}

function displayValue(value: unknown): string | null {
  if (typeof value === 'string') return value.trim() || null;
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  if (Array.isArray(value) && value.length > 0 && value.every((v) => typeof v === 'string' || typeof v === 'number')) {
    return value.join(', ');
  }
  return null;
}

export function customFieldRows(fields: Record<string, unknown> | null | undefined, max = 12): CustomFieldRow[] {
  if (!fields) return [];
  const rows: CustomFieldRow[] = [];
  for (const [key, raw] of Object.entries(fields)) {
    const value = displayValue(raw);
    if (value === null) continue;
    rows.push({ key, label: humanizeFieldName(key), value });
    if (rows.length === max) break;
  }
  return rows;
}

export type JourneyRunTone = 'live' | 'success' | 'draft';

export function journeyRunTone(state: string, goalReached: boolean): JourneyRunTone {
  if (goalReached || state === 'done') return 'success';
  if (state === 'active' || state === 'waiting') return 'live';
  return 'draft';
}

export function isInJourney(journeys: ReadonlyArray<{ state: string }>): boolean {
  return journeys.some((run) => run.state === 'active' || run.state === 'waiting');
}

export function headerConversation(
  nextMove: { waitingOn: 'team' | 'contact'; conversationId: string } | null,
  stats: { latestOpenConversationId: string | null; latestConversationId: string | null },
): { id: string; kind: 'reply' | 'open' } | null {
  if (nextMove?.waitingOn === 'team') return { id: nextMove.conversationId, kind: 'reply' };
  const id = stats.latestOpenConversationId ?? stats.latestConversationId;
  return id ? { id, kind: 'open' } : null;
}
