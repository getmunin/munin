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

export interface ContactDeliverabilityDto {
  address: string;
  state: string;
  reason: string | null;
}

export interface ContactDetailDto {
  id: string;
  name: string | null;
  email: string | null;
  phone: string | null;
  title: string | null;
  address: string | null;
  companyId: string | null;
  ownerUserId: string | null;
  tags: string[];
  customFields: Record<string, unknown>;
  aiSummary: string | null;
  aiNextAction: string | null;
  doNotContact: boolean;
  unsubscribedAt: string | null;
  lastContactedAt: string | null;
  consentLawfulBasis: string | null;
  consentGivenAt: string | null;
  consentSource: string | null;
  deliverability: ContactDeliverabilityDto | null;
  createdAt: string;
  updatedAt: string;
}

export interface NextMoveDto {
  waitingOn: WaitingOn;
  since: string;
  conversationId: string;
}

export interface ContactProfileDto {
  contact: ContactDetailDto;
  reach: ContactReach;
  nextMove: NextMoveDto | null;
  mergedInto: { id: string; name: string | null } | null;
  duplicates: Array<{
    proposalId: string;
    otherId: string;
    otherName: string | null;
    otherEmail: string | null;
  }>;
  company: { id: string; name: string; domain: string | null } | null;
  owner: { id: string; name: string | null; email: string } | null;
  colleagues: Array<{ id: string; name: string | null; email: string | null; title: string | null }>;
  pendingProposals: Array<{ id: string; kind: string; subject: string | null; createdAt: string }>;
  segments: Array<{ id: string; name: string }>;
  journeys: Array<{
    enrollmentId: string;
    journeyId: string;
    journeyName: string;
    state: string;
    enteredAt: string;
    goalReachedAt: string | null;
    exitedAt: string | null;
    exitReason: string | null;
  }>;
  deals: Array<{
    id: string;
    name: string;
    stageName: string | null;
    winLoss: string | null;
    amountCents: number | null;
    currency: string | null;
    closedAt: string | null;
  }>;
  stats: {
    conversations: number;
    openConversations: number;
    latestConversationId: string | null;
    latestOpenConversationId: string | null;
    messagesFromContact: number;
    outreachSent: number;
    broadcastsReceived: number;
    pageViews30d: number;
    lastSeenAt: string | null;
    lastMessageAt: string | null;
  };
}

export interface RecordConnection {
  id: string;
  name: string;
  vendor: string;
}

export type RecordGroup<T> =
  | { connection: RecordConnection; state: 'ok'; items: T[] }
  | { connection: RecordConnection; state: 'error' };

export type DomainRecords<T> =
  | { state: 'none' }
  | { state: 'no_email' }
  | { state: 'ready'; groups: RecordGroup<T>[] };

export interface ContactOrder {
  orderRef: string;
  orderNumber: string;
  status: string;
  financialStatus: string | null;
  fulfillmentStatus: string | null;
  currency: string;
  total: string;
  itemCount: number;
  createdAt: string;
}

export interface ContactBooking {
  bookingRef: string;
  confirmationCode: string | null;
  status: string;
  venue: string | null;
  startsAt: string;
  durationMinutes: number | null;
  partySize: number;
}

export interface ContactRecordsDto {
  orders: DomainRecords<ContactOrder>;
  bookings: DomainRecords<ContactBooking>;
}
