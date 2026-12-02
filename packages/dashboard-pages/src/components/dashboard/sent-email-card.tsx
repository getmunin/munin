'use client';

import { useEffect, useState } from 'react';
import { useFormatter, useTranslations } from 'next-intl';
import { ChevronRight, Lock, Mail } from 'lucide-react';
import {
  Button,
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  cn,
} from '@getmunin/ui';
import { api } from '../../api';
import { Link } from '../../i18n-navigation';
import { useTranslateError } from '../../i18n/translate-error';
import { Segmented } from '../channel-knowledge';
import type { MessageDto } from './inbox-types';
import { sentEmailSrcDoc, type SentEmailCardContent, type SentEmailJourney } from './sent-email';

type PreviewView = 'desktop' | 'mobile' | 'text';

const VIEWS: readonly PreviewView[] = ['desktop', 'mobile', 'text'];

export function SentEmailCard({ message, card }: { message: MessageDto; card: SentEmailCardContent }) {
  const t = useTranslations('dashboard.overview.drawer');
  const format = useFormatter();
  const [open, setOpen] = useState(false);
  const subject = card.subject ?? t('sentEmailFallbackSubject');
  const status = message.firstOpenedAt
    ? t('sentEmailOpened', {
        date: format.dateTime(new Date(message.firstOpenedAt), { day: 'numeric', month: 'short' }),
      })
    : message.deliveryStatus === 'queued'
      ? t('sentEmailQueued')
      : t('sentEmailSent');

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={t('sentEmailOpenLabel', { subject })}
        className="flex w-[440px] max-w-full items-start gap-3 rounded-bubble rounded-br-[4px] border-[1px] border-ink/15 bg-paper px-3.5 py-3 text-left text-ink transition-colors duration-150 hover:border-cobalt focus-visible:border-cobalt focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-cobalt/20 dark:border-rule-on-dark dark:bg-card dark:text-foreground dark:hover:border-cobalt-soft"
      >
        <span className="flex h-9 w-9 flex-none items-center justify-center bg-agent-tint dark:bg-agent-tint-on-dark">
          <Mail aria-hidden className="h-[18px] w-[18px]" strokeWidth={1.4} />
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-[3px]">
          <span className="truncate font-mono text-[10px] font-medium uppercase tracking-meta text-ink-mute">
            {card.journey ? t('sentEmailJourneyEyebrow', { journey: journeyText(card.journey) }) : t('sentEmailEyebrow')}
          </span>
          <span className="truncate text-[14.5px] font-semibold leading-snug">{subject}</span>
          {card.snippet ? (
            <span className="line-clamp-2 text-[13px] leading-[1.4] text-ink-soft dark:text-foreground/75">
              {card.snippet}
            </span>
          ) : null}
          <span className="mt-1 flex items-center justify-between gap-3 font-mono text-[10px] font-medium uppercase tracking-meta">
            <span className="truncate text-ink-mute">{status}</span>
            <span className="flex flex-none items-center gap-1 text-cobalt dark:text-cobalt-soft">
              {t('sentEmailView')}
              <ChevronRight aria-hidden className="h-3 w-3" strokeWidth={1.8} />
            </span>
          </span>
        </span>
      </button>
      <SentEmailDialog message={message} card={card} subject={subject} open={open} onClose={() => setOpen(false)} />
    </>
  );
}

function SentEmailDialog({
  message,
  card,
  subject,
  open,
  onClose,
}: {
  message: MessageDto;
  card: SentEmailCardContent;
  subject: string;
  open: boolean;
  onClose: () => void;
}) {
  const t = useTranslations('dashboard.overview.drawer');
  const format = useFormatter();
  const translateError = useTranslateError();
  const [view, setView] = useState<PreviewView>('desktop');
  const [html, setHtml] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || html !== null) return;
    setError(null);
    let cancelled = false;
    api<{ html: string }>(`/v1/conversations/${message.conversationId}/messages/${message.id}/sent-email`)
      .then((r) => {
        if (!cancelled) setHtml(sentEmailSrcDoc(r.html));
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(translateError(err) || t('sentEmailLoadFailed'));
      });
    return () => {
      cancelled = true;
    };
  }, [open, html, message.conversationId, message.id, translateError, t]);

  return (
    <Dialog open={open} onOpenChange={(next) => (next ? undefined : onClose())}>
      <DialogContent className="flex max-h-[calc(100dvh-2rem)] max-w-[820px] flex-col">
        <DialogHeader>
          <span className="font-mono text-[10px] font-semibold uppercase tracking-eyebrow text-ink-label">
            {t('sentEmailDialogEyebrow')}
          </span>
          <DialogTitle className="font-serif text-[26px] font-normal leading-tight">{subject}</DialogTitle>
          <dl className="grid grid-cols-[auto_minmax(0,1fr)] items-baseline gap-x-3 gap-y-1 text-[13px]">
            <dt className={META_LABEL}>{t('sentEmailDialogSent')}</dt>
            <dd className="font-mono text-[12px]">
              {format.dateTime(new Date(message.createdAt), { dateStyle: 'medium', timeStyle: 'short' })}
            </dd>
            {card.journey ? (
              <>
                <dt className={META_LABEL}>{t('sentEmailDialogJourney')}</dt>
                <dd className="min-w-0 truncate">
                  <Link
                    href={`/dashboard/journeys/${card.journey.id}`}
                    className="underline underline-offset-2 hover:text-cobalt"
                  >
                    {card.journey.name}
                  </Link>
                  {card.journey.step ? <span className="text-ink-soft"> · {card.journey.step}</span> : null}
                </dd>
              </>
            ) : null}
            {message.sentEmail?.preview ? (
              <>
                <dt className={META_LABEL}>{t('sentEmailDialogPreview')}</dt>
                <dd className="min-w-0 text-ink-soft dark:text-foreground/75">{message.sentEmail.preview}</dd>
              </>
            ) : null}
          </dl>
        </DialogHeader>

        <Segmented<PreviewView>
          label={t('sentEmailViewLabel')}
          options={VIEWS.map((v) => ({ value: v, label: t(`sentEmailViewOption.${v}`) }))}
          value={view}
          onChange={setView}
          className="mb-3 self-start [&>button]:flex-none [&>button]:px-3 [&>button]:py-1 [&>button]:text-[12px]"
        />

        <div className="flex min-h-0 flex-1 justify-center overflow-hidden border-[1px] border-rule-soft bg-paper-deep dark:border-rule-on-dark dark:bg-secondary">
          {view === 'text' ? (
            <pre className="h-[min(560px,60dvh)] w-full overflow-auto whitespace-pre-wrap break-words bg-paper px-5 py-4 font-sans text-[13.5px] leading-relaxed text-ink dark:bg-card dark:text-foreground">
              {message.body}
            </pre>
          ) : error ? (
            <p role="alert" className="flex h-[min(560px,60dvh)] items-center px-5 text-sm text-destructive">
              {error}
            </p>
          ) : html === null ? (
            <p className="flex h-[min(560px,60dvh)] items-center px-5 text-sm text-ink-mute" aria-live="polite">
              {t('sentEmailLoading')}
            </p>
          ) : (
            <iframe
              title={t('sentEmailFrameTitle')}
              srcDoc={html}
              sandbox="allow-popups allow-popups-to-escape-sandbox"
              referrerPolicy="no-referrer"
              className={cn(
                'h-[min(560px,60dvh)] max-w-full border-0 bg-white',
                view === 'mobile' ? 'w-[375px]' : 'w-full',
              )}
            />
          )}
        </div>

        <DialogFooter className="mt-4 items-center justify-between gap-3 sm:justify-between">
          <span className="flex items-center gap-1.5 text-[12.5px] text-ink-mute">
            <Lock aria-hidden className="h-3.5 w-3.5" strokeWidth={1.5} />
            {t('sentEmailSafeNote')}
          </span>
          <Button type="button" onClick={onClose}>
            {t('close')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const META_LABEL = 'font-mono text-[10px] font-medium uppercase tracking-meta text-ink-mute';

function journeyText(journey: SentEmailJourney): string {
  return journey.step ? `${journey.name} · ${journey.step}` : journey.name;
}
