import * as React from 'react';

import { cn } from '../cn';

type RailNavProps = React.ComponentProps<'nav'>;

function RailNav({ className, ...props }: RailNavProps) {
  return (
    <nav
      data-slot="rail-nav"
      className={cn('hidden w-56 shrink-0 md:block', className)}
      {...props}
    />
  );
}

interface RailGroupProps extends React.ComponentProps<'div'> {
  label: React.ReactNode;
}

function RailGroup({ label, className, children, ...props }: RailGroupProps) {
  return (
    <div data-slot="rail-group" className={cn('mb-6', className)} {...props}>
      <p className="px-3 pb-3 block text-ink-mute text-[13px] font-medium">
        {label}
      </p>
      <ul className="space-y-px">{children}</ul>
    </div>
  );
}

function railItemClass(active?: boolean) {
  return cn(
    'flex items-center justify-between gap-2 rounded-full px-3 py-1.5 text-[14.5px] transition-colors duration-fast ease-munin',
    active
      ? 'bg-paper-deep text-ink font-medium dark:bg-card dark:text-foreground'
      : 'text-ink-soft hover:bg-paper-deep hover:text-ink dark:text-foreground/70 dark:hover:bg-card dark:hover:text-foreground',
  );
}

interface RailItemProps {
  active?: boolean;
  count?: React.ReactNode;
  children: React.ReactNode;
  asChild?: never;
  render: React.ReactElement<{ className?: string; children?: React.ReactNode }>;
}

function RailItem({ active, count, children, render }: RailItemProps) {
  const inner = (
    <>
      <span className="truncate">{children}</span>
      {count != null ? (
        <span
          className={cn(
            'text-[13px] font-medium',
            active ? 'text-cobalt dark:text-cobalt-soft' : 'text-ink-mute',
          )}
        >
          {count}
        </span>
      ) : null}
    </>
  );

  return (
    <li>
      {React.cloneElement(render, {
        className: cn(railItemClass(active), render.props.className),
        children: inner,
      })}
    </li>
  );
}

export { RailNav, RailGroup, RailItem, railItemClass };
