'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { useFormatter, useTranslations } from 'next-intl';
import { PageSpinner, cn } from '@getmunin/ui';
import { api, ApiError } from '../../api';
import { useTranslateError } from '../../i18n/translate-error';
import { useDetail } from './kb-document-pane';

export interface VersionMeta {
  version: number;
  createdAt: string;
  authorType: string;
  authorName: string | null;
  status?: string;
}

function useVersion<T>(path: string | null): { data: T | null; error: ApiError | null } {
  const [state, setState] = useState<{ path: string | null; data: T | null; error: ApiError | null }>(
    { path: null, data: null, error: null },
  );
  useEffect(() => {
    if (!path) return;
    let cancelled = false;
    api<T>(path)
      .then((data) => {
        if (!cancelled) setState({ path, data, error: null });
      })
      .catch((err: unknown) => {
        if (!cancelled && err instanceof ApiError) setState({ path, data: null, error: err });
      });
    return () => {
      cancelled = true;
    };
  }, [path]);
  if (!path) return { data: null, error: null };
  return state.path === path ? { data: state.data, error: state.error } : { data: null, error: null };
}

export function VersionHistory<T>({
  listPath,
  versionPath,
  statusLabel,
  renderDiff,
  currentVersion,
}: {
  currentVersion: number;
  listPath: string;
  versionPath: (version: number) => string;
  statusLabel?: (status: string) => string;
  renderDiff: (selected: T, previous: T | null) => ReactNode;
}) {
  const t = useTranslations('dashboard.content.history');
  const format = useFormatter();
  const translateError = useTranslateError();
  const { data, error } = useDetail<{ versions: VersionMeta[] }>(listPath);
  const versions = data?.versions ?? [];
  const [picked, setPicked] = useState<number | null>(null);
  const selected = picked ?? versions[0]?.version ?? null;
  const index = versions.findIndex((v) => v.version === selected);
  const previousVersion = index >= 0 ? (versions[index + 1]?.version ?? null) : null;
  const current = useVersion<T>(selected !== null ? versionPath(selected) : null);
  const previous = useVersion<T>(previousVersion !== null ? versionPath(previousVersion) : null);

  if (error && !data) {
    return <p className="flex-1 px-5 py-6 text-[14.5px] text-ink-mute md:px-7">{translateError(error)}</p>;
  }
  if (!data) return <PageSpinner className="flex-1" />;
  if (versions.length === 0) {
    return (
      <p className="flex-1 px-5 py-6 text-[14.5px] text-ink-mute md:px-7">
        {currentVersion > 1 ? t('onlyCurrent', { version: currentVersion }) : t('empty')}
      </p>
    );
  }

  const author = (meta: VersionMeta) =>
    meta.authorType === 'user' ? (meta.authorName ?? t('byPerson')) : t('byAgent');
  const diffReady = current.data !== null && (previousVersion === null || previous.data !== null);
  const diffError = current.error ?? previous.error;

  return (
    <div className="flex flex-1 flex-col gap-5 px-5 py-6 md:px-7">
      <p className="max-w-[68ch] text-[13px] text-ink-mute">{t('note')}</p>
      <ol
        aria-label={t('listLabel')}
        className="max-h-64 divide-y divide-rule-soft overflow-y-auto rounded-input border border-rule-soft dark:divide-rule-on-dark dark:border-rule-on-dark"
      >
        {versions.map((meta) => {
          const active = meta.version === selected;
          return (
            <li key={meta.version}>
              <button
                type="button"
                aria-current={active ? 'true' : undefined}
                onClick={() => setPicked(meta.version)}
                className={cn(
                  'flex w-full items-baseline justify-between gap-3 px-3.5 py-2.5 text-left transition-colors duration-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
                  active
                    ? 'bg-cobalt-tint dark:bg-cobalt/15'
                    : 'hover:bg-ink/[0.04] dark:hover:bg-white/[0.04]',
                )}
              >
                <span className="min-w-0">
                  <span className="text-[14.5px] font-medium text-ink dark:text-foreground">
                    {t('version', { version: meta.version })}
                  </span>
                  <span className="ml-2 text-[13px] text-ink-mute">
                    {[author(meta), meta.status && statusLabel ? statusLabel(meta.status) : null]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </span>
                <time dateTime={meta.createdAt} className="shrink-0 text-[13px] tabular-nums text-ink-mute">
                  {format.dateTime(new Date(meta.createdAt), { dateStyle: 'medium', timeStyle: 'short' })}
                </time>
              </button>
            </li>
          );
        })}
      </ol>
      <section aria-live="polite" className="min-w-0 space-y-3">
        <h3 className="text-[13px] font-medium text-ink-label">
          {previousVersion === null
            ? (selected ?? 1) > 1
              ? t('oldestStored', { version: selected ?? 1 })
              : t('firstVersion', { version: selected ?? 1 })
            : t('changesIn', { version: selected ?? 1, previous: previousVersion })}
        </h3>
        {diffError ? (
          <p className="text-[14.5px] text-ink-mute">{translateError(diffError)}</p>
        ) : diffReady ? (
          renderDiff(current.data as T, previous.data)
        ) : (
          <PageSpinner className="py-8" />
        )}
      </section>
    </div>
  );
}

export function VersionValue({ text, removed }: { text: string; removed?: boolean }) {
  return (
    <p
      className={cn(
        'whitespace-pre-wrap break-words rounded-sm border border-rule-soft bg-paper px-3 py-2 text-[14.5px] leading-relaxed dark:border-rule-on-dark dark:bg-card',
        removed ? 'text-ink-mute line-through decoration-1' : 'text-ink dark:text-foreground',
      )}
    >
      {text}
    </p>
  );
}
