'use client';

import { useEffect, useMemo, useState } from 'react';
import { Link2, Loader2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Button, Pill, cn } from '@getmunin/ui';
import { MoreActionsSheet, MoreActionsTrigger, type PaneAction } from '../pane-more-actions';
import ReactMarkdown, { type Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { describeRef, refIdFromHref, refUrlTransform, remarkRefTokens } from './cms-refs';
import type { CmsRefExpanded, QueueItem } from './types';
import { QueueActionErrorBanner } from '../queue-action-error';
import type { QueueActionError } from '../inbox-types';
import { QUEUE_KIND_ICONS } from '../queue-kind-icon';


export const MD_COMPONENTS: Components = {
  p: ({ children }) => <p className="mb-2 last:mb-0">{children}</p>,
  ul: ({ children }) => <ul className="mb-2 list-disc space-y-1 pl-5">{children}</ul>,
  ol: ({ children }) => <ol className="mb-2 list-decimal space-y-1 pl-5">{children}</ol>,
  li: ({ children }) => <li className="leading-relaxed">{children}</li>,
  strong: ({ children }) => (
    <strong className="font-semibold text-ink dark:text-foreground">{children}</strong>
  ),
  em: ({ children }) => <em className="not-italic">{children}</em>,
  h1: ({ children }) => <p className="mb-2 text-base font-medium tracking-tight">{children}</p>,
  h2: ({ children }) => <p className="mb-2 text-base font-medium tracking-tight">{children}</p>,
  h3: ({ children }) => <p className="mb-2 text-base font-medium tracking-tight">{children}</p>,
  code: ({ children }) => (
    <code className="font-mono text-[13px] bg-paper-deep px-1 py-0.5 dark:bg-secondary">
      {children}
    </code>
  ),
  a: ({ href, children }) => (
    <a
      href={href}
      className="text-cobalt underline-offset-2 hover:underline dark:text-cobalt-soft"
    >
      {children}
    </a>
  ),
  del: ({ children }) => <del className="text-ink-mute line-through">{children}</del>,
  table: ({ children }) => (
    <div className="mb-2 overflow-x-auto">
      <table className="w-full border-collapse text-left text-[13px] leading-snug">{children}</table>
    </div>
  ),
  th: ({ children }) => (
    <th className="border-[1px] border-rule-soft px-2 py-1 text-[13px] font-medium text-ink-label dark:border-rule-on-dark rounded-sm">
      {children}
    </th>
  ),
  td: ({ children }) => (
    <td className="border-[1px] border-rule-soft px-2 py-1 align-top dark:border-rule-on-dark rounded-sm">
      {children}
    </td>
  ),
};

export const DOCUMENT_MD_COMPONENTS: Components = {
  ...MD_COMPONENTS,
  p: ({ children }) => <p className="mb-3 last:mb-0">{children}</p>,
  ul: ({ children }) => <ul className="mb-3 list-disc space-y-1 pl-5">{children}</ul>,
  ol: ({ children }) => <ol className="mb-3 list-decimal space-y-1 pl-5">{children}</ol>,
  h1: ({ children }) => (
    <h2 className="mb-3 mt-6 text-[22px] font-semibold leading-tight tracking-title text-ink first:mt-0 dark:text-foreground">
      {children}
    </h2>
  ),
  h2: ({ children }) => (
    <h3 className="mb-2 mt-6 text-[18px] font-semibold leading-snug text-ink first:mt-0 dark:text-foreground">
      {children}
    </h3>
  ),
  h3: ({ children }) => (
    <h4 className="mb-2 mt-5 text-base font-semibold leading-snug text-ink first:mt-0 dark:text-foreground">
      {children}
    </h4>
  ),
  h4: ({ children }) => (
    <h5 className="mb-2 mt-4 text-base font-medium leading-snug text-ink first:mt-0 dark:text-foreground">
      {children}
    </h5>
  ),
  blockquote: ({ children }) => (
    <blockquote className="mb-3 border-l-2 border-rule-soft pl-4 text-ink-mute dark:border-rule-on-dark">
      {children}
    </blockquote>
  ),
  pre: ({ children }) => (
    <pre className="mb-3 overflow-x-auto rounded-sm bg-paper-deep p-3 font-mono text-[13px] dark:bg-secondary">
      {children}
    </pre>
  ),
  hr: () => <hr className="my-5 border-rule-soft dark:border-rule-on-dark" />,
};

const REF_PLUGINS = [remarkGfm, remarkRefTokens];

export function Markdown({
  children,
  refs,
  locale,
  variant = 'compact',
}: {
  children: string;
  refs?: Record<string, CmsRefExpanded>;
  locale?: string;
  variant?: 'compact' | 'document';
}) {
  const components = useMemo<Components>(() => {
    const base = variant === 'document' ? DOCUMENT_MD_COMPONENTS : MD_COMPONENTS;
    if (!refs) return base;
    return {
      ...base,
      a: ({ href, children: label }) => {
        const id = refIdFromHref(href);
        if (id === null) {
          return (
            <a
              href={href}
              className="text-cobalt underline-offset-2 hover:underline dark:text-cobalt-soft"
            >
              {label}
            </a>
          );
        }
        return <EntryRefChip id={id} refs={refs} locale={locale} label={label} />;
      },
    };
  }, [refs, locale, variant]);
  if (!refs) {
    return (
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
        {children}
      </ReactMarkdown>
    );
  }
  return (
    <ReactMarkdown
      remarkPlugins={REF_PLUGINS}
      components={components}
      urlTransform={refUrlTransform}
    >
      {children}
    </ReactMarkdown>
  );
}

function EntryRefChip({
  id,
  refs,
  locale,
  label,
}: {
  id: string;
  refs: Record<string, CmsRefExpanded>;
  locale: string | undefined;
  label: React.ReactNode;
}) {
  const t = useTranslations('dashboard.overview.drawer');
  const ref = describeRef(id, refs, locale);
  const linkText = ref.resolved && isTokenText(label, id) ? ref.label : label;
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 border-[1px] px-1 py-px align-baseline',
        ref.resolved
          ? 'border-rule-soft bg-paper-deep text-ink dark:border-rule-on-dark dark:bg-secondary dark:text-foreground'
          : 'border-destructive/40 bg-destructive/10 text-destructive',
      )}
      title={ref.resolved ? `${ref.collection}/${ref.id}` : id}
    >
      <Link2 className="size-3 shrink-0" aria-hidden />
      <span>{linkText}</span>
      <span
        className={cn(
          'text-[13px] font-medium',
          ref.resolved && !ref.localeFallback
            ? 'text-ink-mute dark:text-foreground/60'
            : 'text-destructive',
        )}
      >
        {!ref.resolved
          ? t('cmsRefMissing')
          : ref.localeFallback
            ? t('cmsRefLocaleFallback', { locale: ref.locale ?? '' })
            : ref.collection}
      </span>
    </span>
  );
}

function isTokenText(label: React.ReactNode, id: string): boolean {
  return label === `ref://${id}`;
}

export function ViewTabRow({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex shrink-0 items-center gap-5 border-b-[1px] border-rule-soft px-5 md:px-7 dark:border-rule-on-dark">
      {children}
    </div>
  );
}

export function PreviewStage({
  address,
  above,
  children,
}: {
  address: string;
  above?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-[380px] flex-1 flex-col bg-bone md:p-5 dark:bg-secondary">
      {above ? <div className="space-y-2 px-5 py-4 md:px-0 md:pt-0">{above}</div> : null}
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-paper md:rounded-md md:border-[1px] md:border-rule-soft md:shadow-sm dark:bg-background dark:md:border-rule-on-dark">
        <div className="flex shrink-0 items-center gap-3 border-b-[1px] border-rule-soft bg-paper-deep px-3.5 py-2 dark:border-rule-on-dark dark:bg-card">
          <span aria-hidden className="flex gap-1.5">
            <span className="size-2.5 rounded-full bg-ink/15 dark:bg-foreground/20" />
            <span className="size-2.5 rounded-full bg-ink/15 dark:bg-foreground/20" />
            <span className="size-2.5 rounded-full bg-ink/15 dark:bg-foreground/20" />
          </span>
          <span className="min-w-0 flex-1 truncate rounded-[4px] border-[1px] border-rule-soft bg-paper px-2.5 py-1 font-mono text-[13px] text-ink-mute dark:border-rule-on-dark dark:bg-background">
            {address}
          </span>
        </div>
        <div className="relative flex min-h-0 flex-1 flex-col overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}

export function ViewTab({
  active,
  warn,
  onSelect,
  children,
}: {
  active: boolean;
  warn?: boolean;
  onSelect: () => void;
  children: string;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-current={active ? 'true' : undefined}
      className={cn(
        '-mb-px flex items-center gap-1.5 border-b-2 py-3 text-[13px] font-medium transition-colors duration-fast',
        active
          ? 'border-cobalt text-ink dark:border-cobalt-soft dark:text-foreground'
          : 'border-transparent text-ink-mute hover:text-ink dark:hover:text-foreground',
      )}
    >
      {warn ? (
        <span aria-hidden className="size-[6px] rounded-full bg-alert-bad-border" />
      ) : null}
      {children}
    </button>
  );
}

export function useCmdEnter(handler: (event: KeyboardEvent) => void) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
        e.preventDefault();
        handler(e);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handler]);
}

export function PaneLoadingState({ label }: { label: string }) {
  return (
    <div
      className="flex flex-1 items-center justify-center"
      role="status"
      aria-busy="true"
    >
      <Loader2
        className="size-6 animate-spin text-ink-mute dark:text-foreground/60"
        aria-hidden
      />
      <span className="sr-only">{label}</span>
    </div>
  );
}

export function PaneLoadFailed({
  eyebrow,
  title,
  reason,
  retryLabel,
  retryingLabel,
  onRetry,
}: {
  eyebrow: string;
  title: string;
  reason: string;
  retryLabel: string;
  retryingLabel: string;
  onRetry: () => void | Promise<void>;
}) {
  const [retrying, setRetrying] = useState(false);
  const retry = async () => {
    setRetrying(true);
    try {
      await onRetry();
    } finally {
      setRetrying(false);
    }
  };
  return (
    <div
      className="flex flex-1 flex-col items-center justify-center gap-2 px-6 text-center"
      role="alert"
    >
      <p className="text-[13px] font-medium text-destructive">
        {eyebrow}
      </p>
      <h3 className="text-[22px] leading-tight tracking-title text-ink dark:text-foreground font-semibold">{title}</h3>
      <p className="text-sm text-ink-mute">{reason}</p>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="mt-2"
        onClick={() => void retry()}
        disabled={retrying}
      >
        {retrying ? retryingLabel : retryLabel}
      </Button>
    </div>
  );
}

export function PaneHeader({
  kind,
  pillLabel,
  title,
  meta,
  rightExtra,
  below,
  onClose,
  closeLabel,
  className,
}: {
  kind: QueueItem['kind'];
  pillLabel: string;
  title: string;
  meta?: string;
  rightExtra?: React.ReactNode;
  below?: React.ReactNode;
  onClose?: () => void;
  closeLabel: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'border-b-[1px] border-rule-soft px-5 pb-4 pt-6 md:px-7 dark:border-rule-on-dark',
        className,
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-2">
          <div className="flex items-center gap-2">
            <ModulePill kind={kind}>{pillLabel}</ModulePill>
            {rightExtra}
          </div>
          <h2 className="text-[24px] leading-[1.14] tracking-title text-ink md:text-[28px] dark:text-foreground font-semibold">
            {title}
          </h2>
          {meta && (
            <p className="text-[13px] font-medium text-ink-label">
              {meta}
            </p>
          )}
          {below ? <div className="pt-1.5">{below}</div> : null}
        </div>
        {onClose ? (
          <button
            type="button"
            onClick={onClose}
            className="shrink-0 whitespace-nowrap text-[13px] font-medium text-ink-label hover:text-ink dark:hover:text-foreground"
            aria-label={closeLabel}
          >
            {closeLabel}
          </button>
        ) : null}
      </div>
    </div>
  );
}

export function ModulePill({
  kind,
  className,
  children,
}: {
  kind: QueueItem['kind'];
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <Pill tone="ink" marker="none" className={className}>
      <ModuleIcon kind={kind} />
      {children}
    </Pill>
  );
}

export function ScheduledNotice({ headline, detail }: { headline: string; detail: string }) {
  return (
    <section className="rounded-input bg-paper-deep px-4 py-3 dark:bg-card">
      <p className="text-base font-medium leading-snug text-ink dark:text-foreground">
        {headline}
      </p>
      <p className="mt-1 text-[13px] text-ink-mute">{detail}</p>
    </section>
  );
}

export function ScheduledFooter({
  cancelLabel,
  onCancel,
  disabled,
  note,
}: {
  cancelLabel: string;
  onCancel: () => void;
  disabled?: boolean;
  note: string;
}) {
  return (
    <div className="flex items-center justify-between gap-2 border-t-[1px] border-rule-soft px-5 py-4 md:px-7 dark:border-rule-on-dark">
      <Button variant="outline" onClick={onCancel} disabled={disabled}>
        {cancelLabel}
      </Button>
      <span className="text-[13px] font-medium text-ink-label">
        {note}
      </span>
    </div>
  );
}

export function toDateTimeLocalValue(date: Date): string {
  const d = new Date(date);
  d.setSeconds(0, 0);
  const pad = (n: number) => n.toString().padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export interface PaneFooterAction {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  variant?: 'outline' | 'ghost';
}

export function PaneFooter({
  primary,
  secondary,
  shortcut,
  bordered = true,
  error,
  onClearError,
  extra,
  sheetActions,
}: {
  primary: { label: string; onClick: () => void; disabled?: boolean; arrow?: boolean };
  secondary: PaneFooterAction[];
  shortcut?: string;
  bordered?: boolean;
  error?: QueueActionError;
  onClearError?: () => void;
  extra?: React.ReactNode;
  sheetActions?: PaneAction[];
}) {
  const [moreOpen, setMoreOpen] = useState(false);
  const actions =
    sheetActions ??
    secondary.map((b) => ({ label: b.label, disabled: b.disabled, run: b.onClick }));
  const hasSecondary = actions.length > 0;

  return (
    <div className={cn(bordered && 'border-t-[1px] border-rule-soft dark:border-rule-on-dark')}>
      <QueueActionErrorBanner
        error={error ?? null}
        onDismiss={onClearError ?? (() => {})}
      />
    <div className="flex items-center justify-between gap-2 px-5 py-3 md:px-7">
      <div className="flex flex-1 flex-wrap items-center gap-2 md:flex-none">
        <Button
          variant="accent"
          onClick={primary.onClick}
          disabled={primary.disabled}
          className="max-md:h-11 max-md:flex-1"
        >
          {primary.label}
          {primary.arrow ? <span aria-hidden>→</span> : null}
        </Button>
        {hasSecondary && (
          <MoreActionsTrigger
            disabled={actions.every((b) => b.disabled)}
            onOpen={() => setMoreOpen(true)}
          />
        )}
        {secondary.map((b, i) => (
          <Button
            key={i}
            variant={b.variant ?? 'outline'}
            onClick={b.onClick}
            disabled={b.disabled}
            className="max-md:hidden"
          >
            {b.label}
          </Button>
        ))}
        {extra}
      </div>
      {shortcut && (
        <span className="hidden text-[13px] font-medium text-ink-label md:inline">
          {shortcut}
        </span>
      )}
      {hasSecondary && (
        <MoreActionsSheet
          open={moreOpen}
          onOpenChange={setMoreOpen}
          actions={actions}
        />
      )}
    </div>
    </div>
  );
}

function ModuleIcon({ kind }: { kind: QueueItem['kind'] }) {
  const Icon = QUEUE_KIND_ICONS[kind];
  return <Icon aria-hidden className="size-3.5 shrink-0" strokeWidth={2} />;
}
