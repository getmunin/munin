'use client';

import type { MouseEvent, ReactNode } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { ExternalLink } from 'lucide-react';
import { PageSpinner } from '@getmunin/ui';
import { LoadFailed } from '../load-failed';
import { useDocumentTitleDetail } from '../document-title';
import { PaneHeader } from '../dashboard/queue-panes/shared';
import { humanizeFieldName } from '../dashboard/queue-panes/types';
import { useOrgHref } from '../../i18n-navigation';
import { usePaneLoadFailedProps } from '../../lib/use-load-failed-props';
import { useRelativeAgo } from '../../lib/use-relative';
import { contentPath } from '../../lib/content-route';
import { dimensionsLabel, fileExtension, formatBytes } from '../../lib/asset-kind';
import {
  ConsoleGone,
} from '../console-list';
import { ReadOnlyHint } from './content-shell';
import { AssetKindIcon } from './asset-glyph';
import { CmsStatusPill } from './cms-status';
import { LocaleTag } from '../locale-tag';
import { useDetail } from './kb-document-pane';
import type { AssetDetail } from './types';

function Preview({ asset }: { asset: AssetDetail }) {
  const t = useTranslations('dashboard.content.media');
  if (asset.kind === 'image') {
    return (
      <img
        src={asset.publicUrl}
        alt={asset.altText ?? ''}
        className="mx-auto max-h-[60vh] w-auto max-w-full object-contain"
      />
    );
  }
  if (asset.kind === 'video') {
    return (
      <video controls preload="metadata" src={asset.publicUrl} className="mx-auto max-h-[60vh] w-full">
        {t('noPreview')}
      </video>
    );
  }
  if (asset.kind === 'audio') {
    return <audio controls preload="metadata" src={asset.publicUrl} className="w-full" />;
  }
  return (
    <div className="flex flex-col items-center gap-2 py-10 text-ink-mute">
      <AssetKindIcon kind={asset.kind} className="size-8" />
      <span className="text-[13px] font-medium tracking-wide">{fileExtension(asset.name, asset.mime)}</span>
    </div>
  );
}

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[8rem_1fr] gap-3 py-2 text-[14.5px]">
      <dt className="text-ink-mute">{label}</dt>
      <dd className="min-w-0 break-words text-ink dark:text-foreground">{children}</dd>
    </div>
  );
}

export function AssetPane({
  assetId,
  go,
}: {
  assetId: string;
  go: (path: string, replace?: boolean) => void;
}) {
  const t = useTranslations('dashboard.content');
  const locale = useLocale();
  const ago = useRelativeAgo();
  const toHref = useOrgHref();
  const buildPaneLoadFailedProps = usePaneLoadFailedProps();
  const { data: asset, error, retrying, retry } = useDetail<AssetDetail>(
    `/v1/cms/assets/${encodeURIComponent(assetId)}`,
  );
  useDocumentTitleDetail(asset?.name);

  if (error && !asset) {
    if (error.status === 404) return <ConsoleGone>{t('media.gone')}</ConsoleGone>;
    return (
      <section className="flex min-h-0 flex-col justify-center bg-paper px-8 dark:bg-background" role="alert">
        <LoadFailed
          {...buildPaneLoadFailedProps(
            t('media.loadFailed'),
            'Content · asset fetch failed',
            error,
            () => void retry(),
            retrying,
          )}
        />
      </section>
    );
  }

  if (!asset) {
    return (
      <section className="flex min-h-0 flex-col bg-paper dark:bg-background">
        <PageSpinner className="flex-1" />
      </section>
    );
  }

  const dimensions = dimensionsLabel(asset.width, asset.height);
  const meta = [dimensions, formatBytes(asset.sizeBytes, locale), t('media.uploaded', { when: ago(asset.createdAt) })]
    .filter(Boolean)
    .join(' · ');
  const openEntry = (event: MouseEvent<HTMLAnchorElement>, entryId: string) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
    event.preventDefault();
    go(contentPath('cms', entryId));
  };

  return (
    <section className="flex min-h-0 flex-col overflow-y-auto bg-paper dark:bg-background">
      <PaneHeader
        kind="cms"
        pillLabel={t(`media.kind.${asset.kind}`)}
        title={asset.name}
        meta={meta}
        closeLabel={t('backToList')}
        below={
          <a
            href={asset.publicUrl}
            target="_blank"
            rel="noreferrer noopener"
            className="inline-flex items-center gap-1 text-[13px] font-medium text-ink-label underline-offset-2 hover:text-ink hover:underline dark:hover:text-foreground"
          >
            {t('media.openFile')}
            <ExternalLink aria-hidden className="size-3" />
            <span className="sr-only">{t('opensInNewTab')}</span>
          </a>
        }
      />
      <div className="flex-1 space-y-7 px-5 py-6 md:px-7">
        <div className="overflow-hidden rounded-input border border-rule-soft bg-bone p-3 dark:border-rule-on-dark dark:bg-secondary">
          <Preview asset={asset} />
        </div>

        <dl className="max-w-[68ch] divide-y divide-rule-soft dark:divide-rule-on-dark">
          <Detail label={t('media.altText')}>
            {asset.altText ? (
              asset.altText
            ) : (
              <span className="text-ink-mute">
                {asset.kind === 'image' ? t('media.altMissing') : t('media.altNotNeeded')}
              </span>
            )}
          </Detail>
          <Detail label={t('media.fileType')}>{asset.mime}</Detail>
          {asset.variants.length > 0 ? (
            <Detail label={t('media.variants')}>
              {asset.variants.map((v) => `${v.width} px`).join(', ')}
            </Detail>
          ) : null}
        </dl>

        <section aria-labelledby="asset-used-in" className="space-y-3">
          <h3 id="asset-used-in" className="text-[13px] font-medium text-ink-label">
            {t('media.usedInTitle')}
          </h3>
          {asset.usedIn.length === 0 ? (
            <p className="text-[14.5px] text-ink-mute">{t('media.usedInNone')}</p>
          ) : (
            <ul className="divide-y divide-rule-soft rounded-input border border-rule-soft dark:divide-rule-on-dark dark:border-rule-on-dark">
              {asset.usedIn.map((use) => (
                <li key={`${use.entryId}:${use.fieldName}`}>
                  <a
                    href={toHref(contentPath('cms', use.entryId))}
                    onClick={(event) => openEntry(event, use.entryId)}
                    className="flex items-center justify-between gap-3 px-3.5 py-2.5 transition-colors duration-fast hover:bg-ink/[0.04] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring dark:hover:bg-white/[0.04]"
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-[14.5px] font-medium text-ink dark:text-foreground">
                        {use.title}
                      </span>
                      <span className="flex items-center gap-1.5 text-[13px] text-ink-mute">
                        <LocaleTag code={use.locale} />
                        <span className="truncate">
                          {use.collectionName} · {humanizeFieldName(use.fieldName)}
                        </span>
                      </span>
                    </span>
                    {use.status !== 'published' ? <CmsStatusPill status={use.status} /> : null}
                  </a>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
      <ReadOnlyHint />
    </section>
  );
}
