import { isRecord } from './tool-result.ts';
import type { McpToolHandle, McpToolResult } from './types.ts';

const OMITTED_CONVERSATION_FIELDS: ReadonlySet<string> = new Set([
  'displayId',
  'channelId',
  'lastInboundPreview',
  'needsHumanAttentionAt',
  'updatedAt',
]);

const ALWAYS_KEPT_CONVERSATION_FIELDS: ReadonlySet<string> = new Set(['subject', 'topicId']);

const KEPT_MESSAGE_FIELDS = ['id', 'authorType', 'authorName', 'createdAt', 'body'] as const;

export const KEPT_MESSAGE_METADATA: ReadonlySet<string> = new Set([
  'kind',
  'approvedDraft',
  'sentMessageId',
  'signatureText',
  'senderClassification',
  'suppressed',
  'forwarding',
  'quotedThread',
  'threllCall',
  'vapiCall',
  'voiceNoSpeech',
]);

export function compactConversation(detail: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(detail)) {
    if (key === 'messages' || OMITTED_CONVERSATION_FIELDS.has(key)) continue;
    if (isBlank(value) && !ALWAYS_KEPT_CONVERSATION_FIELDS.has(key)) continue;
    out[key] = value;
  }
  const messages = Array.isArray(detail.messages) ? detail.messages : [];
  out.messages = messages.filter(isRecord).map(compactMessage);
  return out;
}

function compactMessage(message: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const key of KEPT_MESSAGE_FIELDS) {
    if (message[key] !== null && message[key] !== undefined) out[key] = message[key];
  }
  if (message.internal === true) out.internal = true;
  const attachments = compactAttachments(message.attachments);
  if (attachments.length > 0) out.attachments = attachments;
  const metadata = isRecord(message.metadata)
    ? Object.entries(message.metadata).filter(
        ([key, value]) => KEPT_MESSAGE_METADATA.has(key) && !isBlank(value),
      )
    : [];
  if (metadata.length > 0) out.metadata = Object.fromEntries(metadata);
  return out;
}

function compactAttachments(attachments: unknown): Record<string, unknown>[] {
  if (!Array.isArray(attachments)) return [];
  return attachments
    .filter(isRecord)
    .map(({ id, name, mime }) => ({ id, name, mime }));
}

function isBlank(value: unknown): boolean {
  if (value === null || value === undefined || value === false) return true;
  return Array.isArray(value) && value.length === 0;
}

export function withCompactConversations(handle: McpToolHandle): McpToolHandle {
  return {
    listTools: () => handle.listTools(),
    async callTool(name: string, args: Record<string, unknown>): Promise<McpToolResult> {
      const result = await handle.callTool(name, args);
      if (name !== 'conv_get_conversation' || result.isError) return result;
      return { ...result, content: result.content.map(compactContent) };
    },
  };
}

function compactContent(item: McpToolResult['content'][number]): McpToolResult['content'][number] {
  if (item.type !== 'text' || typeof item.text !== 'string') return item;
  let parsed: unknown;
  try {
    parsed = JSON.parse(item.text);
  } catch {
    return item;
  }
  if (!isRecord(parsed) || !Array.isArray(parsed.messages)) return item;
  return { type: 'text', text: JSON.stringify(compactConversation(parsed)) };
}
