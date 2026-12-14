import { BadRequestException, Injectable } from '@nestjs/common';
import { sql, type SQL } from 'drizzle-orm';
import { getCurrentContext } from '@getmunin/core';
import {
  type AgentAggRow,
  addDays,
  resolveAgentLabels,
  startOfDay,
  startOfMonth,
  toUtcDateKey,
} from './usage-shared.ts';

export type UsagePeriod = 'month' | '7d' | '30d';

export const USAGE_PERIODS: readonly UsagePeriod[] = ['month', '7d', '30d'];

export interface UsageRangeDto {
  period: UsagePeriod;
  days: string[];
  day: string | null;
}

export type AiTokenSource = 'conversations' | 'background' | 'journeys' | 'import' | 'unattributed';

export const AI_TOKEN_SOURCES: readonly AiTokenSource[] = [
  'conversations',
  'background',
  'journeys',
  'import',
  'unattributed',
];

export interface AiTokenSourceRowDto {
  key: string;
  kind: 'conversation_replies' | 'job' | 'unattributed';
  source: AiTokenSource;
  jobUri: string | null;
  runs: number | null;
  tokens: number;
}

export interface AiTokensBreakdownDto {
  range: UsageRangeDto;
  total: number;
  previousTotal: number;
  daily: Array<{ key: AiTokenSource; values: number[] }>;
  rows: AiTokenSourceRowDto[];
}

export interface CallRowDto {
  key: string;
  label: string;
  description: string | null;
  calls: number;
  errors: number;
}

export interface CallsBreakdownDto {
  range: UsageRangeDto;
  mcpTotal: number;
  apiTotal: number;
  previousTotal: number;
  errorRate: number | null;
  daily: Array<{ key: 'mcp' | 'api'; values: number[] }>;
  tools: CallRowDto[];
  endpoints: CallRowDto[];
  agents: CallRowDto[];
}

export interface LatencyRowDto {
  key: string;
  label: string;
  description: string | null;
  calls: number;
  p50: number;
  p95: number;
  max: number;
}

export interface LatencyBreakdownDto {
  range: UsageRangeDto;
  avg: number | null;
  p50: number | null;
  p95: number | null;
  previousAvg: number | null;
  daily: Array<{ key: 'p50' | 'p95'; values: Array<number | null> }>;
  tools: LatencyRowDto[];
  agents: LatencyRowDto[];
}

interface ResolvedRange {
  dto: UsageRangeDto;
  from: Date;
  until: Date;
  previousFrom: Date;
  rowsFrom: Date;
  rowsUntil: Date;
}

const ROW_LIMIT = 50;
const ID_SEGMENT = '/(?:[a-z]+_[a-z0-9]{22}|[0-9a-f]{8}-[0-9a-f-]{27}|[0-9]+)(?=/|$)';
const CONVERSATION_REPLY_METHOD = '^POST /v1/conversations/[^/]+/messages$';

type DayValueRow = { day: string; value: string | number | null } & Record<string, unknown>;

type JobTokenRow = {
  day: string;
  job_uri: string;
  runs: number;
  tokens: string;
} & Record<string, unknown>;

type ReplyTokenRow = { day: string; runs: number; tokens: string } & Record<string, unknown>;

type CallAggRow = {
  label: string;
  calls: number;
  errors: number;
} & Record<string, unknown>;

type AgentCallRow = AgentAggRow & { errors: number };

type PercentileRow = {
  label: string;
  calls: number;
  p50: number | null;
  p95: number | null;
  max: number | null;
} & Record<string, unknown>;

type AgentPercentileRow = AgentAggRow & {
  p50: number | null;
  p95: number | null;
  max: number | null;
};

type DailyPercentileRow = {
  day: string;
  p50: number | null;
  p95: number | null;
} & Record<string, unknown>;

type OverallLatencyRow = {
  avg: number | null;
  p50: number | null;
  p95: number | null;
} & Record<string, unknown>;

export function parseUsagePeriod(raw: string | undefined, fallback: UsagePeriod): UsagePeriod {
  if (raw === undefined || raw === '') return fallback;
  if ((USAGE_PERIODS as readonly string[]).includes(raw)) return raw as UsagePeriod;
  throw new BadRequestException(`usage_invalid: period must be one of ${USAGE_PERIODS.join(', ')}`);
}

export function resolveUsageRange(
  period: UsagePeriod,
  dayRaw: string | undefined,
  now: Date = new Date(),
): ResolvedRange {
  const today = startOfDay(now);
  const from =
    period === 'month' ? startOfMonth(now) : addDays(today, period === '7d' ? -6 : -29);
  const until = addDays(today, 1);
  const length = Math.round((until.getTime() - from.getTime()) / 86_400_000);
  const previousFrom = addDays(from, -length);
  const days: string[] = [];
  for (let cursor = from; cursor < until; cursor = addDays(cursor, 1)) {
    days.push(toUtcDateKey(cursor));
  }
  let day: string | null = null;
  if (dayRaw) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dayRaw) || !days.includes(dayRaw)) {
      throw new BadRequestException('usage_invalid: day must be a YYYY-MM-DD date inside the period');
    }
    day = dayRaw;
  }
  const rowsFrom = day ? new Date(`${day}T00:00:00.000Z`) : from;
  const rowsUntil = day ? addDays(rowsFrom, 1) : until;
  return { dto: { period, days, day }, from, until, previousFrom, rowsFrom, rowsUntil };
}

export function aiTokenSourceForJob(jobUri: string): AiTokenSource {
  if (jobUri.startsWith('skill://journeys/')) return 'journeys';
  if (jobUri.startsWith('task://web/')) return 'import';
  return 'background';
}

function ts(d: Date): SQL {
  return sql`${d.toISOString()}::timestamptz`;
}

function num(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function roundOrNull(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  const n = Number(value);
  return Number.isFinite(n) ? Math.round(n) : null;
}

@Injectable()
export class UsageBreakdownService {
  async aiTokens(period: UsagePeriod, dayRaw?: string): Promise<AiTokensBreakdownDto> {
    const orgId = getCurrentContext().actor!.orgId;
    const range = resolveUsageRange(period, dayRaw);
    const { days } = range.dto;

    const [counter, jobs, replies] = await Promise.all([
      this.counterByDay(orgId, 'ai_tokens_day', range.previousFrom, range.until),
      this.jobTokensByDay(orgId, range.from, range.until),
      this.replyTokensByDay(orgId, range.from, range.until),
    ]);

    const index = new Map(days.map((d, i) => [d, i]));
    const series = new Map<AiTokenSource, number[]>(
      AI_TOKEN_SOURCES.map((s) => [s, days.map(() => 0)]),
    );
    const add = (source: AiTokenSource, day: string, value: number) => {
      const i = index.get(day);
      if (i !== undefined) series.get(source)![i]! += value;
    };

    const rowsWindow = (day: string) =>
      range.dto.day === null ? index.has(day) : day === range.dto.day;

    const jobRows = new Map<string, AiTokenSourceRowDto>();
    for (const row of jobs) {
      const source = aiTokenSourceForJob(row.job_uri);
      add(source, row.day, num(row.tokens));
      if (!rowsWindow(row.day)) continue;
      const existing = jobRows.get(row.job_uri) ?? {
        key: `job:${row.job_uri}`,
        kind: 'job' as const,
        source,
        jobUri: row.job_uri,
        runs: 0,
        tokens: 0,
      };
      existing.runs = (existing.runs ?? 0) + num(row.runs);
      existing.tokens += num(row.tokens);
      jobRows.set(row.job_uri, existing);
    }

    const replyRow: AiTokenSourceRowDto = {
      key: 'conversation_replies',
      kind: 'conversation_replies',
      source: 'conversations',
      jobUri: null,
      runs: 0,
      tokens: 0,
    };
    for (const row of replies) {
      add('conversations', row.day, num(row.tokens));
      if (!rowsWindow(row.day)) continue;
      replyRow.runs = (replyRow.runs ?? 0) + num(row.runs);
      replyRow.tokens += num(row.tokens);
    }

    const totals = days.map((d) => counter.get(d) ?? 0);
    const unattributed = series.get('unattributed')!;
    days.forEach((_, i) => {
      const attributed = AI_TOKEN_SOURCES.reduce(
        (sum, s) => (s === 'unattributed' ? sum : sum + series.get(s)![i]!),
        0,
      );
      unattributed[i] = Math.max(0, totals[i]! - attributed);
    });

    const unattributedRow: AiTokenSourceRowDto = {
      key: 'unattributed',
      kind: 'unattributed',
      source: 'unattributed',
      jobUri: null,
      runs: null,
      tokens: days.reduce(
        (sum, d, i) => (rowsWindow(d) ? sum + unattributed[i]! : sum),
        0,
      ),
    };

    const fromKey = toUtcDateKey(range.from);
    let total = 0;
    let previousTotal = 0;
    for (const [day, value] of counter) {
      if (day >= fromKey) total += value;
      else previousTotal += value;
    }

    const rows = [...jobRows.values(), replyRow, unattributedRow]
      .filter((r) => r.tokens > 0)
      .sort((a, b) => b.tokens - a.tokens)
      .slice(0, ROW_LIMIT);

    return {
      range: range.dto,
      total,
      previousTotal,
      daily: AI_TOKEN_SOURCES.map((key) => ({ key, values: series.get(key)! })),
      rows,
    };
  }

  async calls(period: UsagePeriod, dayRaw?: string): Promise<CallsBreakdownDto> {
    const orgId = getCurrentContext().actor!.orgId;
    const range = resolveUsageRange(period, dayRaw);
    const { days } = range.dto;

    const [mcp, api, tools, endpoints, agents, errors] = await Promise.all([
      this.counterByDay(orgId, 'mcp_calls_day', range.previousFrom, range.until),
      this.counterByDay(orgId, 'api_calls_day', range.previousFrom, range.until),
      this.toolCallRows(orgId, range.rowsFrom, range.rowsUntil),
      this.endpointCallRows(orgId, range.rowsFrom, range.rowsUntil),
      this.agentCallRows(orgId, range.rowsFrom, range.rowsUntil),
      this.errorTotals(orgId, range.from, range.until),
    ]);

    const fromKey = toUtcDateKey(range.from);
    const sumFrom = (m: Map<string, number>) =>
      [...m].reduce((s, [d, v]) => (d >= fromKey ? s + v : s), 0);
    const sumBefore = (m: Map<string, number>) =>
      [...m].reduce((s, [d, v]) => (d < fromKey ? s + v : s), 0);

    return {
      range: range.dto,
      mcpTotal: sumFrom(mcp),
      apiTotal: sumFrom(api),
      previousTotal: sumBefore(mcp) + sumBefore(api),
      errorRate: errors.calls === 0 ? null : errors.errors / errors.calls,
      daily: [
        { key: 'mcp', values: days.map((d) => mcp.get(d) ?? 0) },
        { key: 'api', values: days.map((d) => api.get(d) ?? 0) },
      ],
      tools,
      endpoints,
      agents,
    };
  }

  async latency(period: UsagePeriod, dayRaw?: string): Promise<LatencyBreakdownDto> {
    const orgId = getCurrentContext().actor!.orgId;
    const range = resolveUsageRange(period, dayRaw);
    const { days } = range.dto;

    const [daily, overall, previous, tools, agents] = await Promise.all([
      this.dailyPercentiles(orgId, range.from, range.until),
      this.overallLatency(orgId, range.from, range.until),
      this.overallLatency(orgId, range.previousFrom, range.from),
      this.toolLatencyRows(orgId, range.rowsFrom, range.rowsUntil),
      this.agentLatencyRows(orgId, range.rowsFrom, range.rowsUntil),
    ]);

    const byDay = new Map(daily.map((r) => [r.day, r]));
    return {
      range: range.dto,
      avg: roundOrNull(overall.avg),
      p50: roundOrNull(overall.p50),
      p95: roundOrNull(overall.p95),
      previousAvg: roundOrNull(previous.avg),
      daily: [
        { key: 'p50', values: days.map((d) => roundOrNull(byDay.get(d)?.p50)) },
        { key: 'p95', values: days.map((d) => roundOrNull(byDay.get(d)?.p95)) },
      ],
      tools,
      agents,
    };
  }

  private async counterByDay(
    orgId: string,
    bucket: string,
    from: Date,
    until: Date,
  ): Promise<Map<string, number>> {
    const rows = await getCurrentContext().db.execute<DayValueRow>(sql`
      SELECT to_char(date_trunc('day', window_start AT TIME ZONE 'UTC'), 'YYYY-MM-DD') AS day,
             sum(count)::bigint AS value
      FROM rate_limit_counters
      WHERE org_id = ${orgId}
        AND bucket = ${bucket}
        AND window_start >= ${ts(from)}
        AND window_start < ${ts(until)}
      GROUP BY 1
    `);
    return new Map(rows.map((r) => [r.day, num(r.value)]));
  }

  private async jobTokensByDay(orgId: string, from: Date, until: Date): Promise<JobTokenRow[]> {
    return getCurrentContext().db.execute<JobTokenRow>(sql`
      SELECT to_char(date_trunc('day', updated_at AT TIME ZONE 'UTC'), 'YYYY-MM-DD') AS day,
             job_uri,
             count(*)::int AS runs,
             sum(last_total_tokens)::bigint AS tokens
      FROM curator_jobs
      WHERE org_id = ${orgId}
        AND last_total_tokens > 0
        AND updated_at >= ${ts(from)}
        AND updated_at < ${ts(until)}
      GROUP BY 1, 2
    `);
  }

  private async replyTokensByDay(orgId: string, from: Date, until: Date): Promise<ReplyTokenRow[]> {
    return getCurrentContext().db.execute<ReplyTokenRow>(sql`
      SELECT to_char(date_trunc('day', created_at AT TIME ZONE 'UTC'), 'YYYY-MM-DD') AS day,
             count(*)::int AS runs,
             sum(total_tokens)::bigint AS tokens
      FROM audit_log
      WHERE org_id = ${orgId}
        AND total_tokens > 0
        AND result = 'ok'
        AND (method = 'runner:postAgentMessage' OR method ~ ${CONVERSATION_REPLY_METHOD})
        AND created_at >= ${ts(from)}
        AND created_at < ${ts(until)}
      GROUP BY 1
    `);
  }

  private async toolCallRows(orgId: string, from: Date, until: Date): Promise<CallRowDto[]> {
    const rows = await getCurrentContext().db.execute<CallAggRow>(sql`
      SELECT tool AS label,
             count(*)::int AS calls,
             count(*) FILTER (WHERE result <> 'ok')::int AS errors
      FROM audit_log
      WHERE org_id = ${orgId}
        AND tool IS NOT NULL
        AND created_at >= ${ts(from)}
        AND created_at < ${ts(until)}
      GROUP BY 1
      ORDER BY calls DESC, label
      LIMIT ${ROW_LIMIT}
    `);
    return rows.map((r) => ({
      key: `tool:${r.label}`,
      label: r.label,
      description: null,
      calls: num(r.calls),
      errors: num(r.errors),
    }));
  }

  private async endpointCallRows(orgId: string, from: Date, until: Date): Promise<CallRowDto[]> {
    const rows = await getCurrentContext().db.execute<CallAggRow>(sql`
      SELECT regexp_replace(method, ${ID_SEGMENT}, '/:id', 'g') AS label,
             count(*)::int AS calls,
             count(*) FILTER (WHERE result <> 'ok')::int AS errors
      FROM audit_log
      WHERE org_id = ${orgId}
        AND tool IS NULL
        AND method IS NOT NULL
        AND method NOT LIKE 'runner:%'
        AND method !~ '^[A-Z]+ /mcp'
        AND actor_type NOT IN ('user', 'system')
        AND created_at >= ${ts(from)}
        AND created_at < ${ts(until)}
      GROUP BY 1
      ORDER BY calls DESC, label
      LIMIT ${ROW_LIMIT}
    `);
    return rows.map((r) => ({
      key: `endpoint:${r.label}`,
      label: r.label,
      description: null,
      calls: num(r.calls),
      errors: num(r.errors),
    }));
  }

  private async agentCallRows(orgId: string, from: Date, until: Date): Promise<CallRowDto[]> {
    const rows = await getCurrentContext().db.execute<AgentCallRow>(sql`
      SELECT actor_type,
             actor_id,
             client_id,
             count(*)::int AS call_count,
             count(*) FILTER (WHERE result <> 'ok')::int AS errors,
             NULL::float8 AS total_ms,
             0 AS timed_count
      FROM audit_log
      WHERE org_id = ${orgId}
        AND actor_type <> 'system'
        AND (
          tool IS NOT NULL
          OR (
            actor_type <> 'user'
            AND method IS NOT NULL
            AND method NOT LIKE 'runner:%'
            AND method !~ '^[A-Z]+ /mcp'
          )
        )
        AND created_at >= ${ts(from)}
        AND created_at < ${ts(until)}
      GROUP BY actor_type, actor_id, client_id
    `);
    const label = await resolveAgentLabels(rows);
    const merged = new Map<string, CallRowDto>();
    for (const row of rows) {
      const l = label(row);
      const entry = merged.get(l.key) ?? {
        key: l.key,
        label: l.name,
        description: l.description,
        calls: 0,
        errors: 0,
      };
      entry.calls += num(row.call_count);
      entry.errors += num(row.errors);
      merged.set(l.key, entry);
    }
    return [...merged.values()]
      .sort((a, b) => b.calls - a.calls || a.label.localeCompare(b.label))
      .slice(0, ROW_LIMIT);
  }

  private async errorTotals(
    orgId: string,
    from: Date,
    until: Date,
  ): Promise<{ calls: number; errors: number }> {
    const rows = await getCurrentContext().db.execute<
      { calls: number; errors: number } & Record<string, unknown>
    >(sql`
      SELECT count(*)::int AS calls,
             count(*) FILTER (WHERE result <> 'ok')::int AS errors
      FROM audit_log
      WHERE org_id = ${orgId}
        AND actor_type <> 'system'
        AND (
          tool IS NOT NULL
          OR (
            actor_type <> 'user'
            AND method IS NOT NULL
            AND method NOT LIKE 'runner:%'
            AND method !~ '^[A-Z]+ /mcp'
          )
        )
        AND created_at >= ${ts(from)}
        AND created_at < ${ts(until)}
    `);
    return { calls: num(rows[0]?.calls), errors: num(rows[0]?.errors) };
  }

  private async dailyPercentiles(
    orgId: string,
    from: Date,
    until: Date,
  ): Promise<DailyPercentileRow[]> {
    return getCurrentContext().db.execute<DailyPercentileRow>(sql`
      SELECT to_char(date_trunc('day', created_at AT TIME ZONE 'UTC'), 'YYYY-MM-DD') AS day,
             percentile_cont(0.5) WITHIN GROUP (ORDER BY duration_ms)::float8 AS p50,
             percentile_cont(0.95) WITHIN GROUP (ORDER BY duration_ms)::float8 AS p95
      FROM audit_log
      WHERE org_id = ${orgId}
        AND tool IS NOT NULL
        AND duration_ms IS NOT NULL
        AND result = 'ok'
        AND created_at >= ${ts(from)}
        AND created_at < ${ts(until)}
      GROUP BY 1
    `);
  }

  private async overallLatency(orgId: string, from: Date, until: Date): Promise<OverallLatencyRow> {
    const rows = await getCurrentContext().db.execute<OverallLatencyRow>(sql`
      SELECT avg(duration_ms)::float8 AS avg,
             percentile_cont(0.5) WITHIN GROUP (ORDER BY duration_ms)::float8 AS p50,
             percentile_cont(0.95) WITHIN GROUP (ORDER BY duration_ms)::float8 AS p95
      FROM audit_log
      WHERE org_id = ${orgId}
        AND tool IS NOT NULL
        AND duration_ms IS NOT NULL
        AND result = 'ok'
        AND created_at >= ${ts(from)}
        AND created_at < ${ts(until)}
    `);
    return rows[0] ?? { avg: null, p50: null, p95: null };
  }

  private async toolLatencyRows(orgId: string, from: Date, until: Date): Promise<LatencyRowDto[]> {
    const rows = await getCurrentContext().db.execute<PercentileRow>(sql`
      SELECT tool AS label,
             count(*)::int AS calls,
             percentile_cont(0.5) WITHIN GROUP (ORDER BY duration_ms)::float8 AS p50,
             percentile_cont(0.95) WITHIN GROUP (ORDER BY duration_ms)::float8 AS p95,
             max(duration_ms)::int AS max
      FROM audit_log
      WHERE org_id = ${orgId}
        AND tool IS NOT NULL
        AND duration_ms IS NOT NULL
        AND result = 'ok'
        AND created_at >= ${ts(from)}
        AND created_at < ${ts(until)}
      GROUP BY 1
      ORDER BY p95 DESC NULLS LAST, label
      LIMIT ${ROW_LIMIT}
    `);
    return rows.map((r) => ({
      key: `tool:${r.label}`,
      label: r.label,
      description: null,
      calls: num(r.calls),
      p50: roundOrNull(r.p50) ?? 0,
      p95: roundOrNull(r.p95) ?? 0,
      max: num(r.max),
    }));
  }

  private async agentLatencyRows(orgId: string, from: Date, until: Date): Promise<LatencyRowDto[]> {
    const rows = await getCurrentContext().db.execute<AgentPercentileRow>(sql`
      SELECT actor_type,
             actor_id,
             client_id,
             count(*)::int AS call_count,
             NULL::float8 AS total_ms,
             0 AS timed_count,
             percentile_cont(0.5) WITHIN GROUP (ORDER BY duration_ms)::float8 AS p50,
             percentile_cont(0.95) WITHIN GROUP (ORDER BY duration_ms)::float8 AS p95,
             max(duration_ms)::int AS max
      FROM audit_log
      WHERE org_id = ${orgId}
        AND tool IS NOT NULL
        AND duration_ms IS NOT NULL
        AND result = 'ok'
        AND actor_type <> 'system'
        AND created_at >= ${ts(from)}
        AND created_at < ${ts(until)}
      GROUP BY actor_type, actor_id, client_id
    `);
    const label = await resolveAgentLabels(rows);
    const merged = new Map<string, LatencyRowDto>();
    for (const row of rows) {
      const l = label(row);
      const calls = num(row.call_count);
      const existing = merged.get(l.key);
      if (!existing) {
        merged.set(l.key, {
          key: l.key,
          label: l.name,
          description: l.description,
          calls,
          p50: roundOrNull(row.p50) ?? 0,
          p95: roundOrNull(row.p95) ?? 0,
          max: num(row.max),
        });
        continue;
      }
      const weight = existing.calls + calls;
      existing.p50 = Math.round((existing.p50 * existing.calls + (roundOrNull(row.p50) ?? 0) * calls) / weight);
      existing.p95 = Math.max(existing.p95, roundOrNull(row.p95) ?? 0);
      existing.max = Math.max(existing.max, num(row.max));
      existing.calls = weight;
    }
    return [...merged.values()]
      .sort((a, b) => b.p95 - a.p95 || a.label.localeCompare(b.label))
      .slice(0, ROW_LIMIT);
  }
}
