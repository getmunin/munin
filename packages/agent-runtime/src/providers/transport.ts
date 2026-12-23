import { redactQueryParams, safeFetch } from '@getmunin/core';

const RATE_LIMIT_MAX_RETRIES = 4;
const RATE_LIMIT_BASE_DELAY_MS = 500;
const RATE_LIMIT_MAX_DELAY_MS = 15_000;
const GATEWAY_MAX_RETRIES = 2;
const GATEWAY_RETRY_WINDOW_MS = 60_000;
const GATEWAY_STATUSES: ReadonlySet<number> = new Set([502, 503, 504]);

export async function postJsonWithRetry(args: {
  url: string;
  headers: Record<string, string>;
  body: string;
  abortSignal?: AbortSignal;
}): Promise<Awaited<ReturnType<typeof safeFetch>>> {
  const startedAt = Date.now();
  let rateLimitRetries = 0;
  let gatewayRetries = 0;
  for (;;) {
    const res = await safeFetch(args.url, {
      method: 'POST',
      headers: args.headers,
      body: args.body,
      signal: args.abortSignal,
    });
    let attempt: number;
    if (res.status === 429 && rateLimitRetries < RATE_LIMIT_MAX_RETRIES) {
      attempt = rateLimitRetries++;
    } else if (
      GATEWAY_STATUSES.has(res.status) &&
      gatewayRetries < GATEWAY_MAX_RETRIES &&
      Date.now() - startedAt < GATEWAY_RETRY_WINDOW_MS
    ) {
      attempt = gatewayRetries++;
    } else {
      return res;
    }
    const retryAfter = res.headers.get('retry-after');
    await res.body?.cancel().catch(() => undefined);
    await sleep(rateLimitRetryDelayMs(retryAfter, attempt), args.abortSignal);
  }
}

export function rateLimitRetryDelayMs(
  retryAfter: string | null,
  attempt: number,
  random: () => number = Math.random,
): number {
  const backoff = Math.min(RATE_LIMIT_BASE_DELAY_MS * 2 ** attempt, RATE_LIMIT_MAX_DELAY_MS);
  const requested = parseRetryAfterMs(retryAfter);
  const wait = requested === null ? backoff : Math.max(requested, backoff);
  return Math.min(RATE_LIMIT_MAX_DELAY_MS, Math.round(wait * (1 + random())));
}

export function parseRetryAfterMs(retryAfter: string | null): number | null {
  if (!retryAfter) return null;
  const seconds = Number(retryAfter);
  if (Number.isFinite(seconds)) return Math.max(0, seconds * 1000);
  const at = Date.parse(retryAfter);
  return Number.isFinite(at) ? Math.max(0, at - Date.now()) : null;
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    if (signal?.aborted) {
      reject(abortReason(signal));
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = (): void => {
      clearTimeout(timer);
      reject(abortReason(signal));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

function abortReason(signal?: AbortSignal): Error {
  return signal?.reason instanceof Error ? signal.reason : new Error('aborted');
}

export type ProviderErrorCode =
  | 'provider_auth'
  | 'provider_regional'
  | 'provider_rate_limit'
  | 'provider_model_not_found'
  | 'provider_context_length'
  | 'provider_unavailable'
  | 'provider_other';

const UNAVAILABLE_STATUSES: ReadonlySet<number> = new Set([408, 500, 502, 503, 504, 529]);

const TRANSIENT_CODES: ReadonlySet<string> = new Set<ProviderErrorCode>([
  'provider_unavailable',
  'provider_rate_limit',
]);

export function isTransientProviderCode(code: string): boolean {
  return TRANSIENT_CODES.has(code);
}

const CONTEXT_LENGTH_PATTERN =
  /context[_ ]length|context window|maximum context|prompt is too long|input length .*exceeds|too many (?:input )?tokens/i;

export function affectsProviderHealth(code: ProviderErrorCode): boolean {
  return code !== 'provider_context_length';
}

export class ProviderError extends Error {
  override readonly name = 'ProviderError';
  readonly code: ProviderErrorCode;
  constructor(
    message: string,
    public readonly status: number,
  ) {
    super(message);
    this.code = classifyByStatus(status, message);
  }
}

function classifyByStatus(status: number, message: string): ProviderErrorCode {
  if ((status === 400 || status === 413 || status === 422) && CONTEXT_LENGTH_PATTERN.test(message)) {
    return 'provider_context_length';
  }
  if (status === 401) return 'provider_auth';
  if (status === 403) {
    if (/region|regional/i.test(message)) return 'provider_regional';
    return 'provider_auth';
  }
  if (status === 429) return 'provider_rate_limit';
  if (status === 404 && /not[_ ]?found|model/i.test(message)) {
    return 'provider_model_not_found';
  }
  if (UNAVAILABLE_STATUSES.has(status)) return 'provider_unavailable';
  return 'provider_other';
}

export interface ProviderErrorClassification {
  code: ProviderErrorCode;
  message: string;
  status?: number;
}

export function classifyProviderError(err: unknown): ProviderErrorClassification {
  if (err instanceof ProviderError) {
    return { code: err.code, message: err.message, status: err.status };
  }
  if (err instanceof Error) {
    return { code: 'provider_other', message: redactQueryParams(err.message) };
  }
  return { code: 'provider_other', message: redactQueryParams(String(err)) };
}

export async function throwProviderError(
  res: Awaited<ReturnType<typeof safeFetch>>,
): Promise<never> {
  const text = await res.text().catch(() => '');
  throw new ProviderError(
    `provider returned ${res.status}: ${text.slice(0, 500)}`,
    res.status,
  );
}
