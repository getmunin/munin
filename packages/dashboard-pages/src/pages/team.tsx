'use client';

import { useCallback, useEffect, useState } from 'react';
import { useFormatter, useNow, useTranslations } from 'next-intl';
import { api } from '../api';
import { authClient } from '../auth-client';
import { useActiveRole, isOwnerOrAdmin } from '../auth/use-active-role';
import { useTranslateError } from '../i18n/translate-error';
import { LoadFailed } from '../components/load-failed';
import { useConfirm } from '../components/confirm-dialog';
import { CopyableSecret } from '../components/copyable-secret';
import { NativeSelect } from '../components/native-select';
import { useLoadGate } from '../lib/use-load-gate';
import { useSettingsLoadFailedProps } from '../lib/use-load-failed-props';
import { notify } from '../lib/notify';
import { useCountdown, useRelative, useRelativeAgo } from '../lib/use-relative';
import { initialsOf } from '../lib/initials';
import {
  SettingsColumn,
  SettingsEmptyRow,
  SettingsPageHeader,
  SettingsRowAction,
  SettingsRows,
  SettingsSection,
  SettingsTable,
  SettingsTableActions,
  SettingsTableCell,
  SettingsTableRow,
  SettingsTableSkeleton,
  type SettingsTableColumn,
} from '../components/settings/scaffold';
import {
  dialogButtonClass,
  dialogFooterClass,
  dialogHintClass,
  dialogLabelClass,
} from '../lib/dialog-style';
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Label,
  cn,
} from '@getmunin/ui';

type MemberRole = 'owner' | 'admin' | 'member';

const HIDE_BELOW_MD = 'hidden md:table-cell';
const HIDE_BELOW_LG = 'hidden lg:table-cell';

interface MemberDto {
  userId: string;
  email: string;
  name: string | null;
  role: string;
  isDefault: boolean;
  joinedAt: string;
}

interface InvitationDto {
  id: string;
  email: string;
  role: string;
  expiresAt: string;
  createdAt: string;
}

interface CreatedInvitationDto extends InvitationDto {
  token: string;
  acceptUrl: string;
  mailerConfigured: boolean;
}

interface PendingShare {
  email: string;
  acceptUrl: string;
}

export function TeamPage() {
  const t = useTranslations('dashboard.team');
  const tCommon = useTranslations('common');
  const translate = useTranslateError();
  const format = useFormatter();
  const now = useNow();
  const relative = useRelative();
  const confirm = useConfirm();
  const { data: session } = authClient.useSession();
  const { role: actorRole } = useActiveRole();
  const currentUserId = session?.user.id ?? null;
  const canEditAnyone = isOwnerOrAdmin(actorRole);
  const [members, setMembers] = useState<MemberDto[] | null>(null);
  const [invites, setInvites] = useState<InvitationDto[] | null>(null);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [editing, setEditing] = useState<MemberDto | null>(null);
  const [pendingShare, setPendingShare] = useState<PendingShare | null>(null);
  const [resendingId, setResendingId] = useState<string | null>(null);
  const [roleSavingId, setRoleSavingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [m, i] = await Promise.all([
      api<MemberDto[]>('/v1/orgs/me/members'),
      api<InvitationDto[]>('/v1/orgs/me/invitations'),
    ]);
    setMembers(m);
    setInvites(i);
  }, []);

  const { loadError, hasLoadedOnce, retrying, tryLoad, retry } = useLoadGate(load);
  const buildLoadFailedProps = useSettingsLoadFailedProps();

  useEffect(() => {
    void tryLoad();
  }, [tryLoad]);

  async function submitInvite(email: string, role: MemberRole) {
    const created = await api<CreatedInvitationDto>('/v1/orgs/me/invitations', {
      method: 'POST',
      body: JSON.stringify({ email: email.trim(), role }),
    });
    if (!created.mailerConfigured) {
      setPendingShare({ email: created.email, acceptUrl: created.acceptUrl });
    } else {
      setPendingShare(null);
    }
    await tryLoad();
  }

  async function resendInvite(invite: InvitationDto) {
    setResendingId(invite.id);
    try {
      const created = await api<CreatedInvitationDto>(
        `/v1/orgs/me/invitations/${invite.id}/resend`,
        { method: 'POST' },
      );
      if (!created.mailerConfigured) {
        setPendingShare({ email: created.email, acceptUrl: created.acceptUrl });
      } else {
        notify.success(t('inviteResent', { email: created.email }));
      }
      await tryLoad();
    } catch (err) {
      notify.error(translate(err) || t('errors.resendInvite'));
    } finally {
      setResendingId(null);
    }
  }

  async function revokeInvite(invite: InvitationDto) {
    const ok = await confirm({
      title: t('revokeInviteConfirmTitle'),
      message: t('revokeInviteConfirm', { email: invite.email }),
      confirmLabel: tCommon('revoke'),
      cancelLabel: tCommon('cancel'),
      destructive: true,
    });
    if (!ok) return;
    try {
      await api(`/v1/orgs/me/invitations/${invite.id}`, { method: 'DELETE' });
      await tryLoad();
    } catch (err) {
      notify.error(translate(err) || t('errors.revokeInvite'));
    }
  }

  async function removeMember(userId: string) {
    const ok = await confirm({
      title: t('removeConfirmTitle'),
      message: t('removeConfirm'),
      confirmLabel: t('remove'),
      cancelLabel: tCommon('cancel'),
      destructive: true,
    });
    if (!ok) return;
    try {
      await api(`/v1/orgs/me/members/${userId}`, { method: 'DELETE' });
      await tryLoad();
    } catch (err) {
      notify.error(translate(err) || t('errors.remove'));
    }
  }

  async function changeRole(userId: string, role: MemberRole) {
    setRoleSavingId(userId);
    try {
      await api(`/v1/orgs/me/members/${userId}`, {
        method: 'PATCH',
        body: JSON.stringify({ role }),
      });
      await tryLoad();
    } catch (err) {
      notify.error(translate(err) || t('errors.changeRole'));
    } finally {
      setRoleSavingId(null);
    }
  }

  async function renameMember(userId: string, name: string) {
    await api<MemberDto>(`/v1/orgs/me/members/${userId}`, {
      method: 'PATCH',
      body: JSON.stringify({ name }),
    });
    await tryLoad();
  }

  if (loadError && !hasLoadedOnce) {
    return (
      <LoadFailed
        {...buildLoadFailedProps('team', loadError, () => void retry(), retrying)}
      />
    );
  }

  const roleLabel = (role: string) =>
    role === 'owner' ? t('roleOwner') : role === 'admin' ? t('roleAdmin') : t('roleMember');

  const canChangeRole = actorRole === 'owner';
  const ownerCount = members?.filter((m) => m.role === 'owner').length ?? 0;
  const isSoleOwner = (m: MemberDto) => m.role === 'owner' && ownerCount <= 1;
  const dateOf = (iso: string) =>
    format.dateTime(new Date(iso), { month: 'short', year: 'numeric' });

  const memberColumns: SettingsTableColumn[] = [
    { key: 'name', label: t('membersTableName') },
    { key: 'email', label: t('membersTableEmail'), className: HIDE_BELOW_MD },
    { key: 'role', label: t('membersTableRole') },
    { key: 'joined', label: t('membersTableJoined'), className: HIDE_BELOW_LG },
    { key: 'actions', align: 'right' },
  ];

  const inviteColumns: SettingsTableColumn[] = [
    { key: 'email', label: t('invitesTable.email') },
    { key: 'role', label: t('invitesTable.role') },
    { key: 'sent', label: t('invitesTable.sent'), className: HIDE_BELOW_LG },
    { key: 'expires', label: t('invitesTable.expires'), className: HIDE_BELOW_MD },
    { key: 'actions', align: 'right' },
  ];

  return (
    <SettingsColumn full>
      <SettingsPageHeader
        eyebrow={t('eyebrow')}
        title={t.rich('title', { em: (chunks) => <em>{chunks}</em> })}
        description={t('subtitle')}
      />

      <SettingsSection
        title={t('membersTitle')}
        description={members ? t('membersCount', { count: members.length }) : undefined}
        action={<Button onClick={() => setInviteOpen(true)}>{t('inviteTitle')}</Button>}
      >
        {members === null ? (
          <SettingsTableSkeleton columns={memberColumns} leading="circle" />
        ) : (
          <SettingsTable columns={memberColumns}>
            {members.map((m) => (
              <SettingsTableRow key={m.userId}>
                <SettingsTableCell tone="primary">
                  <div className="flex items-center gap-3">
                    <MemberAvatar name={m.name} email={m.email} />
                    <span className="break-words">{m.name ?? m.email}</span>
                  </div>
                </SettingsTableCell>
                <SettingsTableCell tone="mute" className={HIDE_BELOW_MD}>
                  {m.email}
                </SettingsTableCell>
                <SettingsTableCell>
                  {canChangeRole && isSoleOwner(m) ? (
                    <span className="flex flex-col" title={t('soleOwnerHint')}>
                      <span>{roleLabel(m.role)}</span>
                      <span className="text-[13px] text-ink-mute">{t('soleOwner')}</span>
                    </span>
                  ) : canChangeRole ? (
                    <NativeSelect
                      aria-label={t('roleLabel')}
                      value={m.role}
                      disabled={roleSavingId === m.userId}
                      onChange={(e) => void changeRole(m.userId, e.target.value as MemberRole)}
                      wrapperClassName="w-28 sm:w-32"
                      className="h-9 text-[14.5px]"
                    >
                      <option value="owner">{t('roleOwner')}</option>
                      <option value="admin">{t('roleAdmin')}</option>
                      <option value="member">{t('roleMember')}</option>
                    </NativeSelect>
                  ) : (
                    roleLabel(m.role)
                  )}
                </SettingsTableCell>
                <SettingsTableCell tone="meta" className={HIDE_BELOW_LG}>
                  {dateOf(m.joinedAt)}
                </SettingsTableCell>
                <SettingsTableCell align="right">
                  <SettingsTableActions>
                    {(canEditAnyone || m.userId === currentUserId) && (
                      <SettingsRowAction onClick={() => setEditing(m)}>
                        {tCommon('edit')}
                      </SettingsRowAction>
                    )}
                    {canEditAnyone && m.userId !== currentUserId && !isSoleOwner(m) && (
                      <SettingsRowAction tone="destructive" onClick={() => void removeMember(m.userId)}>
                        {t('remove')}
                      </SettingsRowAction>
                    )}
                  </SettingsTableActions>
                </SettingsTableCell>
              </SettingsTableRow>
            ))}
          </SettingsTable>
        )}
      </SettingsSection>

      <SettingsSection
        title={t('invitesTitle')}
        description={
          invites && invites.length > 0
            ? t('invitesCount', { count: invites.length })
            : undefined
        }
      >
        {invites === null ? (
          <SettingsTableSkeleton columns={inviteColumns} rows={1} />
        ) : invites.length === 0 ? (
          <SettingsRows>
            <SettingsEmptyRow>
              {t('invitesEmptyTitle')}. {t('invitesEmptyBody')}
            </SettingsEmptyRow>
          </SettingsRows>
        ) : (
          <SettingsTable columns={inviteColumns}>
            {invites.map((inv) => (
              <SettingsTableRow key={inv.id}>
                <SettingsTableCell tone="primary" className="break-words">
                  {inv.email}
                </SettingsTableCell>
                <SettingsTableCell>{roleLabel(inv.role)}</SettingsTableCell>
                <SettingsTableCell tone="meta" className={HIDE_BELOW_LG}>
                  {relative(inv.createdAt)}
                </SettingsTableCell>
                <SettingsTableCell tone="meta" className={HIDE_BELOW_MD}>
                  <InviteExpiry expiresAt={inv.expiresAt} now={now} />
                </SettingsTableCell>
                <SettingsTableCell align="right">
                  <SettingsTableActions>
                    <SettingsRowAction
                      disabled={resendingId === inv.id}
                      onClick={() => void resendInvite(inv)}
                    >
                      {t('resend')}
                    </SettingsRowAction>
                    <SettingsRowAction tone="destructive" onClick={() => void revokeInvite(inv)}>
                      {tCommon('revoke')}
                    </SettingsRowAction>
                  </SettingsTableActions>
                </SettingsTableCell>
              </SettingsTableRow>
            ))}
          </SettingsTable>
        )}
      </SettingsSection>

      <InviteTeammateDialog
        open={inviteOpen}
        onOpenChange={setInviteOpen}
        onSubmit={submitInvite}
      />

      <EditMemberDialog
        member={editing}
        isSelf={editing?.userId === currentUserId}
        onClose={() => setEditing(null)}
        onSubmit={renameMember}
      />

      <Dialog
        open={pendingShare !== null}
        onOpenChange={(next) => {
          if (!next) {
            setPendingShare(null);
          }
        }}
      >
        <DialogContent>
          {pendingShare && (
            <>
              <DialogHeader>
                <DialogTitle>{t('manualShareTitle')}</DialogTitle>
                <DialogDescription>
                  {t.rich('manualShareBody', {
                    code: (chunks) => (
                      <code className="bg-paper-deep dark:bg-secondary px-1.5 py-0.5 font-mono text-[13px] text-ink dark:text-foreground">
                        {chunks}
                      </code>
                    ),
                  })}
                </DialogDescription>
              </DialogHeader>
              <div className="mt-2">
                <CopyableSecret
                  label={t('manualShareLinkLabel')}
                  value={pendingShare.acceptUrl}
                  hint={t('manualShareValid')}
                />
              </div>
              <DialogFooter className={dialogFooterClass}>
                <Button
                  variant="accent"
                  className={dialogButtonClass}
                  onClick={() => setPendingShare(null)}
                >
                  {tCommon('gotIt')}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </SettingsColumn>
  );
}

function isExpired(expiresAt: string, now: Date): boolean {
  return new Date(expiresAt).getTime() <= now.getTime();
}

function InviteExpiry({ expiresAt, now }: { expiresAt: string; now: Date }) {
  const t = useTranslations('dashboard.team');
  const countdown = useCountdown();
  const ago = useRelativeAgo();
  if (!isExpired(expiresAt, now)) return <>{countdown(expiresAt)}</>;
  return <span className="text-destructive">{t('invitesExpired', { when: ago(expiresAt) })}</span>;
}

function MemberAvatar({ name, email }: { name: string | null; email: string }) {
  return (
    <span
      aria-hidden
      className="hidden size-9 shrink-0 items-center sm:inline-flex justify-center rounded-full bg-paper-deep text-[13px] font-medium text-ink dark:bg-secondary dark:text-foreground"
    >
      {initialsOf(name, email)}
    </span>
  );
}

function EditMemberDialog({
  member,
  isSelf,
  onClose,
  onSubmit,
}: {
  member: MemberDto | null;
  isSelf: boolean;
  onClose: () => void;
  onSubmit: (userId: string, name: string) => Promise<void>;
}) {
  const t = useTranslations('dashboard.team');
  const tCommon = useTranslations('common');
  const translate = useTranslateError();
  const [name, setName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (member) {
      setName(member.name ?? '');
      setError(null);
      setSubmitting(false);
    }
  }, [member]);

  if (!member) {
    return (
      <Dialog open={false} onOpenChange={(open) => { if (!open) onClose(); }}>
        <DialogContent />
      </Dialog>
    );
  }

  const trimmed = name.trim();
  const dirty = trimmed.length > 0 && trimmed !== (member.name ?? '');

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!member || !dirty) return;
    setSubmitting(true);
    setError(null);
    try {
      await onSubmit(member.userId, trimmed);
      if (isSelf) {
        try {
          await authClient.updateUser({ name: trimmed });
        } catch {}
      }
      onClose();
    } catch (err) {
      setError(translate(err) || t('errors.rename'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t('editNameTitle')}</DialogTitle>
          <DialogDescription>{t('editNameSubtitle')}</DialogDescription>
        </DialogHeader>
        <form className="flex flex-col gap-4" onSubmit={(e) => void submit(e)}>
          <div className="space-y-2">
            <Label htmlFor="edit-member-name" className={dialogLabelClass}>
              {t('editNameLabel')}
            </Label>
            <Input
              id="edit-member-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={128}
              required
              autoFocus
            />
            {!isSelf && (
              <p className={dialogHintClass}>{member.email}</p>
            )}
          </div>

          {error && (
            <p className={cn(dialogHintClass, 'text-destructive')} role="alert">
              {error}
            </p>
          )}

          <DialogFooter className={dialogFooterClass}>
            <Button
              type="button"
              variant="outline"
              className={dialogButtonClass}
              onClick={onClose}
            >
              {tCommon('cancel')}
            </Button>
            <Button
              type="submit"
              variant="accent"
              className={dialogButtonClass}
              disabled={submitting || !dirty}
            >
              {submitting ? tCommon('saving') : tCommon('save')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function InviteTeammateDialog({
  open,
  onOpenChange,
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (email: string, role: MemberRole) => Promise<void>;
}) {
  const t = useTranslations('dashboard.team');
  const tCommon = useTranslations('common');
  const translate = useTranslateError();
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<MemberRole>('member');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setEmail('');
      setRole('member');
      setError(null);
      setSubmitting(false);
    }
  }, [open]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!email.trim()) return;
    setSubmitting(true);
    setError(null);
    try {
      await onSubmit(email.trim(), role);
      onOpenChange(false);
    } catch (err) {
      setError(translate(err) || t('errors.invite'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t('inviteModalTitle')}</DialogTitle>
          <DialogDescription>{t('inviteModalSub')}</DialogDescription>
        </DialogHeader>
        <form className="flex flex-col gap-4" onSubmit={(e) => void submit(e)}>
          <div className="space-y-2">
            <Label htmlFor="invite-email" className={dialogLabelClass}>
              {t('emailLabel')}
            </Label>
            <Input
              id="invite-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={t('emailPlaceholder')}
              required
              autoFocus
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="invite-role" className={dialogLabelClass}>
              {t('roleLabel')}
            </Label>
            <NativeSelect
              id="invite-role"
              value={role}
              onChange={(e) => setRole(e.target.value as MemberRole)}
            >
              <option value="member">{t('roleMember')}</option>
              <option value="admin">{t('roleAdmin')}</option>
              <option value="owner">{t('roleOwner')}</option>
            </NativeSelect>
            <p className={dialogHintClass}>{t('inviteModalRoleHint')}</p>
          </div>

          {error && (
            <p className={cn(dialogHintClass, 'text-destructive')} role="alert">
              {error}
            </p>
          )}

          <DialogFooter className={dialogFooterClass}>
            <Button
              type="button"
              variant="outline"
              className={dialogButtonClass}
              onClick={() => onOpenChange(false)}
            >
              {tCommon('cancel')}
            </Button>
            <Button
              type="submit"
              variant="accent"
              className={dialogButtonClass}
              disabled={submitting}
            >
              {submitting ? t('sending') : t('inviteModalSubmit')}
              <span aria-hidden className="ml-1 font-mono">↵</span>
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

