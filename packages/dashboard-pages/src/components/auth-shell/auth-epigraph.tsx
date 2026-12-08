'use client';

import Image from 'next/image';
import { useTranslations } from 'next-intl';
import type { AuthState, AuthFooter } from './epigraphs';

const STATE_TO_VARIANT: Record<AuthState, string> = {
  login: 'login',
  'login-error': 'loginError',
  signup: 'signup',
  forgot: 'forgot',
  reset: 'reset',
  'reset-done': 'reset',
  invite: 'invite',
  'invite-bad': 'inviteBad',
};

const AUTH_BACKDROP_SRC = '/auth-raven.webp';

interface AuthEpigraphProps {
  state: AuthState;
  footer: AuthFooter;
}

export function AuthEpigraph({ state, footer }: AuthEpigraphProps) {
  const t = useTranslations('auth.epigraphs');
  const tCite = useTranslations('auth');
  const variant = STATE_TO_VARIANT[state];

  return (
    <aside className="relative hidden overflow-hidden bg-bone md:flex md:items-end md:px-20 md:pb-28 md:pt-24">
      <Image
        src={AUTH_BACKDROP_SRC}
        alt=""
        fill
        priority
        sizes="50vw"
        className="object-cover object-[88%_center]"
      />
      <div
        aria-hidden
        className="absolute inset-0 bg-[linear-gradient(to_top,rgba(12,12,12,0.82),rgba(12,12,12,0.35)_55%,rgba(12,12,12,0)_80%)]"
      />
      <div className="relative max-w-[620px]">
        <div className="mb-[18px] text-[13px] font-medium text-white/75">
          {t(`${variant}.eyebrow`)}
        </div>
        <blockquote className="m-0 text-[clamp(28px,2.6vw,40px)] leading-[1.2] tracking-[-0.01em] text-white font-semibold">
          {t(`${variant}.quote`)}
        </blockquote>
        <cite className="mt-7 block font-mono text-[13px] not-italic tracking-wide text-white/75 before:content-['—_']">
          {tCite('cite')}
        </cite>
      </div>
      <div className="absolute bottom-8 right-14 inline-flex items-center gap-[18px] font-mono text-[13px] text-white/65">
        {footer.map((line, idx) => (
          <span key={line} className="contents">
            {idx > 0 && <span aria-hidden>·</span>}
            <span>{line}</span>
          </span>
        ))}
      </div>
    </aside>
  );
}
