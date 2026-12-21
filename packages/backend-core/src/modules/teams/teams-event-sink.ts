import { Injectable } from '@nestjs/common';
import { and, eq, isNotNull, isNull } from 'drizzle-orm';
import { schema } from '@getmunin/db';
import { getCurrentContext, type EmittedEvent, type EventSink } from '@getmunin/core';
import { messageDeliveryOrder } from '../operator-bridge/bridge-events.ts';
import { TEAMS_MIRRORED_EVENT_TYPES } from './teams.constants.ts';

@Injectable()
export class TeamsEventSink implements EventSink {
  async onEvent(event: EmittedEvent): Promise<void> {
    if (!TEAMS_MIRRORED_EVENT_TYPES.includes(event.type)) return;
    if (event.payload.autoReply === true) return;
    const conversationId =
      typeof event.payload.conversationId === 'string' ? event.payload.conversationId : null;
    if (!conversationId) return;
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
    const held = await this.holdUntilEngaged(conversationId);
    await ctx.db.insert(schema.teamsDeliveries).values({
      orgId: event.orgId,
      integrationId: integration.id,
      eventId: event.eventId,
      eventType: event.type,
      conversationId,
      nextAttemptAt: held ? null : new Date(),
      ...(order ? { orderAt: order.orderAt, orderSeq: order.orderSeq } : {}),
    });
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
