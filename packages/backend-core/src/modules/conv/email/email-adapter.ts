import { Inject, Injectable, Logger } from '@nestjs/common';
import { makeId, schema, type Db, type Tx } from '@getmunin/db';
import { fenceUntrusted } from '@getmunin/agent-runtime';
import { and, desc, eq, isNull, ne, sql } from 'drizzle-orm';
import {
  errorMessage,
  ActorIdentity,
  WebhookDispatcher,
  parseEnvInt,
  readApiBaseUrl,
  resolvePublicHost,
  signEmailOpenToken,
  withContext,
  type AssetStorage,
  type Mailer,
  type RequestContext,
} from '@getmunin/core';
import { ImapFlow, type MailboxObject } from 'imapflow';
import { simpleParser, type Attachment, type ParsedMail, type AddressObject } from 'mailparser';
import { randomUUID } from 'node:crypto';
import { createTransport, type Transporter } from 'nodemailer';
import { DB } from '../../../common/db/db.module.ts';
import { MAILER } from '../../../common/mail/mail.module.ts';
import { STORAGE } from '../../../common/storage/storage.token.ts';
import { CuratorJobsService } from '../../curator/curator-jobs.service.ts';
import { buildSetTopicAndTitleJob } from '../set-topic-job.ts';
import {
  EmailService,
  imapInbound,
  jsonbToStored,
  type StoredEmailChannelConfig,
  type StoredImapInbound,
} from './email.service.ts';
import { smtpTransportOptions } from './email-probe.service.ts';
import {
  buildOutbound,
  stripMessageIdBrackets,
  parseMessageIdHeader,
  AUTO_SUBMITTED_HEADERS,
  listUnsubscribeHeaders,
  type BuiltMessage,
  type OutboundAttachment,
} from './mime.ts';
import { withDeadline } from '../../../common/concurrency/run-by-group.ts';
import { renderEmailHtml } from './markdown.ts';
import {
  renderVerificationButtons,
  verificationsOf,
  withVerificationLinks,
} from '../verification-link.ts';
import { isWrittenOrApprovedByPerson } from '../human-review.ts';
import { senderDisplayName } from './sender-name.ts';
import { resolveBroadcastReply, resolveInbound, type ParsedInboundEmail } from './threading.ts';
import { BULK_REPLY_PREFIX } from './bulk-reply.ts';
import {
  filterInboundAttachments,
  normalizeCidReferences,
  type InboundEmailAttachment,
} from './inbound-attachments.ts';
import { ConvAttachmentsService } from '../attachments/conv-attachments.service.ts';
import type {
  AttachmentDto,
  MessageAttachmentProjection,
  StoredAttachmentBytes,
} from '../attachments/conv-attachments.types.ts';
import type { ForwardOrigin } from './forwarded-sender.ts';
import { inboundSenderAuth } from './authentication-results.ts';
import { provenSenderMetadata } from '../../connectors/identity-provenance.ts';
import { reopenClosedConversation } from '../conversation-reopen.ts';
import { raiseAttentionWhenAgentIsOff } from '../unanswerable-handover.ts';
import {
  detectSignatureBlock,
  ensureReSubject,
  formatQuotedHistory,
  loadPriorMessagesForQuote,
  splitSignatureText,
  stripQuotedReplyHtml,
  stripQuotedReplyText,
  stripSignatureHtml,
} from './reply-history.ts';
import { hasNoAnswerableContent } from './classify-content.ts';
import {
  classifySender,
  hasAnyClassification,
  suppressedConversationStatus,
  suppressionReason,
  type InboundSuppression,
} from './classify-sender.ts';
import { extractFailedRecipients } from './failed-recipients.ts';
import { classifyImapError } from './imap-errors.ts';
import {
  IMAP_MAX_BATCH_BYTES,
  IMAP_MAX_MESSAGE_BYTES,
  IMAP_PARSER_LIMITS,
  planImapDownloads,
  type ImapSizedUid,
} from './imap-limits.ts';
import { AddressDeliverabilityService } from '../../crm/address-deliverability.service.ts';
import {
  dropRecordedTurns,
  parseQuotedThread,
  type QuoteContext,
  type QuotedTurn,
} from './quoted-thread.ts';
import {
  MAX_PARSED_HEADER_CHARS,
  MAX_PARSED_HTML_CHARS,
  MAX_PARSED_RECIPIENTS,
  MAX_PARSED_TEXT_CHARS,
  clampInboundBody,
  normalizeFlattenedWhitespace,
} from './inbound-body-limits.ts';
import {
  InboundRedactionService,
  stampDetections,
} from '../inbound-redaction.service.ts';
import { htmlToText } from './html-text.ts';
import { channelSender } from './shared-sender.ts';
import type {
  ChannelAdapter,
  ChannelRow,
  InboundMode,
  PollTickResult,
  SendContext,
  SendResult,
} from '../channels/adapter.ts';

const POLL_INTERVAL_MS = parseEnvInt({ name: 'MUNIN_EMAIL_INBOUND_POLL_MS', default: 60_000 });
const MAX_MESSAGES_PER_TICK = 100;
const MAX_INTERRUPTED_ATTEMPTS = 3;
const MAX_ADDRESS_CHARS = 320;
const RECORDED_BODY_LOOKBACK = 50;
const ANCHOR_CLOCK_SKEW_MS = 10 * 60 * 1000;

const SMTP_SEND_DEADLINE_MS = 120_000;
const IMAP_DOWNLOAD_BUDGET_MS = 45_000;
const IMAP_SESSION_DEADLINE_MS = 90_000;
const IMAP_LOGOUT_DEADLINE_MS = 5_000;
const MAX_LISTED_UIDS = 10_000;

interface ImapMessageMin {
  uid: number;
  source: Buffer | string;
}

interface StoredInboundAttachment {
  bytes: StoredAttachmentBytes;
  name: string;
  inline: boolean;
  contentId: string | null;
}

export interface ImapConnectOptions {
  host: string;
  port: number;
  secure: boolean;
  username: string;
  password: string;
  mailbox: string;
}

export interface ImapAnchor {
  uidValidity: string;
  lastUid: number;
}

export interface ImapFetchResult {
  uidValidity: string;
  messages: ImapMessageMin[];
  oversized?: ImapSizedUid[];
}

export interface ImapFetcher {
  anchor(opts: ImapConnectOptions & { from: Date | null }): Promise<ImapAnchor>;
  fetchSince(
    opts: ImapConnectOptions & {
      sinceUid: number;
      uidValidity: string | null;
      limit: number;
    },
  ): Promise<ImapFetchResult>;
}

export class ImapFlowFetcher implements ImapFetcher {
  private static readonly logger = new Logger(ImapFlowFetcher.name);

  constructor(
    private readonly sessionDeadlineMs: number = IMAP_SESSION_DEADLINE_MS,
    private readonly downloadBudgetMs: number = IMAP_DOWNLOAD_BUDGET_MS,
  ) {}

  async anchor(opts: ImapConnectOptions & { from: Date | null }): Promise<ImapAnchor> {
    return this.withMailbox(opts, async (client, mailbox) => {
      const uidValidity = mailbox.uidValidity.toString();
      const end = { uidValidity, lastUid: Math.max(0, mailbox.uidNext - 1) };
      const from = opts.from;
      if (!from) return end;
      const uids = await client.search({ since: from }, { uid: true });
      if (!uids || uids.length === 0) return end;
      const lowest = uids.reduce((min, uid) => (uid < min ? uid : min), uids[0]!);
      for await (const msg of client.fetch(`${lowest}:*`, { uid: true, internalDate: true }, { uid: true })) {
        if (msg.uid < lowest) continue;
        const received = msg.internalDate ? new Date(msg.internalDate) : null;
        if (!received || received >= from) return { uidValidity, lastUid: msg.uid - 1 };
      }
      return end;
    });
  }

  async fetchSince(
    opts: ImapConnectOptions & { sinceUid: number; uidValidity: string | null; limit: number },
  ): Promise<ImapFetchResult> {
    return this.withMailbox(opts, async (client, mailbox) => {
      const uidValidity = mailbox.uidValidity.toString();
      if (opts.uidValidity !== null && opts.uidValidity !== uidValidity) {
        return { uidValidity, messages: [] };
      }
      const range = `${opts.sinceUid + 1}:*`;
      const sized: ImapSizedUid[] = [];
      for await (const msg of client.fetch(range, { uid: true, size: true }, { uid: true })) {
        if (sized.length >= MAX_LISTED_UIDS) continue;
        sized.push({ uid: msg.uid, size: typeof msg.size === 'number' ? msg.size : null });
      }
      const plan = planImapDownloads(sized, {
        sinceUid: opts.sinceUid,
        limit: opts.limit,
        maxMessageBytes: IMAP_MAX_MESSAGE_BYTES,
        maxBatchBytes: IMAP_MAX_BATCH_BYTES,
      });
      const oversized = [...plan.oversized];
      const messages: ImapMessageMin[] = [];
      if (plan.fetch.length > 0) {
        const wanted = new Set(plan.fetch.map((entry) => entry.uid));
        let received = 0;
        const stopAt = Date.now() + this.downloadBudgetMs;
        const uidSet = plan.fetch.map((entry) => entry.uid).join(',');
        for await (const msg of client.fetch(uidSet, { uid: true, source: true }, { uid: true })) {
          if (!msg.source || !wanted.has(msg.uid)) continue;
          wanted.delete(msg.uid);
          received += msg.source.length;
          if (received > IMAP_MAX_BATCH_BYTES + IMAP_MAX_MESSAGE_BYTES) {
            throw new Error(
              `imap_batch_too_large: the server sent more than ${IMAP_MAX_BATCH_BYTES + IMAP_MAX_MESSAGE_BYTES} bytes for messages it declared smaller`,
            );
          }
          if (msg.source.length > IMAP_MAX_MESSAGE_BYTES) {
            oversized.push({ uid: msg.uid, size: msg.source.length });
            continue;
          }
          messages.push({ uid: msg.uid, source: msg.source });
          if (wanted.size > 0 && Date.now() >= stopAt) {
            client.close();
            break;
          }
        }
        if (Date.now() >= stopAt && wanted.size > 0) {
          const firstMissing = Math.min(...wanted);
          return {
            uidValidity,
            messages: messages
              .filter((m) => m.uid < firstMissing)
              .sort((a, b) => a.uid - b.uid),
            oversized: oversized.filter((o) => o.uid < firstMissing),
          };
        }
      }
      messages.sort((a, b) => a.uid - b.uid);
      return { uidValidity, messages, oversized };
    });
  }

  private async withMailbox<T>(
    opts: ImapConnectOptions,
    fn: (client: ImapFlow, mailbox: MailboxObject) => Promise<T>,
  ): Promise<T> {
    const resolved = await resolvePublicHost(opts.host);
    const client = new ImapFlow({
      host: resolved?.address ?? opts.host,
      port: opts.port,
      secure: opts.secure,
      auth: { user: opts.username, pass: opts.password },
      logger: false,
      ...IMAP_PARSER_LIMITS,
      ...(resolved && resolved.address !== opts.host
        ? { tls: { servername: opts.host } }
        : {}),
    });
    client.on('error', (err) => {
      ImapFlowFetcher.logger.warn(
        `imap late error host=${opts.host} user=${opts.username}: ${err instanceof Error ? err.message : String(err)}`,
      );
    });
    const session = async (): Promise<T> => {
      await client.connect();
      const mailbox = await client.mailboxOpen(opts.mailbox);
      return fn(client, mailbox);
    };
    let result: T;
    try {
      result = await withDeadline(session(), this.sessionDeadlineMs, 'imap session');
    } catch (err) {
      client.close();
      throw err;
    }
    if (!client.usable) return result;
    await withDeadline(client.logout(), IMAP_LOGOUT_DEADLINE_MS, 'imap logout').catch((err) => {
      ImapFlowFetcher.logger.warn(
        `imap logout failed host=${opts.host}: ${err instanceof Error ? err.message : String(err)}`,
      );
      client.close();
    });
    return result;
  }
}

@Injectable()
export class EmailAdapter implements ChannelAdapter {
  readonly kind = 'email' as const;
  readonly vendors = ['smtp', 'mailer'] as const;

  private readonly logger = new Logger(EmailAdapter.name);
  private fetcher: ImapFetcher = new ImapFlowFetcher();

  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(WebhookDispatcher) private readonly webhooks: WebhookDispatcher,
    @Inject(MAILER) private readonly mailer: Mailer,
    @Inject(EmailService) private readonly emailService: EmailService,
    @Inject(CuratorJobsService) private readonly curatorJobs: CuratorJobsService,
    @Inject(ConvAttachmentsService) private readonly attachments: ConvAttachmentsService,
    @Inject(STORAGE) private readonly storage: AssetStorage,
    @Inject(AddressDeliverabilityService)
    private readonly deliverability: AddressDeliverabilityService,
    @Inject(InboundRedactionService)
    private readonly redaction: InboundRedactionService,
  ) {}

  setFetcher(f: ImapFetcher): void {
    this.fetcher = f;
  }

  private ownImageOrigins(): string[] {
    return [this.storage.publicUrlFor('_'), readApiBaseUrl()];
  }

  readonly inbound: Extract<InboundMode, { mode: 'poll' }> = {
    mode: 'poll',
    intervalMs: POLL_INTERVAL_MS,
    tick: (channel) => this.pollOne(channel),
    classifyError: classifyImapError,
  };

  async send(ctx: SendContext): Promise<SendResult> {
    const config = jsonbToStored(ctx.channel.config);
    const recipient = ctx.contact?.email ?? extractToFromMetadata(ctx.message.metadata);
    if (!recipient) throw new Error('no recipient on conversation contact');

    const channelFromName = config.addressing.fromName?.trim() || 'Support';
    const prior = await loadPriorMessagesForQuote(this.db, {
      orgId: ctx.conversation.orgId,
      conversationId: ctx.conversation.id,
      excludeMessageId: ctx.message.id,
      contactName: ctx.contact?.name?.trim() || null,
      contactEmail: ctx.contact?.email ?? null,
      channelFromName,
      limit: 3,
    });
    const quoted = formatQuotedHistory(prior, 3);
    const verifications = verificationsOf(ctx.message.metadata);
    const language = ctx.conversation.customerLanguage;
    const own = withVerificationLinks(ctx.message.body, verifications, language);
    const body = quoted ? `${own}\n\n${quoted}` : own;
    const ownImages = { imageOrigins: this.ownImageOrigins() };
    const html =
      ctx.message.bodyHtml ??
      renderEmailHtml(ctx.message.body, prior, 3, {
        body: isWrittenOrApprovedByPerson(ctx.message) ? {} : ownImages,
        quoted: ownImages,
        afterBody: renderVerificationButtons(verifications, language),
      });

    const rawSubject = ctx.conversation.subject?.trim() || null;
    const isReply = prior.length > 0 || ctx.delivery.inReplyToHeader != null;
    const subject = isReply ? ensureReSubject(rawSubject) : (rawSubject ?? '(no subject)');
    const trackerUrl = trackerUrlFor(config, ctx, html);
    const outboundAttachments = await this.loadOutboundAttachments(ctx);
    const embedInMime = config.outbound.provider === 'smtp';
    const autoSubmitted = ctx.message.authorType === 'agent';
    const listUnsubscribeUrl = extractListUnsubscribeUrl(ctx.message.metadata);

    const sender = channelSender(config, this.mailer.from);
    const replyTo = this.composeReplyTo(config, ctx.conversation.id) ?? sender.fallbackReplyTo;
    const built: BuiltMessage = buildOutbound({
      from: sender.from,
      to: recipient,
      replyTo,
      subject,
      text: body,
      html,
      messageIdDomain: sender.address,
      inReplyTo: ctx.delivery.inReplyToHeader ?? undefined,
      references: ctx.delivery.inReplyToHeader ? [ctx.delivery.inReplyToHeader] : undefined,
      trackerUrl,
      autoSubmitted,
      listUnsubscribeUrl: listUnsubscribeUrl ?? undefined,
      attachments: embedInMime ? outboundAttachments : undefined,
    });

    if (config.outbound.provider === 'smtp') {
      const resolved = await resolvePublicHost(config.outbound.host);
      const password = await this.db.transaction(async (tx) => {
        return this.emailService.decryptSmtpPassword(
          tx,
          config.outbound.provider === 'smtp' ? config.outbound.encryptedPassword : '',
        );
      });
      const transport: Transporter = createTransport(
        smtpTransportOptions(
          config.outbound.host,
          config.outbound.port,
          config.outbound.secure,
          { user: config.outbound.username, pass: password },
          resolved?.address,
        ),
      );
      try {
        await withDeadline(
          transport.sendMail({
            envelope: { from: config.addressing.fromAddress, to: recipient },
            raw: built.raw,
          }),
          SMTP_SEND_DEADLINE_MS,
          'smtp delivery',
        );
      } finally {
        transport.close();
      }
    } else {
      await this.mailer.send({
        from: sender.from,
        to: recipient,
        subject: extractSubject(built.raw) ?? 'Munin message',
        ...(verifications.length > 0
          ? { text: body, html }
          : { text: extractTextBody(built.raw) }),
        replyTo:
          config.addressing.replyToTemplate?.replace('{conversationId}', ctx.conversation.id) ??
          sender.fallbackReplyTo,
        headers: {
          'Message-ID': `<${built.messageId}>`,
          ...(autoSubmitted ? AUTO_SUBMITTED_HEADERS : {}),
          ...(listUnsubscribeUrl ? listUnsubscribeHeaders(listUnsubscribeUrl) : {}),
        },
        attachments: outboundAttachments.length
          ? outboundAttachments.map((a) => ({
              filename: a.filename,
              content: a.content,
              contentType: a.contentType,
            }))
          : undefined,
      });
    }

    return { providerMessageId: built.messageId };
  }

  async sendBulk(channel: ChannelRow, messages: readonly BulkEmail[]): Promise<BulkEmailResult[]> {
    if (messages.length === 0) return [];
    const config = jsonbToStored(channel.config);
    const sender = channelSender(config, this.mailer.from);
    const from = sender.from;
    const built = messages.map((m) => ({
      message: { ...m, listUnsubscribeUrl: httpsOnly(m.listUnsubscribeUrl) },
      built: buildOutbound({
        from,
        to: m.to,
        replyTo: this.composeBulkReplyTo(config, m.replyKey) ?? sender.fallbackReplyTo,
        subject: m.subject,
        text: m.text,
        html: m.html,
        messageIdDomain: sender.address,
        listUnsubscribeUrl: httpsOnly(m.listUnsubscribeUrl),
      }),
    }));

    const results: BulkEmailResult[] = [];
    if (config.outbound.provider === 'smtp') {
      const resolved = await resolvePublicHost(config.outbound.host);
      const password = await this.db.transaction(async (tx) =>
        this.emailService.decryptSmtpPassword(
          tx,
          config.outbound.provider === 'smtp' ? config.outbound.encryptedPassword : '',
        ),
      );
      const transport: Transporter = createTransport(
        smtpTransportOptions(
          config.outbound.host,
          config.outbound.port,
          config.outbound.secure,
          { user: config.outbound.username, pass: password },
          resolved?.address,
        ),
      );
      try {
        for (const { message, built: b } of built) {
          try {
            await withDeadline(
              transport.sendMail({
                envelope: { from: config.addressing.fromAddress, to: message.to },
                raw: b.raw,
              }),
              SMTP_SEND_DEADLINE_MS,
              'smtp delivery',
            );
            results.push({ key: message.key, messageId: b.messageId, error: null });
          } catch (err) {
            results.push({ key: message.key, messageId: null, error: describeSendError(err) });
          }
        }
      } finally {
        transport.close();
      }
      return results;
    }

    for (const { message, built: b } of built) {
      try {
        await this.mailer.send({
          from,
          to: message.to,
          subject: message.subject,
          text: message.text,
          html: message.html,
          replyTo: this.composeBulkReplyTo(config, message.replyKey) ?? sender.fallbackReplyTo,
          headers: {
            'Message-ID': `<${b.messageId}>`,
            ...(message.listUnsubscribeUrl ? listUnsubscribeHeaders(message.listUnsubscribeUrl) : {}),
          },
        });
        results.push({ key: message.key, messageId: b.messageId, error: null });
      } catch (err) {
        results.push({ key: message.key, messageId: null, error: describeSendError(err) });
      }
    }
    return results;
  }

  private async pollOne(channel: ChannelRow): Promise<PollTickResult> {
    const config = jsonbToStored(channel.config);
    const inbound = imapInbound(config);
    if (!inbound) return { messagesIngested: 0 };

    const cursor = await this.readCursor(channel.id);
    const storedUid = typeof cursor.lastUid === 'number' ? cursor.lastUid : null;
    const storedValidity = typeof cursor.uidValidity === 'string' ? cursor.uidValidity : null;

    const password = await this.db.transaction((tx) =>
      this.emailService.decryptImapPassword(tx, inbound.encryptedPassword),
    );
    const connect = {
      host: inbound.host,
      port: inbound.port,
      secure: inbound.secure,
      username: inbound.username,
      password,
      mailbox: inbound.mailbox ?? 'INBOX',
    };

    let sinceUid = storedUid;
    let expectedValidity = storedValidity;
    if (sinceUid === null) {
      const anchor = await this.fetcher.anchor({ ...connect, from: await this.anchorFrom(channel.id, inbound) });
      await this.writeCursor(channel.id, { lastUid: anchor.lastUid, uidValidity: anchor.uidValidity });
      sinceUid = anchor.lastUid;
      expectedValidity = anchor.uidValidity;
    }

    const fetched = await this.fetcher.fetchSince({
      ...connect,
      sinceUid,
      uidValidity: expectedValidity,
      limit: MAX_MESSAGES_PER_TICK,
    });

    if (expectedValidity !== null && fetched.uidValidity !== expectedValidity) {
      const anchor = await this.fetcher.anchor({ ...connect, from: null });
      this.logger.warn(
        `uidvalidity changed channel=${channel.id} (${expectedValidity} -> ${anchor.uidValidity}); re-anchoring at uid ${anchor.lastUid}`,
      );
      await this.writeCursor(channel.id, { lastUid: anchor.lastUid, uidValidity: anchor.uidValidity });
      return { messagesIngested: 0 };
    }

    const entries = [
      ...fetched.messages.map((msg) => ({ uid: msg.uid, msg, size: null })),
      ...(fetched.oversized ?? []).map((skip) => ({ uid: skip.uid, msg: null, size: skip.size })),
    ].sort((a, b) => a.uid - b.uid);
    if (entries.length === 0) {
      await this.writeCursor(channel.id, { lastUid: sinceUid, uidValidity: fetched.uidValidity });
      return { messagesIngested: 0 };
    }

    let highWater = sinceUid;
    let ingested = 0;
    let lastError: string | null = null;
    let stalled = false;
    const interrupted = readInFlight(cursor);
    for (const entry of entries) {
      const msg = entry.msg;
      if (!msg) {
        lastError = `skipped uid=${entry.uid}: message of ${entry.size ?? 'unknown'} bytes exceeds the ${IMAP_MAX_MESSAGE_BYTES}-byte inbound limit`;
        this.logger.warn(`${lastError} channel=${channel.id}`);
        if (entry.uid > highWater) highWater = entry.uid;
        continue;
      }
      const attempts = interrupted?.uid === msg.uid ? interrupted.attempts : 0;
      if (attempts >= MAX_INTERRUPTED_ATTEMPTS) {
        lastError = `skipped uid=${msg.uid}: processing was interrupted ${attempts} times`;
        this.logger.error(`${lastError} channel=${channel.id}`);
        highWater = msg.uid;
        continue;
      }
      await this.writeCursor(channel.id, {
        lastUid: highWater,
        uidValidity: fetched.uidValidity,
        inFlight: { uid: msg.uid, attempts: attempts + 1 },
      });
      let parsed: ParsedInboundEmail;
      try {
        parsed = await parseMessage(msg.source);
      } catch (err) {
        const errMsg = errorMessage(err);
        lastError = errMsg;
        this.logger.warn(`parse failed uid=${msg.uid} channel=${channel.id}: ${errMsg}`);
        if (msg.uid > highWater) highWater = msg.uid;
        continue;
      }

      try {
        await this.ingest(channel, parsed);
        ingested += 1;
        if (msg.uid > highWater) highWater = msg.uid;
      } catch (err) {
        const errMsg = errorMessage(err);
        lastError = errMsg;
        stalled = true;
        this.logger.error(
          `ingest failed uid=${msg.uid} channel=${channel.id}, holding cursor at ${highWater}: ${errMsg}`,
        );
        break;
      }
    }
    await this.writeCursor(channel.id, { lastUid: highWater, uidValidity: fetched.uidValidity });
    return { messagesIngested: ingested, lastError, stalled };
  }

  private async anchorFrom(channelId: string, inbound: StoredImapInbound): Promise<Date> {
    const activatedAt = await this.db.transaction(async (tx) => {
      await tx.execute(sql`SELECT set_config('app.bypass_rls', 'on', true)`);
      const rows = await tx
        .select({ updatedAt: schema.convChannels.updatedAt })
        .from(schema.convChannels)
        .where(eq(schema.convChannels.id, channelId))
        .limit(1);
      return rows[0]?.updatedAt ?? new Date();
    });
    const activatedFrom = activatedAt.getTime() - ANCHOR_CLOCK_SKEW_MS;
    const backfillFrom = inbound.backfillDays
      ? Date.now() - inbound.backfillDays * 24 * 60 * 60 * 1000
      : activatedFrom;
    return new Date(Math.min(activatedFrom, backfillFrom));
  }

  async ingest(
    channel: ChannelRow,
    parsed: ParsedInboundEmail,
    origin?: ForwardOrigin,
  ): Promise<void> {
    if (!parsed.fromAddress) return;
    const sender = origin ?? {
      kind: 'direct' as const,
      senderAddress: parsed.fromAddress,
      senderName: parsed.fromName,
      forwardedBy: null,
    };
    if (!sender.senderAddress) return;
    const orgId = channel.orgId;
    const replyDomain = process.env.MUNIN_EMAIL_REPLY_DOMAIN ?? null;
    const actor = new ActorIdentity('system', 'email-inbound-worker', orgId, ['*'], ['admin']);

    await this.db.transaction(async (tx) => {
      await tx.execute(sql`SELECT set_config('app.bypass_rls', 'on', true)`);
      const ctx: RequestContext = { db: tx, actor, correlationId: randomUUID() };
      await withContext(ctx, async () => {
        if (parsed.messageId) {
          const dup = await tx
            .select({ id: schema.convMessages.id })
            .from(schema.convMessages)
            .where(
              and(
                eq(schema.convMessages.orgId, orgId),
                sql`${schema.convMessages.metadata}->>'inboundMessageId' = ${parsed.messageId}`,
              ),
            )
            .limit(1);
          if (dup[0]) return;
          const ownSend = await tx
            .select({ id: schema.convMessageDeliveries.id })
            .from(schema.convMessageDeliveries)
            .where(
              and(
                eq(schema.convMessageDeliveries.orgId, orgId),
                eq(schema.convMessageDeliveries.messageIdHeader, parsed.messageId),
              ),
            )
            .limit(1);
          if (ownSend[0]) return;
          const ownBroadcast = await tx
            .select({ id: schema.outreachBroadcastRecipients.id })
            .from(schema.outreachBroadcastRecipients)
            .where(
              and(
                eq(schema.outreachBroadcastRecipients.orgId, orgId),
                eq(schema.outreachBroadcastRecipients.messageIdHeader, parsed.messageId),
              ),
            )
            .limit(1);
          if (ownBroadcast[0]) return;
        }
        const threaded = await resolveInbound(tx, orgId, parsed, replyDomain);
        const broadcastReply = threaded
          ? null
          : await resolveBroadcastReply(tx, orgId, parsed, replyDomain);
        const resolution =
          threaded ??
          (broadcastReply?.conversationId
            ? { conversationId: broadcastReply.conversationId, via: 'broadcast' as const }
            : null);
        const emailAuth = inboundSenderAuth(parsed, sender);
        const contact = await this.emailService.findOrCreateContactByEmail(
          tx,
          orgId,
          sender.senderAddress,
          sender.senderName ?? undefined,
        );
        const normalizedText = normalizeFlattenedWhitespace(parsed.bodyText);
        const quoteContext: QuoteContext = {
          forwardedSender: sender.kind === 'manual-forward' ? sender.senderAddress : null,
          subject: parsed.subject,
        };
        const suppressed: InboundSuppression | null =
          suppressionReason(parsed.senderClassification) ??
          (contact.spamMarkedAt ? 'spam_sender' : null) ??
          (hasNoAnswerableContent({
            subject: parsed.subject,
            bodyText: stripQuotedReplyText(normalizedText, quoteContext),
          })
            ? 'no_content'
            : null);

        const conversationId = resolution?.conversationId ?? makeId('ccv');

        const recorded = await tx
          .select({ body: schema.convMessages.body })
          .from(schema.convMessages)
          .where(
            and(
              eq(schema.convMessages.orgId, orgId),
              eq(schema.convMessages.conversationId, conversationId),
            ),
          )
          .orderBy(desc(schema.convMessages.createdAt))
          .limit(RECORDED_BODY_LOOKBACK);
        const quotedThread = dropRecordedTurns(
          parseQuotedThread(clampInboundBody(normalizedText), quoteContext),
          recorded.map((r) => r.body),
        );
        const quoteStrippedText = clampInboundBody(
          stripQuotedReplyText(normalizedText, quoteContext),
        );
        const { clean: cleanText, signature: regexSignature } = splitSignatureText(
          quoteStrippedText,
          quoteContext,
        );
        const regexCutSignature = regexSignature !== null;
        const detectedSignatureForMeta =
          regexSignature ?? detectSignatureBlock(quoteStrippedText, parsed.bodyHtml);
        const cleanHtml = stripSignatureHtml(stripQuotedReplyHtml(parsed.bodyHtml));
        const prepared = await this.storeInboundAttachments(
          conversationId,
          parsed.attachments,
          cleanHtml,
        );

        if (resolution) {
          if (contact.endUserId) {
            await tx
              .update(schema.convConversations)
              .set({ endUserId: contact.endUserId })
              .where(
                and(
                  eq(schema.convConversations.id, conversationId),
                  sql`${schema.convConversations.endUserId} IS NULL`,
                ),
              );
          }
        } else {
          const next = await tx.execute<{ next: number } & Record<string, unknown>>(
            sql`SELECT conv_next_display_id(${orgId}) AS next`,
          );
          await tx.insert(schema.convConversations).values({
            id: conversationId,
            orgId,
            displayId: next[0]!.next,
            channelId: channel.id,
            contactId: contact.id,
            endUserId: contact.endUserId,
            status: suppressed ? suppressedConversationStatus(suppressed) : 'open',
            suppressedReason: suppressed,
            subject: parsed.subject || null,
            agentMode: channel.defaultAgentMode,
            outreachBroadcastId: broadcastReply?.broadcastId ?? null,
            lastMessageAt: new Date(),
          });
          if (broadcastReply) {
            await tx
              .update(schema.outreachBroadcastRecipients)
              .set({ conversationId, updatedAt: new Date() })
              .where(eq(schema.outreachBroadcastRecipients.id, broadcastReply.recipientId));
          }
        }

        const stored = await this.recordInboundAttachments(conversationId, prepared.stored);
        const scrubbed = await this.redaction.apply(tx, orgId, {
          body: cleanText || '(no body)',
          bodyHtml: prepared.bodyHtml,
          subject: parsed.subject || null,
          metadata: buildInboundMetadata(parsed, {
            regexSignatureText: detectedSignatureForMeta,
            preStripBody: regexCutSignature ? quoteStrippedText : null,
            origin: sender,
            quotedThread,
            suppressed,
          }),
        });
        if (!resolution && scrubbed.fields.subject !== (parsed.subject || null)) {
          await tx
            .update(schema.convConversations)
            .set({ subject: scrubbed.fields.subject })
            .where(eq(schema.convConversations.id, conversationId));
        }
        const [msg] = await tx
          .insert(schema.convMessages)
          .values({
            orgId,
            conversationId,
            authorType: 'end_user',
            authorId: contact.id,
            body: scrubbed.fields.body,
            bodyHtml: scrubbed.fields.bodyHtml ?? null,
            attachments: stored.projection,
            internal: false,
            metadata: {
              ...stampDetections(scrubbed.fields.metadata ?? {}, scrubbed.detected),
              ...provenSenderMetadata(emailAuth, sender.senderAddress),
            },
          })
          .returning();
        if (stored.dtos.length > 0) {
          await this.attachments.attachToMessage({
            messageId: msg!.id,
            conversationId,
            attachmentIds: stored.dtos.map((a) => a.id),
          });
        }
        await tx
          .update(schema.convConversations)
          .set({ lastMessageAt: new Date(), updatedAt: new Date() })
          .where(eq(schema.convConversations.id, conversationId));

        await this.recordDeliverability({
          tx,
          parsed,
          suppressed,
          threaded: resolution !== null,
          conversationId,
          messageId: msg!.id,
        });

        if (
          !suppressed &&
          resolution &&
          (await reopenClosedConversation(tx, conversationId))
        ) {
          await this.webhooks.emit({
            type: 'conversation.status_changed',
            payload: { conversationId, status: 'open' },
          });
        }

        if (suppressed === 'spam_sender' && resolution) {
          const settled = await tx
            .update(schema.convConversations)
            .set({
              status: 'spam',
              suppressedReason: 'spam_sender',
              needsHumanAttention: false,
              needsHumanAttentionAt: null,
              runnerHolder: null,
              runnerLeaseExpiresAt: null,
              updatedAt: new Date(),
            })
            .where(
              and(
                eq(schema.convConversations.id, conversationId),
                ne(schema.convConversations.status, 'spam'),
              ),
            )
            .returning({ id: schema.convConversations.id });
          if (settled[0]) {
            await this.webhooks.emit({
              type: 'conversation.status_changed',
              payload: { conversationId, status: 'spam' },
            });
          }
        }

        if (!suppressed) await raiseAttentionWhenAgentIsOff(tx, conversationId);

        await this.webhooks.emit({
          type: 'conversation.message.received',
          payload: {
            conversationId,
            messageId: msg!.id,
            authorType: 'end_user',
            internal: false,
            ...(suppressed ? { autoReply: true, suppressed } : {}),
          },
        });

        if (suppressed) return;

        if (!regexCutSignature && cleanText && cleanText.length >= 80) {
          await this.curatorJobs.enqueue({
            jobUri: 'skill://conv/strip-email-signature',
            userPrompt:
              `Run the signature-stripping skill on this inbound email message.\n\n` +
              `Message ID: ${msg!.id}\n\n` +
              `Sender:\n${fenceUntrusted('data', parsed.fromAddress)}\n\n` +
              `Body:\n${fenceUntrusted('data', msg!.body)}`,
            sourceEventType: 'conversation.message.received',
            sourceEventPayload: {
              conversationId,
              messageId: msg!.id,
              channelType: 'email',
            },
            dedupeKey: `strip-sig:msg:${msg!.id}`,
          });
        }

        if (!resolution) {
          await this.curatorJobs.enqueue(
            buildSetTopicAndTitleJob({ conversationId, channelType: 'email' }),
          );
        }
      });
    });
  }

  private async recordDeliverability(input: {
    tx: Tx;
    parsed: ParsedInboundEmail;
    suppressed: InboundSuppression | null;
    threaded: boolean;
    conversationId: string;
    messageId: string;
  }): Promise<void> {
    const { parsed, suppressed } = input;
    const evidence = {
      conversationId: input.conversationId,
      messageId: input.messageId,
      reportedBy: parsed.fromAddress,
      subject: parsed.subject || null,
    };
    if (suppressed === 'bounce') {
      for (const address of parsed.failedRecipients) {
        await this.deliverability.recordFailure({
          address,
          severity: 'hard',
          reason: 'hard_bounce',
          evidence,
        });
        await this.webhooks.emit({
          type: 'conversation.message.bounced',
          payload: {
            conversationId: input.threaded ? input.conversationId : null,
            noticeMessageId: input.messageId,
            address: address.toLowerCase(),
            severity: 'hard',
          },
        });
      }
      return;
    }
    if (suppressed !== 'no_reply_address' || !input.threaded) return;
    const [row] = await input.tx
      .select({ email: schema.convContacts.email })
      .from(schema.convConversations)
      .innerJoin(
        schema.convContacts,
        eq(schema.convContacts.id, schema.convConversations.contactId),
      )
      .where(eq(schema.convConversations.id, input.conversationId))
      .limit(1);
    if (!row?.email || row.email.toLowerCase() === parsed.fromAddress) return;
    await this.deliverability.recordFailure({
      address: row.email,
      severity: 'soft',
      reason: 'no_reply_notice',
      evidence,
    });
  }

  private async loadOutboundAttachments(ctx: SendContext): Promise<OutboundAttachment[]> {
    const projectedIds = projectedAttachmentIds(ctx.message.attachments);
    if (projectedIds.length === 0) return [];

    const rows = await this.db.transaction(async (tx) => {
      await tx.execute(sql`SELECT set_config('app.bypass_rls', 'on', true)`);
      return tx
        .select({
          id: schema.convAttachments.id,
          name: schema.convAttachments.name,
          mime: schema.convAttachments.mime,
          storageKey: schema.convAttachments.storageKey,
          inline: schema.convAttachments.inline,
          contentId: schema.convAttachments.contentId,
        })
        .from(schema.convAttachments)
        .where(
          and(
            eq(schema.convAttachments.orgId, ctx.message.orgId),
            eq(schema.convAttachments.messageId, ctx.message.id),
            isNull(schema.convAttachments.deletedAt),
          ),
        );
    });

    const byId = new Map(rows.map((r) => [r.id, r]));
    const out: OutboundAttachment[] = [];
    for (const id of projectedIds) {
      const row = byId.get(id);
      if (!row?.storageKey) continue;
      const content = await this.storage.readBytes(row.storageKey);
      if (!content) {
        this.logger.warn(
          `attachment ${id} on message ${ctx.message.id} has no bytes in storage — sending without it`,
        );
        continue;
      }
      out.push({
        filename: row.name,
        contentType: row.mime,
        content,
        inline: row.inline,
        contentId: row.contentId,
      });
    }
    return out;
  }

  private async storeInboundAttachments(
    conversationId: string,
    parts: readonly InboundEmailAttachment[],
    cleanHtml: string | null,
  ): Promise<{ bodyHtml: string | null; stored: StoredInboundAttachment[] }> {
    if (parts.length === 0) return { bodyHtml: cleanHtml, stored: [] };

    const filtered = await filterInboundAttachments(parts, { html: cleanHtml });
    if (filtered.dropped.length > 0) {
      this.logger.log(
        `dropped ${filtered.dropped.length} inbound image part(s) on conversation ${conversationId}: ` +
          filtered.dropped.map((d) => `${d.name}=${d.reason}`).join(', '),
      );
    }
    const keptCids = new Set(
      filtered.kept
        .filter((part) => part.inline && part.contentId)
        .map((part) => part.contentId!),
    );
    const bodyHtml = normalizeCidReferences(cleanHtml, keptCids);

    const stored: StoredInboundAttachment[] = [];
    for (const part of filtered.kept) {
      stored.push({
        bytes: await this.attachments.storeBytes({
          conversationId,
          name: part.name,
          mime: part.mime,
          body: part.content,
        }),
        name: part.name,
        inline: part.inline,
        contentId: part.contentId,
      });
    }

    return { bodyHtml, stored };
  }

  private async recordInboundAttachments(
    conversationId: string,
    stored: readonly StoredInboundAttachment[],
  ): Promise<{ projection: MessageAttachmentProjection[]; dtos: AttachmentDto[] }> {
    const dtos: AttachmentDto[] = [];
    for (const item of stored) {
      dtos.push(
        await this.attachments.recordStoredBytes({
          stored: item.bytes,
          conversationId,
          name: item.name,
          inline: item.inline,
          contentId: item.contentId,
        }),
      );
    }
    return { projection: this.attachments.projectForMessage(dtos), dtos };
  }

  private async readCursor(channelId: string): Promise<Record<string, unknown>> {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`SELECT set_config('app.bypass_rls', 'on', true)`);
      const rows = await tx
        .select({ cursor: schema.convInboundState.cursor })
        .from(schema.convInboundState)
        .where(eq(schema.convInboundState.channelId, channelId))
        .limit(1);
      return rows[0]?.cursor ?? {};
    });
  }

  private async writeCursor(
    channelId: string,
    cursor: Record<string, unknown>,
  ): Promise<void> {
    await this.db.transaction(async (tx) => {
      await tx.execute(sql`SELECT set_config('app.bypass_rls', 'on', true)`);
      await tx
        .insert(schema.convInboundState)
        .values({ channelId, cursor, lastPolledAt: new Date() })
        .onConflictDoUpdate({
          target: schema.convInboundState.channelId,
          set: { cursor, lastPolledAt: new Date(), updatedAt: new Date() },
        });
    });
  }

  private composeBulkReplyTo(config: StoredEmailChannelConfig, replyKey: string): string | undefined {
    const template = config.addressing.replyToTemplate;
    if (template && !template.includes('{conversationId}')) return template;
    const replyDomain = process.env.MUNIN_EMAIL_REPLY_DOMAIN;
    if (!replyDomain) return undefined;
    const local = config.addressing.fromAddress.split('@')[0] ?? 'support';
    return `${local}+${BULK_REPLY_PREFIX}${replyKey}@${replyDomain}`;
  }

  private composeReplyTo(config: StoredEmailChannelConfig, conversationId: string): string | undefined {
    if (config.addressing.replyToTemplate) {
      return config.addressing.replyToTemplate.replace('{conversationId}', conversationId);
    }
    const replyDomain = process.env.MUNIN_EMAIL_REPLY_DOMAIN;
    if (!replyDomain) return undefined;
    const local = config.addressing.fromAddress.split('@')[0] ?? 'support';
    return `${local}+conv-${conversationId}@${replyDomain}`;
  }
}

function readInFlight(
  cursor: Record<string, unknown>,
): { uid: number; attempts: number } | null {
  const raw = cursor.inFlight as { uid?: unknown; attempts?: unknown } | undefined;
  if (typeof raw?.uid !== 'number' || typeof raw.attempts !== 'number') return null;
  return { uid: raw.uid, attempts: raw.attempts };
}

export async function parseMessage(source: Buffer | string): Promise<ParsedInboundEmail> {
  const parsed: ParsedMail = await simpleParser(source, {
    keepCidLinks: true,
    skipTextToHtml: true,
    skipTextLinks: true,
    maxHtmlLengthToParse: MAX_PARSED_TEXT_CHARS,
  });
  const recipients = collectAddresses(parsed.to)
    .concat(collectAddresses(parsed.cc))
    .concat(collectAddresses(parsed.bcc))
    .concat(
      parsed.headerLines
        .filter((h) => /^delivered-to$/i.test(h.key))
        .map((h) => h.line.split(':').slice(1).join(':').trim()),
    )
    .slice(0, MAX_PARSED_RECIPIENTS)
    .map((r) => r.slice(0, MAX_PARSED_HEADER_CHARS));

  const fromList = parsed.from?.value ?? [];
  const declaredFrom = (fromList[0]?.address ?? '').toLowerCase();
  const fromAddress = declaredFrom.length > MAX_ADDRESS_CHARS ? '' : declaredFrom;
  const fromName = senderDisplayName(fromList[0]?.name?.slice(0, MAX_PARSED_HEADER_CHARS));

  const html =
    typeof parsed.html === 'string' ? parsed.html.slice(0, MAX_PARSED_HTML_CHARS) : null;
  const text = ((parsed.text ?? '').trim() || htmlToText(html ?? '')).slice(0, MAX_PARSED_TEXT_CHARS);
  const refs = parsed.references;
  const referencesText = Array.isArray(refs) ? refs.join(' ') : refs;
  const senderClassification = classifySender(parsed.headerLines, fromAddress);
  const deliveryStatusParts = (parsed.attachments ?? [])
    .filter((a) => /^message\/delivery-status$/i.test(a.contentType ?? ''))
    .map((a) => (Buffer.isBuffer(a.content) ? a.content : Buffer.from(a.content ?? [])).toString('utf8'));
  const authenticationResults = extractHeaderValues(parsed.headerLines, 'authentication-results');
  const arcAuthenticationResults = extractHeaderValues(
    parsed.headerLines,
    'arc-authentication-results',
  );
  return {
    recipients,
    fromAddress,
    fromName,
    subject: (parsed.subject ?? '').trim().slice(0, MAX_PARSED_HEADER_CHARS),
    messageId: parsed.messageId ? stripMessageIdBrackets(parsed.messageId) : null,
    inReplyTo: parsed.inReplyTo ? stripMessageIdBrackets(parsed.inReplyTo) : null,
    references: parseMessageIdHeader(referencesText),
    bodyText: text,
    bodyHtml: html,
    senderClassification,
    authenticationResults,
    arcAuthenticationResults,
    forwardedFor: extractHeaderValues(parsed.headerLines, 'x-forwarded-for'),
    forwardedTo: extractHeaderValues(parsed.headerLines, 'x-forwarded-to'),
    failedRecipients: senderClassification.isBounce
      ? extractFailedRecipients({ headerLines: parsed.headerLines, deliveryStatusParts, bodyText: text })
      : [],
    attachments: (parsed.attachments ?? []).map(toInboundAttachment),
  };
}

function toInboundAttachment(part: Attachment): InboundEmailAttachment {
  return {
    content: Buffer.isBuffer(part.content) ? part.content : Buffer.from(part.content ?? []),
    contentType: part.contentType ?? 'application/octet-stream',
    filename: part.filename ?? null,
    cid: part.cid ?? part.contentId ?? null,
    contentDisposition: part.contentDisposition ?? null,
    related: part.related === true,
  };
}

function projectedAttachmentIds(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  for (const entry of raw) {
    if (typeof entry !== 'object' || entry === null) continue;
    const id = (entry as { id?: unknown }).id;
    if (typeof id === 'string' && id) out.push(id);
  }
  return out;
}

function extractHeaderValues(
  headerLines: ReadonlyArray<{ key: string; line: string }>,
  name: string,
): string[] {
  const lower = name.toLowerCase();
  const out: string[] = [];
  for (const h of headerLines) {
    if (h.key.toLowerCase() !== lower) continue;
    const value = h.line.split(':').slice(1).join(':').trim();
    if (value) out.push(value);
  }
  return out;
}

function buildInboundMetadata(
  parsed: ParsedInboundEmail,
  extras: {
    regexSignatureText: string | null;
    preStripBody: string | null;
    origin?: ForwardOrigin;
    quotedThread?: QuotedTurn[];
    suppressed?: InboundSuppression | null;
  },
): Record<string, unknown> {
  const meta: Record<string, unknown> = {};
  if (parsed.messageId) meta.inboundMessageId = parsed.messageId;
  if (extras.origin && extras.origin.kind !== 'direct') {
    meta.forwarding = {
      kind: extras.origin.kind,
      forwardedBy: extras.origin.forwardedBy,
      envelopeFrom: parsed.fromAddress,
    };
  }
  if (extras.regexSignatureText) meta.signatureText = extras.regexSignatureText;
  if (extras.preStripBody) meta.preStripBody = extras.preStripBody;
  if (extras.quotedThread && extras.quotedThread.length > 0) {
    meta.quotedThread = extras.quotedThread;
  }
  if (hasAnyClassification(parsed.senderClassification)) {
    meta.senderClassification = parsed.senderClassification;
  }
  const suppressed = extras.suppressed ?? suppressionReason(parsed.senderClassification);
  if (suppressed) meta.suppressed = suppressed;
  if (parsed.authenticationResults.length > 0) {
    meta.authenticationResults = parsed.authenticationResults;
  }
  if (parsed.arcAuthenticationResults.length > 0) {
    meta.arcAuthenticationResults = parsed.arcAuthenticationResults;
  }
  return meta;
}

function collectAddresses(field: AddressObject | AddressObject[] | undefined): string[] {
  if (!field) return [];
  const objects = Array.isArray(field) ? field : [field];
  return objects
    .flatMap((obj) => obj.value)
    .map((a) => (a.name ? `${a.name} <${a.address ?? ''}>` : (a.address ?? '')))
    .filter(Boolean);
}

export interface BulkEmail {
  key: string;
  to: string;
  subject: string;
  html: string;
  text: string;
  replyKey: string;
  listUnsubscribeUrl?: string;
}

export interface BulkEmailResult {
  key: string;
  messageId: string | null;
  error: string | null;
}

function httpsOnly(url: string | undefined): string | undefined {
  return url?.startsWith('https://') ? url : undefined;
}

function describeSendError(err: unknown): string {
  const message = err instanceof Error ? err.message : String(err);
  return message.slice(0, 500);
}

function extractListUnsubscribeUrl(metadata: Record<string, unknown>): string | null {
  const v = (metadata as { listUnsubscribeUrl?: unknown }).listUnsubscribeUrl;
  return typeof v === 'string' ? (httpsOnly(v) ?? null) : null;
}

function extractToFromMetadata(metadata: Record<string, unknown>): string | null {
  const v = (metadata as { recipient?: unknown }).recipient;
  return typeof v === 'string' ? v : null;
}

function extractSubject(raw: string): string | null {
  const m = raw.match(/^Subject:\s*(.+)$/m);
  return m?.[1]?.trim() ?? null;
}

function extractTextBody(raw: string): string {
  const split = raw.indexOf('\r\n\r\n');
  if (split < 0) return '';
  return raw.slice(split + 4);
}

function trackerUrlFor(
  config: StoredEmailChannelConfig,
  ctx: SendContext,
  html: string | undefined,
): string | undefined {
  if (!config.outbound.trackOpens) return undefined;
  if (!html) return undefined;
  if (!process.env.MUNIN_KEY_PEPPER) return undefined;
  try {
    const token = signEmailOpenToken({
      orgId: ctx.channel.orgId,
      deliveryId: ctx.delivery.id,
    });
    return `${readApiBaseUrl()}/v1/c/o/${token}.gif`;
  } catch {
    return undefined;
  }
}
