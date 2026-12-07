import type { ReactNode } from 'react';
import { cn } from '@getmunin/ui';

export interface FirstRunStep {
  key: string;
  title: ReactNode;
  body: ReactNode;
  actions?: ReactNode;
  tag?: ReactNode;
  done?: boolean;
}

export function FirstRunSteps({ steps }: { steps: FirstRunStep[] }) {
  return (
    <ol className="flex flex-col border-t border-rule-soft dark:border-rule-on-dark">
      {steps.map((step, index) => (
        <li
          key={step.key}
          className="grid grid-cols-[40px_minmax(0,1fr)] gap-4 border-b border-rule-soft py-6 last:border-b-0 md:grid-cols-[56px_minmax(0,1fr)] md:gap-5 md:py-7 dark:border-rule-on-dark"
        >
          <StepNumber
            value={index + 1}
            accent={!step.done}
            className="text-[20px] md:text-[24px]"
          />
          <div className="flex min-w-0 flex-col gap-3.5">
            <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
              <h2 className="text-[20px] leading-tight text-ink md:text-[22px] dark:text-foreground font-semibold tracking-title">
                {step.title}
              </h2>
              {step.tag ? (
                <span
                  className={cn(
                    'text-[13px] font-medium',
                    step.done ? 'text-success' : 'text-ink-mute',
                  )}
                >
                  {step.tag}
                </span>
              ) : null}
            </div>
            <p className="max-w-[60ch] text-[14.5px] leading-relaxed text-ink-soft dark:text-foreground/80 [&_code]:font-mono [&_code]:text-[13px]">
              {step.body}
            </p>
            {step.actions ? (
              <div className="mt-0.5 flex flex-wrap items-center gap-2.5">{step.actions}</div>
            ) : null}
          </div>
        </li>
      ))}
    </ol>
  );
}

export interface FirstRunChainStep {
  key: string;
  title: ReactNode;
  note: ReactNode;
  tag: ReactNode;
  done?: boolean;
}

export function FirstRunChain({ steps }: { steps: FirstRunChainStep[] }) {
  return (
    <ol className="flex flex-col border-t border-rule-soft dark:border-rule-on-dark">
      {steps.map((step, index) => (
        <li
          key={step.key}
          className="grid grid-cols-[40px_minmax(0,1fr)] items-baseline gap-4 border-b border-rule-soft py-5 last:border-b-0 md:grid-cols-[56px_minmax(0,1fr)_auto] md:gap-5 md:py-6 dark:border-rule-on-dark"
        >
          <StepNumber
            value={index + 1}
            accent={step.done === true}
            className="text-[18px] md:text-[20px]"
          />
          <div className="flex min-w-0 flex-col gap-1.5">
            <span className="text-[14.5px] text-ink md:text-base dark:text-foreground">
              {step.title}
            </span>
            <span className="text-sm leading-relaxed text-ink-soft dark:text-foreground/80">
              {step.note}
            </span>
            <span
              className={cn(
                'mt-1 text-[13px] font-medium md:hidden',
                step.done ? 'text-success' : 'text-ink-mute',
              )}
            >
              {step.tag}
            </span>
          </div>
          <span
            className={cn(
              'hidden text-[13px] font-medium md:inline',
              step.done ? 'text-success' : 'text-ink-mute',
            )}
          >
            {step.tag}
          </span>
        </li>
      ))}
    </ol>
  );
}

function StepNumber({
  value,
  accent = true,
  className,
}: {
  value: number;
  accent?: boolean;
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={cn(
        'font-mono leading-none font-medium tabular-nums',
        accent ? 'text-ink dark:text-foreground' : 'text-ink-mute',
        className,
      )}
    >
      {String(value).padStart(2, '0')}
    </span>
  );
}
