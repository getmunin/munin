export const CONTACT_REACH = [
  'reachable',
  'no_consent',
  'undeliverable',
  'unsubscribed',
  'do_not_contact',
] as const;
export type ContactReach = (typeof CONTACT_REACH)[number];

export const WAITING_ON = ['team', 'contact'] as const;
export type WaitingOn = (typeof WAITING_ON)[number];

export const CONTACT_SORTS = ['updated', 'contacted', 'name'] as const;
export type ContactSort = (typeof CONTACT_SORTS)[number];

export interface ContactRow {
  id: string;
  name: string | null;
  email: string | null;
  phone: string | null;
  title: string | null;
  companyId: string | null;
  companyName: string | null;
  tags: string[];
  reach: ContactReach;
  waitingOn: WaitingOn | null;
  lastContactedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ContactDirectoryHead {
  total?: number;
  company?: { id: string; name: string } | null;
}

export interface SegmentOption {
  id: string;
  name: string;
}
