import type { MessageComponent } from '@getmunin/types';
import { readQuotedHistory } from './quoted-history.ts';
import type { ConversationAttachment, ConversationMessage } from './types.ts';
import { stripTrailingSlashes } from '@getmunin/types';
import type {
  LanguageDetectionSample,
  PendingTranslations,
  SaveTranslationsInput,
  TranslationRestClient,
} from './translation.ts';

export interface SetDraftReplyOpts {
  retrievedDocumentIds?: string[];
  rationale?: string;
  toolNames?: string[];
  note?: string;
  language?: string;
  components?: MessageComponent[];
}

export interface ConversationDetail {
  id: string;
  status: 'open' | 'snoozed' | 'closed' | 'spam';
  channelType?: string;
  channelId?: string;
  channelName?: string | null;
  subject?: string | null;
  topicId?: string | null;
  endUserId: string | null;
  assigneeUserId: string | null;
  claim: {
    holderType: 'user';
    holderId: string;
    expiresAt: string | null;
  } | null;
  agentMode?: 'auto' | 'draft_only' | 'off';
  voiceActive?: boolean;
  outreachCampaignId?: string | null;
  assistantName?: string | null;
  endUserLocale?: string | null;
  messages: Array<{
    id: string;
    authorType: 'user' | 'agent' | 'end_user' | 'system';
    body: string;
    createdAt: string;
    internal?: boolean;
    attachments?: unknown[];
    metadata?: Record<string, unknown> | null;
  }>;
}

export interface DelegatedToken {
  accessToken: string;
  endUserId: string;
  expiresAt: string;
}

export type ConversationStatus = 'open' | 'snoozed' | 'closed' | 'spam';

export interface ConversationTopic {
  id: string;
  slug: string;
  name: string;
  color?: string | null;
}

export type CuratorJobStatus =
  | 'pending'
  | 'done'
  | 'failed'
  | 'dead'
  | 'failed_retryable';

export interface CuratorJob {
  id: string;
  orgId: string;
  jobUri: string;
  userPrompt: string;
  sourceEventType: string | null;
  sourceEventPayload: unknown;
  dedupeKey: string | null;
  status: CuratorJobStatus;
  priority: number;
  attempts: number;
  maxAttempts: number;
  nextAttemptAt: string;
  leaseExpiresAt: string | null;
  leaseHolder: string | null;
  lastError: string | null;
  lastReplyText: string | null;
  lastToolCalls: number | null;
  lastTotalTokens: number | null;
  createdAt: string;
  updatedAt: string;
  doneAt: string | null;
  assistantName: string | null;
}

export interface EnqueueCuratorJobInput {
  jobUri: string;
  userPrompt: string;
  sourceEventType?: string;
  sourceEventPayload?: unknown;
  dedupeKey?: string;
  maxAttempts?: number;
  delaySeconds?: number;
  priority?: number;
}

export interface ClaimCuratorJobsInput {
  holder: string;
  limit?: number;
  leaseSeconds?: number;
}

export interface AckCuratorJobInput {
  replyText?: string;
  toolCalls?: number;
  totalTokens?: number;
}

export interface FailCuratorJobInput {
  error: string;
  retryable?: boolean;
  code?: string;
  failedStep?: string;
  totalTokens?: number;
}

export interface UpdateCuratorJobProgressInput {
  progress: unknown;
}

export interface AwaitingReplyConversation {
  id: string;
}

export interface MuninRestClient {
  getConversation(id: string): Promise<ConversationDetail>;
  listConversationsAwaitingReply(input?: {
    limit?: number;
    lookbackMinutes?: number;
  }): Promise<AwaitingReplyConversation[]>;
  postAgentMessage(
    conversationId: string,
    body: string,
    opts?: {
      sinceMessageId?: string;
      greeting?: boolean;
      totalTokens?: number;
      components?: MessageComponent[];
    },
  ): Promise<void>;
  tryAcquireConversation(input: {
    conversationId: string;
    holder: string;
    leaseSeconds?: number;
  }): Promise<{ acquired: boolean; leaseExpiresAt?: string; heldBy?: string | null }>;
  releaseConversationClaim(input: {
    conversationId: string;
    holder: string;
  }): Promise<{ released: boolean }>;
  postInternalNote(conversationId: string, body: string): Promise<void>;
  requestHandover(
    conversationId: string,
    input: { reason?: string; publicFallbackMessage?: string; postSystemNote?: boolean },
  ): Promise<void>;
  setDraftReply(
    conversationId: string,
    body: string,
    opts?: SetDraftReplyOpts,
  ): Promise<void>;
  clearDraftReply(conversationId: string): Promise<void>;
  mintDelegatedToken(endUserId: string, ttlSeconds?: number): Promise<DelegatedToken>;
  toRuntimeHistory(detail: ConversationDetail): ConversationMessage[];
  changeStatus(conversationId: string, status: ConversationStatus, snoozeUntil?: string): Promise<void>;
  setTopic(conversationId: string, topicId: string | null): Promise<void>;
  listTopics(): Promise<ConversationTopic[]>;
  enqueueCuratorJob(input: EnqueueCuratorJobInput): Promise<{ job: CuratorJob; alreadyPending: boolean }>;
  claimCuratorJobs(input: ClaimCuratorJobsInput): Promise<CuratorJob[]>;
  ackCuratorJob(id: string, input?: AckCuratorJobInput): Promise<CuratorJob>;
  failCuratorJob(id: string, input: FailCuratorJobInput): Promise<CuratorJob>;
  updateCuratorJobProgress(id: string, input: UpdateCuratorJobProgressInput): Promise<void>;
}

export interface CreateMuninRestClientOptions {
  baseUrl: string;
  adminApiKey: string;
  fetch?: typeof fetch;
}

export class MuninRestError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code: string | null,
  ) {
    super(message);
    this.name = 'MuninRestError';
  }
}

function errorCodeFrom(text: string): string | null {
  try {
    const parsed = JSON.parse(text) as { code?: unknown; message?: unknown };
    if (typeof parsed.code === 'string') return parsed.code;
    if (typeof parsed.message === 'string') {
      return /^([a-z_]+):/.exec(parsed.message)?.[1] ?? null;
    }
  } catch {
    return /^([a-z_]+):/.exec(text)?.[1] ?? null;
  }
  return null;
}

export function toRuntimeHistory(detail: ConversationDetail): ConversationMessage[] {
  const visible = detail.messages
    .map((m) => ({ message: m, attachments: parseAttachments(m.attachments) }))
    .filter(
      ({ message, attachments }) =>
        !message.internal && (message.body.trim().length > 0 || attachments.length > 0),
    );
  const answerable = visible.filter(({ message }) => !isSuppressed(message));
  return (answerable.length > 0 ? answerable : visible).map(({ message, attachments }) => {
    const runtimeMessage: ConversationMessage = {
      authorType: message.authorType === 'user' ? 'staff' : message.authorType,
      body: message.body,
      createdAt: message.createdAt,
    };
    if (attachments.length > 0) runtimeMessage.attachments = attachments;
    const quotedHistory = readQuotedHistory(message.metadata);
    if (quotedHistory.length > 0) runtimeMessage.quotedHistory = quotedHistory;
    return runtimeMessage;
  });
}

export function isSuppressed(message: { metadata?: Record<string, unknown> | null }): boolean {
  const value = message.metadata?.['suppressed'];
  return typeof value === 'string' && value.length > 0;
}

export function parseAttachments(raw: unknown): ConversationAttachment[] {
  if (!Array.isArray(raw)) return [];
  const out: ConversationAttachment[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const row = entry as { mime?: unknown; url?: unknown; name?: unknown; deleted?: unknown };
    if (typeof row.mime !== 'string' || row.mime.length === 0) continue;
    const attachment: ConversationAttachment = {
      mime: row.mime,
      url: row.deleted === true || typeof row.url !== 'string' ? null : row.url,
    };
    if (typeof row.name === 'string' && row.name.length > 0) attachment.name = row.name;
    out.push(attachment);
  }
  return out;
}

export function createMuninRestClient(
  opts: CreateMuninRestClientOptions,
): MuninRestClient & TranslationRestClient {
  const baseUrl = stripTrailingSlashes(opts.baseUrl);
  const fetchImpl = opts.fetch ?? globalThis.fetch;

  async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
    const headers: Record<string, string> = {
      'user-agent': '@getmunin/agent-runtime',
      ...(init.headers as Record<string, string> | undefined),
      authorization: `Bearer ${opts.adminApiKey}`,
    };
    if (init.body && !headers['content-type']) {
      headers['content-type'] = 'application/json';
    }
    const res = await fetchImpl(`${baseUrl}${path}`, { ...init, headers });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new MuninRestError(
        `munin ${init.method ?? 'GET'} ${path} → ${res.status}: ${text.slice(0, 300)}`,
        res.status,
        errorCodeFrom(text),
      );
    }
    if (res.status === 204) return undefined as T;
    return (await res.json()) as T;
  }

  return {
    async getConversation(id: string): Promise<ConversationDetail> {
      return call<ConversationDetail>(`/v1/conversations/${encodeURIComponent(id)}`);
    },
    async getPendingTranslations(
      conversationId: string,
      targetLanguage: string,
    ): Promise<PendingTranslations> {
      const params = new URLSearchParams({ targetLanguage });
      return call<PendingTranslations>(
        `/v1/conversations/${encodeURIComponent(conversationId)}/pending-translations?${params.toString()}`,
      );
    },
    async saveTranslations(
      conversationId: string,
      input: SaveTranslationsInput,
    ): Promise<{ saved: number }> {
      return call<{ saved: number }>(
        `/v1/conversations/${encodeURIComponent(conversationId)}/translations`,
        { method: 'POST', body: JSON.stringify(input) },
      );
    },
    async getLanguageDetectionSample(conversationId: string): Promise<LanguageDetectionSample> {
      return call<LanguageDetectionSample>(
        `/v1/conversations/${encodeURIComponent(conversationId)}/language-detection`,
      );
    },
    async saveCustomerLanguage(
      conversationId: string,
      customerLanguage: string,
    ): Promise<{ saved: boolean; customerLanguage: string | null }> {
      return call<{ saved: boolean; customerLanguage: string | null }>(
        `/v1/conversations/${encodeURIComponent(conversationId)}/customer-language`,
        { method: 'POST', body: JSON.stringify({ customerLanguage }) },
      );
    },
    async listConversationsAwaitingReply(
      input: { limit?: number; lookbackMinutes?: number } = {},
    ): Promise<AwaitingReplyConversation[]> {
      const params = new URLSearchParams();
      if (input.limit !== undefined) params.set('limit', String(input.limit));
      if (input.lookbackMinutes !== undefined) {
        params.set('lookbackMinutes', String(input.lookbackMinutes));
      }
      const query = params.toString();
      const result = await call<{ items: AwaitingReplyConversation[] }>(
        `/v1/conversations/awaiting-reply${query ? `?${query}` : ''}`,
      );
      return result.items;
    },
    async postAgentMessage(
      conversationId: string,
      body: string,
      opts: {
        sinceMessageId?: string;
        greeting?: boolean;
        totalTokens?: number;
        components?: MessageComponent[];
      } = {},
    ): Promise<void> {
      await call<unknown>(`/v1/conversations/${encodeURIComponent(conversationId)}/messages`, {
        method: 'POST',
        body: JSON.stringify({
          body,
          preserveAttention: true,
          ...(opts.sinceMessageId ? { sinceMessageId: opts.sinceMessageId } : {}),
          ...(opts.greeting ? { greeting: true } : {}),
          ...(opts.totalTokens !== undefined ? { totalTokens: opts.totalTokens } : {}),
          ...(opts.components?.length ? { components: opts.components } : {}),
        }),
      });
    },
    async tryAcquireConversation(input): Promise<{ acquired: boolean; leaseExpiresAt?: string; heldBy?: string | null }> {
      return call<{ acquired: boolean; leaseExpiresAt?: string; heldBy?: string | null }>(
        `/v1/conversations/${encodeURIComponent(input.conversationId)}/runner-claim`,
        {
          method: 'POST',
          body: JSON.stringify({
            holder: input.holder,
            ...(input.leaseSeconds ? { leaseSeconds: input.leaseSeconds } : {}),
          }),
        },
      );
    },
    async releaseConversationClaim(input): Promise<{ released: boolean }> {
      return call<{ released: boolean }>(
        `/v1/conversations/${encodeURIComponent(input.conversationId)}/runner-release`,
        {
          method: 'POST',
          body: JSON.stringify({ holder: input.holder }),
        },
      );
    },
    async postInternalNote(conversationId: string, body: string): Promise<void> {
      await call<unknown>(`/v1/conversations/${encodeURIComponent(conversationId)}/messages`, {
        method: 'POST',
        body: JSON.stringify({ body, internal: true }),
      });
    },
    async requestHandover(
      conversationId: string,
      input: { reason?: string; publicFallbackMessage?: string; postSystemNote?: boolean },
    ): Promise<void> {
      await call<unknown>(
        `/v1/conversations/${encodeURIComponent(conversationId)}/request-handover`,
        {
          method: 'POST',
          body: JSON.stringify({
            ...(input.reason ? { reason: input.reason } : {}),
            ...(input.publicFallbackMessage
              ? { publicFallbackMessage: input.publicFallbackMessage }
              : {}),
            ...(input.postSystemNote === false ? { postSystemNote: false } : {}),
          }),
        },
      );
    },
    async setDraftReply(
      conversationId: string,
      body: string,
      opts?: SetDraftReplyOpts,
    ): Promise<void> {
      const payload: Record<string, unknown> = { body };
      if (opts?.retrievedDocumentIds?.length) {
        payload.retrievedDocumentIds = opts.retrievedDocumentIds;
      }
      if (opts?.rationale) payload.rationale = opts.rationale;
      if (opts?.toolNames?.length) payload.toolNames = opts.toolNames;
      if (opts?.note) payload.note = opts.note;
      if (opts?.language) payload.language = opts.language;
      if (opts?.components?.length) payload.components = opts.components;
      await call<unknown>(
        `/v1/conversations/${encodeURIComponent(conversationId)}/draft-reply`,
        { method: 'POST', body: JSON.stringify(payload) },
      );
    },
    async clearDraftReply(conversationId: string): Promise<void> {
      await call<unknown>(
        `/v1/conversations/${encodeURIComponent(conversationId)}/clear-draft`,
        { method: 'POST' },
      );
    },
    async mintDelegatedToken(endUserId: string, ttlSeconds = 600): Promise<DelegatedToken> {
      return call<DelegatedToken>('/v1/tokens/delegated', {
        method: 'POST',
        body: JSON.stringify({
          endUserId,
          audiences: ['self_service'],
          scopes: [
            'bookings:read',
            'bookings:write',
            'commerce:read',
            'conv:read',
            'conv:write',
            'crm:read',
            'crm:write',
            'kb:read',
          ],
          ttlSeconds,
        }),
      });
    },
    toRuntimeHistory(detail: ConversationDetail): ConversationMessage[] {
      return toRuntimeHistory(detail);
    },
    async changeStatus(
      conversationId: string,
      status: ConversationStatus,
      snoozeUntil?: string,
    ): Promise<void> {
      const body: Record<string, unknown> = { status };
      if (snoozeUntil) body.snoozeUntil = snoozeUntil;
      await call<unknown>(`/v1/conversations/${encodeURIComponent(conversationId)}/status`, {
        method: 'POST',
        body: JSON.stringify(body),
      });
    },
    async setTopic(conversationId: string, topicId: string | null): Promise<void> {
      await call<unknown>(`/v1/conversations/${encodeURIComponent(conversationId)}/topic`, {
        method: 'POST',
        body: JSON.stringify({ topicId }),
      });
    },
    async listTopics(): Promise<ConversationTopic[]> {
      return call<ConversationTopic[]>(`/v1/conversations/topics`);
    },
    async enqueueCuratorJob(
      input: EnqueueCuratorJobInput,
    ): Promise<{ job: CuratorJob; alreadyPending: boolean }> {
      return call<{ job: CuratorJob; alreadyPending: boolean }>(`/v1/curator/jobs`, {
        method: 'POST',
        body: JSON.stringify(input),
      });
    },
    async claimCuratorJobs(input: ClaimCuratorJobsInput): Promise<CuratorJob[]> {
      const result = await call<{ items: CuratorJob[] }>(`/v1/curator/jobs/claim`, {
        method: 'POST',
        body: JSON.stringify(input),
      });
      return result.items;
    },
    async ackCuratorJob(id: string, input: AckCuratorJobInput = {}): Promise<CuratorJob> {
      return call<CuratorJob>(`/v1/curator/jobs/${encodeURIComponent(id)}/acknowledge`, {
        method: 'POST',
        body: JSON.stringify(input),
      });
    },
    async failCuratorJob(id: string, input: FailCuratorJobInput): Promise<CuratorJob> {
      return call<CuratorJob>(`/v1/curator/jobs/${encodeURIComponent(id)}/fail`, {
        method: 'POST',
        body: JSON.stringify(input),
      });
    },
    async updateCuratorJobProgress(id: string, input: UpdateCuratorJobProgressInput): Promise<void> {
      await call<unknown>(`/v1/curator/jobs/${encodeURIComponent(id)}/progress`, {
        method: 'POST',
        body: JSON.stringify(input),
      });
    },
  };
}
