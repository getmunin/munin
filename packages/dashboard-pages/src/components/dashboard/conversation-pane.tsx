'use client';

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { MoreHorizontal, Paperclip, X } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  PageSpinner,
  Pill,
  cn,
} from '@getmunin/ui';
import { useConversationTyping } from '../../realtime';
import { useCmdEnter } from './queue-panes/shared';
import { MessageBubble, MessageMarkdown, startsAuthorGroup } from './inbox-message-bubble';
import {
  AGENT_TINT_CLASS,
  AgentDraftAction,
  AgentDraftLabel,
  AgentDraftSlab,
  DraftSkeleton,
} from './agent-draft-slab';
import { MessageComponents } from './inbox-product-list';
import { useAttachmentUploads } from './use-attachment-uploads';
import type { AttachmentRejection } from '@getmunin/types';
import { useConfirm } from '../confirm-dialog';
import type { MessageAttachment, MessageDto } from './inbox-types';
import { participantHues, participantKey } from './inbox-identity';
import { customerIdentity } from './inbox-helpers';
import { formatPhoneNumber } from '../../lib/format-phone';
import { LoadFailed } from '../load-failed';
import { TestConversationBanner } from './test-conversation-banner';
import { ContactLine } from './contact-line';
import { ContactLink } from '../contacts/contact-link';
import { ConversationContactAction } from '../contacts/conversation-contact-action';
import { ChannelIcon } from './channel-icon';
import { FailureBlockRegion, failureSummary } from './failure-block';
import { usePaneLoadFailedProps } from '../../lib/use-load-failed-props';
import {
  draftNoteOf,
  messageDraftKind,
  openDraftSlots,
  pendingDraftOf,
  type QueueController,
  type QueueItemDto,
} from './conversation-queue';
import type { ConversationDetail } from './inbox-types';
import {
  draftAwaitsTranslation,
  draftInViewerLanguage,
  languageLabel,
  sameLanguage,
  threadTranslations,
  translatedSubject,
  viewerLanguageName,
} from './inbox-translation';

const COMPOSER_MAX_HEIGHT_PX = 320;

const STATUS_BADGE_CLASS = 'border-transparent bg-ink/[0.06] dark:bg-paper/10';

const REPLY_FRAME_CLASS =
  'flex flex-col gap-2.5 rounded-input border border-rule-soft bg-paper px-3.5 py-3 focus-within:border-cobalt focus-within:ring-1 focus-within:ring-cobalt has-[[aria-invalid=true]]:border-destructive has-[[aria-invalid=true]]:ring-1 has-[[aria-invalid=true]]:ring-destructive max-md:min-h-0 max-md:flex-1 dark:border-rule-on-dark dark:bg-card';

const REPLY_TEXT_CLASS =
  'w-full resize-none bg-transparent text-base leading-relaxed outline-none max-md:min-h-0 max-md:flex-1 md:text-sm';

export function ConversationPane({
  selectedId,
  item,
  detail,
  controller,
  viewerUserId,
  onTestDeleted,
}: {
  selectedId: string | null;
  item: QueueItemDto | undefined;
  detail: ConversationDetail | undefined;
  controller: QueueController;
  viewerUserId: string | null;
  onTestDeleted?: () => void | Promise<void>;
}) {
  const t = useTranslations('dashboard.console.queue');
  const tCommon = useTranslations('common');
  const buildPaneLoadFailedProps = usePaneLoadFailedProps();

  const [tab, setTab] = useState<'reply' | 'note'>('reply');
  const [reply, setReply] = useState('');
  const [noteDraft, setNoteDraft] = useState('');
  const [suggestionId, setSuggestionId] = useState<string | null>(null);
  const [streaming, setStreaming] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [showOriginal, setShowOriginal] = useState(false);
  const [translateOnSend, setTranslateOnSend] = useState(true);
  const [slotsNudged, setSlotsNudged] = useState(false);
  const [draftNoteOpen, setDraftNoteOpen] = useState(false);
  const locale = useLocale();
  const [retryingDeliveryId, setRetryingDeliveryId] = useState<string | null>(null);

  const retryDelivery = useCallback(
    (message: MessageDto) => {
      setRetryingDeliveryId(message.id);
      void controller
        .retryDelivery(message.conversationId, message.id)
        .finally(() => setRetryingDeliveryId(null));
    },
    [controller],
  );
  const seededDraftId = useRef<string | null>(null);
  const streamTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  const wasDrafting = useRef(false);
  const replyRef = useRef('');
  replyRef.current = reply;
  const seededBody = useRef<string | null>(null);
  const { visitorTyping, notifyTyping, clearVisitorTyping } = useConversationTyping(selectedId);
  const replyBoxRef = useRef<HTMLTextAreaElement | null>(null);
  const noteBoxRef = useRef<HTMLTextAreaElement | null>(null);
  const composerRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const tAtt = useTranslations('dashboard.overview.drawer.attachments');
  const uploadMessages = useMemo(
    () => ({
      rejected: (rejection: AttachmentRejection, ctx: { max: number; mb: number }) =>
        rejection === 'mime'
          ? tAtt('rejectedType')
          : rejection === 'too_large'
            ? tAtt('rejectedSize', { mb: ctx.mb })
            : tAtt('rejectedCount', { max: ctx.max }),
      failed: (name: string) => tAtt('uploadFailedNamed', { name }),
    }),
    [tAtt],
  );
  const reportAttachmentError = controller.reportAttachmentError;
  const onAttachmentError = useCallback(
    (message: string) => {
      if (selectedId) reportAttachmentError(selectedId, message);
    },
    [reportAttachmentError, selectedId],
  );
  const uploads = useAttachmentUploads(selectedId, uploadMessages, onAttachmentError);
  const confirm = useConfirm();

  const agentDraft = pendingDraftOf(detail);
  const draftTranslating =
    !!agentDraft &&
    !!detail &&
    draftAwaitsTranslation(detail, agentDraft, locale) &&
    !controller.translationStalled[detail.id];
  const draft = useMemo(
    () =>
      !agentDraft || !detail || draftTranslating
        ? null
        : draftInViewerLanguage(detail, agentDraft, locale),
    [agentDraft, detail, draftTranslating, locale],
  );

  const fitComposer = useCallback(() => {
    for (const el of [replyBoxRef.current, noteBoxRef.current]) {
      if (!el) continue;
      el.style.height = 'auto';
      if (el.getClientRects().length === 0) continue;
      el.style.height = `${Math.min(el.scrollHeight, COMPOSER_MAX_HEIGHT_PX)}px`;
    }
  }, []);

  useEffect(() => {
    window.addEventListener('resize', fitComposer);
    return () => window.removeEventListener('resize', fitComposer);
  }, [fitComposer]);

  const stopStream = () => {
    if (streamTimer.current) {
      clearInterval(streamTimer.current);
      streamTimer.current = null;
    }
    setStreaming(false);
  };

  useEffect(() => {
    stopStream();
    wasDrafting.current = false;
    seededDraftId.current = null;
    seededBody.current = null;
    setSuggestionId(null);
    replyRef.current = '';
    setReply('');
    setNoteDraft('');
    setTab('reply');
    setTranslateOnSend(true);
    setSlotsNudged(false);
    setDraftNoteOpen(false);
    setExpanded(false);
  }, [selectedId]);

  useEffect(() => () => stopStream(), []);

  useEffect(() => {
    const seedKey = `${draft?.id}\n${draft?.body}`;
    if (!draft || seededDraftId.current === seedKey) return;
    seededDraftId.current = seedKey;
    setSuggestionId(draft.id);
    const untouched =
      replyRef.current.trim() === '' || replyRef.current === seededBody.current;
    if (wasDrafting.current) {
      wasDrafting.current = false;
      stopStream();
      const body = draft.body;
      let shown = 0;
      setReply('');
      seededBody.current = body;
      setStreaming(true);
      streamTimer.current = setInterval(() => {
        shown = Math.min(body.length, shown + 4);
        setReply(body.slice(0, shown));
        if (shown >= body.length) stopStream();
      }, 24);
    } else if (untouched) {
      seededBody.current = draft.body;
      setReply(draft.body);
    }
  }, [draft]);

  useEffect(() => {
    if (!draft) setSuggestionId(null);
  }, [draft]);

  const thread = detail?.messages.filter((m) => messageDraftKind(m) === null) ?? [];
  const hues = participantHues(thread, viewerUserId);
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const scrollAreaRef = useRef<HTMLDivElement | null>(null);
  const lastMessageId = thread[thread.length - 1]?.id;
  const lastInboundId = [...thread].reverse().find((m) => m.authorType === 'end_user')?.id ?? null;
  useEffect(() => {
    if (lastInboundId) clearVisitorTyping();
  }, [lastInboundId, clearVisitorTyping]);
  const draftingSelected = selectedId ? !!controller.draftRequested[selectedId] : false;
  useEffect(() => {
    if (draftingSelected) wasDrafting.current = true;
    else setDraftNoteOpen(false);
  }, [draftingSelected]);
  useEffect(() => {
    for (const el of [bodyRef.current, scrollAreaRef.current]) {
      if (el) el.scrollTop = el.scrollHeight;
    }
  }, [selectedId, lastMessageId, thread.length, draftingSelected]);

  const isOpen = detail?.status === 'open';
  const claim = detail?.claim ?? null;
  const claimMine = !!claim && claim.holderId === viewerUserId;
  const canReply = isOpen && claimMine;

  useLayoutEffect(fitComposer, [fitComposer, reply, noteDraft, tab, expanded, draft?.body, canReply]);
  const dirty = !streaming && !!draft && suggestionId !== null && reply !== draft.body;
  const reviewingDraft = suggestionId !== null && !dirty;

  const customerLanguage = detail?.customerLanguage ?? null;
  const foreignCustomer = !!customerLanguage && !sameLanguage(customerLanguage, locale);
  const translatesOnSend = foreignCustomer && translateOnSend;

  const sendReply = (): void => {
    if (!selectedId || !reply.trim() || controller.pending || streaming || uploads.busy) return;
    const firstSlot = unfilledSlots[0];
    if (firstSlot) {
      setSlotsNudged(true);
      const box = replyBoxRef.current;
      const at = reply.indexOf(firstSlot);
      if (box && at >= 0) {
        box.focus();
        box.setSelectionRange(at, at + firstSlot.length);
      }
      return;
    }
    void controller
      .send(
        selectedId,
        reply,
        suggestionId ?? undefined,
        uploads.readyIds,
        translatesOnSend ? locale : undefined,
      )
      .then((ok) => {
        if (ok) {
          setReply('');
          setExpanded(false);
          uploads.reset();
        }
      });
  };

  const requestAttachmentDelete = (attachment: MessageAttachment): void => {
    if (!selectedId) return;
    const conversationId = selectedId;
    void confirm({
      title: tAtt('confirmTitle'),
      message: tAtt('confirmBody'),
      confirmLabel: tAtt('confirmAction'),
      cancelLabel: tCommon('cancel'),
      destructive: true,
    }).then((ok) => {
      if (ok) void controller.deleteAttachment(conversationId, attachment.id);
    });
  };

  useCmdEnter(() => {
    if (tab === 'reply' && canReply) sendReply();
  });

  useEffect(() => {
    if (!expanded) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setExpanded(false);
    };
    window.addEventListener('keydown', onKey);
    if (!(tab === 'reply' && reviewingDraft)) {
      (tab === 'note' ? noteBoxRef : replyBoxRef).current?.focus();
    }
    return () => window.removeEventListener('keydown', onKey);
  }, [expanded, tab, reviewingDraft]);

  useEffect(() => {
    const el = composerRef.current;
    const viewport = typeof window === 'undefined' ? null : window.visualViewport;
    if (!expanded || !el || !viewport) return;
    const apply = () => {
      el.style.setProperty('--composer-height', `${viewport.height}px`);
      el.style.setProperty('--composer-top', `${viewport.offsetTop}px`);
    };
    apply();
    viewport.addEventListener('resize', apply);
    viewport.addEventListener('scroll', apply);
    return () => {
      viewport.removeEventListener('resize', apply);
      viewport.removeEventListener('scroll', apply);
      el.style.removeProperty('--composer-height');
      el.style.removeProperty('--composer-top');
    };
  }, [expanded]);

  if (!selectedId) {
    return (
      <section className="hidden min-h-0 flex-col items-start bg-paper p-8 md:flex dark:bg-background">
        <span className="text-[13px] font-medium text-ink-label">
          {t('selectEmpty')}
        </span>
      </section>
    );
  }

  if (!detail) {
    const detailError = controller.detailErrors[selectedId];
    return (
      <section className="flex min-h-0 flex-col bg-paper dark:bg-background">
        {detailError ? (
          <div className="flex flex-1 flex-col justify-center px-8" role="alert">
            <LoadFailed
              {...buildPaneLoadFailedProps(
                t('detailFailed'),
                'Conversation · detail fetch failed',
                detailError,
                () => void controller.retryDetail(selectedId),
              )}
            />
          </div>
        ) : (
          <PageSpinner className="flex-1" />
        )}
      </section>
    );
  }

  const customerPhone = detail.contactPhone ? formatPhoneNumber(detail.contactPhone) : null;
  const caller = customerIdentity({
    name: item?.customerName ?? detail.contactName,
    email: detail.contactEmail,
    phone: detail.contactPhone,
  });
  const customer = caller ?? t('anonymous');
  const customerEmail =
    detail.contactEmail && detail.contactEmail !== customer ? detail.contactEmail : null;
  const subjectTranslation = translatedSubject(detail, locale);
  const subject = subjectTranslation && !showOriginal ? subjectTranslation : detail.subject;
  const composerTitle = subject ?? customer;
  const composerMeta = [item?.topicName, detail.subject ? customer : null]
    .filter((v): v is string => !!v)
    .join(' · ');
  const channelType = item?.channelType ?? '';
  const claimHolderName = item?.claim?.holderName ?? null;
  const askedForDraft = !!controller.draftRequested[detail.id];
  const translations = threadTranslations(detail, locale);
  const translatingThread =
    !translations && !subjectTranslation && !!controller.translating[detail.id];
  const customerLanguageName = detail.customerLanguage
    ? languageLabel(detail.customerLanguage, locale)
    : null;
  const drafting = askedForDraft || item?.agentWorking === true;
  const endUserSpokeLast =
    [...thread].reverse().find((m) => !m.internal && m.body.trim().length > 0)?.authorType ===
    'end_user';
  const agentCanDraft = !!detail.endUserId && item?.agentMode !== 'off';
  const draftInFlight = !!draft || drafting || draftTranslating;
  const hasDraftNote = reply.trim().length > 0;
  const draftSkeleton =
    canReply &&
    !streaming &&
    (askedForDraft || ((item?.agentWorking === true || draftTranslating) && !hasDraftNote));
  const draftingFromNote = draftSkeleton && askedForDraft && hasDraftNote;
  const agentDraftState = draftSkeleton || streaming
    ? 'writing'
    : suggestionId
      ? dirty
        ? 'edited'
        : 'ready'
      : null;
  const canAskDraft =
    canReply && (endUserSpokeLast || hasDraftNote) && agentCanDraft && !draftInFlight;
  const unfilledSlots = suggestionId && !streaming ? openDraftSlots(draft, reply) : [];
  const err =
    controller.actionError?.conversationId === detail.id ? controller.actionError : null;

  const rejectAndClear = () => {
    const note = draftNoteOf(draft);
    void controller.rejectDraft(detail.id).then(() => {
      setSuggestionId(null);
      setReply(note ?? '');
    });
  };

  const releaseClaim = () => {
    void controller.release(detail.id).then((ok) => {
      if (ok) setExpanded(false);
    });
  };

  const closeNoReply = () => {
    void controller.closeConv(detail.id).then((ok) => {
      if (ok) setExpanded(false);
    });
  };

  const markSpam = () => {
    void controller.markSpam(detail.id).then((ok) => {
      if (ok) setExpanded(false);
    });
  };

  const takeOverLabel = (draftHidden: boolean) =>
    draft && draftHidden
      ? claim
        ? t('takeOverToReviewDraft')
        : t('claimToReviewDraft')
      : claim
        ? t('takeOverToReply')
        : t('claimToReply');

  const takeOverButton = (
    className: string,
    opts?: { expandOnSuccess?: boolean; draftHidden?: boolean },
  ) => (
    <Button
      variant="accent"
      className={className}
      onClick={() =>
        void controller.takeOver(detail.id).then((ok) => {
          if (ok && opts?.expandOnSuccess) setExpanded(true);
        })
      }
      disabled={controller.pending}
      pending={controller.pendingAction === 'takeOver'}
    >
      {takeOverLabel(opts?.draftHidden ?? false)} <span aria-hidden>→</span>
    </Button>
  );

  const closedFooter = (
    <div className="flex flex-col flex-wrap items-stretch gap-2.5 px-5 py-4 md:flex-row md:items-center md:px-7">
      <Button
        variant="outline"
        onClick={() => void controller.reopenConv(detail.id)}
        disabled={controller.pending}
        pending={controller.pendingAction === 'reopen'}
        className="max-md:h-11"
      >
        {t('reopen')}
      </Button>
    </div>
  );

  const gateCaption = (text: string) => (
    <span className="min-w-0 text-[13px] font-medium leading-relaxed text-ink-mute md:order-last">
      {text}
    </span>
  );

  const claimGateCaption = claim
    ? gateCaption(t('claimGateOther', { name: claimHolderName ?? t('teammate') }))
    : null;

  const agentLiveCaption =
    drafting || streaming ? (
      <span className="flex min-w-0 items-center gap-1.5 text-[13px] font-medium text-ink-mute">
        <span aria-hidden className="size-1.5 shrink-0 animate-pulse rounded-full bg-current" />
        <span className="truncate">{t('draftingPending')}</span>
      </span>
    ) : null;

  const askDraftButton = (className?: string) =>
    canAskDraft ? (
      <Button
        variant="outline"
        className={className}
        onClick={() =>
          void controller.requestDraft(detail.id, reply, translatesOnSend ? locale : undefined)
        }
        disabled={controller.pending}
      >
        {hasDraftNote ? t('askDraftFromNote') : t('askDraft')}
      </Button>
    ) : null;

  const metaParts = [
    `#${detail.displayId}`,
    item?.topicName ?? null,
    customerPhone === customer ? null : customerPhone,
  ].filter((v): v is string => !!v);

  const translationStatus = translations || subjectTranslation ? (
    <span className="flex min-w-0 items-center gap-2">
      <span className="truncate">
        {showOriginal
          ? t('showingOriginal', { language: customerLanguageName ?? '' })
          : t('translatedFrom', { language: customerLanguageName ?? '' })}
      </span>
      <span aria-hidden>·</span>
      <button
        type="button"
        aria-pressed={showOriginal}
        onClick={() => setShowOriginal((v) => !v)}
        className="shrink-0 underline underline-offset-[3px] text-ink-soft transition-colors duration-fast hover:text-ink dark:text-foreground/70 dark:hover:text-foreground"
      >
        {showOriginal ? t('showTranslation') : t('showOriginal')}
      </button>
    </span>
  ) : translatingThread ? (
    <span>{detail.customerLanguage ? t('translating') : t('detectingLanguage')}</span>
  ) : controller.translationStalled[detail.id] ? (
    <span className="flex min-w-0 items-center gap-2">
      <span className="truncate">{t('translationStalled')}</span>
      <span aria-hidden>·</span>
      <button
        type="button"
        onClick={() => controller.retryTranslation(detail)}
        className="shrink-0 underline underline-offset-[3px] text-ink-soft transition-colors duration-fast hover:text-ink dark:text-foreground/70 dark:hover:text-foreground"
      >
        {t('retryTranslation')}
      </button>
    </span>
  ) : null;

  const composerState = !isOpen
    ? t('stateClosed')
    : !claim
        ? t('stateUnclaimed')
        : !claimMine
          ? t('stateOwnedBy', { name: claimHolderName ?? t('teammate') })
          : null;

  const statusAction = (label: string, onClick: () => void) => (
    <button
      type="button"
      onClick={onClick}
      className="hidden shrink-0 text-[13px] font-medium underline underline-offset-[3px] text-ink-soft transition-colors duration-fast hover:text-ink md:inline dark:text-foreground/70 dark:hover:text-foreground"
    >
      {label}
    </button>
  );

  const composerActionsMenu = (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="outline"
            aria-label={t('moreActions')}
            disabled={controller.pending}
            className="shrink-0 max-md:h-11 md:order-last"
          />
        }
      >
        <MoreHorizontal aria-hidden className="size-4" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem className="md:hidden" onClick={releaseClaim}>
          {t('release')}
        </DropdownMenuItem>
        <DropdownMenuItem onClick={markSpam}>{t('markSpam')}</DropdownMenuItem>
        <DropdownMenuItem variant="destructive" onClick={closeNoReply}>
          {t('closeNoReply')}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );

  const statusStrip = (
    <span
      className={cn(
        'flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1 md:ml-auto md:justify-end',
        composerState ? 'max-md:w-full max-md:pb-2 max-md:pt-1' : 'max-md:hidden',
      )}
    >
      {canReply ? (
        <span className="hidden shrink-0 items-center gap-1.5 md:flex">
          <Pill tone="draft" marker="none" className={STATUS_BADGE_CLASS}>
            {t('claimYours')}
          </Pill>
          {statusAction(t('release'), releaseClaim)}
        </span>
      ) : null}
      {composerState ? (
        <span className="flex min-w-0 items-center gap-1.5">
          <Pill tone="draft" marker="none" className={cn('min-w-0', STATUS_BADGE_CLASS)}>
            <span className="truncate">{composerState}</span>
          </Pill>
        </span>
      ) : null}
    </span>
  );

  const errBanner = err ? (
    <FailureBlockRegion
      summary={failureSummary(err.code, err.message)}
      attempt={err.attempt}
      onDismiss={controller.clearActionError}
    />
  ) : null;

  return (
    <section className="flex min-h-0 flex-col bg-paper dark:bg-background">
      <div ref={scrollAreaRef} className="flex min-h-0 flex-1 flex-col max-md:overflow-y-auto">
        <header className="shrink-0 border-b border-rule-soft px-5 pb-3 pt-4 max-md:hidden md:px-7 md:pt-5 dark:border-rule-on-dark">
          <div className="flex min-w-0 items-center gap-3">
            {channelType ? (
              <ChannelIcon
                channelType={channelType}
                size="lg"
              />
            ) : null}
            <h2 className="min-w-0 truncate text-[24px] leading-[1.14] tracking-title text-ink md:text-[28px] dark:text-foreground font-semibold">
              {subject ?? <ContactLink contactId={detail.crmContactId}>{customer}</ContactLink>}
            </h2>
            <ConversationContactAction
              conversationId={detail.id}
              crmContactId={detail.crmContactId}
              endUserId={detail.endUserId}
              name={detail.contactName}
              className="ml-auto"
            />
          </div>
          <ContactLine
            name={detail.subject ? <ContactLink contactId={detail.crmContactId}>{customer}</ContactLink> : null}
            address={customerEmail}
            className="mt-0.5"
          />
          <div className="mt-1 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 text-[13px] font-medium text-ink-mute">
            {metaParts.map((part, i) => (
              <span key={`${i}-${part}`} className="flex min-w-0 items-center gap-2">
                {i > 0 ? <span aria-hidden>·</span> : null}
                <span className="truncate">{part}</span>
              </span>
            ))}
            {translationStatus ? (
              <span className="flex min-w-0 items-center gap-2">
                <span aria-hidden>·</span>
                {translationStatus}
              </span>
            ) : null}
          </div>
        </header>

        {detail.isTest ? (
          <TestConversationBanner conversationId={detail.id} onDeleted={onTestDeleted} />
        ) : null}

        <div ref={bodyRef} className="flex flex-col gap-4 px-5 py-5 md:min-h-0 md:flex-1 md:overflow-y-auto md:px-7">
        {translationStatus ? (
          <div className="flex min-w-0 text-[13px] font-medium text-ink-mute md:hidden">
            {translationStatus}
          </div>
        ) : null}
        {thread.map((m, i, arr) => (
          <MessageBubble
            displayBody={translations && !showOriginal ? translations[m.id] : undefined}
            onDeleteAttachment={canReply ? requestAttachmentDelete : undefined}
            key={m.id}
            message={m}
            showAuthor={startsAuthorGroup(m, arr[i - 1])}
            viewerUserId={viewerUserId}
            hue={hues.get(participantKey(m))}
            endUserLabel={caller}
            onRetryDelivery={retryDelivery}
            retryingDelivery={retryingDeliveryId === m.id}
          />
        ))}
        {visitorTyping ? (
          <div className="flex w-full flex-col items-start gap-1">
            <div
              className="flex items-center gap-1 rounded-bubble rounded-bl-[4px] border border-verdigris/20 bg-verdigris-tint px-3.5 py-3 dark:border-verdigris-soft/30 dark:bg-verdigris/15"
              role="status"
              aria-live="polite"
              aria-label={t('customerTyping', { name: customer })}
            >
              {[0, 150, 300].map((delay) => (
                <span
                  key={delay}
                  aria-hidden
                  className="size-1.5 animate-pulse rounded-full bg-ink-mute"
                  style={{ animationDelay: `${delay}ms`, animationDuration: '1.2s' }}
                />
              ))}
            </div>
          </div>
        ) : null}
        </div>
      </div>

      <footer className="shrink-0 border-t border-rule-soft bg-paper dark:border-rule-on-dark dark:bg-background">
        {!expanded ? (
          <div className="md:hidden">
            {errBanner}
            {!isOpen ? (
              closedFooter
            ) : !canReply ? (
              <div className="flex flex-col items-stretch gap-2.5 px-5 py-4">
                {takeOverButton('h-11', { expandOnSuccess: true, draftHidden: true })}
                {agentLiveCaption ?? claimGateCaption}
              </div>
            ) : suggestionId && !dirty && !streaming ? (
              <div className="px-5 py-4">
                <Button
                  variant="accent"
                  className="h-11 w-full"
                  onClick={() => setExpanded(true)}
                >
                  {t('reviewDraft')} <span aria-hidden>→</span>
                </Button>
              </div>
            ) : (
              <div className="flex items-stretch gap-2 px-5 py-4">
                <Button
                  variant="accent"
                  className="h-11 min-w-0 flex-1"
                  onClick={() => setExpanded(true)}
                >
                  {streaming || drafting ? (
                    <span className="inline-flex min-w-0 items-center gap-1.5 truncate">
                      <span
                        aria-hidden
                        className="size-1.5 shrink-0 animate-pulse rounded-full bg-current"
                      />
                      {t('draftingPending')}
                    </span>
                  ) : (
                    <>
                      {reply.trim() ? t('continueReply') : t('writeReply')}{' '}
                      <span aria-hidden>→</span>
                    </>
                  )}
                </Button>
                {askDraftButton('h-11 shrink-0')}
              </div>
            )}
          </div>
        ) : null}
        <div
          ref={composerRef}
          role={expanded ? 'dialog' : undefined}
          aria-modal={expanded ? true : undefined}
          aria-label={expanded ? composerTitle : undefined}
          className={cn(
            expanded
              ? 'max-md:fixed max-md:inset-0 max-md:z-50 max-md:bg-paper dark:max-md:bg-background'
              : 'max-md:hidden',
          )}
        >
        <div
          className={cn(
            expanded
              ? 'md:contents max-md:mt-[var(--composer-top,0px)] max-md:flex max-md:h-[var(--composer-height,100dvh)] max-md:min-h-0 max-md:flex-col'
              : 'contents',
          )}
        >
        {expanded ? (
          <div className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-rule-soft bg-bone px-5 md:hidden dark:border-rule-on-dark dark:bg-background">
            <span className="flex min-w-0 flex-col">
              <span className="truncate text-sm font-medium leading-tight text-ink dark:text-foreground">
                {composerTitle}
              </span>
              {composerMeta ? (
                <span className="truncate text-[13px] font-medium text-ink-mute">
                  {composerMeta}
                </span>
              ) : null}
            </span>
            <button
              type="button"
              onClick={() => setExpanded(false)}
              className="ml-auto flex shrink-0 items-center gap-2.5 text-[13px] font-medium text-ink-label"
            >
              {tCommon('close')}
              <X aria-hidden className="size-4 text-ink dark:text-foreground" />
            </button>
          </div>
        ) : null}
        <div className="flex shrink-0 flex-wrap items-center gap-x-5 border-b border-rule-soft px-5 md:px-7 dark:border-rule-on-dark">
          <button
            type="button"
            onClick={() => setTab('reply')}
            aria-pressed={tab === 'reply'}
            className={cn(
              'border-b-2 py-2.5 text-[13px] font-medium',
              tab === 'reply'
                ? 'border-cobalt text-ink dark:border-cobalt-soft dark:text-foreground'
                : 'border-transparent text-ink-mute',
            )}
          >
            {t('replyTab')}
          </button>
          <button
            type="button"
            onClick={() => setTab('note')}
            aria-pressed={tab === 'note'}
            className={cn(
              'border-b-2 py-2.5 text-[13px] font-medium',
              tab === 'note'
                ? 'border-cobalt text-ink dark:border-cobalt-soft dark:text-foreground'
                : 'border-transparent text-ink-mute',
            )}
          >
            {t('noteTab')}
          </button>
          {statusStrip}
        </div>

        {errBanner}

        {tab === 'reply' ? (
          !isOpen ? (
            closedFooter
          ) : canReply ? (
            <div className="flex flex-col gap-2.5 px-5 py-4 max-md:min-h-0 max-md:flex-1 md:px-7">
              {uploads.pending.length > 0 && (
                <div className="flex shrink-0 flex-wrap gap-2">
                  {uploads.pending.map((p) => (
                    <div
                      key={p.key}
                      className="relative overflow-hidden rounded-lg border border-line"
                    >
                      <img src={p.previewUrl} alt={p.name} className="h-16 w-16 object-cover" />
                      {p.status !== 'ready' && (
                        <span className="absolute inset-0 flex items-center justify-center bg-paper/80 px-1 text-center text-[13px] text-ink-mute">
                          {p.status === 'uploading' ? tAtt('uploading') : tAtt('uploadFailed')}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => uploads.remove(p.key)}
                        aria-label={tAtt('remove')}
                        className="absolute right-0 top-0 flex items-center justify-center rounded-md bg-paper/90 px-1 py-0.5 text-ink-mute"
                      >
                        <X aria-hidden className="size-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
              <div
                className={cn(
                  REPLY_FRAME_CLASS,
                  (agentDraftState === 'writing' || agentDraftState === 'ready') &&
                    AGENT_TINT_CLASS,
                )}
              >
                {agentDraftState ? (
                  <AgentDraftLabel
                    busy={agentDraftState === 'writing'}
                    label={
                      agentDraftState === 'ready'
                        ? t('draftLabel')
                        : agentDraftState === 'edited'
                          ? t('draftEditedLabel')
                          : draftingFromNote
                            ? t('draftingFromNote')
                            : draftTranslating && !askedForDraft
                              ? t('translatingDraft')
                              : t('draftingLabel')
                    }
                    aside={
                      agentDraftState === 'ready' ? (
                        <AgentDraftAction
                          ariaLabel={t('rejectDraft')}
                          disabled={controller.pending}
                          onClick={rejectAndClear}
                        >
                          {t('rejectDraftShort')}
                        </AgentDraftAction>
                      ) : agentDraftState === 'edited' && draft ? (
                        <AgentDraftAction onClick={() => setReply(draft.body)}>
                          {t('discardDraftEdits')}
                        </AgentDraftAction>
                      ) : draftingFromNote ? (
                        <AgentDraftAction
                          expanded={draftNoteOpen}
                          onClick={() => setDraftNoteOpen((v) => !v)}
                        >
                          {draftNoteOpen ? t('hideDraftNote') : t('showDraftNote')}
                        </AgentDraftAction>
                      ) : null
                    }
                  />
                ) : null}
                <div className="relative flex flex-col max-md:min-h-0 max-md:flex-1">
                  <textarea
                    ref={replyBoxRef}
                    value={reply}
                    readOnly={streaming || askedForDraft}
                    onChange={(e) => {
                      setReply(e.target.value);
                      notifyTyping(e.target.value.trim().length > 0);
                      if (err) controller.clearActionError();
                    }}
                    rows={4}
                    placeholder={t(agentCanDraft ? 'replyPlaceholderOrNote' : 'replyPlaceholder', { name: customer })}
                    aria-invalid={slotsNudged && unfilledSlots.length > 0}
                    className={cn(REPLY_TEXT_CLASS, draftSkeleton && 'invisible')}
                  />
                  {draftSkeleton ? (
                    <div className="absolute inset-0 flex flex-col gap-2.5 overflow-y-auto">
                      {draftingFromNote && draftNoteOpen ? (
                        <p className="whitespace-pre-wrap text-sm leading-relaxed">{reply}</p>
                      ) : null}
                      <DraftSkeleton />
                    </div>
                  ) : null}
                </div>
              </div>
              {draft && suggestionId && !streaming ? (
                <div className="flex shrink-0">
                  <MessageComponents metadata={draft.metadata} />
                </div>
              ) : null}
              {slotsNudged && unfilledSlots.length > 0 ? (
                <p role="alert" className="text-[13px] text-destructive">
                  {t('draftSlotsOpen', { slots: unfilledSlots.join(', ') })}
                </p>
              ) : null}
              <div className="flex shrink-0 flex-col flex-wrap items-stretch gap-2 md:flex-row md:items-center">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/gif,image/webp"
                  multiple
                  hidden
                  onChange={(e) => {
                    void uploads.addFiles(Array.from(e.target.files ?? []));
                    e.target.value = '';
                  }}
                />
                <div className="flex flex-wrap items-stretch gap-2 md:contents">
                  <Button
                    variant="accent"
                    onClick={sendReply}
                    disabled={
                      controller.pending ||
                      streaming ||
                      askedForDraft ||
                      !reply.trim() ||
                      uploads.busy
                    }
                    pending={controller.pendingAction === 'send'}
                    className="max-md:h-11 max-md:min-w-0 max-md:flex-1"
                  >
                    {err
                      ? t('retrySend')
                      : translatesOnSend && controller.pendingAction === 'send'
                        ? t('translatingAndSending')
                        : suggestionId && !dirty
                          ? t('approveSend')
                          : foreignCustomer && !translateOnSend
                            ? t('sendInLanguage', { language: viewerLanguageName(locale) })
                            : t('sendReply')}
                  </Button>
                  {askDraftButton('max-md:order-last max-md:h-11 max-md:basis-full')}
                  <Button
                    variant="outline"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={controller.pending || streaming || askedForDraft}
                    aria-label={tAtt('attach')}
                    title={tAtt('attach')}
                    className="shrink-0 max-md:h-11"
                  >
                    <Paperclip aria-hidden className="size-4" />
                  </Button>
                  {composerActionsMenu}
                </div>
                {foreignCustomer ? (
                  <label className="flex shrink-0 cursor-pointer items-center gap-2 text-[13px] text-ink-soft md:order-last dark:text-foreground/80">
                    <input
                      type="checkbox"
                      className="size-3.5 shrink-0 accent-ink"
                      checked={translateOnSend}
                      onChange={(e) => setTranslateOnSend(e.target.checked)}
                      disabled={controller.pending}
                    />
                    {t('translateOnSend', { language: customerLanguageName ?? '' })}
                  </label>
                ) : null}
              </div>
            </div>
          ) : drafting || draftTranslating || draft ? (
            <div className="flex flex-col gap-2.5 px-5 py-4 max-md:min-h-0 max-md:flex-1 md:px-7">
              {drafting || draftTranslating ? (
                <AgentDraftSlab
                  busy
                  label={drafting ? t('draftingLabel') : t('translatingDraft')}
                  className="min-h-28 max-md:flex-1"
                >
                  <DraftSkeleton />
                </AgentDraftSlab>
              ) : (
                <AgentDraftSlab
                  label={t('draftLabel')}
                  aside={
                    <>
                      <span aria-hidden className="text-ink-mute">·</span>
                      <span className="shrink-0">{t('draftReadOnly')}</span>
                    </>
                  }
                  className="min-h-28 max-md:min-h-0 max-md:flex-1"
                >
                  <div
                    role="document"
                    aria-label={t('draftPreviewLabel')}
                    className="w-full cursor-default overflow-y-auto text-base leading-relaxed max-md:min-h-0 max-md:flex-1 md:max-h-80 md:text-sm"
                  >
                    <MessageMarkdown body={draft?.body ?? ''} />
                  </div>
                </AgentDraftSlab>
              )}
              <div className="flex shrink-0 flex-col flex-wrap items-stretch gap-2.5 md:flex-row md:items-center">
                {takeOverButton('max-md:h-11')}
                {claimGateCaption}
              </div>
            </div>
          ) : (
            <div className="flex flex-col flex-wrap items-stretch gap-2.5 px-5 py-4 md:flex-row md:items-center md:px-7">
              {takeOverButton('max-md:h-11')}
              {claimGateCaption}
            </div>
          )
        ) : (
          <div className="flex flex-col gap-2.5 px-5 py-4 max-md:min-h-0 max-md:flex-1 md:px-7">
            <textarea
              ref={noteBoxRef}
              value={noteDraft}
              onChange={(e) => setNoteDraft(e.target.value)}
              rows={4}
              placeholder={t('notePlaceholder')}
              className="w-full resize-none rounded-input border border-warning/30 bg-warning-tint px-3.5 py-3 text-base leading-relaxed outline-none focus-visible:border-warning focus-visible:ring-[3px] focus-visible:ring-warning/25 max-md:min-h-0 max-md:flex-1 md:text-sm"
            />
            <div className="flex flex-col items-stretch gap-2.5 md:flex-row md:items-center">
              <Button
                onClick={() => {
                  if (!noteDraft.trim() || controller.pending) return;
                  void controller.addNote(detail.id, noteDraft).then((ok) => {
                    if (ok) {
                      setNoteDraft('');
                      setExpanded(false);
                    }
                  });
                }}
                disabled={controller.pending || !noteDraft.trim()}
                pending={controller.pendingAction === 'note'}
                className="max-md:h-11"
              >
                {t('addNote')}
              </Button>
              <span className="min-w-0 truncate text-[13px] font-medium text-ink-mute">
                {t('noteHint')}
              </span>
            </div>
          </div>
        )}
        </div>
        </div>
      </footer>
    </section>
  );
}
