export const MIN_BODY_CHARS = 200;
const MAX_TAG_CHARS = 8_192;

export interface ExtractedPage {
  title: string;
  markdown: string;
}

export function decodeEntities(s: string): string {
  return s
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&amp;/gi, '&');
}

export function* openingTags(html: string, name: string): Generator<string> {
  const opener = new RegExp(`<${name}(?=[\\s/>])`, 'gi');
  for (let m = opener.exec(html); m !== null; m = opener.exec(html)) {
    const close = html.indexOf('>', opener.lastIndex);
    if (close < 0) return;
    if (close - m.index <= MAX_TAG_CHARS) yield html.slice(m.index, close + 1);
    opener.lastIndex = close + 1;
  }
}

function describe(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

const DEFUDDLE_NOISE = /^Initial parse returned very little content/;

export async function extractPage(html: string, url: string): Promise<ExtractedPage | null> {
  const fn = await loadDefuddle();
  if (!fn) return extractBasic(html);
  try {
    const result = await withSilencedDefuddleLogs(() => fn(html, url, { markdown: true }));
    const md = (result?.content ?? '').toString().trim();
    if (!md) return null;
    const defuddleTitle = (result?.title ?? '').toString().trim();
    const heading = extractFirstHeading(html);
    const titleTag = extractTitleTag(html);
    const title =
      !defuddleTitle || defuddleTitle === titleTag ? heading || defuddleTitle || titleTag : defuddleTitle;
    return { title, markdown: md };
  } catch (err) {
    console.warn(
      `[web-crawl] defuddle extraction failed for "${url}", falling back: ${describe(err)}`,
    );
    return extractBasic(html);
  }
}

async function withSilencedDefuddleLogs<T>(fn: () => Promise<T>): Promise<T> {
  const original = console.log;
  console.log = (...args: unknown[]) => {
    const first = args[0];
    if (typeof first === 'string' && DEFUDDLE_NOISE.test(first)) return;
    original(...args);
  };
  try {
    return await fn();
  } finally {
    console.log = original;
  }
}

type DefuddleFn = (
  html: string,
  url: string | undefined,
  options: { markdown: boolean },
) => Promise<{ title?: string; content?: string }>;

let defuddleCache: DefuddleFn | null | undefined;

async function loadDefuddle(): Promise<DefuddleFn | null> {
  if (defuddleCache !== undefined) return defuddleCache;
  try {
    const mod = (await import('defuddle/node')) as Record<string, unknown>;
    const fn = (mod.Defuddle ?? mod.default ?? mod.defuddle) as DefuddleFn | undefined;
    defuddleCache = fn ?? null;
    return defuddleCache;
  } catch (err) {
    console.warn(
      `[web-crawl] defuddle module load failed, using basic extractor: ${describe(err)}`,
    );
    defuddleCache = null;
    return null;
  }
}

function extractFirstHeading(html: string): string {
  const m = /<h1\b[^>]*>([\s\S]*?)<\/h1\s*>/i.exec(html);
  if (!m) return '';
  return decodeEntities(m[1]!.replace(/<[^<>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
}

function extractTitleTag(html: string): string {
  const titleMatch = /<title\b[^>]*>([\s\S]*?)<\/title\s*>/i.exec(html);
  return titleMatch ? decodeEntities(titleMatch[1]!).replace(/\s+/g, ' ').trim() : '';
}

export function extractBasic(html: string): { title: string; markdown: string } | null {
  const title = extractFirstHeading(html) || extractTitleTag(html);
  const blockTag = /<(script|style|nav|footer|header)\b[^>]*>[\s\S]*?<\/\1\s*>/gi;
  let stripped = html;
  for (;;) {
    const next = stripped.replace(blockTag, ' ');
    if (next === stripped) break;
    stripped = next;
  }
  stripped = stripped.replace(/<[^<>]*>/g, ' ');
  const text = decodeEntities(stripped).replace(/\s+/g, ' ').trim();
  if (text.length < MIN_BODY_CHARS) return null;
  return { title, markdown: text };
}
