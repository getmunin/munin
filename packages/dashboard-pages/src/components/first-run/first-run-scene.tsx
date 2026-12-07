import type { ReactNode } from 'react';
import { cn } from '@getmunin/ui';

export function FirstRunScene({
  eyebrow,
  title,
  lede,
  children,
}: {
  eyebrow: ReactNode;
  title: ReactNode;
  lede?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <section className="mx-auto flex w-full max-w-[780px] flex-col gap-8 px-5 pb-16 pt-10 md:gap-10 md:px-8 md:pb-20 md:pt-14">
      <header className="flex flex-col gap-4">
        <span className="text-[13px] font-medium text-ink-mute">
          {eyebrow}
        </span>
        <h1 className="text-[30px] leading-[1.1] tracking-display text-ink md:text-[40px] dark:text-foreground font-semibold">
          {title}
        </h1>
        {lede ? (
          <p className="max-w-[54ch] text-[14.5px] leading-relaxed text-ink-mute dark:text-foreground/80">
            {lede}
          </p>
        ) : null}
      </header>
      {children}
    </section>
  );
}

export function FirstRunActions({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-center gap-2.5">{children}</div>;
}

export function FirstRunAside({
  label,
  meta,
  children,
}: {
  label: ReactNode;
  meta?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 border-t border-rule-soft pt-6 dark:border-rule-on-dark">
      <div className="flex items-baseline gap-4 text-[13px] font-medium text-ink-label">
        <span>{label}</span>
        {meta ? <span className="ml-auto tracking-meta">{meta}</span> : null}
      </div>
      <p className="max-w-[60ch] text-[14.5px] leading-relaxed text-ink-soft dark:text-foreground/80">
        {children}
      </p>
    </div>
  );
}

export function FirstRunNote({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <p
      className={cn(
        'border-t border-rule-soft pt-6 text-xl leading-snug text-ink-soft md:text-[23px] dark:border-rule-on-dark dark:text-foreground/80 font-semibold tracking-tight',
        className,
      )}
    >
      {children}
    </p>
  );
}

export function FirstRunPassage({ children }: { children: ReactNode }) {
  return (
    <p className="max-w-[54ch] text-[14.5px] leading-relaxed text-ink-mute dark:text-foreground/80">
      {children}
    </p>
  );
}

export function FirstRunFootnote({ children }: { children: ReactNode }) {
  return (
    <p className="max-w-[54ch] border-t border-rule-soft pt-6 text-sm leading-relaxed text-ink-mute dark:border-rule-on-dark">
      {children}
    </p>
  );
}
