import { describe, it, expect } from 'vitest';
import {
  WebCrawler,
  extractBasic,
  extractLinks,
  extractRedirectTarget,
  extractSitemapLocs,
  normalizeCandidateUrl,
  normalizeStartUrl,
  parseRobots,
  rankUrls,
  type HtmlFetcher,
  type Extractor,
} from './web-crawl.ts';

const ORIGIN = 'https://example.com';

interface RouteMap {
  [url: string]: {
    status?: number;
    body?: string;
    contentType?: string;
    finalUrl?: string;
    throws?: Error;
  };
}

function makeFetcher(routes: RouteMap): HtmlFetcher {
  return (url) => {
    const route = routes[url];
    if (!route) {
      return Promise.resolve({ finalUrl: url, status: 404, body: '', contentType: 'text/html' });
    }
    if (route.throws) return Promise.reject(route.throws);
    return Promise.resolve({
      finalUrl: route.finalUrl ?? url,
      status: route.status ?? 200,
      body: route.body ?? '',
      contentType: route.contentType ?? 'text/html; charset=utf-8',
    });
  };
}

const goodBody = (title: string, paragraphs = 4): string =>
  `<html><head><title>${title}</title></head><body>${'<p>'.repeat(paragraphs)}${'The quick brown fox jumps over the lazy dog and considers carefully whether to leap again. '.repeat(8)}</p>${'</p>'.repeat(0)}</body></html>`;

const passthroughExtractor: Extractor = (html) => {
  const titleMatch = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
  const title = titleMatch ? titleMatch[1]!.trim() : 'Untitled';
  const text = html
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return Promise.resolve({ title, markdown: text });
};

describe('normalizeStartUrl', () => {
  it('adds https when missing', () => {
    expect(normalizeStartUrl('example.com')?.toString()).toBe('https://example.com/');
  });
  it('preserves scheme', () => {
    expect(normalizeStartUrl('http://example.com')?.toString()).toBe('http://example.com/');
  });
  it('drops hash and query', () => {
    expect(normalizeStartUrl('https://example.com/p?q=1#x')?.toString()).toBe('https://example.com/p');
  });
  it('returns null for garbage', () => {
    expect(normalizeStartUrl(' ')).toBeNull();
  });
});

describe('normalizeCandidateUrl', () => {
  it('keeps same-origin urls', () => {
    expect(normalizeCandidateUrl('/about', ORIGIN)).toBe('https://example.com/about');
  });
  it('rejects cross-origin urls', () => {
    expect(normalizeCandidateUrl('https://other.com/x', ORIGIN)).toBeNull();
  });
  it('treats www and apex as same origin', () => {
    expect(normalizeCandidateUrl('https://www.example.com/x', ORIGIN)).toBe(
      'https://www.example.com/x',
    );
  });
  it('strips trailing slash except root', () => {
    expect(normalizeCandidateUrl('https://example.com/a/', ORIGIN)).toBe(
      'https://example.com/a',
    );
    expect(normalizeCandidateUrl('https://example.com/', ORIGIN)).toBe('https://example.com/');
  });
  it('strips query and fragment', () => {
    expect(normalizeCandidateUrl('https://example.com/p?utm=x#y', ORIGIN)).toBe(
      'https://example.com/p',
    );
  });
});

describe('parseRobots', () => {
  it('finds sitemap directives', () => {
    const r = parseRobots(`Sitemap: https://x.com/sitemap.xml\nUser-agent: *\nDisallow: /admin\n`);
    expect(r.sitemaps).toEqual(['https://x.com/sitemap.xml']);
    expect(r.isAllowed('/admin/users')).toBe(false);
    expect(r.isAllowed('/about')).toBe(true);
  });
  it('respects a group naming our product token', () => {
    const r = parseRobots(`User-agent: Munin-Crawler\nDisallow: /private\n`);
    expect(r.isAllowed('/private/x')).toBe(false);
    expect(r.isAllowed('/public')).toBe(true);
  });
  it('ignores a group naming another vendor’s bot', () => {
    const r = parseRobots(`User-agent: ClaudeBot\nDisallow: /\n`);
    expect(r.isAllowed('/')).toBe(true);
  });
  it('ignores a malformed empty User-agent group', () => {
    const r = parseRobots(`User-agent:\nDisallow: /\n`);
    expect(r.isAllowed('/')).toBe(true);
  });
  it('treats empty text as allow-all', () => {
    const r = parseRobots('');
    expect(r.isAllowed('/anything')).toBe(true);
    expect(r.sitemaps).toEqual([]);
  });
  it('does not inherit the next agent’s Disallow into a group whose only rule is Allow', () => {
    const r = parseRobots(CLOUDFLARE_MANAGED_ROBOTS);
    expect(r.isAllowed('/')).toBe(true);
    expect(r.isAllowed('/salgsbetingelser')).toBe(true);
    expect(r.isAllowed('/personvernerklaering')).toBe(true);
    expect(r.isAllowed('/intervju')).toBe(false);
    expect(r.isAllowed('/api/orders')).toBe(false);
    expect(r.sitemaps).toEqual(['https://klarlagt.test/sitemap.xml']);
  });
  it('does not inherit the next agent’s Disallow across an empty Disallow', () => {
    const r = parseRobots(`User-agent: *\nDisallow:\n\nUser-agent: Bytespider\nDisallow: /\n`);
    expect(r.isAllowed('/')).toBe(true);
  });
  it('lets a longer Allow override a broader Disallow', () => {
    const r = parseRobots(`User-agent: *\nDisallow: /docs\nAllow: /docs/public\n`);
    expect(r.isAllowed('/docs/internal')).toBe(false);
    expect(r.isAllowed('/docs/public/intro')).toBe(true);
  });
  it('prefers Allow when Allow and Disallow match with equal specificity', () => {
    const r = parseRobots(`User-agent: *\nDisallow: /x\nAllow: /x\n`);
    expect(r.isAllowed('/x')).toBe(true);
  });
  it('honours $ as an end-of-path anchor', () => {
    const r = parseRobots(`User-agent: *\nDisallow: /\nAllow: /$\n`);
    expect(r.isAllowed('/')).toBe(true);
    expect(r.isAllowed('/about')).toBe(false);
  });
  it('honours * as a wildcard inside a pattern', () => {
    const r = parseRobots(`User-agent: *\nDisallow: /*/preview\n`);
    expect(r.isAllowed('/blog/preview')).toBe(false);
    expect(r.isAllowed('/blog/post')).toBe(true);
  });
});

const CLOUDFLARE_MANAGED_ROBOTS = `# BEGIN Cloudflare Managed content

User-agent: *
Content-Signal: search=yes,ai-train=no,use=reference
Allow: /

User-agent: Amazonbot
Disallow: /

User-agent: ClaudeBot
Disallow: /

User-agent: GPTBot
Disallow: /

# END Cloudflare Managed Content

User-agent: *
Allow: /$
Allow: /salgsbetingelser
Allow: /personvernerklaering
Disallow: /intervju
Disallow: /hvelv
Disallow: /logg-inn
Disallow: /api/
Disallow: /auth/

Sitemap: https://klarlagt.test/sitemap.xml
`;

describe('extractSitemapLocs', () => {
  it('parses urlset', () => {
    const xml = `<?xml version="1.0"?><urlset><url><loc>https://example.com/a</loc></url><url><loc>https://example.com/b</loc></url></urlset>`;
    expect(extractSitemapLocs(xml)).toEqual(['https://example.com/a', 'https://example.com/b']);
  });
  it('parses sitemapindex', () => {
    const xml = `<sitemapindex><sitemap><loc>https://example.com/sitemap-pages.xml</loc></sitemap></sitemapindex>`;
    expect(extractSitemapLocs(xml)).toEqual(['https://example.com/sitemap-pages.xml']);
  });
  it('decodes entities', () => {
    const xml = `<urlset><url><loc>https://example.com/a&amp;b</loc></url></urlset>`;
    expect(extractSitemapLocs(xml)).toEqual(['https://example.com/a&b']);
  });
});

describe('extractLinks', () => {
  it('resolves relative urls', () => {
    const html = `<html><body><a href="/about">x</a><a href="../pricing">y</a><a href="https://other.com/z">z</a></body></html>`;
    const links = extractLinks(html, 'https://example.com/');
    expect(links).toContain('https://example.com/about');
    expect(links).toContain('https://example.com/pricing');
    expect(links).toContain('https://other.com/z');
  });
});

describe('extractRedirectTarget', () => {
  it('reads a meta-refresh redirect', () => {
    const html = `<head><meta http-equiv="refresh" content="0; url=/en/"><link rel="canonical" href="/en/"></head>`;
    expect(extractRedirectTarget(html, 'https://example.com/')).toBe('https://example.com/en/');
  });
  it('falls back to canonical when no meta refresh', () => {
    const html = `<head><link rel="canonical" href="https://example.com/en/home"></head>`;
    expect(extractRedirectTarget(html, 'https://example.com/')).toBe('https://example.com/en/home');
  });
  it('returns null when neither is present', () => {
    expect(extractRedirectTarget('<head></head>', 'https://example.com/')).toBeNull();
  });
});

describe('extractBasic title', () => {
  const body = 'The quick brown fox jumps over the lazy dog and recites HTTP poems. '.repeat(6);
  it('prefers the first h1 over a generic title tag', () => {
    const html = `<head><title>Munin — The platform</title></head><body><h1>Lead research recipe</h1><p>${body}</p></body>`;
    expect(extractBasic(html)?.title).toBe('Lead research recipe');
  });
  it('falls back to the title tag when no h1', () => {
    const html = `<head><title>Pricing</title></head><body><p>${body}</p></body>`;
    expect(extractBasic(html)?.title).toBe('Pricing');
  });
  it('strips nested tags inside the h1', () => {
    const html = `<body><h1><span>Lead</span> <b>research</b></h1><p>${body}</p></body>`;
    expect(extractBasic(html)?.title).toBe('Lead research');
  });
  it('stays linear on adversarial unclosed-tag input', () => {
    const html = `<body><h1>${'<'.repeat(50000)}</h1><p>${body}</p></body>`;
    const start = Date.now();
    extractBasic(html);
    expect(Date.now() - start).toBeLessThan(1000);
  });
});

describe('rankUrls', () => {
  it('puts home, about, pricing first', () => {
    const out = rankUrls(
      [
        'https://example.com/blog/post-2',
        'https://example.com/about',
        'https://example.com/',
        'https://example.com/pricing',
        'https://example.com/random/page/deep',
      ],
      ORIGIN,
    );
    expect(out[0]).toBe('https://example.com/');
    expect(out[1]).toBe('https://example.com/about');
    expect(out[2]).toBe('https://example.com/pricing');
  });
});

describe('WebCrawler.crawl', () => {
  it('uses sitemap when available and extracts pages', async () => {
    const routes: RouteMap = {
      'https://example.com/robots.txt': {
        body: `Sitemap: https://example.com/sitemap.xml\nUser-agent: *\nDisallow: /admin\n`,
        contentType: 'text/plain',
      },
      'https://example.com/sitemap.xml': {
        body: `<urlset><url><loc>https://example.com/</loc></url><url><loc>https://example.com/about</loc></url><url><loc>https://example.com/admin/x</loc></url></urlset>`,
        contentType: 'application/xml',
      },
      'https://example.com/': { body: goodBody('Home') },
      'https://example.com/about': { body: goodBody('About') },
    };
    const svc = new WebCrawler({ fetcher: makeFetcher(routes), extractor: passthroughExtractor });
    const result = await svc.crawl({ url: 'https://example.com' });
    expect(result.siteUrl).toBe('https://example.com/');
    const urls = result.pages.map((p) => p.url);
    expect(urls).toContain('https://example.com/');
    expect(urls).toContain('https://example.com/about');
    expect(urls).not.toContain('https://example.com/admin/x');
    const skippedUrls = result.skipped.map((s) => s.url);
    expect(skippedUrls).toContain('https://example.com/admin/x');
  });

  it('falls back to BFS when no sitemap', async () => {
    const routes: RouteMap = {
      'https://example.com/robots.txt': { status: 404 },
      'https://example.com/sitemap.xml': { status: 404 },
      'https://example.com/sitemap_index.xml': { status: 404 },
      'https://example.com/sitemap-pages.xml': { status: 404 },
      'https://example.com/': {
        body:
          `<html><head><title>Home</title></head><body>` +
          'The quick brown fox jumps over the lazy dog every weekday morning at sunrise and recites a small poem about the wonders of HTTP. '.repeat(
            6,
          ) +
          `<a href="/about">about</a><a href="/pricing">pricing</a></body></html>`,
      },
      'https://example.com/about': { body: goodBody('About') },
      'https://example.com/pricing': { body: goodBody('Pricing') },
    };
    const svc = new WebCrawler({ fetcher: makeFetcher(routes), extractor: passthroughExtractor });
    const result = await svc.crawl({ url: 'https://example.com' });
    const urls = result.pages.map((p) => p.url);
    expect(urls).toContain('https://example.com/about');
    expect(urls).toContain('https://example.com/pricing');
  });

  it('follows a client-side root redirect to discover the real site', async () => {
    const routes: RouteMap = {
      'https://example.com/robots.txt': { status: 404 },
      'https://example.com/sitemap.xml': { status: 404 },
      'https://example.com/sitemap_index.xml': { status: 404 },
      'https://example.com/sitemap-pages.xml': { status: 404 },
      'https://example.com/': {
        body: `<html><head><meta http-equiv="refresh" content="0; url=/en/"><link rel="canonical" href="/en/"></head><body></body></html>`,
      },
      'https://example.com/en': {
        body:
          `<html><head><title>Home</title></head><body>` +
          'The quick brown fox jumps over the lazy dog every weekday morning and recites a small poem about HTTP. '.repeat(
            6,
          ) +
          `<a href="/en/about">about</a><a href="/en/pricing">pricing</a></body></html>`,
      },
      'https://example.com/en/about': { body: goodBody('About') },
      'https://example.com/en/pricing': { body: goodBody('Pricing') },
    };
    const svc = new WebCrawler({ fetcher: makeFetcher(routes), extractor: passthroughExtractor });
    const result = await svc.crawl({ url: 'https://example.com' });
    const urls = result.pages.map((p) => p.url);
    expect(urls).toContain('https://example.com/en');
    expect(urls).toContain('https://example.com/en/about');
    expect(urls).toContain('https://example.com/en/pricing');
  });

  it('honors maxPages cap', async () => {
    const sitemapLocs = Array.from({ length: 30 }, (_, i) => `https://example.com/p${i}`);
    const routes: RouteMap = {
      'https://example.com/robots.txt': { status: 404 },
      'https://example.com/sitemap.xml': {
        body: `<urlset>${sitemapLocs.map((u) => `<url><loc>${u}</loc></url>`).join('')}</urlset>`,
      },
      'https://example.com/': { body: goodBody('Home') },
    };
    for (const u of sitemapLocs) routes[u] = { body: goodBody(u) };
    const svc = new WebCrawler({ fetcher: makeFetcher(routes), extractor: passthroughExtractor });
    const result = await svc.crawl({ url: 'https://example.com', maxPages: 5 });
    expect(result.pages.length).toBeLessThanOrEqual(5);
  });

  it('marks 403 as blocked, 404 as http_error', async () => {
    const routes: RouteMap = {
      'https://example.com/robots.txt': { status: 404 },
      'https://example.com/sitemap.xml': {
        body: `<urlset><url><loc>https://example.com/blocked</loc></url><url><loc>https://example.com/missing</loc></url></urlset>`,
      },
      'https://example.com/': { body: goodBody('Home') },
      'https://example.com/blocked': { status: 403, body: '<html>nope</html>' },
      'https://example.com/missing': { status: 404, body: '' },
    };
    const svc = new WebCrawler({ fetcher: makeFetcher(routes), extractor: passthroughExtractor });
    const result = await svc.crawl({ url: 'https://example.com' });
    const blocked = result.skipped.find((s) => s.url === 'https://example.com/blocked');
    const missing = result.skipped.find((s) => s.url === 'https://example.com/missing');
    expect(blocked?.reason).toBe('blocked');
    expect(missing?.reason).toBe('http_error');
  });

  it('drops pages with too-short bodies', async () => {
    const routes: RouteMap = {
      'https://example.com/robots.txt': { status: 404 },
      'https://example.com/sitemap.xml': {
        body: `<urlset><url><loc>https://example.com/</loc></url><url><loc>https://example.com/thin</loc></url></urlset>`,
      },
      'https://example.com/': { body: goodBody('Home') },
      'https://example.com/thin': { body: '<html><head><title>Thin</title></head><body><p>hi</p></body></html>' },
    };
    const svc = new WebCrawler({ fetcher: makeFetcher(routes), extractor: passthroughExtractor });
    const result = await svc.crawl({ url: 'https://example.com' });
    const thin = result.skipped.find((s) => s.url === 'https://example.com/thin');
    expect(thin?.reason).toBe('too_short');
  });

  it('throws on invalid url', async () => {
    const svc = new WebCrawler({ fetcher: makeFetcher({}), extractor: passthroughExtractor });
    await expect(svc.crawl({ url: '' })).rejects.toThrow(/invalid url/);
  });

  it('default fetcher refuses to fetch a loopback URL (SSRF guard)', async () => {
    const svc = new WebCrawler({ extractor: passthroughExtractor });
    const result = await svc.crawl({ url: 'http://127.0.0.1' });
    expect(result.pages).toHaveLength(0);
    expect(result.skipped.length).toBeGreaterThan(0);
    const blocked = result.skipped.find((s) => /private|reserved|ssrf|blocked/i.test(s.detail ?? ''));
    expect(blocked).toBeTruthy();
  });

  it('reports progress: total known up front, done monotonic to total, recent paths', async () => {
    const routes: RouteMap = {
      'https://example.com/robots.txt': {
        body: `Sitemap: https://example.com/sitemap.xml\n`,
        contentType: 'text/plain',
      },
      'https://example.com/sitemap.xml': {
        body: `<urlset><url><loc>https://example.com/</loc></url><url><loc>https://example.com/about</loc></url><url><loc>https://example.com/pricing</loc></url></urlset>`,
        contentType: 'application/xml',
      },
      'https://example.com/': { body: goodBody('Home') },
      'https://example.com/about': { body: goodBody('About') },
      'https://example.com/pricing': { body: goodBody('Pricing') },
    };
    const updates: { total: number; done: number; recentPaths: string[] }[] = [];
    const svc = new WebCrawler({ fetcher: makeFetcher(routes), extractor: passthroughExtractor });
    const result = await svc.crawl({
      url: 'https://example.com',
      onProgress: (p) => updates.push({ ...p, recentPaths: [...p.recentPaths] }),
    });

    expect(updates.length).toBeGreaterThan(0);
    const total = result.pages.length + result.skipped.length;
    expect(updates.every((u) => u.total === total)).toBe(true);

    const dones = updates.map((u) => u.done);
    expect(dones[0]).toBe(0);
    expect(dones.at(-1)).toBe(total);
    for (let i = 1; i < dones.length; i++) {
      expect(dones[i]!).toBeGreaterThanOrEqual(dones[i - 1]!);
    }

    const finalPaths = updates.at(-1)!.recentPaths;
    expect(finalPaths.length).toBeGreaterThan(0);
    expect(finalPaths.length).toBeLessThanOrEqual(4);
    expect(finalPaths.every((p) => p.startsWith('/'))).toBe(true);
  });
});

describe('crawl limits', () => {
  const page = `${ORIGIN}/about`;

  it('reads each sitemap once, even when an index lists itself', async () => {
    const calls: string[] = [];
    const base = makeFetcher({
      [`${ORIGIN}/sitemap.xml`]: {
        body: `<sitemapindex><sitemap><loc>${ORIGIN}/sitemap.xml</loc></sitemap><sitemap><loc>${ORIGIN}/pages.xml</loc></sitemap></sitemapindex>`,
      },
      [`${ORIGIN}/pages.xml`]: { body: `<urlset><url><loc>${page}</loc></url></urlset>` },
      [`${ORIGIN}/`]: { body: goodBody('Home') },
      [page]: { body: goodBody('About') },
    });
    const crawler = new WebCrawler({
      fetcher: (url) => {
        calls.push(url);
        return base(url);
      },
      extractor: passthroughExtractor,
    });
    const result = await crawler.crawl({ url: ORIGIN });
    expect(result.pages.map((p) => p.url)).toContain(page);
    expect(calls.filter((u) => u === `${ORIGIN}/sitemap.xml`)).toHaveLength(1);
  });

  it('stops following nested sitemap indexes after a fixed number of requests', async () => {
    let sitemapFetches = 0;
    const crawler = new WebCrawler({
      fetcher: (url) => {
        const isSitemap = url.includes('sitemap');
        if (isSitemap) sitemapFetches += 1;
        const children = Array.from(
          { length: 5 },
          (_, i) => `<sitemap><loc>${ORIGIN}/sitemap-${sitemapFetches}-${i}.xml</loc></sitemap>`,
        ).join('');
        return Promise.resolve({
          finalUrl: url,
          status: 200,
          body: isSitemap ? `<sitemapindex>${children}</sitemapindex>` : goodBody('Home'),
          contentType: 'text/html',
        });
      },
      extractor: passthroughExtractor,
    });
    await crawler.crawl({ url: ORIGIN });
    expect(sitemapFetches).toBeLessThanOrEqual(15);
  });

  it('skips the remaining pages once the crawl has used its time', async () => {
    const crawler = new WebCrawler({
      fetcher: makeFetcher({ [`${ORIGIN}/`]: { body: goodBody('Home') } }),
      extractor: passthroughExtractor,
      maxCrawlMs: -1,
    });
    const result = await crawler.crawl({ url: ORIGIN });
    expect(result.pages).toEqual([]);
    expect(result.skipped[0]).toMatchObject({ reason: 'timeout' });
  });

  it.each(['<a ', '<a href="', '<loc>', '<loc> ', '<meta ', '<link ', ' '])(
    'scans a large document of repeated %j quickly',
    (unit) => {
      const body = unit.repeat(Math.ceil(2_000_000 / unit.length));
      const started = performance.now();
      extractLinks(body, ORIGIN);
      extractRedirectTarget(body, ORIGIN);
      extractSitemapLocs(body);
      expect(performance.now() - started).toBeLessThan(2_000);
    },
  );
});
