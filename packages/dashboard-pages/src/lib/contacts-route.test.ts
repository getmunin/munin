import { describe, expect, it } from 'vitest';
import { contactPath, contactsListPath, parseContactId, readContactFilters } from './contacts-route';

const blank = { q: '', segment: '', status: '', waiting: '', company: '', sort: '' };

describe('contact routes', () => {
  it('round-trips a contact id through the path', () => {
    expect(parseContactId(contactPath('cct_1'))).toBe('cct_1');
    expect(parseContactId('/dashboard/contacts')).toBeNull();
    expect(parseContactId('/dashboard/content/kb/cct_1')).toBeNull();
  });
});

describe('readContactFilters', () => {
  it('drops values it does not know and defaults the sort', () => {
    expect(readContactFilters({ ...blank, status: 'vip', waiting: 'later', sort: 'size' })).toEqual({
      segment: '',
      status: '',
      waiting: '',
      company: '',
      sort: 'updated',
    });
  });

  it('keeps known values', () => {
    const filters = readContactFilters({
      ...blank,
      segment: 'cseg_1',
      status: 'unsubscribed',
      waiting: 'team',
      company: 'cco_1',
      sort: 'name',
    });
    expect(filters).toEqual({
      segment: 'cseg_1',
      status: 'unsubscribed',
      waiting: 'team',
      company: 'cco_1',
      sort: 'name',
    });
  });
});

describe('contactsListPath', () => {
  it('asks for the plain directory when nothing is set', () => {
    expect(contactsListPath(readContactFilters(blank), '')).toBe('/v1/crm/contacts');
  });

  it('maps every filter to the API parameter names and leaves the default sort out', () => {
    const path = contactsListPath(
      { segment: 'cseg_1', status: 'no_consent', waiting: 'contact', company: 'cco_1', sort: 'contacted' },
      'ola',
    );
    const params = new URL(path, 'http://x').searchParams;
    expect(Object.fromEntries(params)).toEqual({
      q: 'ola',
      segmentId: 'cseg_1',
      companyId: 'cco_1',
      status: 'no_consent',
      waiting: 'contact',
      sort: 'contacted',
    });
  });
});
