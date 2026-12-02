import { htmlToText } from './html-text.ts';

const HIDDEN_STYLE = String.raw`style\s*=\s*(?:"[^"]*display\s*:\s*none[^"]*"|'[^']*display\s*:\s*none[^']*')`;
const HIDDEN_TEXT_ELEMENT = new RegExp(String.raw`<(div|span|p)\b[^>]*\s${HIDDEN_STYLE}[^>]*>[^<]*</\1\s*>`, 'gi');
const LEADING_HIDDEN_TEXT = new RegExp(String.raw`^\s*<(div|span|p)\b[^>]*\s${HIDDEN_STYLE}[^>]*>([^<]*)</\1\s*>`, 'i');
const HTTP_LINK = /<a\b[^>]*?\shref\s*=\s*(["'])(https?:\/\/[^"']+)\1[^>]*>([\s\S]*?)<\/a\s*>/gi;
const PARAGRAPH_END = /<\/(?:p|h[1-6]|ul|ol|table|blockquote|pre)\s*>/gi;
const LINE_BREAK = /<br\s*\/?>/gi;
const INLINE_TAG = /<\/?(?:a|abbr|b|code|em|font|i|mark|s|small|span|strong|sub|sup|u)\b[^>]*>/gi;
const PARAGRAPH_MARK = '\ue002';
const LINE_MARK = '\ue003';
const MARKS = /[\ue002\ue003]/g;
const MARK_RUN = /\s*[\ue002\ue003][\s\ue002\ue003]*/g;
const TITLE = /<title\b[^>]*>([\s\S]*?)<\/title\s*>/i;
const BODY_OPEN = /<body\b[^>]*>/i;
const UNSUBSCRIBE_HREF = /\shref\s*=\s*(["'])[^"']*\/v1\/outreach\/unsubscribe\b[^"']*\1/gi;

export const DISABLED_UNSUBSCRIBE_ATTRIBUTE = 'data-munin-unsubscribe';

export interface SentEmailSummary {
  subject: string | null;
  preview: string | null;
}

export function renderedEmailToText(html: string): string {
  if (!html) return '';
  const visible = untilStable(html.replace(MARKS, ' '), (text) => text.replace(HIDDEN_TEXT_ELEMENT, ' '));
  const linked = visible.replace(HTTP_LINK, (whole, _quote: string, href: string, label: string) =>
    linkWithUrl(whole, href, label),
  );
  const prepared = untilStable(linked, (text) => text.replace(INLINE_TAG, ''))
    .replace(PARAGRAPH_END, (tag) => `${tag}${PARAGRAPH_MARK}`)
    .replace(LINE_BREAK, LINE_MARK);
  return htmlToText(prepared).replace(MARK_RUN, breaksFor).trim();
}

export function summarizeSentEmail(html: string): SentEmailSummary {
  const body = BODY_OPEN.exec(html);
  const afterBody = body ? html.slice(body.index + body[0].length) : '';
  return {
    subject: plainOrNull(TITLE.exec(html)?.[1]),
    preview: plainOrNull(LEADING_HIDDEN_TEXT.exec(afterBody)?.[2]),
  };
}

export function disableUnsubscribeLinks(html: string): string {
  return html.replace(UNSUBSCRIBE_HREF, ` ${DISABLED_UNSUBSCRIBE_ATTRIBUTE} aria-disabled="true"`);
}

function untilStable(text: string, step: (text: string) => string): string {
  let current = text;
  for (;;) {
    const next = step(current);
    if (next === current) return current;
    current = next;
  }
}

function breaksFor(run: string): string {
  if (run.includes(PARAGRAPH_MARK)) return '\n\n';
  return (run.match(/\ue003/g)?.length ?? 0) > 1 ? '\n\n' : '\n';
}

function linkWithUrl(whole: string, href: string, label: string): string {
  const shown = htmlToText(label);
  if (!shown) return whole;
  const url = htmlToText(href);
  if (sameUrl(shown, url)) return whole;
  return `${whole} (${href})`;
}

function sameUrl(shown: string, url: string): boolean {
  const strip = (value: string) => value.trim().replace(/^https?:\/\//i, '').replace(/\/$/, '').toLowerCase();
  return strip(shown) === strip(url);
}

function plainOrNull(raw: string | undefined): string | null {
  if (!raw) return null;
  const text = htmlToText(raw).replace(/\s+/g, ' ').trim();
  return text || null;
}
