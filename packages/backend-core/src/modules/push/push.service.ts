import { BadRequestException, ForbiddenException, Injectable } from '@nestjs/common';
import { and, eq, sql } from 'drizzle-orm';
import { schema } from '@getmunin/db';
import { getCurrentContext } from '@getmunin/core';
import { readApnsConfig, type PushEnvironment, type PushKind } from './push.constants.ts';

const MAX_DEVICES_PER_MEMBER = 20;

export interface PushRegistration {
  registered: true;
  available: boolean;
}

@Injectable()
export class PushService {
  async register(input: {
    token: string;
    environment: PushEnvironment;
    kinds: PushKind[];
  }): Promise<PushRegistration> {
    const ctx = getCurrentContext();
    const { orgId, userId } = this.member();
    const token = input.token.toLowerCase();
    const existing = await ctx.db
      .select({ token: schema.pushDevices.token })
      .from(schema.pushDevices)
      .where(and(eq(schema.pushDevices.orgId, orgId), eq(schema.pushDevices.userId, userId)));
    if (existing.length >= MAX_DEVICES_PER_MEMBER && !existing.some((row) => row.token === token)) {
      throw new BadRequestException(
        `push_device_limit: at most ${MAX_DEVICES_PER_MEMBER} devices per member`,
      );
    }
    const values = {
      userId,
      environment: input.environment,
      kinds: [...new Set(input.kinds)],
    };
    await ctx.db
      .insert(schema.pushDevices)
      .values({ orgId, token, ...values })
      .onConflictDoUpdate({
        target: [schema.pushDevices.orgId, schema.pushDevices.token],
        set: { ...values, lastSeenAt: sql`now()` },
      });
    return { registered: true, available: readApnsConfig() !== null };
  }

  async unregister(token: string): Promise<{ registered: false }> {
    const ctx = getCurrentContext();
    const { orgId, userId } = this.member();
    await ctx.db
      .delete(schema.pushDevices)
      .where(
        and(
          eq(schema.pushDevices.orgId, orgId),
          eq(schema.pushDevices.userId, userId),
          eq(schema.pushDevices.token, token.toLowerCase()),
        ),
      );
    return { registered: false };
  }

  private member(): { orgId: string; userId: string } {
    const actor = getCurrentContext().actor;
    if (actor?.type !== 'user' || !actor.orgId || !actor.hasAudience('admin')) {
      throw new ForbiddenException('push_forbidden: a signed-in owner or admin is required');
    }
    return { orgId: actor.orgId, userId: actor.userId ?? actor.id };
  }
}
