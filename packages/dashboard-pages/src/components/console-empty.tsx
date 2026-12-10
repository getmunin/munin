import type { ReactNode } from 'react';

export function ConsoleEmptyText({ title, body }: { title?: ReactNode; body: ReactNode }) {
  return (
    <>
      {title ? (
        <p className="mb-1 text-base font-semibold text-ink dark:text-foreground">
          {title}
        </p>
      ) : null}
      <p className="max-w-[46ch] text-sm leading-relaxed text-ink-soft dark:text-foreground/80">
        {body}
      </p>
    </>
  );
}

export function ConsoleListEmpty({
  title,
  body,
  tone = 'quiet',
}: {
  title?: ReactNode;
  body: ReactNode;
  tone?: 'quiet' | 'welcome';
}) {
  if (tone === 'welcome') {
    return (
      <li className="px-5 pb-6 pt-8">
        {title ? (
          <p className="text-balance text-[22px] font-semibold leading-[1.18] tracking-title text-ink dark:text-foreground">
            {title}
          </p>
        ) : null}
        <p className="mt-2 max-w-[46ch] text-[14.5px] leading-[1.5] text-ink-mute">{body}</p>
      </li>
    );
  }
  return (
    <li className="px-5 py-5">
      <ConsoleEmptyText title={title} body={body} />
    </li>
  );
}
