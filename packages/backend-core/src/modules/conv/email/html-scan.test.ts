import { describe, expect, it } from 'vitest';
import { attributeIncludes, findOpeningTag, removeElements, replaceClosed } from './html-scan.ts';

describe('removeElements', () => {
  it('removes each matching element up to its first closing tag', () => {
    const html = 'a<div class="x">1</div>b<div class="y">2</div>c<DIV class="x">3</DIV >d';
    expect(removeElements(html, 'div', (t) => attributeIncludes(t, 'class', 'x'))).toBe(
      'ab<div class="y">2</div>cd',
    );
  });

  it('leaves an element that is never closed in place', () => {
    expect(removeElements('a<style>b{}', 'style')).toBe('a<style>b{}');
  });

  it('does not treat a longer tag name as a match', () => {
    expect(removeElements('<header>x</header>', 'head')).toBe('<header>x</header>');
  });
});

describe('findOpeningTag', () => {
  it('returns the bounds of the first match', () => {
    const html = '<p>a</p><hr id="stopSpelling">b';
    const found = findOpeningTag(html, 'hr', () => true)!;
    expect(html.slice(found.start, found.end)).toBe('<hr id="stopSpelling">');
  });
});

describe('replaceClosed', () => {
  it('keeps the text after the last terminator untouched', () => {
    expect(replaceClosed('<b>x</b> 1 < 2', /<[^>]*>/g, '>', '')).toBe('x 1 < 2');
  });
});
