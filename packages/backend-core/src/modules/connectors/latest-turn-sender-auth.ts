import { and, desc, eq, ne } from 'drizzle-orm';
import { schema, type Db, type Tx } from '@getmunin/db';
import {
  latestTurnSender,
  latestTurnSenderAuthBlock,
  type SenderAuthBlock,
  type SenderTurnMessage,
  type TurnSender,
} from './identity-provenance.ts';

const LATEST_TURN_LOOKBACK = 50;

export interface LatestTurnScope {
  orgId: string;
  endUserId?: string | null;
  conversationId?: string | null;
}

export async function readLatestTurnSenderAuthBlock(
  db: Db | Tx,
  actor: LatestTurnScope,
): Promise<SenderAuthBlock | null> {
  return latestTurnSenderAuthBlock(await readLatestMessages(db, actor));
}

export async function readLatestTurnSender(
  db: Db | Tx,
  actor: LatestTurnScope,
): Promise<{ block: SenderAuthBlock | null; sender: TurnSender | null }> {
  const messages = await readLatestMessages(db, actor);
  const block = latestTurnSenderAuthBlock(messages);
  return { block, sender: block ? null : latestTurnSender(messages) };
}

async function readLatestMessages(
  db: Db | Tx,
  actor: LatestTurnScope,
): Promise<SenderTurnMessage[]> {
  if (!actor.conversationId || !actor.endUserId) return [];
  return db
    .select({
      authorType: schema.convMessages.authorType,
      metadata: schema.convMessages.metadata,
      senderEmail: schema.convContacts.email,
    })
    .from(schema.convMessages)
    .innerJoin(
      schema.convConversations,
      eq(schema.convConversations.id, schema.convMessages.conversationId),
    )
    .leftJoin(
      schema.convContacts,
      and(
        eq(schema.convMessages.authorType, 'end_user'),
        eq(schema.convContacts.id, schema.convMessages.authorId),
        eq(schema.convContacts.orgId, schema.convMessages.orgId),
      ),
    )
    .where(
      and(
        eq(schema.convMessages.conversationId, actor.conversationId),
        eq(schema.convConversations.orgId, actor.orgId),
        eq(schema.convConversations.endUserId, actor.endUserId),
        eq(schema.convMessages.internal, false),
        ne(schema.convMessages.authorType, 'system'),
      ),
    )
    .orderBy(desc(schema.convMessages.createdAt), desc(schema.convMessages.ingestedAt))
    .limit(LATEST_TURN_LOOKBACK);
}
