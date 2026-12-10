'use client';

import type { ReactNode } from 'react';

export interface EmptyCalloutProps {
  title: string;
  body: ReactNode;
}

export function EmptyCallout({ title, body }: EmptyCalloutProps) {
  return (
    <div className="border-[1px] border-rule-soft dark:border-rule-on-dark py-12 px-6 text-center space-y-2 rounded-card">
      <h3 className="text-[17px] leading-snug text-ink dark:text-foreground font-semibold tracking-title">{title}</h3>
      <p className="text-sm text-ink-soft dark:text-foreground/70 max-w-md mx-auto">{body}</p>
    </div>
  );
}
