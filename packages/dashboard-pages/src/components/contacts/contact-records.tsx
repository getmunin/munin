'use client';

import type { ReactNode } from 'react';
import { useFormatter, useTranslations } from 'next-intl';
import type { ContactBooking, ContactOrder, DomainRecords, RecordGroup } from './types';
import type { ContactRecordsState } from './use-contact-records';

const LIST = 'divide-y divide-rule-soft dark:divide-rule-on-dark';
const MUTE = 'text-sm text-ink-mute dark:text-foreground/60';

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="min-w-0">
      <h3 id={id} className="mb-1 text-base font-semibold text-ink dark:text-foreground">
        {title}
      </h3>
      {children}
    </section>
  );
}

function Row({ title, meta, trailing }: { title: ReactNode; meta?: ReactNode; trailing?: ReactNode }) {
  return (
    <li className="flex min-w-0 items-start justify-between gap-3 py-3">
      <div className="min-w-0">
        <div className="break-words text-base font-medium text-ink dark:text-foreground">{title}</div>
        {meta ? <div className={`mt-0.5 ${MUTE}`}>{meta}</div> : null}
      </div>
      {trailing ? <div className="shrink-0 pt-px text-base tabular-nums text-ink dark:text-foreground">{trailing}</div> : null}
    </li>
  );
}

function RetryButton({ onClick }: { onClick: () => void }) {
  const tCommon = useTranslations('common');
  return (
    <button
      type="button"
      onClick={onClick}
      className="font-medium text-ink underline decoration-ink/30 underline-offset-2 hover:decoration-ink dark:text-foreground dark:decoration-white/30 dark:hover:decoration-white"
    >
      {tCommon('retry')}
    </button>
  );
}

function SkeletonRows() {
  return (
    <ul aria-hidden className={LIST}>
      {[0, 1].map((n) => (
        <li key={n} className="py-3">
          <div className="h-3.5 w-2/5 rounded bg-paper-deep dark:bg-white/[0.06]" />
          <div className="mt-2 h-3 w-3/5 rounded bg-paper-deep dark:bg-white/[0.06]" />
        </li>
      ))}
    </ul>
  );
}

function Groups<T>({
  domain,
  emptyLabel,
  failedLabel,
  render,
  onRetry,
}: {
  domain: Extract<DomainRecords<T>, { state: 'ready' }>;
  emptyLabel: string;
  failedLabel: (name: string) => string;
  render: (item: T) => ReactNode;
  onRetry: () => void;
}) {
  const named = domain.groups.length > 1;
  return (
    <div className="space-y-3">
      {domain.groups.map((group: RecordGroup<T>) => (
        <div key={group.connection.id}>
          {named ? <p className={`mt-2 ${MUTE}`}>{group.connection.name}</p> : null}
          {group.state === 'error' ? (
            <p className={`py-2.5 ${MUTE}`}>
              {failedLabel(group.connection.name)}{' '}
              <RetryButton onClick={onRetry} />
            </p>
          ) : group.items.length === 0 ? (
            <p className={`py-2.5 ${MUTE}`}>{emptyLabel}</p>
          ) : (
            <ul className={LIST}>{group.items.map(render)}</ul>
          )}
        </div>
      ))}
    </div>
  );
}

export function ContactRecords({ state }: { state: ContactRecordsState }) {
  const t = useTranslations('dashboard.contacts.records');
  const format = useFormatter();
  const { records, failed, retry } = state;

  if (!records) {
    if (failed) {
      return (
        <p className={MUTE}>
          {t('failed')}{' '}
          <RetryButton onClick={retry} />
        </p>
      );
    }
    return (
      <Section id="contact-records-loading" title={t('loading')}>
        <SkeletonRows />
      </Section>
    );
  }

  const money = (order: ContactOrder) => {
    const amount = Number(order.total);
    return Number.isFinite(amount)
      ? format.number(amount, { style: 'currency', currency: order.currency })
      : `${order.total} ${order.currency}`;
  };

  const orderRow = (order: ContactOrder) => (
    <Row
      key={order.orderRef}
      title={order.orderNumber}
      meta={[
        format.dateTime(new Date(order.createdAt), { dateStyle: 'medium' }),
        t('orders.items', { count: order.itemCount }),
        order.fulfillmentStatus ?? order.status,
      ]
        .filter(Boolean)
        .join(' · ')}
      trailing={money(order)}
    />
  );

  const bookingRow = (booking: ContactBooking) => (
    <Row
      key={booking.bookingRef}
      title={format.dateTime(new Date(booking.startsAt), { dateStyle: 'medium', timeStyle: 'short' })}
      meta={[booking.venue, t('bookings.party', { count: booking.partySize }), booking.status, booking.confirmationCode]
        .filter(Boolean)
        .join(' · ')}
    />
  );

  const sections: ReactNode[] = [];
  if (records.orders.state !== 'none') {
    sections.push(
      <Section key="orders" id="contact-orders" title={t('orders.title')}>
        {records.orders.state === 'no_email' ? (
          <p className={`py-2.5 ${MUTE}`}>{t('noEmail')}</p>
        ) : (
          <Groups
            domain={records.orders}
            emptyLabel={t('orders.empty')}
            failedLabel={(name) => t('groupFailed', { name })}
            render={orderRow}
            onRetry={retry}
          />
        )}
      </Section>,
    );
  }
  if (records.bookings.state !== 'none') {
    sections.push(
      <Section key="bookings" id="contact-bookings" title={t('bookings.title')}>
        {records.bookings.state === 'no_email' ? (
          <p className={`py-2.5 ${MUTE}`}>{t('noEmail')}</p>
        ) : (
          <Groups
            domain={records.bookings}
            emptyLabel={t('bookings.empty')}
            failedLabel={(name) => t('groupFailed', { name })}
            render={bookingRow}
            onRetry={retry}
          />
        )}
      </Section>,
    );
  }
  return sections.length > 0 ? <>{sections}</> : null;
}
