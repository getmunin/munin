import type {
  ConversationEnvelope,
  ConversationSummary,
  ListedAttachment,
  ListedMessage,
} from './api.ts';
import type { WidgetConfig } from './config.ts';
import { WIDGET_END_USER_BODY_MAX_CHARS } from './config.ts';
import { buildWidgetCss } from './styles.ts';
import { registerBundledFonts } from './fonts.ts';
import { INK, PAPER, PLANE, PLANE_DARK, clears, contrastFloor, readableOn, themeFill } from './color.ts';
import { format, pickLocale } from './strings/index.ts';
import type { Strings } from './strings/index.ts';
import { renderMarkdownInto } from './markdown.ts';
import { renderMessageComponents } from './product-list.ts';
import {
  ATTACHMENT_BYTES_MAX,
  ATTACHMENT_MIME_ALLOWLIST,
  ATTACHMENT_PER_MESSAGE_MAX,
  isAttachmentTooLarge,
  preflightRejectionFor,
} from './upload.ts';

export type ConnectionLabel = 'connected' | 'reconnecting' | 'closed' | 'idle' | 'connecting';

const RECONNECT_STATUS_GRACE_MS = 1500;
const NUDGE_MOBILE_SCROLL_HIDE_RATIO = 0.6;
const EMAIL_ERROR_ID = 'munin-email-error';
const BOTTOM_PIN_SLACK_PX = 40;
const ATTACHMENT_THUMB_MAX_PX = 180;
const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="file"]), textarea:not([disabled])';

export interface UploadedAttachment {
  id: string;
}

export interface UiHooks {
  onSend: (text: string, attachmentIds: string[]) => void | Promise<void>;
  onUploadAttachment?: (file: File) => Promise<UploadedAttachment>;
  onTypingIntent: (intent: 'typing' | 'stopped') => void;
  onOpen?: () => void;
  onClose?: () => void;
  onStartConversation?: () => void;
  onEnterNewChat?: () => void;
  onOpenConversation?: (summary: ConversationSummary) => void;
  onBackToWelcome?: () => void;
  onSetVisitorEmail?: (email: string) => void;
  onMessageRead?: (messageId: string) => void;
  onVoiceStart?: () => void;
  onVoiceEnd?: () => void;
  onVoiceMuteToggle?: (muted: boolean) => void;
  onNudgeSend?: (text: string) => void;
  onNudgeDismiss?: () => void;
}

export type VoiceUiState = 'idle' | 'connecting' | 'listening' | 'speaking' | 'ended' | 'error';

export type ChatKind = 'new' | 'existing';

export interface UiController {
  addMessages(messages: ListedMessage[]): void;
  setAgentTyping(isTyping: boolean): void;
  setConnectionState(state: ConnectionLabel): void;
  setSending(sending: boolean): void;
  showComposerError(text: string): void;
  setPastConversations(convs: ConversationSummary[]): void;
  setConversation(envelope: ConversationEnvelope | null): void;
  setLauncherUnread(count: number): void;
  showNudge(text: string): void;
  hideNudge(): void;
  isNudgeVisible(): boolean;
  showEmailCard(): void;
  setEmailSaved(email: string): void;
  setEmailFailed(): void;
  setHistoryFailed(failed: boolean): void;
  setView(view: 'welcome' | 'chat'): void;
  setChatKind(kind: ChatKind): void;
  resetChat(): void;
  setVoiceAvailable(available: boolean): void;
  setVoiceState(state: VoiceUiState): void;
  setVoiceMuted(muted: boolean): void;
  setVoiceCallWho(who: string): void;
  open(): void;
  close(): void;
  isOpen(): boolean;
  destroy(): void;
}

const TYPING_IDLE_MS = 800;
const ATTACHMENT_MB_MAX = Math.floor(ATTACHMENT_BYTES_MAX / (1024 * 1024));

interface PendingAttachment {
  key: string;
  previewUrl: string;
  name: string;
  id: string | null;
  state: 'uploading' | 'ready' | 'error';
  file: File;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const CREDIT_URL =
  'https://www.getmunin.com/?utm_source=widget&utm_medium=referral&utm_campaign=powered_by';

const ARROW_RIGHT = 'M5 12h14M13 6l6 6-6 6';
const ARROW_UP_RIGHT = 'M7 17 17 7M9 7h8v8';
const ARROW_DOWN_LEFT = 'M17 7 7 17M7 9v8h8';
const CHEVRON_RIGHT = 'M9 6l6 6-6 6';

function strokeIconSvg(path: string): string {
  return `<svg viewBox="0 0 24 24" aria-hidden="true" stroke-linecap="round" stroke-linejoin="round"><path d="${path}" /></svg>`;
}

function creditLinkHtml(strings: Strings): string {
  return `<a href="${escapeAttr(CREDIT_URL)}" target="_blank" rel="nofollow noopener">${escapeHtml(strings.poweredBy)} <strong>Munin</strong></a>`;
}

export function mount(config: WidgetConfig, strings: Strings, hooks: UiHooks): UiController {
  const locale = pickLocale(config.locale).locale;
  if (config.fonts === 'bundled') registerBundledFonts();
  const host = document.createElement('div');
  host.style.all = 'initial';
  if (config.fonts === 'inherit') host.style.fontFamily = 'inherit';
  host.setAttribute('data-munin-widget', '');
  host.setAttribute('data-scheme', config.colorScheme);
  host.setAttribute('lang', locale);
  document.body.appendChild(host);
  const shadow = host.attachShadow({ mode: 'open' });

  const styleEl = document.createElement('style');
  styleEl.textContent = buildWidgetCss(config.fonts);
  shadow.appendChild(styleEl);

  const root = document.createElement('div');
  root.className = 'root';
  root.setAttribute('data-position', config.position);
  root.setAttribute('data-size', config.size);
  root.setAttribute('data-corners', config.corners);
  root.style.setProperty('--munin-theme', config.themeColor);
  const fill = themeFill(config.themeColor);
  root.style.setProperty('--munin-theme-fill', fill);
  root.style.setProperty('--munin-theme-fg', readableOn(fill));
  host.style.setProperty('--munin-theme-edge-light', contrastFloor(config.themeColor, PLANE));
  host.style.setProperty('--munin-theme-edge-dark', contrastFloor(config.themeColor, PLANE_DARK));
  host.style.setProperty('--munin-fill-ring-light', clears(fill, PAPER) ? 'transparent' : contrastFloor(fill, PAPER));
  host.style.setProperty('--munin-fill-ring-dark', clears(fill, INK) ? 'transparent' : contrastFloor(fill, INK));
  if (config.launcherColor) {
    const launcherFg = config.launcherIconColor ?? readableOn(config.launcherColor);
    root.style.setProperty('--munin-launcher', config.launcherColor);
    root.style.setProperty('--munin-launcher-fg', launcherFg);
    root.style.setProperty('--munin-badge', launcherFg);
    root.style.setProperty('--munin-badge-fg', contrastFloor(config.launcherColor, launcherFg, 4.5));
  } else {
    if (config.launcherIconColor) root.style.setProperty('--munin-launcher-fg', config.launcherIconColor);
    if (!clears(fill, INK)) {
      root.style.setProperty('--munin-badge', PAPER);
      root.style.setProperty('--munin-badge-fg', INK);
    }
  }
  if (config.nudgeColor) {
    root.style.setProperty('--munin-nudge-bg', config.nudgeColor);
    root.style.setProperty('--munin-nudge-fg', readableOn(config.nudgeColor));
  }
  if (config.headerColor) {
    root.style.setProperty('--munin-header', config.headerColor);
    root.style.setProperty('--munin-header-fg', readableOn(config.headerColor));
  }
  shadow.appendChild(root);

  const { btn: launcher, badge: launcherBadge } = renderLauncher(strings);
  const panel = renderPanel(config, strings);
  const nudge = renderNudge(config, strings);
  root.append(nudge.el, launcher, panel.el);
  panel.el.hidden = true;

  let view: 'welcome' | 'chat' = 'welcome';
  let panelOpen = false;
  let pastConvs: ConversationSummary[] = [];
  let conversationEnvelope: ConversationEnvelope | null = null;
  let chatKind: ChatKind = 'new';
  let emailCardEl: HTMLDivElement | null = null;
  let emailSaved: { email: string } | null = null;

  const seenIds = new Set<string>();
  const readReported = new Set<string>();
  const readObserver: IntersectionObserver | null =
    typeof IntersectionObserver !== 'undefined'
      ? new IntersectionObserver(
          (entries) => {
            for (const entry of entries) {
              if (!entry.isIntersecting) continue;
              const id = (entry.target as HTMLElement).getAttribute('data-message-id');
              if (!id || readReported.has(id)) continue;
              readReported.add(id);
              readObserver?.unobserve(entry.target);
              hooks.onMessageRead?.(id);
            }
          },
          { root: panel.messagesEl, threshold: 0.5 },
        )
      : null;

  launcher.addEventListener('click', () => open());
  nudge.messageEl.addEventListener('click', () => open());
  nudge.closeBtn.addEventListener('click', () => {
    hideNudge();
    hooks.onNudgeDismiss?.();
  });
  nudge.form.addEventListener('submit', (e) => {
    e.preventDefault();
    const text = nudge.input.value.trim();
    if (text.length === 0) return;
    nudge.input.value = '';
    hideNudge();
    hooks.onNudgeSend?.(text);
  });
  panel.closeBtn.addEventListener('click', () => close());
  panel.backBtn.addEventListener('click', () => {
    hooks.onBackToWelcome?.();
    setView('welcome');
  });
  panel.startBtn.addEventListener('click', () => {
    hooks.onStartConversation?.();
  });
  panel.voiceTrigger.addEventListener('click', () => {
    hooks.onVoiceStart?.();
  });
  panel.voiceCallMin.addEventListener('click', () => {
    setCallOverlayOpen(false);
  });
  panel.voiceBanner.addEventListener('click', () => {
    setCallOverlayOpen(true);
  });
  panel.voiceMuteBtn.addEventListener('click', () => {
    const next = !voiceMuted;
    voiceMuted = next;
    applyMuteUi();
    hooks.onVoiceMuteToggle?.(next);
  });
  panel.voiceCallEndBtn.addEventListener('click', () => {
    hooks.onVoiceEnd?.();
  });

  let voiceAvailable = false;
  let voiceState: VoiceUiState = 'idle';
  let voiceCallOpen = false;
  let voiceMuted = false;
  let voiceCallWho = strings.defaultAuthorName;
  let voiceCallStartMs: number | null = null;
  let voiceTimerId: ReturnType<typeof setInterval> | null = null;

  function isVoiceActive(state: VoiceUiState): boolean {
    return state === 'connecting' || state === 'listening' || state === 'speaking';
  }

  function formatCallTime(ms: number): string {
    const total = Math.max(0, Math.floor((Date.now() - ms) / 1000));
    const mm = String(Math.floor(total / 60)).padStart(2, '0');
    const ss = String(total % 60).padStart(2, '0');
    return `${mm}:${ss}`;
  }

  function tickCallTimers(): void {
    if (voiceCallStartMs === null) return;
    const text = formatCallTime(voiceCallStartMs);
    panel.voiceCallTimer.textContent = text;
    panel.voiceBannerTimer.textContent = text;
  }

  function startCallTimer(): void {
    if (voiceTimerId !== null) return;
    if (voiceCallStartMs === null) voiceCallStartMs = Date.now();
    tickCallTimers();
    voiceTimerId = setInterval(tickCallTimers, 1000);
  }

  function stopCallTimer(): void {
    if (voiceTimerId !== null) {
      clearInterval(voiceTimerId);
      voiceTimerId = null;
    }
  }

  function voiceHasFocus(): boolean {
    const active = shadow.activeElement;
    return active !== null && (active === panel.voiceBanner || panel.voiceCall.contains(active));
  }

  function setCallOverlayOpen(open: boolean): void {
    const hadFocus = voiceHasFocus();
    voiceCallOpen = open && isVoiceActive(voiceState);
    panel.voiceCall.hidden = !voiceCallOpen;
    panel.voiceBanner.hidden = !isVoiceActive(voiceState) || voiceCallOpen;
    if (!hadFocus) return;
    if (voiceCallOpen) panel.voiceCallMin.focus();
    else if (!panel.voiceBanner.hidden) panel.voiceBanner.focus();
  }

  function applyMuteUi(): void {
    panel.voiceMuteBtn.classList.toggle('on', voiceMuted);
    panel.voiceMuteLabel.textContent = voiceMuted ? strings.voiceMuted : strings.voiceMute;
    panel.voiceMuteIcon.innerHTML = micIconSvg(voiceMuted);
    panel.voiceBanner.setAttribute('data-muted', voiceMuted ? 'true' : 'false');
    panel.voiceBannerMutedTag.hidden = !voiceMuted;
  }

  function applyCallWho(): void {
    panel.voiceCallName.textContent = voiceCallWho;
    const initials = voiceCallWho === strings.defaultAuthorName ? '' : initialsOf(voiceCallWho, locale);
    if (initials) panel.voiceCallAvatar.textContent = initials;
    else panel.voiceCallAvatar.innerHTML = ravenAvatarSvg();
    panel.voiceCallAvatar.classList.toggle('initials', initials !== '');
    panel.voiceBannerLabel.textContent = strings.voiceOnCallWithTemplate.replace('{who}', voiceCallWho);
  }

  function setVoiceCallWho(who: string): void {
    voiceCallWho = who && who.length > 0 ? who : strings.defaultAuthorName;
    applyCallWho();
  }

  function setVoiceAvailable(available: boolean): void {
    voiceAvailable = available;
    if (!isVoiceActive(voiceState)) {
      panel.voiceTrigger.hidden = !available;
    }
  }

  function setVoiceState(state: VoiceUiState): void {
    const wasActive = isVoiceActive(voiceState);
    const wasError = voiceState === 'error';
    const startedFromTrigger = shadow.activeElement === panel.voiceTrigger;
    const endedWithFocus = voiceHasFocus();
    voiceState = state;
    const active = isVoiceActive(state);

    panel.voiceCall.setAttribute('data-state', state);
    panel.voiceBanner.setAttribute('data-state', state);
    panel.voiceCallHint.hidden = state !== 'connecting';

    if (active && !wasActive) {
      voiceMuted = false;
      voiceCallOpen = true;
      voiceCallStartMs = null;
      applyMuteUi();
      applyCallWho();
    }

    if (state === 'listening' || state === 'speaking') {
      panel.voiceCallAvatar.classList.remove('pulsing');
      panel.voiceCallDot.classList.add('blink');
      panel.voiceCallStatusLabel.textContent = strings.voiceLive;
      panel.voiceCallTimerSep.hidden = false;
      panel.voiceCallTimer.hidden = false;
      startCallTimer();
    } else if (state === 'connecting') {
      panel.voiceCallAvatar.classList.add('pulsing');
      panel.voiceCallDot.classList.add('blink');
      panel.voiceCallStatusLabel.textContent = strings.voiceConnecting;
      panel.voiceCallTimerSep.hidden = true;
      panel.voiceCallTimer.hidden = true;
    } else {
      panel.voiceCallAvatar.classList.remove('pulsing');
      panel.voiceCallDot.classList.remove('blink');
      stopCallTimer();
      if (state === 'error' && !wasError) {
        showComposerNote(strings.voiceFailed);
      }
    }

    if (active) {
      panel.voiceTrigger.hidden = true;
      panel.voiceCall.hidden = !voiceCallOpen;
      panel.voiceBanner.hidden = voiceCallOpen;
    } else {
      voiceCallOpen = false;
      voiceCallStartMs = null;
      panel.voiceCall.hidden = true;
      panel.voiceBanner.hidden = true;
      panel.voiceTrigger.hidden = !voiceAvailable;
    }

    if (active && !wasActive && startedFromTrigger) panel.voiceCallMin.focus();
    if (!active && wasActive && endedWithFocus) {
      (voiceAvailable ? panel.voiceTrigger : panel.textarea).focus();
    }
  }

  function setVoiceMuted(muted: boolean): void {
    voiceMuted = muted;
    applyMuteUi();
  }

  const fullscreenMql =
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(max-width: 600px)')
      : null;
  let scrollLock: { scrollY: number; body: string | null; html: string | null } | null = null;

  function lockBodyScroll(): void {
    if (scrollLock || !fullscreenMql?.matches || typeof document === 'undefined') return;
    const body = document.body;
    const html = document.documentElement;
    const scrollY = window.scrollY || window.pageYOffset || 0;
    scrollLock = { scrollY, body: body.getAttribute('style'), html: html.getAttribute('style') };
    body.style.position = 'fixed';
    body.style.top = `-${scrollY}px`;
    body.style.left = '0';
    body.style.right = '0';
    body.style.width = '100%';
    body.style.overflow = 'hidden';
    html.style.overflow = 'hidden';
  }

  function unlockBodyScroll(): void {
    if (!scrollLock || typeof document === 'undefined') return;
    const { scrollY, body: bodyStyle, html: htmlStyle } = scrollLock;
    scrollLock = null;
    restoreStyle(document.body, bodyStyle);
    restoreStyle(document.documentElement, htmlStyle);
    window.scrollTo(0, scrollY);
  }

  function hasAnyConversation(): boolean {
    return pastConvs.length > 0 || seenIds.size > 0 || conversationEnvelope !== null;
  }

  function open(): void {
    hideNudge();
    if (view === 'welcome' && !hasAnyConversation()) {
      setChatKind('new');
      setView('chat');
      hooks.onEnterNewChat?.();
    }
    panelOpen = true;
    panel.el.hidden = false;
    lockBodyScroll();
    requestAnimationFrame(() => panel.el.classList.add('open'));
    launcher.hidden = true;
    if (fullscreenMql?.matches) panel.el.setAttribute('aria-modal', 'true');
    else panel.el.removeAttribute('aria-modal');
    if (view === 'chat') {
      panel.textarea.focus();
    } else {
      panel.startBtn.focus();
    }
    hooks.onOpen?.();
  }

  function close(): void {
    const hadFocus = shadow.activeElement !== null;
    closeLightbox();
    panelOpen = false;
    panel.el.classList.remove('open');
    unlockBodyScroll();
    launcher.hidden = false;
    if (hadFocus) launcher.focus({ preventScroll: true });
    setAgentTyping(false);
    setTimeout(() => {
      if (!panel.el.classList.contains('open')) panel.el.hidden = true;
    }, 220);
    hooks.onClose?.();
  }

  function isOpen(): boolean {
    return panelOpen;
  }

  let pinnedToBottom = true;
  let lastScrollTop = 0;

  function scrollToBottom(): void {
    pinnedToBottom = true;
    panel.messagesEl.scrollTop = panel.messagesEl.scrollHeight;
  }

  function keepPinned(): void {
    if (pinnedToBottom) scrollToBottom();
  }

  panel.messagesEl.addEventListener(
    'scroll',
    () => {
      const el = panel.messagesEl;
      const gap = el.scrollHeight - el.scrollTop - el.clientHeight;
      if (gap <= BOTTOM_PIN_SLACK_PX) pinnedToBottom = true;
      else if (el.scrollTop < lastScrollTop) pinnedToBottom = false;
      lastScrollTop = el.scrollTop;
    },
    { passive: true },
  );
  panel.messagesEl.addEventListener('load', keepPinned, true);
  if ('fonts' in document) document.fonts.addEventListener('loadingdone', keepPinned);

  function setView(next: 'welcome' | 'chat'): void {
    const hadFocus = panelOpen && shadow.activeElement !== null;
    view = next;
    panel.welcomeEl.hidden = next !== 'welcome';
    panel.chatEl.hidden = next !== 'chat';
    if (next === 'chat') {
      panel.textarea.focus();
      scrollToBottom();
    } else if (hadFocus) {
      panel.startBtn.focus();
    }
  }

  function focusablesIn(container: HTMLElement): HTMLElement[] {
    return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
      (el) => el.closest('[hidden]') === null,
    );
  }

  function trapTab(e: KeyboardEvent, container: HTMLElement): void {
    const items = focusablesIn(container);
    const first = items[0];
    const last = items[items.length - 1];
    if (!first || !last) return;
    const active = shadow.activeElement;
    const inside = active instanceof HTMLElement && items.includes(active);
    if (e.shiftKey && (!inside || active === first)) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && (!inside || active === last)) {
      e.preventDefault();
      first.focus();
    }
  }

  function topLayer(): 'lightbox' | 'voice' | 'panel' | 'nudge' | null {
    if (!panelOpen) return nudgeVisible ? 'nudge' : null;
    if (!panel.lightboxEl.hidden) return 'lightbox';
    if (voiceCallOpen && view === 'chat') return 'voice';
    return 'panel';
  }

  root.addEventListener('keydown', (e) => {
    if (e.defaultPrevented || e.isComposing) return;
    const layer = topLayer();
    if (e.key === 'Tab') {
      if (layer === 'lightbox') trapTab(e, panel.lightboxEl);
      else if (layer === 'voice') trapTab(e, panel.voiceCall);
      else if (layer === 'panel' && fullscreenMql?.matches) trapTab(e, panel.el);
      return;
    }
    if (e.key !== 'Escape' || layer === null) return;
    e.preventDefault();
    e.stopPropagation();
    if (layer === 'lightbox') {
      closeLightbox();
    } else if (layer === 'voice') {
      setCallOverlayOpen(false);
    } else if (layer === 'panel') {
      close();
    } else {
      hideNudge();
      launcher.focus({ preventScroll: true });
      hooks.onNudgeDismiss?.();
    }
  });

  function insertByTime(el: HTMLElement, at: string): void {
    const ts = Date.parse(at);
    if (Number.isNaN(ts)) {
      panel.messagesEl.appendChild(el);
      return;
    }
    const rendered = panel.messagesEl.querySelectorAll('[data-at]');
    let before: Element | null = null;
    for (let i = rendered.length - 1; i >= 0; i -= 1) {
      const candidate = rendered[i]!;
      const candidateTs = Date.parse(candidate.getAttribute('data-at') ?? '');
      if (Number.isNaN(candidateTs) || candidateTs <= ts) break;
      before = candidate;
    }
    panel.messagesEl.insertBefore(el, before);
  }

  function addMessages(messages: ListedMessage[]): void {
    let appended = false;
    for (const m of messages) {
      if (seenIds.has(m.id)) continue;
      seenIds.add(m.id);
      const el = renderMessage(m, strings, locale);
      insertByTime(el, m.at);
      if (readObserver && m.role !== 'end_user' && m.role !== 'system') {
        readObserver.observe(el);
      }
      appended = true;
    }
    if (panel.typingEl.parentNode === panel.messagesEl) {
      panel.messagesEl.appendChild(panel.typingEl);
    }
    if (appended) scrollToBottom();
  }

  function setPastConversations(convs: ConversationSummary[]): void {
    pastConvs = convs;
    renderPastList(panel.pastListEl, panel.emptyEl, panel.sectionHeadEl, pastConvs, (c) => {
      hooks.onOpenConversation?.(c);
    }, config.showHistory, strings);
  }

  function setConversation(envelope: ConversationEnvelope | null): void {
    conversationEnvelope = envelope;
    paintChatHead();
  }

  let connectionStatus: string | null = null;
  let historyFailed = false;

  function paintChatHead(): void {
    const env = conversationEnvelope;
    const handedOver = !!env?.handedOver;
    const offline = connectionStatus !== null;
    const showTeammate = handedOver && !offline;
    const lead = document.createElement('span');
    lead.className = 'chat-sub-lead';
    lead.textContent = offline
      ? strings.statusOffline
      : handedOver
        ? (env?.assigneeName ?? strings.defaultTeammateName)
        : strings.onlineNow;
    panel.chatSubLabel.replaceChildren(lead);
    if (showTeammate) {
      const rest = document.createElement('span');
      rest.className = 'chat-sub-rest';
      rest.textContent = ` · ${strings.typicallyReplies}`;
      panel.chatSubLabel.appendChild(rest);
    }
    panel.chatSubLabel.parentElement?.classList.toggle('offline', offline);
    const defaultTitle = chatKind === 'new' ? strings.newConversation : strings.conversation;
    panel.chatTitle.textContent = env?.subject ?? defaultTitle;
  }

  function paintTyping(isTyping: boolean): void {
    panel.typingEl.hidden = !isTyping;
    panel.typingStatusEl.textContent = isTyping ? strings.agentTypingAriaLabel : '';
  }

  let agentTypingTimer: ReturnType<typeof setTimeout> | null = null;
  function setAgentTyping(isTyping: boolean): void {
    if (agentTypingTimer) {
      clearTimeout(agentTypingTimer);
      agentTypingTimer = null;
    }
    paintTyping(isTyping);
    if (isTyping) {
      agentTypingTimer = setTimeout(() => {
        paintTyping(false);
        agentTypingTimer = null;
      }, 5000);
      scrollToBottom();
    }
  }

  let connectionDisabled = false;
  let sendingNow = false;
  let pendingAttachments: PendingAttachment[] = [];
  let attachCounter = 0;
  let composerEpoch = 0;

  let reconnectGraceTimer: ReturnType<typeof setTimeout> | null = null;

  function paintStatus(): void {
    const text = connectionStatus ?? (historyFailed ? strings.historyLoadFailed : null);
    panel.statusEl.hidden = text === null;
    panel.statusEl.textContent = text ?? '';
    paintChatHead();
  }

  function setHistoryFailed(failed: boolean): void {
    historyFailed = failed;
    paintStatus();
  }

  function showReconnectingStatus(): void {
    connectionStatus = strings.statusReconnecting;
    paintStatus();
    connectionDisabled = true;
    refreshComposerState();
  }

  function setConnectionState(state: ConnectionLabel): void {
    if (state === 'connecting') {
      return;
    }
    if (state === 'connected' || state === 'idle') {
      if (reconnectGraceTimer) {
        clearTimeout(reconnectGraceTimer);
        reconnectGraceTimer = null;
      }
      connectionStatus = null;
      paintStatus();
      connectionDisabled = false;
    } else if (state === 'reconnecting') {
      if (connectionStatus !== null || reconnectGraceTimer) return;
      reconnectGraceTimer = setTimeout(() => {
        reconnectGraceTimer = null;
        showReconnectingStatus();
      }, RECONNECT_STATUS_GRACE_MS);
      return;
    } else if (state === 'closed') {
      if (reconnectGraceTimer) {
        clearTimeout(reconnectGraceTimer);
        reconnectGraceTimer = null;
      }
      connectionStatus = strings.statusDisconnected;
      paintStatus();
      connectionDisabled = true;
    }
    refreshComposerState();
  }

  function setSending(sending: boolean): void {
    const wasSending = sendingNow;
    sendingNow = sending;
    refreshComposerState();
    if (wasSending && !sending && !connectionDisabled && view === 'chat') {
      panel.textarea.focus();
    }
  }

  function canSend(): boolean {
    const v = panel.textarea.value.trim();
    if (v.length > WIDGET_END_USER_BODY_MAX_CHARS) return false;
    if (pendingAttachments.some((a) => a.state === 'uploading')) return false;
    return v.length > 0 || readyAttachmentIds().length > 0;
  }

  function refreshComposerState(): void {
    const composerLocked = connectionDisabled || sendingNow;
    panel.textarea.disabled = composerLocked;
    panel.attachBtn.disabled =
      composerLocked || !hooks.onUploadAttachment || pendingAttachments.length >= ATTACHMENT_PER_MESSAGE_MAX;
    const enabled = canSend() && !composerLocked;
    panel.sendBtn.disabled = !enabled;
    panel.sendBtn.classList.toggle('active', enabled);
  }
  panel.attachBtn.hidden = !hooks.onUploadAttachment;
  refreshComposerState();

  function readyAttachmentIds(): string[] {
    return pendingAttachments
      .filter((a): a is PendingAttachment & { id: string } => a.state === 'ready' && !!a.id)
      .map((a) => a.id);
  }

  let composerNotice: string | null = null;

  function renderComposerNote(): void {
    const text =
      composerNotice ?? (pendingAttachments.some((a) => a.state === 'error') ? strings.attachFailed : null);
    panel.composerNoteEl.hidden = text === null;
    panel.composerNoteTextEl.textContent = text ?? '';
  }

  function showComposerNote(text: string): void {
    composerNotice = text;
    renderComposerNote();
  }

  function dismissComposerNotice(): void {
    if (composerNotice === null) return;
    composerNotice = null;
    renderComposerNote();
  }

  function renderAttachmentTray(): void {
    panel.attachTrayEl.innerHTML = '';
    panel.attachTrayEl.hidden = pendingAttachments.length === 0;
    for (const item of pendingAttachments) {
      const chip = document.createElement('div');
      chip.className = `att-chip att-chip-${item.state}`;
      const img = document.createElement('img');
      img.className = 'att-chip-shot';
      img.src = item.previewUrl;
      img.alt = item.name;
      chip.appendChild(img);
      if (item.state === 'uploading') {
        const badge = document.createElement('span');
        badge.className = 'att-chip-badge';
        badge.textContent = '…';
        badge.title = strings.attachUploading;
        chip.appendChild(badge);
      } else if (item.state === 'error') {
        const retry = document.createElement('button');
        retry.type = 'button';
        retry.className = 'att-chip-badge att-chip-retry';
        retry.title = strings.attachRetryAriaLabel;
        retry.setAttribute('aria-label', strings.attachRetryAriaLabel);
        retry.innerHTML =
          '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 12a9 9 0 1 1-2.64-6.36L21 8" /><path d="M21 3v5h-5" /></svg>';
        retry.addEventListener('click', () => retryAttachment(item.key));
        chip.appendChild(retry);
      }
      const drop = document.createElement('button');
      drop.type = 'button';
      drop.className = 'att-chip-drop';
      drop.setAttribute('aria-label', strings.attachRemoveAriaLabel);
      drop.innerHTML =
        '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6 6 18" /><path d="m6 6 12 12" /></svg>';
      drop.addEventListener('click', () => removeAttachment(item.key));
      chip.appendChild(drop);
      panel.attachTrayEl.appendChild(chip);
    }
    renderComposerNote();
  }

  function removeAttachment(key: string): void {
    const item = pendingAttachments.find((a) => a.key === key);
    if (!item) return;
    pendingAttachments = pendingAttachments.filter((a) => a.key !== key);
    composerNotice = null;
    revokePreview(item);
    renderAttachmentTray();
    refreshComposerState();
  }

  function retryAttachment(key: string): void {
    const item = pendingAttachments.find((a) => a.key === key);
    if (!item || item.state !== 'error') return;
    startUpload(item);
  }

  function clearAttachments(): void {
    for (const item of pendingAttachments) revokePreview(item);
    pendingAttachments = [];
    renderAttachmentTray();
  }

  function revokePreview(item: PendingAttachment): void {
    if (item.previewUrl.startsWith('blob:')) URL.revokeObjectURL(item.previewUrl);
  }

  function acceptFiles(files: readonly File[]): void {
    if (!hooks.onUploadAttachment) return;
    dismissComposerNotice();
    for (const file of files) {
      if (pendingAttachments.length >= ATTACHMENT_PER_MESSAGE_MAX) {
        showComposerNote(format(strings.attachTooMany, locale, { n: ATTACHMENT_PER_MESSAGE_MAX }));
        break;
      }
      const rejection = preflightRejectionFor(file);
      if (rejection === 'mime') {
        showComposerNote(strings.attachTypeRejected);
        continue;
      }
      if (rejection === 'too_large') {
        showComposerNote(format(strings.attachTooLarge, locale, { n: ATTACHMENT_MB_MAX }));
        continue;
      }
      attachCounter += 1;
      const item: PendingAttachment = {
        key: `att-${attachCounter}`,
        previewUrl: URL.createObjectURL(file),
        name: file.name || 'image',
        id: null,
        state: 'uploading',
        file,
      };
      pendingAttachments = [...pendingAttachments, item];
      startUpload(item);
    }
  }

  function startUpload(item: PendingAttachment): void {
    const upload = hooks.onUploadAttachment;
    if (!upload) return;
    item.state = 'uploading';
    renderAttachmentTray();
    refreshComposerState();
    void upload(item.file).then(
      (res) => {
        if (!pendingAttachments.includes(item)) return;
        item.id = res.id;
        item.state = 'ready';
        renderAttachmentTray();
        refreshComposerState();
      },
      (err: unknown) => {
        if (!pendingAttachments.includes(item)) return;
        if (isAttachmentTooLarge(err)) {
          removeAttachment(item.key);
          showComposerNote(format(strings.attachTooLarge, locale, { n: ATTACHMENT_MB_MAX }));
          return;
        }
        item.state = 'error';
        renderAttachmentTray();
        refreshComposerState();
      },
    );
  }

  function filesFrom(list: FileList | null | undefined): File[] {
    return list ? Array.from(list) : [];
  }

  let lightboxOpener: HTMLElement | null = null;

  function openLightbox(src: string, alt: string, opener: HTMLElement): void {
    const safe = safeImageUrl(src);
    if (!safe) return;
    lightboxOpener = opener;
    panel.lightboxImg.src = safe;
    panel.lightboxImg.alt = alt;
    if (alt) panel.lightboxEl.setAttribute('aria-label', alt);
    else panel.lightboxEl.removeAttribute('aria-label');
    panel.lightboxEl.hidden = false;
    panel.lightboxCloseBtn.focus();
  }

  function closeLightbox(): void {
    if (panel.lightboxEl.hidden) return;
    panel.lightboxEl.hidden = true;
    panel.lightboxImg.removeAttribute('src');
    panel.lightboxImg.alt = '';
    const opener = lightboxOpener;
    lightboxOpener = null;
    if (opener?.isConnected) opener.focus();
  }

  panel.attachBtn.addEventListener('click', () => {
    panel.attachInput.click();
  });
  panel.attachInput.addEventListener('change', () => {
    acceptFiles(filesFrom(panel.attachInput.files));
    panel.attachInput.value = '';
  });
  panel.textarea.addEventListener('paste', (e) => {
    if (!hooks.onUploadAttachment) return;
    const files = filesFrom(e.clipboardData?.files);
    if (files.length === 0) return;
    e.preventDefault();
    acceptFiles(files);
  });
  panel.chatEl.addEventListener('dragover', (e) => {
    if (!hooks.onUploadAttachment) return;
    if (!Array.from(e.dataTransfer?.types ?? []).includes('Files')) return;
    e.preventDefault();
    panel.dropHintEl.hidden = false;
  });
  panel.chatEl.addEventListener('dragleave', (e) => {
    const next = e.relatedTarget;
    if (next instanceof Node && panel.chatEl.contains(next)) return;
    panel.dropHintEl.hidden = true;
  });
  panel.chatEl.addEventListener('drop', (e) => {
    if (!hooks.onUploadAttachment) return;
    e.preventDefault();
    panel.dropHintEl.hidden = true;
    acceptFiles(filesFrom(e.dataTransfer?.files));
  });
  panel.messagesEl.addEventListener('click', (e) => {
    const target = (e.target as HTMLElement | null)?.closest('[data-lightbox]');
    if (!(target instanceof HTMLElement)) return;
    const attachment = lightboxTargetFor(target);
    if (!attachment) return;
    openLightbox(attachment.url, attachment.alt, target);
  });
  panel.lightboxCloseBtn.addEventListener('click', () => closeLightbox());
  panel.lightboxEl.addEventListener('click', (e) => {
    if (e.target === panel.lightboxEl) closeLightbox();
  });

  function resetChat(): void {
    seenIds.clear();
    readReported.clear();
    readObserver?.disconnect();
    panel.messagesEl.innerHTML = '';
    panel.messagesEl.appendChild(panel.typingEl);
    paintTyping(false);
    emailCardEl = null;
    emailSaved = null;
    conversationEnvelope = null;
    composerNotice = null;
    composerEpoch += 1;
    clearAttachments();
    closeLightbox();
    refreshComposerState();
    paintChatHead();
  }

  function setChatKind(kind: ChatKind): void {
    chatKind = kind;
    paintChatHead();
  }

  function showEmailCard(): void {
    if (emailCardEl || emailSaved) return;
    emailCardEl = renderEmailCard(strings, {
      onSubmit: (email) => {
        if (!EMAIL_RE.test(email)) return;
        emailCardEl?.querySelector('.card-error')?.remove();
        const input = emailCardEl?.querySelector('input');
        input?.removeAttribute('aria-invalid');
        input?.removeAttribute('aria-describedby');
        hooks.onSetVisitorEmail?.(email);
      },
      onDismiss: () => {
        emailCardEl?.remove();
        emailCardEl = null;
      },
    });
    panel.messagesEl.appendChild(emailCardEl);
    if (panel.typingEl.parentNode === panel.messagesEl) {
      panel.messagesEl.appendChild(panel.typingEl);
    }
    scrollToBottom();
  }

  function setEmailSaved(email: string): void {
    emailSaved = { email };
    if (!emailCardEl) return;
    const replacement = renderEmailCardDone(strings, email);
    emailCardEl.replaceWith(replacement);
    emailCardEl = replacement;
  }

  function setEmailFailed(): void {
    if (!emailCardEl || emailSaved) return;
    let errorEl = emailCardEl.querySelector<HTMLElement>('.card-error');
    if (!errorEl) {
      errorEl = document.createElement('div');
      errorEl.className = 'card-error';
      errorEl.id = EMAIL_ERROR_ID;
      errorEl.setAttribute('role', 'alert');
      emailCardEl.querySelector('.card-form')?.after(errorEl);
    }
    errorEl.textContent = strings.emailSaveFailed;
    const input = emailCardEl.querySelector('input');
    input?.setAttribute('aria-invalid', 'true');
    input?.setAttribute('aria-describedby', EMAIL_ERROR_ID);
  }

  let typingIdleTimer: ReturnType<typeof setTimeout> | null = null;
  function bumpTypingIntent(): void {
    hooks.onTypingIntent('typing');
    if (typingIdleTimer) clearTimeout(typingIdleTimer);
    typingIdleTimer = setTimeout(() => {
      hooks.onTypingIntent('stopped');
      typingIdleTimer = null;
    }, TYPING_IDLE_MS);
  }

  panel.textarea.addEventListener('input', () => {
    dismissComposerNotice();
    refreshComposerState();
    autoGrow(panel.textarea);
    if (panel.textarea.value.trim().length > 0) bumpTypingIntent();
  });
  panel.textarea.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      doSend();
    }
  });
  panel.form.addEventListener('submit', (e) => {
    e.preventDefault();
    doSend();
  });

  function doSend(): void {
    const text = panel.textarea.value.trim();
    if (!canSend()) return;
    const attachmentIds = readyAttachmentIds();
    const sentAttachments = pendingAttachments.filter((a) => a.state === 'ready');
    const epoch = composerEpoch;
    panel.textarea.value = '';
    composerNotice = null;
    pendingAttachments = pendingAttachments.filter((a) => a.state !== 'ready');
    clearAttachments();
    autoGrow(panel.textarea);
    refreshComposerState();
    if (typingIdleTimer) {
      clearTimeout(typingIdleTimer);
      typingIdleTimer = null;
    }
    hooks.onTypingIntent('stopped');
    void Promise.resolve(hooks.onSend(text, attachmentIds)).then(
      () => discardPreviews(sentAttachments),
      () => restoreDraft(epoch, text, sentAttachments),
    );
  }

  function discardPreviews(items: PendingAttachment[]): void {
    for (const item of items) revokePreview(item);
  }

  function restoreDraft(epoch: number, text: string, items: PendingAttachment[]): void {
    if (epoch !== composerEpoch) {
      discardPreviews(items);
      return;
    }
    if (panel.textarea.value.trim() === '') {
      panel.textarea.value = text;
      autoGrow(panel.textarea);
    }
    const room = Math.max(0, ATTACHMENT_PER_MESSAGE_MAX - pendingAttachments.length);
    discardPreviews(items.slice(room));
    pendingAttachments = [...items.slice(0, room), ...pendingAttachments];
    renderAttachmentTray();
    showComposerNote(strings.sendFailed);
    refreshComposerState();
  }

  function destroy(): void {
    if (agentTypingTimer) clearTimeout(agentTypingTimer);
    if (typingIdleTimer) clearTimeout(typingIdleTimer);
    clearAttachments();
    stopCallTimer();
    unlockBodyScroll();
    readObserver?.disconnect();
    if ('fonts' in document) document.fonts.removeEventListener('loadingdone', keepPinned);
    host.remove();
  }

  panel.welcomeEyebrowEl.hidden = config.eyebrow === null;
  panel.welcomeEyebrowEl.textContent = config.eyebrow ?? '';
  panel.welcomeH1.innerHTML = renderGreeting(config.greeting ?? strings.defaultGreeting);
  setPastConversations([]);
  paintChatHead();

  let unreadCount = 0;
  let nudgeVisible = false;

  function paintLauncherBadge(): void {
    const count = unreadCount > 0 ? unreadCount : nudgeVisible ? 1 : 0;
    if (count <= 0) {
      launcherBadge.hidden = true;
      launcherBadge.textContent = '';
      launcher.setAttribute('aria-label', strings.launcherAriaLabel);
      return;
    }
    launcherBadge.hidden = false;
    launcherBadge.textContent = count > 9 ? '9+' : String(count);
    launcher.setAttribute(
      'aria-label',
      strings.launcherUnreadAriaLabel.replace('{n}', String(count)),
    );
  }

  function setLauncherUnread(count: number): void {
    unreadCount = count;
    paintLauncherBadge();
  }

  let nudgeScrollStart = 0;

  function onNudgeScroll(): void {
    if (Math.abs(window.scrollY - nudgeScrollStart) > window.innerHeight * NUDGE_MOBILE_SCROLL_HIDE_RATIO) {
      hideNudge();
    }
  }

  function showNudge(text: string): void {
    if (panelOpen) return;
    nudge.textEl.textContent = text;
    nudgeVisible = true;
    nudge.el.hidden = false;
    requestAnimationFrame(() => {
      if (nudgeVisible) nudge.el.classList.add('open');
    });
    if (fullscreenMql?.matches) {
      nudgeScrollStart = window.scrollY;
      window.addEventListener('scroll', onNudgeScroll, { passive: true });
    }
    paintLauncherBadge();
  }

  function hideNudge(): void {
    if (!nudgeVisible) return;
    nudgeVisible = false;
    window.removeEventListener('scroll', onNudgeScroll);
    nudge.el.classList.remove('open');
    nudge.el.hidden = true;
    paintLauncherBadge();
  }

  function isNudgeVisible(): boolean {
    return nudgeVisible;
  }

  return {
    addMessages,
    setAgentTyping,
    setConnectionState,
    setSending,
    showComposerError: showComposerNote,
    setPastConversations,
    setConversation,
    setLauncherUnread,
    showNudge,
    hideNudge,
    isNudgeVisible,
    showEmailCard,
    setEmailSaved,
    setEmailFailed,
    setHistoryFailed,
    setView,
    setChatKind,
    resetChat,
    setVoiceAvailable,
    setVoiceState,
    setVoiceMuted,
    setVoiceCallWho,
    open,
    close,
    isOpen,
    destroy,
  };
}

function renderGreeting(raw: string): string {
  const trimmed = raw.trim();
  const m = /^(.*?[.?!])\s+(.+)$/.exec(trimmed);
  if (m) return `${escapeHtml(m[1]!)} <em>${escapeHtml(m[2]!)}</em>`;
  return escapeHtml(trimmed);
}

function restoreStyle(el: HTMLElement, prev: string | null): void {
  if (prev === null) el.removeAttribute('style');
  else el.setAttribute('style', prev);
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"]/g, (c) =>
    c === '&' ? '&amp;' : c === '<' ? '&lt;' : c === '>' ? '&gt;' : '&quot;',
  );
}

function escapeAttr(s: string): string {
  return s.replace(/[&"<>]/g, (c) =>
    c === '&' ? '&amp;' : c === '"' ? '&quot;' : c === '<' ? '&lt;' : '&gt;',
  );
}

function renderMessage(m: ListedMessage, strings: Strings, locale: string): HTMLElement {
  if (m.role === 'system') {
    const el = document.createElement('div');
    el.className = 'system';
    el.innerHTML = '<span class="system-line"></span><span class="system-text"></span><span class="system-line"></span>';
    (el.querySelector('.system-text') as HTMLElement).textContent = m.body;
    el.setAttribute('data-at', m.at);
    return el;
  }
  const wrap = document.createElement('div');
  const mine = m.role === 'end_user';
  wrap.className = `msg ${mine ? 'mine' : 'theirs'}${!mine && m.authorKind === 'human' ? ' human' : ''}`;
  wrap.setAttribute('data-message-id', m.id);
  wrap.setAttribute('data-at', m.at);

  if (!mine) {
    const head = document.createElement('div');
    head.className = 'msg-head';
    const who = document.createElement('span');
    who.className = 'msg-who';
    who.textContent = m.authorName ?? strings.defaultAuthorName;
    head.appendChild(who);
    if (m.authorKind === 'ai' || m.authorKind === 'human') {
      const role = document.createElement('span');
      role.className = 'msg-role';
      role.textContent = `· ${m.authorKind === 'ai' ? strings.roleAi : strings.roleHuman}`;
      head.appendChild(role);
    }
    wrap.appendChild(head);
  }
  const attachments = m.attachments ?? [];
  if (m.body.trim().length > 0 || attachments.length === 0) {
    const bubble = document.createElement('div');
    bubble.className = 'bubble';
    if (mine) {
      bubble.textContent = m.body;
    } else {
      renderMarkdownInto(bubble, m.body);
    }
    wrap.appendChild(bubble);
  }
  if (attachments.length > 0) {
    wrap.appendChild(renderAttachments(attachments, strings));
  }
  if (!mine) {
    const appEls = renderMessageComponents(m.components, locale);
    if (appEls.length > 0) wrap.classList.add('has-app');
    for (const el of appEls) {
      wrap.appendChild(el);
    }
  }
  const t = document.createElement('div');
  t.className = mine ? 'msg-t mine' : 'msg-t';
  t.textContent = formatTime(m.at);
  wrap.appendChild(t);
  return wrap;
}

interface LightboxTarget {
  url: string;
  alt: string;
}

const lightboxTargets = new WeakMap<Element, LightboxTarget>();

function setLightboxTarget(el: Element, target: LightboxTarget): void {
  lightboxTargets.set(el, target);
}

function lightboxTargetFor(el: Element | null | undefined): LightboxTarget | null {
  return el ? lightboxTargets.get(el) ?? null : null;
}

function safeImageUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let parsed: URL;
  try {
    parsed = new URL(raw, document.baseURI);
  } catch {
    return null;
  }
  return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.href : null;
}

function thumbBox(
  width: number | null,
  height: number | null,
): { width: number; height: number } | null {
  if (!width || !height) return null;
  const scale = Math.min(ATTACHMENT_THUMB_MAX_PX / width, ATTACHMENT_THUMB_MAX_PX / height, 1);
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}

function initialsOf(name: string, locale: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const picked = words.length > 1 ? [words[0], words[words.length - 1]] : [words[0]];
  return picked
    .map((word) => Array.from(word ?? '')[0] ?? '')
    .join('')
    .toLocaleUpperCase(locale);
}

function renderAttachments(attachments: ListedAttachment[], strings: Strings): HTMLElement {
  const grid = document.createElement('div');
  grid.className = 'msg-atts';
  for (const att of attachments) {
    if (att.deleted || !att.url) {
      const gone = document.createElement('span');
      gone.className = 'msg-att msg-att-gone';
      gone.textContent = strings.attachmentUnavailable;
      grid.appendChild(gone);
      continue;
    }
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'msg-att';
    btn.setAttribute('data-lightbox', '');
    setLightboxTarget(btn, { url: att.url, alt: att.name });
    const img = document.createElement('img');
    const thumb = safeImageUrl(att.thumbnailUrl ?? att.url);
    if (thumb) img.src = thumb;
    img.alt = att.name;
    img.loading = 'lazy';
    const box = thumbBox(att.width, att.height);
    if (box) {
      img.width = box.width;
      img.height = box.height;
    }
    img.addEventListener('error', () => {
      const gone = document.createElement('span');
      gone.className = 'msg-att msg-att-gone';
      gone.textContent = strings.attachmentUnavailable;
      btn.replaceWith(gone);
    });
    btn.appendChild(img);
    grid.appendChild(btn);
  }
  return grid;
}

function renderPastList(
  listEl: HTMLUListElement,
  emptyEl: HTMLDivElement,
  sectionHeadEl: HTMLDivElement,
  convs: ConversationSummary[],
  onClick: (c: ConversationSummary) => void,
  showHistory: boolean,
  strings: Strings,
): void {
  listEl.innerHTML = '';
  if (!showHistory) {
    listEl.hidden = true;
    emptyEl.hidden = true;
    sectionHeadEl.hidden = true;
    return;
  }
  if (convs.length === 0) {
    listEl.hidden = true;
    sectionHeadEl.hidden = true;
    emptyEl.hidden = false;
    return;
  }
  emptyEl.hidden = true;
  sectionHeadEl.hidden = false;
  (sectionHeadEl.querySelector('.section-meta') as HTMLElement).textContent = String(convs.length);
  listEl.hidden = false;
  for (const c of convs) {
    const li = document.createElement('li');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'past-row';
    btn.addEventListener('click', () => onClick(c));

    const text = document.createElement('div');
    text.className = 'past-text';
    const title = document.createElement('div');
    title.className = 'past-title';
    title.textContent = c.title;
    const preview = document.createElement('div');
    preview.className = 'past-preview';
    preview.textContent = c.preview;
    text.append(title, preview);

    const meta = document.createElement('div');
    meta.className = 'past-meta';
    const tag = document.createElement('span');
    tag.className = `tag tag-${statusTag(c.status)}`;
    tag.textContent = statusLabel(strings, statusTag(c.status));
    const when = document.createElement('span');
    when.className = 'past-when';
    when.textContent = c.lastMessageAt ? formatRelative(c.lastMessageAt, strings) : '';
    meta.append(tag, when);

    const chevron = document.createElement('span');
    chevron.className = 'past-chevron';
    chevron.innerHTML = strokeIconSvg(CHEVRON_RIGHT);

    btn.append(text, meta, chevron);
    li.appendChild(btn);
    listEl.appendChild(li);
  }
}

function renderEmailCard(
  strings: Strings,
  opts: { onSubmit: (email: string) => void; onDismiss: () => void },
): HTMLDivElement {
  const card = document.createElement('div');
  card.className = 'card';
  const eyebrow = document.createElement('div');
  eyebrow.className = 'card-eyebrow';
  eyebrow.textContent = strings.saveThreadEyebrow;
  const title = document.createElement('div');
  title.className = 'card-title';
  title.textContent = strings.saveThreadBlurb;
  const form = document.createElement('form');
  form.className = 'card-form';
  const input = document.createElement('input');
  input.type = 'email';
  input.placeholder = strings.emailPlaceholder;
  input.autocomplete = 'email';
  input.required = true;
  input.setAttribute('aria-label', strings.emailAriaLabel);
  const submit = document.createElement('button');
  submit.type = 'submit';
  submit.textContent = strings.saveThreadCta;
  form.append(input, submit);
  const skip = document.createElement('button');
  skip.type = 'button';
  skip.className = 'card-skip';
  skip.textContent = strings.saveThreadSkip;
  card.append(eyebrow, title, form, skip);
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const v = input.value.trim();
    if (v) opts.onSubmit(v);
  });
  skip.addEventListener('click', () => opts.onDismiss());
  return card;
}

function renderEmailCardDone(strings: Strings, email: string): HTMLDivElement {
  const card = document.createElement('div');
  card.className = 'card card-done';
  const eyebrow = document.createElement('div');
  eyebrow.className = 'card-eyebrow';
  eyebrow.textContent = strings.saveThreadDoneEyebrow;
  const title = document.createElement('div');
  title.className = 'card-title';
  const [before, after = ''] = strings.saveThreadDoneTemplate.split('{email}');
  title.appendChild(document.createTextNode(before ?? ''));
  const strong = document.createElement('strong');
  strong.textContent = email;
  title.appendChild(strong);
  title.appendChild(document.createTextNode(after));
  card.append(eyebrow, title);
  return card;
}

function renderLauncher(strings: Strings): { btn: HTMLButtonElement; badge: HTMLSpanElement } {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'launcher';
  btn.setAttribute('aria-label', strings.launcherAriaLabel);
  btn.innerHTML =
    '<svg viewBox="0 0 24 24" aria-hidden="true" stroke-linecap="round" stroke-linejoin="round">' +
    '<path d="M7.9 20A9 9 0 1 0 4 16.1L2 22z" /></svg>';
  const badge = document.createElement('span');
  badge.className = 'launcher-badge';
  badge.setAttribute('aria-hidden', 'true');
  badge.hidden = true;
  btn.appendChild(badge);
  return { btn, badge };
}

interface NudgeHandles {
  el: HTMLDivElement;
  messageEl: HTMLButtonElement;
  textEl: HTMLSpanElement;
  closeBtn: HTMLButtonElement;
  form: HTMLFormElement;
  input: HTMLInputElement;
}

function renderNudge(config: WidgetConfig, strings: Strings): NudgeHandles {
  const el = document.createElement('div');
  el.className = 'nudge';
  el.hidden = true;
  const author = config.title ?? strings.nudgeAuthor;
  el.setAttribute('role', 'region');
  el.setAttribute('aria-label', author);
  el.innerHTML = `
    <button type="button" class="nudge-close" aria-label="${escapeAttr(strings.nudgeDismissAriaLabel)}">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
    </button>
    <button type="button" class="nudge-message" title="${escapeAttr(strings.launcherAriaLabel)}">
      <span class="nudge-text" aria-live="polite"></span>
    </button>
    <form class="nudge-form">
      <input type="text" class="nudge-input" maxlength="${WIDGET_END_USER_BODY_MAX_CHARS}" autocomplete="off" />
      <button type="submit" class="nudge-send" aria-label="${escapeAttr(strings.sendAriaLabel)}">${strokeIconSvg(ARROW_RIGHT)}</button>
    </form>
  `;
  const input = el.querySelector('.nudge-input') as HTMLInputElement;
  input.placeholder = strings.nudgePlaceholder;
  input.setAttribute('aria-label', strings.nudgePlaceholder);
  return {
    el,
    messageEl: el.querySelector('.nudge-message') as HTMLButtonElement,
    textEl: el.querySelector('.nudge-text') as HTMLSpanElement,
    closeBtn: el.querySelector('.nudge-close') as HTMLButtonElement,
    form: el.querySelector('.nudge-form') as HTMLFormElement,
    input,
  };
}

interface PanelHandles {
  el: HTMLDivElement;
  closeBtn: HTMLButtonElement;
  backBtn: HTMLButtonElement;
  startBtn: HTMLButtonElement;
  statusEl: HTMLDivElement;
  welcomeEl: HTMLDivElement;
  welcomeEyebrowEl: HTMLDivElement;
  welcomeH1: HTMLHeadingElement;
  sectionHeadEl: HTMLDivElement;
  pastListEl: HTMLUListElement;
  emptyEl: HTMLDivElement;
  chatEl: HTMLDivElement;
  chatTitle: HTMLDivElement;
  chatSubLabel: HTMLSpanElement;
  messagesEl: HTMLDivElement;
  typingEl: HTMLDivElement;
  typingStatusEl: HTMLDivElement;
  form: HTMLFormElement;
  textarea: HTMLTextAreaElement;
  sendBtn: HTMLButtonElement;
  attachBtn: HTMLButtonElement;
  attachInput: HTMLInputElement;
  attachTrayEl: HTMLDivElement;
  composerNoteEl: HTMLDivElement;
  composerNoteTextEl: HTMLSpanElement;
  dropHintEl: HTMLDivElement;
  lightboxEl: HTMLDivElement;
  lightboxImg: HTMLImageElement;
  lightboxCloseBtn: HTMLButtonElement;
  voiceTrigger: HTMLButtonElement;
  voiceBanner: HTMLButtonElement;
  voiceBannerLabel: HTMLSpanElement;
  voiceBannerTimer: HTMLSpanElement;
  voiceBannerMutedTag: HTMLSpanElement;
  voiceCall: HTMLDivElement;
  voiceCallMin: HTMLButtonElement;
  voiceCallAvatar: HTMLDivElement;
  voiceCallName: HTMLDivElement;
  voiceCallHint: HTMLDivElement;
  voiceCallDot: HTMLSpanElement;
  voiceCallStatusLabel: HTMLSpanElement;
  voiceCallTimerSep: HTMLSpanElement;
  voiceCallTimer: HTMLSpanElement;
  voiceMuteBtn: HTMLButtonElement;
  voiceMuteIcon: HTMLSpanElement;
  voiceMuteLabel: HTMLSpanElement;
  voiceCallEndBtn: HTMLButtonElement;
}

function renderPanel(config: WidgetConfig, strings: Strings): PanelHandles {
  const el = document.createElement('div');
  el.className = 'panel';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-label', config.title ?? strings.defaultTitle);

  const header = document.createElement('div');
  header.className = 'panel-head';
  header.innerHTML = `
    <div class="panel-head-left">
      <div class="panel-head-mark">
        <svg viewBox="0 0 24 24" aria-hidden="true" stroke-linecap="round" stroke-linejoin="round">
          <path d="M7.9 20A9 9 0 1 0 4 16.1L2 22z" />
        </svg>
      </div>
      <div class="panel-head-text">
        <div class="panel-head-org"></div>
      </div>
    </div>
    <div class="panel-head-right">
      <button type="button" class="icon-btn" data-act="close" aria-label="${escapeAttr(strings.closeAriaLabel)}">
        <svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18" /></svg>
      </button>
    </div>
  `;
  (header.querySelector('.panel-head-org') as HTMLElement).textContent =
    config.title ?? strings.defaultTitle;
  const closeBtn = header.querySelector('[data-act="close"]') as HTMLButtonElement;

  const statusEl = document.createElement('div');
  statusEl.className = 'status';
  statusEl.setAttribute('role', 'status');
  statusEl.hidden = true;

  const body = document.createElement('div');
  body.className = 'panel-body';

  const welcomeEl = document.createElement('div');
  welcomeEl.className = 'screen welcome';
  welcomeEl.innerHTML = `
    <div class="welcome-body">
    <div class="welcome-eyebrow"></div>
    <h2 class="welcome-h1"></h2>
    <button type="button" class="cta" data-act="start">
      <span class="cta-label">
        <span class="cta-eyebrow"></span>
        <span class="cta-sub"></span>
      </span>
      <span class="cta-arrow">${strokeIconSvg(ARROW_RIGHT)}</span>
    </button>
    <div class="section-head" hidden>
      <span class="section-label"></span>
      <span class="section-meta">0</span>
    </div>
    <ul class="past" hidden></ul>
    <div class="empty" hidden>
      <div class="empty-glyph" aria-hidden="true">
        <svg viewBox="0 0 24 24" stroke-linecap="round" stroke-linejoin="round">
          <path d="M7.9 20A9 9 0 1 0 4 16.1L2 22z" />
        </svg>
      </div>
      <div class="empty-title"></div>
      <div class="empty-sub"></div>
    </div>
    </div>
    <div class="footer-credit">${creditLinkHtml(strings)}</div>
  `;
  (welcomeEl.querySelector('.cta-eyebrow') as HTMLElement).textContent = strings.startConversationLabel;
  (welcomeEl.querySelector('.cta-sub') as HTMLElement).textContent = strings.startConversationSub;
  (welcomeEl.querySelector('.section-label') as HTMLElement).textContent = strings.conversationsHeader;
  (welcomeEl.querySelector('.empty-title') as HTMLElement).textContent = strings.emptyConversationsTitle;
  (welcomeEl.querySelector('.empty-sub') as HTMLElement).textContent = strings.emptyConversationsSub;
  const welcomeEyebrowEl = welcomeEl.querySelector('.welcome-eyebrow') as HTMLDivElement;
  const welcomeH1 = welcomeEl.querySelector('.welcome-h1') as HTMLHeadingElement;
  const startBtn = welcomeEl.querySelector('[data-act="start"]') as HTMLButtonElement;
  const sectionHeadEl = welcomeEl.querySelector('.section-head') as HTMLDivElement;
  const pastListEl = welcomeEl.querySelector('.past') as HTMLUListElement;
  const emptyEl = welcomeEl.querySelector('.empty') as HTMLDivElement;

  const chatEl = document.createElement('div');
  chatEl.className = 'screen chat';
  chatEl.hidden = true;
  chatEl.innerHTML = `
    <div class="chat-head">
      <button type="button" class="back-btn" aria-label="${escapeAttr(strings.backAriaLabel)}">
        <svg viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6" /></svg>
      </button>
      <div class="chat-head-text">
        <div class="chat-title"></div>
        <div class="chat-sub"><span class="chat-sub-dot"></span><span class="chat-sub-label"></span></div>
      </div>
      <button type="button" class="voice-trigger" data-act="voice-start" title="${escapeAttr(strings.voiceStartAriaLabel)}" hidden>
        ${phoneIconSvg()}
        <span>${escapeHtml(strings.voiceCallLabel)}</span>
      </button>
    </div>
    <button type="button" class="voice-banner" data-act="voice-resume" title="${escapeAttr(strings.voiceResumeAriaLabel)}" hidden>
      <span class="voice-banner-left">
        <span class="voice-banner-dot" aria-hidden="true"></span>
        <span class="voice-banner-label"></span>
        <span class="voice-banner-sep" aria-hidden="true">·</span>
        <span class="voice-banner-timer">00:00</span>
        <span class="voice-banner-muted-tag" hidden>· ${escapeHtml(strings.voiceMuted)}</span>
      </span>
      <span class="voice-banner-right">${escapeHtml(strings.voiceTapToReturn)}${strokeIconSvg(ARROW_UP_RIGHT)}</span>
    </button>
    <div class="messages" role="log" aria-live="polite" aria-label="${escapeAttr(strings.conversation)}"></div>
    <div class="sr-only typing-status" role="status"></div>
    <div class="drop-hint" hidden>
      <span>${escapeHtml(strings.attachDropHint)}</span>
    </div>
    <form class="composer">
      <div class="composer-main">
        <div class="composer-note" role="alert" hidden>
          <span class="composer-note-dot" aria-hidden="true"></span>
          <span class="composer-note-text"></span>
        </div>
        <div class="composer-atts" hidden></div>
        <textarea rows="1" autocomplete="off" autocorrect="off" placeholder="${escapeAttr(strings.composerPlaceholder)}" aria-label="${escapeAttr(strings.messageAriaLabel)}"></textarea>
      </div>
      <div class="composer-row">
        <button type="submit" class="send" aria-label="${escapeAttr(strings.sendAriaLabel)}" disabled>
          <svg viewBox="0 0 24 24" stroke-linecap="round" stroke-linejoin="round">
            <path d="M5 12h14M13 6l6 6-6 6" />
          </svg>
        </button>
        <button type="button" class="attach" aria-label="${escapeAttr(strings.attachAriaLabel)}" title="${escapeAttr(strings.attachAriaLabel)}">
          ${paperclipIconSvg()}
        </button>
      </div>
      <input type="file" class="attach-input" accept="${escapeAttr(ATTACHMENT_MIME_ALLOWLIST.join(','))}" multiple hidden />
    </form>
    <div class="lightbox" role="dialog" aria-modal="true" hidden>
      <button type="button" class="lightbox-close" aria-label="${escapeAttr(strings.lightboxCloseAriaLabel)}">
        <svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18" /></svg>
      </button>
      <img class="lightbox-img" alt="" />
    </div>
    <div class="footer-credit">${creditLinkHtml(strings)}</div>
    <div class="voice-call" hidden>
      <button type="button" class="voice-call-min" title="${escapeAttr(strings.voiceMinimizeAriaLabel)}">${strokeIconSvg(ARROW_DOWN_LEFT)}${escapeHtml(strings.voiceBackToChat)}</button>
      <div class="voice-call-stage">
        <div class="voice-call-avatar" aria-hidden="true">
          ${ravenAvatarSvg()}
        </div>
        <div class="voice-call-name"></div>
        <div class="voice-call-status">
          <span class="voice-call-dot blink" aria-hidden="true"></span>
          <span class="voice-call-status-label" role="status">${escapeHtml(strings.voiceConnecting)}</span>
          <span class="voice-call-sep" hidden>·</span>
          <span class="voice-call-timer" hidden>00:00</span>
        </div>
        <div class="voice-call-hint">${escapeHtml(strings.voiceHint)}</div>
      </div>
      <div class="voice-call-controls">
        <button type="button" class="voice-call-btn voice-mute-btn">
          <span class="voice-mute-icon" aria-hidden="true">${micIconSvg(false)}</span>
          <span class="voice-mute-label">${escapeHtml(strings.voiceMute)}</span>
        </button>
        <button type="button" class="voice-call-btn voice-call-btn-end" title="${escapeAttr(strings.voiceEndAriaLabel)}">
          ${hangUpIconSvg()}
          <span>${escapeHtml(strings.voiceEnd)}</span>
        </button>
      </div>
    </div>
  `;
  const backBtn = chatEl.querySelector('.back-btn') as HTMLButtonElement;
  const chatTitle = chatEl.querySelector('.chat-title') as HTMLDivElement;
  const chatSubLabel = chatEl.querySelector('.chat-sub-label') as HTMLSpanElement;
  const messagesEl = chatEl.querySelector('.messages') as HTMLDivElement;
  const form = chatEl.querySelector('form') as HTMLFormElement;
  const textarea = form.querySelector('textarea') as HTMLTextAreaElement;
  textarea.maxLength = WIDGET_END_USER_BODY_MAX_CHARS;
  const sendBtn = chatEl.querySelector('.send') as HTMLButtonElement;
  const attachBtn = chatEl.querySelector('.attach') as HTMLButtonElement;
  const attachInput = chatEl.querySelector('.attach-input') as HTMLInputElement;
  const attachTrayEl = chatEl.querySelector('.composer-atts') as HTMLDivElement;
  const composerNoteEl = chatEl.querySelector('.composer-note') as HTMLDivElement;
  const composerNoteTextEl = chatEl.querySelector('.composer-note-text') as HTMLSpanElement;
  const dropHintEl = chatEl.querySelector('.drop-hint') as HTMLDivElement;
  const lightboxEl = chatEl.querySelector('.lightbox') as HTMLDivElement;
  const lightboxImg = chatEl.querySelector('.lightbox-img') as HTMLImageElement;
  const lightboxCloseBtn = chatEl.querySelector('.lightbox-close') as HTMLButtonElement;
  const voiceTrigger = chatEl.querySelector('.voice-trigger') as HTMLButtonElement;
  const voiceBanner = chatEl.querySelector('.voice-banner') as HTMLButtonElement;
  const voiceBannerLabel = chatEl.querySelector('.voice-banner-label') as HTMLSpanElement;
  const voiceBannerTimer = chatEl.querySelector('.voice-banner-timer') as HTMLSpanElement;
  const voiceBannerMutedTag = chatEl.querySelector('.voice-banner-muted-tag') as HTMLSpanElement;
  const voiceCall = chatEl.querySelector('.voice-call') as HTMLDivElement;
  const voiceCallMin = chatEl.querySelector('.voice-call-min') as HTMLButtonElement;
  const voiceCallAvatar = chatEl.querySelector('.voice-call-avatar') as HTMLDivElement;
  const voiceCallName = chatEl.querySelector('.voice-call-name') as HTMLDivElement;
  const voiceCallHint = chatEl.querySelector('.voice-call-hint') as HTMLDivElement;
  const voiceCallDot = chatEl.querySelector('.voice-call-dot') as HTMLSpanElement;
  const voiceCallStatusLabel = chatEl.querySelector('.voice-call-status-label') as HTMLSpanElement;
  const voiceCallTimerSep = chatEl.querySelector('.voice-call-sep') as HTMLSpanElement;
  const voiceCallTimer = chatEl.querySelector('.voice-call-timer') as HTMLSpanElement;
  const voiceMuteBtn = chatEl.querySelector('.voice-mute-btn') as HTMLButtonElement;
  const voiceMuteIcon = chatEl.querySelector('.voice-mute-icon') as HTMLSpanElement;
  const voiceMuteLabel = chatEl.querySelector('.voice-mute-label') as HTMLSpanElement;
  const voiceCallEndBtn = chatEl.querySelector('.voice-call-btn-end') as HTMLButtonElement;

  const typingEl = document.createElement('div');
  typingEl.className = 'msg theirs';
  typingEl.hidden = true;
  typingEl.setAttribute('aria-hidden', 'true');
  typingEl.innerHTML =
    '<div class="bubble typing"><span></span><span></span><span></span></div>';
  messagesEl.appendChild(typingEl);
  const typingStatusEl = chatEl.querySelector('.typing-status') as HTMLDivElement;

  body.append(welcomeEl, chatEl);
  el.append(header, statusEl, body);

  return {
    el,
    closeBtn,
    backBtn,
    startBtn,
    statusEl,
    welcomeEl,
    welcomeEyebrowEl,
    welcomeH1,
    sectionHeadEl,
    pastListEl,
    emptyEl,
    chatEl,
    chatTitle,
    chatSubLabel,
    messagesEl,
    typingEl,
    typingStatusEl,
    form,
    textarea,
    sendBtn,
    attachBtn,
    attachInput,
    attachTrayEl,
    composerNoteEl,
    composerNoteTextEl,
    dropHintEl,
    lightboxEl,
    lightboxImg,
    lightboxCloseBtn,
    voiceTrigger,
    voiceBanner,
    voiceBannerLabel,
    voiceBannerTimer,
    voiceBannerMutedTag,
    voiceCall,
    voiceCallMin,
    voiceCallAvatar,
    voiceCallName,
    voiceCallHint,
    voiceCallDot,
    voiceCallStatusLabel,
    voiceCallTimerSep,
    voiceCallTimer,
    voiceMuteBtn,
    voiceMuteIcon,
    voiceMuteLabel,
    voiceCallEndBtn,
  };
}

function paperclipIconSvg(): string {
  return '<svg viewBox="0 0 24 24" stroke-linecap="round" stroke-linejoin="round"><path d="M21.4 11.1l-8.5 8.5a5 5 0 0 1-7.1-7.1l8.1-8.1a3.4 3.4 0 0 1 4.8 4.8l-8.1 8.1a1.7 1.7 0 0 1-2.4-2.4l7.4-7.4" /></svg>';
}

function phoneIconSvg(): string {
  return '<svg viewBox="0 0 24 24" aria-hidden="true" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" fill="none" stroke="currentColor">'
    + '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.3 1.8.7 2.8a2 2 0 0 1-.4 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c1 .3 1.9.6 2.8.7A2 2 0 0 1 22 16.9z"/>'
    + '</svg>';
}

function hangUpIconSvg(): string {
  return '<svg viewBox="0 0 24 24" aria-hidden="true" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8" fill="none" stroke="currentColor" style="transform:rotate(135deg)">'
    + '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.3 1.8.7 2.8a2 2 0 0 1-.4 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c1 .3 1.9.6 2.8.7A2 2 0 0 1 22 16.9z"/>'
    + '</svg>';
}

function micIconSvg(muted: boolean): string {
  const slash = muted ? '<line x1="3" y1="3" x2="21" y2="21" stroke="currentColor" stroke-width="1.8" />' : '';
  return '<svg viewBox="0 0 24 24" aria-hidden="true" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8" fill="none" stroke="currentColor">'
    + '<rect x="9" y="2" width="6" height="12" rx="3" />'
    + '<path d="M19 10v2a7 7 0 0 1-14 0v-2" />'
    + '<line x1="12" y1="19" x2="12" y2="22" />'
    + slash
    + '</svg>';
}

function ravenAvatarSvg(): string {
  return '<svg viewBox="0 0 24 24" aria-hidden="true" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8" fill="none" stroke="currentColor">'
    + '<path d="M7.9 20A9 9 0 1 0 4 16.1L2 22z" />'
    + '</svg>';
}

function statusTag(status: string): 'open' | 'closed' | 'snoozed' {
  if (status === 'closed') return 'closed';
  if (status === 'snoozed') return 'snoozed';
  return 'open';
}

function statusLabel(strings: Strings, tag: 'open' | 'closed' | 'snoozed'): string {
  if (tag === 'closed') return strings.convStatusClosed;
  if (tag === 'snoozed') return strings.convStatusSnoozed;
  return strings.convStatusOpen;
}

function autoGrow(ta: HTMLTextAreaElement): void {
  ta.style.height = 'auto';
  ta.style.height = Math.min(Math.max(ta.scrollHeight, 56), 110) + 'px';
}

function formatTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

function formatRelative(iso: string, strings: Strings): string {
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return '';
  const diffMs = Date.now() - t;
  const min = Math.round(diffMs / 60_000);
  if (min < 1) return strings.timeNow;
  if (min < 60) return strings.timeMin.replace('{n}', String(min));
  const hr = Math.round(min / 60);
  if (hr < 24) return strings.timeHour.replace('{n}', String(hr));
  const day = Math.round(hr / 24);
  if (day < 7) return strings.timeDay.replace('{n}', String(day));
  const wk = Math.round(day / 7);
  if (wk < 6) return strings.timeWeek.replace('{n}', String(wk));
  const mo = Math.round(day / 30);
  return strings.timeMonth.replace('{n}', String(mo));
}
