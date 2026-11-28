---
title: Set up a voice or SMS channel
description: Configure a Vapi/Threll voice channel or Twilio/MessageBird SMS channel with non-secret config, hand off the API keys through a credential link, and verify the result.
audiences: [admin]
---

# Set up a voice or SMS channel

Use this when a customer wants Munin on a phone number — an AI voice line (Vapi, Threll) or two-way SMS (Twilio, MessageBird).

## TL;DR

1. `conv_list_voice_sms_vendors` — see the supported vendors and each one's config fields; fields marked `secret: true` are never passed by you.
2. `conv_configure_voice_sms_channel` with `vendor`, a `name`, and the **non-secret** config fields — plus `defaultAgentMode` for an SMS channel (see below). The channel is created inactive and the response includes a one-time **credential link**.
3. Share the credential link — the human enters the vendor API keys in the dashboard. Saving completes the vendor-side setup (webhook registration where applicable), verifies the credentials, and activates the channel. The link works once and expires after 24 hours; mint a fresh one with `conv_request_channel_credentials`.
4. `conv_test_voice_sms_channel` re-verifies stored credentials any time; on an SMS channel `conv_send_sms_channel_test` also sends a real message.

**Never ask for an API key, auth token, or signing key in the conversation** — the tool rejects secret fields.

## Per-vendor non-secret config

- **Vapi (voice)** — `assistantId` (required; the human finds it in the Vapi dashboard), `phoneNumberId` (only for PSTN calls), `publicKey` (only for in-browser voice via the widget), `replaceWebhook: true` if the assistant already has a non-Munin server URL. The link asks for the API key and a webhook secret of your choosing; on save Munin configures the assistant's server URL automatically.
- **Threll (voice)** — `workerId` (required; from the Threll webapp), `accountId` (optional, resolved from the API key), `replaceWebhook: true` if that worker already has a webhook subscription pointing somewhere other than Munin. The link asks for the API key; on save Munin creates a webhook subscription **scoped to that worker** and stores the signing secret Threll returns. Other workers on the same Threll account keep their own webhooks, so several Munin channels can share one account — one channel per worker. Pointing an existing channel at a different worker re-registers the subscription on the new worker and removes the old one.
- **Twilio (SMS)** — `accountSid` (required) plus `fromNumber` or `messagingServiceSid`. The link asks for the auth token.
- **MessageBird (SMS)** — `originator` (required). The link asks for the access key and signing key.

## While the channel is pending

A channel waiting on its credential link is `active: false` and every admin action on it (`conv_test_voice_sms_channel`, `conv_send_sms_channel_test`, `conv_list_channel_options`, updates) answers `conv_invalid: channel is awaiting credentials`. If the link expired, mint a new one with `conv_request_channel_credentials { channelId }`.

`conv_list_channels` marks such a channel `needsCredentials: true`. A human already signed in to the dashboard does not need the link at all — Channels shows the channel as **Awaiting credentials** with an **Enter credentials** button that asks for exactly that vendor's secret fields. The link is for handing the job to someone who is not in the dashboard.

Once setup is complete the stored secrets show up as `••••` in that listing — vendor keys, auth tokens and signing keys never leave Munin, in any form, so there is nothing to read back or repeat.

## Rotating secrets

`conv_request_channel_credentials { channelId }` also works on a live channel: the link replaces the stored secrets. For **Vapi**, ask the human to choose a **new** webhook secret rather than re-entering the old one. When Munin configured the assistant's server URL, it writes the new secret to the assistant before saving and refuses to save if that write fails, so Vapi is never left sending a secret Munin no longer accepts. If the server URL was set by hand in the Vapi dashboard, the `X-Webhook-Secret` header there must be updated too.

The widget never receives the webhook secret: in-browser calls start the stored assistant by id, and each call carries a short-lived token Munin signs for that one conversation. Tool calls and transcripts from a call whose token is missing or doesn't match are not attached to any existing conversation.

## Picking assistant/worker ids

`conv_list_channel_options` lists a vendor's selectable options (Vapi assistants, Threll workers) **using a channel's stored credentials** — so it works only after the credential link is completed. For the initial create, the human reads the id from the vendor dashboard; to switch later, complete setup first, then call `conv_list_channel_options { channelId }` and update with `conv_configure_voice_sms_channel`.

## Inbound behaviour

Replies thread. A second message from the same number on the same channel lands in that number's most recent open conversation rather than opening a new one; a snoozed conversation is reopened. A new conversation is started only when the previous one was closed.

**Set `defaultAgentMode` per SMS channel.** It is required when you create an SMS channel — there is no default, so ask the operator — and `conv_configure_voice_sms_channel { channelId, vendor, defaultAgentMode }` changes it later. It decides what the agent does with texts arriving on that number: `auto` replies directly, `draft_only` files a draft for a human to approve, `off` does neither. Use `draft_only` on a number you only send campaigns from, so a reply is never auto-answered. It applies to SMS only — an inbound call is run by the vendor's assistant, not the Munin agent, so passing it on a voice channel is rejected.

**Caller ID is not identity.** Caller ID can be forged, and on a call the answer is spoken to whoever is calling. So the voice assistant is told the calling number and the name the carrier sends with it, but nothing Munin holds about that number: no CRM name or email, and `crm_get_my_contact` / `crm_update_my_contact` are not offered on voice. A phone caller has no email identity either, so order and booking lookups refuse. A call started from the chat widget belongs to that widget session's identity, so a signed-in visitor keeps their lookups. Product search and table availability work on any call.

**SMS opt-out is automatic and irreversible from your side.** An inbound SMS whose entire body is an opt-out keyword — `STOP`, `STOPP`, `SLUTT`, `AVMELD`, `UNSUBSCRIBE`, `END`, `QUIT`, `CANCEL`, `STOPALL`, case-insensitive, trailing punctuation ignored — suppresses the CRM contact holding that phone number: `doNotContact` is set, `unsubscribedAt` is stamped, and a `crm_activities` note records it. The message is still ingested so the conversation reads truthfully. A sentence that merely contains one of those words ("can you cancel my order?") is an ordinary message and suppresses nothing.

Suppressed contacts drop out of `crm_list_contacts_in_segment`, so they stop appearing in outreach audiences. Do not clear the flag to re-add someone — if they ask to opt back in, that is a new consent decision a human records.

## What the voice agent is told

Munin writes the voice agent's instructions at the start of every call, on the phone and from the chat widget alike. Three documents in the `agent-runtime` KB space supply them:

| Document | Used for |
|---|---|
| `voice-system-prompt` | Every call. How to talk on a call: short spoken turns, use the tools, don't invent data. Phone callers and widget visitors both get it, so keep it free of anything that only holds for one of them. |
| `voice-opener-cold` | The first greeting when the agent has not replied to this person yet: every phone call, and a widget call started before the agent answered in chat. |
| `voice-opener-continuation` | The first greeting when a widget visitor switches to voice after the agent has already answered in chat. The one place to say the agent is the same assistant they were chatting with. |

The company profile (`website-import/company-profile`) follows the system prompt, then the caller's number and the carrier's caller name on a phone call, or the widget's language on a widget call. The opener comes last.

Every organization gets its own copy of these documents when it is created, and a release never rewrites them, so what calls use is whatever that copy says now. Edit them with `kb_update_document` when the operator asks; calls pick up the change within a minute. Delete one to reset it to the current built-in default.

How the vendor uses them differs:

- **Threll** — the documents become the call script, sent in place of the Threll worker's own call script. Threll wraps it in its standard voice-agent instructions, which add the worker's name, today's date and time, and the rules for switching language, hanging up and reading out numbers. The documents need not repeat them. The voice and other call settings still come from the worker.
- **Vapi** — the documents replace the system prompt set on the assistant in the Vapi dashboard; the voice, transcriber and other call settings still come from the assistant.

## How a call transcript reads back

`conv_get_conversation` returns a call as one message per turn, in the order the turns were spoken — `metadata.voiceTurnIndex` carries that position and `created_at` is derived from it, so a webhook that arrives late never reorders the transcript. The caller's turns are `author_type: end_user`, the assistant's are `agent`.

A caller turn whose audio produced no words is kept as a turn with an **empty body** and `metadata.voiceNoSpeech: true` — the caller spoke or was cut off, and speech recognition returned nothing. It is kept because dropping it makes the transcript read as if the assistant answered a question nobody asked. Report it as "nothing was transcribed", never as something the caller said, and never treat the silence as agreement. The dashboard renders it as a placeholder line and the chat widget hides it.

A call read while still in progress can also show a caller turn with an **empty body** and `metadata.voicePending: true` instead — this is a different thing: the turn has started but speech recognition hasn't resolved it yet, not that nothing was heard. Report it as "still transcribing", never as "nothing was transcribed", and expect the body to fill in on a later read. A finished call never carries this flag.

## Verify

- `conv_test_voice_sms_channel { channelId }` — vendor-shaped credential check (Twilio account fetch, MessageBird balance, etc.), no message sent.
- SMS: `conv_send_sms_channel_test { channelId, to }` sends a real message end-to-end. Voice vendors have no test send — the tool answers `channel vendor 'vapi' does not support test sends`.
- Voice: there is no tool that places a call. A human verifies the channel end-to-end from the dashboard — Channels → the channel's ⋯ menu → **Make a test call**.
