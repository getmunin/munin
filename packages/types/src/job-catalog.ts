export type JobKind = 'skill' | 'task';
export type ModelTier = 'fast' | 'smart';

export function jobKindOf(uri: string): JobKind | null {
  if (uri.startsWith('skill://')) return 'skill';
  if (uri.startsWith('task://')) return 'task';
  return null;
}

export const KNOWN_SKILL_URIS: ReadonlySet<string> = new Set([
  'skill://kb/review-content',
  'skill://crm/clean-contact-data',
  'skill://crm/extract-contact-from-message',
  'skill://outreach/draft-first-touch-email',
  'skill://outreach/draft-reply-email',
  'skill://outreach/extract-outcome',
  'skill://conv/strip-email-signature',
  'skill://conv/set-topic-and-title',
  'skill://social/draft-companion-posts',
  'skill://journeys/decide-step',
  'skill://journeys/draft-step',
  'skill://journeys/enrich-step',
  'skill://journeys/optimise-journey',
]);

export const WEB_SCRAPE_SITE_TASK_URI = 'task://web/scrape-website';

export const KNOWN_TASK_URIS: ReadonlySet<string> = new Set([WEB_SCRAPE_SITE_TASK_URI]);

const TIER_BY_URI: ReadonlyMap<string, ModelTier> = new Map([
  ['skill://conv/strip-email-signature', 'fast'],
  ['skill://conv/set-topic-and-title', 'fast'],
  ['skill://journeys/decide-step', 'fast'],
  ['skill://journeys/enrich-step', 'fast'],
]);

export function tierFor(uri: string): ModelTier {
  return TIER_BY_URI.get(uri) ?? 'smart';
}

const PRIORITY_BY_URI: ReadonlyMap<string, number> = new Map([
  [WEB_SCRAPE_SITE_TASK_URI, 100],
]);

export function priorityFor(uri: string): number {
  return PRIORITY_BY_URI.get(uri) ?? 0;
}

export const TOOLS_BY_URI: ReadonlyMap<string, readonly string[]> = new Map([
  ['skill://journeys/decide-step', ['journeys_submit_decision']],
  ['skill://journeys/draft-step', ['journeys_submit_draft', 'kb_search', 'kb_get_document']],
  ['skill://journeys/enrich-step', ['journeys_submit_fields']],
  [
    'skill://journeys/optimise-journey',
    [
      'journeys_list',
      'journeys_get',
      'journeys_get_report',
      'journeys_get_agent_stats',
      'journeys_get_split_results',
      'journeys_get_guardrails',
      'journeys_get_node_review_stats',
      'journeys_simulate',
      'journeys_propose_change',
    ],
  ],
  [
    'skill://kb/review-content',
    [
      'conv_list_conversations',
      'conv_get_conversation',
      'kb_search',
      'kb_list_documents',
      'kb_get_document',
      'kb_list_curation_decisions',
      'kb_propose_curation_candidate',
      'kb_propose_curation_revision',
      'outreach_get_proposal',
    ],
  ],
  [
    'skill://crm/clean-contact-data',
    ['crm_list_merge_proposals', 'crm_list_contacts', 'crm_propose_merge'],
  ],
  [
    'skill://crm/extract-contact-from-message',
    ['conv_get_conversation', 'crm_apply_conversation_identity'],
  ],
  [
    'skill://outreach/draft-first-touch-email',
    [
      'outreach_list_campaigns',
      'crm_list_contacts_in_segment',
      'outreach_list_proposals',
      'outreach_propose_first_touch',
      'kb_search',
    ],
  ],
  [
    'skill://outreach/draft-reply-email',
    [
      'conv_get_conversation',
      'outreach_get_campaign',
      'outreach_list_proposals',
      'outreach_propose_reply',
      'kb_search',
    ],
  ],
  [
    'skill://outreach/extract-outcome',
    ['conv_get_conversation', 'outreach_get_campaign', 'crm_get_contact', 'crm_update_contact'],
  ],
  ['skill://conv/strip-email-signature', ['conv_strip_message_signature']],
  [
    'skill://conv/set-topic-and-title',
    ['conv_get_conversation', 'conv_list_topics', 'conv_create_topic', 'conv_set_topic', 'conv_set_subject'],
  ],
  [
    'skill://social/draft-companion-posts',
    ['cms_get_entry', 'social_list_platforms', 'social_propose_post_set'],
  ],
]);

const CONVERSATION_LIST_URIS: ReadonlySet<string> = new Set(['skill://kb/review-content']);

function scopedConversationIds(uri: string, payload: unknown): readonly string[] | null {
  if (!CONVERSATION_LIST_URIS.has(uri)) return null;
  const ids = payloadRecord(payload).conversationIds;
  if (!Array.isArray(ids)) return null;
  return ids.filter((id): id is string => typeof id === 'string' && id.length > 0);
}

export function allowedToolsFor(uri: string, payload?: unknown): readonly string[] | undefined {
  const tools = TOOLS_BY_URI.get(uri);
  if (!tools || scopedConversationIds(uri, payload) === null) return tools;
  return tools.filter((tool) => tool !== 'conv_list_conversations');
}

export interface PrefetchedToolCall {
  name: string;
  args: Record<string, unknown>;
}

export function prefetchCallsFor(uri: string, payload: unknown): PrefetchedToolCall[] {
  const readConversation = (id: string): PrefetchedToolCall => ({
    name: 'conv_get_conversation',
    args: { id },
  });
  const conversationId = payloadRecord(payload).conversationId;
  const own =
    typeof conversationId === 'string' && conversationId.length > 0
      ? [readConversation(conversationId)]
      : [];
  switch (uri) {
    case 'skill://crm/extract-contact-from-message':
      return own;
    case 'skill://conv/set-topic-and-title':
      return own.length > 0 ? [...own, { name: 'conv_list_topics', args: {} }] : [];
    default:
      return (scopedConversationIds(uri, payload) ?? []).map(readConversation);
  }
}

export function finishAfterToolsFor(
  uri: string,
  conversation?: { subject?: string | null; topicId?: string | null } | null,
): readonly string[] {
  switch (uri) {
    case 'skill://crm/extract-contact-from-message':
      return ['crm_apply_conversation_identity'];
    case 'skill://conv/set-topic-and-title':
      return [
        ...(conversation?.topicId ? [] : ['conv_set_topic']),
        ...(conversation?.subject ? [] : ['conv_set_subject']),
      ];
    default:
      return [];
  }
}

function payloadRecord(payload: unknown): Record<string, unknown> {
  return payload !== null && typeof payload === 'object' ? { ...payload } : {};
}

export type PinnedToolArgs = Readonly<
  Record<string, Readonly<Record<string, string | readonly string[]>>>
>;

type PayloadBoundArgs = Readonly<Record<string, Readonly<Record<string, string>>>>;

export const PAYLOAD_BOUND_ARGS_BY_URI: ReadonlyMap<string, PayloadBoundArgs> = new Map<string, PayloadBoundArgs>([
  [
    'skill://crm/extract-contact-from-message',
    {
      conv_get_conversation: { id: 'conversationId' },
      crm_apply_conversation_identity: { conversationId: 'conversationId' },
    },
  ],
  [
    'skill://conv/strip-email-signature',
    { conv_strip_message_signature: { messageId: 'messageId' } },
  ],
  [
    'skill://journeys/decide-step',
    { journeys_submit_decision: { stepRunId: 'stepRunId' } },
  ],
  [
    'skill://journeys/draft-step',
    { journeys_submit_draft: { stepRunId: 'stepRunId' } },
  ],
  [
    'skill://journeys/enrich-step',
    { journeys_submit_fields: { stepRunId: 'stepRunId' } },
  ],
]);

export type PinnedToolArgsResolution =
  | { ok: true; pinned: PinnedToolArgs | undefined }
  | { ok: false; missing: string };

export function pinnedToolArgsFor(uri: string, payload: unknown): PinnedToolArgsResolution {
  const scopedIds = scopedConversationIds(uri, payload);
  if (scopedIds) return { ok: true, pinned: { conv_get_conversation: { id: scopedIds } } };
  const bindings = PAYLOAD_BOUND_ARGS_BY_URI.get(uri);
  if (!bindings) return { ok: true, pinned: undefined };
  const source = payloadRecord(payload);
  const pinned: Record<string, Record<string, string>> = {};
  for (const [tool, args] of Object.entries(bindings)) {
    const values: Record<string, string> = {};
    for (const [arg, payloadKey] of Object.entries(args)) {
      const value = source[payloadKey];
      if (typeof value !== 'string' || value.length === 0) return { ok: false, missing: payloadKey };
      values[arg] = value;
    }
    pinned[tool] = values;
  }
  return { ok: true, pinned };
}
