'use client';

import { useCallback, useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import type { ThrellSetupDto, ThrellSetupStatusDto } from '@getmunin/types';
import { api } from '../../../api';
import { useTranslateError } from '../../../i18n/translate-error';
import { notify } from '../../../lib/notify';
import { useConfirm } from '../../confirm-dialog';
import { SettingsRowAction } from '../../settings/scaffold';
import {
  IntegrationCard,
  IntegrationMoreActions,
  IntegrationStatusPill,
  type IntegrationMoreAction,
  type IntegrationTone,
} from '../integration-card';
import { ThrellSetupDialog, type ThrellDialogStart } from './threll-setup-dialog';
import { stepsLeft, threllSteps } from './threll-steps';
import { useSaveThrellSetup } from './use-save-threll-setup';

export function ThrellCards({
  setups,
  onChanged,
}: {
  setups: readonly ThrellSetupDto[];
  onChanged: () => void;
}) {
  const t = useTranslations('integrations.threll');
  const tConnectors = useTranslations('integrations.connectors');
  const [dialog, setDialog] = useState<ThrellDialogStart | null>(null);

  return (
    <>
      {setups.map((setup) => (
        <ConnectedCard key={setup.id} setup={setup} onOpen={setDialog} onChanged={onChanged} />
      ))}
      {setups.length === 0 ? (
        <IntegrationCard
          vendor="threll"
          name={t('threllName')}
          description={t('card.description')}
          facts={[tConnectors('audience.customer')]}
          action={
            <SettingsRowAction onClick={() => setDialog({ kind: 'key' })}>
              {tConnectors('connect')}
            </SettingsRowAction>
          }
        />
      ) : null}
      {dialog ? (
        <ThrellSetupDialog
          start={dialog}
          setups={setups}
          onClose={() => setDialog(null)}
          onChanged={onChanged}
        />
      ) : null}
    </>
  );
}

interface CardState {
  pill?: { tone: IntegrationTone; label: string };
  description: string;
  active: boolean;
  action: { label: string; onClick: () => void };
}

function ConnectedCard({
  setup,
  onOpen,
  onChanged,
}: {
  setup: ThrellSetupDto;
  onOpen: (dialog: ThrellDialogStart) => void;
  onChanged: () => void;
}) {
  const t = useTranslations('integrations.threll');
  const tConnectors = useTranslations('integrations.connectors');
  const tCommon = useTranslations('common');
  const translate = useTranslateError();
  const confirm = useConfirm();
  const { save } = useSaveThrellSetup();
  const [status, setStatus] = useState<ThrellSetupStatusDto | null>(null);
  const [busy, setBusy] = useState(false);
  const { name, phone, chatEmail } = setup;

  const check = useCallback(async (): Promise<ThrellSetupStatusDto> => {
    return api<ThrellSetupStatusDto>(`/v1/threll/setups/${setup.id}/status`).catch(
      (err: unknown) => ({ ok: false, code: null, error: translate(err) }),
    );
  }, [setup.id, translate]);

  useEffect(() => {
    let stale = false;
    void check().then((next) => {
      if (!stale) setStatus(next);
    });
    return () => {
      stale = true;
    };
  }, [check, setup]);

  async function run(work: () => Promise<void>) {
    setBusy(true);
    try {
      await work();
    } catch (err) {
      notify.error(translate(err));
    } finally {
      setBusy(false);
    }
  }

  const test = () =>
    run(async () => {
      const next = await check();
      setStatus(next);
      const lookups =
        next.ok && chatEmail
          ? await api<{ ok: boolean; error?: string }>(
              `/v1/connectors/${chatEmail.connectionId}/test`,
              { method: 'POST' },
            )
          : { ok: true };
      if (!next.ok) {
        const error = translate({ code: next.code, message: next.error });
        notify.error(tConnectors('testFailed', { error }));
      } else if (!lookups.ok) {
        notify.error(tConnectors('testFailed', { error: lookups.error ?? '' }));
        onChanged();
      } else {
        notify.success(t('card.testOk'));
      }
    });

  const reconnect = () =>
    run(async () => {
      const saved = await save(setup.id, {
        phone: phone !== null,
        tools: chatEmail?.tools ?? null,
      });
      if (saved) notify.success(t('card.reconnected'));
      else notify.error(t('saveFailed'));
      onChanged();
    });

  async function remove() {
    const usage = phone && chatEmail ? 'both' : phone ? 'phone' : 'chatEmail';
    const ok = await confirm({
      title: t('remove.title', { name }),
      message: t(`remove.${usage}`, { name }),
      confirmLabel: tConnectors('delete'),
      cancelLabel: tCommon('cancel'),
      destructive: true,
    });
    if (!ok) return;
    await run(async () => {
      await api(`/v1/threll/setups/${setup.id}`, { method: 'DELETE' });
      onChanged();
    });
  }

  function stateOf(): CardState {
    const testAction = { label: tConnectors('test'), onClick: () => void test() };
    if (status?.ok === false) {
      if (status.code === 'threll_unauthorized') {
        return {
          pill: { tone: 'error', label: t('card.keyNeeded') },
          description: t('card.keyNeededBody'),
          active: false,
          action: {
            label: t('card.enterKey'),
            onClick: () => onOpen({ kind: 'edit', setup, focus: 'key' }),
          },
        };
      }
      return {
        pill: { tone: 'error', label: t('card.checkFailed') },
        description: translate({ code: status.code, message: status.error }),
        active: false,
        action: testAction,
      };
    }
    if (chatEmail?.lastTestError) {
      return {
        pill: { tone: 'error', label: t('card.lookupsFailed') },
        description: t('card.lookupsFailedBody', { name }),
        active: false,
        action: { label: tConnectors('reconnect'), onClick: () => void reconnect() },
      };
    }
    const left = stepsLeft(threllSteps(setup, status?.ok ? status.setup : null));
    if (left > 0) {
      return {
        pill: { tone: 'warning', label: t('card.stepsLeft', { count: left }) },
        description: phone ? t('card.stepsLeftBody') : t('card.stepsLeftBodyNoPhone'),
        active: false,
        action: { label: t('card.finish'), onClick: () => onOpen({ kind: 'steps', setup }) },
      };
    }
    return {
      description: t('card.description'),
      active: status !== null,
      action: testAction,
    };
  }

  const state = stateOf();
  const verifies = status?.ok === true && threllSteps(setup, status.setup).length > 0;
  const actions: IntegrationMoreAction[] = [
    ...(chatEmail
      ? [
          {
            key: 'tools',
            label: t('chooseTools'),
            onSelect: () => onOpen({ kind: 'edit', setup, focus: 'tools' }),
          } satisfies IntegrationMoreAction,
        ]
      : []),
    {
      key: 'edit',
      label: t('card.change'),
      onSelect: () => onOpen({ kind: 'edit', setup }),
    },
    ...(verifies
      ? [
          {
            key: 'address',
            label: t('card.showAddress'),
            onSelect: () => onOpen({ kind: 'steps', setup }),
          } satisfies IntegrationMoreAction,
        ]
      : []),
    {
      key: 'remove',
      label: tConnectors('delete'),
      destructive: true,
      onSelect: () => void remove(),
    },
  ];

  return (
    <IntegrationCard
      vendor="threll"
      name={t('threllName')}
      instance={name}
      description={state.description}
      facts={[
        state.active && tConnectors('statusActive'),
        t(`card.usage.${phone && chatEmail ? 'both' : phone ? 'phone' : 'chatEmail'}`),
        tConnectors('audience.customer'),
      ]}
      badge={state.pill ? <IntegrationStatusPill {...state.pill} /> : undefined}
      action={
        <>
          <SettingsRowAction onClick={state.action.onClick} disabled={busy}>
            {state.action.label}
          </SettingsRowAction>
          <IntegrationMoreActions
            title={`${t('threllName')} · ${name}`}
            description={t('card.description')}
            disabled={busy}
            actions={actions}
          />
        </>
      }
    />
  );
}
