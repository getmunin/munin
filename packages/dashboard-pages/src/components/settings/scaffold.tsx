'use client';

import { useId, type ComponentProps, type ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import {
  Button,
  Checkbox,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  cn,
} from '@getmunin/ui';
import { Skeleton } from '../skeleton';

export const SETTINGS_MEASURE = 'max-w-[680px]';
export const SETTINGS_MEASURE_WIDE = 'max-w-[1000px]';
export const SETTINGS_MEASURE_FIELD = 'max-w-[420px]';

export function SettingsColumn({
  wide,
  full,
  className,
  children,
}: {
  wide?: boolean;
  full?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        full ? 'max-w-none' : wide ? SETTINGS_MEASURE_WIDE : SETTINGS_MEASURE,
        '[&>*+*]:mt-14 [&>header+*]:mt-9',
        className,
      )}
    >
      {children}
    </div>
  );
}

export function SettingsPageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
      <div className="min-w-0 max-w-[680px]">
        {eyebrow ? (
          <div className="mb-1.5 text-[13px] font-medium text-ink-mute">{eyebrow}</div>
        ) : null}
        <h1 className="text-[26px] font-semibold leading-[1.12] tracking-title text-ink sm:text-[34px] dark:text-foreground">
          {title}
        </h1>
        {description ? (
          <p className="mt-1.5 text-[14.5px] leading-[1.5] text-ink-mute">{description}</p>
        ) : null}
      </div>
      {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
    </header>
  );
}

export function SettingsSection({
  title,
  description,
  help,
  meta,
  action,
  children,
}: {
  title: ReactNode;
  description?: ReactNode;
  help?: ReactNode;
  meta?: ReactNode;
  action?: ReactNode;
  children?: ReactNode;
}) {
  const lede = description ?? help;
  return (
    <section>
      <div className="flex flex-wrap items-start justify-between gap-x-5 gap-y-3">
        <div className="min-w-0">
          <h2 className="text-[26px] font-semibold leading-[1.15] tracking-title text-ink dark:text-foreground">
            {title}
          </h2>
          {meta ? <p className="mt-1.5 text-[14.5px] leading-[1.5] text-ink-mute">{meta}</p> : null}
          {lede ? (
            <p className="mt-1.5 max-w-[560px] text-[14.5px] leading-[1.5] text-ink-mute">
              {lede}
            </p>
          ) : null}
        </div>
        {action ? <div className="flex shrink-0 items-center gap-2">{action}</div> : null}
      </div>
      {children ? <div className="mt-4">{children}</div> : null}
    </section>
  );
}

export function SettingsRows({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        'divide-y divide-rule-soft border-y border-rule-soft dark:divide-rule-on-dark dark:border-rule-on-dark',
        className,
      )}
    >
      {children}
    </div>
  );
}

export function SettingsRow({
  title,
  description,
  badge,
  action,
  below,
  leading,
  density = 'default',
}: {
  title: ReactNode;
  description?: ReactNode;
  badge?: ReactNode;
  action?: ReactNode;
  below?: ReactNode;
  leading?: ReactNode;
  density?: 'default' | 'compact';
}) {
  const compact = density === 'compact';
  return (
    <div className={compact ? 'py-3' : 'py-[22px]'}>
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div className="flex min-w-[min(100%,11rem)] flex-1 items-center gap-3">
          {leading}
          <div className="min-w-0">
            <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
              <span
                className={cn(
                  'min-w-0 font-medium text-ink [overflow-wrap:anywhere] dark:text-foreground',
                  compact ? 'text-[14.5px]' : 'text-base',
                )}
              >
                {title}
              </span>
              {badge}
            </div>
            {description ? (
              <div
                className={cn(
                  'mt-0.5 text-ink-mute [overflow-wrap:anywhere]',
                  compact ? 'text-[13px] leading-[1.45]' : 'text-[14.5px] leading-[1.5]',
                )}
              >
                {description}
              </div>
            ) : null}
          </div>
        </div>
        {action ? <div className="flex shrink-0 items-center gap-4">{action}</div> : null}
      </div>
      {below ? <div className="mt-4">{below}</div> : null}
    </div>
  );
}

export function SettingsCards({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn('grid grid-cols-[repeat(auto-fill,minmax(min(100%,18rem),1fr))] gap-3', className)}>
      {children}
    </div>
  );
}

export function SettingsCard({
  title,
  description,
  badge,
  action,
  below,
  leading,
}: {
  title: ReactNode;
  description?: ReactNode;
  badge?: ReactNode;
  action?: ReactNode;
  below?: ReactNode;
  leading?: ReactNode;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-3 rounded-card bg-card p-5">
      <div className="flex min-w-0 items-center gap-3">
        {leading ? (
          <div className="flex shrink-0 [&>*]:!bg-paper dark:[&>*]:!bg-background">{leading}</div>
        ) : null}
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
          <span className="min-w-0 text-base font-medium text-ink [overflow-wrap:anywhere] dark:text-foreground">
            {title}
          </span>
          {badge}
        </div>
      </div>
      {description ? (
        <div className="text-[14.5px] leading-[1.5] text-ink-mute [overflow-wrap:anywhere]">{description}</div>
      ) : null}
      {below ? <div className="min-w-0">{below}</div> : null}
      {action ? (
        <div className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-2 pt-1">{action}</div>
      ) : null}
    </div>
  );
}

export function SettingsCardsSkeleton({
  cards = 2,
  leading,
}: {
  cards?: number;
  leading?: 'circle' | 'square';
}) {
  const tCommon = useTranslations('common');
  return (
    <div role="status" aria-busy="true">
      <span className="sr-only">{tCommon('loading')}</span>
      <SettingsCards>
        {Array.from({ length: cards }, (_, i) => (
          <div
            key={i}
            className="flex flex-col gap-3 rounded-card bg-card p-5"
          >
            <div className="flex items-center gap-3">
              {leading ? (
                <Skeleton
                  className={cn('size-9 shrink-0', leading === 'circle' ? 'rounded-full' : 'rounded-md')}
                />
              ) : null}
              <Skeleton className="h-4 w-32" />
            </div>
            <Skeleton className="h-3 w-full" />
            <Skeleton className="h-3 w-2/3" />
            <Skeleton className="mt-2 h-4 w-20" />
          </div>
        ))}
      </SettingsCards>
    </div>
  );
}

export const settingsRowActionClassName =
  '-my-1 whitespace-nowrap py-1 text-[14.5px] font-medium text-cobalt underline-offset-[3px] outline-none transition-colors duration-fast ease-munin hover:underline focus-visible:rounded-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-50 dark:text-cobalt-soft';

export const settingsRowDestructiveActionClassName =
  '-my-1 whitespace-nowrap py-1 text-[14.5px] font-medium text-destructive underline-offset-[3px] outline-none transition-colors duration-fast ease-munin hover:underline focus-visible:rounded-sm focus-visible:ring-2 focus-visible:ring-destructive focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-50';

export function SettingsRowAction({
  tone = 'default',
  className,
  type = 'button',
  ...props
}: ComponentProps<'button'> & { tone?: 'default' | 'destructive' }) {
  return (
    <button
      type={type}
      className={cn(
        tone === 'destructive' ? settingsRowDestructiveActionClassName : settingsRowActionClassName,
        className,
      )}
      {...props}
    />
  );
}

export function SettingsRowsSkeleton({
  rows = 3,
  leading,
  density = 'compact',
}: {
  rows?: number;
  leading?: 'circle' | 'square';
  density?: 'default' | 'compact';
}) {
  const tCommon = useTranslations('common');
  return (
    <div role="status" aria-busy="true">
      <span className="sr-only">{tCommon('loading')}</span>
      <SettingsRows>
        {Array.from({ length: rows }, (_, i) => (
          <div
            key={i}
            className={cn('flex items-center gap-3', density === 'compact' ? 'py-3' : 'py-[22px]')}
          >
            {leading ? (
              <Skeleton
                className={cn('size-9 shrink-0', leading === 'circle' ? 'rounded-full' : 'rounded-md')}
              />
            ) : null}
            <div className="min-w-0 flex-1 space-y-2">
              <Skeleton className="h-4 w-40" />
              <Skeleton className="h-3 w-64 max-w-full" />
            </div>
            <Skeleton className="h-4 w-16" />
          </div>
        ))}
      </SettingsRows>
    </div>
  );
}

export function SettingsEmptyRow({ children }: { children: ReactNode }) {
  return <div className="py-[22px] text-[14.5px] leading-[1.5] text-ink-mute">{children}</div>;
}

export interface SettingsTableColumn {
  key: string;
  label?: ReactNode;
  align?: 'left' | 'right';
  className?: string;
}

export function SettingsTable({
  columns,
  children,
}: {
  columns: SettingsTableColumn[];
  children: ReactNode;
}) {
  return (
    <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
      <table className="w-full border-collapse text-left">
        <thead>
          <tr className="border-b border-rule-soft dark:border-rule-on-dark">
            {columns.map((c) => (
              <th
                key={c.key}
                scope="col"
                className={cn(
                  'whitespace-nowrap pb-3 pr-4 text-[13px] font-medium text-ink-mute last:pr-0 sm:pr-6',
                  c.align === 'right' && 'text-right',
                  c.className,
                )}
              >
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-rule-soft border-b border-rule-soft dark:divide-rule-on-dark dark:border-rule-on-dark">
          {children}
        </tbody>
      </table>
    </div>
  );
}

export function SettingsTableRow({ children }: { children: ReactNode }) {
  return <tr>{children}</tr>;
}

export function SettingsTableCell({
  tone = 'default',
  align = 'left',
  className,
  children,
}: {
  tone?: 'default' | 'primary' | 'mono' | 'mute' | 'meta';
  align?: 'left' | 'right';
  className?: string;
  children?: ReactNode;
}) {
  return (
    <td
      className={cn(
        'py-3.5 pr-4 align-middle last:pr-0 sm:pr-6',
        tone === 'primary' && 'text-base sm:min-w-40 font-medium text-ink dark:text-foreground',
        tone === 'default' && 'text-[14.5px] text-ink dark:text-foreground',
        tone === 'mute' && 'text-[14.5px] text-ink-mute',
        tone === 'mono' && 'whitespace-nowrap font-mono text-[13px] text-ink-mute',
        tone === 'meta' && 'whitespace-nowrap text-[13px] text-ink-mute',
        align === 'right' && 'whitespace-nowrap text-right',
        className,
      )}
    >
      {children}
    </td>
  );
}

export function SettingsTableActions({ children }: { children: ReactNode }) {
  return <div className="flex items-center justify-end gap-5">{children}</div>;
}

export function SettingsTableSkeleton({
  columns,
  rows = 3,
  leading,
}: {
  columns: SettingsTableColumn[];
  rows?: number;
  leading?: 'circle';
}) {
  const tCommon = useTranslations('common');
  return (
    <div role="status" aria-busy="true">
      <span className="sr-only">{tCommon('loading')}</span>
      <SettingsTable columns={columns}>
        {Array.from({ length: rows }, (_, row) => (
          <SettingsTableRow key={row}>
            {columns.map((c, i) => (
              <SettingsTableCell key={c.key} align={c.align} className={c.className}>
                <div className={cn('flex items-center gap-3', c.align === 'right' && 'justify-end')}>
                  {i === 0 && leading ? <Skeleton className="size-9 shrink-0 rounded-full" /> : null}
                  <Skeleton className={cn('h-4', i === 0 ? 'w-36' : c.align === 'right' ? 'w-16' : 'w-24')} />
                </div>
              </SettingsTableCell>
            ))}
          </SettingsTableRow>
        ))}
      </SettingsTable>
    </div>
  );
}

export function SettingsEditRow({
  title,
  value,
  editLabel,
  dialogTitle,
  dialogDescription,
  open,
  onOpenChange,
  children,
}: {
  title: ReactNode;
  value: ReactNode;
  editLabel: ReactNode;
  dialogTitle: ReactNode;
  dialogDescription?: ReactNode;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children: ReactNode;
}) {
  return (
    <>
      <SettingsRow
        title={title}
        description={value}
        action={<SettingsRowAction onClick={() => onOpenChange(true)}>{editLabel}</SettingsRowAction>}
      />
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-[480px]">
          <DialogHeader>
            <DialogTitle>{dialogTitle}</DialogTitle>
            {dialogDescription ? <DialogDescription>{dialogDescription}</DialogDescription> : null}
          </DialogHeader>
          {children}
        </DialogContent>
      </Dialog>
    </>
  );
}

export function SettingsLabel({
  htmlFor,
  children,
}: {
  htmlFor: string;
  children: ReactNode;
}) {
  return (
    <label
      htmlFor={htmlFor}
      className="block text-[13px] font-medium text-ink dark:text-foreground"
    >
      {children}
    </label>
  );
}

export function SettingsFieldNote({ children }: { children: ReactNode }) {
  return <p className="max-w-[520px] text-[13px] leading-[1.45] text-ink-mute">{children}</p>;
}

export function SaveButton({
  dirty,
  saving,
  onClick,
  label,
  savingLabel,
  type = 'button',
}: {
  dirty: boolean;
  saving: boolean;
  onClick?: () => void;
  label: string;
  savingLabel: string;
  type?: 'button' | 'submit';
}) {
  const disabled = !dirty || saving;
  return (
    <Button
      type={type}
      variant={disabled ? 'outline' : 'default'}
      disabled={disabled}
      onClick={onClick}
      className={
        disabled
          ? 'border-rule-soft text-ink-mute disabled:opacity-100 dark:border-rule-on-dark'
          : undefined
      }
    >
      {saving ? savingLabel : label}
    </Button>
  );
}

export function HairlineRow({
  title,
  description,
  value,
}: {
  title: ReactNode;
  description?: ReactNode;
  value?: ReactNode;
}) {
  return (
    <div className="flex items-baseline justify-between gap-6 border-b-[1px] border-rule-soft py-3 dark:border-rule-on-dark">
      <div className="min-w-0">
        <div className="text-[16px] text-ink dark:text-foreground font-medium">
          {title}
        </div>
        {description ? (
          <div className="mt-1 text-[14.5px] leading-[1.5] text-ink-mute">{description}</div>
        ) : null}
      </div>
      {value ? (
        <div className="whitespace-nowrap text-right text-[13px] font-medium text-ink-mute">
          {value}
        </div>
      ) : null}
    </div>
  );
}

export function PickerRow({
  title,
  description,
  value,
  selected,
  onClick,
  children,
}: {
  title: ReactNode;
  description?: ReactNode;
  value?: ReactNode;
  selected: boolean;
  onClick: () => void;
  children?: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={cn(
        'flex w-full items-baseline justify-between gap-6 px-3.5 py-3 text-left transition-colors',
        selected
          ? 'border-[1.5px] border-cobalt dark:border-cobalt-soft'
          : 'border-[1px] border-rule-soft hover:border-ink/30 dark:border-rule-on-dark rounded-sm',
      )}
    >
      <span className="min-w-0">
        <span className="block text-[16px] text-ink dark:text-foreground font-medium">
          {title}
        </span>
        {description ? (
          <span className="mt-1 block text-[14.5px] leading-[1.5] text-ink-mute">
            {description}
          </span>
        ) : null}
        {children}
      </span>
      {value ? (
        <span
          className={cn(
            'whitespace-nowrap text-[13px] font-medium',
            selected ? 'text-cobalt dark:text-cobalt-soft' : 'text-ink-mute',
          )}
        >
          {value}
        </span>
      ) : null}
    </button>
  );
}

export function RowGroup({ children }: { children: ReactNode }) {
  return (
    <div className="divide-y divide-rule-soft dark:divide-rule-on-dark">{children}</div>
  );
}

export function RowGroupItem({ children }: { children: ReactNode }) {
  return <div className="py-2.5">{children}</div>;
}

export function CheckboxRow({
  checked,
  onChange,
  disabled,
  title,
  description,
}: {
  checked: boolean;
  onChange: () => void;
  disabled?: boolean;
  title: ReactNode;
  description?: ReactNode;
}) {
  const id = useId();
  return (
    <div className="flex items-start gap-3">
      <Checkbox
        id={id}
        checked={checked}
        onCheckedChange={onChange}
        disabled={disabled}
        aria-labelledby={`${id}-title`}
        aria-describedby={description ? `${id}-description` : undefined}
        className="mt-0.5"
      />
      <label
        htmlFor={id}
        className={cn(
          'flex flex-1 cursor-pointer flex-col gap-1',
          disabled && 'cursor-not-allowed opacity-50',
        )}
      >
        <span id={`${id}-title`} className="text-[16px] font-medium text-ink dark:text-foreground">
          {title}
        </span>
        {description ? (
          <span id={`${id}-description`} className="text-[14.5px] leading-[1.5] text-ink-mute">
            {description}
          </span>
        ) : null}
      </label>
    </div>
  );
}

export function RadioRow({
  name,
  checked,
  onChange,
  disabled,
  title,
  description,
}: {
  name: string;
  checked: boolean;
  onChange: () => void;
  disabled?: boolean;
  title: ReactNode;
  description?: ReactNode;
}) {
  const id = useId();
  return (
    <label className="flex cursor-pointer items-start gap-3 border-b-[1px] border-rule-soft py-2.5 last:border-0 dark:border-rule-on-dark">
      <input
        type="radio"
        name={name}
        className="mt-0.5 size-3.5 shrink-0 accent-ink"
        checked={checked}
        onChange={onChange}
        disabled={disabled}
        aria-labelledby={`${id}-title`}
        aria-describedby={description ? `${id}-description` : undefined}
      />
      <span className="flex flex-1 flex-col gap-1">
        <span id={`${id}-title`} className="text-[16px] font-medium text-ink dark:text-foreground">
          {title}
        </span>
        {description ? (
          <span id={`${id}-description`} className="text-[14.5px] leading-[1.5] text-ink-mute">
            {description}
          </span>
        ) : null}
      </span>
    </label>
  );
}
