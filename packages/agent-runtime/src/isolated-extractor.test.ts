import { afterEach, describe, expect, it } from 'vitest';
import { createIsolatedExtractor, type IsolatedExtractor } from './isolated-extractor.ts';

const article = `<html><head><title>Opening hours</title></head><body><article><h1>Opening hours</h1>${'<p>We are open from nine to five on weekdays and closed on public holidays.</p>'.repeat(10)}</article></body></html>`;

describe('createIsolatedExtractor', () => {
  let extractor: IsolatedExtractor;

  afterEach(() => extractor.close());

  it('reads a page in a worker', async () => {
    extractor = createIsolatedExtractor();
    const page = await extractor.extract(article, 'https://example.com/hours');
    expect(page?.title).toBe('Opening hours');
    expect(page?.markdown).toContain('nine to five');
  });

  it('gives up on a page that takes too long, keeps the event loop free, and reads the next one', async () => {
    extractor = createIsolatedExtractor({ timeoutMs: 3_000 });
    let ticks = 0;
    const timer = setInterval(() => (ticks += 1), 50);
    const slow = `<html><body>${'<div>'.repeat(5_000)}x${'</div>'.repeat(5_000)}</body></html>`;
    const [first, second] = await Promise.allSettled([
      extractor.extract(slow, 'https://example.com/slow'),
      extractor.extract(article, 'https://example.com/hours'),
    ]);
    clearInterval(timer);
    expect(first.status).toBe('rejected');
    expect(second.status === 'fulfilled' && second.value?.title).toBe('Opening hours');
    expect(ticks).toBeGreaterThan(20);
  }, 20_000);
});
