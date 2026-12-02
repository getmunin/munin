import type { MessageDto } from './inbox-types';

export interface SentEmailJourney {
  id: string;
  name: string;
  step: string | null;
}

export interface SentEmailCardContent {
  subject: string | null;
  snippet: string | null;
  journey: SentEmailJourney | null;
}

const SNIPPET_MAX_CHARS = 200;

const SRC_DOC_POLICY =
  "default-src 'none'; img-src https: data:; style-src 'unsafe-inline' https:; font-src https: data:";
const DISABLED_LINK_STYLE =
  '<style>[data-munin-unsubscribe]{text-decoration:line-through!important;opacity:.55;cursor:not-allowed}</style>';
const HEAD_OPEN = /<head\b[^>]*>/i;
const HTTP_ANCHOR_WITHOUT_TARGET = /<a\b(?![^>]*\btarget\s*=)([^>]*\bhref\s*=\s*["']\s*https?:)/gi;

export function sentEmailCard(message: MessageDto): SentEmailCardContent | null {
  if (message.internal || !message.sentEmail) return null;
  if (message.authorType !== 'agent' && message.authorType !== 'user') return null;
  return {
    subject: message.sentEmail.subject,
    snippet: message.sentEmail.preview ?? bodySnippet(message.body),
    journey: journeyOf(message.metadata),
  };
}

export function journeyOf(metadata: Record<string, unknown>): SentEmailJourney | null {
  const raw = metadata.journey;
  if (!raw || typeof raw !== 'object') return null;
  const { id, name, step } = raw as Record<string, unknown>;
  if (typeof id !== 'string' || typeof name !== 'string' || !name.trim()) return null;
  return { id, name: name.trim(), step: typeof step === 'string' && step.trim() ? step.trim() : null };
}

export function bodySnippet(body: string): string | null {
  const text = body.replace(/\s+/g, ' ').trim();
  if (!text) return null;
  return text.length > SNIPPET_MAX_CHARS ? `${text.slice(0, SNIPPET_MAX_CHARS).trimEnd()}…` : text;
}

export function sentEmailSrcDoc(html: string): string {
  const linked = html.replace(HTTP_ANCHOR_WITHOUT_TARGET, '<a target="_blank" rel="noopener noreferrer"$1');
  const meta = `<meta http-equiv="Content-Security-Policy" content="${SRC_DOC_POLICY}">${DISABLED_LINK_STYLE}`;
  const head = HEAD_OPEN.exec(linked);
  if (!head) return `<head>${meta}</head>${linked}`;
  const at = head.index + head[0].length;
  return `${linked.slice(0, at)}${meta}${linked.slice(at)}`;
}
