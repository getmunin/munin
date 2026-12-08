'use client';

import { useCallback, useEffect, useState } from 'react';
import { useFormatter, useTranslations } from 'next-intl';
import { useRelativeAgo } from '../lib/use-relative';
import { api } from '../api';
import { useTranslateError } from '../i18n/translate-error';
import { LoadFailed } from '../components/load-failed';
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
import { useLoadGate } from '../lib/use-load-gate';
import { CopyField } from '../components/copy-field';
import { mcpEndpoint } from '../components/first-run/first-run-links';
import { useSetupState } from '../components/first-run/use-setup-state';
import { useSettingsLoadFailedProps } from '../lib/use-load-failed-props';
import { notify } from '../lib/notify';
import { useConfirm } from '../components/confirm-dialog';
import { ClientGlyph } from '../components/client-glyph';
import { Pill } from '@getmunin/ui';

interface TokenDto {
  id: string;
  type: string;
  scopes: string[];
  audiences: string[];
  origin: string | null;
  iconUrl: string | null;
  user?: { name: string | null; email: string } | null;
  endUserId: string | null;
  expiresAt: string | null;
  lastUsedAt: string | null;
  revokedAt: string | null;
  createdAt: string;
  count?: number;
}

type TokenStatus = 'active' | 'revoked' | 'expired';

const HIDE_BELOW_MD = 'hidden md:table-cell';
const HIDE_BELOW_LG = 'hidden lg:table-cell';

export function AgentsPage() {
  const t = useTranslations('dashboard.agents');
  const tCommon = useTranslations('common');
  const setup = useSetupState();
  const translate = useTranslateError();
  const format = useFormatter();
  const ago = useRelativeAgo();
  const confirm = useConfirm();
  const [tokens, setTokens] = useState<TokenDto[] | null>(null);
  const [revokingId, setRevokingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    const list = await api<TokenDto[]>('/v1/tokens');
    setTokens(list);
  }, []);

  const { loadError, hasLoadedOnce, retrying, tryLoad, retry } = useLoadGate(load);
  const buildLoadFailedProps = useSettingsLoadFailedProps();

  useEffect(() => {
    void tryLoad();
  }, [tryLoad]);

  async function revoke(id: string) {
    const ok = await confirm({
      title: t('revokeConfirmTitle'),
      message: t('revokeConfirm'),
      confirmLabel: t('revoke'),
      cancelLabel: tCommon('cancel'),
      destructive: true,
    });
    if (!ok) return;
    setRevokingId(id);
    try {
      await api(`/v1/tokens/${id}`, { method: 'DELETE' });
      await tryLoad();
      notify.success(t('revoked'));
    } catch (err) {
      notify.error(translate(err) || t('errors.revoke'));
    } finally {
      setRevokingId(null);
    }
  }

  if (loadError && !hasLoadedOnce) {
    return (
      <LoadFailed
        {...buildLoadFailedProps('agents', loadError, () => void retry(), retrying)}
      />
    );
  }

  const dateOf = (iso: string) =>
    format.dateTime(new Date(iso), { month: 'short', day: 'numeric', year: 'numeric' });

  const columns: SettingsTableColumn[] = [
    { key: 'token', label: t('tableToken') },
    { key: 'status', label: t('tableStatus') },
    { key: 'issued', label: t('tableIssued'), className: HIDE_BELOW_LG },
    { key: 'lastUsed', label: t('tableLastUsed'), className: HIDE_BELOW_MD },
    { key: 'expires', label: t('tableExpires'), className: HIDE_BELOW_LG },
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
        title={t('agentsTitle')}
        description={
          tokens && tokens.length > 0 ? t('agentsCount', { count: tokens.length }) : undefined
        }
      >
        {tokens === null ? (
          <SettingsTableSkeleton columns={columns} leading="circle" />
        ) : tokens.length === 0 ? (
          <SettingsRows>
            <SettingsEmptyRow>
              <span className="block font-medium text-ink dark:text-foreground">{t('emptyTitle')}</span>
              {t('emptyBody')}
              <CopyField value={mcpEndpoint(setup)} className="mt-4 max-w-[460px]" />
            </SettingsEmptyRow>
          </SettingsRows>
        ) : (
          <SettingsTable columns={columns}>
            {tokens.map((token) => {
              const status: TokenStatus =
                token.revokedAt !== null
                  ? 'revoked'
                  : token.expiresAt !== null && new Date(token.expiresAt) < new Date()
                    ? 'expired'
                    : 'active';
              const primaryName = token.origin ?? '—';
              return (
                <SettingsTableRow key={token.id}>
                  <SettingsTableCell>
                    <div className="flex items-center gap-3">
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-paper-deep dark:bg-secondary">
                        <ClientGlyph iconUrl={token.iconUrl} name={primaryName} />
                      </span>
                      <div className="min-w-0">
                        <div className="text-base font-medium text-ink break-words dark:text-foreground">
                          {primaryName}
                          {token.user && (
                            <span
                              className="ml-1.5 font-normal text-ink-mute"
                              title={token.user.email}
                            >
                              · {token.user.name ?? token.user.email}
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 font-mono text-[13px] text-ink-mute break-words">
                          {token.scopes.length > 0 ? token.scopes.join(' ') : t('noScopes')}
                        </div>
                      </div>
                    </div>
                  </SettingsTableCell>
                  <SettingsTableCell>
                    <Pill tone={status === 'active' ? 'live' : 'draft'}>
                      {t(`status.${status}`)}
                    </Pill>
                  </SettingsTableCell>
                  <SettingsTableCell tone="meta" className={HIDE_BELOW_LG}>
                    {dateOf(token.createdAt)}
                  </SettingsTableCell>
                  <SettingsTableCell tone="meta" className={HIDE_BELOW_MD}>
                    {token.lastUsedAt ? ago(token.lastUsedAt) : '—'}
                  </SettingsTableCell>
                  <SettingsTableCell tone="meta" className={HIDE_BELOW_LG}>
                    {token.expiresAt ? dateOf(token.expiresAt) : '—'}
                  </SettingsTableCell>
                  <SettingsTableCell align="right">
                    {status === 'active' ? (
                      <SettingsTableActions>
                        <SettingsRowAction
                          tone="destructive"
                          disabled={revokingId === token.id}
                          onClick={() => void revoke(token.id)}
                        >
                          {t('revoke')}
                        </SettingsRowAction>
                      </SettingsTableActions>
                    ) : null}
                  </SettingsTableCell>
                </SettingsTableRow>
              );
            })}
          </SettingsTable>
        )}
      </SettingsSection>
    </SettingsColumn>
  );
}

