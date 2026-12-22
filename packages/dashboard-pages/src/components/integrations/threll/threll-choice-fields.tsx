'use client';

import type { ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import { cn } from '@getmunin/ui';
import type { ThrellSetupDto, ThrellWorkersDto } from '@getmunin/types';
import { formatPhoneNumber } from '../../../lib/format-phone';
import { dialogHintClass, dialogLabelClass } from '../../../lib/dialog-style';
import { FormField } from '../../form-field';
import { NativeSelect } from '../../native-select';
import { MAX_TICKED_TOOLS, type ThrellChoice } from './use-threll-choice';

function CheckRow({
  checked,
  disabled,
  onChange,
  title,
  note,
  children,
}: {
  checked: boolean;
  disabled?: boolean;
  onChange?: () => void;
  title: string;
  note?: string;
  children?: ReactNode;
}) {
  return (
    <label className={cn('flex items-start gap-3', disabled ? 'cursor-default' : 'cursor-pointer')}>
      <input
        type="checkbox"
        className="mt-0.5 size-4 shrink-0 accent-ink dark:accent-foreground"
        checked={checked}
        disabled={disabled}
        onChange={() => onChange?.()}
      />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex flex-wrap items-baseline gap-x-2 text-[14.5px] font-medium leading-snug text-ink dark:text-foreground">
          {title}
          {note ? <span className="text-[13px] font-normal text-ink-mute">{note}</span> : null}
        </span>
        {children ? <span className={dialogHintClass}>{children}</span> : null}
      </span>
    </label>
  );
}

export function ThrellSelect({
  value,
  currentName,
  account,
  setups,
  ownId,
  onChange,
}: {
  value: string;
  currentName?: string;
  account: ThrellWorkersDto | null;
  setups: readonly ThrellSetupDto[];
  ownId?: string;
  onChange: (workerId: string) => void;
}) {
  const t = useTranslations('integrations.threll');
  const taken = new Set(setups.map((setup) => setup.id).filter((id) => id !== ownId));
  const workers = account?.workers ?? [];
  return (
    <FormField label={t('threll')}>
      <NativeSelect
        aria-label={t('threll')}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        {!workers.some((worker) => worker.id === value) && value ? (
          <option value={value}>{currentName ?? value}</option>
        ) : null}
        {workers.map((worker) => (
          <option key={worker.id} value={worker.id} disabled={taken.has(worker.id)}>
            {taken.has(worker.id)
              ? t('choose.taken', { name: worker.name })
              : [worker.name, worker.phoneNumber && formatPhoneNumber(worker.phoneNumber)]
                  .filter(Boolean)
                  .join(' · ')}
          </option>
        ))}
      </NativeSelect>
    </FormField>
  );
}

export function ThrellUseFor({
  name,
  choice,
  showTools,
  chatEmailExtra,
}: {
  name: string;
  choice: ThrellChoice;
  showTools: boolean;
  chatEmailExtra?: ReactNode;
}) {
  const t = useTranslations('integrations.threll');
  const loading = choice.tools === null && choice.toolsError === null;
  return (
    <>
      <fieldset className="flex flex-col gap-3.5">
        <legend className={cn(dialogLabelClass, 'mb-3')}>{t('useFor', { name })}</legend>
        <CheckRow
          title={t('phone')}
          checked={choice.phone}
          onChange={() => choice.setPhone(!choice.phone)}
        >
          {t('choose.phoneHint', { name })}
        </CheckRow>
        <CheckRow
          title={t('chatEmail')}
          checked={choice.chatEmail}
          disabled={choice.chatEmailDisabled}
          onChange={() => choice.setChatEmail(!choice.chatEmail)}
        >
          {choice.tools?.length === 0
            ? t('choose.noTools', { name })
            : t('choose.chatEmailHint', { name })}
        </CheckRow>
        {choice.toolsError ? (
          <p className="pl-7 text-[13px] leading-snug text-destructive" role="alert">
            {t('choose.toolsFailed', { error: choice.toolsError })}
          </p>
        ) : null}
        {chatEmailExtra}
      </fieldset>

      {choice.chatEmail && showTools && !choice.toolsError ? (
        <fieldset className="flex flex-col">
          <legend className={cn(dialogLabelClass, 'mb-1.5')}>{t('tools.title')}</legend>
          {loading ? <p className={dialogHintClass}>{t('tools.loading')}</p> : null}
          {choice.tools?.map((tool) => {
            const checked = choice.ticked.has(tool.name);
            return (
              <div
                key={tool.name}
                className="border-b-[1px] border-rule-soft py-2.5 last:border-0 dark:border-rule-on-dark"
              >
                <CheckRow
                  title={tool.title}
                  note={tool.readOnly ? undefined : t('tools.changesData')}
                  checked={checked}
                  disabled={!checked && choice.ticked.size >= MAX_TICKED_TOOLS}
                  onChange={() => choice.toggle(tool.name)}
                />
              </div>
            );
          })}
          {choice.tools && choice.confirmsCode ? (
            <div className="py-2.5">
              <CheckRow title={t('tools.confirmCode')} checked disabled>
                {t('tools.confirmCodeHint')}
              </CheckRow>
            </div>
          ) : null}
          {choice.ticked.size === 0 && choice.tools ? (
            <p className={dialogHintClass}>{t('tools.none')}</p>
          ) : null}
          {choice.ticked.size >= MAX_TICKED_TOOLS ? (
            <p className={dialogHintClass}>{t('tools.max', { max: MAX_TICKED_TOOLS })}</p>
          ) : null}
        </fieldset>
      ) : null}
    </>
  );
}
