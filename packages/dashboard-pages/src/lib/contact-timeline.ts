export const CONTACT_TIMELINE_KINDS = [
  'contact_created',
  'consent_given',
  'unsubscribed',
  'conversation',
  'activity',
  'outreach_sent',
  'broadcast',
  'journey_entered',
  'journey_goal',
  'journey_exited',
  'deal_opened',
  'deal_closed',
  'product_event',
  'web_visits',
] as const;

export type ContactTimelineKind = (typeof CONTACT_TIMELINE_KINDS)[number];

export const TIMELINE_ACTORS = ['contact', 'team', 'system'] as const;
export type TimelineActor = (typeof TIMELINE_ACTORS)[number];

export interface ContactTimelineItem {
  key: string;
  kind: ContactTimelineKind;
  actor: TimelineActor;
  at: string;
  refId: string | null;
  title: string | null;
  detail: string | null;
  status: string | null;
  count: number | null;
}

export interface ContactTimelinePage {
  items: ContactTimelineItem[];
  nextCursor: string | null;
}

export interface ContactTimelineDay<T extends ContactTimelineItem = ContactTimelineItem> {
  day: string;
  items: T[];
}

export function localDayKey(iso: string): string {
  const d = new Date(iso);
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const date = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${month}-${date}`;
}

export function groupTimelineByDay<T extends ContactTimelineItem>(items: readonly T[]): ContactTimelineDay<T>[] {
  const days: ContactTimelineDay<T>[] = [];
  for (const item of items) {
    const day = localDayKey(item.at);
    const last = days[days.length - 1];
    if (last && last.day === day) last.items.push(item);
    else days.push({ day, items: [item] });
  }
  return days;
}

export function mergeTimelinePages(
  current: readonly ContactTimelineItem[],
  next: readonly ContactTimelineItem[],
): ContactTimelineItem[] {
  const seen = new Set(current.map((item) => item.key));
  return [...current, ...next.filter((item) => !seen.has(item.key))];
}

export function refreshTimelinePage(
  current: readonly ContactTimelineItem[],
  page: readonly ContactTimelineItem[],
  pageHasMore: boolean,
): ContactTimelineItem[] {
  const last = page[page.length - 1];
  if (!pageHasMore || !last) return [...page];
  const fresh = new Set(page.map((item) => item.key));
  const older = current.filter(
    (item) =>
      !fresh.has(item.key) && (item.at < last.at || (item.at === last.at && item.key < last.key)),
  );
  return [...page, ...older];
}

const CONVERSATION_KINDS: ReadonlySet<ContactTimelineKind> = new Set([
  'conversation',
  'outreach_sent',
  'broadcast',
]);

const JOURNEY_KINDS: ReadonlySet<ContactTimelineKind> = new Set([
  'journey_entered',
  'journey_goal',
  'journey_exited',
]);

export function timelineHref(item: ContactTimelineItem): string | null {
  if (!item.refId) return null;
  if (CONVERSATION_KINDS.has(item.kind)) return `/dashboard/conversations/${item.refId}`;
  if (JOURNEY_KINDS.has(item.kind)) return `/dashboard/journeys/${item.refId}`;
  return null;
}

export function relativeDay(day: string, now: Date): 'today' | 'yesterday' | null {
  const today = localDayKey(now.toISOString());
  if (day === today) return 'today';
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  return day === localDayKey(yesterday.toISOString()) ? 'yesterday' : null;
}

export interface TimelineEntry extends ContactTimelineItem {
  startedBy: { detail: string | null } | null;
}

export function collapseOutreachIntoConversations(items: readonly ContactTimelineItem[]): TimelineEntry[] {
  const conversationIds = new Set(
    items.filter((item) => item.kind === 'conversation' && item.refId).map((item) => item.refId),
  );
  const opener = new Map<string, ContactTimelineItem>();
  for (const item of items) {
    if (item.kind === 'outreach_sent' && item.refId && conversationIds.has(item.refId)) {
      opener.set(item.refId, item);
    }
  }
  const absorbed = new Set([...opener.values()].map((item) => item.key));
  return items
    .filter((item) => !absorbed.has(item.key))
    .map((item) => {
      const first = item.kind === 'conversation' && item.refId ? opener.get(item.refId) : undefined;
      return { ...item, startedBy: first ? { detail: first.detail } : null };
    });
}

export function timelinePath(contactId: string, actor: TimelineActor | null, before?: string): string {
  const params = new URLSearchParams();
  if (actor) params.set('actor', actor);
  if (before) params.set('before', before);
  const query = params.toString();
  return `/v1/crm/contacts/${encodeURIComponent(contactId)}/timeline${query ? `?${query}` : ''}`;
}
