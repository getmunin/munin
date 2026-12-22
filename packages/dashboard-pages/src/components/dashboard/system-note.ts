import { VERIFICATION_FINISHED_KIND } from '@getmunin/types';
import type { MessageDto } from './inbox-types';

export type AutomationMode = 'auto' | 'draft_only' | 'off';

export type SystemNote =
  | { kind: 'automation'; topic: string | null; mode: AutomationMode }
  | { kind: 'handover'; reason: string | null }
  | { kind: 'verification' };

const TOPIC_SET = /^Topic set to (.+?)\. (?:Replies|The agent)/;
const HANDOVER = /^Agent requested handover(?:: ([\s\S]+?))?\.?\s*$/;

export function systemNote(message: Pick<MessageDto, 'authorType' | 'body' | 'internal' | 'metadata'>): SystemNote | null {
  if (message.metadata.kind === 'automation_mode_changed') {
    const to = message.metadata.to;
    const mode: AutomationMode = to === 'auto' || to === 'draft_only' ? to : 'off';
    const topic = TOPIC_SET.exec(message.body)?.[1] ?? null;
    return { kind: 'automation', topic, mode };
  }
  if (message.authorType === 'system' && message.metadata.kind === VERIFICATION_FINISHED_KIND) {
    return { kind: 'verification' };
  }
  if (message.authorType === 'agent' && message.internal) {
    const match = HANDOVER.exec(message.body.trim());
    if (match) {
      const reason = match[1]?.trim();
      return { kind: 'handover', reason: reason ? reason : null };
    }
  }
  return null;
}
