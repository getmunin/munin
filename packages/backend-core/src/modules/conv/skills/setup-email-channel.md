---
title: Conv: Set up an email channel
description: Configure SMTP outbound and optional IMAP inbound for an email channel, then verify the credentials.
audiences: [admin]
---

# Set up an email channel
Use this when a customer wants Munin to send and receive email under one of their addresses (e.g. `support@acme.com`).

## TL;DR

1. Decide outbound: their own SMTP server, or send through Munin's configured Mailer (Resend).
2. Decide inbound: poll IMAP, or rely on the customer forwarding to a `MUNIN_EMAIL_REPLY_DOMAIN` address.
3. If the channel receives mail, ask the operator how the agent should reply (`defaultAgentMode`: `auto`, `draft_only` or `off` — Step 2b). It is required and has no default.
4. Call `conv_configure_email_channel` with the non-secret config — **never ask for or pass passwords**. The response includes a one-time **credential link**.
5. Share the credential link — the human enters the SMTP/IMAP passwords in the dashboard; the channel activates and the passwords are verified against the servers on save. The link works once and expires after 24 hours; mint a fresh one with `conv_request_channel_credentials`.
6. Confirm the channel appears in `conv_list_channels` with `active: true`; `conv_test_email_channel` re-verifies credentials any time.

A `mailer`-outbound channel with no IMAP inbound needs no secrets at all — it is active immediately, no link involved.

## Step 1 — gather the config

Required from the operator:

- **Addressing**: `fromAddress` (must be a real mailbox they control), optional `fromName` (e.g. "Acme Support").
- **Outbound mode**:
  - `smtp` — host, port, secure (TLS yes/no), username. Most providers: port 587 with `secure: false` (STARTTLS) or 465 with `secure: true`. The password is entered through the credential link, never in the conversation.
  - `mailer` — no extra config; uses the Munin instance's configured Mailer. Best when you have no separate SMTP relay. Read *Sending through the shared mailer* below first: the shared mailer sends as `fromAddress` only on domains the deployment allows.
- **Inbound (optional)**: IMAP host, port, secure, username, mailbox name (defaults to `INBOX`). The password comes through the credential link.
- **History (optional)**: by default only mail the server receives from the moment the channel is activated is imported (a test email sent right after saving the passwords is picked up on the first poll) — years of existing mail would otherwise open as fresh conversations and wake the agent on every one. If the operator wants recent threads in the inbox, set `inbound.backfillDays` (1–90) to import that many days of existing mail on the first poll. Ask before setting it: every backfilled message is treated as new inbound mail, so in `auto` mode the agent will answer them.

Passwords are stored encrypted via pgcrypto and only enter Munin through the credential link. Re-calling `conv_configure_email_channel` for updates keeps the stored passwords — non-secret fields can be changed freely.

### Sending through the shared mailer

The `mailer` transport is one sender shared by every organization on the deployment, so it will not send as just any address — otherwise one organization could send as another, or as the deployment's own addresses. The deployment lists the domains organizations may use as their From address (`MUNIN_MAIL_ORG_FROM_DOMAINS`, exact domain match):

- **`fromAddress` on an allowed domain** — mail goes out as configured: `Acme Support <support@acme.com>`.
- **Any other `fromAddress`** — the channel still works, but mail goes out from the deployment's own sender address, with the channel's `fromName` as the display name (`Acme Support <no-reply@…>`) and `fromAddress` as the Reply-To, so replies still reach the customer's mailbox. A `replyToTemplate` still takes precedence as the Reply-To.

The default allows no domains, so on most deployments a `mailer` channel sends from the deployment's sender. A single-organization deployment may allow every address (`*`).

`conv_configure_email_channel` returns `effectiveSender` — `from` is the From header recipients will see, and `usesDeploymentSender: true` (with a `note`) means the address was not allowed. Tell the operator what recipients will see. If they need mail to come from their own address and their domain is not allowed, set up `smtp` with their own mail server instead; that transport always sends as `fromAddress`. `conv_send_email_channel_test` and the chat widget's email follow-ups use the same sender.

## Step 2 — create the channel

Call `conv_configure_email_channel` (admin):

```jsonc
{
  "name": "Acme Support",
  "defaultAgentMode": "draft_only",
  "config": {
    "addressing": {
      "fromAddress": "support@acme.com",
      "fromName": "Acme Support",
      "replyToTemplate": "support+conv-{conversationId}@acme.com"
    },
    "outbound": {
      "provider": "smtp",
      "host": "smtp.acme.com",
      "port": 587,
      "secure": false,
      "username": "support@acme.com"
    },
    "inbound": {
      "provider": "imap",
      "host": "imap.acme.com",
      "port": 993,
      "secure": true,
      "username": "support@acme.com",
      "mailbox": "INBOX"
    }
  }
}
```

Returns the channel ID, type `'email'`, the redacted DTO (passwords show as `••••`), `effectiveSender` (the From header recipients will see — see *Sending through the shared mailer*), and — when SMTP or IMAP is configured — a `credentialLink` with a one-time URL. The channel stays `active: false` until the human opens the link and saves the passwords; saving verifies them against the SMTP/IMAP servers and activates the channel.

To **update** an existing channel, pass `channelId` and only the fields you want to change. Stored passwords are preserved as long as the server stays the same. Changing the SMTP or IMAP `host` is refused with `conv_secret_required`, because the stored password is never sent to a different server; a person makes that change in the channel's edit dialog in the dashboard, which asks for the password again once the host changes. To rotate a password on the same server, mint a link with `conv_request_channel_credentials` — or tell the human they can retype it directly in the channel's edit dialog in the dashboard, which accepts passwords because a person is typing them.

An update that introduces a transport with no stored password — adding IMAP inbound to an outbound-only channel, for example — comes back `active: false`. Mint a credential link so the human can enter the missing password; the channel activates on save.

If the channel is currently deactivated, the update also re-tests the stored credentials and reactivates the channel when SMTP and IMAP both connect — see *Reactivating a deactivated channel* below.

## Step 2b — decide what the agent does with inbound mail

`defaultAgentMode` on the channel sets the posture every new conversation inherits. It is required whenever the channel receives mail — on a create with `config.inbound`, and on the update that adds inbound to an outbound-only channel — and there is no default: the call is refused with `conv_agent_mode_required` until someone has chosen. That choice belongs to the operator, so ask which posture they want instead of picking one. A topic can override it for the conversations it matches (`conv_set_topic_automation`); a single conversation can be switched by a person in the dashboard, but no MCP tool does it — an agent changes the posture for a whole channel or a whole topic, never one thread:

- `auto` — the agent answers the sender directly.
- `draft_only` — the agent does the same work (knowledge-base lookups, CRM, connectors, the audit pass) but writes the answer to an **internal draft** and flags the conversation for human attention instead of sending. The draft appears in the dashboard inbox, pre-filled in an editable composer; a teammate edits and sends it. The sender sees nothing until a human sends — no reply, no typing indicator.
- `off` — the agent does nothing on this channel.

Reach for `draft_only` when a customer wants a human in the loop before anything leaves the building — a cautious launch, a regulated business, or an inbox where a wrong answer is expensive. It costs the same model call as `auto`, so it is a review posture, not a cheaper one.

Two things to tell the operator:

- **Audit actions that end a thread are withheld in `draft_only`.** The audit pass still tags a topic and can still mark spam, but it will not close or snooze a conversation whose answer hasn't been sent yet.
- **Drafts are produced when the message arrives, not retroactively.** If the runner is down when mail lands, the conversation is simply unanswered in the inbox — a human still sees it. `auto` conversations get swept and answered on recovery; `draft_only` ones don't, on purpose, so a parked draft is never regenerated on a loop.

Outreach-originated conversations are always `draft_only` and are drafted by `skill://outreach/draft-reply-email` into the proposal review queue instead — the conversation runner leaves them alone.

## Step 3 — verify

Call `conv_test_email_channel` with `{ channelId }`. It performs:

- An SMTP `verify()` (no mail sent).
- An IMAP `connect()` then `logout()` (no fetch).

Returns `{ smtp: 'ok' | 'error: <message>', imap: 'ok' | 'error: <message>' | 'not configured' }`.

If `smtp` reports auth failure, the most common causes are app-password-required (Gmail, iCloud), the wrong port for the cipher (587 STARTTLS vs 465 implicit-TLS), or a region-specific endpoint (Microsoft 365 enforces `smtp.office365.com`).

## Step 4 — confirm registration

Call `conv_list_channels`. Look for the new row with `type: 'email'`, `active: true`, and the addressing block.

## What happens next

- **Outbound**: when an admin uses `conv_send_message` on a conversation tied to this channel, the message is enqueued in `conv_message_deliveries`. The `OutboundDeliveryWorker` drains that queue and the email adapter sends via SMTP (or the Mailer).
- **Inbound** (if IMAP is configured): the first poll after the channel activates starts from the first message the server received after activation (or, with `backfillDays`, that many days back) and imports from there. From then on the `InboundPollWorker` ticks every 60s, fetches new UIDs (up to 100 and at most 64 MB per tick, so a backfill drains over several minutes), threads each message into an existing conversation (via `In-Reply-To` + `References` headers) or opens a new one. End-user senders are auto-created as `conv_contacts`.
- **Oversized mail**: a message the server reports as larger than 40 MB is never downloaded. The poller skips it, logs `skipped uid=<n>: message of <bytes> bytes exceeds the 41943040-byte inbound limit`, and moves on, so no conversation appears for it. If a customer says they emailed and nothing arrived, ask whether the message carried large attachments, and have them resend with the files linked instead of attached. Separately, a message that is imported keeps only attachments of up to 10 MB each; larger ones are dropped.
- **Auto-replies and bounces**: an inbound message whose headers mark it machine-generated (RFC 3834 `Auto-Submitted`, `X-Autoreply`, `X-Autorespond`, `Precedence: junk`, `X-Auto-Response-Suppress`, or an empty/`mailer-daemon` `Return-Path`) is stored on the thread with `metadata.suppressed` set to `auto_reply` or `bounce`, and nothing else happens: no agent turn, no draft, no human-attention flag, no topic pass, and a closed conversation stays closed. Out-of-office notices therefore stop reaching the operator queue while still being readable in the thread, and they do not count as the prospect having replied to an outreach sequence. There is no toggle — the classification is header-based and always on.
- **Mail loops**: Munin marks every reply its agent sends with RFC 3834 `Auto-Submitted: auto-replied`, and drops an inbound message whose `Message-ID` matches one it sent itself. Both matter when the polled mailbox also receives the channel's own outbound — a `hello@` alias delivering into the `mailmaster@` mailbox it is sent from, say — because without them each reply is ingested as a fresh customer email and answered again, one round per poll. Replies an operator types stay unmarked; they are not automatic responses, and the `Message-ID` check is what covers them. Relatedly, `conv_send_email_channel_test` refuses a `to` equal to the channel's own address (`conv_test_self_addressed`): send the test to a mailbox you can read instead.
- **Identity**: each sender also gets an `end_users` row keyed by their address. If the same people sign in on a site running the analytics tracker, passing their signed email to `window.mn.analytics.identify` makes the two the same person, so their page-views land on the same contact as the email thread — see `skill://analytics/identify-visitors`.

## Reactivating a deactivated channel

IMAP polling failures come in two kinds, and only one of them switches a channel off:

- **The mailbox refused us** — the login was rejected, or the configured mailbox does not exist. Some servers reject a valid login now and then, so the alert opens on the third refusal in a row, about three minutes in, and five in a row auto-deactivate the channel (`conv_list_channels` shows `active: false`, `system_alerts_list` carries the failure detail and `metadata.failureKind: "permanent"`).
- **The mail server could not be reached** — connection refused, a timeout, a DNS blip, a server that is briefly unavailable. The channel stays on and polling backs off, doubling the gap after each failure up to 15 minutes. No alert opens until the failures have gone on for about five minutes — in practice the poll seven minutes in, given the backoff; the alert then carries `metadata.failureKind: "transient"`, and the first successful poll resolves it and returns to the normal cadence. A server that fails only intermittently, with successful polls in between, never builds up that run and does not alert: mail is still collected on the polls that succeed.

A mail server that keeps dropping out and coming back does not produce a fresh alert — or a fresh email to the org's owners — every time. An alert that comes back within six hours of resolving reopens the same row (its `occurrenceCount` keeps climbing) and emails nobody. Owners are emailed as soon as a new inbound alert opens — the wait already happened before it opened.

Two ways back from a deactivated channel:

- **The config was wrong** — call `conv_configure_email_channel` with `channelId` and the corrected fields. The update re-tests the stored credentials: SMTP and IMAP both connecting reactivates the channel and resolves the alert, and anything else leaves it deactivated with the connection errors in the response's `probe` field. In the dashboard this is the Edit → Save button on the channel card.
- **Nothing was wrong on our side** — the provider locked the account for a while, a certificate lapsed. There is nothing to edit, so just switch the channel back on: the Activate button on the channel card.

Editing or reactivating a channel clears its backoff, so the next tick polls it straight away and counts failures from zero.

## Troubleshooting

- **No outbound delivery** — check `conv_message_deliveries` rows for the channel. `status='dead'` means 5 attempts failed; the `error` column has the SMTP response. `conv_test_email_channel` is the fastest way to check creds.
- **Inbound stuck** — `conv_inbound_state.cursor.lastUid` shows the high-water mark and `cursor.uidValidity` the mailbox generation it belongs to (if the server renumbers the mailbox, Munin restarts from its current end rather than re-importing it); `last_polled_at` shows the most recent tick; `last_error` carries any IMAP error.
- **Email lands in spam at the recipient** — confirm SPF / DKIM / DMARC for the `fromAddress` domain. Munin doesn't manage DNS.
