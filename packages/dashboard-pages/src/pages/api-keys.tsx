'use client';

import { useCallback, useEffect, useId, useState } from 'react';
import { useFormatter, useTranslations } from 'next-intl';
import { useRelativeAgo } from '../lib/use-relative';
import { api } from '../api';
import { useTranslateError } from '../i18n/translate-error';
import { LoadFailed } from '../components/load-failed';
import { useLoadGate } from '../lib/use-load-gate';
import { useSettingsLoadFailedProps } from '../lib/use-load-failed-props';
import { notify } from '../lib/notify';
import { useConfirm } from '../components/confirm-dialog';
import { CopyField } from '../components/copy-field';
import {
  dialogButtonClass,
  dialogFooterClass,
  dialogHintClass,
  dialogLabelClass,
} from '../lib/dialog-style';
import {
  CheckboxRow,
  RowGroup,
  RowGroupItem,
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
import { CONSENT_MODULE_ORDER, groupConsentScopes } from '../auth/consent-scopes';
import { SUPPORTED_SCOPES } from '@getmunin/types';
import {
  Button,
  Checkbox,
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

const ALL_SCOPES_VALUE = '*';
const HIDE_BELOW_LG = 'hidden lg:table-cell';

const MODULE_SCOPE_DEFS = CONSENT_MODULE_ORDER.map((module) => ({
  module,
  read: (SUPPORTED_SCOPES as readonly string[]).includes(`${module}:read`),
  write: (SUPPORTED_SCOPES as readonly string[]).includes(`${module}:write`),
})).filter((def) => def.read || def.write);

type ModuleScopeSelection = Record<string, { read: boolean; write: boolean }>;

interface ApiKeySummary {
  id: string;
  name: string;
  prefix: string;
  scopes: string[];
  lastUsedAt: string | null;
  createdAt: string;
}

interface CreatedApiKey {
  id: string;
  name: string;
  key: string;
  prefix: string;
  scopes: string[];
  createdAt: string;
}

export function ApiKeysPage() {
  const t = useTranslations('dashboard.apiKeys');
  const tCommon = useTranslations('common');
  const translate = useTranslateError();
  const format = useFormatter();
  const ago = useRelativeAgo();
  const confirm = useConfirm();
  const [keys, setKeys] = useState<ApiKeySummary[] | null>(null);
  const [mintOpen, setMintOpen] = useState(false);
  const [revokingId, setRevokingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    const list = await api<ApiKeySummary[]>('/v1/api-keys');
    setKeys(list);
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
      await api(`/v1/api-keys/${id}`, { method: 'DELETE' });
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
        {...buildLoadFailedProps('api-keys', loadError, () => void retry(), retrying)}
      />
    );
  }

  const dateOf = (iso: string) =>
    format.dateTime(new Date(iso), { month: 'short', day: 'numeric', year: 'numeric' });

  const columns: SettingsTableColumn[] = [
    { key: 'name', label: t('tableName') },
    { key: 'scopes', label: t('tableScopes'), className: HIDE_BELOW_LG },
    { key: 'created', label: t('tableCreated'), className: HIDE_BELOW_LG },
    { key: 'lastUsed', label: t('tableLastUsed') },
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
        title={t('activeKeysTitle')}
        description={keys && keys.length > 0 ? t('keysCount', { count: keys.length }) : undefined}
        action={<Button onClick={() => setMintOpen(true)}>{t('mintNew')}</Button>}
      >
        {keys === null ? (
          <SettingsTableSkeleton columns={columns} />
        ) : keys.length === 0 ? (
          <SettingsRows>
            <SettingsEmptyRow>
              {t('emptyTitle')}. {t('emptyBody')}
            </SettingsEmptyRow>
          </SettingsRows>
        ) : (
          <SettingsTable columns={columns}>
            {keys.map((k) => (
              <SettingsTableRow key={k.id}>
                <SettingsTableCell tone="primary" className="break-words">
                  {k.name}
                </SettingsTableCell>
                <SettingsTableCell tone="mute" className={HIDE_BELOW_LG}>
                  <ScopeSummary scopes={k.scopes} />
                </SettingsTableCell>
                <SettingsTableCell tone="meta" className={HIDE_BELOW_LG}>
                  {dateOf(k.createdAt)}
                </SettingsTableCell>
                <SettingsTableCell tone="meta">
                  {k.lastUsedAt ? ago(k.lastUsedAt) : '—'}
                </SettingsTableCell>
                <SettingsTableCell align="right">
                  <SettingsTableActions>
                    <SettingsRowAction
                      tone="destructive"
                      disabled={revokingId === k.id}
                      onClick={() => void revoke(k.id)}
                    >
                      {t('revoke')}
                    </SettingsRowAction>
                  </SettingsTableActions>
                </SettingsTableCell>
              </SettingsTableRow>
            ))}
          </SettingsTable>
        )}
      </SettingsSection>

      <MintKeyDialog
        open={mintOpen}
        onOpenChange={setMintOpen}
        onMinted={() => {
          void tryLoad();
        }}
      />
    </SettingsColumn>
  );
}

function ScopeSummary({ scopes }: { scopes: string[] }) {
  const t = useTranslations('dashboard.apiKeys');
  const tModules = useTranslations('dashboard.oauthConsent.modules');
  if (scopes.includes(ALL_SCOPES_VALUE)) return <>{t('scopeFullAccess')}</>;
  const groups = groupConsentScopes(scopes).filter((g) => g.described);
  if (groups.length === 0) return <>{t('scopeNone')}</>;
  return (
    <>
      {groups
        .map(
          (g) =>
            `${tModules(g.module)} (${
              g.read && g.write ? t('scopeReadWrite') : g.write ? t('scopeWrite') : t('scopeRead')
            })`,
        )
        .join(', ')}
    </>
  );
}

function MintKeyDialog({
  open,
  onOpenChange,
  onMinted,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onMinted: () => void;
}) {
  const t = useTranslations('dashboard.apiKeys');
  const tCommon = useTranslations('common');
  const tModules = useTranslations('dashboard.oauthConsent.modules');
  const tModuleDescriptions = useTranslations('dashboard.oauthConsent.moduleDescriptions');
  const tActions = useTranslations('dashboard.oauthConsent.actions');
  const translate = useTranslateError();
  const [name, setName] = useState('');
  const [fullAccess, setFullAccess] = useState(false);
  const [moduleScopes, setModuleScopes] = useState<ModuleScopeSelection>({});
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<CreatedApiKey | null>(null);

  useEffect(() => {
    if (open) {
      setName('');
      setFullAccess(false);
      setModuleScopes({});
      setCreated(null);
      setError(null);
      setCreating(false);
    }
  }, [open]);

  const scopes = fullAccess
    ? [ALL_SCOPES_VALUE]
    : MODULE_SCOPE_DEFS.flatMap(({ module, read, write }) => {
        const selection = moduleScopes[module];
        const out: string[] = [];
        if (read && selection?.read) out.push(`${module}:read`);
        if (write && selection?.write) out.push(`${module}:write`);
        return out;
      });

  function toggleModuleScope(module: string, action: 'read' | 'write') {
    setModuleScopes((prev) => {
      const current = prev[module] ?? { read: false, write: false };
      return { ...prev, [module]: { ...current, [action]: !current[action] } };
    });
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || scopes.length === 0) return;
    setCreating(true);
    setError(null);
    try {
      const result = await api<CreatedApiKey>('/v1/api-keys', {
        method: 'POST',
        body: JSON.stringify({ name: name.trim(), scopes }),
      });
      setCreated(result);
      onMinted();
    } catch (err) {
      setError(translate(err) || t('errors.create'));
    } finally {
      setCreating(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        {created ? (
          <>
            <DialogHeader>
              <DialogTitle>{t('revealTitle')}</DialogTitle>
              <DialogDescription>{t('revealSub')}</DialogDescription>
            </DialogHeader>
            <div className="flex flex-col gap-3 mt-2">
              <p className="text-sm text-ink dark:text-foreground rounded-input bg-warning-tint px-3.5 py-2.5">
                {t('revealWarning')}
              </p>
              <KeyReveal value={created.key} />
            </div>
            <DialogFooter className={dialogFooterClass}>
              <Button
                variant="accent"
                className={dialogButtonClass}
                onClick={() => onOpenChange(false)}
              >
                {t('revealDone')}
              </Button>
            </DialogFooter>
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>{t('mintModalTitle')}</DialogTitle>
              <DialogDescription>{t('mintModalSub')}</DialogDescription>
            </DialogHeader>
            <form className="flex flex-col gap-4 mt-2" onSubmit={(e) => void submit(e)}>
              <div className="space-y-2">
                <Label htmlFor="mint-name" className={dialogLabelClass}>
                  {t('nameLabel')}
                </Label>
                <Input
                  id="mint-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={t('namePlaceholder')}
                  required
                  autoFocus
                />
                <p className={dialogHintClass}>{t('nameHint')}</p>
              </div>

              <div className="space-y-2">
                <CheckboxRow
                  checked={fullAccess}
                  onChange={() => setFullAccess((v) => !v)}
                  title={t('fullAccessTitle')}
                  description={t('fullAccessDescription')}
                />
              </div>

              {!fullAccess && (
                <div className="space-y-2">
                  <Label className={dialogLabelClass}>{t('scopesLabel')}</Label>
                  <div className="max-h-64 overflow-y-auto border-[1px] border-rule-soft px-3 dark:border-rule-on-dark rounded-md">
                    <RowGroup>
                      {MODULE_SCOPE_DEFS.map((def) => {
                        const selection = moduleScopes[def.module] ?? { read: false, write: false };
                        return (
                          <RowGroupItem key={def.module}>
                            <div className="flex items-start justify-between gap-4">
                              <div className="min-w-0">
                                <div className="text-base font-medium text-ink dark:text-foreground">
                                  {tModules(def.module)}
                                </div>
                                <div className="mt-0.5 text-[14.5px] leading-[1.45] text-ink-mute">
                                  {tModuleDescriptions(`${def.module}.${def.write ? 'readWrite' : 'read'}`)}
                                </div>
                              </div>
                              <div className="flex shrink-0 items-center gap-3 pt-0.5">
                                {def.read && (
                                  <ScopeCheckbox
                                    label={tActions('read')}
                                    checked={selection.read}
                                    onChange={() => toggleModuleScope(def.module, 'read')}
                                  />
                                )}
                                {def.write && (
                                  <ScopeCheckbox
                                    label={tActions('write')}
                                    checked={selection.write}
                                    onChange={() => toggleModuleScope(def.module, 'write')}
                                  />
                                )}
                              </div>
                            </div>
                          </RowGroupItem>
                        );
                      })}
                    </RowGroup>
                  </div>
                  {scopes.length === 0 && (
                    <p className={dialogHintClass}>{t('scopesEmptyHint')}</p>
                  )}
                </div>
              )}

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
                  disabled={creating || scopes.length === 0}
                >
                  {creating ? tCommon('creating') : t('mintModalSubmit')}
                  <span aria-hidden className="ml-1 font-mono">↵</span>
                </Button>
              </DialogFooter>
            </form>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

function KeyReveal({ value }: { value: string }) {
  return <CopyField value={value} />;
}

function ScopeCheckbox({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: () => void;
}) {
  const id = useId();
  return (
    <label htmlFor={id} className="flex cursor-pointer items-center gap-1.5 text-[14.5px] text-ink-soft dark:text-foreground/80">
      <Checkbox id={id} checked={checked} onCheckedChange={onChange} />
      {label}
    </label>
  );
}
