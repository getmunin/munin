'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useFormatter, useNow, useTranslations } from 'next-intl';
import { api } from '../api';
import { useTranslateError } from '../i18n/translate-error';
import { LoadFailed } from '../components/load-failed';
import {
  SettingsColumn,
  SettingsEmptyRow,
  SettingsPageHeader,
  SettingsRows,
  SettingsSection,
  SettingsTable,
  SettingsTableActions,
  SettingsTableCell,
  SettingsTableRow,
  SettingsTableSkeleton,
  type SettingsTableColumn,
} from '../components/settings/scaffold';
import { useLoadGate } from '../lib/use-load-gate';
import { formatPhoneNumber } from '../lib/format-phone';
import { useSettingsLoadFailedProps } from '../lib/use-load-failed-props';
import { notify } from '../lib/notify';
import { useConfirm } from '../components/confirm-dialog';
import { DropdownMenuItem, Input } from '@getmunin/ui';
import { CardMenu } from '../components/card-kit';

const HIDE_BELOW_MD = 'hidden md:table-cell';

interface EndUserDto {
  id: string;
  externalId: string | null;
  email: string | null;
  phone: string | null;
  name: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export function EndUsersPage() {
  const t = useTranslations('dashboard.endUsers');
  const tCommon = useTranslations('common');
  const confirm = useConfirm();
  const translate = useTranslateError();
  const format = useFormatter();
  const now = useNow();
  const [items, setItems] = useState<EndUserDto[] | null>(null);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [query, setQuery] = useState('');

  const load = useCallback(async () => {
    const list = await api<EndUserDto[]>('/v1/end-users');
    setItems(list);
  }, []);

  const { loadError, hasLoadedOnce, retrying, tryLoad, retry } = useLoadGate(load);
  const buildLoadFailedProps = useSettingsLoadFailedProps();

  useEffect(() => {
    void tryLoad();
  }, [tryLoad]);

  const filtered = useMemo(() => {
    if (items === null) return null;
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter((u) =>
      [u.name, u.email, u.phone, u.externalId]
        .filter((v): v is string => typeof v === 'string')
        .some((v) => v.toLowerCase().includes(q)),
    );
  }, [items, query]);

  async function revokeTokens(id: string, name: string) {
    const ok = await confirm({
      title: t('revokeConfirmTitle'),
      message: t('revokeConfirm', { name }),
      confirmLabel: t('revokeActive'),
      cancelLabel: tCommon('cancel'),
      destructive: true,
    });
    if (!ok) return;
    setRevokingId(id);
    try {
      const result = await api<{ revoked: number }>(`/v1/end-users/${id}/revoke-tokens`, {
        method: 'POST',
      });
      if (result.revoked > 0) {
        notify.success(t('revokedCount', { count: result.revoked }));
      } else {
        notify.info(t('noTokensRevoked'));
      }
    } catch (err) {
      notify.error(translate(err) || t('errors.revoke'));
    } finally {
      setRevokingId(null);
    }
  }

  if (loadError && !hasLoadedOnce) {
    return (
      <LoadFailed
        {...buildLoadFailedProps('end-users', loadError, () => void retry(), retrying)}
      />
    );
  }

  const columns: SettingsTableColumn[] = [
    { key: 'person', label: t('tablePerson') },
    { key: 'externalId', label: t('tableExternalId'), className: HIDE_BELOW_MD },
    { key: 'lastContact', label: t('tableLastContact') },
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
        title={t('endUsersTitle')}
        description={
          items && items.length > 0 ? t('endUsersCount', { count: items.length }) : undefined
        }
        action={
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('searchPlaceholder')}
            aria-label={t('searchPlaceholder')}
            className="w-60 text-[13px]"
          />
        }
      >
        {filtered === null ? (
          <SettingsTableSkeleton columns={columns} leading="circle" />
        ) : filtered.length === 0 ? (
          <SettingsRows>
            <SettingsEmptyRow>
              {items && items.length === 0 ? (
                <>
                  {t('emptyTitle')}.{' '}
                  {t.rich('emptyBody', {
                    code: (chunks) => <code className="font-mono text-[13px]">{chunks}</code>,
                  })}
                </>
              ) : (
                t('emptyTitle')
              )}
            </SettingsEmptyRow>
          </SettingsRows>
        ) : (
          <SettingsTable columns={columns}>
            {filtered.map((eu) => (
              <SettingsTableRow key={eu.id}>
                <SettingsTableCell tone="primary">
                  <div className="flex items-center gap-3">
                    <Avatar name={eu.name} email={eu.email} />
                    <span className="break-words">
                      {eu.name ?? eu.email ?? (eu.phone ? formatPhoneNumber(eu.phone) : null) ?? '—'}
                    </span>
                  </div>
                </SettingsTableCell>
                <SettingsTableCell tone="mono" className={HIDE_BELOW_MD}>
                  {eu.externalId ?? '—'}
                </SettingsTableCell>
                <SettingsTableCell tone="meta">
                  {format.relativeTime(new Date(eu.updatedAt), now)}
                </SettingsTableCell>
                <SettingsTableCell align="right">
                  <SettingsTableActions>
                    <CardMenu label={tCommon('moreActions')} disabled={revokingId === eu.id}>
                      <DropdownMenuItem
                        variant="destructive"
                        onClick={() =>
                          void revokeTokens(
                            eu.id,
                            eu.name ?? eu.email ?? (eu.phone ? formatPhoneNumber(eu.phone) : null) ?? '—',
                          )
                        }
                      >
                        {t('revokeActive')}
                      </DropdownMenuItem>
                    </CardMenu>
                  </SettingsTableActions>
                </SettingsTableCell>
              </SettingsTableRow>
            ))}
          </SettingsTable>
        )}
      </SettingsSection>
    </SettingsColumn>
  );
}

function Avatar({ name, email }: { name: string | null; email: string | null }) {
  return (
    <span
      aria-hidden
      className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-paper-deep dark:bg-secondary text-[13px] font-medium text-ink dark:text-foreground"
    >
      {avatarInitials(name, email)}
    </span>
  );
}

function avatarInitials(name: string | null, email: string | null): string {
  const trimmedName = name?.trim();
  if (trimmedName) {
    return trimmedName
      .split(/\s+/)
      .map((s) => s[0])
      .filter(Boolean)
      .join('')
      .slice(0, 2)
      .toUpperCase();
  }
  const trimmedEmail = email?.trim();
  if (trimmedEmail) return trimmedEmail[0]!.toUpperCase();
  return '?';
}
