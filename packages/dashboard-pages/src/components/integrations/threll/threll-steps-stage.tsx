'use client';

import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import { Check } from 'lucide-react';
import type { ThrellSetupDto, ThrellSetupStatusDto, ThrellToolsDto } from '@getmunin/types';
import { api } from '../../../api';
import { useTranslateError } from '../../../i18n/translate-error';
import { CopyField, PortalLink } from '../setup-dialog-kit';
import { ThrellDialogFrame } from './threll-dialog-frame';
import { stepsLeft, threllSteps, type ThrellStep } from './threll-steps';

const VIPPS_PORTAL_URL = 'https://portal.vippsmobilepay.com';

function Step({ done, title, children }: { done: boolean; title: string; children?: ReactNode }) {
  const t = useTranslations('integrations.threll');
  return (
    <li className="flex gap-3 border-t-[1px] border-rule-soft py-4 first:border-0 first:pt-0 dark:border-rule-on-dark">
      <span
        role="img"
        aria-label={done ? t('steps.done') : t('steps.todo')}
        className={
          done
            ? 'mt-0.5 flex size-4 flex-none items-center justify-center rounded-full bg-success text-paper'
            : 'mt-0.5 size-4 flex-none rounded-full border-[1.5px] border-rule-field'
        }
      >
        {done ? <Check aria-hidden className="size-2.5" strokeWidth={3.5} /> : null}
      </span>
      <div className="min-w-0 flex-1 space-y-2">
        <p className="text-[14.5px] font-medium leading-snug text-ink dark:text-foreground">
          {title}
        </p>
        {children ? (
          <div className="space-y-2.5 text-[13.5px] leading-relaxed text-ink-mute">{children}</div>
        ) : null}
      </div>
    </li>
  );
}

function StepItem({ step, name, live }: { step: ThrellStep; name: string; live: ThrellToolsDto }) {
  const t = useTranslations('integrations.threll.steps');
  const tCommon = useTranslations('common');
  const { vipps, links } = live;

  if (step.key === 'vipps') {
    if (step.done) return <Step done title={t('vippsConnected')} />;
    return (
      <Step done={false} title={t('connectVipps')}>
        <p>
          {vipps.birthDate === 'not_needed'
            ? t('connectVippsBody', { name })
            : t('connectVippsBodyBirthDate', { name })}
        </p>
        <p><PortalLink href={links.integrations}>{t('openIntegrations')}</PortalLink></p>
      </Step>
    );
  }
  if (step.key === 'birthDate') {
    if (step.done) return <Step done title={t('birthDateOn')} />;
    return (
      <Step done={false} title={t('birthDate')}>
        <p>{t('birthDateBody', { name })}</p>
        <p><PortalLink href={links.vipps}>{t('openVipps')}</PortalLink></p>
      </Step>
    );
  }
  if (!vipps.connected) {
    return (
      <Step done={false} title={t('returnAddress')}>
        <p>{t('returnAddressLater')}</p>
      </Step>
    );
  }
  return (
    <Step done={step.done} title={step.done ? t('returnAddressDone') : t('returnAddress')}>
      <p>{step.done ? t('returnAddressDoneBody') : t('returnAddressBody')}</p>
      <CopyField
        value={vipps.callbackUrl}
        copyLabel={tCommon('copy')}
        copiedLabel={tCommon('copied')}
      />
      <p><PortalLink href={VIPPS_PORTAL_URL}>{t('openPortal')}</PortalLink></p>
      {step.done ? null : <p className="text-[13px]">{t('returnAddressUnchecked')}</p>}
    </Step>
  );
}

export function ThrellStepsStage({
  setup,
  justConnected,
  onClose,
}: {
  setup: ThrellSetupDto;
  justConnected: boolean;
  onClose: () => void;
}) {
  const t = useTranslations('integrations.threll');
  const tCommon = useTranslations('common');
  const translate = useTranslateError();
  const [status, setStatus] = useState<ThrellSetupStatusDto | null>(null);
  const [checking, setChecking] = useState(true);

  const check = useCallback(async () => {
    setChecking(true);
    try {
      setStatus(await api<ThrellSetupStatusDto>(`/v1/threll/setups/${setup.id}/status`));
    } catch (err) {
      setStatus({ ok: false, code: null, error: translate(err) });
    } finally {
      setChecking(false);
    }
  }, [setup.id, translate]);

  useEffect(() => {
    void check();
  }, [check]);

  const { name } = setup;
  const live = status?.ok ? status.setup : null;
  const steps = threllSteps(setup, live);
  const left = stepsLeft(steps);
  const vippsMissing = steps.some((step) => step.key === 'vipps' && !step.done);

  function heading(): { title: string; lede?: string } {
    if (status === null) return { title: t('threllName') };
    if (!status.ok || steps.length === 0) {
      return {
        title: justConnected ? t('steps.connectedTitle', { name }) : t('steps.vippsTitle'),
        lede: justConnected ? t(`steps.use.${usage(setup)}`, { name }) : undefined,
      };
    }
    if (left === 0) return { title: t('steps.allDoneTitle'), lede: t('steps.allDone') };
    const calls = setup.phone ? 'withPhone' : 'withoutPhone';
    if (vippsMissing) {
      return { title: t('steps.noVippsTitle'), lede: t(`steps.noVipps.${calls}`) };
    }
    return { title: t('steps.leftTitle', { count: left }), lede: t(`steps.left.${calls}`) };
  }

  const { title, lede } = heading();
  return (
    <ThrellDialogFrame
      eyebrow={t('eyebrow', { name })}
      step={justConnected ? t('stepOf', { step: 3 }) : undefined}
      title={title}
      lede={lede}
      secondary={
        left > 0 || status?.ok === false
          ? { label: t('steps.checkAgain'), onClick: () => void check(), pending: checking }
          : undefined
      }
      primary={{ label: tCommon('close'), onClick: onClose }}
    >
      {status === null ? (
        <p className="text-[14.5px] text-ink-mute">{t('steps.checking')}</p>
      ) : null}
      {status?.ok === false ? (
        <p className="text-[14.5px] text-destructive" role="alert">
          {t('steps.checkFailed', { error: translate({ code: status.code, message: status.error }) })}
        </p>
      ) : null}
      {live && steps.length > 0 ? (
        <ul>
          {steps.map((step) => (
            <StepItem key={step.key} step={step} name={name} live={live} />
          ))}
        </ul>
      ) : null}
      {justConnected && left > 0 ? (
        <p className="text-[13px] text-ink-mute">{t('steps.findAgain')}</p>
      ) : null}
    </ThrellDialogFrame>
  );
}

function usage(setup: ThrellSetupDto): 'both' | 'phone' | 'chatEmail' {
  if (setup.phone && setup.chatEmail) return 'both';
  return setup.phone ? 'phone' : 'chatEmail';
}
