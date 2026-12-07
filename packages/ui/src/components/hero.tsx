import * as React from 'react';

import { cn } from '../cn';
import { Eyebrow } from './eyebrow';

interface HeroProps extends Omit<React.ComponentProps<'header'>, 'title'> {
  eyebrow?: React.ReactNode;
  title: React.ReactNode;
  lede?: React.ReactNode;
  actions?: React.ReactNode;
}

function Hero({ eyebrow, title, lede, actions, className, ...props }: HeroProps) {
  return (
    <header
      data-slot="hero"
      className={cn('flex flex-wrap items-end justify-between gap-x-8 gap-y-4 pb-5', className)}
      {...props}
    >
      <div className="min-w-0 max-w-3xl space-y-1.5">
        {eyebrow ? <Eyebrow tone="muted">{eyebrow}</Eyebrow> : null}
        <h1 className="text-[26px] sm:text-[30px] leading-[1.14] font-semibold tracking-title text-ink dark:text-foreground">
          {title}
        </h1>
        {lede ? (
          <p className="text-[14.5px] leading-[1.5] text-ink-mute max-w-2xl">
            {lede}
          </p>
        ) : null}
      </div>
      {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
    </header>
  );
}

export { Hero };
