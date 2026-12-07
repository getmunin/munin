import Image from 'next/image';
import type { ReactNode } from 'react';
import { Eyebrow, cn } from '@getmunin/ui';
import { MUNIN_LOGO_SRC, logoDarkClass } from '../lib/brand-logo';

export interface StandaloneNoticeProps {
  eyebrow: ReactNode;
  title: ReactNode;
  lede: ReactNode;
  footnote?: ReactNode;
  action?: ReactNode;
  logoSrc?: string;
}

export function StandaloneNotice({
  eyebrow,
  title,
  lede,
  footnote,
  action,
  logoSrc = MUNIN_LOGO_SRC,
}: StandaloneNoticeProps) {
  return (
    <main className="min-h-dvh w-full bg-bone dark:bg-background">
      <div className="mx-auto flex min-h-dvh max-w-2xl flex-col justify-center gap-6 px-6">
        <Image src={logoSrc} alt="Munin" width={40} height={40} className={cn('block', logoDarkClass(logoSrc))} priority />
        <Eyebrow tone="muted">{eyebrow}</Eyebrow>
        <h1 className="text-[30px] md:text-[36px] leading-[1.1] tracking-display text-ink dark:text-foreground font-semibold">
          {title}
        </h1>
        <p className="max-w-xl text-base leading-[1.5] text-ink-soft dark:text-foreground/80">
          {lede}
        </p>
        {footnote ? (
          <p className="font-mono text-[13px] text-ink-soft dark:text-foreground/80">{footnote}</p>
        ) : null}
        {action ? <div className="pt-2">{action}</div> : null}
      </div>
    </main>
  );
}

export function noticeEmphasis(chunks: ReactNode): ReactNode {
  return <em className="not-italic">{chunks}</em>;
}
