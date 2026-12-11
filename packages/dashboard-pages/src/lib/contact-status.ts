import type { ContactReach, ContactRow, ContactSort } from '../components/contacts/types';
import { formatPhoneNumber } from './format-phone';

const FLAGGED_REACH: readonly ContactReach[] = ['do_not_contact', 'unsubscribed', 'undeliverable'];

export function rowReachFlag(reach: ContactReach): ContactReach | null {
  return FLAGGED_REACH.includes(reach) ? reach : null;
}

export function contactLabel(
  contact: Pick<ContactRow, 'name' | 'email' | 'phone'>,
): string | null {
  return contact.name?.trim() || contact.email?.trim() || displayPhone(contact.phone);
}

export function contactSubline(
  contact: Pick<ContactRow, 'name' | 'email' | 'phone' | 'title' | 'companyName'>,
): { title: string | null; company: string | null; fallback: string | null } {
  const label = contactLabel(contact);
  const title = contact.title?.trim() || null;
  const company = contact.companyName?.trim() || null;
  if (title || company) return { title, company, fallback: null };
  const fallback = [contact.email?.trim() || null, displayPhone(contact.phone)]
    .find((value) => value && value !== label);
  return { title: null, company: null, fallback: fallback ?? null };
}

function displayPhone(phone: string | null | undefined): string | null {
  const value = phone?.trim();
  return value ? formatPhoneNumber(value) : null;
}

export function rowTime(
  sort: ContactSort,
  contact: Pick<ContactRow, 'updatedAt' | 'lastContactedAt'>,
): { at: string | null; kind: 'updated' | 'contacted' } {
  if (sort === 'contacted') return { at: contact.lastContactedAt, kind: 'contacted' };
  return { at: contact.updatedAt, kind: 'updated' };
}
