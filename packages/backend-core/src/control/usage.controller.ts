import { Controller, Get, Inject, Query, UseGuards, UseInterceptors } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { getCurrentContext } from '@getmunin/core';
import { AuthGuard } from '../common/auth/auth.guard.ts';
import { ControlPlaneGuard } from '../common/auth/control-plane.guard.ts';
import { TenancyInterceptor } from '../common/tenancy/tenancy.interceptor.ts';
import { AuditInterceptor } from '../common/audit/audit.interceptor.ts';
import { RateLimitService } from '../common/rate-limit/rate-limit.service.ts';
import { RoleGuard } from './role.guard.ts';
import {
  UsageBreakdownService,
  parseUsagePeriod,
  type AiTokensBreakdownDto,
  type CallsBreakdownDto,
  type LatencyBreakdownDto,
} from './usage-breakdown.service.ts';
import { RequireRole } from './role.decorator.ts';
import {
  type AgentAggRow,
  resolveAgentLabels,
  mapDailyRows,
  dailySeries,
  sumWhere,
  avgWhere,
  startOfDay,
  startOfMonth,
  addMonths,
  addDays,
  toUtcDateKey,
  clampDays,
} from './usage-shared.ts';

export interface UsageSummaryTile {
  current: number;
  previous: number;
  sparkline: number[];
}

export interface UsageSummaryDto {
  mcpCalls: UsageSummaryTile & { period: 'month' };
  apiCalls: UsageSummaryTile & { period: 'month' };
  aiTokens: UsageSummaryTile & { period: 'month' };
  conversations: UsageSummaryTile & { period: 'month' };
  avgLatencyMs: UsageSummaryTile & { period: '7d' };
}

export interface AgentUsageDto {
  id: string;
  name: string;
  description: string | null;
  mcpCalls: number;
  avgLatencyMs: number | null;
}

export interface UsageByAgentDto {
  rangeDays: number;
  agents: AgentUsageDto[];
}

type DailyRow = {
  day: string;
  value: number;
} & Record<string, unknown>;

type DailyAvgRow = {
  day: string;
  avg_ms: number | null;
} & Record<string, unknown>;

type DailyBigIntRow = {
  day: string;
  value: string;
} & Record<string, unknown>;

@Controller('v1/usage')
@UseGuards(AuthGuard, ControlPlaneGuard, RoleGuard)
@UseInterceptors(TenancyInterceptor, AuditInterceptor)
@RequireRole('owner', 'admin')
export class UsageController {
  constructor(
    @Inject(RateLimitService) private readonly rateLimit: RateLimitService,
    @Inject(UsageBreakdownService) private readonly breakdown: UsageBreakdownService,
  ) {}

  @Get()
  async current() {
    return this.rateLimit.usage();
  }

  @Get('summary')
  async summary(): Promise<UsageSummaryDto> {
    const ctx = getCurrentContext();
    const actor = ctx.actor!;
    const orgId = actor.orgId;

    const now = new Date();
    const monthStart = startOfMonth(now);
    const prevMonthStart = startOfMonth(addMonths(monthStart, -1));
    const sevenAgo = addDays(startOfDay(now), -6);
    const fourteenAgo = addDays(startOfDay(now), -13);

    const [mcp, api, aiTokens, conv, lat] = await Promise.all([
      this.mcpCallsTile(orgId, monthStart, prevMonthStart, monthStart, now),
      this.apiCallsTile(orgId, monthStart, prevMonthStart, monthStart, now),
      this.dailyCounterTile(orgId, 'ai_tokens_day', monthStart, prevMonthStart, monthStart, now),
      this.conversationsTile(orgId, monthStart, prevMonthStart, monthStart, now),
      this.latencyTile(orgId, sevenAgo, fourteenAgo, now),
    ]);

    return {
      mcpCalls: { ...mcp, period: 'month' },
      apiCalls: { ...api, period: 'month' },
      aiTokens: { ...aiTokens, period: 'month' },
      conversations: { ...conv, period: 'month' },
      avgLatencyMs: { ...lat, period: '7d' },
    };
  }

  @Get('ai-tokens')
  async aiTokens(
    @Query('period') period?: string,
    @Query('day') day?: string,
  ): Promise<AiTokensBreakdownDto> {
    return this.breakdown.aiTokens(parseUsagePeriod(period, 'month'), day);
  }

  @Get('calls')
  async calls(
    @Query('period') period?: string,
    @Query('day') day?: string,
  ): Promise<CallsBreakdownDto> {
    return this.breakdown.calls(parseUsagePeriod(period, 'month'), day);
  }

  @Get('latency')
  async latency(
    @Query('period') period?: string,
    @Query('day') day?: string,
  ): Promise<LatencyBreakdownDto> {
    return this.breakdown.latency(parseUsagePeriod(period, '7d'), day);
  }

  @Get('by-agent')
  async byAgent(@Query('days') daysRaw?: string): Promise<UsageByAgentDto> {
    const ctx = getCurrentContext();
    const actor = ctx.actor!;
    const orgId = actor.orgId;

    const days = clampDays(daysRaw, 30);
    const since = addDays(startOfDay(new Date()), -(days - 1));

    const rows = await ctx.db.execute<AgentAggRow>(sql`
      SELECT actor_type,
             actor_id,
             client_id,
             count(*)::int AS call_count,
             sum(duration_ms)::float8 AS total_ms,
             count(duration_ms)::int AS timed_count
      FROM audit_log
      WHERE org_id = ${orgId}
        AND tool IS NOT NULL
        AND actor_type <> 'system'
        AND created_at >= ${since.toISOString()}::timestamptz
      GROUP BY actor_type, actor_id, client_id
    `);

    const labels = await resolveAgentLabels(rows);

    const merged = new Map<string, { dto: AgentUsageDto; totalMs: number; timed: number }>();
    for (const row of rows) {
      const label = labels(row);
      const existing = merged.get(label.key);
      const entry = existing ?? {
        dto: {
          id: label.key,
          name: label.name,
          description: label.description,
          mcpCalls: 0,
          avgLatencyMs: null,
        },
        totalMs: 0,
        timed: 0,
      };
      entry.dto.mcpCalls += Number(row.call_count) || 0;
      entry.totalMs += Number(row.total_ms) || 0;
      entry.timed += Number(row.timed_count) || 0;
      if (!existing) merged.set(label.key, entry);
    }

    const items: AgentUsageDto[] = [...merged.values()]
      .map(({ dto, totalMs, timed }) => ({
        ...dto,
        avgLatencyMs: timed === 0 ? null : Math.round(totalMs / timed),
      }))
      .sort((a, b) => b.mcpCalls - a.mcpCalls || a.name.localeCompare(b.name));

    return { rangeDays: days, agents: items };
  }

  private mcpCallsTile(
    orgId: string,
    monthStart: Date,
    prevMonthStart: Date,
    sparkStart: Date,
    now: Date,
  ): Promise<UsageSummaryTile> {
    return this.dailyCounterTile(orgId, 'mcp_calls_day', monthStart, prevMonthStart, sparkStart, now);
  }

  private apiCallsTile(
    orgId: string,
    monthStart: Date,
    prevMonthStart: Date,
    sparkStart: Date,
    now: Date,
  ): Promise<UsageSummaryTile> {
    return this.dailyCounterTile(orgId, 'api_calls_day', monthStart, prevMonthStart, sparkStart, now);
  }

  private async dailyCounterTile(
    orgId: string,
    bucket: string,
    monthStart: Date,
    prevMonthStart: Date,
    sparkStart: Date,
    now: Date,
  ): Promise<UsageSummaryTile> {
    const ctx = getCurrentContext();
    const rows = await ctx.db.execute<DailyBigIntRow>(sql`
      SELECT to_char(date_trunc('day', window_start AT TIME ZONE 'UTC'), 'YYYY-MM-DD') AS day,
             sum(count)::bigint AS value
      FROM rate_limit_counters
      WHERE org_id = ${orgId}
        AND bucket = ${bucket}
        AND window_start >= ${prevMonthStart.toISOString()}::timestamptz
      GROUP BY 1
    `);
    const byDay = mapDailyRows(rows.map((r) => ({ day: r.day, value: Number(r.value) || 0 })));
    const monthKey = toUtcDateKey(monthStart);
    return {
      current: sumWhere(byDay, (k) => k >= monthKey),
      previous: sumWhere(byDay, (k) => k < monthKey),
      sparkline: dailySeries(byDay, sparkStart, now),
    };
  }

  private async conversationsTile(
    orgId: string,
    monthStart: Date,
    prevMonthStart: Date,
    sparkStart: Date,
    now: Date,
  ): Promise<UsageSummaryTile> {
    const ctx = getCurrentContext();
    const rows = await ctx.db.execute<DailyRow>(sql`
      SELECT to_char(date_trunc('day', created_at AT TIME ZONE 'UTC'), 'YYYY-MM-DD') AS day,
             count(*)::int AS value
      FROM conv_conversations
      WHERE org_id = ${orgId}
        AND unengaged = false
        AND created_at >= ${prevMonthStart.toISOString()}::timestamptz
      GROUP BY 1
    `);
    const byDay = mapDailyRows(rows);
    const monthKey = toUtcDateKey(monthStart);
    return {
      current: sumWhere(byDay, (k) => k >= monthKey),
      previous: sumWhere(byDay, (k) => k < monthKey),
      sparkline: dailySeries(byDay, sparkStart, now),
    };
  }

  private async latencyTile(
    orgId: string,
    windowStart: Date,
    prevWindowStart: Date,
    now: Date,
  ): Promise<UsageSummaryTile> {
    const ctx = getCurrentContext();
    const rows = await ctx.db.execute<DailyAvgRow>(sql`
      SELECT to_char(date_trunc('day', created_at AT TIME ZONE 'UTC'), 'YYYY-MM-DD') AS day,
             avg(duration_ms)::float8 AS avg_ms
      FROM audit_log
      WHERE org_id = ${orgId}
        AND tool IS NOT NULL
        AND duration_ms IS NOT NULL
        AND result = 'ok'
        AND created_at >= ${prevWindowStart.toISOString()}::timestamptz
      GROUP BY 1
    `);
    const byDay = new Map<string, number>();
    for (const r of rows) {
      if (r.avg_ms == null) continue;
      byDay.set(r.day, Math.round(Number(r.avg_ms)));
    }
    const windowKey = toUtcDateKey(windowStart);
    const sparkline = dailySeries(byDay, windowStart, now);
    const current = avgWhere(byDay, (k) => k >= windowKey);
    const previous = avgWhere(byDay, (k) => k < windowKey);
    return { current, previous, sparkline };
  }
}
