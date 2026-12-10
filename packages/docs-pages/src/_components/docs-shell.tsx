'use client';

import Image from 'next/image';
import { Link, usePathname } from '../i18n-navigation';
import { useEffect, useRef, type ReactNode } from 'react';
import { DocsSearch, type SearchIndex } from './search';
import { DashboardLink } from './dashboard-link';

export function DocsShell({
  children,
  counts,
  searchIndex,
}: {
  children: ReactNode;
  counts: { rest: number; mcp: number; skills: number; guides: number };
  searchIndex: SearchIndex;
}) {
  const pathname = usePathname();
  const section = sectionFromPath(pathname);
  const stuckRef = useRef<HTMLDivElement>(null);
  const switcherRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const nav = switcherRef.current;
    const active = nav?.querySelector<HTMLElement>('a.active');
    if (!nav || !active) return;
    const left = active.offsetLeft - nav.offsetLeft;
    if (left < nav.scrollLeft || left + active.offsetWidth > nav.scrollLeft + nav.clientWidth) {
      nav.scrollLeft = left - 16;
    }
  }, [section]);

  useEffect(() => {
    const el = stuckRef.current;
    if (!el) return;
    const update = () => {
      document.documentElement.style.setProperty(
        '--docs-stuck-h',
        `${el.getBoundingClientRect().height}px`,
      );
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    window.addEventListener('resize', update);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', update);
    };
  }, []);

  return (
    <div className="docs">
      <div className="docs-stuck" ref={stuckRef}>
      <header className="docs-topbar">
        <Link href="/" className="mark">
          <Image src="/munin-logo.png" alt="" width={28} height={28} priority />
          <span className="org-name">Munin developer portal</span>
        </Link>
        <div className="spacer" />
        <DocsSearch index={searchIndex} />
        <DashboardLink className="docs-btn primary" href="/dashboard/settings/api-keys">
          Get a key
        </DashboardLink>
      </header>

      <nav className="docs-switcher" aria-label="Documentation sections" ref={switcherRef}>
        <Link className={section === 'started' ? 'active' : ''} aria-current={section === 'started' ? 'page' : undefined} href="/docs">
          Get started
        </Link>
        <Link className={section === 'guides' ? 'active' : ''} aria-current={section === 'guides' ? 'page' : undefined} href="/docs/guides">
          Guides
          <span className="ct">{counts.guides}</span>
        </Link>
        <Link className={section === 'rest' ? 'active' : ''} aria-current={section === 'rest' ? 'page' : undefined} href="/docs/rest">
          REST API
          <span className="ct">{counts.rest}</span>
        </Link>
        <Link className={section === 'mcp' ? 'active' : ''} aria-current={section === 'mcp' ? 'page' : undefined} href="/docs/mcp">
          MCP tools
          <span className="ct">{counts.mcp}</span>
        </Link>
        <Link className={section === 'skills' ? 'active' : ''} aria-current={section === 'skills' ? 'page' : undefined} href="/docs/skills">
          Skills library
          <span className="ct">{counts.skills}</span>
        </Link>
      </nav>
      </div>

      <div className="docs-body">{children}</div>
    </div>
  );
}

function sectionFromPath(
  path: string | null,
): 'started' | 'rest' | 'mcp' | 'skills' | 'guides' {
  if (!path) return 'started';
  if (path.startsWith('/docs/rest')) return 'rest';
  if (path.startsWith('/docs/mcp')) return 'mcp';
  if (path.startsWith('/docs/skills')) return 'skills';
  if (path.startsWith('/docs/guides')) return 'guides';
  return 'started';
}
