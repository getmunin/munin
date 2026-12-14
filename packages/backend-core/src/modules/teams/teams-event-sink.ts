import { Injectable } from '@nestjs/common';
import { and, eq, isNotNull, isNull } from 'drizzle-orm';
import { schema } from '@getmunin/db';
import { getCurrentContext, type EmittedEvent, type EventSink } from '@getmunin/core';
import { announcementSubjectRef, approvalSubjectRef } from '../operator-bridge/bridge-approvals.ts';
import { messageDeliveryOrder } from '../operator-bridge/bridge-events.ts';
import {
  TEAMS_ANNOUNCEMENT_EVENT_TYPES,
  TEAMS_APPROVAL_EVENT_TYPES,
  TEAMS_MIRRORED_EVENT_TYPES,
} from './teams.constants.ts';

@Injectable()
export class TeamsEventSink implements EventSink {
  async onEvent(event: EmittedEvent): Promise<void> {
    const isApproval = TEAMS_APPROVAL_EVENT_TYPES.includes(event.type);
    const isAnnouncement = TEAMS_ANNOUNCEMENT_EVENT_TYPES.includes(event.type);
    if (!isApproval && !isAnnouncement && !TEAMS_MIRRORED_EVENT_TYPES.includes(event.type)) return;
    if (event.payload.autoReply === true) return;
    if (event.payload.autoApproved === true) return;

    const subjects = [
      isApproval ? approvalSubjectRef(event.type, event.payload) : null,
      isAnnouncement ? announcementSubjectRef(event.type, event.payload) : null,
    ].filter((subject): subject is { subjectType: string; subjectId: string } => subject !== null);
    if ((isApproval || isAnnouncement) && subjects.length === 0) return;
    const conversationId =
      !isApproval && !isAnnouncement && typeof event.payload.conversationId === 'string'
        ? event.payload.conversationId
        : null;
    if (subjects.length === 0 && !conversationId) return;

    const ctx = getCurrentContext();
    const [integration] = await ctx.db
      .select({ id: schema.teamsIntegrations.id })
      .from(schema.teamsIntegrations)
      .where(
        and(
          eq(schema.teamsIntegrations.orgId, event.orgId),
          eq(schema.teamsIntegrations.active, true),
          isNotNull(schema.teamsIntegrations.encryptedAppSecret),
        ),
      )
      .limit(1);
    if (!integration) return;

    const order = await messageDeliveryOrder(ctx.db, event.payload);
    const held = conversationId ? await this.holdUntilEngaged(conversationId) : false;
    const subjectKeys = subjects.length
      ? subjects.map((subject) => `${subject.subjectType}:${subject.subjectId}`)
      : [null];
    await ctx.db.insert(schema.teamsDeliveries).values(
      subjectKeys.map((subjectKey) => ({
        orgId: event.orgId,
        integrationId: integration.id,
        eventId: event.eventId,
        eventType: event.type,
        conversationId,
        subjectKey,
        nextAttemptAt: held ? null : new Date(),
        ...(order ? { orderAt: order.orderAt, orderSeq: order.orderSeq } : {}),
      })),
    );
  }

  private async holdUntilEngaged(conversationId: string): Promise<boolean> {
    const ctx = getCurrentContext();
    const [conversation] = await ctx.db
      .select({ unengaged: schema.convConversations.unengaged })
      .from(schema.convConversations)
      .where(eq(schema.convConversations.id, conversationId))
      .limit(1);
    if (conversation?.unengaged) return true;
    await ctx.db
      .update(schema.teamsDeliveries)
      .set({ nextAttemptAt: new Date() })
      .where(
        and(
          eq(schema.teamsDeliveries.conversationId, conversationId),
          isNull(schema.teamsDeliveries.deliveredAt),
          isNull(schema.teamsDeliveries.nextAttemptAt),
        ),
      );
    return false;
  }
}
