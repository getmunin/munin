import { describe, expect, it } from 'vitest';
import { compactConversation, withCompactConversations } from './compact-conversation.ts';
import type { McpToolResult } from './types.ts';

function message(over: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: 'cvm_1',
    conversationId: 'ccv_1',
    authorType: 'end_user',
    authorId: 'ccc_1',
    authorName: null,
    body: 'Where is my order?',
    internal: false,
    inReplyToId: null,
    attachments: [],
    metadata: {},
    createdAt: '2026-01-01T10:00:00.000Z',
    seenAt: null,
    firstOpenedAt: null,
    lastOpenedAt: null,
    openCount: null,
    deliveryStatus: 'sent',
    deliveryError: null,
    deliveryAttempts: 1,
    deliveryNextAttemptAt: null,
    sentEmail: null,
    ...over,
  };
}

const detail = {
  id: 'ccv_1',
  displayId: 7,
  status: 'closed',
  channelId: 'cch_1',
  channelType: 'chat',
  subject: null,
  topicId: null,
  assigneeUserId: null,
  outreachCampaignId: 'ocmp_1',
  crmContactId: 'cct_1',
  voiceActive: false,
  updatedAt: '2026-01-01T10:00:00.000Z',
};

describe('compactConversation', () => {
  it('keeps who said what and when, and drops delivery state and repeated ids', () => {
    expect(compactConversation({ ...detail, messages: [message()] })).toEqual({
      id: 'ccv_1',
      status: 'closed',
      channelType: 'chat',
      subject: null,
      topicId: null,
      outreachCampaignId: 'ocmp_1',
      crmContactId: 'cct_1',
      messages: [
        {
          id: 'cvm_1',
          authorType: 'end_user',
          createdAt: '2026-01-01T10:00:00.000Z',
          body: 'Where is my order?',
        },
      ],
    });
  });

  it('keeps the internal flag and draft stamps a curation pass compares', () => {
    const compact = compactConversation({
      ...detail,
      messages: [
        message({ internal: true, metadata: { kind: 'draft_reply_sent', sentMessageId: 'cvm_2' } }),
        message({
          id: 'cvm_2',
          authorType: 'user',
          metadata: { approvedDraft: { draftBody: 'before', edited: true }, inboundMessageId: 'x' },
        }),
      ],
    });
    expect(compact.messages).toMatchObject([
      { internal: true, metadata: { kind: 'draft_reply_sent', sentMessageId: 'cvm_2' } },
      { metadata: { approvedDraft: { draftBody: 'before', edited: true } } },
    ]);
    expect(JSON.stringify(compact)).not.toContain('inboundMessageId');
  });

  it('names attachments without their signed urls', () => {
    const compact = compactConversation({
      ...detail,
      messages: [
        message({ attachments: [{ id: 'cva_1', name: 'a.png', mime: 'image/png', url: 'https://assets.example.com/a' }] }),
      ],
    });
    expect(compact.messages).toMatchObject([
      { attachments: [{ id: 'cva_1', name: 'a.png', mime: 'image/png' }] },
    ]);
    expect(JSON.stringify(compact)).not.toContain('assets.example.com');
  });
});

describe('withCompactConversations', () => {
  const handleReturning = (result: McpToolResult) =>
    withCompactConversations({
      listTools: () => Promise.resolve([]),
      callTool: () => Promise.resolve(result),
    });
  const asResult = (value: unknown): McpToolResult => ({
    content: [{ type: 'text', text: JSON.stringify(value) }],
  });

  it('shrinks conversation reads and leaves every other tool alone', async () => {
    const full = asResult({ ...detail, messages: [message()] });
    const handle = handleReturning(full);
    const read = await handle.callTool('conv_get_conversation', { id: 'ccv_1' });
    expect(JSON.stringify(read)).not.toContain('deliveryStatus');
    expect(await handle.callTool('conv_list_conversations', {})).toEqual(full);
  });

  it('passes errors and unexpected shapes through untouched', async () => {
    const failed = { ...asResult({ messages: [] }), isError: true };
    expect(await handleReturning(failed).callTool('conv_get_conversation', {})).toEqual(failed);
    const plain: McpToolResult = { content: [{ type: 'text', text: 'not json' }] };
    expect(await handleReturning(plain).callTool('conv_get_conversation', {})).toEqual(plain);
  });
});
