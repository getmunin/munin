import {
  CONTACT_REACH,
  CONTACT_SORTS,
  WAITING_ON,
  type ContactReach,
  type ContactSort,
  type WaitingOn,
} from '../components/contacts/types';

export const CONTACTS_BASE = '/dashboard/contacts';

export const CONTACT_QUERY_KEYS = ['q', 'segment', 'status', 'waiting', 'company', 'sort'] as const;
export type ContactQueryKey = (typeof CONTACT_QUERY_KEYS)[number];

export function contactPath(id?: string | null): string {
  return id ? `${CONTACTS_BASE}/${encodeURIComponent(id)}` : CONTACTS_BASE;
}

export function parseContactId(pathname: string): string | null {
  if (!pathname.startsWith(CONTACTS_BASE)) return null;
  const [id] = pathname.slice(CONTACTS_BASE.length).split('/').filter(Boolean);
  return id ? decodeURIComponent(id) : null;
}

export function isReach(value: string): value is ContactReach {
  return (CONTACT_REACH as readonly string[]).includes(value);
}

export function isWaitingOn(value: string): value is WaitingOn {
  return (WAITING_ON as readonly string[]).includes(value);
}

export function isContactSort(value: string): value is ContactSort {
  return (CONTACT_SORTS as readonly string[]).includes(value);
}

export interface ContactFilters {
  segment: string;
  status: ContactReach | '';
  waiting: WaitingOn | '';
  company: string;
  sort: ContactSort;
}

export function readContactFilters(state: Record<ContactQueryKey, string>): ContactFilters {
  return {
    segment: state.segment,
    status: isReach(state.status) ? state.status : '',
    waiting: isWaitingOn(state.waiting) ? state.waiting : '',
    company: state.company,
    sort: isContactSort(state.sort) ? state.sort : 'updated',
  };
}

export function contactsListPath(filters: ContactFilters, term: string): string {
  const params = new URLSearchParams();
  if (term) params.set('q', term);
  if (filters.segment) params.set('segmentId', filters.segment);
  if (filters.company) params.set('companyId', filters.company);
  if (filters.status) params.set('status', filters.status);
  if (filters.waiting) params.set('waiting', filters.waiting);
  if (filters.sort !== 'updated') params.set('sort', filters.sort);
  const qs = params.toString();
  return `/v1/crm/contacts${qs ? `?${qs}` : ''}`;
}
