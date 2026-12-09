import type { ReactNode } from 'react';
import { cn } from '@getmunin/ui';

export function ContactLine({
  name,
  address,
  className,
}: {
  name?: ReactNode;
  address?: string | null;
  className?: string;
}) {
  if (!name && !address) return null;
  return (
    <div className={cn('min-w-0 truncate text-[14.5px] leading-[1.4]', className)}>
      {name ? <span className="text-ink dark:text-foreground">{name}</span> : null}
      {name && address ? (
        <span aria-hidden className="px-1.5 text-ink-mute">
          ·
        </span>
      ) : null}
      {address ? <span className="text-ink-mute dark:text-foreground/60">{address}</span> : null}
    </div>
  );
}
