'use client';

import { useTranslations } from 'next-intl';
import ReactMarkdown, { type Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Hand, NotebookPen } from 'lucide-react';
import { cn } from '@getmunin/ui';
import { MessageComponents } from './inbox-product-list';
import { MessageAttachments } from './inbox-attachments';
import { messageRole, participantColor, type MessageRole } from './inbox-identity';
import type { MessageAttachment, MessageDto } from './inbox-types';
import { SentEmailCard } from './sent-email-card';
import { sentEmailCard } from './sent-email';
import { systemNote } from './system-note';

const DELIVERY_ERROR_MAX_CHARS = 160;

interface QuotedTurn {
  from: string | null;
  to: string | null;
  date: string | null;
  subject: string | null;
  body: string;
}

function readQuotedTurns(metadata: Record<string, unknown>): QuotedTurn[] {
  const raw = metadata.quotedThread;
  if (!Array.isArray(raw)) return [];
  const turns: QuotedTurn[] = [];
  for (const item of raw) {
    if (typeof item !== 'object' || item === null) continue;
    const turn = item as Record<string, unknown>;
    if (typeof turn.body !== 'string') continue;
    turns.push({
      from: typeof turn.from === 'string' ? turn.from : null,
      to: typeof turn.to === 'string' ? turn.to : null,
      date: typeof turn.date === 'string' ? turn.date : null,
      subject: typeof turn.subject === 'string' ? turn.subject : null,
      body: turn.body,
    });
  }
  return turns;
}

function QuotedThread({ turns }: { turns: QuotedTurn[] }) {
  const t = useTranslations('dashboard.overview.drawer');
  return (
    <details className="w-full rounded-bubble border border-dashed border-rule-soft px-[13px] py-2 dark:border-rule-on-dark">
      <summary className="cursor-pointer list-none text-[13px] font-medium text-ink-mute">
        {t('quotedThreadToggle', { count: turns.length })}
      </summary>
      <p className="mt-1.5 text-[13px] italic leading-snug text-ink-label">
        {t('quotedThreadNotice')}
      </p>
      <ol className="mt-2 flex flex-col gap-2.5">
        {turns.map((turn, index) => (
          <li
            key={index}
            className="border-l-2 border-rule-soft pl-2.5 dark:border-rule-on-dark"
          >
            <div className="text-[13px] font-medium text-ink-mute">
              {turn.from ?? t('quotedThreadUnknownSender')}
              {turn.date ? ` · ${turn.date}` : ''}
            </div>
            <div className="mt-1 whitespace-pre-wrap break-words text-[14.5px] leading-[1.5] text-ink-soft [overflow-wrap:anywhere] dark:text-foreground/70">
              {turn.body}
            </div>
          </li>
        ))}
      </ol>
    </details>
  );
}

const MESSAGE_MD_COMPONENTS: Components = {
  p: ({ children }) => <p className="mb-2 last:mb-0">{children}</p>,
  ul: ({ children }) => <ul className="mb-2 list-disc space-y-1 pl-5 last:mb-0">{children}</ul>,
  ol: ({ children }) => <ol className="mb-2 list-decimal space-y-1 pl-5 last:mb-0">{children}</ol>,
  li: ({ children }) => <li className="leading-relaxed">{children}</li>,
  strong: ({ children }) => <strong className="font-semibold">{children}</strong>,
  em: ({ children }) => <em className="not-italic">{children}</em>,
  h1: ({ children }) => <p className="mb-2 font-semibold last:mb-0">{children}</p>,
  h2: ({ children }) => <p className="mb-2 font-semibold last:mb-0">{children}</p>,
  h3: ({ children }) => <p className="mb-2 font-semibold last:mb-0">{children}</p>,
  hr: () => <hr className="my-2 border-current/20" />,
  code: ({ children }) => (
    <code className="rounded border border-current/20 px-1 font-mono text-[0.85em]">{children}</code>
  ),
  a: ({ href, children }) => (
    <a href={href} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
      {children}
    </a>
  ),
};

export function MessageMarkdown({ body }: { body: string }) {
  return (
    <div className="break-words [overflow-wrap:anywhere]">
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={MESSAGE_MD_COMPONENTS}>
        {body}
      </ReactMarkdown>
    </div>
  );
}

const ROLE_BUBBLE: Record<Exclude<MessageRole, 'system'>, string> = {
  self: 'bg-ink text-paper dark:bg-paper dark:text-ink',
  other: 'bg-verdigris-tint text-ink dark:bg-verdigris/30 dark:text-foreground',
  agent: 'bg-agent-tint text-ink dark:bg-agent-tint-on-dark dark:text-foreground',
};

export function MessageBubble({
  message,
  showAuthor = true,
  viewerUserId = null,
  hue,
  endUserLabel = null,
  onDeleteAttachment,
  onRetryDelivery,
  retryingDelivery = false,
  displayBody,
}: {
  message: MessageDto;
  showAuthor?: boolean;
  viewerUserId?: string | null;
  hue?: number;
  endUserLabel?: string | null;
  onDeleteAttachment?: (attachment: MessageAttachment) => void;
  onRetryDelivery?: (message: MessageDto) => void;
  retryingDelivery?: boolean;
  displayBody?: string;
}) {
  const t = useTranslations('dashboard.overview.drawer');
  const role = messageRole(message, viewerUserId);
  const isOutbound = message.authorType === 'user' || message.authorType === 'agent';
  const noSpeech = message.metadata.voiceNoSpeech === true;
  const pending = message.metadata.voicePending === true;
  const quoted = readQuotedTurns(message.metadata);
  const draftNote = sentDraftNote(message);
  const sentEmail = isOutbound ? sentEmailCard(message) : null;

  const note = systemNote(message);
  if (role === 'system') {
    return (
      <div className="self-center text-center text-[13px] font-medium text-ink-label">
        —{' '}
        {note?.kind === 'automation'
          ? `${note.topic ? t('systemTopicSet', { topic: note.topic }) : t('systemTopicCleared')} ${t(`systemMode.${note.mode}`)}`
          : note?.kind === 'verification'
            ? t('systemVerificationFinished')
            : message.body}{' '}
        —
      </div>
    );
  }
  const label = bubbleLabel(message, t, endUserLabel);
  const suppressed = suppressedKind(message);
  const failure = deliveryFailure(message);
  if (message.internal) {
    const handover = note?.kind === 'handover' ? note : null;
    const NoteIcon = handover ? Hand : NotebookPen;
    return (
      <div className="ml-12 flex gap-3 rounded-[14px] bg-paper-deep px-4 py-3 text-base dark:bg-secondary">
        <span
          aria-hidden
          className="mt-0.5 inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-paper text-ink-mute dark:bg-background"
        >
          <NoteIcon className="size-4" strokeWidth={1.75} />
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="text-[13px] font-medium text-ink-mute">
            <span
              className={role === 'agent' ? undefined : 'text-ink-soft dark:text-foreground/80'}
              style={hue === undefined ? undefined : { color: participantColor(hue) }}
            >
              {label}
            </span>{' '}
            · {t('noteKind')} · {formatSeenAt(message.createdAt)}
          </div>
          {handover ? (
            <>
              <p className="font-medium text-ink dark:text-foreground">{t('handoverRequested')}</p>
              {handover.reason ? <MessageMarkdown body={handover.reason} /> : null}
            </>
          ) : (
            <MessageMarkdown body={message.body} />
          )}
        </div>
      </div>
    );
  }
  return (
    <div
      className={cn(
        'flex w-full max-w-[86%] flex-col gap-1.5',
        isOutbound ? 'ml-auto items-end' : 'mr-auto items-start',
        showAuthor ? '' : '-mt-2.5',
      )}
    >
      {showAuthor ? (
        <div className="flex items-baseline gap-1.5 text-[13px] font-medium text-ink-mute">
          <span
            className={cn(
              'font-semibold',
              role === 'agent' ? 'text-ink-mute' : 'text-ink-soft dark:text-foreground/80',
            )}
            style={hue === undefined ? undefined : { color: participantColor(hue) }}
          >
            {label}
          </span>
          <span>· {formatSeenAt(message.createdAt)}</span>
          {suppressed ? (
            <span className="text-ink-label">
              ·{' '}
              {suppressed === 'bounce'
                ? t('bounceNotice')
                : suppressed === 'no_reply_address'
                  ? t('noReplyAddress')
                  : t('autoReply')}
            </span>
          ) : null}
        </div>
      ) : null}
      {sentEmail ? (
        <SentEmailCard message={message} card={sentEmail} />
      ) : showsBodyBubble(message, displayBody) ? (
        <div
          className={cn(
            'max-w-full rounded-bubble px-[14px] py-2.5 text-base',
            isOutbound ? 'rounded-br-[4px]' : 'rounded-bl-[4px]',
            hue === undefined ? ROLE_BUBBLE[role] : 'text-ink dark:text-foreground',
          )}
          style={
            hue === undefined
              ? undefined
              : {
                  background: `color-mix(in oklab, ${participantColor(hue)} 12%, transparent)`,
                }
          }
        >
          {pending ? (
            <p className="italic opacity-60">{t('voicePending')}</p>
          ) : noSpeech ? (
            <p className="italic opacity-60">{t('noSpeech')}</p>
          ) : (
            <MessageMarkdown body={displayBody ?? message.body} />
          )}
        </div>
      ) : null}
      <MessageAttachments attachments={message.attachments} onDelete={onDeleteAttachment} />
      {quoted.length > 0 ? <QuotedThread turns={quoted} /> : null}
      {isOutbound && <MessageComponents metadata={message.metadata} />}
      {isOutbound && draftNote ? (
        <div className="flex max-w-full items-baseline justify-end gap-2 text-right text-[13px] leading-snug text-ink-soft dark:text-foreground/70">
          <span className="shrink-0 text-[13px] font-medium text-ink-mute">
            {t('draftNoteLabel')}
          </span>
          <span className="min-w-0 [overflow-wrap:anywhere]">{draftNote}</span>
        </div>
      ) : null}
      {isOutbound && failure ? (
        <div
          role="status"
          className="flex flex-wrap items-baseline justify-end gap-x-2 gap-y-0.5 text-right text-[13px] font-medium text-destructive"
        >
          <span>
            {failure === 'dead'
              ? t('deliveryFailed')
              : t('deliveryRetrying', { attempt: message.deliveryAttempts ?? 0 })}
          </span>
          {message.deliveryError ? (
            <span className="max-w-full normal-case tracking-normal opacity-80 [overflow-wrap:anywhere]">
              {truncateDeliveryError(message.deliveryError)}
            </span>
          ) : null}
          {failure === 'dead' && onRetryDelivery ? (
            <button
              type="button"
              onClick={() => onRetryDelivery(message)}
              disabled={retryingDelivery}
              className="shrink-0 uppercase underline underline-offset-[3px] disabled:opacity-50"
            >
              {retryingDelivery ? t('deliveryRetryPending') : t('deliveryRetry')}
            </button>
          ) : null}
        </div>
      ) : null}
      {isOutbound && !failure && message.seenAt && (
        <div className="text-[13px] font-medium text-ink-mute">
          {t('seenAt', { time: formatSeenAt(message.seenAt) })}
        </div>
      )}
    </div>
  );
}

export function showsBodyBubble(message: MessageDto, displayBody?: string): boolean {
  if (message.metadata.voicePending === true || message.metadata.voiceNoSpeech === true) return true;
  if (message.attachments.length === 0) return true;
  return (displayBody ?? message.body).trim().length > 0;
}

export function deliveryFailure(message: MessageDto): 'dead' | 'failed' | null {
  if (message.authorType !== 'user' && message.authorType !== 'agent') return null;
  if (message.internal) return null;
  const status = message.deliveryStatus;
  return status === 'dead' || status === 'failed' ? status : null;
}

function truncateDeliveryError(error: string): string {
  const collapsed = error.replace(/\s+/g, ' ').trim();
  return collapsed.length > DELIVERY_ERROR_MAX_CHARS
    ? `${collapsed.slice(0, DELIVERY_ERROR_MAX_CHARS)}…`
    : collapsed;
}

function formatSeenAt(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

function bubbleLabel(
  message: MessageDto,
  t: ReturnType<typeof useTranslations<'dashboard.overview.drawer'>>,
  endUserLabel: string | null = null,
): string {
  if (message.authorName) return message.authorName;
  if (message.authorType === 'end_user') return endUserLabel ?? t('anonymousVisitor');
  if (message.authorType === 'agent') return t('authorAgent');
  if (message.authorType === 'user') return t('authorTeammate');
  return t('authorSystem');
}

export function sentDraftNote(message: MessageDto): string | null {
  const stamp = message.metadata['approvedDraft'];
  if (!stamp || typeof stamp !== 'object') return null;
  const note = (stamp as Record<string, unknown>)['note'];
  return typeof note === 'string' && note.trim() ? note : null;
}

export function suppressedKind(message: MessageDto): string | null {
  const value = message.metadata['suppressed'];
  return typeof value === 'string' ? value : null;
}

export function startsAuthorGroup(message: MessageDto, previous: MessageDto | undefined): boolean {
  if (!previous) return true;
  if (suppressedKind(previous) !== suppressedKind(message)) return true;
  if (previous.internal !== message.internal) return true;
  if (previous.authorType !== message.authorType) return true;
  if (previous.authorId !== message.authorId) return true;
  return (previous.authorName ?? null) !== (message.authorName ?? null);
}
