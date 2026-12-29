import { describe, expect, it, vi } from 'vitest';
import type { Mailer } from '@getmunin/core';
import { ActorIdentity, withContext } from '@getmunin/core';
import type { Db } from '@getmunin/db';
import { InvitationsService, readInviteToken } from './invitations.service.ts';

function chain(result: unknown[]): unknown {
  const step: Record<string, unknown> = {
    then: (resolve: (v: unknown[]) => unknown) => resolve(result),
  };
  for (const name of ['from', 'innerJoin', 'where', 'limit', 'set', 'values', 'returning']) {
    step[name] = () => step;
  }
  return step;
}

describe('InvitationsService.create', () => {
  it('sends a link that proves the mailbox and returns one that does not', async () => {
    const send = vi.fn<Mailer['send']>(() => Promise.resolve());
    const now = new Date();
    const row = { id: 'inv_1', orgId: 'org_1', email: 'ola@example.com', role: 'member', expiresAt: now, createdAt: now };
    const db = {
      select: () => chain([]),
      update: () => chain([]),
      insert: () => chain([row]),
    } as Partial<Db> as Db;
    const service = new InvitationsService(db, { name: 'test', send } as Partial<Mailer> as Mailer);
    const actor = new ActorIdentity('user', 'usr_1', 'org_1', ['*'], ['admin']);

    const created = await withContext({ db, actor, correlationId: 'test' }, () =>
      service.create({ email: 'ola@example.com' }),
    );

    const sent = /accept-invite\?token=([^\s"&]+)/.exec(send.mock.calls[0]![0].text!)![1]!;
    expect(readInviteToken(decodeURIComponent(sent))).toEqual({
      token: created.token,
      mailboxProven: true,
    });
    expect(readInviteToken(created.token).mailboxProven).toBe(false);
    expect(JSON.stringify(created)).not.toContain(decodeURIComponent(sent));
  });
});
