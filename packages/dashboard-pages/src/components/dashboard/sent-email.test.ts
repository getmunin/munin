import { describe, expect, it } from 'vitest';
import type { MessageDto } from './inbox-types';
import { bodySnippet, journeyOf, sentEmailCard, sentEmailSrcDoc } from './sent-email';

const message = (overrides: Partial<MessageDto> = {}): MessageDto => ({
  id: 'cvm_1',
  conversationId: 'ccv_1',
  authorType: 'agent',
  authorId: 'journey-runtime',
  authorName: null,
  body: 'Hei Kari, og velkommen!\n\nDu har sju dager.',
  internal: false,
  inReplyToId: null,
  attachments: [],
  metadata: {},
  createdAt: '2026-11-19T07:01:46.667Z',
  sentEmail: { subject: 'Velkommen til Acme', preview: 'Ett steg i dag' },
  ...overrides,
});

describe('sentEmailCard', () => {
  it('describes an outbound email by its subject, preheader and journey', () => {
    const card = sentEmailCard(
      message({ metadata: { journey: { id: 'jrn_1', name: 'Trial onboarding', step: 'Velkomst' } } }),
    );
    expect(card).toEqual({
      subject: 'Velkommen til Acme',
      snippet: 'Ett steg i dag',
      journey: { id: 'jrn_1', name: 'Trial onboarding', step: 'Velkomst' },
    });
  });

  it('falls back to the start of the plain text when the email had no preheader', () => {
    const card = sentEmailCard(message({ sentEmail: { subject: null, preview: null } }));
    expect(card?.snippet).toBe('Hei Kari, og velkommen! Du har sju dager.');
  });

  it('leaves messages without a sent email, internal notes and inbound mail as bubbles', () => {
    expect(sentEmailCard(message({ sentEmail: null }))).toBeNull();
    expect(sentEmailCard(message({ sentEmail: undefined }))).toBeNull();
    expect(sentEmailCard(message({ internal: true }))).toBeNull();
    expect(sentEmailCard(message({ authorType: 'end_user' }))).toBeNull();
  });
});

describe('journeyOf', () => {
  it('ignores a journey stamp without a name', () => {
    expect(journeyOf({ journey: { id: 'jrn_1', name: ' ' } })).toBeNull();
    expect(journeyOf({ journey: 'jrn_1' })).toBeNull();
  });

  it('treats a blank step label as no step', () => {
    expect(journeyOf({ journey: { id: 'jrn_1', name: 'Trial', step: '' } })).toEqual({
      id: 'jrn_1',
      name: 'Trial',
      step: null,
    });
  });
});

describe('bodySnippet', () => {
  it('cuts a long body short and marks the cut', () => {
    const snippet = bodySnippet('ord '.repeat(100));
    expect(snippet!.length).toBeLessThanOrEqual(201);
    expect(snippet!.endsWith('…')).toBe(true);
  });

  it('returns null for an empty body', () => {
    expect(bodySnippet('  \n ')).toBeNull();
  });
});

describe('sentEmailSrcDoc', () => {
  it('puts a content security policy first in the head so nothing loads before it applies', () => {
    const doc = sentEmailSrcDoc('<html><head><title>Hei</title></head><body></body></html>');
    expect(doc).toMatch(/^<html><head><meta http-equiv="Content-Security-Policy" content="default-src 'none';/);
  });

  it('adds a head when the email has none', () => {
    expect(sentEmailSrcDoc('<p>Hei</p>')).toMatch(/^<head><meta http-equiv="Content-Security-Policy"[^>]*><style>[^<]*<\/style><\/head><p>Hei<\/p>$/);
  });

  it('strikes through the unsubscribe link the server disabled', () => {
    expect(sentEmailSrcDoc('<html><head></head></html>')).toContain(
      '[data-munin-unsubscribe]{text-decoration:line-through!important',
    );
  });

  it('opens web links in a new tab and leaves in-page links and explicit targets alone', () => {
    const doc = sentEmailSrcDoc(
      '<a href="https://example.test/">Gå</a><a href="#topp">Til toppen</a><a target="_self" href="https://example.test/x">X</a>',
    );
    expect(doc).toContain('<a target="_blank" rel="noopener noreferrer" href="https://example.test/">Gå</a>');
    expect(doc).toContain('<a href="#topp">Til toppen</a>');
    expect(doc).toContain('<a target="_self" href="https://example.test/x">X</a>');
  });
});
