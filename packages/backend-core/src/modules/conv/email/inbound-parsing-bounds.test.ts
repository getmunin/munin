import { describe, expect, it } from 'vitest';
import { classifySender } from './classify-sender.ts';
import { parseMessage } from './email-adapter.ts';
import { extractFailedRecipients } from './failed-recipients.ts';
import { parseManualForward } from './forwarded-sender.ts';
import { htmlToText } from './html-text.ts';
import {
  MAX_PARSED_HTML_CHARS,
  MAX_PARSED_TEXT_CHARS,
  clampInboundBody,
  normalizeFlattenedWhitespace,
} from './inbound-body-limits.ts';
import { parseQuotedThread } from './quoted-thread.ts';
import {
  detectSignatureBlock,
  splitSignatureText,
  stripQuotedReplyHtml,
  stripQuotedReplyText,
  stripSignatureHtml,
} from './reply-history.ts';

const BUDGET_MS = 2_000;

function fill(unit: string, length: number): string {
  return unit.repeat(Math.ceil(length / unit.length)).slice(0, length);
}

function elapsed(fn: () => unknown): number {
  const started = performance.now();
  fn();
  return performance.now() - started;
}

const TEXT_UNITS = [' ', '\t', '\n', ' \n', '> ', '1 ', 'a.', 'a@', '-', '_', '<', 'From: a@b.', 'On 1 '];
const HTML_UNITS = [
  '<',
  '<a ',
  '<!--',
  '<div>',
  '<div ',
  '<style>',
  '<div class="',
  '<div class="gmail_quote">',
  '<div class="gmail_signature">',
  '<blockquote type="cite">',
  '<br',
  'class="gmail_quote',
  '&#',
  ' ',
];

describe('text handling stays proportional to the size of the message', () => {
  it.each(TEXT_UNITS)('repeated %j', (unit) => {
    const body = `x${fill(unit, MAX_PARSED_TEXT_CHARS)}x`;
    const ms = elapsed(() => {
      const normalized = normalizeFlattenedWhitespace(body);
      const clamped = clampInboundBody(stripQuotedReplyText(normalized));
      splitSignatureText(clamped);
      detectSignatureBlock(clamped);
      detectSignatureBlock(`x\n\n${clamped}`);
      parseQuotedThread(clampInboundBody(normalized));
      parseManualForward(body, 'Fwd: x');
      extractFailedRecipients({ headerLines: [], deliveryStatusParts: [], bodyText: body });
    });
    expect(ms).toBeLessThan(BUDGET_MS);
  });
});

describe('html handling stays proportional to the size of the message', () => {
  it.each(HTML_UNITS)('repeated %j', (unit) => {
    const html = fill(unit, MAX_PARSED_HTML_CHARS);
    const ms = elapsed(() => {
      htmlToText(html);
      stripSignatureHtml(stripQuotedReplyHtml(html));
      detectSignatureBlock('', html);
    });
    expect(ms).toBeLessThan(BUDGET_MS);
  });
});

describe('header handling stays proportional to the size of the message', () => {
  it('classifies a sender with a very long subject', () => {
    const line = `Subject: re:${fill(' ', 500_000)}x`;
    expect(elapsed(() => classifySender([{ key: 'subject', line }], 'a@acme.test'))).toBeLessThan(
      BUDGET_MS,
    );
  });
});

describe('parseMessage', () => {
  const eml = (contentType: string, body: string): string =>
    `From: Ola Nordmann <ola@acme.test>\r\nSubject: Hei\r\nContent-Type: ${contentType}; charset=utf-8\r\nContent-Transfer-Encoding: base64\r\n\r\n${Buffer.from(body).toString('base64')}`;

  it('caps text and html before anything else reads them', async () => {
    const text = await parseMessage(eml('text/plain', fill('ord ', 1_000_000)));
    expect(text.bodyText.length).toBeLessThanOrEqual(MAX_PARSED_TEXT_CHARS);
    const html = await parseMessage(eml('text/html', `<p>Hei</p>${fill('<p>ord</p>', 3_000_000)}`));
    expect(html.bodyHtml!.length).toBeLessThanOrEqual(MAX_PARSED_HTML_CHARS);
    expect(html.bodyText.startsWith('Hei')).toBe(true);
    expect(html.bodyText.length).toBeLessThanOrEqual(MAX_PARSED_TEXT_CHARS);
  });

  it('keeps an html-only message readable when it is larger than the text converter accepts', async () => {
    const parsed = await parseMessage(eml('text/html', `<p>Hei</p>${fill('<p>ord</p>', 400_000)}`));
    expect(parsed.fromAddress).toBe('ola@acme.test');
    expect(parsed.bodyText.startsWith('Hei')).toBe(true);
  });

  it('reads a deeply nested html message', async () => {
    const started = performance.now();
    const parsed = await parseMessage(eml('text/html', `${'<div>'.repeat(40_000)}Hei`));
    expect(parsed.bodyText).toContain('Hei');
    expect(performance.now() - started).toBeLessThan(BUDGET_MS);
  });
});
