import { Inject, Injectable, Logger } from '@nestjs/common';
import { createTransport } from 'nodemailer';
import { ImapFlow } from 'imapflow';
import { resolvePublicHost } from '@getmunin/core';
import type { Db } from '@getmunin/db';
import { DB } from '../../../common/db/db.module.ts';
import { EmailService, imapInbound, type StoredEmailChannelConfig } from './email.service.ts';
import { IMAP_PARSER_LIMITS } from './imap-limits.ts';

export interface EmailProbeResult {
  smtp: string;
  imap: string;
}

@Injectable()
export class EmailChannelProbe {
  private static readonly logger = new Logger(EmailChannelProbe.name);

  constructor(
    @Inject(EmailService) private readonly email: EmailService,
    @Inject(DB) private readonly db: Db,
  ) {}

  async test(config: StoredEmailChannelConfig): Promise<EmailProbeResult> {
    const smtp = await this.testSmtp(config);
    const imap = await this.testImap(config);
    return { smtp, imap };
  }

  private async testSmtp(config: StoredEmailChannelConfig): Promise<string> {
    if (config.outbound.provider === 'mailer') return 'ok';
    try {
      const resolved = await resolvePublicHost(config.outbound.host);
      const password = await this.db.transaction((tx) =>
        this.email.decryptSmtpPassword(
          tx,
          config.outbound.provider === 'smtp' ? config.outbound.encryptedPassword : '',
        ),
      );
      const transport = createTransport({
        ...smtpTransportOptions(
          config.outbound.host,
          config.outbound.port,
          config.outbound.secure,
          { user: config.outbound.username, pass: password },
          resolved?.address,
        ),
        connectionTimeout: 5000,
        greetingTimeout: 5000,
      });
      try {
        await transport.verify();
      } finally {
        transport.close();
      }
      return 'ok';
    } catch (err) {
      return `error: ${err instanceof Error ? err.message : String(err)}`;
    }
  }

  private async testImap(config: StoredEmailChannelConfig): Promise<string> {
    if (config.inbound?.provider === 'relay') {
      return `relay: forward to ${config.inbound.address}`;
    }
    const inbound = imapInbound(config);
    if (!inbound) return 'not configured';
    try {
      const resolved = await resolvePublicHost(inbound.host);
      const password = await this.db.transaction((tx) =>
        this.email.decryptImapPassword(tx, inbound.encryptedPassword),
      );
      const client = new ImapFlow({
        host: resolved?.address ?? inbound.host,
        port: inbound.port,
        secure: inbound.secure,
        auth: { user: inbound.username, pass: password },
        logger: false,
        ...IMAP_PARSER_LIMITS,
        ...(resolved && resolved.address !== inbound.host
          ? { tls: { servername: inbound.host } }
          : {}),
      });
      client.on('error', (err) => {
        EmailChannelProbe.logger.warn(
          `imap late error host=${inbound.host} user=${inbound.username}: ${
            err instanceof Error ? err.message : String(err)
          }`,
        );
      });
      try {
        await client.connect();
        await client.logout();
        return 'ok';
      } catch (err) {
        return `error: ${err instanceof Error ? err.message : String(err)}`;
      } finally {
        client.close();
      }
    } catch (err) {
      return `error: ${err instanceof Error ? err.message : String(err)}`;
    }
  }
}

const SMTP_TIMEOUTS = {
  connectionTimeout: 15_000,
  greetingTimeout: 15_000,
  socketTimeout: 60_000,
} as const;

export function smtpTransportOptions(
  host: string,
  port: number,
  secureHint: boolean,
  auth: { user: string; pass: string },
  resolvedAddress?: string,
): {
  host: string;
  port: number;
  secure: boolean;
  requireTLS: boolean;
  auth: { user: string; pass: string };
  tls?: { servername: string };
  connectionTimeout: number;
  greetingTimeout: number;
  socketTimeout: number;
} {
  let secure: boolean;
  let requireTLS: boolean;
  if (port === 465) {
    secure = true;
    requireTLS = false;
  } else if (port === 587 || port === 25 || port === 2525) {
    secure = false;
    requireTLS = true;
  } else {
    secure = secureHint;
    requireTLS = !secureHint;
  }
  if (resolvedAddress && resolvedAddress !== host) {
    return {
      host: resolvedAddress,
      port,
      secure,
      requireTLS,
      auth,
      tls: { servername: host },
      ...SMTP_TIMEOUTS,
    };
  }
  return { host, port, secure, requireTLS, auth, ...SMTP_TIMEOUTS };
}

export function describeSmtpError(err: unknown): string {
  if (!err || typeof err !== 'object') return String(err);
  const e = err as { code?: string; responseCode?: number; response?: string; message?: string };
  const code = typeof e.code === 'string' ? e.code : null;
  const response = typeof e.response === 'string' ? e.response.replace(/\s+/g, ' ').trim() : null;
  if (code === 'EAUTH') {
    return response
      ? `SMTP authentication failed (${response})`
      : 'SMTP authentication failed — check the username and password.';
  }
  if (code === 'ECONNECTION' || code === 'ETIMEDOUT' || code === 'EDNS') {
    return response
      ? `Could not connect to the SMTP server (${response})`
      : 'Could not connect to the SMTP server — check the host and port.';
  }
  if (code === 'EENVELOPE') {
    return response
      ? `SMTP rejected the envelope (${response})`
      : 'SMTP rejected the sender or recipient address.';
  }
  if (response) return response;
  if (e.message) return e.message;
  if (err instanceof Error) return err.message;
  return 'SMTP transport failed';
}
