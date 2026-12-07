'use client';

import { useState, type ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  Pill,
} from '@getmunin/ui';
import { Skeleton } from '../skeleton';
import { SettingsRow, SettingsRowAction } from '../settings/scaffold';
import { VendorIcon } from './vendor-catalog';

export type IntegrationTone = 'error' | 'warning' | 'neutral';

const PILL_TONE = {
  error: 'danger',
  warning: 'warning',
  neutral: 'draft',
} as const satisfies Record<IntegrationTone, string>;

export function IntegrationStatusPill({ tone, label }: { tone: IntegrationTone; label: string }) {
  return (
    <Pill tone={PILL_TONE[tone]}>
      {label}
    </Pill>
  );
}

export function IntegrationRow({
  vendor,
  name,
  instance,
  description,
  facts,
  badge,
  action,
}: {
  vendor: string;
  name: string;
  instance?: string | null;
  description: string;
  facts?: Array<string | null | undefined | false>;
  badge?: ReactNode;
  action?: ReactNode;
}) {
  const showInstance = !!instance && instance !== name;
  const factLine = (facts ?? []).filter((f): f is string => typeof f === 'string' && f !== '');
  return (
    <SettingsRow
      leading={<VendorIcon vendor={vendor} label={name} />}
      title={
        <>
          {name}
          {showInstance ? <span className="font-normal text-ink-mute"> · {instance}</span> : null}
        </>
      }
      badge={badge}
      description={
        <>
          <span className="block">{description}</span>
          {factLine.length > 0 ? (
            <span className="mt-0.5 block text-[13px] leading-[1.45]">{factLine.join(' · ')}</span>
          ) : null}
        </>
      }
      action={action}
    />
  );
}

export interface IntegrationMoreAction {
  key: string;
  label: string;
  onSelect: () => void;
  disabled?: boolean;
  destructive?: boolean;
}

export function IntegrationMoreActions({
  title,
  description,
  actions,
  disabled,
}: {
  title: string;
  description?: string;
  actions: IntegrationMoreAction[];
  disabled?: boolean;
}) {
  const tCommon = useTranslations('common');
  const [open, setOpen] = useState(false);
  return (
    <>
      <SettingsRowAction onClick={() => setOpen(true)} disabled={disabled}>
        {tCommon('moreActions')}
      </SettingsRowAction>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-[420px]">
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            {description ? <DialogDescription>{description}</DialogDescription> : null}
          </DialogHeader>
          <div className="flex flex-col items-start gap-3 pt-1">
            {actions.map((a) => (
              <SettingsRowAction
                key={a.key}
                tone={a.destructive ? 'destructive' : 'default'}
                disabled={a.disabled}
                onClick={() => {
                  setOpen(false);
                  a.onSelect();
                }}
              >
                {a.label}
              </SettingsRowAction>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function IntegrationRowsSkeleton({ count = 1 }: { count?: number }) {
  const tCommon = useTranslations('common');
  return (
    <div role="status" aria-busy="true">
      <span className="sr-only">{tCommon('loading')}</span>
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="flex items-center gap-3 py-[22px]">
          <Skeleton className="size-10 shrink-0 rounded-md" />
          <div className="min-w-0 flex-1 space-y-2">
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-3 w-64 max-w-full" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function IntegrationLoadError({ message }: { message: string | null }) {
  return <p className="text-[14.5px] text-destructive">{message}</p>;
}
