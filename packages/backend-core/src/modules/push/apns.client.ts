import { sign } from 'node:crypto';
import { connect, type ClientHttp2Session } from 'node:http2';
import { Injectable } from '@nestjs/common';
import { readApnsConfig, type ApnsConfig, type PushEnvironment } from './push.constants.ts';

const REQUEST_TIMEOUT_MS = 10_000;
const PROVIDER_TOKEN_TTL_MS = 45 * 60_000;
const EXPIRES_AFTER_SECONDS = 24 * 60 * 60;

export interface ApnsMessage {
  token: string;
  environment: PushEnvironment;
  collapseId: string;
  payload: Record<string, unknown>;
}

export type ApnsResult =
  | { outcome: 'sent' }
  | { outcome: 'gone'; reason: string }
  | { outcome: 'rejected'; reason: string }
  | { outcome: 'retry'; reason: string };

const GONE_REASONS: ReadonlySet<string> = new Set([
  'BadDeviceToken',
  'Unregistered',
  'ExpiredToken',
  'DeviceTokenNotForTopic',
]);

export function classifyApnsResponse(status: number, reason: string): ApnsResult {
  if (status === 200) return { outcome: 'sent' };
  if (status === 410 || GONE_REASONS.has(reason)) return { outcome: 'gone', reason };
  if (status === 403 || status === 429 || status >= 500) return { outcome: 'retry', reason };
  return { outcome: 'rejected', reason };
}

@Injectable()
export class ApnsClient {
  private providerToken: { value: string; keyId: string; issuedAt: number } | null = null;

  async send(messages: readonly ApnsMessage[]): Promise<ApnsResult[]> {
    const config = readApnsConfig();
    if (!config) return messages.map(() => ({ outcome: 'retry', reason: 'apns_not_configured' }));
    const sessions = new Map<PushEnvironment, ClientHttp2Session>();
    try {
      return await Promise.all(
        messages.map(async (message) => {
          let session = sessions.get(message.environment);
          if (!session) {
            session = connect(this.origin(message.environment));
            session.on('error', () => {});
            sessions.set(message.environment, session);
          }
          try {
            return await this.post(session, message, config);
          } catch (err) {
            const reason = err instanceof Error ? err.message : String(err);
            return { outcome: 'retry', reason } as const;
          }
        }),
      );
    } finally {
      for (const session of sessions.values()) session.destroy();
    }
  }

  protected origin(environment: PushEnvironment): string {
    return environment === 'sandbox'
      ? 'https://api.sandbox.push.apple.com'
      : 'https://api.push.apple.com';
  }

  private post(
    session: ClientHttp2Session,
    message: ApnsMessage,
    config: ApnsConfig,
  ): Promise<ApnsResult> {
    const authorization = `bearer ${this.token(config)}`;
    return new Promise((resolve, reject) => {
      const request = session.request({
        ':method': 'POST',
        ':path': `/3/device/${message.token}`,
        authorization,
        'apns-topic': config.topic,
        'apns-push-type': 'alert',
        'apns-priority': '10',
        'apns-expiration': String(Math.floor(Date.now() / 1000) + EXPIRES_AFTER_SECONDS),
        'apns-collapse-id': message.collapseId,
      });
      let status = 0;
      let body = '';
      request.setEncoding('utf8');
      request.setTimeout(REQUEST_TIMEOUT_MS, () => {
        request.close();
        reject(new Error('apns_timeout'));
      });
      request.on('response', (headers) => {
        status = Number(headers[':status'] ?? 0);
      });
      request.on('data', (chunk: string) => {
        body += chunk;
      });
      request.on('error', reject);
      request.on('close', () => {
        if (status === 0) {
          reject(new Error('apns_connection_closed'));
          return;
        }
        const result = classifyApnsResponse(status, readReason(body, status));
        if (status === 403) this.providerToken = null;
        resolve(result);
      });
      request.end(JSON.stringify(message.payload));
    });
  }

  private token(config: ApnsConfig): string {
    const cached = this.providerToken;
    if (
      cached &&
      cached.keyId === config.keyId &&
      Date.now() - cached.issuedAt < PROVIDER_TOKEN_TTL_MS
    ) {
      return cached.value;
    }
    const issuedAt = Date.now();
    const encode = (value: object): string =>
      Buffer.from(JSON.stringify(value)).toString('base64url');
    const unsigned = `${encode({ alg: 'ES256', kid: config.keyId })}.${encode({
      iss: config.teamId,
      iat: Math.floor(issuedAt / 1000),
    })}`;
    const signature = sign('sha256', Buffer.from(unsigned), {
      key: config.privateKey,
      dsaEncoding: 'ieee-p1363',
    }).toString('base64url');
    const value = `${unsigned}.${signature}`;
    this.providerToken = { value, keyId: config.keyId, issuedAt };
    return value;
  }
}

function readReason(body: string, status: number): string {
  try {
    const parsed: unknown = JSON.parse(body);
    if (parsed && typeof parsed === 'object' && 'reason' in parsed) return String(parsed.reason);
  } catch {
    return `apns_status_${status}`;
  }
  return `apns_status_${status}`;
}
