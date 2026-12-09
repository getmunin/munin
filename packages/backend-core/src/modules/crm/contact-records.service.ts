import { Inject, Injectable } from '@nestjs/common';
import { getCurrentContext, withContext } from '@getmunin/core';
import { CrmService } from './crm.service.ts';
import { ConnectorsService, type ConnectorConnectionDto } from '../connectors/connectors.service.ts';
import { CommerceService } from '../commerce/commerce.service.ts';
import { BookingsService } from '../bookings/bookings.service.ts';
import type { CommerceOrderSummary } from '../commerce/commerce-adapter.ts';
import type { BookingSummary } from '../bookings/booking-adapter.ts';

export const CONTACT_RECORD_LIMIT = 5;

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

export interface ContactRecordsDto {
  orders: DomainRecords<CommerceOrderSummary>;
  bookings: DomainRecords<BookingSummary>;
}

type RecordsCrm = Pick<CrmService, 'getContact'>;
type RecordsConnectors = Pick<ConnectorsService, 'listConnections'>;
type RecordsCommerce = Pick<CommerceService, 'lookupOrders'>;
type RecordsBookings = Pick<BookingsService, 'lookupBookings'>;

function actorHasScope(scope: string): boolean {
  return getCurrentContext().actor?.hasScope(scope) ?? false;
}

export interface RecordsEnv {
  hasScope: (scope: string) => boolean;
  isolate: <T>(fn: () => Promise<T>) => Promise<T>;
}

function inSavepoint<T>(fn: () => Promise<T>): Promise<T> {
  const ctx = getCurrentContext();
  return ctx.db.transaction((tx) => withContext({ ...ctx, db: tx }, fn));
}

const REQUEST_ENV: RecordsEnv = { hasScope: actorHasScope, isolate: inSavepoint };

function usable(connection: ConnectorConnectionDto): boolean {
  return connection.active && connection.credentialState === 'active';
}

@Injectable()
export class ContactRecordsService {
  constructor(
    @Inject(CrmService) private readonly crm: RecordsCrm,
    @Inject(ConnectorsService) private readonly connectors: RecordsConnectors,
    @Inject(CommerceService) private readonly commerce: RecordsCommerce,
    @Inject(BookingsService) private readonly bookings: RecordsBookings,
  ) {}

  async getContactRecords(contactId: string, env: RecordsEnv = REQUEST_ENV): Promise<ContactRecordsDto> {
    const contact = await this.crm.getContact(contactId);
    const connections = (await this.connectors.listConnections()).filter(
      (c) => usable(c) && env.hasScope(`${c.domain}:read`),
    );
    const email = contact.email;
    const orders = await this.domain(
      connections.filter((c) => c.domain === 'commerce'),
      email,
      env,
      async (connectionId, address) =>
        (await this.commerce.lookupOrders({ email: address, connectionId, limit: CONTACT_RECORD_LIMIT })).orders,
    );
    const bookings = await this.domain(
      connections.filter((c) => c.domain === 'bookings'),
      email,
      env,
      async (connectionId, address) =>
        (await this.bookings.lookupBookings({ email: address, connectionId, limit: CONTACT_RECORD_LIMIT }))
          .bookings,
    );
    return { orders, bookings };
  }

  private async domain<T>(
    connections: ConnectorConnectionDto[],
    email: string | null,
    env: RecordsEnv,
    read: (connectionId: string, email: string) => Promise<T[]>,
  ): Promise<DomainRecords<T>> {
    if (connections.length === 0) return { state: 'none' };
    if (!email) return { state: 'no_email' };
    const groups: RecordGroup<T>[] = [];
    for (const c of connections) {
      const connection = { id: c.id, name: c.name, vendor: c.vendor };
      try {
        const items = await env.isolate(() => read(c.id, email));
        groups.push({ connection, state: 'ok', items: items.slice(0, CONTACT_RECORD_LIMIT) });
      } catch {
        groups.push({ connection, state: 'error' });
      }
    }
    return { state: 'ready', groups };
  }
}
