export interface PurposeRoute {
  id: string;
  purpose: string;
  channelId: string;
  convChannelId?: string | null;
}

export type RoutingChange =
  | { kind: 'set'; purpose: string; channelId: string }
  | { kind: 'remove'; purpose: string; routeId: string };

export function initialPurposeChannels(
  routes: readonly PurposeRoute[],
  purposes: readonly string[],
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const purpose of purposes) {
    out[purpose] = routes.find((r) => r.purpose === purpose && !r.convChannelId)?.channelId ?? '';
  }
  return out;
}

export function routingChanges(
  routes: readonly PurposeRoute[],
  next: Readonly<Record<string, string>>,
): RoutingChange[] {
  const changes: RoutingChange[] = [];
  for (const [purpose, channelId] of Object.entries(next)) {
    const current = routes.find((r) => r.purpose === purpose && !r.convChannelId);
    if ((current?.channelId ?? '') === channelId) continue;
    if (channelId) changes.push({ kind: 'set', purpose, channelId });
    else if (current) changes.push({ kind: 'remove', purpose, routeId: current.id });
  }
  return changes.sort((a, b) => (a.kind === b.kind ? 0 : a.kind === 'remove' ? -1 : 1));
}

export function duplicatePurpose(
  channels: Readonly<Record<string, string>>,
  order: readonly string[],
): string | null {
  const seen = new Set<string>();
  for (const purpose of order) {
    const channelId = channels[purpose];
    if (!channelId) continue;
    if (seen.has(channelId)) return purpose;
    seen.add(channelId);
  }
  return null;
}
