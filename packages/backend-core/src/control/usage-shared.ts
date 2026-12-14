import { schema } from '@getmunin/db';
import { inArray } from 'drizzle-orm';
import { getCurrentContext } from '@getmunin/core';
import { AGENT_HOST_ACTOR, AGENT_HOST_ACTOR_PREFIX } from '@getmunin/types';

export type AgentAggRow = {
  actor_type: string;
  actor_id: string | null;
  client_id: string | null;
  call_count: number;
  total_ms: number | null;
  timed_count: number;
} & Record<string, unknown>;

export interface AgentLabel {
  key: string;
  name: string;
  description: string | null;
}

export async function resolveAgentLabels(
  rows: AgentAggRow[],
): Promise<(row: AgentAggRow) => AgentLabel> {
  const ctx = getCurrentContext();
  const clientIds = distinct(rows.map((r) => r.client_id));
  const actorIds = distinct(rows.map((r) => r.actor_id));

  const clientNames = new Map<string, string>();
  if (clientIds.length > 0) {
    const found = await ctx.db
      .select({ clientId: schema.oauthClient.clientId, name: schema.oauthClient.name })
      .from(schema.oauthClient)
      .where(inArray(schema.oauthClient.clientId, clientIds));
    for (const row of found) {
      if (row.name) clientNames.set(row.clientId, row.name);
    }
  }

  const userLabels = new Map<string, string>();
  if (actorIds.length > 0) {
    const found = await ctx.db
      .select({ id: schema.users.id, name: schema.users.name, email: schema.users.email })
      .from(schema.users)
      .where(inArray(schema.users.id, actorIds));
    for (const row of found) userLabels.set(row.id, row.name ?? row.email);
  }

  const keyNames = new Map<string, string>();
  const keyIds = actorIds.filter((id) => id.startsWith('akey_'));
  if (keyIds.length > 0) {
    const found = await ctx.db
      .select({ id: schema.apiKeys.id, name: schema.apiKeys.name })
      .from(schema.apiKeys)
      .where(inArray(schema.apiKeys.id, keyIds));
    for (const row of found) keyNames.set(row.id, row.name);
  }

  const endUserByToken = new Map<string, string>();
  const tokenIds = actorIds.filter((id) => id.startsWith('tok_'));
  if (tokenIds.length > 0) {
    const found = await ctx.db
      .select({ tokenId: schema.tokens.id, endUserId: schema.tokens.endUserId })
      .from(schema.tokens)
      .where(inArray(schema.tokens.id, tokenIds));
    for (const row of found) {
      if (row.endUserId) endUserByToken.set(row.tokenId, row.endUserId);
    }
  }

  const endUserIds = distinct([
    ...endUserByToken.values(),
    ...actorIds.map((id) => agentHostEndUserId(id)),
  ]);
  const endUserLabels = new Map<string, string>();
  if (endUserIds.length > 0) {
    const found = await ctx.db
      .select({ id: schema.endUsers.id, name: schema.endUsers.name, email: schema.endUsers.email })
      .from(schema.endUsers)
      .where(inArray(schema.endUsers.id, endUserIds));
    for (const row of found) endUserLabels.set(row.id, row.name ?? row.email ?? row.id);
  }

  const endUserLabel = (endUserId: string): AgentLabel => ({
    key: `end_user:${endUserId}`,
    name: endUserLabels.get(endUserId) ?? endUserId,
    description: 'end_user_agent',
  });

  return (row) => {
    const actorId = row.actor_id;
    if (row.client_id) {
      const name = clientNames.get(row.client_id) ?? row.client_id;
      return {
        key: `oauth:${name}:${actorId ?? ''}`,
        name,
        description: actorId ? (userLabels.get(actorId) ?? null) : null,
      };
    }
    if (!actorId) {
      return { key: `type:${row.actor_type}`, name: row.actor_type, description: null };
    }
    const keyName = keyNames.get(actorId);
    if (keyName) {
      return { key: `key:${actorId}`, name: keyName, description: row.actor_type };
    }
    const tokenEndUserId = endUserByToken.get(actorId);
    if (tokenEndUserId) return endUserLabel(tokenEndUserId);

    const hostEndUserId = agentHostEndUserId(actorId);
    if (hostEndUserId) return endUserLabel(hostEndUserId);

    const userLabel = userLabels.get(actorId);
    if (userLabel) {
      return { key: `user:${actorId}`, name: userLabel, description: row.actor_type };
    }
    if (actorId.startsWith(AGENT_HOST_ACTOR_PREFIX)) {
      return { key: AGENT_HOST_ACTOR, name: AGENT_HOST_ACTOR, description: row.actor_type };
    }
    return { key: `actor:${actorId}`, name: actorId, description: row.actor_type };
  };
}

export function agentHostEndUserId(actorId: string | null): string | null {
  if (!actorId?.startsWith(AGENT_HOST_ACTOR_PREFIX)) return null;
  const parts = actorId.split(':');
  return parts.length === 3 ? (parts[2] ?? null) : null;
}

export function distinct(values: Array<string | null>): string[] {
  return [...new Set(values.filter((v): v is string => v !== null && v !== ''))];
}

export function mapDailyRows(rows: Array<{ day: string; value: unknown }>): Map<string, number> {
  const out = new Map<string, number>();
  for (const r of rows) out.set(r.day, Number(r.value) || 0);
  return out;
}

export function dailySeries(byDay: Map<string, number>, from: Date, to: Date): number[] {
  const out: number[] = [];
  const cursor = startOfDay(from);
  const end = startOfDay(to);
  while (cursor.getTime() <= end.getTime()) {
    const key = toUtcDateKey(cursor);
    out.push(byDay.get(key) ?? 0);
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return out;
}

export function sumWhere(byDay: Map<string, number>, pred: (key: string) => boolean): number {
  let total = 0;
  for (const [key, value] of byDay) {
    if (pred(key)) total += value;
  }
  return total;
}

export function avgWhere(byDay: Map<string, number>, pred: (key: string) => boolean): number {
  let sum = 0;
  let n = 0;
  for (const [key, value] of byDay) {
    if (!pred(key)) continue;
    sum += value;
    n += 1;
  }
  return n === 0 ? 0 : Math.round(sum / n);
}

export function startOfDay(d: Date): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

export function startOfMonth(d: Date): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1));
}

export function addMonths(d: Date, n: number): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, 1));
}

export function addDays(d: Date, n: number): Date {
  const out = new Date(d);
  out.setUTCDate(out.getUTCDate() + n);
  return out;
}

export function toUtcDateKey(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function clampDays(value: string | undefined, fallback: number): number {
  const n = value ? Number.parseInt(value, 10) : NaN;
  if (!Number.isFinite(n) || n <= 0) return fallback;
  return Math.min(n, 90);
}
