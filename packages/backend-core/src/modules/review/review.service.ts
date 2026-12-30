import { Inject, Injectable, Optional } from '@nestjs/common';
import { getCurrentContext } from '@getmunin/core';
import { schema } from '@getmunin/db';
import { and, eq, isNotNull, sql, type SQL } from 'drizzle-orm';
import type { PgTable } from 'drizzle-orm/pg-core';
import {
  KbService,
  type CurationCandidateSummary,
  type CurationDecisionDto,
} from '../kb/kb.service.ts';
import { CrmService, type MergeProposalDto } from '../crm/crm.service.ts';
import { OutreachService, type ProposalSummaryDto } from '../outreach/outreach.service.ts';
import {
  OutreachBroadcastsService,
  type BroadcastSummaryDto,
} from '../outreach/outreach-broadcasts.service.ts';
import {
  CmsService,
  type CmsDraftEntrySummary,
  type CmsScheduledEntrySummary,
} from '../cms/cms.service.ts';
import { FeedbackService, type FeedbackOutboxDto } from '../feedback/feedback.service.ts';
import { SocialService, type SocialDraftDto } from '../social/social.service.ts';
import {
  type DecidedCursor,
  type ReviewDecisionActor,
  type ReviewDecisionOutcome,
  type ReviewProducedRef,
  type ReviewOrder,
} from '../../common/review-decision.ts';

export const REVIEW_DEFAULT_LIMIT = 50;

export type ReviewKind = 'kb' | 'crm' | 'outreach' | 'broadcast' | 'cms' | 'feedback' | 'social';
export type ReviewState = 'waiting' | 'scheduled' | 'decided';

export interface ReviewDecidedFields {
  outcome: ReviewDecisionOutcome;
  reason: string | null;
  decidedBy: ReviewDecisionActor;
  producedRef: ReviewProducedRef | null;
}

type Item<K extends ReviewKind, Raw> = {
  kind: K;
  state: ReviewState;
  id: string;
  at: string;
  raw: Raw;
} & Partial<ReviewDecidedFields>;

export type ReviewItem =
  | Item<'kb', CurationCandidateSummary | CurationDecisionDto>
  | Item<'crm', MergeProposalDto>
  | Item<'outreach', ProposalSummaryDto>
  | Item<'broadcast', BroadcastSummaryDto>
  | Item<'cms', CmsDraftEntrySummary>
  | Item<'feedback', FeedbackOutboxDto>
  | Item<'social', SocialDraftDto>;

export interface DecidedPage {
  items: ReviewItem[];
  nextCursor: DecidedCursor | null;
}

export interface ReviewSnapshot {
  kb: CurationCandidateSummary[];
  crm: MergeProposalDto[];
  outreach: ProposalSummaryDto[];
  outreachScheduled: ProposalSummaryDto[];
  broadcast: BroadcastSummaryDto[];
  broadcastScheduled: BroadcastSummaryDto[];
  cms: CmsDraftEntrySummary[];
  cmsScheduled: CmsScheduledEntrySummary[];
  feedback?: FeedbackOutboxDto[];
  social: SocialDraftDto[];
}

export interface ReviewQueue {
  waiting: ReviewItem[];
  waitingTotal: number;
  waitingHasMore: boolean;
  scheduled: ReviewItem[];
  scheduledTotal: number;
  scheduledHasMore: boolean;
}

function millis(iso: string): number {
  const parsed = new Date(iso).getTime();
  return Number.isNaN(parsed) ? 0 : parsed;
}

@Injectable()
export class ReviewService {
  constructor(
    private readonly kb: KbService,
    private readonly crm: CrmService,
    private readonly outreach: OutreachService,
    private readonly broadcasts: OutreachBroadcastsService,
    private readonly cms: CmsService,
    private readonly social: SocialService,
    @Optional() @Inject(FeedbackService) private readonly feedback: FeedbackService | null = null,
  ) {}

  async readSnapshot(
    limit: number = REVIEW_DEFAULT_LIMIT,
    order: ReviewOrder = 'newest',
  ): Promise<ReviewSnapshot> {
    const [
      kb,
      crm,
      outreach,
      outreachScheduled,
      broadcast,
      broadcastScheduled,
      cms,
      cmsScheduled,
      social,
      feedback,
    ] = await Promise.all([
        this.kb.listCurationCandidates(limit, order),
        this.crm.listMergeProposals({ status: 'pending', limit, order }),
        this.outreach.listProposals({ status: 'pending', limit, order }),
        this.outreach.listProposals({ status: 'approved', limit }),
        this.broadcasts.listBroadcasts({ status: 'pending', limit, order }),
        this.broadcasts.listBroadcasts({ status: 'approved', limit }),
        this.cms.listDraftEntries(limit, order),
        this.cms.listScheduledEntries(limit),
        this.social.listDrafts({ status: 'pending', limit, order }),
        this.feedback ? this.feedback.listPending() : Promise.resolve(undefined),
      ]);

    return {
      kb,
      crm,
      outreach,
      outreachScheduled,
      broadcast,
      broadcastScheduled,
      cms,
      cmsScheduled,
      social,
      ...(feedback ? { feedback } : {}),
    };
  }

  async readQueue(input: { limit: number; order: ReviewOrder }): Promise<ReviewQueue> {
    const [snapshot, waitingTotal, scheduledTotal] = await Promise.all([
      this.readSnapshot(input.limit + 1, input.order),
      this.countWaiting(),
      this.countScheduled(),
    ]);
    const waiting = firstDecisions(
      this.selectWaiting(snapshot, input.order),
      input.limit,
      input.order,
    );
    const scheduled = this.selectScheduled(snapshot);

    return {
      waiting: waiting.items,
      waitingTotal,
      waitingHasMore: waiting.hasMore,
      scheduled: scheduled.slice(0, input.limit),
      scheduledTotal,
      scheduledHasMore: scheduled.length > input.limit,
    };
  }

  async countWaiting(): Promise<number> {
    const counts = await Promise.all([
      countRows(
        schema.kbDocuments,
        sql`${schema.kbDocuments.tags} @> ${JSON.stringify(['candidate'])}::jsonb`,
      ),
      countRows(schema.crmMergeProposals, eq(schema.crmMergeProposals.status, 'pending')),
      countRows(schema.outreachProposals, eq(schema.outreachProposals.status, 'pending')),
      countRows(schema.outreachBroadcasts, eq(schema.outreachBroadcasts.status, 'pending')),
      countRows(
        schema.cmsEntries,
        eq(schema.cmsEntries.status, 'draft'),
        sql`distinct ${schema.cmsEntries.translationGroupId}`,
      ),
      countRows(schema.socialPostDrafts, eq(schema.socialPostDrafts.status, 'pending')),
      this.feedback
        ? countRows(schema.feedbackOutbox, eq(schema.feedbackOutbox.status, 'pending'))
        : 0,
    ]);
    return counts.reduce((sum, n) => sum + n, 0);
  }

  async countScheduled(): Promise<number> {
    const counts = await Promise.all([
      countRows(
        schema.outreachProposals,
        and(
          eq(schema.outreachProposals.status, 'approved'),
          isNotNull(schema.outreachProposals.scheduledSendAt),
        ),
      ),
      countRows(schema.outreachBroadcasts, eq(schema.outreachBroadcasts.status, 'approved')),
      countRows(
        schema.cmsEntries,
        and(eq(schema.cmsEntries.status, 'scheduled'), isNotNull(schema.cmsEntries.scheduledAt)),
      ),
    ]);
    return counts.reduce((sum, n) => sum + n, 0);
  }

  hasPendingItems(snapshot: ReviewSnapshot): boolean {
    return (
      snapshot.kb.length > 0 ||
      snapshot.crm.length > 0 ||
      snapshot.outreach.length > 0 ||
      snapshot.broadcast.length > 0 ||
      snapshot.broadcastScheduled.length > 0 ||
      snapshot.cms.length > 0 ||
      snapshot.cmsScheduled.length > 0 ||
      snapshot.social.length > 0 ||
      (snapshot.feedback?.length ?? 0) > 0 ||
      snapshot.outreachScheduled.some((proposal) => proposal.scheduledSendAt !== null)
    );
  }

  async listWaiting(limit: number = REVIEW_DEFAULT_LIMIT): Promise<ReviewItem[]> {
    return this.selectWaiting(await this.readSnapshot(limit));
  }

  async listScheduled(limit: number = REVIEW_DEFAULT_LIMIT): Promise<ReviewItem[]> {
    return this.selectScheduled(await this.readSnapshot(limit));
  }

  selectWaiting(snapshot: ReviewSnapshot, order: ReviewOrder = 'newest'): ReviewItem[] {
    const items: ReviewItem[] = [
      ...snapshot.kb.map<ReviewItem>((raw) => ({
        kind: 'kb',
        state: 'waiting',
        id: raw.id,
        at: raw.updatedAt,
        raw,
      })),
      ...snapshot.crm.map<ReviewItem>((raw) => ({
        kind: 'crm',
        state: 'waiting',
        id: raw.id,
        at: raw.createdAt,
        raw,
      })),
      ...snapshot.outreach.map<ReviewItem>((raw) => ({
        kind: 'outreach',
        state: 'waiting',
        id: raw.id,
        at: raw.createdAt,
        raw,
      })),
      ...snapshot.broadcast.map<ReviewItem>((raw) => ({
        kind: 'broadcast',
        state: 'waiting',
        id: raw.id,
        at: raw.updatedAt,
        raw,
      })),
      ...snapshot.cms.map<ReviewItem>((raw) => ({
        kind: 'cms',
        state: 'waiting',
        id: raw.id,
        at: raw.updatedAt,
        raw,
      })),
      ...(snapshot.feedback ?? []).map<ReviewItem>((raw) => ({
        kind: 'feedback',
        state: 'waiting',
        id: raw.id,
        at: raw.createdAt,
        raw,
      })),
      ...snapshot.social.map<ReviewItem>((raw) => ({
        kind: 'social',
        state: 'waiting',
        id: raw.id,
        at: raw.createdAt,
        raw,
      })),
    ];
    const direction = order === 'oldest' ? 1 : -1;
    return items.sort((a, b) => direction * (millis(a.at) - millis(b.at)));
  }

  async listDecided(input: {
    cursor?: DecidedCursor;
    limit?: number;
  }): Promise<DecidedPage> {
    const limit = Math.min(Math.max(input.limit ?? REVIEW_DEFAULT_LIMIT, 1), 200);
    const query = { ...(input.cursor ? { cursor: input.cursor } : {}), limit: limit + 1 };

    const [kb, crm, outreach, broadcast, cms, social, feedback] = await Promise.all([
      this.kb.listDecided(query),
      this.crm.listDecided(query),
      this.outreach.listDecided(query),
      this.broadcasts.listDecided(query),
      this.cms.listDecided(query),
      this.social.listDecided(query),
      this.feedback ? this.feedback.listDecided(query) : Promise.resolve([]),
    ]);

    const merged: ReviewItem[] = [
      ...kb.map((d) => decidedItem('kb', d)),
      ...crm.map((d) => decidedItem('crm', d)),
      ...outreach.map((d) => decidedItem('outreach', d)),
      ...broadcast.map((d) => decidedItem('broadcast', d)),
      ...cms.map((d) => decidedItem('cms', d)),
      ...social.map((d) => decidedItem('social', d)),
      ...feedback.map((d) => decidedItem('feedback', d)),
    ].sort((a, b) => millis(b.at) - millis(a.at) || (a.id < b.id ? 1 : -1));

    const items = merged.slice(0, limit);
    const last = items[items.length - 1];
    return {
      items,
      nextCursor:
        merged.length > limit && last ? { decidedAt: last.at, id: last.id } : null,
    };
  }

  selectScheduled(snapshot: ReviewSnapshot): ReviewItem[] {
    const items: ReviewItem[] = [
      ...snapshot.outreachScheduled.flatMap<ReviewItem>((raw) =>
        raw.scheduledSendAt
          ? [{ kind: 'outreach', state: 'scheduled', id: raw.id, at: raw.scheduledSendAt, raw }]
          : [],
      ),
      ...snapshot.broadcastScheduled.map<ReviewItem>((raw) => ({
        kind: 'broadcast',
        state: 'scheduled',
        id: raw.id,
        at: raw.scheduledSendAt ?? raw.decidedAt ?? raw.updatedAt,
        raw,
      })),
      ...snapshot.cmsScheduled.map<ReviewItem>((raw) => ({
        kind: 'cms',
        state: 'scheduled',
        id: raw.id,
        at: raw.scheduledAt,
        raw,
      })),
    ];
    return items.sort((a, b) => millis(a.at) - millis(b.at));
  }
}

function decidedItem<K extends ReviewKind, Raw>(
  kind: K,
  decision: { id: string; decidedAt: string; raw: Raw } & ReviewDecidedFields,
): Item<K, Raw> {
  return {
    kind,
    state: 'decided',
    id: decision.id,
    at: decision.decidedAt,
    outcome: decision.outcome,
    reason: decision.reason,
    decidedBy: decision.decidedBy,
    producedRef: decision.producedRef,
    raw: decision.raw,
  };
}

async function countRows(
  table: PgTable,
  where: SQL | undefined,
  counted: SQL = sql`*`,
): Promise<number> {
  const [row] = await getCurrentContext()
    .db.select({ n: sql<number>`count(${counted})::int` })
    .from(table)
    .where(where);
  return row?.n ?? 0;
}

function decisionKey(item: ReviewItem): string {
  return item.kind === 'cms' ? `cms:${item.raw.translationGroupId}` : `${item.kind}:${item.id}`;
}

function firstDecisions(
  items: ReviewItem[],
  limit: number,
  order: ReviewOrder,
): { items: ReviewItem[]; hasMore: boolean } {
  const waitingSince = new Map<string, number>();
  for (const item of items) {
    const key = decisionKey(item);
    waitingSince.set(key, Math.min(waitingSince.get(key) ?? Infinity, millis(item.at)));
  }
  const direction = order === 'oldest' ? 1 : -1;
  const ordered = [...waitingSince].sort(([, a], [, b]) => direction * (a - b));
  const kept = new Set(ordered.slice(0, limit).map(([key]) => key));
  return {
    items: items.filter((item) => kept.has(decisionKey(item))),
    hasMore: ordered.length > limit,
  };
}
