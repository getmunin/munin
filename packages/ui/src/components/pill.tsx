import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';

import { cn } from '../cn';

const pillVariants = cva(
  'inline-flex items-center gap-1.5 rounded-full px-2 py-[3px] text-[13px] leading-none font-medium whitespace-nowrap',
  {
    variants: {
      marker: {
        dot: "before:content-[''] before:size-[6px] before:rounded-full before:bg-current",
        none: '',
      },
      fill: {
        none: '',
        solid:
          'bg-ink !text-paper dark:bg-foreground dark:!text-background',
      },
      tone: {
        live: 'bg-success-tint text-success',
        draft: 'bg-ink/[0.06] text-ink-mute dark:bg-white/[0.08]',
        ink: 'bg-ink/[0.06] text-ink dark:bg-white/[0.08] dark:text-foreground',
        conv: 'bg-ink/[0.06] text-ink dark:bg-white/[0.08] dark:text-foreground',
        kb: 'bg-ink/[0.06] text-ink dark:bg-white/[0.08] dark:text-foreground',
        crm: 'bg-ink/[0.06] text-ink dark:bg-white/[0.08] dark:text-foreground',
        out: 'bg-ink/[0.06] text-ink dark:bg-white/[0.08] dark:text-foreground',
        cms: 'bg-ink/[0.06] text-ink dark:bg-white/[0.08] dark:text-foreground',
        feedback: 'bg-ink/[0.06] text-ink dark:bg-white/[0.08] dark:text-foreground',
        review: 'bg-cobalt-tint text-cobalt dark:text-cobalt-soft',
        success: 'bg-success-tint text-success',
        warning: 'bg-warning-tint text-warning',
        danger: 'bg-alert-bad text-alert-bad-ink',
      },
      pulse: {
        true: 'before:animate-pulse',
        false: '',
      },
    },
    compoundVariants: [
      { fill: 'solid', class: 'bg-ink dark:bg-foreground' },
    ],
    defaultVariants: { tone: 'ink', pulse: false, marker: 'dot', fill: 'none' },
  },
);

interface PillProps
  extends React.ComponentProps<'span'>,
    VariantProps<typeof pillVariants> {}

function Pill({ className, tone, pulse, marker, fill, ...props }: PillProps) {
  return (
    <span
      data-slot="pill"
      className={cn(pillVariants({ tone, pulse, marker, fill }), className)}
      {...props}
    />
  );
}

export { Pill, pillVariants };
