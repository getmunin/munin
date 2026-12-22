'use client';

import type { ReactNode } from 'react';
import { Button, DialogTitle } from '@getmunin/ui';
import { DialogEyebrow } from '../setup-dialog-kit';

export interface FrameButton {
  label: string;
  onClick?: () => void;
  disabled?: boolean;
  pending?: boolean;
}

export function ThrellDialogFrame({
  eyebrow,
  step,
  title,
  lede,
  secondary,
  primary,
  onSubmit,
  children,
}: {
  eyebrow: string;
  step?: string;
  title: string;
  lede?: string;
  secondary?: FrameButton;
  primary: FrameButton;
  onSubmit?: () => void;
  children?: ReactNode;
}) {
  return (
    <form
      className="flex min-h-0 flex-col"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit?.();
      }}
    >
      <div className="flex flex-col gap-1.5 border-b-[1px] border-rule-soft px-5 py-5 dark:border-rule-on-dark sm:px-8">
        <DialogEyebrow left={eyebrow} right={step ? <span>{step}</span> : undefined} />
        <DialogTitle>{title}</DialogTitle>
        {lede ? <p className="text-[14.5px] leading-relaxed text-ink-mute">{lede}</p> : null}
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto px-5 py-5 sm:px-8">
        {children}
      </div>
      <div className="flex flex-wrap justify-end gap-2.5 rounded-b-panel border-t-[1px] border-rule-soft bg-paper-deep px-5 py-3.5 dark:border-rule-on-dark dark:bg-secondary sm:px-8">
        {secondary ? (
          <Button
            type="button"
            variant="outline"
            onClick={secondary.onClick}
            disabled={secondary.disabled}
            pending={secondary.pending}
          >
            {secondary.label}
          </Button>
        ) : null}
        <Button
          type={onSubmit ? 'submit' : 'button'}
          onClick={primary.onClick}
          disabled={primary.disabled}
          pending={primary.pending}
        >
          {primary.label}
        </Button>
      </div>
    </form>
  );
}
