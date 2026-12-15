import { sign } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { readFcmConfig, type FcmConfig, type PushResult } from './push.constants.ts';

const REQUEST_TIMEOUT_MS = 10_000;
const EXPIRES_AFTER_SECONDS = 24 * 60 * 60;
const ASSERTION_TTL_SECONDS = 60 * 60;
const REFRESH_MARGIN_MS = 5 * 60_000;
const SCOPE = 'https://www.googleapis.com/auth/firebase.messaging';

export interface FcmMessage {
  token: string;
  data: Record<string, string>;
}

interface AccessToken {
  value: string;
  issuedFor: string;
  expiresAt: number;
}

export function classifyFcmResponse(status: number, reason: string): PushResult {
  if (status === 200) return { outcome: 'sent' };
  if (reason === 'UNREGISTERED' || reason === 'SENDER_ID_MISMATCH') {
    return { outcome: 'gone', reason };
  }
  if ([401, 403, 404, 429].includes(status) || status >= 500) {
    return { outcome: 'retry', reason };
  }
  return { outcome: 'rejected', reason };
}

@Injectable()
export class FcmClient {
  private accessToken: AccessToken | null = null;

  async send(messages: readonly FcmMessage[]): Promise<PushResult[]> {
    if (messages.length === 0) return [];
    const config = readFcmConfig();
    if (!config) return messages.map(() => ({ outcome: 'retry', reason: 'fcm_not_configured' }));
    let token: string;
    try {
      token = await this.authorize(config);
    } catch (err) {
      const reason = err instanceof Error ? err.message : String(err);
      return messages.map(() => ({ outcome: 'retry', reason }));
    }
    return await Promise.all(
      messages.map(async (message) => {
        try {
          return await this.post(message, config, token);
        } catch (err) {
          const reason = err instanceof Error ? err.message : String(err);
          return { outcome: 'retry', reason } as const;
        }
      }),
    );
  }

  protected origin(): string {
    return 'https://fcm.googleapis.com';
  }

  protected tokenUrl(): string {
    return 'https://oauth2.googleapis.com/token';
  }

  private async post(message: FcmMessage, config: FcmConfig, token: string): Promise<PushResult> {
    const response = await fetch(
      `${this.origin()}/v1/projects/${encodeURIComponent(config.projectId)}/messages:send`,
      {
        method: 'POST',
        headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
        body: JSON.stringify({
          message: {
            token: message.token,
            data: message.data,
            android: { priority: 'HIGH', ttl: `${EXPIRES_AFTER_SECONDS}s` },
          },
        }),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      },
    );
    const body = await response.text();
    if (response.status === 401) this.accessToken = null;
    return classifyFcmResponse(response.status, readReason(body, response.status));
  }

  private async authorize(config: FcmConfig): Promise<string> {
    const issuedFor = `${config.clientEmail}:${config.privateKey}`;
    const cached = this.accessToken;
    if (cached && cached.issuedFor === issuedFor && cached.expiresAt > Date.now()) {
      return cached.value;
    }
    const response = await fetch(this.tokenUrl(), {
      method: 'POST',
      body: new URLSearchParams({
        grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
        assertion: this.assertion(config),
      }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (!response.ok) {
      await response.body?.cancel();
      throw new Error(`fcm_auth_status_${response.status}`);
    }
    const reply = (await response.json()) as { access_token?: unknown; expires_in?: unknown };
    if (typeof reply.access_token !== 'string') throw new Error('fcm_auth_malformed');
    const lifetimeMs = (typeof reply.expires_in === 'number' ? reply.expires_in : 0) * 1000;
    this.accessToken = {
      value: reply.access_token,
      issuedFor,
      expiresAt: Date.now() + lifetimeMs - REFRESH_MARGIN_MS,
    };
    return reply.access_token;
  }

  private assertion(config: FcmConfig): string {
    const issuedAt = Math.floor(Date.now() / 1000);
    const encode = (value: object): string =>
      Buffer.from(JSON.stringify(value)).toString('base64url');
    const unsigned = `${encode({ alg: 'RS256', typ: 'JWT' })}.${encode({
      iss: config.clientEmail,
      scope: SCOPE,
      aud: this.tokenUrl(),
      iat: issuedAt,
      exp: issuedAt + ASSERTION_TTL_SECONDS,
    })}`;
    return `${unsigned}.${sign('sha256', Buffer.from(unsigned), config.privateKey).toString('base64url')}`;
  }
}

function readReason(body: string, status: number): string {
  const fallback = `fcm_status_${status}`;
  try {
    const { error } = JSON.parse(body) as {
      error?: { status?: string; details?: { errorCode?: string }[] };
    };
    const specific = error?.details?.find((detail) => detail.errorCode)?.errorCode;
    return specific ?? error?.status ?? fallback;
  } catch {
    return fallback;
  }
}
