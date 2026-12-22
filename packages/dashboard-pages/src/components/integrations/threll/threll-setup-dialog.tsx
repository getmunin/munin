'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Button, Dialog, DialogContent, DialogTitle, Input, cn } from '@getmunin/ui';
import type { ThrellSetupDto, ThrellWorkersDto } from '@getmunin/types';
import { api } from '../../../api';
import { useTranslateError } from '../../../i18n/translate-error';
import { notify } from '../../../lib/notify';
import { FormError, toFormError, type FormErrorDetail } from '../../form-error';
import { FormField } from '../../form-field';
import { SettingsRowAction } from '../../settings/scaffold';
import { VendorIcon } from '../vendor-catalog';
import { ThrellSelect, ThrellUseFor } from './threll-choice-fields';
import { ThrellDialogFrame } from './threll-dialog-frame';
import { ThrellStepsStage } from './threll-steps-stage';
import { useSaveThrellSetup } from './use-save-threll-setup';
import { useThrellChoice } from './use-threll-choice';

export type ThrellDialogStart =
  | { kind: 'key' }
  | { kind: 'choose'; apiKey: string; account: ThrellWorkersDto }
  | { kind: 'edit'; setup: ThrellSetupDto; focus?: 'tools' | 'key' }
  | { kind: 'steps'; setup: ThrellSetupDto; justConnected?: boolean };

export function fetchThrellAccount(apiKey: string): Promise<ThrellWorkersDto> {
  return api<ThrellWorkersDto>('/v1/threll/workers', {
    method: 'POST',
    body: JSON.stringify({ apiKey }),
  });
}

export function ThrellSetupDialog({
  start,
  setups,
  onBack,
  onClose,
  onChanged,
}: {
  start: ThrellDialogStart;
  setups: readonly ThrellSetupDto[];
  onBack?: () => void;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [stage, setStage] = useState(start);
  const [others] = useState(setups);

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        className={cn(
          'flex max-h-[92dvh] flex-col overflow-hidden p-0',
          stage.kind === 'key' ? 'max-w-[720px]' : 'max-w-[560px]',
        )}
      >
        {stage.kind === 'key' ? (
          <KeyStage
            onClose={onClose}
            onContinue={(apiKey, account) => setStage({ kind: 'choose', apiKey, account })}
          />
        ) : null}
        {stage.kind === 'choose' ? (
          <ChooseStage
            apiKey={stage.apiKey}
            account={stage.account}
            setups={others}
            onBack={() => {
              if (onBack) onBack();
              else setStage({ kind: 'key' });
            }}
            onSaved={(setup) => {
              onChanged();
              setStage({ kind: 'steps', setup, justConnected: true });
            }}
          />
        ) : null}
        {stage.kind === 'edit' ? (
          <EditStage
            setup={stage.setup}
            focus={stage.focus}
            setups={others}
            onClose={onClose}
            onSaved={(setup) => {
              onChanged();
              const nowOnChat = setup.chatEmail && !stage.setup.chatEmail;
              if (nowOnChat || setup.id !== stage.setup.id) setStage({ kind: 'steps', setup });
              else onClose();
            }}
          />
        ) : null}
        {stage.kind === 'steps' ? (
          <ThrellStepsStage
            setup={stage.setup}
            justConnected={stage.justConnected ?? false}
            onClose={() => {
              onChanged();
              onClose();
            }}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function KeyStage({
  onClose,
  onContinue,
}: {
  onClose: () => void;
  onContinue: (apiKey: string, account: ThrellWorkersDto) => void;
}) {
  const t = useTranslations('integrations.threll');
  const tConnectors = useTranslations('integrations.connectors');
  const tCommon = useTranslations('common');
  const translate = useTranslateError();
  const [apiKey, setApiKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<FormErrorDetail | null>(null);

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      onContinue(apiKey.trim(), await fetchThrellAccount(apiKey.trim()));
    } catch (err) {
      setError(toFormError(err, translate(err)));
      setBusy(false);
    }
  }

  return (
    <form
      className="flex min-h-0 flex-col"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <div className="flex items-center gap-4 border-b-[1px] border-rule-soft px-5 py-5 dark:border-rule-on-dark sm:px-8">
        <VendorIcon vendor="threll" label={t('threllName')} size={56} markSize={30} />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <DialogTitle>{t('key.title')}</DialogTitle>
          <span className="text-[13px] font-medium text-ink-label">{t('key.category')}</span>
        </div>
        <span className="flex-none self-start text-[13px] font-medium text-ink-mute">
          {t('stepOf', { step: 1 })}
        </span>
      </div>
      <div className="grid min-h-0 grid-cols-1 overflow-y-auto sm:grid-cols-[260px_1fr]">
        <div className="flex flex-col gap-3 border-b-[1px] border-rule-soft bg-paper-deep px-5 py-5 dark:border-rule-on-dark dark:bg-secondary sm:border-b-0 sm:border-r-[1px] sm:px-7">
          <span className="text-[13px] font-medium text-ink-label">
            {tConnectors('whatAgentsGet')}
          </span>
          <ul className="flex flex-col">
            {(['calls', 'lookups', 'verified'] as const).map((key) => (
              <li
                key={key}
                className="border-b-[1px] border-rule-soft py-2.5 text-[14.5px] leading-snug text-ink last:border-0 dark:border-rule-on-dark dark:text-foreground"
              >
                {t(`key.gets.${key}`)}
              </li>
            ))}
          </ul>
          <p className="text-[13px] font-medium text-ink-mute">{t('key.storage')}</p>
        </div>
        <div className="flex flex-col gap-4 px-5 py-5 sm:px-8">
          <ApiKeyField value={apiKey} onChange={setApiKey} hint={t('key.hint')} />
          {error ? <FormError detail={error} /> : null}
        </div>
      </div>
      <div className="flex justify-end gap-2.5 rounded-b-panel border-t-[1px] border-rule-soft bg-paper-deep px-5 py-3.5 dark:border-rule-on-dark dark:bg-secondary sm:px-8">
        <Button type="button" variant="outline" onClick={onClose} disabled={busy}>
          {tCommon('cancel')}
        </Button>
        <Button type="submit" disabled={busy || !apiKey.trim()} pending={busy}>
          {tCommon('continue')}
        </Button>
      </div>
    </form>
  );
}

function ApiKeyField({
  value,
  onChange,
  hint,
}: {
  value: string;
  onChange: (next: string) => void;
  hint: string;
}) {
  const t = useTranslations('integrations.threll');
  return (
    <FormField label={t('apiKey')} hint={hint}>
      <Input
        type="password"
        aria-label={t('apiKey')}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        maxLength={256}
        autoComplete="off"
      />
    </FormField>
  );
}

function ChooseStage({
  apiKey,
  account,
  setups,
  onBack,
  onSaved,
}: {
  apiKey: string;
  account: ThrellWorkersDto;
  setups: readonly ThrellSetupDto[];
  onBack: () => void;
  onSaved: (setup: ThrellSetupDto) => void;
}) {
  const t = useTranslations('integrations.threll');
  const tCommon = useTranslations('common');
  const free = account.workers.filter((worker) => !setups.some((setup) => setup.id === worker.id));
  const [workerId, setWorkerId] = useState(free[0]?.id ?? '');
  const choice = useThrellChoice({ apiKey }, workerId);
  const { save, saving, error } = useSaveThrellSetup();
  const name = account.workers.find((worker) => worker.id === workerId)?.name ?? '';

  async function submit() {
    const saved = await save(workerId, { apiKey, ...choice.payload });
    if (saved) onSaved(saved);
  }

  return (
    <ThrellDialogFrame
      eyebrow={account.accountName ? t('eyebrow', { name: account.accountName }) : t('threllName')}
      step={t('stepOf', { step: 2 })}
      title={t('choose.title')}
      secondary={{ label: tCommon('back'), onClick: onBack, disabled: saving }}
      primary={{
        label: t('choose.connect'),
        disabled: saving || !workerId || !choice.valid,
        pending: saving,
      }}
      onSubmit={() => void submit()}
    >
      {workerId ? (
        <>
          <ThrellSelect
            value={workerId}
            account={account}
            setups={setups}
            onChange={setWorkerId}
          />
          <ThrellUseFor name={name} choice={choice} showTools />
        </>
      ) : (
        <p className="text-[14.5px] leading-relaxed text-ink-mute">
          {account.workers.length === 0 ? t('choose.empty') : t('choose.allTaken')}
        </p>
      )}
      {error ? <FormError detail={error} /> : null}
    </ThrellDialogFrame>
  );
}

function EditStage({
  setup,
  focus,
  setups,
  onClose,
  onSaved,
}: {
  setup: ThrellSetupDto;
  focus?: 'tools' | 'key';
  setups: readonly ThrellSetupDto[];
  onClose: () => void;
  onSaved: (setup: ThrellSetupDto) => void;
}) {
  const t = useTranslations('integrations.threll');
  const tCommon = useTranslations('common');
  const [account, setAccount] = useState<ThrellWorkersDto | null>(null);
  const [workerId, setWorkerId] = useState(setup.id);
  const [keyOpen, setKeyOpen] = useState(focus === 'key');
  const [apiKey, setApiKey] = useState('');
  const [toolsOpen, setToolsOpen] = useState(focus === 'tools' || !setup.chatEmail);
  const choice = useThrellChoice({ setupId: setup.id }, workerId, setup);
  const { save, saving, error } = useSaveThrellSetup();
  const moved = workerId !== setup.id;
  const name = account?.workers.find((worker) => worker.id === workerId)?.name ?? setup.name;
  const accountName = account?.accountName ?? setup.accountName;

  useEffect(() => {
    let stale = false;
    api<ThrellWorkersDto>('/v1/threll/workers', {
      method: 'POST',
      body: JSON.stringify({ setupId: setup.id }),
    })
      .then((result) => {
        if (!stale) setAccount(result);
      })
      .catch(() => undefined);
    return () => {
      stale = true;
    };
  }, [setup.id]);

  async function submit() {
    const saved = await save(workerId, {
      ...choice.payload,
      ...(apiKey.trim() && { apiKey: apiKey.trim() }),
      ...(moved && { replaces: setup.id }),
    });
    if (!saved) return;
    notify.success(t('edit.saved'));
    onSaved(saved);
  }

  return (
    <ThrellDialogFrame
      eyebrow={accountName ? t('eyebrow', { name: accountName }) : t('threllName')}
      title={t('edit.title')}
      secondary={{ label: tCommon('cancel'), onClick: onClose, disabled: saving }}
      primary={{
        label: tCommon('save'),
        disabled: saving || !choice.valid || (focus === 'key' && !apiKey.trim()),
        pending: saving,
      }}
      onSubmit={() => void submit()}
    >
      <ThrellSelect
        value={workerId}
        currentName={setup.name}
        account={account}
        setups={setups}
        ownId={setup.id}
        onChange={setWorkerId}
      />
      <ThrellUseFor
        name={name}
        choice={focus === 'key' ? { ...choice, toolsError: null } : choice}
        showTools={toolsOpen && focus !== 'key'}
        chatEmailExtra={
          choice.chatEmail && !toolsOpen ? (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pl-7 text-[13px] text-ink-mute">
              {t('edit.toolCount', { count: choice.ticked.size })}
              {focus === 'key' ? null : (
                <SettingsRowAction onClick={() => setToolsOpen(true)}>
                  {t('chooseTools')}
                </SettingsRowAction>
              )}
            </div>
          ) : null
        }
      />
      {keyOpen ? (
        <ApiKeyField value={apiKey} onChange={setApiKey} hint={t('edit.keyHint')} />
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t-[1px] border-rule-soft pt-4 dark:border-rule-on-dark">
          <div>
            <p className="text-[14.5px] font-medium text-ink dark:text-foreground">{t('apiKey')}</p>
            <p className="text-[13px] text-ink-mute">{t('edit.keySaved')}</p>
          </div>
          <SettingsRowAction onClick={() => setKeyOpen(true)}>
            {t('edit.replaceKey')}
          </SettingsRowAction>
        </div>
      )}
      {error ? <FormError detail={error} /> : null}
    </ThrellDialogFrame>
  );
}
