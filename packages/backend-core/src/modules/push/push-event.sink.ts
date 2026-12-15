import { Injectable } from '@nestjs/common';
import { and, arrayContains, eq, gt, inArray, isNull, or, sql, type SQL } from 'drizzle-orm';
import { schema } from '@getmunin/db';
import { getCurrentContext, type EmittedEvent, type EventSink } from '@getmunin/core';
import {
  APPROVALS_GATHER_SECONDS,
  APPROVALS_QUIET_SECONDS,
  DEVICE_STALE_AFTER_DAYS,
  PUSH_APPROVAL_EVENT_TYPES,
  configuredPlatforms,
  type PushKind,
  type PushPlatform,
} from './push.constants.ts';

interface Notice {
  kind: PushKind;
  conversationId: string | null;
  recipientUserId: string | null;
}

@Injectable()
export class PushEventSink implements EventSink {
  async onEvent(event: EmittedEvent): Promise<void> {
    if (event.payload.autoReply === true || event.payload.autoApproved === true) return;
    if (!isPushEvent(event)) return;
    const platforms = configuredPlatforms();
    if (platforms.length === 0) return;
    const notice = await this.noticeFor(event);
    if (!notice) return;
    const devices = await this.devicesFor(event, notice, platforms);
    if (devices.length === 0) return;

    const subjectKey = notice.conversationId ?? notice.kind;
    await getCurrentContext()
      .db.insert(schema.pushDeliveries)
      .values(
        devices.map((device) => ({
          orgId: event.orgId,
          deviceId: device.id,
          kind: notice.kind,
          conversationId: notice.conversationId,
          subjectKey,
          nextAttemptAt: notice.kind === 'approvals' ? approvalsDueAt(device.id) : sql`now()`,
        })),
      )
      .onConflictDoNothing();
  }

  private async noticeFor(event: EmittedEvent): Promise<Notice | null> {
    if (PUSH_APPROVAL_EVENT_TYPES.includes(event.type)) {
      return { kind: 'approvals', conversationId: null, recipientUserId: null };
    }
    const conversationId = readString(event.payload.conversationId);
    if (!conversationId) return null;
    if (event.type === 'conversation.assigned') {
      const assignee = readString(event.payload.assigneeUserId);
      return assignee ? { kind: 'assigned', conversationId, recipientUserId: assignee } : null;
    }
    const conversation = await this.conversation(conversationId);
    if (!conversation || conversation.status !== 'open') return null;
    const handler =
      conversation.assigneeUserId ?? (await this.claimHolder(event.orgId, conversationId));
    if (event.type === 'conversation.handover_requested') {
      return { kind: 'handover', conversationId, recipientUserId: handler };
    }
    if (!handler && !conversation.needsHumanAttention) return null;
    return { kind: 'message', conversationId, recipientUserId: handler };
  }

  private async conversation(id: string) {
    const [row] = await getCurrentContext()
      .db.select({
        status: schema.convConversations.status,
        assigneeUserId: schema.convConversations.assigneeUserId,
        needsHumanAttention: schema.convConversations.needsHumanAttention,
      })
      .from(schema.convConversations)
      .where(eq(schema.convConversations.id, id))
      .limit(1);
    return row ?? null;
  }

  private async claimHolder(orgId: string, conversationId: string): Promise<string | null> {
    const [claim] = await getCurrentContext()
      .db.select({ userId: schema.claims.userId })
      .from(schema.claims)
      .where(
        and(
          eq(schema.claims.orgId, orgId),
          eq(schema.claims.entityType, 'conversation'),
          eq(schema.claims.entityId, conversationId),
          or(isNull(schema.claims.expiresAt), gt(schema.claims.expiresAt, sql`now()`)),
        ),
      )
      .limit(1);
    return claim?.userId ?? null;
  }

  private async devicesFor(
    event: EmittedEvent,
    notice: Notice,
    platforms: PushPlatform[],
  ): Promise<{ id: string }[]> {
    const rows = await getCurrentContext()
      .db.select({ id: schema.pushDevices.id, userId: schema.pushDevices.userId })
      .from(schema.pushDevices)
      .innerJoin(
        schema.orgMembers,
        and(
          eq(schema.orgMembers.orgId, schema.pushDevices.orgId),
          eq(schema.orgMembers.userId, schema.pushDevices.userId),
        ),
      )
      .where(
        and(
          eq(schema.pushDevices.orgId, event.orgId),
          inArray(schema.orgMembers.role, ['owner', 'admin']),
          inArray(schema.pushDevices.platform, platforms),
          arrayContains(schema.pushDevices.kinds, [notice.kind]),
          gt(
            schema.pushDevices.lastSeenAt,
            sql`now() - ${DEVICE_STALE_AFTER_DAYS} * interval '1 day'`,
          ),
          notice.recipientUserId
            ? eq(schema.pushDevices.userId, notice.recipientUserId)
            : undefined,
        ),
      );
    return rows.filter((row) => row.userId !== event.actorId);
  }
}

function isPushEvent(event: EmittedEvent): boolean {
  if (event.type === 'cms.entry.created') return event.payload.status === 'draft';
  return (
    PUSH_APPROVAL_EVENT_TYPES.includes(event.type) ||
    event.type === 'conversation.handover_requested' ||
    event.type === 'conversation.message.received' ||
    event.type === 'conversation.assigned'
  );
}

function approvalsDueAt(deviceId: string): SQL {
  return sql`greatest(
    now() + ${APPROVALS_GATHER_SECONDS} * interval '1 second',
    (
      SELECT max(finished_at) + ${APPROVALS_QUIET_SECONDS} * interval '1 second'
      FROM push_deliveries
      WHERE device_id = ${deviceId} AND kind = 'approvals'
    )
  )`;
}

function readString(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null;
}
