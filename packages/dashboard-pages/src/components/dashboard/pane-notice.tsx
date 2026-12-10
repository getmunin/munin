import { cn } from '@getmunin/ui';

export function PaneNotice({
  tone = 'bad',
  eyebrow,
  action,
  size = 'sm',
  className,
  children,
}: {
  tone?: 'bad' | 'info';
  eyebrow?: string;
  action?: React.ReactNode;
  size?: 'sm' | 'md';
  className?: string;
  children: React.ReactNode;
}) {
  const filled = Boolean(eyebrow) || Boolean(action);

  return (
    <div
      className={cn(
        size === 'md'
          ? 'flex flex-wrap items-center gap-x-6 gap-y-3 rounded-lg px-5 py-4'
          : 'flex flex-wrap items-center gap-x-4 gap-y-1 rounded-input px-3.5 py-2.5',
        tone === 'bad' ? 'bg-alert-bad' : 'bg-paper-deep dark:bg-card',
        className,
      )}
    >
      <span className={cn('flex min-w-0 flex-1 flex-col gap-1', size === 'md' && 'basis-64')}>
        {eyebrow ? (
          <span
            className={cn(
              size === 'md' ? 'text-base font-semibold' : 'text-[13px] font-medium',
              tone === 'bad'
                ? 'text-alert-bad-ink'
                : size === 'md'
                  ? 'text-ink dark:text-foreground'
                  : 'text-ink-label dark:text-foreground/80',
            )}
          >
            {eyebrow}
          </span>
        ) : null}
        <span
          className={cn(
            size === 'md' ? 'text-base leading-relaxed' : 'text-[13px] leading-relaxed',
            filled || tone === 'info'
              ? 'text-ink dark:text-foreground'
              : 'text-alert-bad-ink',
          )}
        >
          {children}
        </span>
      </span>
      {action ? <span className="shrink-0">{action}</span> : null}
    </div>
  );
}
