'use client';

import { useCallback, useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { ExternalLink, Lock, Users } from 'lucide-react';
import { BodyDiff, PageSpinner, Pill } from '@getmunin/ui';
import { api, ApiError } from '../../api';
import { LoadFailed } from '../load-failed';
import { useDocumentTitleDetail } from '../document-title';
import { Markdown, PaneHeader } from '../dashboard/queue-panes/shared';
import { PaneNotice } from '../dashboard/pane-notice';
import { usePaneLoadFailedProps } from '../../lib/use-load-failed-props';
import { useRelativeAgo } from '../../lib/use-relative';
import { isAgentConfigDoc } from '../../lib/kb-spaces';
import { KB_EVENT_PREFIXES, sourceHost, stripLeadingHeading } from '../../lib/content-route';
import {
  ConsoleGone,
} from '../console-list';
import { ReadOnlyHint, useEditorName } from './content-shell';
import { PaneTabs, usePaneTab } from './pane-tabs';
import { VersionHistory, VersionValue } from './version-history';
import { eventTouches, useConsoleEvents } from '../../lib/use-console-events';
import type { KbDocumentDetail, KbDocumentVersion, KbSpaceSummary } from './types';

export function useDetail<T>(path: string) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [retrying, setRetrying] = useState(false);

  const load = useCallback(async () => {
    try {
      const next = await api<T>(path);
      setData(next);
      setError(null);
    } catch (err) {
      if (!(err instanceof ApiError)) return;
      if (err.status === 404) setData(null);
      setError(err);
    }
  }, [path]);

  useEffect(() => {
    let cancelled = false;
    api<T>(path)
      .then((next) => {
        if (cancelled) return;
        setData(next);
        setError(null);
      })
      .catch((err: unknown) => {
        if (!cancelled && err instanceof ApiError) setError(err);
      });
    return () => {
      cancelled = true;
    };
  }, [path]);

  const retry = useCallback(async () => {
    setRetrying(true);
    try {
      await load();
    } finally {
      setRetrying(false);
    }
  }, [load]);

  return { data, error, retrying, retry, reload: load };
}

export function KbDocumentPane({
  documentId,
  spaces,
}: {
  documentId: string;
  spaces: Map<string, KbSpaceSummary>;
}) {
  const t = useTranslations('dashboard.content');
  const ago = useRelativeAgo();
  const editorName = useEditorName();
  const buildPaneLoadFailedProps = usePaneLoadFailedProps();
  const [tab, setTab] = usePaneTab();
  const { data: doc, error, retrying, retry, reload } = useDetail<KbDocumentDetail>(
    `/v1/kb/documents/${encodeURIComponent(documentId)}`,
  );
  useConsoleEvents(KB_EVENT_PREFIXES, (events) => {
    if (eventTouches(events, 'documentId', documentId)) void reload();
  });
  useDocumentTitleDetail(doc?.title);

  if (error && !doc) {
    if (error.status === 404) return <ConsoleGone>{t('kb.gone')}</ConsoleGone>;
    return (
      <section className="flex min-h-0 flex-col justify-center bg-paper px-8 dark:bg-background" role="alert">
        <LoadFailed
          {...buildPaneLoadFailedProps(
            t('kb.loadFailed'),
            'Content · document fetch failed',
            error,
            () => void retry(),
            retrying,
          )}
        />
      </section>
    );
  }

  if (!doc) {
    return (
      <section className="flex min-h-0 flex-col bg-paper dark:bg-background">
        <PageSpinner className="flex-1" />
      </section>
    );
  }

  const space = spaces.get(doc.spaceId);
  const agentConfig = isAgentConfigDoc(space?.slug, doc.slug, doc.isSystem);
  const host = sourceHost(doc.sourceUrl);
  const body = stripLeadingHeading(doc.body, doc.title);

  return (
    <section className="flex min-h-0 flex-col overflow-y-auto bg-paper dark:bg-background">
      <PaneHeader
        kind="kb"
        pillLabel={space?.name ?? t('kb.unknownSpace')}
        title={doc.title || t('kb.untitled')}
        meta={t('kb.metaBy', {
          version: doc.version,
          when: ago(doc.updatedAt),
          who: editorName(doc.updatedBy),
        })}
        closeLabel={t('backToList')}
        below={
          <div className="flex flex-wrap items-center gap-1.5">
            <Pill tone="ink" marker="none">
              {doc.audiences.includes('self_service') ? (
                <Users aria-hidden className="size-3.5" />
              ) : (
                <Lock aria-hidden className="size-3.5" />
              )}
              {doc.audiences.includes('self_service')
                ? t('kb.audienceCustomers')
                : t('kb.audienceInternal')}
            </Pill>
            {doc.tags
              .filter((tag) => !tag.includes(':'))
              .map((tag) => (
                <span key={tag} className="text-[13px] text-ink-mute">
                  #{tag}
                </span>
              ))}
            {doc.sourceUrl && host ? (
              <a
                href={doc.sourceUrl}
                target="_blank"
                rel="noreferrer noopener"
                className="inline-flex items-center gap-1 text-[13px] font-medium text-ink-label underline-offset-2 hover:text-ink hover:underline dark:hover:text-foreground"
              >
                {host}
                <ExternalLink aria-hidden className="size-3" />
                <span className="sr-only">{t('opensInNewTab')}</span>
              </a>
            ) : null}
          </div>
        }
      />
      <PaneTabs tab={tab} onChange={setTab} />
      {tab === 'history' ? (
        <VersionHistory<KbDocumentVersion>
          key={doc.version}
          currentVersion={doc.version}
          listPath={`/v1/kb/documents/${encodeURIComponent(doc.id)}/versions`}
          versionPath={(version) =>
            `/v1/kb/documents/${encodeURIComponent(doc.id)}/versions/${version}`
          }
          renderDiff={(selected, previous) => (
            <div className="space-y-3">
              {previous && previous.title !== selected.title ? (
                <p className="text-[14.5px] text-ink dark:text-foreground">
                  {t('history.titleChanged', { before: previous.title, after: selected.title })}
                </p>
              ) : null}
              {previous ? (
                <BodyDiff
                  before={previous.body}
                  after={selected.body}
                  unchangedLabel={t('history.bodyUnchanged')}
                  wrap
                />
              ) : (
                <VersionValue text={selected.body} />
              )}
            </div>
          )}
        />
      ) : (
        <>
          {agentConfig ? (
            <PaneNotice tone="info" className="mx-5 mt-5 md:mx-7">
              {t('kb.agentConfigNotice')}
            </PaneNotice>
          ) : null}
          <article className="flex-1 px-5 py-6 text-[15px] leading-relaxed text-ink md:px-7 dark:text-foreground">
            <div className="max-w-[68ch]">
              {body.trim() ? (
                <Markdown variant="document">{body}</Markdown>
              ) : (
                <p className="text-ink-mute">{t('kb.emptyBodyText')}</p>
              )}
            </div>
          </article>
        </>
      )}
      <ReadOnlyHint />
    </section>
  );
}
