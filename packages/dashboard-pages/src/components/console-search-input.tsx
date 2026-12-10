'use client';

import { cn } from '@getmunin/ui';

export function ConsoleSearchInput({
  value,
  onChange,
  placeholder,
  label,
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  label: string;
  className?: string;
}) {
  return (
    <input
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      aria-label={label}
      className={cn(
        'h-9 min-w-0 flex-1 rounded-full border border-rule-field bg-paper px-4 text-base outline-none placeholder:text-ink-mute focus-visible:border-cobalt focus-visible:ring-[3px] focus-visible:ring-cobalt/25 md:text-[14.5px] dark:border-rule-on-dark dark:bg-secondary',
        className,
      )}
    />
  );
}
