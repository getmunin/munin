import * as React from 'react';

import { cn, Hero } from '@getmunin/ui';

interface PageShellProps {
  eyebrow?: React.ReactNode;
  title: React.ReactNode;
  lede?: React.ReactNode;
  actions?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}

export function PageShell({ eyebrow, title, lede, actions, children, className }: PageShellProps) {
  return (
    <div className={cn('space-y-9', className)}>
      <Hero eyebrow={eyebrow} title={title} lede={lede} actions={actions} />
      <div className="space-y-10">{children}</div>
    </div>
  );
}

export const nativeFieldClass =
  'h-10 w-full min-w-0 rounded-input border-[1px] border-rule-field bg-paper px-4 py-2 text-sm text-ink transition-[border-color,box-shadow] duration-fast ease-munin outline-none focus-visible:border-cobalt focus-visible:ring-[3px] focus-visible:ring-cobalt/25 disabled:opacity-50 dark:bg-card dark:text-foreground';
