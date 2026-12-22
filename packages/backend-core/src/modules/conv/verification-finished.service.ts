import { randomUUID } from 'node:crypto';
import { Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import {
  ActorIdentity,
  WebhookDispatcher,
  withContext,
  type RequestContext,
} from '@getmunin/core';
import { schema, type Db, type Tx } from '@getmunin/db';
import { VERIFICATION_FINISHED_KIND } from '@getmunin/types';
import { and, eq, sql } from 'drizzle-orm';
import { DB } from '../../common/db/db.module.ts';
import { applyTenancyGUCs } from '../../common/tenancy/tenancy.interceptor.ts';
import { readOrgConnectorJwks } from '../connectors/external-mcp.ts';
import {
  readVerificationCallback,
  type VerificationCallback,
} from '../connectors/verification-callback.ts';
import { reopenClosedConversation } from './conversation-reopen.ts';
import { raiseAttentionWhenAgentIsOff } from './unanswerable-handover.ts';

const ACTOR_ID = 'connector-verification';

@Injectable()
export class VerificationFinishedService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly webhooks: WebhookDispatcher,
  ) {}

  async finish(token: string): Promise<{ recorded: boolean }> {
    const callback = await readVerificationCallback(token, (orgId) =>
      readOrgConnectorJwks(this.db, orgId),
    );
    if (!callback) throw refused();
    const actor = new ActorIdentity('system', ACTOR_ID, callback.orgId, ['*'], ['admin']);
    return this.db.transaction(async (tx) => {
      await applyTenancyGUCs(tx, actor);
      const ctx: RequestContext = { db: tx, actor, correlationId: randomUUID() };
      return withContext(ctx, () => this.record(tx, callback));
    });
  }

  private async record(
    tx: Tx,
    { id, orgId, conversationId, connectionId }: VerificationCallback,
  ): Promise<{ recorded: boolean }> {
    const [connection] = await tx
      .select({ id: schema.connectorConnections.id })
      .from(schema.connectorConnections)
      .where(
        and(
          eq(schema.connectorConnections.id, connectionId),
          eq(schema.connectorConnections.active, true),
        ),
      )
      .limit(1);
    const [conversation] = await tx
      .select({ status: schema.convConversations.status })
      .from(schema.convConversations)
      .where(eq(schema.convConversations.id, conversationId))
      .for('update');
    if (!connection || !conversation) throw refused();
    if (conversation.status === 'spam') return { recorded: false };

    const [known] = await tx
      .select({ id: schema.convMessages.id })
      .from(schema.convMessages)
      .where(
        and(
          eq(schema.convMessages.conversationId, conversationId),
          eq(schema.convMessages.internal, true),
          sql`${schema.convMessages.metadata} ->> 'kind' = ${VERIFICATION_FINISHED_KIND}`,
          sql`${schema.convMessages.metadata} ->> 'callbackId' = ${id}`,
        ),
      )
      .limit(1);
    if (known) return { recorded: false };

    const [note] = await tx
      .insert(schema.convMessages)
      .values({
        orgId,
        conversationId,
        authorType: 'system',
        authorId: ACTOR_ID,
        body: 'The customer finished verifying who they are.',
        internal: true,
        metadata: { kind: VERIFICATION_FINISHED_KIND, callbackId: id, connectionId },
      })
      .returning({ id: schema.convMessages.id });
    const now = new Date();
    await tx
      .update(schema.convConversations)
      .set({ lastMessageAt: now, updatedAt: now })
      .where(eq(schema.convConversations.id, conversationId));

    if (await reopenClosedConversation(tx, conversationId)) {
      await this.webhooks.emit({
        type: 'conversation.status_changed',
        payload: { conversationId, status: 'open' },
      });
    }
    await raiseAttentionWhenAgentIsOff(tx, conversationId);
    await this.webhooks.emit({
      type: 'conversation.verification_finished',
      payload: { conversationId, messageId: note!.id },
    });
    return { recorded: true };
  }
}

function refused(): UnauthorizedException {
  return new UnauthorizedException({
    message: 'connectors_invalid_verification_callback: the callback token is not valid',
    code: 'connectors_invalid_verification_callback',
  });
}
