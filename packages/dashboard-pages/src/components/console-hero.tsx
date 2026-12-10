import type { ComponentProps, ReactNode } from 'react';
import { cn } from '@getmunin/ui';

interface ConsoleHeroProps extends Omit<ComponentProps<'header'>, 'title'> {
  eyebrow?: ReactNode;
  title: ReactNode;
  lede?: ReactNode;
  actions?: ReactNode;
}

export function ConsoleHero({
  eyebrow,
  title,
  lede,
  actions,
  className,
  ...props
}: ConsoleHeroProps) {
  return (
    <header
      data-slot="console-hero"
      className={cn(
        'flex flex-col justify-between gap-4 px-5 pb-5 pt-[26px] md:flex-row md:items-end md:px-8',
        className,
      )}
      {...props}
    >
      <div className="min-w-0 space-y-1.5">
        {eyebrow ? (
          <div className="text-[13px] font-medium text-ink-mute">
            {eyebrow}
          </div>
        ) : null}
        <h1 className="text-[26px] leading-[1.14] font-semibold tracking-title text-ink sm:text-[30px] dark:text-foreground">
          {title}
        </h1>
        {lede ? (
          <p className="max-w-[72ch] text-[14.5px] leading-relaxed text-ink-mute">
            {lede}
          </p>
        ) : null}
      </div>
      {actions ? <div className="shrink-0 md:text-right">{actions}</div> : null}
    </header>
  );
}
