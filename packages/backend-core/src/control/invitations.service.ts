import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  GoneException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { schema, type Db } from '@getmunin/db';
import { and, asc, eq, isNull, ne, sql } from 'drizzle-orm';
import { z } from 'zod';
import {
  getCurrentContext,
  hashSecret,
  randomToken,
  readKeyPepper,
  signHmac,
  verifyHmac,
  type Mailer,
} from '@getmunin/core';
import { renderOrgInviteEmail } from '@getmunin/emails';
import { DB } from '../common/db/db.module.ts';
import { MAILER } from '../common/mail/mail.module.ts';
import { VALID_ROLES } from './role-guard.ts';
import { stripTrailingSlashes } from '@getmunin/types';

const INVITE_TTL_DAYS = 7;
const EmailSchema = z.string().email();
const MAILBOX_PROOF_SEPARATOR = '.';

export interface InvitationDto {
  id: string;
  orgId: string;
  email: string;
  role: string;
  invitedByUserId: string | null;
  expiresAt: string;
  acceptedAt: string | null;
  acceptedByUserId: string | null;
  revokedAt: string | null;
  createdAt: string;
}

export interface InvitationLookupDto {
  email: string;
  role: string;
  expiresAt: string;
  orgName: string | null;
  hasAccount: boolean;
}

export interface CreatedInvitation extends InvitationDto {
  token: string;
  acceptUrl: string;
  mailerConfigured: boolean;
}

@Injectable()
export class InvitationsService {
  private readonly logger = new Logger(InvitationsService.name);

  constructor(
    @Inject(DB) private readonly serviceDb: Db,
    @Inject(MAILER) private readonly mailer: Mailer,
  ) {}

  async create(input: { email: string; role?: string }): Promise<CreatedInvitation> {
    const ctx = getCurrentContext();
    const actor = ctx.actor!;

    const role = input.role ?? 'member';
    if (!VALID_ROLES.has(role)) {
      throw new BadRequestException(`invalid role: ${role}`);
    }
    const email = input.email.trim().toLowerCase();
    if (!EmailSchema.safeParse(email).success) {
      throw new BadRequestException('invalid email');
    }

    const existingMember = await ctx.db
      .select({ userId: schema.orgMembers.userId })
      .from(schema.orgMembers)
      .innerJoin(schema.users, eq(schema.users.id, schema.orgMembers.userId))
      .where(and(eq(schema.orgMembers.orgId, actor.orgId), eq(schema.users.email, email)))
      .limit(1);
    if (existingMember[0]) {
      throw new ConflictException(`${email} is already a member of this org`);
    }

    await ctx.db
      .update(schema.orgInvitations)
      .set({ revokedAt: new Date() })
      .where(
        and(
          eq(schema.orgInvitations.orgId, actor.orgId),
          eq(schema.orgInvitations.email, email),
          isNull(schema.orgInvitations.acceptedAt),
          isNull(schema.orgInvitations.revokedAt),
        ),
      );

    const token = randomToken(24);
    const expiresAt = new Date(Date.now() + INVITE_TTL_DAYS * 24 * 60 * 60 * 1000);
    const [row] = await ctx.db
      .insert(schema.orgInvitations)
      .values({
        orgId: actor.orgId,
        email,
        role,
        tokenHash: hashSecret(token),
        invitedByUserId: actor.userId ?? actor.id,
        expiresAt,
      })
      .returning();

    const acceptUrl = await this.buildAcceptUrl(token);
    const emailedUrl = await this.buildAcceptUrl(withMailboxProof(token));
    await this.sendInviteEmail(email, emailedUrl, actor.orgId, actor.userId ?? null);

    return {
      ...toDto(row!),
      token,
      acceptUrl,
      mailerConfigured: this.mailer.name !== 'stub',
    };
  }

  async listPending(): Promise<InvitationDto[]> {
    const ctx = getCurrentContext();
    const rows = await ctx.db
      .select()
      .from(schema.orgInvitations)
      .where(
        and(
          eq(schema.orgInvitations.orgId, ctx.actor!.orgId),
          isNull(schema.orgInvitations.acceptedAt),
          isNull(schema.orgInvitations.revokedAt),
        ),
      )
      .orderBy(asc(schema.orgInvitations.createdAt));
    return rows.map(toDto);
  }

  async revoke(invitationId: string): Promise<{ revoked: true }> {
    const ctx = getCurrentContext();
    const actor = ctx.actor!;
    const result = await ctx.db
      .update(schema.orgInvitations)
      .set({ revokedAt: new Date() })
      .where(
        and(
          eq(schema.orgInvitations.id, invitationId),
          eq(schema.orgInvitations.orgId, actor.orgId),
          isNull(schema.orgInvitations.acceptedAt),
        ),
      )
      .returning({ id: schema.orgInvitations.id });
    if (result.length === 0) throw new NotFoundException(`invitation ${invitationId} not found`);
    return { revoked: true };
  }

  async resend(invitationId: string): Promise<CreatedInvitation> {
    const ctx = getCurrentContext();
    const [invitation] = await ctx.db
      .select({ email: schema.orgInvitations.email, role: schema.orgInvitations.role })
      .from(schema.orgInvitations)
      .where(
        and(
          eq(schema.orgInvitations.id, invitationId),
          eq(schema.orgInvitations.orgId, ctx.actor!.orgId),
          isNull(schema.orgInvitations.acceptedAt),
          isNull(schema.orgInvitations.revokedAt),
        ),
      )
      .limit(1);
    if (!invitation) throw new NotFoundException(`invitation ${invitationId} not found`);
    return this.create({ email: invitation.email, role: invitation.role });
  }

  async lookupByToken(token: string): Promise<InvitationLookupDto | null> {
    if (!token) return null;
    const tokenHash = hashSecret(readInviteToken(token).token);
    const rows = await this.serviceDb
      .select({
        email: schema.orgInvitations.email,
        role: schema.orgInvitations.role,
        expiresAt: schema.orgInvitations.expiresAt,
        acceptedAt: schema.orgInvitations.acceptedAt,
        revokedAt: schema.orgInvitations.revokedAt,
        orgName: schema.orgs.name,
      })
      .from(schema.orgInvitations)
      .innerJoin(schema.orgs, eq(schema.orgs.id, schema.orgInvitations.orgId))
      .where(eq(schema.orgInvitations.tokenHash, tokenHash))
      .limit(1);
    const inv = rows[0];
    if (!inv) return null;
    if (inv.acceptedAt || inv.revokedAt || inv.expiresAt.getTime() < Date.now()) return null;
    const account = await this.serviceDb
      .select({ id: schema.users.id })
      .from(schema.users)
      .where(eq(schema.users.email, inv.email.trim().toLowerCase()))
      .limit(1);
    return {
      email: inv.email,
      role: inv.role,
      expiresAt: inv.expiresAt.toISOString(),
      orgName: inv.orgName.trim() || null,
      hasAccount: account.length > 0,
    };
  }

  async accept(input: { token: string; userId: string }): Promise<{ orgId: string; role: string }> {
    if (!input.token || !input.userId) {
      throw new BadRequestException('token and userId required');
    }
    const { token, mailboxProven } = readInviteToken(input.token);
    const tokenHash = hashSecret(token);
    const rows = await this.serviceDb
      .select()
      .from(schema.orgInvitations)
      .where(eq(schema.orgInvitations.tokenHash, tokenHash))
      .limit(1);
    const invitation = rows[0];
    if (!invitation) throw new NotFoundException('Invitation not found.');
    if (invitation.acceptedAt) {
      if (invitation.acceptedByUserId === input.userId) {
        return { orgId: invitation.orgId, role: invitation.role };
      }
      throw new ConflictException('This invitation has already been accepted.');
    }
    if (invitation.revokedAt) {
      throw new GoneException('This invitation has been revoked.');
    }
    if (invitation.expiresAt.getTime() < Date.now()) {
      throw new GoneException('This invitation has expired.');
    }

    const userRows = await this.serviceDb
      .select({ id: schema.users.id, email: schema.users.email })
      .from(schema.users)
      .where(eq(schema.users.id, input.userId))
      .limit(1);
    const user = userRows[0];
    if (!user) throw new NotFoundException('Signed-in user not found.');
    if (user.email.trim().toLowerCase() !== invitation.email.trim().toLowerCase()) {
      throw new ForbiddenException({
        message: `invitation_email_mismatch: this invitation was sent to ${invitation.email}; sign in with that address to accept it.`,
        code: 'invitation_email_mismatch',
      });
    }

    const outcome = await this.serviceDb.transaction(async (tx) => {
      await tx.execute(sql`SELECT set_config('app.bypass_rls', 'on', true)`);
      const claimed = await tx
        .update(schema.orgInvitations)
        .set({ acceptedAt: new Date(), acceptedByUserId: input.userId })
        .where(
          and(
            eq(schema.orgInvitations.id, invitation.id),
            isNull(schema.orgInvitations.acceptedAt),
            isNull(schema.orgInvitations.revokedAt),
            sql`${schema.orgInvitations.expiresAt} > now()`,
          ),
        )
        .returning({ id: schema.orgInvitations.id });
      if (claimed.length === 0) {
        const [current] = await tx
          .select({ acceptedByUserId: schema.orgInvitations.acceptedByUserId })
          .from(schema.orgInvitations)
          .where(eq(schema.orgInvitations.id, invitation.id))
          .limit(1);
        return current?.acceptedByUserId === input.userId ? 'already_mine' : 'taken';
      }
      await tx
        .insert(schema.orgMembers)
        .values({
          orgId: invitation.orgId,
          userId: input.userId,
          role: invitation.role,
        })
        .onConflictDoUpdate({
          target: [schema.orgMembers.orgId, schema.orgMembers.userId],
          set: { role: invitation.role },
          setWhere: eq(schema.orgMembers.role, 'member'),
        });
      await tx
        .update(schema.orgMembers)
        .set({ isDefault: false })
        .where(
          and(
            eq(schema.orgMembers.userId, input.userId),
            ne(schema.orgMembers.orgId, invitation.orgId),
          ),
        );
      await tx
        .update(schema.orgMembers)
        .set({ isDefault: true })
        .where(
          and(
            eq(schema.orgMembers.userId, input.userId),
            eq(schema.orgMembers.orgId, invitation.orgId),
          ),
        );
      if (mailboxProven) {
        await tx
          .update(schema.users)
          .set({ emailVerified: true })
          .where(eq(schema.users.id, input.userId));
      }
      return 'claimed';
    });
    if (outcome === 'taken') {
      throw new ConflictException('This invitation has already been accepted.');
    }
    return { orgId: invitation.orgId, role: invitation.role };
  }

  private buildAcceptUrl(token: string): Promise<string> {
    const webBase = stripTrailingSlashes(process.env.MUNIN_WEB_URL ?? 'http://localhost:3000');
    return Promise.resolve(`${webBase}/accept-invite?token=${encodeURIComponent(token)}`);
  }

  private async sendInviteEmail(
    email: string,
    acceptUrl: string,
    orgId: string,
    inviterUserId: string | null,
  ): Promise<void> {
    const ctx = getCurrentContext();
    const orgRows = await ctx.db
      .select({ name: schema.orgs.name })
      .from(schema.orgs)
      .where(eq(schema.orgs.id, orgId))
      .limit(1);
    const orgName = orgRows[0]?.name ?? 'a Munin org';
    let inviterName: string | null = null;
    if (inviterUserId) {
      const userRows = await ctx.db
        .select({ name: schema.users.name, email: schema.users.email })
        .from(schema.users)
        .where(eq(schema.users.id, inviterUserId))
        .limit(1);
      inviterName = userRows[0]?.name?.trim() || userRows[0]?.email || null;
    }
    try {
      const tpl = await renderOrgInviteEmail({ acceptUrl, orgName, inviterName });
      await this.mailer.send({
        to: email,
        subject: tpl.subject,
        text: tpl.text,
        html: tpl.html,
      });
    } catch (err) {
      this.logger.warn(
        `invite email send failed for ${email}: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }
}

function mailboxProofPayload(token: string): string {
  return `mn.invite-mailbox.v1:${token}`;
}

export function withMailboxProof(token: string): string {
  return `${token}${MAILBOX_PROOF_SEPARATOR}${signHmac(mailboxProofPayload(token), readKeyPepper())}`;
}

export function readInviteToken(raw: string): { token: string; mailboxProven: boolean } {
  const at = raw.indexOf(MAILBOX_PROOF_SEPARATOR);
  if (at < 0) return { token: raw, mailboxProven: false };
  const token = raw.slice(0, at);
  const proof = raw.slice(at + 1);
  return {
    token,
    mailboxProven: verifyHmac(mailboxProofPayload(token), readKeyPepper(), proof),
  };
}

function toDto(row: typeof schema.orgInvitations.$inferSelect): InvitationDto {
  return {
    id: row.id,
    orgId: row.orgId,
    email: row.email,
    role: row.role,
    invitedByUserId: row.invitedByUserId,
    expiresAt: row.expiresAt.toISOString(),
    acceptedAt: row.acceptedAt?.toISOString() ?? null,
    acceptedByUserId: row.acceptedByUserId,
    revokedAt: row.revokedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
  };
}
