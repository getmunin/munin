import type { ReviewDecidedItem } from './review-decided';

export type DecidedEntry =
  | { type: 'item'; item: ReviewDecidedItem }
  | { type: 'group'; key: string; items: ReviewDecidedItem[] };

function groupKey(item: ReviewDecidedItem, title: string): string {
  const source =
    item.kind === 'outreach' ? (item.raw.journeyId ?? item.raw.journey?.id ?? item.raw.campaignId ?? '') : '';
  return [item.kind, item.outcome, source, title].join('|');
}

export function groupDecided(
  items: ReviewDecidedItem[],
  titleOf: (item: ReviewDecidedItem) => string,
): DecidedEntry[] {
  const buckets = new Map<string, ReviewDecidedItem[]>();
  const order: string[] = [];
  for (const item of items) {
    const key = groupKey(item, titleOf(item));
    const bucket = buckets.get(key);
    if (bucket) bucket.push(item);
    else {
      buckets.set(key, [item]);
      order.push(key);
    }
  }
  return order.map((key) => {
    const bucket = buckets.get(key)!;
    return bucket.length === 1 ? { type: 'item', item: bucket[0]! } : { type: 'group', key, items: bucket };
  });
}
