import { WebSocket } from 'ws';
import { redactQueryParams } from '@getmunin/core';
import { stripTrailingSlashes } from '@getmunin/types';

export interface MessageReceivedEvent {
  conversationId: string;
  messageId: string;
  authorType: 'user' | 'agent' | 'end_user' | 'system';
  endUserId?: string;
  autoReply?: boolean;
}

export interface KbDocumentChangedEvent {
  type: 'created' | 'updated' | 'deleted';
  spaceId: string;
  documentId: string;
  slug: string | null;
  version?: number;
}

export interface HandoverResolvedEvent {
  conversationId: string;
  messageId: string;
  authorType: 'user' | 'agent' | 'end_user' | 'system';
}

export interface CuratorJobPendingEvent {
  jobId: string;
  jobUri: string;
  dedupeKey: string | null;
  nextAttemptAt: string;
}

export interface GreetRequestedEvent {
  conversationId: string;
  endUserId?: string;
}

export interface DraftRequestedEvent {
  conversationId: string;
  note?: string;
  language?: string;
}

export interface VerificationFinishedEvent {
  conversationId: string;
}

export interface TranslationRequestedEvent {
  conversationId: string;
  targetLanguage: string;
}

export interface AgentConfigChangedEvent {
  configId: string;
}

export interface RealtimeClientOptions {
  baseUrl: string;
  adminApiKey: string;
  onMessageReceived: (event: MessageReceivedEvent) => void;
  onKbDocumentChanged?: (event: KbDocumentChangedEvent) => void;
  onHandoverResolved?: (event: HandoverResolvedEvent) => void;
  onCuratorJobPending?: (event: CuratorJobPendingEvent) => void;
  onGreetRequested?: (event: GreetRequestedEvent) => void;
  onDraftRequested?: (event: DraftRequestedEvent) => void;
  onVerificationFinished?: (event: VerificationFinishedEvent) => void;
  onTranslationRequested?: (event: TranslationRequestedEvent) => void;
  onAgentConfigChanged?: (event: AgentConfigChangedEvent) => void;
  onConnected?: () => void;
  logger?: { info: (msg: string) => void; warn: (msg: string) => void; error: (msg: string) => void };
}

export interface RealtimeClient {
  start(): void;
  stop(): Promise<void>;
  sendConversationTyping(conversationId: string, isTyping: boolean): void;
}

const RECONNECT_BASE_MS = 1000;
const RECONNECT_MAX_MS = 30_000;
const PING_INTERVAL_MS = 30_000;

export function createRealtimeClient(opts: RealtimeClientOptions): RealtimeClient {
  const log = opts.logger ?? {
    info: (m) => console.log(`[realtime] ${redactQueryParams(m)}`),
    warn: (m) => console.warn(`[realtime] ${redactQueryParams(m)}`),
    error: (m) => console.error(`[realtime] ${redactQueryParams(m)}`),
  };

  let ws: WebSocket | null = null;
  let pingTimer: NodeJS.Timeout | null = null;
  let reconnectTimer: NodeJS.Timeout | null = null;
  let attempt = 0;
  let stopped = false;

  function clearTimers(): void {
    if (pingTimer) {
      clearInterval(pingTimer);
      pingTimer = null;
    }
    if (reconnectTimer) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
  }

  function scheduleReconnect(): void {
    if (stopped) return;
    const delay = Math.min(RECONNECT_BASE_MS * 2 ** attempt, RECONNECT_MAX_MS);
    attempt += 1;
    log.info(`reconnecting in ${delay}ms (attempt ${attempt})`);
    reconnectTimer = setTimeout(() => {
      reconnectTimer = null;
      connect();
    }, delay);
  }

  function connect(): void {
    if (stopped) return;
    const url = `${stripTrailingSlashes(opts.baseUrl.replace(/^http/, 'ws'))}/v1/realtime`;
    const socket = new WebSocket(url, {
      headers: { authorization: `Bearer ${opts.adminApiKey}` },
    });
    ws = socket;

    socket.on('open', () => {
      log.info('connected');
      attempt = 0;
      socket.send(JSON.stringify({ type: 'subscribe', channel: 'org' }));
      try {
        opts.onConnected?.();
      } catch (err) {
        log.warn(`onConnected handler threw: ${err instanceof Error ? err.message : String(err)}`);
      }
      pingTimer = setInterval(() => {
        if (socket.readyState === WebSocket.OPEN) {
          socket.send(JSON.stringify({ type: 'ping' }));
        }
      }, PING_INTERVAL_MS);
    });

    socket.on('message', (raw) => {
      try {
        const text = Buffer.isBuffer(raw)
          ? raw.toString('utf8')
          : Array.isArray(raw)
            ? Buffer.concat(raw).toString('utf8')
            : Buffer.from(raw).toString('utf8');
        const msg = JSON.parse(text) as {
          type: string;
          event?: { type?: string; payload?: Record<string, unknown> };
        };
        if (msg.type !== 'event' || !msg.event) return;
        const eventType = msg.event.type ?? '';
        const payload = msg.event.payload ?? {};

        if (eventType === 'conversation.message.received') {
          const conversationId = payload['conversationId'];
          const messageId = payload['messageId'];
          const authorType = payload['authorType'];
          if (typeof conversationId !== 'string' || typeof messageId !== 'string') return;
          opts.onMessageReceived({
            conversationId,
            messageId,
            authorType:
              typeof authorType === 'string'
                ? (authorType as MessageReceivedEvent['authorType'])
                : 'end_user',
            endUserId: typeof payload['endUserId'] === 'string' ? payload['endUserId'] : undefined,
            autoReply: payload['autoReply'] === true,
          });
          return;
        }

        if (opts.onHandoverResolved && eventType === 'conversation.handover_resolved') {
          const conversationId = payload['conversationId'];
          const messageId = payload['messageId'];
          const authorType = payload['authorType'];
          if (typeof conversationId !== 'string' || typeof messageId !== 'string') return;
          opts.onHandoverResolved({
            conversationId,
            messageId,
            authorType:
              typeof authorType === 'string'
                ? (authorType as HandoverResolvedEvent['authorType'])
                : 'user',
          });
          return;
        }

        if (opts.onGreetRequested && eventType === 'conversation.greet_requested') {
          const conversationId = payload['conversationId'];
          if (typeof conversationId !== 'string') return;
          opts.onGreetRequested({
            conversationId,
            endUserId: typeof payload['endUserId'] === 'string' ? payload['endUserId'] : undefined,
          });
          return;
        }

        if (opts.onDraftRequested && eventType === 'conversation.draft_requested') {
          const conversationId = payload['conversationId'];
          if (typeof conversationId !== 'string') return;
          const note = payload['note'];
          const language = payload['language'];
          opts.onDraftRequested({
            conversationId,
            ...(typeof note === 'string' && note ? { note } : {}),
            ...(typeof language === 'string' && language ? { language } : {}),
          });
          return;
        }

        if (opts.onVerificationFinished && eventType === 'conversation.verification_finished') {
          const conversationId = payload['conversationId'];
          if (typeof conversationId !== 'string') return;
          opts.onVerificationFinished({ conversationId });
          return;
        }

        if (opts.onTranslationRequested && eventType === 'conversation.translation_requested') {
          const conversationId = payload['conversationId'];
          const targetLanguage = payload['targetLanguage'];
          if (typeof conversationId !== 'string' || typeof targetLanguage !== 'string') return;
          opts.onTranslationRequested({ conversationId, targetLanguage });
          return;
        }

        if (opts.onCuratorJobPending && eventType === 'curator_job.pending') {
          const jobId = payload['jobId'];
          const jobUri = payload['jobUri'];
          const nextAttemptAt = payload['nextAttemptAt'];
          if (typeof jobId !== 'string' || typeof jobUri !== 'string') return;
          opts.onCuratorJobPending({
            jobId,
            jobUri,
            dedupeKey: typeof payload['dedupeKey'] === 'string' ? payload['dedupeKey'] : null,
            nextAttemptAt: typeof nextAttemptAt === 'string' ? nextAttemptAt : new Date().toISOString(),
          });
          return;
        }

        if (opts.onAgentConfigChanged && eventType === 'agent.config.updated') {
          const configId = payload['configId'];
          if (typeof configId !== 'string') return;
          opts.onAgentConfigChanged({ configId });
          return;
        }

        if (
          opts.onKbDocumentChanged &&
          (eventType === 'kb.document.created' ||
            eventType === 'kb.document.updated' ||
            eventType === 'kb.document.deleted')
        ) {
          const spaceId = payload['spaceId'];
          const documentId = payload['documentId'];
          if (typeof spaceId !== 'string' || typeof documentId !== 'string') return;
          opts.onKbDocumentChanged({
            type: eventType.split('.').pop() as 'created' | 'updated' | 'deleted',
            spaceId,
            documentId,
            slug: typeof payload['slug'] === 'string' ? payload['slug'] : null,
            version: typeof payload['version'] === 'number' ? payload['version'] : undefined,
          });
        }
      } catch (err) {
        log.warn(`failed to parse event: ${err instanceof Error ? err.message : String(err)}`);
      }
    });

    socket.on('close', (code) => {
      log.info(`closed (${code})`);
      clearTimers();
      ws = null;
      scheduleReconnect();
    });

    socket.on('error', (err) => {
      log.error(`socket error: ${err.message}`);
    });
  }

  return {
    start(): void {
      stopped = false;
      connect();
    },
    async stop(): Promise<void> {
      stopped = true;
      clearTimers();
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.close(1000, 'shutdown');
        await new Promise((resolve) => setTimeout(resolve, 50));
      }
      ws = null;
    },
    sendConversationTyping(conversationId, isTyping): void {
      const socket = ws;
      if (!socket || socket.readyState !== WebSocket.OPEN) return;
      try {
        socket.send(
          JSON.stringify({
            type: 'typing',
            channel: 'conversation',
            id: conversationId,
            isTyping,
          }),
        );
      } catch (err) {
        log.warn(`sendConversationTyping failed: ${err instanceof Error ? err.message : String(err)}`);
      }
    },
  };
}
