import { sql, type SQL } from 'drizzle-orm';
import { schema } from '@getmunin/db';
import { getCurrentContext } from '@getmunin/core';

export const CONTACT_REACH = [
  'reachable',
  'no_consent',
  'undeliverable',
  'unsubscribed',
  'do_not_contact',
] as const;
export type ContactReach = (typeof CONTACT_REACH)[number];

export const WAITING_ON = ['team', 'contact'] as const;
export type WaitingOn = (typeof WAITING_ON)[number];

export interface NextMove {
  waitingOn: WaitingOn;
  since: string;
  conversationId: string;
}

export interface ContactIdentity {
  id: string;
  endUserId: string | null;
  email: string | null;
  phone: string | null;
}

export function contactReachSql(): SQL<ContactReach> {
  const c = schema.crmContacts;
  return sql<ContactReach>`CASE
    WHEN ${c.unsubscribedAt} IS NOT NULL AND (NOT ${c.doNotContact} OR EXISTS (
      SELECT 1 FROM crm_activities ra
      WHERE ra.contact_id = ${c.id} AND (ra.metadata ? 'unsubscribe' OR ra.metadata ? 'optOut')
    )) THEN 'unsubscribed'
    WHEN ${c.doNotContact} THEN 'do_not_contact'
    WHEN EXISTS (
      SELECT 1 FROM crm_address_deliverability rd
      WHERE rd.org_id = ${c.orgId} AND rd.address = lower(btrim(${c.email})) AND rd.state = 'undeliverable'
    ) THEN 'undeliverable'
    WHEN ${c.consentLawfulBasis} IS NULL THEN 'no_consent'
    ELSE 'reachable'
  END`;
}

export function notMergedSql(): SQL {
  return sql`NOT (${schema.crmContacts.customFields} ? 'mergedInto')`;
}

export function conversationMatchSql(orgId: string, contact: ContactIdentity, alias: string): SQL {
  const col = (name: string) => sql.raw(`${alias}.${name}`);
  const byIdentity: SQL[] = [];
  if (contact.email) byIdentity.push(sql`lower(email) = lower(${contact.email})`);
  if (contact.phone) byIdentity.push(sql`phone = ${contact.phone}`);
  const matches: SQL[] = [];
  if (contact.endUserId) matches.push(sql`${col('end_user_id')} = ${contact.endUserId}`);
  if (byIdentity.length > 0) {
    matches.push(
      sql`${col('contact_id')} IN (SELECT id FROM conv_contacts WHERE org_id = ${orgId} AND (${sql.join(byIdentity, sql` OR `)}))`,
    );
  }
  if (matches.length === 0) return sql`false`;
  return sql`${col('org_id')} = ${orgId} AND (${sql.join(matches, sql` OR `)})`;
}

const OPEN_STATUSES = sql`('open', 'snoozed')`;

export async function nextMovesByContact(
  orgId: string,
  contactIds?: readonly string[],
): Promise<Map<string, NextMove>> {
  if (contactIds && contactIds.length === 0) return new Map();
  const ctx = getCurrentContext();
  const scope = contactIds
    ? sql`AND c.id IN (${sql.join(
        contactIds.map((id) => sql`${id}`),
        sql`, `,
      )})`
    : sql``;
  const rows = await ctx.db.execute<{
    contact_id: string;
    conversation_id: string;
    author_type: string;
    created_at: Date | string;
  }>(sql`
    WITH turns AS (
      SELECT DISTINCT ON (cv.id) cv.id AS conversation_id, cv.end_user_id,
             lower(cc.email) AS email, cc.phone, m.author_type, m.created_at
      FROM conv_conversations cv
      LEFT JOIN conv_contacts cc ON cc.id = cv.contact_id
      JOIN conv_messages m ON m.conversation_id = cv.id
      WHERE cv.org_id = ${orgId} AND cv.status IN ${OPEN_STATUSES}
        AND m.internal = false AND m.author_type <> 'system'
      ORDER BY cv.id, m.created_at DESC
    ),
    matched AS (
      SELECT c.id AS contact_id, t.conversation_id, t.author_type, t.created_at
      FROM crm_contacts c
      JOIN turns t ON (t.end_user_id IS NOT NULL AND t.end_user_id = c.end_user_id)
                   OR (t.email IS NOT NULL AND lower(c.email) = t.email)
                   OR (t.phone IS NOT NULL AND c.phone = t.phone)
      WHERE c.org_id = ${orgId} ${scope}
    )
    SELECT DISTINCT ON (contact_id) contact_id, conversation_id, author_type, created_at
    FROM matched
    ORDER BY contact_id,
             (author_type = 'end_user') DESC,
             CASE WHEN author_type = 'end_user' THEN created_at END ASC,
             created_at DESC
  `);
  const moves = new Map<string, NextMove>();
  for (const row of rows) {
    moves.set(row.contact_id, {
      waitingOn: row.author_type === 'end_user' ? 'team' : 'contact',
      since: new Date(row.created_at).toISOString(),
      conversationId: row.conversation_id,
    });
  }
  return moves;
}
