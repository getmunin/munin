'use client';

import type { ReactNode } from 'react';
import { MoreHorizontal } from 'lucide-react';
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from '@getmunin/ui';

export function CardGrid({ children }: { children: ReactNode }) {
  return (
    <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">{children}</div>
  );
}

export function CardMenu({
  label,
  disabled,
  children,
}: {
  label: string;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button variant="ghost" size="icon-sm" aria-label={label} disabled={disabled} />
        }
      >
        <MoreHorizontal className="size-3.5" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">{children}</DropdownMenuContent>
    </DropdownMenu>
  );
}

export function StatusLine({
  label,
  tone = 'active',
}: {
  label: string;
  tone?: 'active' | 'pending' | 'error' | 'inactive';
}) {
  const color =
    tone === 'error'
      ? 'text-destructive'
      : tone === 'pending'
        ? 'text-warning'
        : tone === 'inactive'
          ? 'text-ink-mute'
          : 'text-success';
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap text-[13px] ${color}`}>
      <span className="size-[5px] rounded-full bg-current" />
      {label}
    </span>
  );
}

export function SettingsCard({
  kind,
  menu,
  name,
  qualifier,
  status,
  children,
  footerAction,
  footerMeta,
}: {
  kind: string;
  menu?: ReactNode;
  name: string;
  qualifier?: string;
  status: ReactNode;
  children?: ReactNode;
  footerAction?: ReactNode;
  footerMeta?: ReactNode;
}) {
  return (
    <div className="flex flex-col p-4 rounded-card bg-card">
      <div className="flex items-center gap-2">
        <span className="text-[13px] font-medium text-ink-label">
          {kind}
        </span>
        {menu ? <div className="ml-auto flex-none">{menu}</div> : null}
      </div>
      <div className="mt-1 flex flex-col items-start gap-1">
        <span className="max-w-full truncate text-base font-medium text-ink dark:text-foreground">
          {name}
          {qualifier ? (
            <span className="font-mono text-[13px] tracking-tight text-ink-mute"> · {qualifier}</span>
          ) : null}
        </span>
        {status}
      </div>
      {children ? <div className="mt-2.5 flex-1">{children}</div> : <div className="flex-1" />}
      {footerAction || footerMeta ? (
        <div className="mt-3 flex items-center gap-2.5">
          {footerAction}
          {footerMeta ? (
            <span className="ml-auto text-[13px] font-medium text-ink-label">
              {footerMeta}
            </span>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
