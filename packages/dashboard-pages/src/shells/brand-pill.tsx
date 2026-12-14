'use client';

import { useState, type ReactNode } from 'react';
import { ChevronsUpDown } from 'lucide-react';
import { cn } from '@getmunin/ui';
import { MUNIN_LOGO_SRC, logoDarkClass } from '../lib/brand-logo';
import { initialsOf } from '../lib/initials';
import { BrandMark } from './brand-head';

export interface OrgLogoProps {
  src?: string | null;
  name?: string | null;
  fallback?: 'brand' | 'initial';
  fallbackSrc?: string;
  className?: string;
}

export function OrgLogo({
  src,
  name,
  fallback = 'brand',
  fallbackSrc = MUNIN_LOGO_SRC,
  className,
}: OrgLogoProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  if (src && failedSrc !== src) {
    return (
      <span
        aria-hidden
        className={cn(
          'flex shrink-0 items-center justify-center overflow-hidden rounded-full border border-rule-soft bg-white dark:border-transparent',
          className,
        )}
      >
        <img
          src={src}
          alt=""
          className="size-[72%] object-contain"
          onError={() => setFailedSrc(src)}
        />
      </span>
    );
  }

  if (fallback === 'initial') {
    return (
      <span
        aria-hidden
        className={cn(
          'flex shrink-0 select-none items-center justify-center rounded-full bg-ink font-medium leading-none text-paper dark:bg-foreground dark:text-background',
          className,
        )}
      >
        {initialsOf(name).slice(0, 1)}
      </span>
    );
  }

  return (
    <img
      src={fallbackSrc}
      alt=""
      aria-hidden
      className={cn('block shrink-0 object-contain', logoDarkClass(fallbackSrc), className)}
    />
  );
}

export interface BrandPillClassOptions {
  open?: boolean;
  interactive?: boolean;
  chevron?: boolean;
}

export function brandPillClassName({
  open = false,
  interactive = true,
  chevron = interactive,
}: BrandPillClassOptions = {}): string {
  return cn(
    'group flex h-10 min-w-0 shrink items-center gap-2.5 rounded-full border pl-2 text-left text-ink outline-none transition-[background-color,border-color,box-shadow] duration-fast ease-munin dark:text-foreground',
    chevron ? 'pr-3' : 'pr-3 md:pr-4',
    open
      ? 'border-ink/[0.12] bg-background shadow-sm dark:border-white/[0.16] dark:bg-white/[0.04]'
      : 'border-transparent bg-paper-deep dark:bg-white/[0.06]',
    interactive && !open ? 'hover:bg-rule-soft dark:hover:bg-white/[0.1]' : '',
    interactive
      ? 'cursor-pointer focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background'
      : '',
  );
}

export interface BrandPillContentProps {
  name: ReactNode;
  logo: ReactNode;
  chevron?: boolean;
  nameClassName?: string;
}

export function BrandPillContent({ name, logo, chevron = false, nameClassName }: BrandPillContentProps) {
  return (
    <>
      {logo}
      <span
        className={cn(
          'min-w-0 max-w-[170px] truncate text-[15px] font-bold leading-none tracking-[-0.01em]',
          nameClassName,
        )}
      >
        {name}
      </span>
      {chevron ? (
        <ChevronsUpDown
          aria-hidden
          className="size-[15px] shrink-0 text-ink-mute transition-colors group-hover:text-ink group-aria-expanded:text-ink dark:group-hover:text-foreground dark:group-aria-expanded:text-foreground"
        />
      ) : null}
    </>
  );
}

export interface BrandPillProps {
  name: string;
  href: string;
  logoUrl?: string | null;
  logoSrc?: string;
  nameClassName?: string;
  className?: string;
}

export function BrandPill({ name, href, logoUrl, logoSrc, nameClassName, className }: BrandPillProps) {
  return (
    <BrandMark
      href={href}
      label={name}
      className={cn(brandPillClassName({ chevron: false }), className)}
    >
      <BrandPillContent
        name={name}
        logo={<OrgLogo src={logoUrl} name={name} fallbackSrc={logoSrc} className="size-6" />}
        nameClassName={nameClassName}
      />
    </BrandMark>
  );
}
