import { describe, expect, it } from 'vitest';
import { contactLabel, contactSubline, rowReachFlag, rowTime } from './contact-status';

describe('rowReachFlag', () => {
  it('flags only the states that stop outreach outright', () => {
    expect(rowReachFlag('do_not_contact')).toBe('do_not_contact');
    expect(rowReachFlag('unsubscribed')).toBe('unsubscribed');
    expect(rowReachFlag('undeliverable')).toBe('undeliverable');
    expect(rowReachFlag('no_consent')).toBeNull();
    expect(rowReachFlag('reachable')).toBeNull();
  });
});

describe('contactLabel', () => {
  it('falls back from name to email to phone, ignoring blanks', () => {
    expect(contactLabel({ name: 'Kari Nordmann', email: 'kari@example.com', phone: null })).toBe(
      'Kari Nordmann',
    );
    expect(contactLabel({ name: '  ', email: 'kari@example.com', phone: null })).toBe(
      'kari@example.com',
    );
    expect(contactLabel({ name: null, email: null, phone: '+4712345678' })).toBe('+4712345678');
    expect(contactLabel({ name: null, email: null, phone: null })).toBeNull();
  });
});

describe('contactSubline', () => {
  it('prefers title and company', () => {
    expect(
      contactSubline({
        name: 'Kari',
        email: 'kari@example.com',
        phone: null,
        title: 'Head chef',
        companyName: 'Acme',
      }),
    ).toEqual({ title: 'Head chef', company: 'Acme', fallback: null });
  });

  it('shows the address the title line does not already repeat', () => {
    expect(
      contactSubline({ name: 'Kari', email: 'kari@example.com', phone: null, title: null, companyName: null }),
    ).toEqual({ title: null, company: null, fallback: 'kari@example.com' });
    expect(
      contactSubline({
        name: null,
        email: 'kari@example.com',
        phone: '+4712345678',
        title: null,
        companyName: null,
      }),
    ).toEqual({ title: null, company: null, fallback: '+4712345678' });
  });
});

describe('rowTime', () => {
  const row = { updatedAt: '2026-03-01T00:00:00.000Z', lastContactedAt: null };

  it('follows the sort the list uses', () => {
    expect(rowTime('updated', row)).toEqual({ at: row.updatedAt, kind: 'updated' });
    expect(rowTime('name', row)).toEqual({ at: row.updatedAt, kind: 'updated' });
    expect(rowTime('contacted', row)).toEqual({ at: null, kind: 'contacted' });
  });
});
