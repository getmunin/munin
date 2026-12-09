import { describe, expect, it } from 'vitest';
import { ContactRecordsService } from './contact-records.service.ts';
import type { ConnectorConnectionDto } from '../connectors/connectors.service.ts';
import type { CommerceOrderSummary } from '../commerce/commerce-adapter.ts';
import type { BookingSummary } from '../bookings/booking-adapter.ts';
import type { ContactDto } from './crm.service.ts';

function connection(overrides: Partial<ConnectorConnectionDto>): ConnectorConnectionDto {
  return {
    id: 'cco_1',
    vendor: 'shopify',
    domain: 'commerce',
    name: 'Acme shop',
    active: true,
    credentialState: 'active',
    audience: 'customer',
    settings: {},
    needsAuthorization: false,
    lastTestedAt: null,
    lastTestError: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

function order(n: number): CommerceOrderSummary {
  return {
    orderRef: `o${n}`,
    orderNumber: `#${n}`,
    status: 'open',
    financialStatus: 'paid',
    fulfillmentStatus: null,
    currency: 'NOK',
    total: '100.00',
    itemCount: 1,
    createdAt: '2026-06-01T10:00:00Z',
  };
}

const booking: BookingSummary = {
  bookingRef: 'b1',
  confirmationCode: null,
  status: 'confirmed',
  venue: 'Acme Kitchen',
  startsAt: '2026-12-24T18:00:00Z',
  durationMinutes: 120,
  partySize: 4,
};

function service(opts: {
  email?: string | null;
  connections: ConnectorConnectionDto[];
  orders?: (connectionId: string) => Promise<CommerceOrderSummary[]>;
  bookings?: (connectionId: string) => Promise<BookingSummary[]>;
}) {
  const asked: Array<{ domain: string; connectionId: string | undefined; email: string; limit: number }> = [];
  const svc = new ContactRecordsService(
    {
      getContact: () =>
        Promise.resolve({ id: 'cct_1', email: opts.email === undefined ? 'kari@example.com' : opts.email } as ContactDto),
    },
    { listConnections: () => Promise.resolve(opts.connections) },
    {
      lookupOrders: async (args) => {
        asked.push({ domain: 'commerce', connectionId: args.connectionId, email: args.email, limit: args.limit });
        return { connection: {} as never, orders: await (opts.orders ?? (() => Promise.resolve([])))(args.connectionId!) };
      },
    },
    {
      lookupBookings: async (args) => {
        asked.push({ domain: 'bookings', connectionId: args.connectionId, email: args.email, limit: args.limit });
        return { connection: {} as never, bookings: await (opts.bookings ?? (() => Promise.resolve([])))(args.connectionId!) };
      },
    },
  );
  return { svc, asked };
}

const allScopes = { hasScope: () => true, isolate: <T>(fn: () => Promise<T>) => fn() };

describe('ContactRecordsService', () => {
  it('reports no connection for a domain the org has not connected, without calling any vendor', async () => {
    const { svc, asked } = service({ connections: [] });
    expect(await svc.getContactRecords('cct_1', allScopes)).toEqual({ orders: { state: 'none' }, bookings: { state: 'none' } });
    expect(asked).toEqual([]);
  });

  it('ignores inactive connections and ones without working credentials', async () => {
    const { svc } = service({
      connections: [
        connection({ id: 'cco_off', active: false }),
        connection({ id: 'cco_expired', credentialState: 'expired' }),
      ],
    });
    expect((await svc.getContactRecords('cct_1', allScopes)).orders).toEqual({ state: 'none' });
  });

  it('leaves out a domain the caller has no read scope for, so a crm-only key never sees orders', async () => {
    const { svc, asked } = service({
      connections: [connection({}), connection({ id: 'cbo_1', domain: 'bookings', vendor: 'gastroplanner' })],
    });
    const records = await svc.getContactRecords('cct_1', { ...allScopes, hasScope: (scope) => scope === 'bookings:read' });
    expect(records.orders).toEqual({ state: 'none' });
    expect(records.bookings.state).toBe('ready');
    expect(asked.map((a) => a.domain)).toEqual(['bookings']);
  });

  it('says the contact has no email instead of asking the vendor', async () => {
    const { svc, asked } = service({ email: null, connections: [connection({})] });
    expect((await svc.getContactRecords('cct_1', allScopes)).orders).toEqual({ state: 'no_email' });
    expect(asked).toEqual([]);
  });

  it('asks every connection by id for at most five records and keeps a vendor failure to its own group', async () => {
    const { svc, asked } = service({
      connections: [
        connection({ id: 'cco_shop', name: 'Shop' }),
        connection({ id: 'cco_mag', name: 'Magento', vendor: 'magento' }),
        connection({ id: 'cbo_1', domain: 'bookings', vendor: 'gastroplanner', name: 'Tables' }),
      ],
      orders: (id) =>
        id === 'cco_mag' ? Promise.reject(new Error('vendor down')) : Promise.resolve([1, 2, 3, 4, 5, 6].map(order)),
      bookings: () => Promise.resolve([booking]),
    });
    const records = await svc.getContactRecords('cct_1', allScopes);
    expect(records.orders).toEqual({
      state: 'ready',
      groups: [
        { connection: { id: 'cco_shop', name: 'Shop', vendor: 'shopify' }, state: 'ok', items: [1, 2, 3, 4, 5].map(order) },
        { connection: { id: 'cco_mag', name: 'Magento', vendor: 'magento' }, state: 'error' },
      ],
    });
    expect(records.bookings).toEqual({
      state: 'ready',
      groups: [{ connection: { id: 'cbo_1', name: 'Tables', vendor: 'gastroplanner' }, state: 'ok', items: [booking] }],
    });
    expect(asked.map((a) => [a.domain, a.connectionId, a.limit])).toEqual([
      ['commerce', 'cco_shop', 5],
      ['commerce', 'cco_mag', 5],
      ['bookings', 'cbo_1', 5],
    ]);
  });
});
