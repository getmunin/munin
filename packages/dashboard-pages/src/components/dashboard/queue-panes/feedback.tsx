'use client';

import { useTranslations } from 'next-intl';
import { useRelative } from '../../../lib/use-relative';
import type { QueueActionError } from '../inbox-types';
import { PaneFooter, PaneHeader, useCmdEnter } from './shared';
import type { FeedbackOutboxDto } from './types';

export function FeedbackQueuePane({
  item,
  pending,
  onApprove,
  onDismiss,
  onClose,
  actionError,
  onClearActionError,
}: {
  item: { id: string; title: string; createdAt: string; raw: FeedbackOutboxDto };
  pending: boolean;
  onApprove: () => void;
  onDismiss: () => void;
  onClose?: () => void;
  actionError?: QueueActionError;
  onClearActionError?: () => void;
}) {
  const t = useTranslations('dashboard.overview.drawer');
  const tQueue = useTranslations('dashboard.overview.queue');
  const age = useRelative();

  useCmdEnter(() => {
    if (!pending) onApprove();
  });

  const f = item.raw;
  const attributionKey =
    f.includeOrgName && f.includeUserName
      ? 'feedbackAttributionBoth'
      : f.includeOrgName
        ? 'feedbackAttributionOrg'
        : f.includeUserName
          ? 'feedbackAttributionUser'
          : 'feedbackAttributionAnonymous';

  return (
    <>
      <PaneHeader
        kind="feedback"
        pillLabel={tQueue('kindFeedback')}
        title={item.title}
        meta={t('metaFeedback', {
          scope: f.appScope ? f.appScope.toUpperCase() : tQueue('feedbackScopeFallback'),
          age: age(item.createdAt),
        })}
        onClose={onClose}
        closeLabel={t('close')}
      />

      <div className="flex-1 space-y-6 overflow-y-auto px-5 py-5 md:px-7">
        <section className="space-y-2">
          <p className="text-[13px] font-medium text-ink-label">
            {t('proposal')}
          </p>
          <div className="px-4 py-3 text-sm leading-relaxed dark:text-foreground rounded-card bg-card">
            <p className="whitespace-pre-wrap">{f.body}</p>
            <p className="mt-3 text-[13px] font-medium text-ink-label">
              {t(attributionKey, { orgName: '—', userName: '—' })}
            </p>
            <p className="mt-2 text-ink-mute text-[13px]">{t('feedbackApproveConfirm')}</p>
            {f.forwardError && (
              <p className="mt-2 text-[13px] text-destructive">{f.forwardError}</p>
            )}
          </div>
        </section>
      </div>

      <PaneFooter
          error={actionError?.itemId === item.id ? actionError : null}
          onClearError={onClearActionError}
        primary={{ label: t('approve'), onClick: onApprove, disabled: pending, arrow: true }}
        secondary={[
          { label: t('dismiss'), onClick: onDismiss, disabled: pending, variant: 'ghost' },
        ]}
        shortcut={t('shortcutApprove')}
      />
    </>
  );
}
