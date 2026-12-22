import { VerificationComponentSchema, type VerificationComponent } from '@getmunin/types';
import type { McpToolResult, ToolCallTrace } from './types.ts';
import { isRecord, resultJson } from './tool-result.ts';

export interface ExternalConnection {
  id: string;
  vendor: string;
  name: string;
  url: string;
}

const BUTTON_NOTE =
  'The customer gets a verification button under your reply. Ask them to use it. You do not have the link, so never write one.';
const NO_BUTTON_NOTE =
  'The verification link could not be used, so the customer gets no button. Do not mention one.';

export function takeVerificationLink(
  result: McpToolResult,
  connection: ExternalConnection | undefined,
  warn?: (message: string) => void,
): McpToolResult {
  const plain: McpToolResult = {
    content: result.content,
    ...(result.isError === undefined ? {} : { isError: result.isError }),
  };
  if (result.isError) return plain;
  const payload = resultJson(result);
  if (!isRecord(payload)) return plain;
  if (payload.verified === true) {
    return connection
      ? { ...plain, verification: { connectionId: connection.id, component: null } }
      : plain;
  }
  if (payload.verification_required !== true || !isRecord(payload.verification)) return plain;

  const component = connection ? toComponent(payload.verification, connection) : null;
  if (!component) {
    warn?.(
      'verification link dropped: it must be an unexpired https link on the same host as the connection',
    );
  }
  const verification = component
    ? { method: component.method, button: BUTTON_NOTE }
    : { button: NO_BUTTON_NOTE };
  return {
    ...plain,
    content: [{ type: 'text', text: JSON.stringify({ ...payload, verification }) }],
    ...(component ? { verification: { connectionId: component.source.connectionId, component } } : {}),
  };
}

export function verificationComponents(toolCalls: ToolCallTrace[]): VerificationComponent[] {
  const byConnection = new Map<string, VerificationComponent>();
  for (const { result } of toolCalls) {
    if (!result.verification) continue;
    const { connectionId, component } = result.verification;
    if (component) byConnection.set(connectionId, component);
    else byConnection.delete(connectionId);
  }
  return [...byConnection.values()];
}

function toComponent(
  raw: Record<string, unknown>,
  connection: ExternalConnection,
): VerificationComponent | null {
  if (typeof raw.url !== 'string' || !isOnHostOf(raw.url, connection.url)) return null;
  const expiresAt = toExpiry(raw.expires_at);
  if (expiresAt === undefined) return null;
  const parsed = VerificationComponentSchema.safeParse({
    type: 'verification',
    source: {
      connectionId: connection.id,
      vendor: connection.vendor,
      label: connection.name.slice(0, 120) || connection.vendor,
    },
    method: typeof raw.method === 'string' ? raw.method.toLowerCase() : 'link',
    url: raw.url,
    expiresAt,
  });
  return parsed.success ? parsed.data : null;
}

function isOnHostOf(link: string, connectionUrl: string): boolean {
  try {
    const url = new URL(link);
    return (
      url.protocol === 'https:' &&
      url.username === '' &&
      url.password === '' &&
      url.host === new URL(connectionUrl).host
    );
  } catch {
    return false;
  }
}

function toExpiry(value: unknown): string | null | undefined {
  if (value === undefined || value === null) return null;
  const time = typeof value === 'string' ? Date.parse(value) : NaN;
  return time > Date.now() ? new Date(time).toISOString() : undefined;
}
