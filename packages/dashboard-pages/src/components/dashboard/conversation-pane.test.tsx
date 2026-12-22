import { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen } from '@testing-library/react';
import { renderWithProviders } from '../../test/render';
import {
  VIEWER_USER_ID,
  makeDetail,
  makeDraft,
  makeItem,
  makeMessage,
  stubController,
} from '../../test/inbox-fixtures';
import { ConversationPane } from './conversation-pane';
import type { QueueController } from './conversation-queue';
import type { ConversationDetail } from './inbox-types';

vi.mock('../../i18n-navigation', () => ({ Link: () => null }));

const DRAFT_A = 'Your order shipped on Tuesday.';
const DRAFT_B = 'We refunded the duplicate charge.';

function detailWithDraft(id: string, body: string): ConversationDetail {
  return makeDetail(id, {
    messages: [
      makeMessage({ id: `${id}_m1`, conversationId: id }),
      makeDraft(id, `${id}_draft`, body),
    ],
  });
}

function pane(id: string, detail: ConversationDetail, controller: QueueController) {
  return (
    <ConversationPane
      selectedId={id}
      item={makeItem(id)}
      detail={detail}
      controller={controller}
      viewerUserId={VIEWER_USER_ID}
    />
  );
}

function replyBox(): HTMLTextAreaElement {
  return screen.getByPlaceholderText<HTMLTextAreaElement>(
    'Write the reply to Ada Customer — or a rough note, and ask for a draft…',
  );
}

function discardEditsButton(): HTMLElement | null {
  return screen.queryByRole('button', { name: 'Discard' });
}

function draftStatus(): string | null {
  return screen.queryByRole('status')?.textContent ?? null;
}

function replyFrame(): HTMLElement {
  return replyBox().parentElement!.parentElement!;
}

function failureBlocks(): HTMLElement[] {
  return screen.queryAllByRole('alert');
}

function retrySendButtons(): HTMLElement[] {
  return screen.queryAllByRole('button', { name: 'Retry send' });
}

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('ConversationPane composer', () => {
  it('seeds the composer from the draft and offers approve-and-send', () => {
    renderWithProviders(pane('conv_a', detailWithDraft('conv_a', DRAFT_A), stubController()));

    expect(replyBox().value).toBe(DRAFT_A);
    expect(screen.getByRole('button', { name: 'Approve & send' })).toBeTruthy();
    expect(draftStatus()).toBe('Draft·Reject');
    expect(replyFrame().className).toContain('bg-agent-tint');
    expect(replyBox().readOnly).toBe(false);
    expect(discardEditsButton()).toBeNull();
  });

  it('rejecting the draft from its label hands back the note it was drafted from', async () => {
    const rejectDraft = vi.fn(() => Promise.resolve());
    const draft = makeDraft('conv_a', 'conv_a_draft', DRAFT_A);
    draft.metadata = { kind: 'draft_reply', note: 'Say it shipped Tuesday.' };
    const detail = makeDetail('conv_a', {
      messages: [makeMessage({ id: 'conv_a_m1', conversationId: 'conv_a' }), draft],
    });
    renderWithProviders(pane('conv_a', detail, stubController({ rejectDraft })));

    fireEvent.click(screen.getByRole('button', { name: 'Reject draft' }));
    await act(() => Promise.resolve());

    expect(rejectDraft).toHaveBeenCalledWith('conv_a');
    expect(replyBox().value).toBe('Say it shipped Tuesday.');
  });

  it('reopening a conversation with a cached draft seeds the composer and is not dirty', () => {
    const controller = stubController();
    const { rerender } = renderWithProviders(
      pane('conv_a', detailWithDraft('conv_a', DRAFT_A), controller),
    );
    expect(replyBox().value).toBe(DRAFT_A);

    rerender(pane('conv_b', detailWithDraft('conv_b', DRAFT_B), controller));

    expect(replyBox().value).toBe(DRAFT_B);
    expect(discardEditsButton()).toBeNull();
    expect(screen.getByRole('button', { name: 'Approve & send' })).toBeTruthy();
  });

  it('typing then switching conversations does not carry dirty across', () => {
    const controller = stubController();
    const { rerender } = renderWithProviders(pane('conv_a', makeDetail('conv_a'), controller));

    fireEvent.change(replyBox(), { target: { value: 'half-written operator reply' } });
    expect(replyBox().value).toBe('half-written operator reply');

    rerender(pane('conv_b', detailWithDraft('conv_b', DRAFT_B), controller));

    expect(replyBox().value).toBe(DRAFT_B);
    expect(discardEditsButton()).toBeNull();
  });

  it('a send failure stays on its own conversation when you switch away and back', () => {
    const controller = stubController({
      actionError: {
        type: 'send',
        conversationId: 'conv_a',
        message: 'conv_send_failed: the relay refused it',
        code: 'conv_send_failed',
        attempt: 2,
      },
    });
    const { rerender } = renderWithProviders(
      pane('conv_a', makeDetail('conv_a'), controller),
    );

    expect(failureBlocks().length).toBeGreaterThan(0);
    for (const block of failureBlocks()) {
      expect(block.textContent).toContain('conv_send_failed: the relay refused it (2)');
    }
    expect(retrySendButtons().length).toBeGreaterThan(0);

    rerender(pane('conv_b', detailWithDraft('conv_b', DRAFT_B), controller));

    expect(failureBlocks()).toHaveLength(0);
    expect(retrySendButtons()).toHaveLength(0);

    rerender(pane('conv_a', makeDetail('conv_a'), controller));

    expect(failureBlocks().length).toBeGreaterThan(0);
  });

  it('a streamed draft is not dirty mid-stream', () => {
    vi.useFakeTimers();
    const drafting = stubController({ draftRequested: { conv_a: true } });
    const { rerender } = renderWithProviders(pane('conv_a', makeDetail('conv_a'), drafting));
    expect(draftStatus()).toBe('Writing draft');
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Send reply' }).disabled).toBe(true);

    rerender(pane('conv_a', detailWithDraft('conv_a', DRAFT_A), stubController()));

    act(() => {
      vi.advanceTimersByTime(24 * 2);
    });
    expect(replyBox().value.length).toBeGreaterThan(0);
    expect(replyBox().value.length).toBeLessThan(DRAFT_A.length);
    expect(draftStatus()).toBe('Writing draft');
    expect(replyFrame().className).toContain('bg-agent-tint');
    expect(discardEditsButton()).toBeNull();

    act(() => {
      vi.advanceTimersByTime(24 * DRAFT_A.length);
    });
    expect(replyBox().value).toBe(DRAFT_A);
    expect(draftStatus()).toBe('Draft·Reject');
    expect(replyFrame().className).toContain('bg-agent-tint');
    expect(discardEditsButton()).toBeNull();
  });

  it('folds the note behind Show while the agent drafts from it', () => {
    const controller = stubController({ requestDraft: vi.fn(() => Promise.resolve()) });
    const { rerender } = renderWithProviders(pane('conv_a', makeDetail('conv_a'), controller));
    fireEvent.change(replyBox(), { target: { value: 'Refund is approved, 3–5 days.' } });

    rerender(pane('conv_a', makeDetail('conv_a'), { ...controller, draftRequested: { conv_a: true } }));

    const revealedNote = () =>
      screen.queryByText('Refund is approved, 3–5 days.', { selector: 'p' });
    expect(draftStatus()).toContain('Writing draft from your notes');
    expect(revealedNote()).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Show' }));
    expect(revealedNote()).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Hide' }).getAttribute('aria-expanded')).toBe('true');
  });

  it('shows a teammate who does not hold the conversation a skeleton, then the draft', () => {
    const unclaimed = (body?: string) =>
      makeDetail('conv_a', {
        claim: null,
        messages: [
          makeMessage({ id: 'conv_a_m1', conversationId: 'conv_a' }),
          ...(body ? [makeDraft('conv_a', 'conv_a_draft', body)] : []),
        ],
      });
    const working = (
      <ConversationPane
        selectedId="conv_a"
        item={{ ...makeItem('conv_a'), agentWorking: true }}
        detail={unclaimed()}
        controller={stubController()}
        viewerUserId={VIEWER_USER_ID}
      />
    );
    const { rerender } = renderWithProviders(working);
    expect(draftStatus()).toBe('Writing draft');

    rerender(pane('conv_a', unclaimed(DRAFT_A), stubController()));
    expect(draftStatus()).toBe('Draft·Preview');
    expect(screen.getByRole('document', { name: 'Agent draft' }).textContent).toBe(DRAFT_A);
  });

  it('renders the read-only draft preview as Markdown rather than source', () => {
    const unclaimed = makeDetail('conv_a', {
      claim: null,
      messages: [
        makeMessage({ id: 'conv_a_m1', conversationId: 'conv_a' }),
        makeDraft('conv_a', 'conv_a_draft', 'Two options:\n\n* **Car loan:** adjust it yourself\n* **Credit card:** ask the bank'),
      ],
    });
    renderWithProviders(pane('conv_a', unclaimed, stubController()));
    const preview = screen.getByRole('document', { name: 'Agent draft' });
    expect(preview.querySelectorAll('li')).toHaveLength(2);
    expect(preview.querySelector('strong')?.textContent).toBe('Car loan:');
    expect(preview.textContent).not.toContain('**');
  });

  it('fits the reply box to the seeded draft once the teammate claims the conversation', () => {
    vi.spyOn(HTMLTextAreaElement.prototype, 'scrollHeight', 'get').mockReturnValue(240);
    vi.spyOn(HTMLTextAreaElement.prototype, 'getClientRects').mockReturnValue({
      length: 1,
    } as DOMRectList);
    const unclaimed = makeDetail('conv_a', {
      claim: null,
      messages: [
        makeMessage({ id: 'conv_a_m1', conversationId: 'conv_a' }),
        makeDraft('conv_a', 'conv_a_draft', DRAFT_A),
      ],
    });
    const { rerender } = renderWithProviders(pane('conv_a', unclaimed, stubController()));

    rerender(pane('conv_a', detailWithDraft('conv_a', DRAFT_A), stubController()));

    expect(replyBox().value).toBe(DRAFT_A);
    expect(replyBox().style.height).toBe('240px');
  });

  it('editing the draft drops the agent tint, says so, and Discard brings the draft back', () => {
    renderWithProviders(pane('conv_a', detailWithDraft('conv_a', DRAFT_A), stubController()));

    fireEvent.change(replyBox(), { target: { value: '' } });

    expect(draftStatus()).toBe('Edited draft·Discard');
    expect(screen.queryByRole('button', { name: 'Reject draft' })).toBeNull();
    expect(replyFrame().className).not.toContain('bg-agent-tint');
    expect(screen.getByRole('button', { name: 'Send reply' })).toBeTruthy();

    fireEvent.click(discardEditsButton()!);

    expect(replyBox().value).toBe(DRAFT_A);
    expect(draftStatus()).toBe('Draft·Reject');
    expect(replyFrame().className).toContain('bg-agent-tint');
    expect(screen.getByRole('button', { name: 'Approve & send' })).toBeTruthy();
  });

  it('asking for a draft with text in the box sends that text as the note', () => {
    const requestDraft = vi.fn(() => Promise.resolve());
    renderWithProviders(
      pane('conv_a', makeDetail('conv_a'), stubController({ requestDraft })),
    );

    expect(screen.getAllByRole('button', { name: 'Ask for a draft' }).length).toBeGreaterThan(0);
    fireEvent.change(replyBox(), { target: { value: 'Refund is approved, 3–5 days.' } });
    fireEvent.click(screen.getAllByRole('button', { name: 'Draft from my note' })[0]!);

    expect(requestDraft).toHaveBeenCalledWith('conv_a', 'Refund is approved, 3–5 days.', undefined);
  });

  it('a note lets you ask for a draft even when the customer did not write last', () => {
    const detail = makeDetail('conv_a', {
      messages: [
        makeMessage({ id: 'conv_a_m1', conversationId: 'conv_a' }),
        makeMessage({
          id: 'conv_a_m2',
          conversationId: 'conv_a',
          authorType: 'agent',
          authorId: 'agent_1',
          authorName: 'Munin',
          body: 'It shipped on Tuesday.',
        }),
      ],
    });
    renderWithProviders(pane('conv_a', detail, stubController()));

    expect(screen.queryByRole('button', { name: 'Ask for a draft' })).toBeNull();
    fireEvent.change(replyBox(), { target: { value: 'Follow up on the tracking link.' } });
    expect(screen.getAllByRole('button', { name: 'Draft from my note' }).length).toBeGreaterThan(0);
  });

  it('refuses to send while a [ ] slot is open, says so inline, and selects the slot', () => {
    const send = vi.fn(() => Promise.resolve(true));
    const draft = makeDraft('conv_a', 'conv_a_draft', 'Your refund of [AMOUNT] is on its way.');
    draft.metadata = { kind: 'draft_reply', slots: ['[AMOUNT]'] };
    const detail = makeDetail('conv_a', {
      messages: [makeMessage({ id: 'conv_a_m1', conversationId: 'conv_a' }), draft],
    });
    renderWithProviders(pane('conv_a', detail, stubController({ send })));

    expect(screen.queryByRole('alert')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Approve & send' }));

    expect(send).not.toHaveBeenCalled();
    expect(screen.getByRole('alert').textContent).toBe('Fill in [AMOUNT] before sending.');
    const box = replyBox();
    expect(box.getAttribute('aria-invalid')).toBe('true');
    expect(box.value.slice(box.selectionStart, box.selectionEnd)).toBe('[AMOUNT]');

    fireEvent.change(box, { target: { value: 'Your refund of 40 EUR is on its way.' } });

    expect(screen.queryByRole('alert')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Send reply' }));
    expect(send).toHaveBeenCalled();
  });

  it.each([
    [null, /^Customer gets a button: “Verify with Vipps”/],
    ['2020-01-01T00:00:00.000Z', /has expired$/],
  ])('shows the verification button a draft carries (expires %s)', (expiresAt, text) => {
    const draft = makeDraft('conv_a', 'conv_a_draft', 'Please verify first.');
    draft.metadata = {
      kind: 'draft_reply',
      components: [
        {
          type: 'verification',
          source: { connectionId: 'cnc_1', vendor: 'custom-mcp', label: 'Acme Cases' },
          method: 'vipps',
          url: 'https://cases.example.com/verify/abc',
          expiresAt,
        },
      ],
    };
    const detail = makeDetail('conv_a', {
      messages: [makeMessage({ id: 'conv_a_m1', conversationId: 'conv_a' }), draft],
    });
    renderWithProviders(pane('conv_a', detail, stubController()));
    expect(screen.getByText(text)).toBeTruthy();
    expect(screen.queryByRole('link', { name: /Verify/ })).toBeNull();
  });

  it('translates a reply to a foreign-language customer, and sends it as typed once unticked', () => {
    const send = vi.fn(() => Promise.resolve(true));
    const detail = makeDetail('conv_a', { customerLanguage: 'es' });
    renderWithProviders(pane('conv_a', detail, stubController({ send })));

    const box = screen.getByRole<HTMLInputElement>('checkbox', { name: 'Translate to Spanish' });
    expect(box.checked).toBe(true);
    fireEvent.change(replyBox(), { target: { value: 'We refund you today.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send reply' }));
    expect(send).toHaveBeenLastCalledWith('conv_a', 'We refund you today.', undefined, [], 'en');

    fireEvent.click(box);
    fireEvent.change(replyBox(), { target: { value: 'We refund you today.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send in English' }));
    expect(send).toHaveBeenLastCalledWith('conv_a', 'We refund you today.', undefined, [], undefined);
  });

  it('asks for the draft in the teammate language while translation is on', () => {
    const requestDraft = vi.fn(() => Promise.resolve());
    const detail = makeDetail('conv_a', { customerLanguage: 'es' });
    renderWithProviders(pane('conv_a', detail, stubController({ requestDraft })));

    fireEvent.change(replyBox(), { target: { value: 'Refund approved.' } });
    fireEvent.click(screen.getAllByRole('button', { name: 'Draft from my note' })[0]!);
    expect(requestDraft).toHaveBeenCalledWith('conv_a', 'Refund approved.', 'en');
  });

  it('holds an automatic draft in the customer language until it is translated for you', () => {
    const spanishDraft = makeDraft('conv_a', 'conv_a_draft', 'Su pedido salió el martes.');
    const detail = (translated?: string) =>
      makeDetail('conv_a', {
        customerLanguage: 'es',
        messages: [makeMessage({ id: 'conv_a_m1', conversationId: 'conv_a' }), spanishDraft],
        translations: {
          customerLanguage: 'es',
          targetLanguage: 'en',
          messages: translated ? { conv_a_draft: translated } : {},
        },
      });
    const controller = stubController();
    const { rerender } = renderWithProviders(pane('conv_a', detail(), controller));

    expect(draftStatus()).toBe('Translating draft');
    expect(screen.queryByRole('button', { name: 'Approve & send' })).toBeNull();

    rerender(pane('conv_a', detail('Your order shipped on Tuesday.'), controller));

    expect(replyBox().value).toBe('Your order shipped on Tuesday.');
    expect(draftStatus()).toBe('Draft·Reject');
    expect(screen.getByRole('button', { name: 'Approve & send' })).toBeTruthy();
  });

  it('falls back to the draft as written when its translation stalls', () => {
    const detail = makeDetail('conv_a', {
      customerLanguage: 'es',
      messages: [
        makeMessage({ id: 'conv_a_m1', conversationId: 'conv_a' }),
        makeDraft('conv_a', 'conv_a_draft', 'Su pedido salió el martes.'),
      ],
    });
    renderWithProviders(
      pane('conv_a', detail, stubController({ translationStalled: { conv_a: true } })),
    );

    expect(replyBox().value).toBe('Su pedido salió el martes.');
    expect(draftStatus()).toBe('Draft·Reject');
  });

  it('offers no translation choice when the customer writes the teammate language', () => {
    renderWithProviders(
      pane('conv_a', makeDetail('conv_a', { customerLanguage: 'en' }), stubController()),
    );
    expect(screen.queryByRole('checkbox', { name: /Translate to/ })).toBeNull();
  });
});

