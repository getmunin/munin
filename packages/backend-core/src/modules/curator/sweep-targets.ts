import { schema, type Db, type Tx } from '@getmunin/db';
import { and, eq, isNotNull, sql, type SQL } from 'drizzle-orm';
import { CrmInvalidError } from '../crm/crm.errors.ts';
import { OUTREACH_ELIGIBILITY_FLOOR, segmentMatchFilters } from '../crm/segment-filter.ts';
import { buildKbSweepPrompt } from './kb-sweep-prompt.ts';

export const KB_REVIEW_SKILL_URI = 'skill://kb/review-content';
export const CRM_HYGIENE_DEDUPE_KEY = 'crm-hygiene:scheduled';
export const KB_SWEEP_WINDOW_DAYS = 7;
export const KB_SWEEP_MAX_CONVERSATIONS = 10;

export interface SweepTarget {
  orgId: string;
  userPrompt?: string;
  sourceEventPayload?: Record<string, unknown>;
  skippedConversations?: number;
}

async function acrossOrgs<T>(db: Db, query: (tx: Tx) => Promise<T>): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT set_config('app.bypass_rls', 'on', true)`);
    return query(tx);
  });
}

async function selectRows<T>(tx: Tx, query: SQL): Promise<T[]> {
  const result = await tx.execute(query);
  return (Array.isArray(result) ? result : ((result as { rows?: unknown[] }).rows ?? [])) as T[];
}

export async function kbSweepTargets(db: Db): Promise<SweepTarget[]> {
  const rows = await acrossOrgs(db, (tx) =>
    selectRows<{ org_id: string; conversation_id: string }>(
      tx,
      sql`
        WITH human_replies AS (
          SELECT m.org_id, m.conversation_id, max(m.created_at) AS last_reply_at
            FROM conv_messages m
           WHERE m.author_type = 'user'
             AND m.internal = false
             AND m.body <> ''
             AND m.created_at >= now() - make_interval(days => ${KB_SWEEP_WINDOW_DAYS})
             AND coalesce(m.metadata -> 'approvedDraft' ->> 'edited', 'true') <> 'false'
           GROUP BY m.org_id, m.conversation_id
        )
        SELECT c.org_id, c.id AS conversation_id
          FROM human_replies r
          JOIN conv_conversations c ON c.id = r.conversation_id
         WHERE c.handover_resolved_at IS NOT NULL
           AND c.status <> 'spam'
           AND EXISTS (
             SELECT 1 FROM conv_messages q
              WHERE q.conversation_id = c.id
                AND q.author_type = 'end_user'
                AND q.internal = false
                AND q.body <> ''
           )
           AND NOT EXISTS (
             SELECT 1 FROM curator_jobs j
              WHERE j.org_id = c.org_id
                AND j.job_uri = ${KB_REVIEW_SKILL_URI}
                AND j.status IN ('pending', 'done', 'failed_retryable')
                AND j.created_at >= r.last_reply_at
                AND (
                  (j.source_event_payload ->> 'conversationId' = c.id
                    AND j.source_event_payload ->> 'proposalId' IS NULL)
                  OR j.source_event_payload -> 'conversationIds' @> to_jsonb(c.id)
                )
           )
           AND NOT EXISTS (
             SELECT 1 FROM kb_documents d
              WHERE d.org_id = c.org_id
                AND d.created_at >= r.last_reply_at
                AND d.tags @> '["candidate"]'::jsonb
                AND d.tags @> jsonb_build_array('source:' || c.id)
           )
           AND NOT EXISTS (
             SELECT 1 FROM kb_curation_decisions k
              WHERE k.org_id = c.org_id
                AND k.source_conversation_id = c.id
                AND (k.source_message_id IS NULL OR k.decided_at >= r.last_reply_at)
           )
         ORDER BY c.org_id, r.last_reply_at DESC
      `,
    ),
  );

  const byOrg = new Map<string, string[]>();
  for (const row of rows) {
    byOrg.set(row.org_id, [...(byOrg.get(row.org_id) ?? []), row.conversation_id]);
  }
  return [...byOrg].map(([orgId, all]) => {
    const conversationIds = all.slice(0, KB_SWEEP_MAX_CONVERSATIONS);
    return {
      orgId,
      userPrompt: buildKbSweepPrompt(conversationIds),
      sourceEventPayload: { conversationIds },
      skippedConversations: all.length - conversationIds.length,
    };
  });
}

export async function crmHygieneTargets(db: Db): Promise<SweepTarget[]> {
  const rows = await acrossOrgs(db, (tx) =>
    selectRows<{ org_id: string }>(
      tx,
      sql`
        SELECT c.org_id
          FROM crm_contacts c
          LEFT JOIN (
            SELECT org_id, max(created_at) AS swept_at
              FROM curator_jobs
             WHERE dedupe_key = ${CRM_HYGIENE_DEDUPE_KEY}
               AND status = 'done'
             GROUP BY org_id
          ) s ON s.org_id = c.org_id
         WHERE NOT (c.custom_fields ? 'mergedInto')
         GROUP BY c.org_id, s.swept_at
        HAVING count(*) >= 2
           AND (s.swept_at IS NULL OR max(greatest(c.created_at, c.updated_at)) >= s.swept_at)
      `,
    ),
  );
  return rows.map((row) => ({ orgId: row.org_id }));
}

export async function firstTouchTargets(db: Db): Promise<SweepTarget[]> {
  return acrossOrgs(db, async (tx) => {
    const campaigns = await tx
      .select({
        id: schema.outreachCampaigns.id,
        orgId: schema.outreachCampaigns.orgId,
        channelType: schema.convChannels.type,
        filter: schema.crmSegments.filterDefinition,
      })
      .from(schema.outreachCampaigns)
      .innerJoin(schema.crmSegments, eq(schema.crmSegments.id, schema.outreachCampaigns.segmentId))
      .innerJoin(schema.convChannels, eq(schema.convChannels.id, schema.outreachCampaigns.channelId))
      .where(
        and(
          eq(schema.outreachCampaigns.enabled, true),
          eq(schema.outreachCampaigns.autoDraftFirstTouch, true),
          sql`NOT EXISTS (
            SELECT 1 FROM journeys j
             WHERE j.outreach_campaign_id = ${schema.outreachCampaigns.id}
               AND j.status IN ('live', 'paused')
          )`,
        ),
      );

    const orgIds = new Set<string>();
    for (const campaign of campaigns) {
      if (orgIds.has(campaign.orgId)) continue;
      let match: SQL[];
      try {
        match = segmentMatchFilters(campaign.filter);
      } catch (err) {
        if (err instanceof CrmInvalidError) continue;
        throw err;
      }
      const reachable =
        campaign.channelType === 'email'
          ? sql`NOT EXISTS (
              SELECT 1 FROM crm_address_deliverability a
               WHERE a.org_id = ${schema.crmContacts.orgId}
                 AND lower(a.address) = lower(${schema.crmContacts.email})
                 AND a.state = 'undeliverable'
            )`
          : isNotNull(schema.crmContacts.phone);
      const [undrafted] = await tx
        .select({ id: schema.crmContacts.id })
        .from(schema.crmContacts)
        .where(
          and(
            eq(schema.crmContacts.orgId, campaign.orgId),
            ...OUTREACH_ELIGIBILITY_FLOOR,
            ...match,
            reachable,
            sql`NOT EXISTS (
              SELECT 1 FROM outreach_proposals p
               WHERE p.campaign_id = ${campaign.id}
                 AND p.contact_id = ${schema.crmContacts.id}
                 AND p.kind = 'initial'
                 AND p.status IN ('pending', 'approved', 'sent')
            )`,
          ),
        )
        .limit(1);
      if (undrafted) orgIds.add(campaign.orgId);
    }
    return [...orgIds].map((orgId) => ({ orgId }));
  });
}

export async function journeyOptimiseTargets(db: Db): Promise<SweepTarget[]> {
  const rows = await acrossOrgs(db, (tx) =>
    selectRows<{ org_id: string }>(
      tx,
      sql`
        SELECT DISTINCT j.org_id
          FROM journeys j
          JOIN journey_versions v ON v.journey_id = j.id AND v.number = j.live_version
         WHERE j.status = 'live'
           AND v.spec->'settings'->>'optimiser' = 'weekly'
      `,
    ),
  );
  return rows.map((row) => ({ orgId: row.org_id }));
}
