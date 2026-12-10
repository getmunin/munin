import { eq } from 'drizzle-orm';
import { schema, type Db, type Tx } from '@getmunin/db';
import { dashboardUrl } from '../../common/web-url.ts';

export const MIRRORED_CONVERSATION_EVENT_TYPES: readonly string[] = [
  'conversation.created',
  'conversation.subject_changed',
  'conversation.message.received',
  'conversation.message.sent',
  'conversation.message.body_revised',
  'conversation.status_changed',
  'conversation.assigned',
  'conversation.released',
  'conversation.taken_over',
  'conversation.handover_requested',
  'conversation.handover_resolved',
];

export function conversationUrl(orgId: string, conversationId: string): string {
  return dashboardUrl(orgId, `/conversations/${encodeURIComponent(conversationId)}`);
}

export interface DeliveryOrder {
  orderAt: Date;
  orderSeq: number;
}

export async function messageDeliveryOrder(
  db: Db | Tx,
  payload: Record<string, unknown>,
): Promise<DeliveryOrder | null> {
  const messageId = typeof payload.messageId === 'string' ? payload.messageId : null;
  if (!messageId) return null;
  const [message] = await db
    .select({
      createdAt: schema.convMessages.createdAt,
      metadata: schema.convMessages.metadata,
    })
    .from(schema.convMessages)
    .where(eq(schema.convMessages.id, messageId))
    .limit(1);
  if (!message) return null;
  const turn = message.metadata.voiceTurnIndex;
  return {
    orderAt: message.createdAt,
    orderSeq: typeof turn === 'number' && Number.isInteger(turn) && turn >= 0 ? turn : -1,
  };
}
