import { describe, expect, it } from 'vitest';
import { systemNote } from './system-note';

const base = { authorType: 'system' as const, internal: true, metadata: {} as Record<string, unknown> };

describe('systemNote', () => {
  it('reads the topic and new mode from a topic-automation note', () => {
    expect(
      systemNote({
        ...base,
        body: 'Topic set to Billing. Replies now need review before sending.',
        metadata: { kind: 'automation_mode_changed', to: 'draft_only' },
      }),
    ).toEqual({ kind: 'automation', topic: 'Billing', mode: 'draft_only' });
    expect(
      systemNote({
        ...base,
        body: 'Topic cleared. Replies now send automatically.',
        metadata: { kind: 'automation_mode_changed', to: 'auto' },
      }),
    ).toEqual({ kind: 'automation', topic: null, mode: 'auto' });
    expect(
      systemNote({
        ...base,
        body: 'Topic set to Refunds. The agent will not reply on this conversation.',
        metadata: { kind: 'automation_mode_changed', to: 'off' },
      }),
    ).toEqual({ kind: 'automation', topic: 'Refunds', mode: 'off' });
  });

  it('recognises the note about a finished verification', () => {
    expect(
      systemNote({
        ...base,
        body: 'The customer finished verifying who they are.',
        metadata: { kind: 'verification_finished', callbackId: 'cb_1' },
      }),
    ).toEqual({ kind: 'verification' });
  });

  it('recognises an agent handover note with and without a reason', () => {
    const agent = { authorType: 'agent' as const, internal: true, metadata: { kind: 'internal_note' } };
    expect(systemNote({ ...agent, body: 'Agent requested handover: Wants a refund.' })).toEqual({
      kind: 'handover',
      reason: 'Wants a refund',
    });
    expect(systemNote({ ...agent, body: 'Agent requested handover.' })).toEqual({ kind: 'handover', reason: null });
  });

  it('leaves ordinary notes and public agent replies alone', () => {
    expect(
      systemNote({ authorType: 'agent', internal: false, metadata: {}, body: 'Agent requested handover.' }),
    ).toBeNull();
    expect(systemNote({ authorType: 'user', internal: true, metadata: {}, body: 'Call them back' })).toBeNull();
  });
});
