'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { ExternalLink } from 'lucide-react';
import { BodyDiff, PageSpinner, cn } from '@getmunin/ui';
import { LoadFailed } from '../load-failed';
import { useDocumentTitleDetail } from '../document-title';
import { PaneHeader } from '../dashboard/queue-panes/shared';
import { humanizeFieldName } from '../dashboard/queue-panes/types';
import { FieldViewer, isEmpty } from '../dashboard/cms-field-viewers';
import { usePaneLoadFailedProps } from '../../lib/use-load-failed-props';
import { useRelativeAgo } from '../../lib/use-relative';
import { contentPath } from '../../lib/content-route';
import { diffEntryData, valueText } from '../../lib/cms-version-diff';
import { ContentGone, ReadOnlyHint } from './content-shell';
import { PaneTabs, usePaneTab } from './pane-tabs';
import { VersionHistory, VersionValue } from './version-history';
import { CmsStatusPill } from './cms-status';
import { useDetail } from './kb-document-pane';
import { CMS_EVENT_PREFIXES, eventTouches, useContentEvents } from './use-content-events';
import type { CmsEntryDetail, CmsEntryTranslation, CmsEntryVersion } from './types';

function LocaleSwitcher({
  current,
  translations,
  onSelect,
}: {
  current: string;
  translations: CmsEntryTranslation[];
  onSelect: (id: string) => void;
}) {
  const t = useTranslations('dashboard.content.cms');
  if (translations.length < 2) return null;
  return (
    <div role="group" aria-label={t('translationsLabel')} className="flex flex-wrap gap-1">
      {translations.map((translation) => {
        const active = translation.id === current;
        return (
          <button
            key={translation.id}
            type="button"
            aria-current={active ? 'true' : undefined}
            onClick={() => {
              if (!active) onSelect(translation.id);
            }}
            className={cn(
              'inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-[12px] font-medium uppercase tracking-wide transition-colors duration-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
              active
                ? 'border-ink bg-ink text-paper dark:border-foreground dark:bg-foreground dark:text-background'
                : 'border-rule-field text-ink-label hover:text-ink dark:border-rule-on-dark dark:hover:text-foreground',
            )}
          >
            {translation.locale}
            {translation.status !== 'published' ? (
              <span className="sr-only">{t(`status.${translation.status}`)}</span>
            ) : null}
            {translation.status !== 'published' ? (
              <span aria-hidden className="size-[5px] rounded-full bg-current opacity-60" />
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

export function CmsEntryPane({
  entryId,
  go,
}: {
  entryId: string;
  go: (path: string, replace?: boolean) => void;
}) {
  const t = useTranslations('dashboard.content');
  const tDrawer = useTranslations('dashboard.overview.drawer');
  const format = useFormatter();
  const ago = useRelativeAgo();
  const buildPaneLoadFailedProps = usePaneLoadFailedProps();
  const [tab, setTab] = usePaneTab();
  const showValue = (value: unknown) =>
    typeof value === 'boolean'
      ? tDrawer(value ? 'cmsBooleanYes' : 'cmsBooleanNo')
      : valueText(value);
  const { data: entry, error, retrying, retry, reload } = useDetail<CmsEntryDetail>(
    `/v1/cms/entries/${encodeURIComponent(entryId)}`,
  );
  useContentEvents(CMS_EVENT_PREFIXES, (events) => {
    const siblings = entry?.translations.map((tr) => tr.id) ?? [entryId];
    if (siblings.some((id) => eventTouches(events, 'entryId', id))) void reload();
  });
  useDocumentTitleDetail(entry?.title);

  if (error && !entry) {
    if (error.status === 404) return <ContentGone>{t('cms.gone')}</ContentGone>;
    return (
      <section className="flex min-h-0 flex-col justify-center bg-paper px-8 dark:bg-background" role="alert">
        <LoadFailed
          {...buildPaneLoadFailedProps(
            t('cms.loadFailed'),
            'Content · entry fetch failed',
            error,
            () => void retry(),
            retrying,
          )}
        />
      </section>
    );
  }

  if (!entry) {
    return (
      <section className="flex min-h-0 flex-col bg-paper dark:bg-background">
        <PageSpinner className="flex-1" />
      </section>
    );
  }

  const visibleFields = entry.fields.filter((field) => !isEmpty(entry.data[field.name]));
  const scheduled =
    entry.status === 'scheduled' && entry.scheduledAt
      ? t('cms.scheduledFor', {
          when: format.dateTime(new Date(entry.scheduledAt), { dateStyle: 'medium', timeStyle: 'short' }),
        })
      : null;

  return (
    <section className="flex min-h-0 flex-col overflow-y-auto bg-paper dark:bg-background">
      <PaneHeader
        kind="cms"
        pillLabel={entry.collectionName}
        title={entry.title}
        meta={t('kb.meta', { version: entry.version, when: ago(entry.updatedAt) })}
        closeLabel={t('backToList')}
        rightExtra={<CmsStatusPill status={entry.status} />}
        below={
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <LocaleSwitcher
              current={entry.id}
              translations={entry.translations}
              onSelect={(id) => go(contentPath('cms', id), true)}
            />
            <span className="text-[13px] text-ink-mute">/{entry.slug}</span>
            {entry.status === 'published' && entry.liveUrl ? (
              <a
                href={entry.liveUrl}
                target="_blank"
                rel="noreferrer noopener"
                className="inline-flex items-center gap-1 text-[13px] font-medium text-ink-label underline-offset-2 hover:text-ink hover:underline dark:hover:text-foreground"
              >
                {t('cms.openLive')}
                <ExternalLink aria-hidden className="size-3" />
                <span className="sr-only">{t('opensInNewTab')}</span>
              </a>
            ) : null}
            {scheduled ? <span className="text-[13px] text-ink-mute">{scheduled}</span> : null}
          </div>
        }
      />
      <PaneTabs tab={tab} onChange={setTab} />
      {tab === 'history' ? (
        <VersionHistory<CmsEntryVersion>
          key={entry.version}
          listPath={`/v1/cms/entries/${encodeURIComponent(entry.id)}/versions`}
          versionPath={(version) =>
            `/v1/cms/entries/${encodeURIComponent(entry.id)}/versions/${version}`
          }
          statusLabel={(status) =>
            (['draft', 'published', 'scheduled', 'archived'] as const).includes(
              status as CmsEntryDetail['status'],
            )
              ? t(`cms.status.${status as CmsEntryDetail['status']}`)
              : status
          }
          renderDiff={(selected, previous) => {
            const changes = diffEntryData(
              previous?.data ?? null,
              selected.data,
              entry.fields.map((field) => field.name),
            );
            if (changes.length === 0) {
              return <p className="text-[14.5px] text-ink-mute">{t('history.noFieldChanges')}</p>;
            }
            return (
              <div className="space-y-5">
                {changes.map((change) => (
                  <section key={change.name} className="min-w-0 space-y-2">
                    <h4 className="text-[13px] font-medium text-ink-mute">
                      {humanizeFieldName(change.name)}
                      <span className="ml-2 font-normal">{t(`history.kind.${change.kind}`)}</span>
                    </h4>
                    {change.kind === 'changed' ? (
                      <BodyDiff
                        before={showValue(change.before)}
                        after={showValue(change.after)}
                        wrap
                      />
                    ) : (
                      <VersionValue
                        text={showValue(change.kind === 'added' ? change.after : change.before)}
                        removed={change.kind === 'removed'}
                      />
                    )}
                  </section>
                ))}
              </div>
            );
          }}
        />
      ) : (
        <>
          <div className="flex-1 space-y-6 px-5 py-6 md:px-7">
            {visibleFields.length === 0 ? (
              <p className="text-[14.5px] text-ink-mute">{t('cms.noFields')}</p>
            ) : (
              visibleFields.map((field) => (
                <section key={field.name} className="max-w-[68ch] space-y-2">
                  <h3 className="text-[13px] font-medium text-ink-mute">
                    {humanizeFieldName(field.name)}
                  </h3>
                  <FieldViewer
                    field={field}
                    value={entry.data[field.name]}
                    aspectLabel={tDrawer('cmsCoverAspect')}
                    refs={entry.refs}
                    entryLocale={entry.locale}
                  />
                </section>
              ))
            )}
          </div>
        </>
      )}
      <ReadOnlyHint />
    </section>
  );
}
