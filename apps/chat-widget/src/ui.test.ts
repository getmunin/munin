import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { mount, type UiController } from './ui.ts';
import type { ListedMessage, ConversationSummary } from './api.ts';
import type { WidgetConfig } from './config.ts';
import strings from './strings/en.ts';
import nb from './strings/nb.ts';

const baseConfig: WidgetConfig = {
  host: 'https://munin.example',
  widgetKey: 'mn_widget_abc',
  channelId: 'cnv_chan',
  themeColor: '#10b981',
  position: 'bottom-right',
  greeting: null,
  title: null,
  eyebrow: null,
  locale: null,
  size: 'standard',
  fonts: 'inherit',
  corners: 'square',
  colorScheme: 'auto',
  showHistory: true,
  nudge: null,
  nudgeDelayMs: 8000,
};

let controller: UiController | null = null;

afterEach(() => {
  controller?.destroy();
  controller = null;
  document.body.innerHTML = '';
  vi.useRealTimers();
});

function shadowRoot(): ShadowRoot {
  const host = document.querySelector('[data-munin-widget]');
  if (!host) throw new Error('widget host not mounted');
  const sr = (host as Element & { shadowRoot: ShadowRoot | null }).shadowRoot;
  if (!sr) throw new Error('expected open shadowRoot');
  return sr;
}

function $<T extends HTMLElement = HTMLElement>(selector: string): T {
  const el = shadowRoot().querySelector(selector);
  if (!el) throw new Error(`no element matched ${selector}`);
  return el as T;
}

function $$(selector: string): Element[] {
  return Array.from(shadowRoot().querySelectorAll(selector));
}

function msg(partial: Partial<ListedMessage> & { id: string; role: ListedMessage['role']; body: string }): ListedMessage {
  return {
    authorKind: partial.role === 'agent' ? 'ai' : null,
    authorName: partial.role === 'agent' ? 'Munin' : null,
    bodyHtml: null,
    at: '2026-01-01T00:00:00Z',
    readAt: null,
    ...partial,
  };
}

describe('ui: mount + lifecycle', () => {
  it('attaches an open Shadow DOM host and renders the launcher visible, panel hidden', () => {
    controller = mount(baseConfig, strings, { onSend: () => {}, onTypingIntent: () => {} });
    const host = document.querySelector('[data-munin-widget]');
    expect(host).not.toBeNull();
    expect(host!.shadowRoot).not.toBeNull();
    expect(($('.launcher')).hidden).toBe(false);
    expect(($('.panel')).hidden).toBe(true);
  });

  it('opens straight into a new chat on launcher click when the visitor has no conversations', () => {
    const onOpen = vi.fn();
    controller = mount(baseConfig, strings, { onSend: () => {}, onTypingIntent: () => {}, onOpen });
    ($('.launcher')).click();
    expect(($('.panel')).hidden).toBe(false);
    expect(($('.launcher')).hidden).toBe(true);
    expect(($('.welcome')).hidden).toBe(true);
    expect(($('.chat')).hidden).toBe(false);
    expect($('.chat-title').textContent).toBe(strings.newConversation);
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it('fires onEnterNewChat when the launcher opens straight into a new chat', () => {
    const onEnterNewChat = vi.fn();
    controller = mount(baseConfig, strings, {
      onSend: () => {},
      onTypingIntent: () => {},
      onEnterNewChat,
    });
    ($('.launcher')).click();
    expect(onEnterNewChat).toHaveBeenCalledTimes(1);
  });

  it('does not fire onEnterNewChat when the visitor lands on the welcome screen', () => {
    const onEnterNewChat = vi.fn();
    controller = mount(baseConfig, strings, {
      onSend: () => {},
      onTypingIntent: () => {},
      onEnterNewChat,
    });
    controller.setPastConversations([
      {
        id: 'ccv_a',
        sessionId: 'sid_a',
        title: 'Refund question',
        preview: 'Thanks.',
        status: 'closed',
        handedOver: false,
        lastMessageAt: new Date().toISOString(),
      },
    ]);
    ($('.launcher')).click();
    expect(onEnterNewChat).not.toHaveBeenCalled();
  });

  it('lands on the welcome screen when the visitor has past conversations', () => {
    controller = mount(baseConfig, strings, { onSend: () => {}, onTypingIntent: () => {} });
    controller.setPastConversations([
      {
        id: 'ccv_a',
        sessionId: 'sid_a',
        title: 'Refund question',
        preview: 'Thanks.',
        status: 'closed',
        handedOver: false,
        lastMessageAt: new Date().toISOString(),
      },
    ]);
    ($('.launcher')).click();
    expect(($('.welcome')).hidden).toBe(false);
    expect(($('.chat')).hidden).toBe(true);
  });

  it('lands on the welcome screen when the current session already has messages', () => {
    controller = mount(baseConfig, strings, { onSend: () => {}, onTypingIntent: () => {} });
    controller.addMessages([msg({ id: 'm1', role: 'agent', body: 'Hello' })]);
    controller.setView('welcome');
    ($('.launcher')).click();
    expect(($('.welcome')).hidden).toBe(false);
  });

  it('renders the configured greeting and eyebrow on the welcome screen', () => {
    controller = mount(baseConfig, strings, { onSend: () => {}, onTypingIntent: () => {} });
    ($('.launcher')).click();
    expect($('.welcome-eyebrow').hidden).toBe(true);
    expect($('.welcome .footer-credit').textContent).toBe('Powered by Munin');
    const h1 = $('.welcome-h1');
    expect(h1.textContent).toMatch(/Hi there\.\s*How can we help\?/);
    expect(h1.querySelector('em')?.textContent).toBe('How can we help?');
  });

  it('destroy() removes the host element', () => {
    controller = mount(baseConfig, strings, { onSend: () => {}, onTypingIntent: () => {} });
    expect(document.querySelector('[data-munin-widget]')).not.toBeNull();
    controller.destroy();
    controller = null;
    expect(document.querySelector('[data-munin-widget]')).toBeNull();
  });
});

describe('ui: mobile full-screen body scroll lock', () => {
  const origMatchMedia = window.matchMedia;
  const origScrollTo = window.scrollTo;

  function setViewport(matches: boolean): void {
    window.matchMedia = vi.fn().mockReturnValue({ matches });
  }

  beforeEach(() => {
    window.scrollTo = vi.fn();
  });

  afterEach(() => {
    window.matchMedia = origMatchMedia;
    window.scrollTo = origScrollTo;
    document.body.removeAttribute('style');
    document.documentElement.removeAttribute('style');
  });

  it('locks body scroll on open and restores it on close when the viewport is phone-sized', () => {
    setViewport(true);
    controller = mount(baseConfig, strings, { onSend: () => {}, onTypingIntent: () => {} });
    ($('.launcher')).click();
    expect(document.body.style.position).toBe('fixed');
    expect(document.body.style.overflow).toBe('hidden');
    expect(document.documentElement.style.overflow).toBe('hidden');
    ($('[data-act="close"]')).click();
    expect(document.body.getAttribute('style')).toBeNull();
    expect(document.documentElement.getAttribute('style')).toBeNull();
  });

  it('does not touch body scroll on larger viewports', () => {
    setViewport(false);
    controller = mount(baseConfig, strings, { onSend: () => {}, onTypingIntent: () => {} });
    ($('.launcher')).click();
    expect(document.body.getAttribute('style')).toBeNull();
  });

  it('restores body scroll when destroyed while open', () => {
    setViewport(true);
    controller = mount(baseConfig, strings, { onSend: () => {}, onTypingIntent: () => {} });
    ($('.launcher')).click();
    expect(document.body.style.position).toBe('fixed');
    controller.destroy();
    controller = null;
    expect(document.body.getAttribute('style')).toBeNull();
  });
});

describe('ui: launcher unread badge', () => {
  beforeEach(() => {
    controller = mount(baseConfig, strings, { onSend: () => {}, onTypingIntent: () => {} });
  });

  it('hides the badge by default', () => {
    expect($('.launcher-badge').hidden).toBe(true);
  });

  it('shows the count when setLauncherUnread is called with a positive number', () => {
    controller!.setLauncherUnread(3);
    const badge = $('.launcher-badge');
    expect(badge.hidden).toBe(false);
    expect(badge.textContent).toBe('3');
  });

  it('caps the displayed count at 9+', () => {
    controller!.setLauncherUnread(42);
    expect($('.launcher-badge').textContent).toBe('9+');
  });

  it('hides the badge again when count drops to 0', () => {
    controller!.setLauncherUnread(2);
    controller!.setLauncherUnread(0);
    expect($('.launcher-badge').hidden).toBe(true);
  });
});

describe('ui: welcome → chat transitions', () => {
  beforeEach(() => {
    controller = mount(baseConfig, strings, { onSend: () => {}, onTypingIntent: () => {} });
    ($('.launcher')).click();
  });

  it('fires onStartConversation when the CTA is clicked', () => {
    const onStart = vi.fn();
    controller!.destroy();
    controller = mount(baseConfig, strings, {
      onSend: () => {},
      onTypingIntent: () => {},
      onStartConversation: onStart,
    });
    ($('.launcher')).click();
    ($('.cta')).click();
    expect(onStart).toHaveBeenCalledTimes(1);
  });

  it('setView swaps the visible screen', () => {
    controller!.setView('welcome');
    expect(($('.welcome')).hidden).toBe(false);
    expect(($('.chat')).hidden).toBe(true);
    controller!.setView('chat');
    expect(($('.welcome')).hidden).toBe(true);
    expect(($('.chat')).hidden).toBe(false);
  });

  it('back button on the chat fires onBackToWelcome and returns to welcome', () => {
    const onBack = vi.fn();
    controller!.destroy();
    controller = mount(baseConfig, strings, {
      onSend: () => {},
      onTypingIntent: () => {},
      onBackToWelcome: onBack,
    });
    ($('.launcher')).click();
    controller.setView('chat');
    ($('.back-btn')).click();
    expect(onBack).toHaveBeenCalled();
    expect(($('.welcome')).hidden).toBe(false);
  });
});

describe('ui: past conversations', () => {
  beforeEach(() => {
    controller = mount(baseConfig, strings, { onSend: () => {}, onTypingIntent: () => {} });
    ($('.launcher')).click();
  });

  it('renders an empty state when no past conversations are set', () => {
    controller!.setPastConversations([]);
    expect(($('.empty')).hidden).toBe(false);
    expect(($('.past')).hidden).toBe(true);
  });

  it('renders rows with status tag and fires onOpenConversation on click', () => {
    const onOpen = vi.fn();
    controller!.destroy();
    controller = mount(baseConfig, strings, {
      onSend: () => {},
      onTypingIntent: () => {},
      onOpenConversation: onOpen,
    });
    ($('.launcher')).click();
    const convs: ConversationSummary[] = [
      {
        id: 'ccv_a',
        sessionId: 'sid_a',
        title: 'Refund question',
        preview: 'Thanks — refund processed.',
        status: 'closed',
        handedOver: false,
        lastMessageAt: new Date(Date.now() - 2 * 24 * 3600_000).toISOString(),
      },
    ];
    controller.setPastConversations(convs);
    const rows = $$('.past-row');
    expect(rows).toHaveLength(1);
    expect(rows[0]!.querySelector('.past-title')?.textContent).toBe('Refund question');
    expect(rows[0]!.querySelector('.tag')?.classList.contains('tag-closed')).toBe(true);
    (rows[0] as HTMLButtonElement).click();
    expect(onOpen).toHaveBeenCalledWith(convs[0]);
  });

  it('hides past list entirely when showHistory is false', () => {
    controller!.destroy();
    controller = mount(
      { ...baseConfig, showHistory: false },
      strings,
      { onSend: () => {}, onTypingIntent: () => {} },
    );
    ($('.launcher')).click();
    controller.setPastConversations([
      {
        id: 'ccv_a',
        sessionId: 'sid_a',
        title: 'x',
        preview: 'y',
        status: 'open',
        handedOver: false,
        lastMessageAt: null,
      },
    ]);
    expect(($('.past')).hidden).toBe(true);
    expect(($('.empty')).hidden).toBe(true);
  });
});

describe('ui: addMessages', () => {
  beforeEach(() => {
    controller = mount(baseConfig, strings, { onSend: () => {}, onTypingIntent: () => {} });
    ($('.launcher')).click();
    controller.setView('chat');
  });

  it('renders end_user / agent / system messages with the right classes', () => {
    controller!.addMessages([
      msg({ id: 'm1', role: 'end_user', body: 'hello' }),
      msg({ id: 'm2', role: 'agent', body: 'hi back' }),
      msg({ id: 'm3', role: 'system', body: 'note' }),
    ]);
    const bubbles = $$('[data-message-id]');
    expect(bubbles).toHaveLength(2);
    expect(bubbles[0]!.classList.contains('mine')).toBe(true);
    expect(bubbles[1]!.classList.contains('theirs')).toBe(true);
    expect($$('.system')).toHaveLength(1);
  });

  it('tags agent messages with the human/AI chip', () => {
    controller!.addMessages([
      { id: 'm1', role: 'agent', body: 'hi', bodyHtml: null, at: '2026-01-01T00:00:00Z', authorKind: 'ai', authorName: 'Munin', readAt: null },
      { id: 'm2', role: 'agent', body: 'taking over', bodyHtml: null, at: '2026-01-01T00:00:01Z', authorKind: 'human', authorName: 'Maja', readAt: null },
    ]);
    const labels = $$('.msg-head').map((h) => h.textContent ?? '');
    expect(labels.some((l) => /Munin/.test(l) && /AI/.test(l))).toBe(true);
    expect(labels.some((l) => /Maja/.test(l) && /human/.test(l))).toBe(true);
  });

  it('marks a human operator as the hued counterparty and leaves the AI hueless', () => {
    controller!.addMessages([
      { id: 'm1', role: 'agent', body: 'hi', bodyHtml: null, at: '2026-01-01T00:00:00Z', authorKind: 'ai', authorName: 'Munin', readAt: null },
      { id: 'm2', role: 'agent', body: 'taking over', bodyHtml: null, at: '2026-01-01T00:00:01Z', authorKind: 'human', authorName: 'Maja', readAt: null },
      msg({ id: 'm3', role: 'end_user', body: 'thanks' }),
    ]);
    expect($('[data-message-id="m1"]').classList.contains('human')).toBe(false);
    expect($('[data-message-id="m2"]').classList.contains('human')).toBe(true);
    expect($('[data-message-id="m3"]').classList.contains('human')).toBe(false);
    expect($('[data-message-id="m3"]').classList.contains('mine')).toBe(true);
  });

  it('gives every message a timestamp under its bubble', () => {
    controller!.addMessages([
      msg({ id: 'm1', role: 'agent', body: 'hi' }),
      msg({ id: 'm2', role: 'end_user', body: 'thanks' }),
    ]);
    expect($('[data-message-id="m1"]').querySelectorAll('.msg-t')).toHaveLength(1);
    expect($('[data-message-id="m2"]').querySelectorAll('.msg-t.mine')).toHaveLength(1);
  });

  it('dedupes by message id across calls', () => {
    controller!.addMessages([msg({ id: 'm1', role: 'end_user', body: 'hi' })]);
    controller!.addMessages([
      msg({ id: 'm1', role: 'end_user', body: 'hi' }),
      msg({ id: 'm2', role: 'agent', body: 'hello' }),
    ]);
    expect($$('[data-message-id]')).toHaveLength(2);
  });

  it('renders body as text (no HTML injection)', () => {
    controller!.addMessages([
      msg({ id: 'm1', role: 'end_user', body: '<script>alert(1)</script>' }),
    ]);
    const bubble = $('[data-message-id="m1"] .bubble');
    expect(bubble.textContent).toBe('<script>alert(1)</script>');
    expect(bubble.querySelector('script')).toBeNull();
  });

  it('places a message delivered late but spoken earlier above the ones already rendered', () => {
    controller!.addMessages([
      msg({ id: 'm1', role: 'end_user', body: 'typed first', at: '2026-01-01T00:00:10.000Z' }),
      msg({ id: 'm2', role: 'system', body: 'call ended', at: '2026-01-01T00:00:30.000Z' }),
    ]);
    controller!.addMessages([
      msg({ id: 'm3', role: 'agent', body: 'spoken mid-call', at: '2026-01-01T00:00:20.000Z' }),
      msg({ id: 'm4', role: 'agent', body: 'spoken before anything', at: '2026-01-01T00:00:05.000Z' }),
    ]);
    const order = $$('[data-at]').map((el) => el.getAttribute('data-at'));
    expect(order).toEqual([
      '2026-01-01T00:00:05.000Z',
      '2026-01-01T00:00:10.000Z',
      '2026-01-01T00:00:20.000Z',
      '2026-01-01T00:00:30.000Z',
    ]);
  });
});

describe('ui: handover envelope', () => {
  beforeEach(() => {
    controller = mount(baseConfig, strings, { onSend: () => {}, onTypingIntent: () => {} });
    ($('.launcher')).click();
    controller.setView('chat');
  });

  it('flips the chat subtitle when the conversation is handed over to a named human', () => {
    controller!.setConversation({
      id: 'ccv_1',
      subject: null,
      status: 'open',
      handedOver: true,
      assigneeName: 'Maja',
      agentName: null,
      contactEmail: null,
    });
    expect($('.chat-sub-label').textContent).toMatch(/Maja/);
  });

  it('shows "Online now" in the subtitle when the conversation is AI-handled', () => {
    controller!.setConversation({
      id: 'ccv_1',
      subject: null,
      status: 'open',
      handedOver: false,
      assigneeName: null,
      agentName: null,
      contactEmail: null,
    });
    expect($('.chat-sub-label').textContent).toMatch(/Online now/);
  });
});

describe('ui: email-save card', () => {
  beforeEach(() => {
    controller = mount(baseConfig, strings, { onSend: () => {}, onTypingIntent: () => {} });
    ($('.launcher')).click();
    controller.setView('chat');
  });

  it('appears once after showEmailCard()', () => {
    controller!.showEmailCard();
    expect($$('.card')).toHaveLength(1);
    controller!.showEmailCard();
    expect($$('.card')).toHaveLength(1);
  });

  it('submitting fires onSetVisitorEmail with the entered email', () => {
    const onEmail = vi.fn();
    controller!.destroy();
    controller = mount(baseConfig, strings, {
      onSend: () => {},
      onTypingIntent: () => {},
      onSetVisitorEmail: onEmail,
    });
    ($('.launcher')).click();
    controller.setView('chat');
    controller.showEmailCard();
    const input = $<HTMLInputElement>('.card-form input');
    input.value = 'ada@example.com';
    ($('.card-form')).dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
    expect(onEmail).toHaveBeenCalledWith('ada@example.com');
  });

  it('flips to "Saved" via setEmailSaved', () => {
    controller!.showEmailCard();
    controller!.setEmailSaved('ada@example.com');
    expect($('.card.card-done')).toBeTruthy();
    expect($('.card-done strong').textContent).toBe('ada@example.com');
  });
});

describe('ui: agent typing', () => {
  beforeEach(() => {
    controller = mount(baseConfig, strings, { onSend: () => {}, onTypingIntent: () => {} });
    ($('.launcher')).click();
    controller.setView('chat');
  });

  it('shows the typing indicator on setAgentTyping(true)', () => {
    controller!.setAgentTyping(true);
    expect(($('.bubble.typing').parentElement as HTMLElement).hidden).toBe(false);
  });

  it('hides on setAgentTyping(false)', () => {
    controller!.setAgentTyping(true);
    controller!.setAgentTyping(false);
    expect(($('.bubble.typing').parentElement as HTMLElement).hidden).toBe(true);
  });

  it('auto-clears after 5 s without a refresh', () => {
    vi.useFakeTimers();
    controller!.setAgentTyping(true);
    expect(($('.bubble.typing').parentElement as HTMLElement).hidden).toBe(false);
    vi.advanceTimersByTime(5100);
    expect(($('.bubble.typing').parentElement as HTMLElement).hidden).toBe(true);
  });
});

describe('ui: composer', () => {
  let onSend: ReturnType<typeof vi.fn<(text: string) => void>>;
  let onTypingIntent: ReturnType<typeof vi.fn<(intent: 'typing' | 'stopped') => void>>;
  beforeEach(() => {
    onSend = vi.fn<(text: string) => void>();
    onTypingIntent = vi.fn<(intent: 'typing' | 'stopped') => void>();
    controller = mount(baseConfig, strings, { onSend, onTypingIntent });
    ($('.launcher')).click();
    controller.setView('chat');
  });

  function setText(s: string): void {
    const ta = $<HTMLTextAreaElement>('textarea');
    ta.value = s;
    ta.dispatchEvent(new Event('input'));
  }

  it('enables send once the user types and disables it when empty', () => {
    expect($<HTMLButtonElement>('.send').disabled).toBe(true);
    setText('hello');
    expect($<HTMLButtonElement>('.send').disabled).toBe(false);
  });

  it('caps typing at the 1000-char limit and disables send for a longer programmatic value', () => {
    expect($<HTMLTextAreaElement>('textarea').maxLength).toBe(1000);
    setText('x'.repeat(1001));
    expect($<HTMLButtonElement>('.send').disabled).toBe(true);
  });

  it('emits onSend on submit and clears the textarea', () => {
    setText('hi there');
    ($('.composer')).dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
    expect(onSend).toHaveBeenCalledWith('hi there', []);
    expect($<HTMLTextAreaElement>('textarea').value).toBe('');
  });

  it('does not emit onSend when the field is empty or only whitespace', () => {
    setText('   ');
    ($('.composer')).dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
    expect(onSend).not.toHaveBeenCalled();
  });

  it('emits onTypingIntent("typing") on input and "stopped" after idle', () => {
    vi.useFakeTimers();
    setText('hi');
    expect(onTypingIntent).toHaveBeenCalledWith('typing');
    vi.advanceTimersByTime(1000);
    expect(onTypingIntent).toHaveBeenCalledWith('stopped');
  });

  it('restores focus to the textarea after a send completes', () => {
    const ta = $<HTMLTextAreaElement>('textarea');
    ta.focus();
    controller!.setSending(true);
    expect(ta.disabled).toBe(true);
    controller!.setSending(false);
    expect(ta.disabled).toBe(false);
    expect(shadowRoot().activeElement).toBe(ta);
  });

  it('does not refocus the textarea while disconnected', () => {
    const ta = $<HTMLTextAreaElement>('textarea');
    controller!.setConnectionState('closed');
    const focusSpy = vi.spyOn(ta, 'focus');
    controller!.setSending(true);
    controller!.setSending(false);
    expect(ta.disabled).toBe(true);
    expect(focusSpy).not.toHaveBeenCalled();
  });

  it('sends on Enter, not on Shift+Enter', () => {
    setText('hi');
    const ta = $<HTMLTextAreaElement>('textarea');
    ta.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', cancelable: true, bubbles: true }));
    expect(onSend).toHaveBeenCalledWith('hi', []);
    onSend.mockClear();
    setText('hi2');
    ta.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', shiftKey: true, cancelable: true, bubbles: true }),
    );
    expect(onSend).not.toHaveBeenCalled();
  });
});

describe('ui: connection state banner', () => {
  beforeEach(() => {
    controller = mount(baseConfig, strings, { onSend: () => {}, onTypingIntent: () => {} });
    ($('.launcher')).click();
  });

  it('shows the reconnecting bar only after the grace period, then hides on connected', () => {
    vi.useFakeTimers();
    controller!.setConnectionState('reconnecting');
    expect(($('.status')).hidden).toBe(true);
    vi.advanceTimersByTime(1400);
    expect(($('.status')).hidden).toBe(true);
    vi.advanceTimersByTime(200);
    expect(($('.status')).hidden).toBe(false);
    expect($('.status').textContent).toMatch(/reconnect/i);
    controller!.setConnectionState('connected');
    expect(($('.status')).hidden).toBe(true);
  });

  it('never shows the bar when a reconnect succeeds within the grace period', () => {
    vi.useFakeTimers();
    controller!.setConnectionState('reconnecting');
    vi.advanceTimersByTime(800);
    controller!.setConnectionState('connecting');
    controller!.setConnectionState('connected');
    expect(($('.status')).hidden).toBe(true);
    vi.advanceTimersByTime(5000);
    expect(($('.status')).hidden).toBe(true);
  });

  it('keeps the grace clock running across reconnecting/connecting bounces', () => {
    vi.useFakeTimers();
    controller!.setConnectionState('reconnecting');
    vi.advanceTimersByTime(1000);
    controller!.setConnectionState('connecting');
    controller!.setConnectionState('reconnecting');
    expect(($('.status')).hidden).toBe(true);
    vi.advanceTimersByTime(600);
    expect(($('.status')).hidden).toBe(false);
  });

  it('shows the disconnected bar immediately on closed', () => {
    controller!.setConnectionState('closed');
    expect(($('.status')).hidden).toBe(false);
    expect($('.status').textContent).toMatch(/disconnect/i);
  });
});

describe('ui: product list component', () => {
  const source = { connectionId: 'conn_1', vendor: 'shopify', label: 'Nordic Supply' };

  function productMsg(items: unknown[]): ListedMessage {
    return msg({
      id: 'p1',
      role: 'agent',
      body: 'Three in that range:',
      components: [{ type: 'product_list', source, items }] as ListedMessage['components'],
    });
  }

  const fjell = {
    productRef: 'p1',
    title: 'Fjell Shell 3L',
    imageUrl: 'https://cdn.shopify.com/fjell.jpg',
    url: 'https://nordicsupply.test/p/fjell',
    currency: 'NOK',
    priceMin: '1890',
    priceMax: '1890',
  };

  beforeEach(() => {
    controller = mount(baseConfig, strings, { onSend: () => {}, onTypingIntent: () => {} });
    ($('.launcher')).click();
    controller.setView('chat');
  });

  it('renders each product as a card that links to its storefront page', () => {
    controller!.addMessages([
      productMsg([fjell, { ...fjell, productRef: 'p2', title: 'Storm Anorak', priceMin: '1450', priceMax: '1690' }]),
    ]);
    const cards = $$('.pcard');
    expect(cards).toHaveLength(2);
    expect($$('.pcard-name').map((el) => el.textContent)).toEqual(['Fjell Shell 3L', 'Storm Anorak']);
    const img = $<HTMLImageElement>('.pcard-shot');
    expect(img.tagName).toBe('IMG');
    expect(img.src).toBe('https://cdn.shopify.com/fjell.jpg');
    expect(img.getAttribute('loading')).toBe('lazy');
    const link = cards[0] as HTMLAnchorElement;
    expect(link.tagName).toBe('A');
    expect(link.href).toBe('https://nordicsupply.test/p/fjell');
    expect(link.rel).toContain('noopener');
    expect(link.target).toBe('_blank');
    expect(link.querySelector('.pcard-arrow')?.getAttribute('aria-hidden')).toBe('true');
    expect(link.textContent).not.toMatch(/↗/);
  });

  it('renders a verification button that opens the link in a new tab', () => {
    controller!.addMessages([
      msg({
        id: 'v1',
        role: 'agent',
        body: 'Please verify first.',
        components: [
          {
            type: 'verification',
            source,
            method: 'vipps',
            url: 'https://cases.example.com/verify/abc',
            expiresAt: null,
          },
        ],
      }),
    ]);
    const link = $<HTMLAnchorElement>('.verify');
    expect(link.textContent).toBe('Verify with Vipps');
    expect(link.href).toBe('https://cases.example.com/verify/abc');
    expect(link.target).toBe('_blank');
    expect(link.rel).toContain('noopener');
  });

  it('renders a single price when min equals max and a range when they differ', () => {
    controller!.addMessages([
      productMsg([fjell, { ...fjell, productRef: 'p2', priceMin: '1450', priceMax: '1690' }]),
    ]);
    const prices = $$('.pcard-price').map((el) => el.textContent ?? '');
    expect(prices[0]).not.toMatch(/–/);
    expect(prices[1]).toMatch(/–/);
  });

  it('falls back to a placeholder when the product has no image', () => {
    controller!.addMessages([productMsg([{ ...fjell, imageUrl: null }])]);
    expect($$('.pcard-shot-empty')).toHaveLength(1);
    expect(shadowRoot().querySelector('img.pcard-shot')).toBeNull();
  });

  it('swaps a broken image for the placeholder', () => {
    controller!.addMessages([productMsg([fjell])]);
    const img = $<HTMLImageElement>('img.pcard-shot');
    img.dispatchEvent(new Event('error'));
    expect(shadowRoot().querySelector('img.pcard-shot')).toBeNull();
    expect($$('.pcard-shot-empty')).toHaveLength(1);
  });

  it('renders a plain card without the link arrow when the product has no storefront url', () => {
    controller!.addMessages([productMsg([{ ...fjell, url: null }])]);
    expect($('.pcard').tagName).toBe('DIV');
    expect($$('.pcard-arrow')).toHaveLength(0);
  });

  it('lays the price over the product image rather than under the name', () => {
    controller!.addMessages([productMsg([fjell])]);
    const price = $('.pcard-price');
    expect(price.parentElement?.classList.contains('pcard-media')).toBe(true);
    expect(price.previousElementSibling?.classList.contains('pcard-shot')).toBe(true);
  });

  it('keeps the price over the placeholder when the image is missing', () => {
    controller!.addMessages([productMsg([{ ...fjell, imageUrl: null }])]);
    expect($('.pcard-media .pcard-price').textContent).not.toBe('');
  });

  it('gives the card its own borderless surface and darkens fill and arrow together on hover', () => {
    controller!.addMessages([productMsg([fjell])]);
    const css = $('style').textContent ?? '';
    expect(css).toMatch(/\.pcard \{[^}]*background:\s*var\(--munin-paper-deep\)/);
    expect(css).toMatch(/a\.pcard:hover \{[^}]*background:\s*var\(--munin-paper-deeper\)/);
    expect(/\.pcard \{([^}]*)\}/.exec(css)?.[1] ?? '').not.toMatch(/border:/);
    expect(css).toMatch(/a\.pcard:hover \.pcard-arrow,\s*a\.pcard:focus-visible \.pcard-arrow \{[^}]*stroke:\s*var\(--munin-ink\)/);
  });

  it('caps a long product name at three lines so one title cannot stretch the rail', () => {
    controller!.addMessages([productMsg([fjell])]);
    const css = $('style').textContent ?? '';
    expect(css).toMatch(/\.pcard-name \{[^}]*-webkit-line-clamp:\s*3/);
  });

  it('omits the price line when the product has no price', () => {
    controller!.addMessages([productMsg([{ ...fjell, priceMin: null, priceMax: null }])]);
    expect($$('.pcard-price')).toHaveLength(0);
  });

  it('renders only the card rail — no provenance or swipe chrome', () => {
    controller!.addMessages([productMsg([fjell, { ...fjell, productRef: 'p9' }])]);
    expect($$('.plist-rail')).toHaveLength(1);
    const rail = $('.plist-rail');
    expect(rail.children).toHaveLength(2);
    expect(shadowRoot().textContent).not.toContain('Nordic Supply');
  });

  it('marks the message row as app-bearing so the rail can bleed', () => {
    controller!.addMessages([productMsg([fjell])]);
    expect($('[data-message-id="p1"]').classList.contains('has-app')).toBe(true);
  });


  it('renders the product image square and uncropped so nothing is cut off', () => {
    controller!.addMessages([productMsg([fjell])]);
    const css = $('style').textContent ?? '';
    expect(css).toMatch(/\.pcard-shot\s*\{[^}]*aspect-ratio:\s*1 \/ 1/);
    expect(css).toMatch(/\.pcard-shot\s*\{[^}]*object-fit:\s*contain/);
    expect(css).toMatch(/\.pcard-shot\s*\{[^}]*background:\s*var\(--munin-shot\)/);
  });

  it('never renders components on an end-user message', () => {
    controller!.addMessages([
      msg({
        id: 'e1',
        role: 'end_user',
        body: 'mine',
        components: [{ type: 'product_list', source, items: [fjell] }] as ListedMessage['components'],
      }),
    ]);
    expect($$('.pcard')).toHaveLength(0);
  });

  it('renders nothing extra for a message without components', () => {
    controller!.addMessages([msg({ id: 'n1', role: 'agent', body: 'just text' })]);
    expect($$('.plist-rail')).toHaveLength(0);
    expect($('[data-message-id="n1"]').classList.contains('has-app')).toBe(false);
  });
});

describe('ui: font modes', () => {
  beforeEach(() => {
    document.getElementById('munin-widget-fonts')?.remove();
  });

  it('fonts=inherit adopts the page family on the host and every shadow node', () => {
    controller = mount(baseConfig, strings, { onSend: () => {}, onTypingIntent: () => {} });
    const host = document.querySelector<HTMLElement>('[data-munin-widget]')!;
    expect(host.style.fontFamily).toBe('inherit');
    const css = $('style').textContent ?? '';
    expect(css).toMatch(/:host\s*\{\s*font-family:\s*inherit/);
    expect(css).toMatch(/\.root,\s*\.root \*\s*\{\s*font-family:\s*inherit/);
  });

  it('fonts=inherit downloads no webfonts', () => {
    controller = mount(baseConfig, strings, { onSend: () => {}, onTypingIntent: () => {} });
    expect(document.getElementById('munin-widget-fonts')).toBeNull();
  });

  it('fonts=bundled keeps the designed sans/mono stack and registers the faces', () => {
    controller = mount({ ...baseConfig, fonts: 'bundled' }, strings, {
      onSend: () => {},
      onTypingIntent: () => {},
    });
    const host = document.querySelector<HTMLElement>('[data-munin-widget]')!;
    expect(host.style.fontFamily).toBe('');
    const css = $('style').textContent ?? '';
    expect(css).not.toMatch(/font-family:\s*inherit/);
    expect(css).toMatch(/--munin-sans:\s*'Munin Sans'/);
    expect(css).toMatch(/--munin-mono:\s*'Munin Mono'/);
    expect(css).not.toMatch(/--munin-serif/);
    expect(document.getElementById('munin-widget-fonts')).not.toBeNull();
  });
});

describe('ui: launcher colors', () => {
  function root(): HTMLElement {
    return $('.root');
  }

  it('leaves the launcher on the default ink bubble when no color is given', () => {
    controller = mount(baseConfig, strings, { onSend: () => {}, onTypingIntent: () => {} });
    expect(root().style.getPropertyValue('--munin-launcher')).toBe('');
    expect(root().style.getPropertyValue('--munin-launcher-fg')).toBe('');
  });

  it('paints the launcher bubble and picks a readable icon color for it', () => {
    controller = mount({ ...baseConfig, launcherColor: '#6E2BD9' }, strings, {
      onSend: () => {},
      onTypingIntent: () => {},
    });
    expect(root().style.getPropertyValue('--munin-launcher')).toBe('#6E2BD9');
    expect(root().style.getPropertyValue('--munin-launcher-fg')).toBe('#FFFFFF');
  });

  it('flips the icon to ink on a light launcher bubble', () => {
    controller = mount({ ...baseConfig, launcherColor: '#FFE066' }, strings, {
      onSend: () => {},
      onTypingIntent: () => {},
    });
    expect(root().style.getPropertyValue('--munin-launcher-fg')).toBe('#0D0D0D');
  });

  it('an explicit icon color wins over the readable default', () => {
    controller = mount(
      { ...baseConfig, launcherColor: '#6E2BD9', launcherIconColor: '#FFE066' },
      strings,
      { onSend: () => {}, onTypingIntent: () => {} },
    );
    expect(root().style.getPropertyValue('--munin-launcher-fg')).toBe('#FFE066');
  });

  it('leaves the unread badge on the theme color over the default launcher', () => {
    controller = mount(baseConfig, strings, { onSend: () => {}, onTypingIntent: () => {} });
    expect(root().style.getPropertyValue('--munin-badge')).toBe('');
    expect(root().style.getPropertyValue('--munin-badge-fg')).toBe('');
  });

  it('inverts the unread badge when a dark theme color would vanish into the default ink launcher', () => {
    controller = mount({ ...baseConfig, themeColor: '#0B1F3A' }, strings, {
      onSend: () => {},
      onTypingIntent: () => {},
    });
    expect(root().style.getPropertyValue('--munin-badge')).toBe('#FFFFFF');
    expect(root().style.getPropertyValue('--munin-badge-fg')).toBe('#0D0D0D');
  });

  it('rings a filled control only in the scheme where the theme color melts into the panel', () => {
    const ring = (name: string): string =>
      document.querySelector<HTMLElement>('[data-munin-widget]')!.style.getPropertyValue(name);
    controller = mount({ ...baseConfig, themeColor: '#FFE066' }, strings, {
      onSend: () => {},
      onTypingIntent: () => {},
    });
    expect(ring('--munin-fill-ring-light')).toMatch(/^#[0-9A-F]{6}$/i);
    expect(ring('--munin-fill-ring-dark')).toBe('transparent');
    controller.destroy();
    controller = mount({ ...baseConfig, themeColor: '#0B1F3A' }, strings, {
      onSend: () => {},
      onTypingIntent: () => {},
    });
    expect(ring('--munin-fill-ring-light')).toBe('transparent');
    expect(ring('--munin-fill-ring-dark')).toMatch(/^#[0-9A-F]{6}$/i);
    controller.destroy();
    controller = mount({ ...baseConfig, themeColor: '#0059DE' }, strings, {
      onSend: () => {},
      onTypingIntent: () => {},
    });
    expect(ring('--munin-fill-ring-light')).toBe('transparent');
    expect(ring('--munin-fill-ring-dark')).toBe('transparent');
  });

  it('inverts the unread badge against a custom launcher so it never blends into a launcher that shares the theme color', () => {
    controller = mount(
      { ...baseConfig, themeColor: '#4577F6', launcherColor: '#4577F6' },
      strings,
      { onSend: () => {}, onTypingIntent: () => {} },
    );
    expect(root().style.getPropertyValue('--munin-badge')).toBe('#0D0D0D');
    expect(root().style.getPropertyValue('--munin-badge-fg')).toBe('#4577F6');
  });

  it('floors the badge count to text contrast when an explicit icon color sits close to the launcher', () => {
    controller = mount(
      { ...baseConfig, launcherColor: '#6E2BD9', launcherIconColor: '#8F6AE8' },
      strings,
      { onSend: () => {}, onTypingIntent: () => {} },
    );
    expect(root().style.getPropertyValue('--munin-badge')).toBe('#8F6AE8');
    expect(root().style.getPropertyValue('--munin-badge-fg')).toBe('#210D41');
  });

  it('nudges a mid-tone theme darker on filled surfaces so their text flips to paper', () => {
    controller = mount({ ...baseConfig, themeColor: '#4577F6' }, strings, {
      onSend: () => {},
      onTypingIntent: () => {},
    });
    expect(root().style.getPropertyValue('--munin-theme')).toBe('#4577F6');
    expect(root().style.getPropertyValue('--munin-theme-fill')).toBe('#416FE6');
    expect(root().style.getPropertyValue('--munin-theme-fg')).toBe('#FFFFFF');
  });

  it('recolors only the icon when just an icon color is given', () => {
    controller = mount({ ...baseConfig, launcherIconColor: '#FFE066' }, strings, {
      onSend: () => {},
      onTypingIntent: () => {},
    });
    expect(root().style.getPropertyValue('--munin-launcher')).toBe('');
    expect(root().style.getPropertyValue('--munin-launcher-fg')).toBe('#FFE066');
  });

  it('keeps text on theme-colored surfaces readable when the theme is light', () => {
    controller = mount({ ...baseConfig, themeColor: '#FFE066' }, strings, {
      onSend: () => {},
      onTypingIntent: () => {},
    });
    expect(root().style.getPropertyValue('--munin-theme-fg')).toBe('#0D0D0D');
  });
});

describe('ui: header color', () => {
  function root(): HTMLElement {
    return $('.root');
  }

  it('leaves the header on the default chrome when no color is given', () => {
    controller = mount(baseConfig, strings, { onSend: () => {}, onTypingIntent: () => {} });
    expect(root().style.getPropertyValue('--munin-header')).toBe('');
    expect(root().style.getPropertyValue('--munin-header-fg')).toBe('');
  });

  it('paints the header bar and picks a readable text/icon color for it', () => {
    controller = mount({ ...baseConfig, headerColor: '#6E2BD9' }, strings, {
      onSend: () => {},
      onTypingIntent: () => {},
    });
    expect(root().style.getPropertyValue('--munin-header')).toBe('#6E2BD9');
    expect(root().style.getPropertyValue('--munin-header-fg')).toBe('#FFFFFF');
  });

  it('flips the header text to ink on a light header color', () => {
    controller = mount({ ...baseConfig, headerColor: '#FFE066' }, strings, {
      onSend: () => {},
      onTypingIntent: () => {},
    });
    expect(root().style.getPropertyValue('--munin-header-fg')).toBe('#0D0D0D');
  });
});

describe('ui: color scheme', () => {
  function host(): HTMLElement {
    return document.querySelector('[data-munin-widget]')!;
  }

  it('defaults to data-scheme="auto"', () => {
    controller = mount(baseConfig, strings, { onSend: () => {}, onTypingIntent: () => {} });
    expect(host().getAttribute('data-scheme')).toBe('auto');
  });

  it('reflects an explicit dark or light scheme onto the host', () => {
    controller = mount({ ...baseConfig, colorScheme: 'dark' }, strings, {
      onSend: () => {},
      onTypingIntent: () => {},
    });
    expect(host().getAttribute('data-scheme')).toBe('dark');
    controller.destroy();

    controller = mount({ ...baseConfig, colorScheme: 'light' }, strings, {
      onSend: () => {},
      onTypingIntent: () => {},
    });
    expect(host().getAttribute('data-scheme')).toBe('light');
  });

  it('ships dark-mode variable overrides in the stylesheet', () => {
    controller = mount(baseConfig, strings, { onSend: () => {}, onTypingIntent: () => {} });
    const css = $('style').textContent ?? '';
    expect(css).toMatch(/:host\(\[data-scheme='dark'\]\)/);
    expect(css).toMatch(/prefers-color-scheme:\s*dark/);
  });

  it('declares color-scheme on .root, never on bare :host, which the host inline all:initial would override', () => {
    controller = mount(baseConfig, strings, { onSend: () => {}, onTypingIntent: () => {} });
    const css = $('style').textContent ?? '';
    const hostBlock = /:host \{([^}]*)\}/.exec(css)?.[1] ?? '';
    expect(hostBlock).not.toBe('');
    expect(hostBlock).not.toMatch(/color-scheme/);
    expect(css).toMatch(/\.root \{[^}]*color-scheme:\s*light/);
    expect(css).toMatch(/:host\(\[data-scheme='dark'\]\) \.root \{\s*color-scheme:\s*dark/);
    expect(css).toMatch(/:host\(\[data-scheme='auto'\]\) \.root \{\s*color-scheme:\s*dark/);
  });

  it('keeps on-chrome danger and the product image tile out of the scheme-flipped palette', () => {
    controller = mount(baseConfig, strings, { onSend: () => {}, onTypingIntent: () => {} });
    const css = $('style').textContent ?? '';
    const dark = /:host\(\[data-scheme='dark'\]\) \{([^}]*)\}/.exec(css)?.[1] ?? '';
    expect(dark).not.toBe('');

    expect(css).toMatch(/--munin-chrome-danger:\s*#FF5570/);
    expect(dark).not.toMatch(/--munin-chrome-danger/);
    expect(css).not.toMatch(/#B91C1C; animation: none/);
    expect(css).toMatch(/\.voice-banner\[data-state='error'\][^\n]*var\(--munin-chrome-danger\)/);
    expect(css).toMatch(/\.voice-call\[data-state='error'\][^\n]*var\(--munin-chrome-danger\)/);

    expect(css).toMatch(/\.pcard-shot \{[^}]*background:\s*var\(--munin-shot\)/);
    expect(css).toMatch(/--munin-shot:\s*#FFFFFF/);
    expect(dark).toMatch(/--munin-shot:\s*#E5E5E5/);
  });

  it('gives the panel edge a token so dark mode can invert it', () => {
    controller = mount(baseConfig, strings, { onSend: () => {}, onTypingIntent: () => {} });
    const css = $('style').textContent ?? '';
    expect(css).toMatch(/inset 0 0 0 1px var\(--munin-edge\)/);
    expect(css).toMatch(/--munin-edge:\s*rgba\(13, 13, 13, 0\.08\)/);
    expect(css).toMatch(/--munin-edge:\s*rgba\(229, 229, 229, 0\.11\)/);
  });
});

describe('ui: open/close/isOpen', () => {
  it('tracks open state through open() and close()', () => {
    controller = mount(baseConfig, strings, { onSend: () => {}, onTypingIntent: () => {} });
    expect(controller.isOpen()).toBe(false);
    controller.open();
    expect(controller.isOpen()).toBe(true);
    controller.close();
    expect(controller.isOpen()).toBe(false);
  });

  it('reflects open state via the launcher/panel visibility', () => {
    controller = mount(baseConfig, strings, { onSend: () => {}, onTypingIntent: () => {} });
    controller.open();
    expect(($('.panel')).hidden).toBe(false);
    expect(($('.launcher')).hidden).toBe(true);
  });
});

describe('ui: powered-by credit links', () => {
  function creditAnchors(): HTMLAnchorElement[] {
    controller = mount(baseConfig, strings, { onSend: () => {}, onTypingIntent: () => {} });
    const anchors = $$('.footer-credit a, .welcome-eyebrow a') as HTMLAnchorElement[];
    expect(anchors.length).toBe(2);
    return anchors;
  }

  it('marks the credit links nofollow so a site-wide widget link is never a link scheme', () => {
    for (const a of creditAnchors()) {
      const rel = (a.getAttribute('rel') ?? '').split(/\s+/);
      expect(rel).toContain('nofollow');
      expect(rel).toContain('noopener');
    }
  });

  it('omits noreferrer so widget clicks arrive with a referrer host instead of as direct traffic', () => {
    for (const a of creditAnchors()) {
      expect(a.getAttribute('rel')).not.toContain('noreferrer');
    }
  });

  it('tags the credit href with UTM params the tracker reads', () => {
    for (const a of creditAnchors()) {
      const url = new URL(a.getAttribute('href')!);
      expect(url.origin).toBe('https://www.getmunin.com');
      expect(url.searchParams.get('utm_source')).toBe('widget');
      expect(url.searchParams.get('utm_medium')).toBe('referral');
      expect(url.searchParams.get('utm_campaign')).toBe('powered_by');
    }
  });
});

describe('ui: nudge', () => {
  it('shows the nudge text, labelled by the org name, with a badge of 1', () => {
    controller = mount({ ...baseConfig, title: 'Acme' }, strings, {
      onSend: () => {},
      onTypingIntent: () => {},
    });
    expect(($('.nudge')).hidden).toBe(true);
    controller.showNudge('Got a question?');
    expect(($('.nudge')).hidden).toBe(false);
    expect($('.nudge-text').textContent).toBe('Got a question?');
    expect($('.nudge').getAttribute('aria-label')).toBe('Acme');
    expect($('.launcher-badge').textContent).toBe('1');
    expect(controller.isNudgeVisible()).toBe(true);
  });

  it('paints an explicit nudge color with a contrasting text color', () => {
    controller = mount({ ...baseConfig, nudgeColor: '#0F1419' }, strings, {
      onSend: () => {},
      onTypingIntent: () => {},
    });
    const root = $('.root');
    expect(root.style.getPropertyValue('--munin-nudge-bg')).toBe('#0F1419');
    expect(root.style.getPropertyValue('--munin-nudge-fg')).not.toBe('');
  });

  it('leaves the nudge on the theme tint when no color is set', () => {
    controller = mount(baseConfig, strings, { onSend: () => {}, onTypingIntent: () => {} });
    expect($('.root').style.getPropertyValue('--munin-nudge-bg')).toBe('');
  });

  it('lets real unread messages win over the nudge badge', () => {
    controller = mount(baseConfig, strings, { onSend: () => {}, onTypingIntent: () => {} });
    controller.showNudge('Hi');
    controller.setLauncherUnread(3);
    expect($('.launcher-badge').textContent).toBe('3');
    controller.setLauncherUnread(0);
    expect($('.launcher-badge').textContent).toBe('1');
  });

  it('dismisses on the close button, clears the badge and reports it', () => {
    const onNudgeDismiss = vi.fn();
    controller = mount(baseConfig, strings, {
      onSend: () => {},
      onTypingIntent: () => {},
      onNudgeDismiss,
    });
    controller.showNudge('Hi');
    ($('.nudge-close')).click();
    expect(($('.nudge')).hidden).toBe(true);
    expect(($('.launcher-badge')).hidden).toBe(true);
    expect(onNudgeDismiss).toHaveBeenCalledTimes(1);
  });

  it('hands the typed text to onNudgeSend and hides the nudge', () => {
    const onNudgeSend = vi.fn();
    controller = mount(baseConfig, strings, {
      onSend: () => {},
      onTypingIntent: () => {},
      onNudgeSend,
    });
    controller.showNudge('Hi');
    const input = $<HTMLInputElement>('.nudge-input');
    input.value = '  Where is my order?  ';
    $<HTMLFormElement>('.nudge-form').dispatchEvent(new Event('submit', { cancelable: true }));
    expect(onNudgeSend).toHaveBeenCalledWith('Where is my order?');
    expect(controller.isNudgeVisible()).toBe(false);
  });

  it('ignores a blank submit', () => {
    const onNudgeSend = vi.fn();
    controller = mount(baseConfig, strings, {
      onSend: () => {},
      onTypingIntent: () => {},
      onNudgeSend,
    });
    controller.showNudge('Hi');
    $<HTMLFormElement>('.nudge-form').dispatchEvent(new Event('submit', { cancelable: true }));
    expect(onNudgeSend).not.toHaveBeenCalled();
    expect(controller.isNudgeVisible()).toBe(true);
  });

  it('opens the panel when the message is clicked and hides the nudge', () => {
    controller = mount(baseConfig, strings, { onSend: () => {}, onTypingIntent: () => {} });
    controller.showNudge('Hi');
    ($('.nudge-message')).click();
    expect(controller.isOpen()).toBe(true);
    expect(controller.isNudgeVisible()).toBe(false);
  });

  it('never shows over an open panel', () => {
    controller = mount(baseConfig, strings, { onSend: () => {}, onTypingIntent: () => {} });
    controller.open();
    controller.showNudge('Hi');
    expect(controller.isNudgeVisible()).toBe(false);
  });

  describe('on scroll', () => {
    const origMatchMedia = window.matchMedia;

    function scrollTo(y: number): void {
      Object.defineProperty(window, 'scrollY', { value: y, configurable: true });
      window.dispatchEvent(new Event('scroll'));
    }

    afterEach(() => {
      window.matchMedia = origMatchMedia;
      Object.defineProperty(window, 'scrollY', { value: 0, configurable: true });
    });

    it('steps aside on a phone once the visitor scrolls most of a screen, without reporting a dismissal', () => {
      window.matchMedia = vi.fn().mockReturnValue({ matches: true });
      Object.defineProperty(window, 'innerHeight', { value: 700, configurable: true });
      const onNudgeDismiss = vi.fn();
      controller = mount(baseConfig, strings, {
        onSend: () => {},
        onTypingIntent: () => {},
        onNudgeDismiss,
      });
      controller.showNudge('Hi');
      scrollTo(200);
      expect(controller.isNudgeVisible()).toBe(true);
      scrollTo(500);
      expect(controller.isNudgeVisible()).toBe(false);
      expect(($('.launcher-badge')).hidden).toBe(true);
      expect(onNudgeDismiss).not.toHaveBeenCalled();
    });

    it('stays put on larger viewports', () => {
      window.matchMedia = vi.fn().mockReturnValue({ matches: false });
      controller = mount(baseConfig, strings, { onSend: () => {}, onTypingIntent: () => {} });
      controller.showNudge('Hi');
      scrollTo(5000);
      expect(controller.isNudgeVisible()).toBe(true);
    });
  });
});

describe('ui: keyboard and screen-reader support', () => {
  const past: ConversationSummary[] = [
    {
      id: 'a',
      sessionId: 's1',
      title: 'Order 1042',
      preview: 'On its way',
      status: 'snoozed',
      handedOver: false,
      lastMessageAt: '2026-01-01T00:00:00Z',
    },
  ];
  const withImage = msg({
    id: 'm1',
    role: 'end_user',
    body: 'See this',
    attachments: [
      {
        id: 'at1',
        name: 'jacket.png',
        mime: 'image/png',
        sizeBytes: 10,
        width: 100,
        height: 100,
        deleted: false,
        url: 'https://cdn.example/jacket.png',
        thumbnailUrl: 'https://cdn.example/jacket-thumb.png',
      },
    ],
  });

  function mountWith(config: Partial<WidgetConfig> = {}, locale = strings): UiController {
    controller = mount({ ...baseConfig, ...config }, locale, {
      onSend: () => {},
      onTypingIntent: () => {},
    });
    return controller;
  }

  function press(key: string, init: KeyboardEventInit = {}): KeyboardEvent {
    const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init });
    (shadowRoot().activeElement ?? $('.root')).dispatchEvent(event);
    return event;
  }

  function matchViewport(matches: boolean): void {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches,
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
  }

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('tags the host with the locale so a screen reader switches voice for the widget', () => {
    mountWith({ locale: 'nb' }, nb);
    expect(document.querySelector('[data-munin-widget]')?.getAttribute('lang')).toBe('nb');
  });

  it('moves focus to the start button when the panel opens on the welcome screen', () => {
    const c = mountWith();
    c.setPastConversations(past);
    $('.launcher').focus();
    $('.launcher').click();
    expect(shadowRoot().activeElement).toBe($('.cta'));
  });

  it('hands focus back to the launcher when the panel closes', () => {
    const c = mountWith();
    c.setPastConversations(past);
    $('.launcher').click();
    $('[data-act="close"]').click();
    expect(shadowRoot().activeElement).toBe($('.launcher'));
  });

  it('leaves focus alone when the panel is closed from outside the widget', () => {
    const outside = document.createElement('button');
    document.body.appendChild(outside);
    const c = mountWith();
    c.open();
    outside.focus();
    c.close();
    expect(document.activeElement).toBe(outside);
  });

  it('keeps focus in the panel when Back returns to the welcome screen', () => {
    const c = mountWith();
    c.setPastConversations(past);
    $('.launcher').click();
    c.setView('chat');
    $('.back-btn').focus();
    $('.back-btn').click();
    expect(shadowRoot().activeElement).toBe($('.cta'));
  });

  it('closes the panel on Escape and swallows the key so the page does not react too', () => {
    const c = mountWith();
    const onPageKey = vi.fn();
    document.addEventListener('keydown', onPageKey);
    $('.launcher').click();
    const event = press('Escape');
    document.removeEventListener('keydown', onPageKey);
    expect(c.isOpen()).toBe(false);
    expect(event.defaultPrevented).toBe(true);
    expect(onPageKey).not.toHaveBeenCalled();
  });

  it('opens the image viewer as a named dialog, focuses Close, and returns focus to the thumbnail', () => {
    const c = mountWith();
    $('.launcher').click();
    c.addMessages([withImage]);
    const thumb = $('.msg-att');
    thumb.click();
    const lightbox = $('.lightbox');
    expect(lightbox.hidden).toBe(false);
    expect(lightbox.getAttribute('role')).toBe('dialog');
    expect(lightbox.getAttribute('aria-label')).toBe('jacket.png');
    expect(shadowRoot().activeElement).toBe($('.lightbox-close'));
    press('Escape');
    expect(lightbox.hidden).toBe(true);
    expect(c.isOpen()).toBe(true);
    expect(shadowRoot().activeElement).toBe(thumb);
  });

  it('holds Tab on the Close button while the image viewer is open', () => {
    const c = mountWith();
    $('.launcher').click();
    c.addMessages([withImage]);
    $('.msg-att').click();
    const event = press('Tab');
    expect(event.defaultPrevented).toBe(true);
    expect(shadowRoot().activeElement).toBe($('.lightbox-close'));
  });

  it('marks the panel modal and wraps Tab inside it when it covers the screen', () => {
    matchViewport(true);
    const c = mountWith();
    c.setPastConversations(past);
    $('.launcher').click();
    expect($('.panel').getAttribute('aria-modal')).toBe('true');
    const lastStop = $('.welcome .footer-credit a');
    lastStop.focus();
    press('Tab');
    expect(shadowRoot().activeElement).toBe($('[data-act="close"]'));
    press('Tab', { shiftKey: true });
    expect(shadowRoot().activeElement).toBe(lastStop);
  });

  it('lets Tab leave the panel when it floats over the page', () => {
    matchViewport(false);
    const c = mountWith();
    c.setPastConversations(past);
    $('.launcher').click();
    expect($('.panel').hasAttribute('aria-modal')).toBe(false);
    $('.past-row').focus();
    expect(press('Tab').defaultPrevented).toBe(false);
  });

  it('puts the unread count in the launcher name and takes it out again', () => {
    const c = mountWith();
    c.setLauncherUnread(3);
    expect($('.launcher').getAttribute('aria-label')).toBe('Open chat, 3 unread');
    expect($('.launcher-badge').getAttribute('aria-hidden')).toBe('true');
    c.setLauncherUnread(0);
    expect($('.launcher').getAttribute('aria-label')).toBe('Open chat');
  });

  it('names the email field and ties a save failure to it', () => {
    const c = mountWith();
    $('.launcher').click();
    c.showEmailCard();
    const input = $<HTMLInputElement>('.card-form input');
    expect(input.getAttribute('aria-label')).toBe('Email address');
    c.setEmailFailed();
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(input.getAttribute('aria-describedby')).toBe($('.card-error').id);
    input.value = 'kari@example.com';
    $('.card-form').dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
    expect(input.hasAttribute('aria-invalid')).toBe(false);
    expect(input.hasAttribute('aria-describedby')).toBe(false);
  });

  it('writes the conversation status in the widget language', () => {
    const c = mountWith({ locale: 'nb' }, nb);
    c.setPastConversations(past);
    expect($('.past-row .tag').textContent).toBe('Utsatt');
  });

  it('announces typing through a status region that always exists', () => {
    const c = mountWith();
    $('.launcher').click();
    const status = $('.typing-status');
    expect(status.getAttribute('role')).toBe('status');
    expect(status.textContent).toBe('');
    c.setAgentTyping(true);
    expect(status.textContent).toBe('Agent is typing');
    expect($('.bubble.typing').parentElement?.getAttribute('aria-hidden')).toBe('true');
    c.setAgentTyping(false);
    expect(status.textContent).toBe('');
  });

  it('names each call control by its visible text', () => {
    mountWith();
    for (const selector of ['.voice-trigger', '.voice-banner', '.voice-call-min', '.voice-call-btn-end', '.nudge-message']) {
      expect($(selector).hasAttribute('aria-label'), selector).toBe(false);
    }
    expect($('.voice-mute-btn').hasAttribute('aria-pressed')).toBe(false);
    expect($('.voice-call-status-label').getAttribute('role')).toBe('status');
  });

  it('moves focus between the call screen and its banner as the call is minimised and resumed', () => {
    const c = mountWith();
    $('.launcher').click();
    c.setVoiceAvailable(true);
    $('.voice-trigger').focus();
    c.setVoiceState('connecting');
    expect(shadowRoot().activeElement).toBe($('.voice-call-min'));
    press('Escape');
    expect($('.voice-call').hidden).toBe(true);
    expect(shadowRoot().activeElement).toBe($('.voice-banner'));
    $('.voice-banner').click();
    expect(shadowRoot().activeElement).toBe($('.voice-call-min'));
    c.setVoiceState('idle');
    expect(shadowRoot().activeElement).toBe($('.voice-trigger'));
  });

  it('dismisses the nudge on Escape and reports it like the close button', () => {
    const onNudgeDismiss = vi.fn();
    controller = mount(baseConfig, strings, {
      onSend: () => {},
      onTypingIntent: () => {},
      onNudgeDismiss,
    });
    controller.showNudge('Need a hand?');
    $('.nudge-input').focus();
    press('Escape');
    expect(controller.isNudgeVisible()).toBe(false);
    expect(onNudgeDismiss).toHaveBeenCalledTimes(1);
    expect(shadowRoot().activeElement).toBe($('.launcher'));
  });
});

describe('ui: layout that holds while content loads', () => {
  const photo = (id: string, width: number | null, height: number | null) =>
    msg({
      id,
      role: 'end_user',
      body: 'See this',
      attachments: [
        {
          id: `att-${id}`,
          name: 'jacket.png',
          mime: 'image/png',
          sizeBytes: 10,
          width,
          height,
          deleted: false,
          url: 'https://cdn.example/jacket.png',
          thumbnailUrl: 'https://cdn.example/jacket-thumb.png',
        },
      ],
    });

  const teammate = {
    id: 'a',
    subject: 'Rain shells',
    status: 'open',
    handedOver: true,
    assigneeName: 'Kari Nordmann',
    agentName: 'Munin',
    contactEmail: null,
  };

  function openChat(): UiController {
    controller = mount(baseConfig, strings, { onSend: () => {}, onTypingIntent: () => {} });
    $('.launcher').click();
    return controller;
  }

  function fakeScrollHeight(el: HTMLElement, height: number): void {
    Object.defineProperty(el, 'scrollHeight', { configurable: true, value: height });
    Object.defineProperty(el, 'clientHeight', { configurable: true, value: 300 });
  }

  it('reserves the thumbnail box from the known image size so the list does not jump on load', () => {
    const c = openChat();
    c.addMessages([photo('wide', 640, 480), photo('small', 90, 60), photo('unknown', null, null)]);
    const [wide, small, unknown] = $$('.msg-att img');
    expect([wide!.getAttribute('width'), wide!.getAttribute('height')]).toEqual(['180', '135']);
    expect([small!.getAttribute('width'), small!.getAttribute('height')]).toEqual(['90', '60']);
    expect(unknown!.hasAttribute('width')).toBe(false);
  });

  it('follows the bottom when an image finishes loading under the newest message', () => {
    const c = openChat();
    c.addMessages([photo('a', null, null)]);
    const list = $('.messages');
    fakeScrollHeight(list, 900);
    $('.msg-att img').dispatchEvent(new Event('load'));
    expect(list.scrollTop).toBe(900);
  });

  it('leaves the list where it is when the visitor has scrolled up to read', () => {
    const c = openChat();
    c.addMessages([photo('a', null, null)]);
    const list = $('.messages');
    fakeScrollHeight(list, 900);
    list.scrollTop = 600;
    list.dispatchEvent(new Event('scroll'));
    list.scrollTop = 200;
    list.dispatchEvent(new Event('scroll'));
    fakeScrollHeight(list, 1200);
    $('.msg-att img').dispatchEvent(new Event('load'));
    expect(list.scrollTop).toBe(200);
  });

  it('splits the teammate line so the reply time can drop off instead of wrapping', () => {
    const c = openChat();
    c.setConversation(teammate);
    expect($('.chat-sub-lead').textContent).toBe('Kari Nordmann');
    expect($('.chat-sub-rest').textContent).toBe(' · typically replies in a few minutes');
    c.setConversation({ ...teammate, handedOver: false, assigneeName: null });
    expect($('.chat-sub-lead').textContent).toBe('Online now');
    expect($$('.chat-sub-rest')).toHaveLength(0);
  });

  it('says how replies arrive once on the welcome screen', () => {
    controller = mount(baseConfig, strings, { onSend: () => {}, onTypingIntent: () => {} });
    expect($$('.welcome-status')).toHaveLength(0);
    expect($('.cta-sub').textContent).toBe("We'll get an agent on it right away.");
  });

  it('shows the voice explainer only while the call connects', () => {
    const c = openChat();
    c.setVoiceState('connecting');
    expect($('.voice-call-hint').hidden).toBe(false);
    c.setVoiceState('listening');
    expect($('.voice-call-hint').hidden).toBe(true);
  });

  it('puts the initials of whoever is on the call in the avatar, and the mark when nobody is named', () => {
    const c = openChat();
    c.setVoiceCallWho('Kari Nordmann');
    expect($('.voice-call-avatar').textContent).toBe('KN');
    expect($('.voice-call-avatar').classList.contains('initials')).toBe(true);
    c.setVoiceCallWho('Munin');
    expect($('.voice-call-avatar').textContent).toBe('M');
    c.setVoiceCallWho('');
    expect($('.voice-call-avatar').querySelector('svg')).not.toBeNull();
    expect($('.voice-call-avatar').classList.contains('initials')).toBe(false);
  });
});
