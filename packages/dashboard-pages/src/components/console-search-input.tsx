'use client';

import { Input, cn } from '@getmunin/ui';
import { NativeSelect } from './native-select';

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
    <Input
      type="search"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      aria-label={label}
      className={cn('flex-1', className)}
    />
  );
}

export function ConsoleFilterSelect({
  value,
  onChange,
  label,
  children,
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  label: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <NativeSelect
      value={value}
      onChange={(e) => onChange(e.target.value)}
      aria-label={label}
      wrapperClassName={cn('min-w-0 flex-[1_1_8rem]', className)}
      className="truncate text-base md:text-sm"
    >
      {children}
    </NativeSelect>
  );
}
