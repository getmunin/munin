'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useFormatter, useTranslations } from 'next-intl';
import { Button, BodyDiff, Pill, cn } from '@getmunin/ui';
import { diffLines } from '@getmunin/types';
import { useRelative } from '../../lib/use-relative';
import { Markdown, ModulePill, toDateTimeLocalValue, useCmdEnter } from './queue-panes/shared';
import { readOutreachEvidence, type OutreachProposalDto } from './queue-panes/types';
import { describeEvidenceChip, describeKbRef } from './queue-panes/outreach-evidence-chips';
import type { QueueActionError } from './inbox-types';
import { QueueActionErrorBanner } from './queue-action-error';
import { MoreActionsSheet, MoreActionsTrigger } from './pane-more-actions';
import { MetaArrow } from './meta-arrow';
import { PaneNotice } from './pane-notice';
import { ContactLine } from './contact-line';
import { formatPhoneNumber } from '../../lib/format-phone';
import { ContactLink } from '../contacts/contact-link';

export type OutreachQueueItem = {
  id: string;
  title: string;
  snippet: string;
  createdAt: string;
  raw: OutreachProposalDto;
};

const SMS_SEGMENT_LENGTH = 160;

type SendChoice = 'proposed' | 'now' | 'pick';

export function ReviewOutreachPane({
  item,
  evidence,
  pending,
  actionError,
  onClearActionError,
  onApprove,
  onDismiss,
  onSave,
}: {
  item: OutreachQueueItem;
  evidence: Record<string, unknown> | undefined;
  pending: boolean;
  actionError: QueueActionError;
  onClearActionError: () => void;
  onApprove: (sendAt?: string | null) => void;
  onDismiss: () => void;
  onSave: (body: string) => Promise<void>;
}) {
  const t = useTranslations('dashboard.console.review.outreach');
  const age = useRelative();
  const format = useFormatter();

  const proposal = item.raw;
  const initialBody = proposal.draftBody;
  const [editing, setEditing] = useState(false);
  const [editedBody, setEditedBody] = useState(initialBody);
  const [choice, setChoice] = useState<SendChoice>('proposed');
  const [pickedAt, setPickedAt] = useState('');
  const [diffOpen, setDiffOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const diffRef = useRef<HTMLDivElement>(null);

  const proposedSendAt = useMemo(() => futureDate(proposal.proposedSendAt), [proposal.proposedSendAt]);

  useEffect(() => {
    setEditing(false);
    setEditedBody(initialBody);
    setChoice(futureDate(proposal.proposedSendAt) ? 'proposed' : 'now');
    setPickedAt('');
    setDiffOpen(false);
  }, [item.id, initialBody, proposal.proposedSendAt]);

  const cancelEdit = useCallback(() => {
    setEditing(false);
    setEditedBody(initialBody);
  }, [initialBody]);

  const saveEdit = useCallback(async () => {
    if (!editedBody.trim() || pending) return;
    await onSave(editedBody);
    setEditing(false);
  }, [editedBody, pending, onSave]);

  const channelType = proposal.delivery?.channelType ?? 'email';
  const isEmail = channelType === 'email';
  const isVoice = channelType === 'voice';

  const approve = useCallback(() => {
    if (choice === 'now') {
      onApprove(proposedSendAt ? null : undefined);
      return;
    }
    if (choice === 'proposed') {
      onApprove(proposedSendAt ? proposedSendAt.toISOString() : undefined);
      return;
    }
    const at = new Date(pickedAt);
    if (Number.isNaN(at.getTime()) || at.getTime() <= Date.now()) return;
    onApprove(at.toISOString());
  }, [choice, proposedSendAt, pickedAt, onApprove]);

  useCmdEnter(() => {
    if (pending) return;
    if (editing) void saveEdit();
    else approve();
  });

  useEffect(() => {
    if (!editing) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        cancelEdit();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [editing, cancelEdit]);

  const editCount = useMemo(
    () => countEdits(proposal.originalDraftBody, editedBody),
    [proposal.originalDraftBody, editedBody],
  );
  const revealDiff = useCallback(() => {
    setDiffOpen(true);
    requestAnimationFrame(() =>
      diffRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }),
    );
  }, []);

  const parsedEvidence = useMemo(() => readOutreachEvidence(evidence), [evidence]);
  const evidenceField = (field: string) =>
    t.has(`evidenceField.${field}`) ? t(`evidenceField.${field}` as never) : field.replace(/[_-]+/g, ' ');
  const evidenceText = (chip: { label: string; value: string }) => {
    const parts = describeEvidenceChip(chip);
    const fact = parts.field ? t('evidenceFact', { field: evidenceField(parts.field), value: parts.value }) : parts.value;
    if (parts.group) return t(parts.group === 'contact' ? 'evidenceContact' : 'evidenceCompany', { fact });
    if (parts.field) return fact.charAt(0).toUpperCase() + fact.slice(1);
    return t('evidenceLabelled', { label: parts.label, value: parts.value });
  };
  const stamp = (d: Date) =>
    format.dateTime(d, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  const timeOnly = (d: Date) => format.dateTime(d, { hour: '2-digit', minute: '2-digit' });

  const destination = proposal.delivery?.destination ?? null;
  const deliverability = proposal.delivery?.destinationDeliverability ?? null;
  const undeliverable = deliverability?.state === 'undeliverable';
  const contactName = proposal.contact?.name ?? null;
  const companyName = proposal.contact?.companyName ?? null;
  const appendsCta = proposal.delivery?.appendsCta === true;
  const appendsUnsubscribe = proposal.delivery?.appendsUnsubscribe === true;
  const ctaUrl = proposal.campaign?.ctaUrl ?? null;
  const kindLabel =
    proposal.kind === 'reply'
      ? t('kindReply')
      : proposal.kind === 'followup'
        ? t('kindFollowup', { step: proposal.sequenceStep ?? 1 })
        : proposal.kind === 'journey'
          ? t('kindJourney')
          : t('kindInitial');
  const preview = !editing && editedBody === initialBody ? (proposal.preview ?? null) : null;
  const shownBody = preview?.body ?? editedBody;
  const shownSubject = preview?.subject ?? proposal.draftSubject;
  const segments = Math.max(1, Math.ceil(shownBody.length / SMS_SEGMENT_LENGTH));
  const pickInvalid =
    choice === 'pick' &&
    (!pickedAt || Number.isNaN(new Date(pickedAt).getTime()) || new Date(pickedAt) <= new Date());

  return (
    <section className="flex min-h-0 flex-col overflow-y-auto bg-paper dark:bg-background">
      <div className="flex flex-1 flex-col gap-5 px-5 pb-8 pt-6 md:px-7">
        <header className="flex flex-col gap-2.5 max-md:hidden">
          <div className="flex flex-wrap items-center gap-2">
            <ModulePill kind="outreach">{t('eyebrow')}</ModulePill>
            <Pill tone="ink" marker="none">
              {t(`channel_${channelType}` as 'channel_email')}
            </Pill>
            <Pill tone="ink" marker="none">
              {kindLabel}
            </Pill>
            <span className="ml-auto text-[13px] font-medium text-ink-mute">
              {(proposal.journey?.name ?? proposal.campaign?.name) ?? t('campaignUnknown')} · {age(item.createdAt)}
            </span>
          </div>
          <h2 className="text-[24px] leading-[1.14] tracking-title text-ink md:text-[28px] dark:text-foreground font-semibold">
            {contactName ? (
              <ContactLink contactId={proposal.contactId}>{contactName}</ContactLink>
            ) : (
              t('contactUnknown')
            )}
            {companyName ? (
              <>
                <span aria-hidden className="px-1.5 text-ink-mute">
                  ·
                </span>
                {companyName}
              </>
            ) : null}
          </h2>
          {isEmail ? null : (
            <ContactLine address={destination ? formatPhoneNumber(destination) : null} />
          )}
        </header>

        {destination ? null : <PaneNotice>{t(isEmail ? 'noEmail' : 'noPhone')}</PaneNotice>}

        {deliverability ? (
          <PaneNotice eyebrow={t(undeliverable ? 'undeliverableHeading' : 'softFailingHeading')}>
            {t(undeliverable ? 'undeliverableDetail' : 'softFailingDetail', {
              since: stamp(new Date(deliverability.stateChangedAt)),
            })}
          </PaneNotice>
        ) : null}

        {proposal.revisedAfterReviewAt ? (
          <PaneNotice
            eyebrow={t('revisedAfterReview')}
            action={
              editCount > 0 ? (
                <button
                  type="button"
                  onClick={revealDiff}
                  className="inline-flex items-center gap-1 text-[13px] font-medium text-cobalt underline-offset-[3px] hover:underline dark:text-cobalt-soft"
                >
                  {t('seeDiff')}
                  <MetaArrow />
                </button>
              ) : null
            }
          >
            {proposal.lastRevisionReason
              ? t('revisedReason', { reason: proposal.lastRevisionReason })
              : t('revisedNoReason')}
          </PaneNotice>
        ) : null}

        {preview && preview.unfilled.length > 0 ? (
          <PaneNotice tone="info" eyebrow={t('mergeUnfilledHeading')}>
            {preview.unfilled.map(({ placeholder, fallback }) => {
              const field = placeholder.replace(/^contact\.custom_fields\./, '');
              return (
                <span key={placeholder} className="block">
                  {fallback
                    ? t('mergeUnfilledFallback', { field, fallback })
                    : t('mergeUnfilledBlank', { field })}
                </span>
              );
            })}
          </PaneNotice>
        ) : null}

        <div className="overflow-hidden rounded-card border border-rule-soft dark:border-rule-on-dark">
          {isEmail ? (
            <div className="grid grid-cols-[54px_minmax(0,1fr)] gap-x-3 gap-y-1 border-b border-rule-soft bg-paper-deep px-4 py-3 dark:border-rule-on-dark dark:bg-secondary">
              <EnvelopeLabel>{t('from')}</EnvelopeLabel>
              <span className="text-[13px] text-ink dark:text-foreground">
                {[proposal.delivery?.senderName, proposal.delivery?.sender]
                  .filter(Boolean)
                  .join(' · ') || t('senderUnknown')}
              </span>
              <EnvelopeLabel>{t('to')}</EnvelopeLabel>
              <span className="text-[13px] text-ink dark:text-foreground">
                {[contactName, destination].filter(Boolean).join(' · ') || t('contactUnknown')}
              </span>
              {shownSubject ? (
                <>
                  <EnvelopeLabel>{t('subject')}</EnvelopeLabel>
                  <span className="text-[13px] font-medium text-ink dark:text-foreground">
                    {shownSubject}
                  </span>
                </>
              ) : null}
            </div>
          ) : (
            <div className="flex items-center gap-3 border-b border-rule-soft bg-paper-deep px-4 py-2.5 dark:border-rule-on-dark dark:bg-secondary">
              <EnvelopeLabel>{isVoice ? t('callsFrom') : t('textsFrom')}</EnvelopeLabel>
              <span className="text-[13px] text-ink dark:text-foreground">
                {proposal.delivery?.sender
                  ? formatPhoneNumber(proposal.delivery.sender)
                  : t('senderUnknown')}
              </span>
              {!isVoice ? (
                <span className="ml-auto text-[13px] font-medium text-ink-mute">
                  {t('smsSegments', { count: segments, chars: shownBody.length })}
                </span>
              ) : null}
            </div>
          )}

          {editing ? (
            <textarea
              value={editedBody}
              onChange={(e) => setEditedBody(e.target.value)}
              rows={14}
              autoFocus
              className="w-full resize-y bg-paper px-5 py-4 text-[14.5px] leading-relaxed text-ink outline-none dark:bg-card dark:text-foreground"
            />
          ) : (
            <div className="flex flex-col gap-3 bg-bone px-5 py-5 text-[14.5px] leading-[1.7] text-ink dark:bg-secondary dark:text-foreground">
              {preview ? (
                <span className="text-[13px] font-medium text-ink-mute">
                  {t('mergeFilled')}
                </span>
              ) : null}
              <Markdown>{shownBody}</Markdown>
              {appendsCta || appendsUnsubscribe ? (
                <div className="mt-1 flex flex-col gap-1 rounded-input bg-ink/[0.04] px-4 py-3 text-[13px] leading-[1.5] dark:bg-white/[0.05]">
                  <span className="font-medium text-ink-soft dark:text-foreground/70">{t('appendedOnSend')}</span>
                  {appendsCta ? (
                    <span className="break-all text-ink-soft dark:text-foreground/70">
                      {ctaUrl ?? t('ctaUrlUnknown')}
                    </span>
                  ) : null}
                  {appendsUnsubscribe ? (
                    <span className="text-ink-soft underline underline-offset-[3px] dark:text-foreground/70">
                      {t('unsubscribeWord')}
                    </span>
                  ) : null}
                </div>
              ) : null}
            </div>
          )}
        </div>

        {!editing && proposal.originalDraftBody && editCount > 0 ? (
          <div ref={diffRef} className="flex flex-col gap-2">
            <button
              type="button"
              onClick={() => setDiffOpen((open) => !open)}
              aria-expanded={diffOpen}
              className="flex items-baseline justify-between gap-4 border-t border-rule-soft pt-3 text-left text-[13px] font-medium text-ink-label transition-colors duration-fast hover:text-ink dark:border-rule-on-dark dark:hover:text-foreground"
            >
              <span>{t('diffSummary', { count: editCount })}</span>
              <span className="shrink-0 text-cobalt dark:text-cobalt-soft">
                {diffOpen ? t('diffHide') : t('diffShow')}
              </span>
            </button>
            {diffOpen ? (
              <BodyDiff
                before={proposal.originalDraftBody}
                after={editedBody}
                unchangedLabel={t('originalDraftUnchanged')}
                wrap
              />
            ) : null}
          </div>
        ) : null}

        {parsedEvidence ? (
          <div className="flex flex-col gap-2.5 border-t border-rule-soft pt-4 dark:border-rule-on-dark">
            <span className="text-[13px] font-medium text-ink-label">
              {t('whyThis')}
            </span>
            {parsedEvidence.prose.map((line) => (
              <p
                key={line}
                className="max-w-[62ch] text-[14.5px] leading-relaxed text-ink dark:text-foreground"
              >
                {line}
              </p>
            ))}
            {parsedEvidence.kbRefs.length > 0 || parsedEvidence.chips.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {parsedEvidence.kbRefs.map((ref) => {
                  const title = describeKbRef(ref);
                  return (
                    <EvidenceChip key={ref} title={ref}>
                      {title ? t('evidenceArticle', { title }) : t('evidenceArticleUntitled')}
                    </EvidenceChip>
                  );
                })}
                {parsedEvidence.chips.map((chip) => (
                  <EvidenceChip key={`${chip.label}-${chip.value}`}>{evidenceText(chip)}</EvidenceChip>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}

        {!editing ? (
          <div className="flex flex-col gap-2.5 border-t border-rule-soft pt-4 dark:border-rule-on-dark">
            <span className="text-[13px] font-medium text-ink-label">
              {t('whenItGoes')}
            </span>
            <div className="flex flex-col overflow-hidden rounded-card border border-rule-soft dark:border-rule-on-dark">
              {proposedSendAt ? (
                <SendOption
                  selected={choice === 'proposed'}
                  onSelect={() => setChoice('proposed')}
                  label={t('sendProposed', { when: stamp(proposedSendAt) })}
                />
              ) : null}
              <SendOption
                selected={choice === 'now'}
                onSelect={() => setChoice('now')}
                label={t('sendNow', { when: timeOnly(new Date()) })}
              />
              <SendOption
                selected={choice === 'pick'}
                onSelect={() => setChoice('pick')}
                label={t('sendPick')}
              >
                {choice === 'pick' ? (
                  <input
                    type="datetime-local"
                    value={pickedAt}
                    onChange={(e) => setPickedAt(e.target.value)}
                    onFocus={() => {
                      if (!pickedAt) setPickedAt(toDateTimeLocalValue(tomorrow()));
                    }}
                    className="h-[28px] min-w-0 rounded-input border border-rule-soft bg-paper px-2 py-0 font-sans text-[13px] leading-none text-ink outline-none focus-visible:border-cobalt dark:border-rule-on-dark dark:bg-card dark:text-foreground"
                  />
                ) : null}
              </SendOption>
            </div>
          </div>
        ) : null}

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-rule-soft pt-3 text-[13px] font-medium text-ink-mute dark:border-rule-on-dark">
          <span>
            {proposal.proposedByActorType === 'user' ? t('draftedByUser') : t('draftedByAgent')} ·{' '}
            {age(item.createdAt)}
          </span>
          {proposal.firstViewedAt ? <span>{t('readAt', { when: age(proposal.firstViewedAt) })}</span> : null}
          {proposal.revisionCount ? (
            <span>{t('revisionCount', { count: proposal.revisionCount })}</span>
          ) : null}
        </div>
      </div>

      <div className="sticky bottom-0 border-t border-rule-soft bg-paper dark:border-rule-on-dark dark:bg-background">
        <MoreActionsSheet
          open={moreOpen}
          onOpenChange={setMoreOpen}
          actions={[
            { label: t('edit'), disabled: pending, run: () => setEditing(true) },
            { label: t('dismiss'), disabled: pending, run: onDismiss },
          ]}
        />
        <QueueActionErrorBanner
          error={actionError?.itemId === item.id ? actionError : null}
          onDismiss={onClearActionError}
        />
        <div className="flex flex-wrap items-center gap-2 px-5 py-4 md:px-7">
          {editing ? (
            <>
              <Button
                variant="accent"
                disabled={pending || !editedBody.trim()}
                onClick={() => void saveEdit()}
                className="max-md:h-11 max-md:flex-1"
              >
                {t('save')}
              </Button>
              <Button variant="ghost" onClick={cancelEdit} className="max-md:h-11 max-md:flex-1">
                {t('cancel')}
              </Button>
              <span className="hidden text-[13px] font-medium text-ink-mute md:ml-auto md:inline">
                {t('shortcutSave')}
              </span>
            </>
          ) : (
            <>
              <Button
                variant="accent"
                disabled={pending || !destination || undeliverable || pickInvalid}
                onClick={approve}
                className="max-md:h-11 max-md:flex-1"
              >
                {approveLabel(choice, proposedSendAt, t, stamp)} <span aria-hidden>→</span>
              </Button>
              <MoreActionsTrigger disabled={pending} onOpen={() => setMoreOpen(true)} />
              <Button
                variant="outline"
                disabled={pending}
                onClick={() => setEditing(true)}
                className="max-md:hidden"
              >
                {t('edit')}
              </Button>
              <Button
                variant="ghost"
                disabled={pending}
                onClick={onDismiss}
                className="max-md:hidden"
              >
                {t('dismiss')}
              </Button>
              <span className="hidden text-[13px] font-medium text-ink-mute md:ml-auto md:inline">
                {t('shortcutApprove')}
              </span>
            </>
          )}
        </div>
      </div>
    </section>
  );
}

function approveLabel(
  choice: SendChoice,
  proposedSendAt: Date | null,
  t: (key: string, values?: Record<string, string>) => string,
  stamp: (d: Date) => string,
): string {
  if (choice === 'proposed' && proposedSendAt) {
    return t('approveScheduled', { when: stamp(proposedSendAt) });
  }
  if (choice === 'pick') return t('approveScheduledPicked');
  return t('approveNow');
}

function EnvelopeLabel({ children }: { children: string }) {
  return (
    <span className="text-[13px] font-medium text-ink-mute">{children}</span>
  );
}

function SendOption({
  selected,
  onSelect,
  label,
  children,
}: {
  selected: boolean;
  onSelect: () => void;
  label: string;
  children?: React.ReactNode;
}) {
  return (
    <label
      className={cn(
        'flex min-h-[46px] cursor-pointer items-center gap-3 border-b border-rule-soft px-3.5 py-2 last:border-b-0 dark:border-rule-on-dark',
        selected ? 'bg-paper-deep dark:bg-card' : 'hover:bg-paper-deep dark:hover:bg-card',
      )}
    >
      <input
        type="radio"
        checked={selected}
        onChange={onSelect}
        className="size-[9px] shrink-0 appearance-none rounded-full border border-ink-mute checked:border-cobalt checked:bg-cobalt dark:checked:border-cobalt-soft dark:checked:bg-cobalt-soft"
      />
      <span
        className={cn(
          'min-w-0 flex-1 text-[13px] leading-snug text-ink dark:text-foreground',
          !selected && 'text-ink-soft dark:text-foreground/70',
        )}
      >
        {label}
      </span>
      {children}
    </label>
  );
}

function countEdits(before: string | null | undefined, after: string): number {
  if (!before) return 0;
  let edits = 0;
  let inEdit = false;
  for (const line of diffLines(before, after)) {
    const changed = line.op !== 'context';
    if (changed && !inEdit) edits += 1;
    inEdit = changed;
  }
  return edits;
}

function futureDate(iso: string | null | undefined): Date | null {
  if (!iso) return null;
  const at = new Date(iso);
  if (Number.isNaN(at.getTime()) || at.getTime() <= Date.now()) return null;
  return at;
}

function tomorrow(): Date {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return d;
}

function EvidenceChip({ children, title }: { children: ReactNode; title?: string }) {
  return (
    <span
      title={title}
      className="rounded-full bg-ink/[0.06] px-3 py-1 text-[13px] text-ink-soft dark:bg-white/[0.08] dark:text-foreground/80"
    >
      {children}
    </span>
  );
}
