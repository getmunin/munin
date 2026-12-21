'use client';

import { useTranslations } from 'next-intl';
import { Label } from '@getmunin/ui';
import { NativeSelect } from '../native-select';
import { dialogLabelClass } from '../../lib/dialog-style';

export type ExtraPurpose = 'escalations' | 'approvals' | 'content';

const FALLBACK: Record<ExtraPurpose, 'fallbackDefault' | 'fallbackEscalations'> = {
  escalations: 'fallbackDefault',
  approvals: 'fallbackEscalations',
  content: 'fallbackDefault',
};

const LABEL: Record<ExtraPurpose, 'purposeEscalations' | 'purposeApprovals' | 'purposeContent'> = {
  escalations: 'purposeEscalations',
  approvals: 'purposeApprovals',
  content: 'purposeContent',
};

export function purposeLabelKey(purpose: string): 'purposeEscalations' | 'purposeApprovals' | 'purposeContent' | null {
  return purpose in LABEL ? LABEL[purpose as ExtraPurpose] : null;
}

export function PurposeChannelRows({
  idPrefix,
  purposes,
  values,
  options,
  disabled,
  onChange,
}: {
  idPrefix: string;
  purposes: readonly ExtraPurpose[];
  values: Readonly<Record<string, string>>;
  options: ReadonlyArray<{ id: string; label: string }>;
  disabled: boolean;
  onChange: (purpose: ExtraPurpose, channelId: string) => void;
}) {
  const t = useTranslations('integrations.operatorBridges.routing');
  return (
    <div className="space-y-3">
      <div>
        <p className="text-[14.5px] font-medium text-ink dark:text-foreground">{t('purposesTitle')}</p>
        <p className="text-[13px] text-ink-mute">{t('purposesHint')}</p>
      </div>
      {purposes.map((purpose) => {
        const value = values[purpose] ?? '';
        const known = options.some((o) => o.id === value);
        return (
          <div key={purpose} className="space-y-1.5">
            <Label className={dialogLabelClass} htmlFor={`${idPrefix}-${purpose}`}>
              {t(LABEL[purpose])}
            </Label>
            <NativeSelect
              id={`${idPrefix}-${purpose}`}
              value={value}
              onChange={(e) => onChange(purpose, e.target.value)}
              disabled={disabled}
            >
              <option value="">{t(FALLBACK[purpose])}</option>
              {value && !known && <option value={value}>{value}</option>}
              {options.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.label}
                </option>
              ))}
            </NativeSelect>
          </div>
        );
      })}
    </div>
  );
}
