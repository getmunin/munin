import { Inject, Injectable } from '@nestjs/common';
import { getCurrentContext } from '@getmunin/core';
import { sql, type SQL } from 'drizzle-orm';
import { CrmService } from './crm.service.ts';
import { CrmInvalidError } from './crm.errors.ts';
import { conversationMatchSql, type ContactIdentity } from './contact-match.ts';
import { decodeTimelineCursor, encodeTimelineCursor } from './contact-cursor.ts';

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

export interface ContactTimelineQuery {
  contactId: string;
  before?: string;
  limit?: number;
  actor?: TimelineActor;
}

type TimelineCrm = Pick<CrmService, 'getContact'>;

const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 100;

function clamp(value: number | undefined): number {
  if (value === undefined || !Number.isFinite(value) || value <= 0) return DEFAULT_LIMIT;
  return Math.min(Math.floor(value), MAX_LIMIT);
}

function fixed(actor: TimelineActor): SQL {
  return sql`${actor}::text`;
}

@Injectable()
export class ContactTimelineService {
  constructor(@Inject(CrmService) private readonly crm: TimelineCrm) {}

  async getContactTimeline(input: ContactTimelineQuery): Promise<ContactTimelinePage> {
    const ctx = getCurrentContext();
    const orgId = ctx.actor!.orgId;
    const limit = clamp(input.limit);
    const cursor = input.before ? decodeTimelineCursor(input.before) : null;
    if (input.before && !cursor) {
      throw new CrmInvalidError('cursor is not valid', { code: 'crm_invalid_cursor' });
    }
    const contact = await this.crm.getContact(input.contactId);
    const identity: ContactIdentity = {
      id: contact.id,
      endUserId: contact.endUserId,
      email: contact.email,
      phone: contact.phone,
    };
    const id = contact.id;
    const eu = contact.endUserId;

    const branches: Array<{ select: SQL; actor: SQL }> = [
      {
        actor: fixed('system'),
        select: sql`SELECT 'contact_created'::text, c.created_at, 'contact_created:' || c.id, c.id,
                           NULL::text, NULL::text, NULL::text, NULL::int
                    FROM crm_contacts c WHERE c.org_id = ${orgId} AND c.id = ${id}`,
      },
      {
        actor: fixed('contact'),
        select: sql`SELECT 'consent_given', c.consent_given_at, 'consent_given:' || c.id, c.id, NULL,
                           c.consent_source, c.consent_lawful_basis, NULL
                    FROM crm_contacts c
                    WHERE c.org_id = ${orgId} AND c.id = ${id} AND c.consent_given_at IS NOT NULL
                      AND NOT EXISTS (SELECT 1 FROM crm_activities a
                        WHERE a.org_id = ${orgId} AND a.contact_id = c.id AND a.metadata->'consent' IS NOT NULL)`,
      },
      {
        actor: fixed('contact'),
        select: sql`SELECT 'consent_given', a.created_at, 'consent_given:' || a.id, a.id, NULL,
                           a.metadata->'consent'->>'source', a.metadata->'consent'->>'lawfulBasis', NULL
                    FROM crm_activities a
                    WHERE a.org_id = ${orgId} AND a.contact_id = ${id} AND a.metadata->'consent' IS NOT NULL`,
      },
      {
        actor: fixed('contact'),
        select: sql`SELECT 'unsubscribed', c.unsubscribed_at, 'unsubscribed:' || c.id, c.id, NULL, NULL, NULL, NULL
                    FROM crm_contacts c
                    WHERE c.org_id = ${orgId} AND c.id = ${id} AND c.unsubscribed_at IS NOT NULL`,
      },
      {
        actor: fixed('team'),
        select: sql`SELECT 'activity', a.created_at, 'activity:' || a.id, a.id, a.subject, left(a.body, 280), a.type, NULL
                    FROM crm_activities a
                    WHERE a.org_id = ${orgId} AND a.contact_id = ${id} AND a.metadata->'consent' IS NULL`,
      },
      {
        actor: fixed('team'),
        select: sql`SELECT 'outreach_sent', p.sent_at, 'outreach_sent:' || p.id, p.conversation_id, p.draft_subject,
                           COALESCE(j.name, oc.name), p.kind, NULL
                    FROM outreach_proposals p
                    LEFT JOIN journeys j ON j.id = p.journey_id
                    LEFT JOIN outreach_campaigns oc ON oc.id = p.campaign_id
                    WHERE p.org_id = ${orgId} AND p.contact_id = ${id} AND p.sent_at IS NOT NULL`,
      },
      {
        actor: fixed('team'),
        select: sql`SELECT 'broadcast', r.sent_at, 'broadcast:' || r.id, r.conversation_id, b.subject, b.name, r.status, NULL
                    FROM outreach_broadcast_recipients r
                    JOIN outreach_broadcasts b ON b.id = r.broadcast_id
                    WHERE r.org_id = ${orgId} AND r.contact_id = ${id} AND r.sent_at IS NOT NULL`,
      },
      {
        actor: fixed('system'),
        select: sql`SELECT 'journey_entered', e.entered_at, 'journey_entered:' || e.id, e.journey_id, j.name, NULL, e.state, NULL
                    FROM journey_enrollments e JOIN journeys j ON j.id = e.journey_id
                    WHERE e.org_id = ${orgId} AND e.contact_id = ${id}`,
      },
      {
        actor: fixed('contact'),
        select: sql`SELECT 'journey_goal', e.goal_reached_at, 'journey_goal:' || e.id, e.journey_id, j.name, NULL, e.state, NULL
                    FROM journey_enrollments e JOIN journeys j ON j.id = e.journey_id
                    WHERE e.org_id = ${orgId} AND e.contact_id = ${id} AND e.goal_reached_at IS NOT NULL`,
      },
      {
        actor: fixed('system'),
        select: sql`SELECT 'journey_exited', e.exited_at, 'journey_exited:' || e.id, e.journey_id, j.name, e.exit_reason, e.state, NULL
                    FROM journey_enrollments e JOIN journeys j ON j.id = e.journey_id
                    WHERE e.org_id = ${orgId} AND e.contact_id = ${id} AND e.exited_at IS NOT NULL`,
      },
      {
        actor: fixed('system'),
        select: sql`SELECT 'deal_opened', d.created_at, 'deal_opened:' || d.id, d.id, d.name, s.name, s.win_loss, NULL
                    FROM crm_deals d LEFT JOIN crm_stages s ON s.id = d.stage_id
                    WHERE d.org_id = ${orgId} AND d.primary_contact_id = ${id}`,
      },
      {
        actor: fixed('system'),
        select: sql`SELECT 'deal_closed', d.closed_at, 'deal_closed:' || d.id, d.id, d.name, s.name, s.win_loss, NULL
                    FROM crm_deals d LEFT JOIN crm_stages s ON s.id = d.stage_id
                    WHERE d.org_id = ${orgId} AND d.primary_contact_id = ${id} AND d.closed_at IS NOT NULL`,
      },
      {
        actor: fixed('contact'),
        select: sql`SELECT 'product_event', max(pe.occurred_at),
                           'product_event:' || pe.name || ':' || to_char(date_trunc('day', pe.occurred_at), 'YYYY-MM-DD'),
                           NULL, pe.name, NULL, NULL, count(*)::int
                    FROM analytics_product_events pe
                    WHERE pe.org_id = ${orgId} AND pe.contact_id = ${id}
                    GROUP BY pe.name, date_trunc('day', pe.occurred_at)`,
      },
      {
        actor: sql`CASE WHEN coalesce(b.count, 0) > 0 THEN 'contact' ELSE 'team' END`,
        select: sql`SELECT 'conversation', cv.created_at, 'conversation:' || cv.id, cv.id, cv.subject, ch.type, cv.status,
                           (SELECT count(*)::int FROM conv_messages m
                             WHERE m.conversation_id = cv.id AND m.author_type = 'end_user')
                    FROM conv_conversations cv JOIN conv_channels ch ON ch.id = cv.channel_id
                    WHERE ${conversationMatchSql(orgId, identity, 'cv')}`,
      },
    ];
    if (eu) {
      branches.push({
        actor: fixed('contact'),
        select: sql`SELECT 'web_visits', max(v.created_at),
                           'web_visits:' || to_char(date_trunc('day', v.created_at), 'YYYY-MM-DD'),
                           NULL, NULL, mode() WITHIN GROUP (ORDER BY v.path), NULL, count(*)::int
                    FROM analytics_view_events v
                    WHERE v.org_id = ${orgId}
                      AND (v.end_user_id = ${eu} OR v.visitor_id IN (
                        SELECT visitor_id FROM analytics_visitor_identities
                        WHERE org_id = ${orgId} AND end_user_id = ${eu}))
                    GROUP BY date_trunc('day', v.created_at)`,
      });
    }

    const take = limit + 1;
    const parts = branches.map(({ select, actor }) => {
      const conditions: SQL[] = [sql`b.at IS NOT NULL`];
      if (cursor) {
        conditions.push(
          sql`(date_trunc('milliseconds', b.at), b.key) < (${cursor.at}::timestamptz, ${cursor.key}::text)`,
        );
      }
      if (input.actor) conditions.push(sql`(${actor}) = ${input.actor}`);
      return sql`(SELECT b.kind::text AS kind, date_trunc('milliseconds', b.at) AS at, b.key::text AS key,
                         b.ref_id::text AS ref_id, b.title::text AS title, b.detail::text AS detail,
                         b.status::text AS status, b.count::int AS count, (${actor})::text AS actor
                  FROM (${select}) AS b(kind, at, key, ref_id, title, detail, status, count)
                  WHERE ${sql.join(conditions, sql` AND `)}
                  ORDER BY 2 DESC, 3 DESC
                  LIMIT ${take})`;
    });

    const rows = await ctx.db.execute<{
      kind: ContactTimelineKind;
      at: Date | string;
      key: string;
      ref_id: string | null;
      title: string | null;
      detail: string | null;
      status: string | null;
      count: number | null;
      actor: TimelineActor;
    }>(sql`
      SELECT * FROM (${sql.join(parts, sql` UNION ALL `)}) t
      ORDER BY t.at DESC, t.key DESC
      LIMIT ${take}
    `);

    const items: ContactTimelineItem[] = rows.slice(0, limit).map((r) => ({
      key: r.key,
      kind: r.kind,
      actor: r.actor,
      at: new Date(r.at).toISOString(),
      refId: r.ref_id,
      title: r.title,
      detail: r.detail,
      status: r.status,
      count: r.count,
    }));
    const last = items[items.length - 1];
    return {
      items,
      nextCursor:
        rows.length > limit && last ? encodeTimelineCursor({ at: last.at, key: last.key }) : null,
    };
  }
}
