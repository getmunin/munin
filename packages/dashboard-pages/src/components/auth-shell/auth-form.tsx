'use client';

import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from 'react';
import { forwardRef } from 'react';
import { cn } from '@getmunin/ui';

export function AuthField({ children }: { children: ReactNode }) {
  return <div className="mb-[18px] flex flex-col gap-2">{children}</div>;
}

export function AuthLabel({
  htmlFor,
  children,
}: {
  htmlFor: string;
  children: ReactNode;
}) {
  return (
    <label htmlFor={htmlFor} className="text-[13px] font-medium text-ink">
      {children}
    </label>
  );
}

interface AuthInputProps extends InputHTMLAttributes<HTMLInputElement> {
  invalid?: boolean;
}

export const AuthInput = forwardRef<HTMLInputElement, AuthInputProps>(
  function AuthInput({ className, invalid, ...props }, ref) {
    return (
      <input
        ref={ref}
        {...props}
        className={cn(
          'h-12 border-[1px] bg-paper px-4 text-[14.5px] text-ink rounded-input',
          'placeholder:text-ink-mute',
          'transition-colors duration-fast ease-munin',
          'focus:outline-none focus:ring-[3px] focus:ring-cobalt/25',
          invalid
            ? 'border-alert-bad-border focus:border-alert-bad-border'
            : 'border-rule-field focus:border-cobalt',
          className,
        )}
      />
    );
  },
);

interface AuthSubmitProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'navy' | 'ghost';
}

export const AuthSubmit = forwardRef<HTMLButtonElement, AuthSubmitProps>(
  function AuthSubmit({ className, variant = 'navy', children, ...props }, ref) {
    return (
      <button
        ref={ref}
        {...props}
        className={cn(
          'mt-2 inline-flex h-12 w-full items-center justify-center gap-2 rounded-full border-[1px] px-[18px] text-[14.5px] font-semibold',
          'transition-[background-color,border-color,transform] duration-fast ease-munin active:scale-[0.985]',
          'disabled:cursor-not-allowed disabled:opacity-60',
          variant === 'navy'
            ? 'border-transparent bg-ink text-paper hover:bg-ink/85'
            : 'border-ink/15 bg-transparent text-ink hover:bg-paper-deep hover:border-ink/30',
          className,
        )}
      >
        {children}
      </button>
    );
  },
);

export function AuthFieldHint({
  tone = 'default',
  children,
}: {
  tone?: 'default' | 'bad';
  children: ReactNode;
}) {
  return (
    <span
      className={cn(
        'font-mono text-[13px] tracking-wide',
        tone === 'bad' ? 'text-alert-bad-ink' : 'text-ink-mute',
      )}
    >
      {children}
    </span>
  );
}

export function AuthOAuthButton({
  className,
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      {...props}
      className={cn(
        'inline-flex h-12 w-full items-center justify-center gap-3 rounded-full border-[1px] border-ink/15 bg-paper px-[18px] text-[14.5px] font-medium text-ink',
        'transition-colors duration-fast ease-munin hover:bg-paper-deep active:scale-[0.985]',
        className,
      )}
    >
      {children}
    </button>
  );
}
