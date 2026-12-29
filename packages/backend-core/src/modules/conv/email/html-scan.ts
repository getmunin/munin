export type OpeningTagMatch = (openingTag: string) => boolean;

export function replaceClosed(
  source: string,
  pattern: RegExp,
  terminator: string,
  replacement: string | ((match: string) => string),
): string {
  const last = source.lastIndexOf(terminator);
  if (last < 0) return source;
  const end = last + terminator.length;
  const head = source.slice(0, end);
  const replaced =
    typeof replacement === 'string'
      ? head.replace(pattern, replacement)
      : head.replace(pattern, (match) => replacement(match));
  return replaced + source.slice(end);
}

export function findOpeningTag(
  html: string,
  tagName: string,
  matches: OpeningTagMatch,
  from = 0,
): { start: number; end: number } | null {
  const opener = new RegExp(`<${tagName}(?=[\\s/>])`, 'gi');
  opener.lastIndex = from;
  for (let m = opener.exec(html); m !== null; m = opener.exec(html)) {
    const close = html.indexOf('>', opener.lastIndex);
    if (close < 0) return null;
    if (matches(html.slice(m.index, close + 1))) return { start: m.index, end: close + 1 };
    opener.lastIndex = close + 1;
  }
  return null;
}

export function removeElements(
  html: string,
  tagName: string,
  matches: OpeningTagMatch = () => true,
  replacement = '',
): string {
  const closer = new RegExp(`</${tagName}(?=[\\s>])`, 'gi');
  const kept: string[] = [];
  let cursor = 0;
  for (;;) {
    const opening = findOpeningTag(html, tagName, matches, cursor);
    if (opening === null) break;
    closer.lastIndex = opening.end;
    if (closer.exec(html) === null) break;
    const end = html.indexOf('>', closer.lastIndex);
    if (end < 0) break;
    kept.push(html.slice(cursor, opening.start), replacement);
    cursor = end + 1;
  }
  if (cursor === 0) return html;
  kept.push(html.slice(cursor));
  return kept.join('');
}

export function attributeIncludes(openingTag: string, attribute: string, value: string): boolean {
  const pattern = new RegExp(`${attribute}="([^"]*)"`, 'gi');
  const wanted = value.toLowerCase();
  for (const match of openingTag.matchAll(pattern)) {
    if (match[1]!.toLowerCase().includes(wanted)) return true;
  }
  return false;
}

export function attributeEquals(openingTag: string, attribute: string, value: string): boolean {
  return openingTag.toLowerCase().includes(`${attribute}="${value}"`.toLowerCase());
}
