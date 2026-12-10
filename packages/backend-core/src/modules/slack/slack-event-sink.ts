import { Injectable } from '@nestjs/common';
import { and, eq, isNull } from 'drizzle-orm';
import { schema } from '@getmunin/db';
import { getCurrentContext, type EmittedEvent, type EventSink } from '@getmunin/core';
import { messageDeliveryOrder } from '../operator-bridge/bridge-events.ts';
import {
  SLACK_ANNOUNCEMENT_EVENT_TYPES,
  SLACK_APPROVAL_EVENT_TYPES,
  SLACK_MIRRORED_EVENT_TYPES,
  announcementSubjectRef,
  approvalSubjectRef,
} from './slack.constants.ts';

@Injectable()
export class SlackEventSink implements EventSink {
  async onEvent(event: EmittedEvent): Promise<void> {
    const isApproval = SLACK_APPROVAL_EVENT_TYPES.includes(event.type);
    const isAnnouncement = SLACK_ANNOUNCEMENT_EVENT_TYPES.includes(event.type);
    if (!isApproval && !isAnnouncement && !SLACK_MIRRORED_EVENT_TYPES.includes(event.type)) return;
    if (event.payload.autoReply === true) return;
    if (event.payload.autoApproved === true) return;
    const ctx = getCurrentContext();
    const [integration] = await ctx.db
      .select({ id: schema.slackIntegrations.id })
      .from(schema.slackIntegrations)
      .where(
        and(
          eq(schema.slackIntegrations.orgId, event.orgId),
          eq(schema.slackIntegrations.active, true),
        ),
      )
      .limit(1);
    if (!integration) return;

    const subjects = [
      isApproval ? approvalSubjectRef(event.type, event.payload) : null,
      isAnnouncement ? announcementSubjectRef(event.type, event.payload) : null,
    ].filter((subject): subject is { subjectType: string; subjectId: string } => subject !== null);
    if ((isApproval || isAnnouncement) && subjects.length === 0) return;
    const conversationId =
      !isApproval && !isAnnouncement && typeof event.payload.conversationId === 'string'
        ? event.payload.conversationId
        : null;
    const order = await messageDeliveryOrder(ctx.db, event.payload);
    const held = conversationId ? await this.holdUntilEngaged(conversationId) : false;
    const subjectKeys = subjects.length
      ? subjects.map((subject) => `${subject.subjectType}:${subject.subjectId}`)
      : [null];
    await ctx.db.insert(schema.slackDeliveries).values(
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
      .update(schema.slackDeliveries)
      .set({ nextAttemptAt: new Date() })
      .where(
        and(
          eq(schema.slackDeliveries.conversationId, conversationId),
          isNull(schema.slackDeliveries.deliveredAt),
          isNull(schema.slackDeliveries.nextAttemptAt),
        ),
      );
    return false;
  }
}
