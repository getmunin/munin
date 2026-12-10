'use client';

import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useFormatter, useTranslations } from 'next-intl';
import { ArrowRight } from 'lucide-react';
import { Button, PageSpinner, Pill, buttonVariants, cn } from '@getmunin/ui';
import { api, ApiError } from '../../api';
import { Link } from '../../i18n-navigation';
import { LoadFailed } from '../load-failed';
import { ConsoleGone } from '../console-list';
import { PaneNotice } from '../dashboard/pane-notice';
import { usePaneLoadFailedProps } from '../../lib/use-load-failed-props';
import { initialsOf } from '../../lib/initials';
import { formatPhoneNumber } from '../../lib/format-phone';
import { useWidthAtLeast } from '../../lib/use-width-at-least';
import {
  customFieldRows,
  headerConversation,
  isInJourney,
  journeyRunTone,
} from '../../lib/contact-profile';
import { contactPath } from '../../lib/contacts-route';
import { collapseOutreachIntoConversations, type TimelineActor } from '../../lib/contact-timeline';
import { capitalize } from '../journeys/journey-labels';
import { useDocumentTitleDetail } from '../document-title';
import { ContactLink } from './contact-link';
import { ReachPill, WaitingPill } from './contact-status';
import { useSince } from './use-since';
import { ContactTimeline, TimelineFilter } from './contact-timeline';
import { useContactTimeline } from './use-contact-timeline';
import { useContactRecords } from './use-contact-records';
import { useConsoleEvents } from '../../lib/use-console-events';
import { CONTACT_PANE_EVENT_PREFIXES, eventsTouchContact } from '../../lib/contact-events';
import { ContactRecords } from './contact-records';
import type { ContactProfileDto } from './types';

const LIST = 'divide-y divide-rule-soft dark:divide-rule-on-dark';
const ITEM_LINK =
  'rounded-sm underline-offset-[3px] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';
const REACH_LINK =
  'rounded-sm underline decoration-rule-field decoration-1 underline-offset-[3px] transition-colors duration-fast hover:text-ink hover:decoration-current focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:hover:text-foreground';
const TWO_COLUMN_MIN_WIDTH = 960;
const HEADER_PILL = 'px-2.5 py-[5px] text-sm';
const FIGURE_COLUMNS: Record<number, string> = {
  1: 'grid-cols-1',
  2: 'grid-cols-2',
  3: 'grid-cols-3',
  4: 'grid-cols-2 sm:grid-cols-4',
};

function SectionTitle({ id, children }: { id: string; children: ReactNode }) {
  return (
    <h3 id={id} className="mb-4 text-base font-semibold text-ink dark:text-foreground">
      {children}
    </h3>
  );
}

function Figure({
  value,
  label,
  note,
  href,
  linkLabel,
}: {
  value: ReactNode;
  label: string;
  note?: string | null;
  href?: string;
  linkLabel?: string;
}) {
  return (
    <div className="flex min-w-0 flex-col">
      <dt className="order-2 mt-1 text-sm text-ink-mute dark:text-foreground/60">
        {href ? (
          <Link
            href={href}
            aria-label={linkLabel}
            className="rounded-sm text-ink underline decoration-rule-field underline-offset-[3px] hover:decoration-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:text-foreground dark:decoration-white/30 dark:hover:decoration-white"
          >
            {label}
          </Link>
        ) : (
          label
        )}
      </dt>
      <dd className="order-1 text-[28px] font-semibold leading-none tracking-title tabular-nums text-ink dark:text-foreground">
        {value}
      </dd>
      {note ? <dd className="order-3 text-sm text-ink-mute dark:text-foreground/60">{note}</dd> : null}
    </div>
  );
}

function Group({
  id,
  title,
  count,
  children,
}: {
  id: string;
  title: string;
  count?: number;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="min-w-0">
      <h3 id={id} className="mb-1 flex items-baseline gap-2 text-base font-semibold text-ink dark:text-foreground">
        {title}
        {count !== undefined && count > 1 ? (
          <span className="text-sm font-normal tabular-nums text-ink-mute dark:text-foreground/50">{count}</span>
        ) : null}
      </h3>
      {children}
    </section>
  );
}

function Item({ title, meta, trailing }: { title: ReactNode; meta?: ReactNode; trailing?: ReactNode }) {
  return (
    <li className="flex min-w-0 items-start justify-between gap-3 py-3">
      <div className="min-w-0">
        <div className="break-words text-base text-ink dark:text-foreground">{title}</div>
        {meta ? <div className="mt-0.5 text-sm text-ink-mute dark:text-foreground/60">{meta}</div> : null}
      </div>
      {trailing ? <div className="shrink-0 pt-px">{trailing}</div> : null}
    </li>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[minmax(0,8rem)_minmax(0,1fr)] gap-3 border-b border-rule-soft py-3 last:border-b-0 dark:border-rule-on-dark">
      <dt className="text-sm text-ink-mute dark:text-foreground/60">{label}</dt>
      <dd className="min-w-0 break-words text-base text-ink dark:text-foreground">{children}</dd>
    </div>
  );
}

function PendingGroup({ proposals }: { proposals: ContactProfileDto['pendingProposals'] }) {
  const t = useTranslations('dashboard.contacts');
  const since = useSince();
  return (
    <Group id="contact-pending" title={t('pending.title')} count={proposals.length}>
      <ul className={LIST}>
        {proposals.map((proposal) => (
          <Item
            key={proposal.id}
            title={
              <Link href={`/dashboard/review/${proposal.id}`} className={ITEM_LINK}>
                {proposal.subject ?? t('pending.noSubject')}
              </Link>
            }
            meta={[
              t.has(`pending.kind.${proposal.kind}`) ? t(`pending.kind.${proposal.kind}`) : null,
              since(proposal.createdAt),
            ]
              .filter(Boolean)
              .join(' · ')}
          />
        ))}
      </ul>
    </Group>
  );
}

function NextMove({ move }: { move: NonNullable<ContactProfileDto['nextMove']> }) {
  const t = useTranslations('dashboard.contacts.insight.nextMove');
  const since = useSince();
  const onTeam = move.waitingOn === 'team';
  return (
    <Link
      href={`/dashboard/conversations/${move.conversationId}`}
      className="group mb-6 flex items-center gap-3 rounded-lg bg-paper-deep px-4 py-3.5 text-base transition-colors duration-fast hover:bg-ink/[0.07] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:bg-white/[0.05] dark:hover:bg-white/[0.08]"
    >
      <span
        aria-hidden
        className={cn(
          'size-2.5 shrink-0 rounded-full',
          onTeam ? 'bg-ink dark:bg-foreground' : 'bg-ink-mute/45 dark:bg-foreground/45',
        )}
      />
      <span className="min-w-0 flex-1">
        <span className="font-medium text-ink underline-offset-[3px] group-hover:underline dark:text-foreground">
          {onTeam ? t('team') : t('contact')}
        </span>
        <span className="text-ink-mute dark:text-foreground/60">
          {' · '}
          {onTeam ? t('teamSince', { when: since(move.since) }) : t('contactSince', { when: since(move.since) })}
        </span>
      </span>
      <ArrowRight
        aria-hidden
        className="size-4 shrink-0 text-ink-mute transition-transform duration-fast ease-munin group-hover:translate-x-0.5 dark:text-foreground/60"
      />
    </Link>
  );
}

function Empty({ children }: { children: ReactNode }) {
  return <span className="text-ink-mute dark:text-foreground/50">{children}</span>;
}

export function ContactPane({
  contactId,
  onCompany,
  refreshKey = 0,
}: {
  contactId: string;
  onCompany: (companyId: string) => void;
  refreshKey?: number;
}) {
  const t = useTranslations('dashboard.contacts');
  const tTimeline = useTranslations('dashboard.contacts.timeline');
  const tRun = useTranslations('dashboard.journeys.runState');
  const tCommon = useTranslations('common');
  const format = useFormatter();
  const since = useSince();
  const buildPaneLoadFailedProps = usePaneLoadFailedProps();
  const [profile, setProfile] = useState<ContactProfileDto | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [retrying, setRetrying] = useState(false);
  const [paneRef, wide] = useWidthAtLeast<HTMLElement>(TWO_COLUMN_MIN_WIDTH);
  const [actorFilter, setActorFilter] = useState<TimelineActor | null>(null);
  const [liveTick, setLiveTick] = useState(0);
  useConsoleEvents(CONTACT_PANE_EVENT_PREFIXES, (events) => {
    if (eventsTouchContact(events, contactId)) setLiveTick((n) => n + 1);
  });
  const timeline = useContactTimeline(contactId, actorFilter, refreshKey + liveTick);
  const records = useContactRecords(contactId, refreshKey);
  const entries = useMemo(() => collapseOutreachIntoConversations(timeline.items), [timeline.items]);
  useDocumentTitleDetail(profile ? (profile.contact.name ?? profile.contact.email) : null);

  const load = useCallback(
    () => api<ContactProfileDto>(`/v1/crm/contacts/${encodeURIComponent(contactId)}`),
    [contactId],
  );

  useEffect(() => {
    let cancelled = false;
    load()
      .then((next) => {
        if (cancelled) return;
        setProfile(next);
        setError(null);
      })
      .catch((err: unknown) => {
        if (!cancelled && err instanceof ApiError) setError(err);
      });
    return () => {
      cancelled = true;
    };
  }, [load, refreshKey, liveTick]);

  const retry = async () => {
    setRetrying(true);
    try {
      setProfile(await load());
      setError(null);
    } catch (err) {
      if (err instanceof ApiError) setError(err);
    } finally {
      setRetrying(false);
    }
  };

  if (error && !profile) {
    if (error.status === 404) return <ConsoleGone>{t('gone')}</ConsoleGone>;
    return (
      <section className="flex min-h-0 flex-col justify-center bg-paper px-8 dark:bg-background" role="alert">
        <LoadFailed
          {...buildPaneLoadFailedProps(
            t('detailFailed'),
            'Contact · profile fetch failed',
            error,
            () => void retry(),
            retrying,
          )}
        />
      </section>
    );
  }

  if (!profile) {
    return (
      <section className="flex min-h-0 flex-col bg-paper dark:bg-background">
        <PageSpinner className="flex-1" />
      </section>
    );
  }

  const { contact, company, owner, colleagues, pendingProposals, segments, journeys, deals, stats } = profile;
  const customFields = customFieldRows(contact.customFields);
  const displayName = contact.name ?? contact.email ?? contact.phone ?? t('unnamed');
  const phone = contact.phone ? formatPhoneNumber(contact.phone) : null;
  const reachEmail = contact.name ? contact.email : null;
  const lawfulBasis =
    contact.consentLawfulBasis && tTimeline.has(`lawfulBasis.${contact.consentLawfulBasis}`)
      ? tTimeline(`lawfulBasis.${contact.consentLawfulBasis}`)
      : null;
  const deliverability =
    contact.deliverability && tTimeline.has(`deliverability.${contact.deliverability.state}`)
      ? tTimeline(`deliverability.${contact.deliverability.state}`)
      : null;
  const date = (iso: string) => format.dateTime(new Date(iso), { dateStyle: 'medium' });
  const money = (cents: number, currency: string | null) =>
    currency
      ? format.number(cents / 100, { style: 'currency', currency, maximumFractionDigits: 0 })
      : format.number(cents / 100);
  const figures = [
    {
      key: 'conversations',
      value: stats.conversations,
      label: t('insight.conversations', { count: stats.conversations }),
      note: stats.openConversations > 0 ? t('insight.open', { count: stats.openConversations }) : null,
    },
    { key: 'messages', value: stats.messagesFromContact, label: t('insight.messages', { count: stats.messagesFromContact }), note: null },
    {
      key: 'emails',
      value: stats.outreachSent + stats.broadcastsReceived,
      label: t('insight.emailsSent', { count: stats.outreachSent + stats.broadcastsReceived }),
      note: null,
    },
    { key: 'pageViews', value: stats.pageViews30d, label: t('insight.pageViews', { count: stats.pageViews30d }), note: null },
  ].filter((figure) => figure.value > 0);
  const header = headerConversation(profile.nextMove, stats);
  const conversationsHref = `/dashboard/conversations?contact=${encodeURIComponent(contact.id)}`;
  const recency = [
    stats.lastMessageAt && !profile.nextMove
      ? t('insight.lastMessage', { when: since(stats.lastMessageAt) })
      : null,
    stats.lastSeenAt ? t('insight.lastSeen', { when: since(stats.lastSeenAt) }) : null,
    contact.lastContactedAt ? t('insight.lastContacted', { when: since(contact.lastContactedAt) }) : null,
  ].filter((v): v is string => !!v);
  const linked = Boolean(company) || journeys.length > 0 || deals.length > 0 || segments.length > 0;

  return (
    <section ref={paneRef} className="flex min-h-0 flex-col overflow-y-auto bg-paper dark:bg-background">
      <header className="flex flex-col gap-4 border-b border-rule-soft px-5 pb-5 pt-5 md:flex-row md:items-start md:justify-between md:px-8 md:pt-6 dark:border-rule-on-dark">
        <div className="min-w-0">
          <div className="flex min-w-0 items-center gap-4">
            <span
              aria-hidden
              className="flex size-14 shrink-0 items-center justify-center rounded-full bg-paper-deep text-lg font-medium text-ink dark:bg-white/[0.08] dark:text-foreground"
            >
              {initialsOf(displayName)}
            </span>
            <div className="min-w-0">
              <h2 className="truncate text-[28px] font-semibold leading-[1.1] tracking-display text-ink md:text-[32px] dark:text-foreground">
                {displayName}
              </h2>
              {contact.title || company ? (
                <p className="mt-1 break-words text-base text-ink md:truncate dark:text-foreground">
                  {contact.title}
                  {contact.title && company ? ' · ' : null}
                  {company ? (
                    <button
                      type="button"
                      onClick={() => onCompany(company.id)}
                      title={t('showCompany', { company: company.name })}
                      className={REACH_LINK}
                    >
                      {company.name}
                    </button>
                  ) : null}
                </p>
              ) : null}
              {reachEmail || phone ? (
                <p className="mt-1 flex min-w-0 flex-wrap gap-x-3 gap-y-0.5 text-sm text-ink-mute dark:text-foreground/60">
                  {reachEmail ? (
                    <a href={`mailto:${reachEmail}`} className={cn(REACH_LINK, 'min-w-0 break-all')}>
                      {reachEmail}
                    </a>
                  ) : null}
                  {phone && contact.phone ? (
                    <a href={`tel:${contact.phone}`} className={cn(REACH_LINK, 'whitespace-nowrap')}>
                      {phone}
                    </a>
                  ) : null}
                </p>
              ) : null}
            </div>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-1.5">
            <ReachPill reach={profile.reach} className={HEADER_PILL} />
            {profile.nextMove ? <WaitingPill waitingOn={profile.nextMove.waitingOn} className={HEADER_PILL} /> : null}
            {isInJourney(journeys) ? (
              <Pill tone="ink" marker="none" className={HEADER_PILL}>
                {t('inJourney')}
              </Pill>
            ) : null}
            {contact.tags.map((tag) => (
              <Pill key={tag} tone="draft" marker="none" className={HEADER_PILL}>
                {tag}
              </Pill>
            ))}
          </div>
        </div>
        {header ? (
          <Link
            href={`/dashboard/conversations/${header.id}`}
            className={cn(buttonVariants({ variant: 'outline' }), 'shrink-0 self-start')}
          >
            {header.kind === 'reply'
              ? t('replyToContact')
              : stats.conversations > 1
                ? t('openLatestConversation')
                : t('openConversation')}
          </Link>
        ) : null}
      </header>

      {profile.mergedInto || profile.duplicates.length > 0 ? (
        <div className="flex flex-col gap-3 px-5 pt-6 md:px-8">
          {profile.mergedInto ? (
            <PaneNotice
              tone="info"
              size="md"
              eyebrow={t('notices.mergedTitle')}
              action={
                <Link href={contactPath(profile.mergedInto.id)} className={cn(buttonVariants({ variant: 'outline' }), 'shrink-0')}>
                  {t('notices.openKept', { name: profile.mergedInto.name ?? t('unnamed') })}
                </Link>
              }
            >
              {t('notices.merged', { name: profile.mergedInto.name ?? t('unnamed') })}
            </PaneNotice>
          ) : null}
          {profile.duplicates.map((duplicate) => (
            <PaneNotice
              key={duplicate.proposalId}
              tone="info"
              size="md"
              eyebrow={t('notices.duplicateTitle')}
              action={
                <Link
                  href={`/dashboard/review/${duplicate.proposalId}`}
                  className={cn(buttonVariants({ variant: 'outline' }), 'shrink-0')}
                >
                  {t('notices.reviewDuplicate')}
                </Link>
              }
            >
              {t.rich('notices.duplicate', {
                name: duplicate.otherName ?? duplicate.otherEmail ?? t('unnamed'),
                link: (chunks) => <ContactLink contactId={duplicate.otherId}>{chunks}</ContactLink>,
              })}
            </PaneNotice>
          ))}
        </div>
      ) : null}

      <div
        className={cn(
          'grid flex-1 gap-12 px-5 py-8 md:px-8',
          wide ? 'grid-cols-[minmax(0,1fr)_360px] grid-rows-[auto_1fr]' : '',
        )}
      >
        <section
          aria-labelledby="contact-insight"
          className={cn('min-w-0', wide ? 'col-start-1 row-start-1' : '')}
        >
          <SectionTitle id="contact-insight">{t('insight.title')}</SectionTitle>
          {profile.nextMove ? <NextMove move={profile.nextMove} /> : null}
          {figures.length > 0 ? (
            <dl className={cn('grid gap-x-4 gap-y-5 sm:gap-x-6', FIGURE_COLUMNS[figures.length])}>
              {figures.map((figure) => (
                <Figure
                  key={figure.key}
                  value={format.number(figure.value)}
                  label={figure.label}
                  note={figure.note}
                  href={figure.key === 'conversations' ? conversationsHref : undefined}
                  linkLabel={
                    figure.key === 'conversations'
                      ? t('allConversations', { count: stats.conversations })
                      : undefined
                  }
                />
              ))}
            </dl>
          ) : (
            <p className="text-base text-ink-mute dark:text-foreground/60">{t('insight.quiet')}</p>
          )}
          {recency.length > 0 ? (
            <p className="mt-5 text-sm text-ink-mute dark:text-foreground/60">{recency.join(' · ')}</p>
          ) : null}
          {contact.aiSummary || contact.aiNextAction ? (
            <div className="mt-5 space-y-3 rounded-xl bg-paper-deep px-5 py-4 dark:bg-white/[0.04]">
              {contact.aiSummary ? (
                <div>
                  <p className="text-sm font-semibold text-ink dark:text-foreground">{t('insight.summary')}</p>
                  <p className="mt-1 whitespace-pre-line text-base leading-relaxed text-ink dark:text-foreground">
                    {contact.aiSummary}
                  </p>
                </div>
              ) : null}
              {contact.aiNextAction ? (
                <div>
                  <p className="text-sm font-semibold text-ink dark:text-foreground">{t('insight.nextAction')}</p>
                  <p className="mt-1 text-base leading-relaxed text-ink dark:text-foreground">
                    {contact.aiNextAction}
                  </p>
                </div>
              ) : null}
            </div>
          ) : null}
        </section>

        <section
          aria-labelledby="contact-timeline"
          className={cn(
            'min-w-0',
            wide ? 'col-start-1 row-start-2' : 'order-last border-t border-rule-soft pt-8 dark:border-rule-on-dark',
          )}
        >
          <div className="mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <h3 id="contact-timeline" className="text-base font-semibold text-ink dark:text-foreground">
              {tTimeline('title')}
            </h3>
            <TimelineFilter value={actorFilter} onChange={setActorFilter} />
          </div>
          {timeline.loaded ? (
            <ContactTimeline
              items={entries}
              filtered={actorFilter !== null}
              hasMore={timeline.nextCursor !== null}
              loadingMore={timeline.loadingMore}
              moreFailed={timeline.moreFailed}
              onLoadMore={() => void timeline.loadMore()}
              awaitingConversationId={
                profile.nextMove?.waitingOn === 'team' ? profile.nextMove.conversationId : null
              }
            />
          ) : timeline.error ? (
            <div role="alert" className="flex flex-wrap items-center gap-3">
              <p className="text-base text-ink-mute dark:text-foreground/60">{tTimeline('failed')}</p>
              <Button variant="outline" size="sm" onClick={timeline.retry}>
                {tCommon('retry')}
              </Button>
            </div>
          ) : (
            <PageSpinner className="py-8" />
          )}
        </section>

        <aside
          className={cn(
            'grid min-w-0 content-start gap-10 border-rule-soft dark:border-rule-on-dark',
            wide ? 'col-start-2 row-span-2 row-start-1 border-l pl-8' : 'border-t pt-8',
          )}
        >
          {pendingProposals.length > 0 ? <PendingGroup proposals={pendingProposals} /> : null}

          {company ? (
            <Group id="contact-company" title={t('affiliation.company')}>
              <ul className={LIST}>
                <Item
                  title={
                    <button
                      type="button"
                      onClick={() => onCompany(company.id)}
                      title={t('showCompany', { company: company.name })}
                      className={cn(ITEM_LINK, 'text-left')}
                    >
                      {company.name}
                    </button>
                  }
                  meta={company.domain}
                />
              </ul>
              {colleagues.length > 0 ? (
                <div className="mt-3">
                  <p className="mb-2 text-sm text-ink-mute dark:text-foreground/60">
                    {t('affiliation.colleagues', { count: colleagues.length })}
                  </p>
                  <ul className="space-y-1.5">
                    {colleagues.map((colleague) => {
                      const colleagueName = colleague.name ?? colleague.email ?? t('unnamed');
                      return (
                        <li key={colleague.id} className="flex min-w-0 items-center gap-2.5">
                          <span
                            aria-hidden
                            className="flex size-6 shrink-0 items-center justify-center rounded-full bg-paper-deep text-[11px] font-medium text-ink dark:bg-white/[0.08] dark:text-foreground"
                          >
                            {initialsOf(colleagueName)}
                          </span>
                          <span className="min-w-0 truncate text-base text-ink dark:text-foreground">
                            <ContactLink contactId={colleague.id}>{colleagueName}</ContactLink>
                            {colleague.title ? (
                              <span className="text-ink-mute dark:text-foreground/60"> · {colleague.title}</span>
                            ) : null}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ) : null}
            </Group>
          ) : null}

          {journeys.length > 0 ? (
            <Group id="contact-journeys" title={t('affiliation.journeys')} count={journeys.length}>
              <ul className={LIST}>
                {journeys.map((run) => (
                  <Item
                    key={run.enrollmentId}
                    title={
                      <Link href={`/dashboard/journeys/${run.journeyId}`} className={ITEM_LINK}>
                        {run.journeyName}
                      </Link>
                    }
                    meta={[run.goalReachedAt ? t('affiliation.goalReached') : null, date(run.enteredAt)]
                      .filter(Boolean)
                      .join(' · ')}
                    trailing={
                      tRun.has(run.state) ? (
                        <Pill tone={journeyRunTone(run.state, run.goalReachedAt !== null)} marker="none">
                          {capitalize(tRun(run.state))}
                        </Pill>
                      ) : null
                    }
                  />
                ))}
              </ul>
            </Group>
          ) : null}

          {deals.length > 0 ? (
            <Group id="contact-deals" title={t('affiliation.deals')} count={deals.length}>
              <ul className={LIST}>
                {deals.map((deal) => (
                  <Item
                    key={deal.id}
                    title={deal.name}
                    meta={
                      deal.winLoss && deal.winLoss !== 'open' && tTimeline.has(`dealOutcome.${deal.winLoss}`)
                        ? tTimeline(`dealOutcome.${deal.winLoss}`)
                        : deal.stageName
                    }
                    trailing={
                      deal.amountCents !== null ? (
                        <span className="text-base font-medium tabular-nums text-ink dark:text-foreground">
                          {money(deal.amountCents, deal.currency)}
                        </span>
                      ) : null
                    }
                  />
                ))}
              </ul>
            </Group>
          ) : null}

          {segments.length > 0 ? (
            <Group id="contact-segments" title={t('affiliation.segments')} count={segments.length}>
              <div className="flex flex-wrap gap-1.5">
                {segments.map((segment) => (
                  <Pill key={segment.id} tone="ink" marker="none">
                    {segment.name}
                  </Pill>
                ))}
              </div>
            </Group>
          ) : null}

          {!linked ? (
            <p className="text-base text-ink-mute dark:text-foreground/60">{t('affiliation.unlinked')}</p>
          ) : null}

          <ContactRecords state={records} />

          <Group id="contact-about" title={t('about.title')}>
            <dl>
              {owner ? <Fact label={t('about.owner')}>{owner.name ?? owner.email}</Fact> : null}
              {contact.address ? (
                <Fact label={t('about.address')}>
                  <span className="whitespace-pre-line">{contact.address}</span>
                </Fact>
              ) : null}
              <Fact label={t('about.consent')}>
                {contact.consentGivenAt ? (
                  [lawfulBasis, date(contact.consentGivenAt)].filter(Boolean).join(' · ')
                ) : (
                  <Empty>{t('about.noConsent')}</Empty>
                )}
              </Fact>
              {deliverability ? <Fact label={t('about.deliverability')}>{deliverability}</Fact> : null}
              <Fact label={t('about.created')}>{date(contact.createdAt)}</Fact>
            </dl>
          </Group>

          {customFields.length > 0 ? (
            <Group id="contact-fields" title={t('customFields.title')}>
              <dl>
                {customFields.map((field) => (
                  <Fact key={field.key} label={field.label}>
                    {field.value}
                  </Fact>
                ))}
              </dl>
            </Group>
          ) : null}
        </aside>
      </div>

      <p className="border-t border-rule-soft px-5 py-4 text-[13px] text-ink-mute md:px-8 dark:border-rule-on-dark">
        {t('readOnlyHint')}
      </p>
    </section>
  );
}
