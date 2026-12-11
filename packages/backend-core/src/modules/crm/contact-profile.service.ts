import { Inject, Injectable } from '@nestjs/common';
import { schema } from '@getmunin/db';
import { getCurrentContext } from '@getmunin/core';
import { and, eq, sql, type SQL } from 'drizzle-orm';
import { CrmService, type ContactDto } from './crm.service.ts';
import { segmentMatchFilters } from './segment-filter.ts';
import { formatPhoneNumber } from '../../common/format-phone.ts';
import {
  contactReachSql,
  conversationMatchSql,
  nextMovesByContact,
  type ContactIdentity,
  type ContactReach,
  type NextMove,
} from './contact-match.ts';

export interface ContactProfileDto {
  contact: ContactDto;
  reach: ContactReach;
  nextMove: NextMove | null;
  mergedInto: { id: string; name: string | null } | null;
  duplicates: Array<{
    proposalId: string;
    otherId: string;
    otherName: string | null;
    otherEmail: string | null;
  }>;
  company: { id: string; name: string; domain: string | null } | null;
  owner: { id: string; name: string | null; email: string } | null;
  colleagues: Array<{ id: string; name: string | null; email: string | null; title: string | null }>;
  pendingProposals: Array<{ id: string; kind: string; subject: string | null; createdAt: string }>;
  segments: Array<{ id: string; name: string }>;
  journeys: Array<{
    enrollmentId: string;
    journeyId: string;
    journeyName: string;
    state: string;
    enteredAt: string;
    goalReachedAt: string | null;
    exitedAt: string | null;
    exitReason: string | null;
  }>;
  deals: Array<{
    id: string;
    name: string;
    stageName: string | null;
    winLoss: string | null;
    amountCents: number | null;
    currency: string | null;
    closedAt: string | null;
  }>;
  stats: {
    conversations: number;
    openConversations: number;
    latestConversationId: string | null;
    latestOpenConversationId: string | null;
    messagesFromContact: number;
    outreachSent: number;
    broadcastsReceived: number;
    pageViews30d: number;
    lastSeenAt: string | null;
    lastMessageAt: string | null;
  };
}

type ProfileCrm = Pick<CrmService, 'getContact' | 'getCompany' | 'listSegments'>;

function iso(value: Date | string | null): string | null {
  return value === null ? null : new Date(value).toISOString();
}

function mergedIntoId(contact: ContactDto): string | null {
  const value = contact.customFields['mergedInto'];
  return typeof value === 'string' && value.length > 0 ? value : null;
}

@Injectable()
export class ContactProfileService {
  constructor(@Inject(CrmService) private readonly crm: ProfileCrm) {}

  async getContactProfile(id: string): Promise<ContactProfileDto> {
    const ctx = getCurrentContext();
    const orgId = ctx.actor!.orgId;
    const contact = await this.crm.getContact(id);
    const identity: ContactIdentity = {
      id,
      endUserId: contact.endUserId,
      email: contact.email,
      phone: contact.phone,
    };
    const keeperId = mergedIntoId(contact);

    const [
      reach,
      moves,
      mergedInto,
      duplicates,
      company,
      owner,
      colleagues,
      pendingProposals,
      segments,
      journeys,
      deals,
      stats,
    ] = await Promise.all([
      this.reach(id),
      nextMovesByContact(orgId, [id]),
      keeperId ? this.contactName(keeperId) : Promise.resolve(null),
      this.duplicates(orgId, id),
      contact.companyId
        ? this.crm.getCompany(contact.companyId).catch(() => null)
        : Promise.resolve(null),
      contact.ownerUserId
        ? ctx.db.execute<{ id: string; name: string | null; email: string }>(
            sql`SELECT u.id, u.name, u.email FROM users u WHERE u.id = ${contact.ownerUserId} LIMIT 1`,
          )
        : Promise.resolve([]),
      contact.companyId
        ? ctx.db.execute<{ id: string; name: string | null; email: string | null; title: string | null }>(sql`
            SELECT c.id, c.name, c.email, c.title
            FROM crm_contacts c
            WHERE c.org_id = ${orgId} AND c.company_id = ${contact.companyId} AND c.id <> ${id}
              AND NOT (c.custom_fields ? 'mergedInto')
            ORDER BY c.name NULLS LAST, c.id
            LIMIT 8
          `)
        : Promise.resolve([]),
      ctx.db.execute<{ id: string; kind: string; draft_subject: string | null; created_at: Date | string }>(sql`
        SELECT p.id, p.kind, p.draft_subject, p.created_at
        FROM outreach_proposals p
        WHERE p.org_id = ${orgId} AND p.contact_id = ${id} AND p.status = 'pending'
        ORDER BY p.created_at DESC
        LIMIT 5
      `),
      this.memberSegments(id),
      ctx.db.execute<{
        enrollment_id: string;
        journey_id: string;
        journey_name: string;
        state: string;
        entered_at: Date | string;
        goal_reached_at: Date | string | null;
        exited_at: Date | string | null;
        exit_reason: string | null;
      }>(sql`
        SELECT e.id AS enrollment_id, e.journey_id, j.name AS journey_name, e.state,
               e.entered_at, e.goal_reached_at, e.exited_at, e.exit_reason
        FROM journey_enrollments e
        JOIN journeys j ON j.id = e.journey_id
        WHERE e.org_id = ${orgId} AND e.contact_id = ${id}
        ORDER BY e.entered_at DESC
        LIMIT 20
      `),
      ctx.db.execute<{
        id: string;
        name: string;
        stage_name: string | null;
        win_loss: string | null;
        amount_cents: string | number | null;
        currency: string | null;
        closed_at: Date | string | null;
      }>(sql`
        SELECT d.id, d.name, s.name AS stage_name, s.win_loss, d.amount_cents, d.currency, d.closed_at
        FROM crm_deals d
        LEFT JOIN crm_stages s ON s.id = d.stage_id
        WHERE d.org_id = ${orgId} AND d.primary_contact_id = ${id}
        ORDER BY d.created_at DESC
        LIMIT 20
      `),
      this.stats(orgId, identity),
    ]);

    return {
      contact,
      reach,
      nextMove: moves.get(id) ?? null,
      mergedInto,
      duplicates,
      company: company ? { id: company.id, name: company.name, domain: company.domain } : null,
      owner: owner[0] ? { id: owner[0].id, name: owner[0].name, email: owner[0].email } : null,
      colleagues: colleagues.map((r) => ({ id: r.id, name: r.name, email: r.email, title: r.title })),
      pendingProposals: pendingProposals.map((r) => ({
        id: r.id,
        kind: r.kind,
        subject: r.draft_subject,
        createdAt: iso(r.created_at)!,
      })),
      segments,
      journeys: journeys.map((r) => ({
        enrollmentId: r.enrollment_id,
        journeyId: r.journey_id,
        journeyName: r.journey_name,
        state: r.state,
        enteredAt: iso(r.entered_at)!,
        goalReachedAt: iso(r.goal_reached_at),
        exitedAt: iso(r.exited_at),
        exitReason: r.exit_reason,
      })),
      deals: deals.map((r) => ({
        id: r.id,
        name: r.name,
        stageName: r.stage_name,
        winLoss: r.win_loss,
        amountCents: r.amount_cents === null ? null : Number(r.amount_cents),
        currency: r.currency,
        closedAt: iso(r.closed_at),
      })),
      stats,
    };
  }

  private async reach(id: string): Promise<ContactReach> {
    const ctx = getCurrentContext();
    const rows = await ctx.db
      .select({ reach: contactReachSql() })
      .from(schema.crmContacts)
      .where(eq(schema.crmContacts.id, id))
      .limit(1);
    return rows[0]?.reach ?? 'no_consent';
  }

  private async contactName(id: string): Promise<{ id: string; name: string | null } | null> {
    const ctx = getCurrentContext();
    const rows = await ctx.db
      .select({
        id: schema.crmContacts.id,
        name: sql<string | null>`coalesce(nullif(btrim(${schema.crmContacts.name}), ''), ${schema.crmContacts.email})`,
        phone: schema.crmContacts.phone,
      })
      .from(schema.crmContacts)
      .where(eq(schema.crmContacts.id, id))
      .limit(1);
    const row = rows[0];
    if (!row) return null;
    return { id: row.id, name: row.name ?? (row.phone ? formatPhoneNumber(row.phone) : null) };
  }

  private async duplicates(orgId: string, id: string): Promise<ContactProfileDto['duplicates']> {
    const ctx = getCurrentContext();
    const rows = await ctx.db.execute<{
      proposal_id: string;
      other_id: string;
      other_name: string | null;
      other_email: string | null;
    }>(sql`
      SELECT p.id AS proposal_id, o.id AS other_id, o.name AS other_name, o.email AS other_email
      FROM crm_merge_proposals p
      JOIN crm_contacts o
        ON o.id = CASE WHEN p.contact_a_id = ${id} THEN p.contact_b_id ELSE p.contact_a_id END
      WHERE p.org_id = ${orgId} AND p.status = 'pending'
        AND (p.contact_a_id = ${id} OR p.contact_b_id = ${id})
      ORDER BY p.created_at DESC
      LIMIT 5
    `);
    return rows.map((r) => ({
      proposalId: r.proposal_id,
      otherId: r.other_id,
      otherName: r.other_name,
      otherEmail: r.other_email,
    }));
  }

  private async memberSegments(contactId: string): Promise<Array<{ id: string; name: string }>> {
    const segments = await this.crm.listSegments();
    if (segments.length === 0) return [];
    const ctx = getCurrentContext();
    const columns: Record<string, SQL<boolean>> = {};
    segments.forEach((segment, index) => {
      const match = and(...segmentMatchFilters(segment.filterDefinition)) ?? sql`true`;
      columns[`s${index}`] = sql<boolean>`coalesce((${match}), false)`;
    });
    const rows = await ctx.db
      .select(columns)
      .from(schema.crmContacts)
      .where(eq(schema.crmContacts.id, contactId))
      .limit(1);
    const row = rows[0];
    if (!row) return [];
    return segments
      .filter((_, index) => row[`s${index}`] === true)
      .map((segment) => ({ id: segment.id, name: segment.name }));
  }

  private async stats(orgId: string, contact: ContactIdentity): Promise<ContactProfileDto['stats']> {
    const ctx = getCurrentContext();
    const eu = contact.endUserId;
    const visitorScope = (alias: string) =>
      eu === null
        ? sql`false`
        : sql`${sql.raw(alias)}.org_id = ${orgId} AND (${sql.raw(alias)}.end_user_id = ${eu} OR ${sql.raw(alias)}.visitor_id IN (SELECT visitor_id FROM analytics_visitor_identities WHERE org_id = ${orgId} AND end_user_id = ${eu}))`;
    const match = conversationMatchSql(orgId, contact, 'cv');
    const rows = await ctx.db.execute<{
      conversations: number;
      open_conversations: number;
      latest_conversation_id: string | null;
      latest_open_conversation_id: string | null;
      messages_from_contact: number;
      last_message_at: Date | string | null;
      outreach_sent: number;
      broadcasts_received: number;
      page_views_30d: number;
      last_seen_at: Date | string | null;
    }>(sql`
      WITH cvs AS (
        SELECT cv.id, cv.status, cv.last_message_at, cv.created_at
        FROM conv_conversations cv
        WHERE ${match}
      )
      SELECT
        (SELECT count(*)::int FROM cvs) AS conversations,
        (SELECT count(*)::int FROM cvs WHERE status IN ('open', 'snoozed')) AS open_conversations,
        (SELECT id FROM cvs ORDER BY last_message_at DESC NULLS LAST, created_at DESC LIMIT 1) AS latest_conversation_id,
        (SELECT id FROM cvs WHERE status IN ('open', 'snoozed')
          ORDER BY last_message_at DESC NULLS LAST, created_at DESC LIMIT 1) AS latest_open_conversation_id,
        (SELECT count(*)::int FROM conv_messages m
          WHERE m.conversation_id IN (SELECT id FROM cvs) AND m.author_type = 'end_user') AS messages_from_contact,
        (SELECT max(last_message_at) FROM cvs) AS last_message_at,
        (SELECT count(*)::int FROM outreach_proposals
          WHERE org_id = ${orgId} AND contact_id = ${contact.id} AND sent_at IS NOT NULL) AS outreach_sent,
        (SELECT count(*)::int FROM outreach_broadcast_recipients
          WHERE org_id = ${orgId} AND contact_id = ${contact.id} AND sent_at IS NOT NULL) AS broadcasts_received,
        (SELECT count(*)::int FROM analytics_view_events v
          WHERE ${visitorScope('v')} AND v.created_at > NOW() - interval '30 days') AS page_views_30d,
        (SELECT max(v.created_at) FROM analytics_view_events v WHERE ${visitorScope('v')}) AS last_seen_at
    `);
    const r = rows[0]!;
    return {
      conversations: r.conversations,
      openConversations: r.open_conversations,
      latestConversationId: r.latest_conversation_id,
      latestOpenConversationId: r.latest_open_conversation_id,
      messagesFromContact: r.messages_from_contact,
      outreachSent: r.outreach_sent,
      broadcastsReceived: r.broadcasts_received,
      pageViews30d: r.page_views_30d,
      lastSeenAt: iso(r.last_seen_at),
      lastMessageAt: iso(r.last_message_at),
    };
  }
}
