---
title: 'Connectors: Connect a custom MCP server'
description: Give the support agent live read access to a system Munin has no vendor adapter for — a proprietary CRM, a subscription database, an internal API — by pointing Munin at an MCP server the customer hosts. Covers the setup flow, the server contract (bearer auth + signed identity assertions), and a reference implementation to hand to the customer's developers.
audiences: [admin]
---

# Connect a custom MCP server

Shopify, Magento and Gastroplanner have built-in adapters. For everything else — a proprietary CRM, a billing system, a members database — the org can host a small **MCP server** in front of their system and connect it with the `custom-mcp` vendor. While the Munin agent handles a conversation, the remote server's tools appear alongside the built-in ones (namespaced `ext_<connection>_*`), so the agent can answer "what subscriptions do I have?" from the org's own system of record, live. Nothing from the remote system is persisted in Munin.

## This is a customer-facing surface — read this first

Tools from a connected server are offered to the agent **while it is answering your customers** on chat, email and SMS. They are not tools for your own admin agent. If you connect a general-purpose MCP server you happen to use internally — a database MCP, a GitHub MCP, an internal ops MCP — you are handing those capabilities to whoever writes into your support inbox.

Munin's protection is that a connection exposes **nothing by default**. You name the individual tools customers may reach, in `allowedTools`. A server with an empty allow-list stays connected and completely silent. Ask before adding a tool: *would I be comfortable if any member of the public could call this, about themselves, with no further checks?* If the answer is no, leave it off the list.

## TL;DR — connecting (agent side)

1. The org's developers stand up an MCP server (contract below) and mint a bearer token for Munin.
2. `connectors_create_connection` with `vendor: "custom-mcp"`, a `name`, and `config: { "url": "https://api.example.com/mcp" }`. The name becomes the tool namespace — "Legacy CRM" → `ext_legacy_crm_*` — so keep it short and stable; renaming the connection renames the tools.
3. Share the returned one-time credential link — a human enters the bearer token in the dashboard. **Never accept the token in chat**; the tool rejects secret fields.
4. `connectors_list_server_tools` — returns every tool the server offers, each with `allowed` (is it exposed to customers today) and `destructive` (does the server decline to mark it read-only). On a fresh connection nothing is allowed.
5. `connectors_set_allowed_tools` with the exact names customers may use: `{ "connectionId": "…", "toolNames": ["list_subscriptions", "get_subscription"] }`. It replaces the whole set, so omitting a name withdraws it; an empty array mutes the server. `connectors_test_connection` then confirms the exposure line reads the way you expect.
6. Done. The in-house agent picks the allow-listed tools up on the next conversation turn. If the server is down, the agent simply runs without those tools — a broken connector never breaks the conversation.

The test output also flags any exposed tool the server does not mark read-only, and any name in `allowedTools` the server does not actually offer (usually a typo, which silently exposes nothing).

In the dashboard the same flow is Connect → **Choose tools** on the connection's menu, which lists what the server offers with a checkbox each.

Multiple custom servers can coexist; each connection gets its own namespace. Deactivate with `connectors_update_connection { active: false }`, or empty the allow-list to mute a server while keeping the credential.

## The server contract (customer side)

The server implements standard MCP over **streamable HTTP** (single endpoint, JSON-RPC POST). Any MCP SDK works. Four rules make it safe:

### 1. Authenticate Munin with the bearer token

Every request carries `Authorization: Bearer <token>` — the token the org minted and entered through the credential link. Reject requests without it. Rotate by deleting and recreating the connection. Pointing an existing connection at a different host needs the token again: `connectors_update_connection` refuses a `url` on a new host with `connectors_secret_required`, so a person changes it on the Integrations page together with the token, or you recreate the connection.

### 2. Identity arrives out-of-band — tools take no identity parameters

This is the load-bearing rule. Tools like `list_subscriptions` must **not** take an `email` or `customerId` argument — a parameter is something a confused or manipulated model could fill with someone else's identity. Instead, every call from Munin carries an `X-Munin-Identity` header: a short-lived JWT (ES256, ~5 min) identifying the end-user the agent is currently serving.

```json
{
  "iss": "{{API_URL}}",
  "sub": "eu_01hq3…",
  "aud": "https://api.example.com/mcp",
  "org_id": "{{ORG_ID}}",
  "conversation_id": "ccv_01hq3…",
  "channel": "email",
  "sender_auth": "pass",
  "sender_email": "jane@example.com",
  "email": "jane@example.com",
  "email_provenance": "channel_asserted",
  "phone": "+4712345678",
  "phone_provenance": "channel_asserted",
  "name": "Jane",
  "verification_callback": "eyJhbGciOi…",
  "iat": 1755772800,
  "exp": 1755773100,
  "jti": "…"
}
```

Verify it against the org's JWKS document — public, no auth:

    GET {{API_URL}}/v1/public/connectors/{{ORG_ID}}/jwks

Check the signature, `iss`, `aud` (must be the server's own URL), and `exp`, then scope every answer to the identified person.

A request with no valid `X-Munin-Identity` header should still answer tools that need no identity (product catalogs, opening hours) and refuse personal lookups. Treat a valid assertion that carries no `email` or `phone` the same way.

### Which conversation, and who wrote the latest message

`conversation_id` and `channel` (`chat`, `email`, `sms` or `voice`) say which conversation the call belongs to. Munin sets them, never the model, so a server that verifies customers itself can tie its own verification to the conversation. The id proves nothing about who is writing.

`sender_auth` and `sender_email` describe the customer's latest turn, meaning everything they wrote since the last reply. They are left out on channels that record no sender check.

- `sender_auth: "pass"` — every message in the turn passed DMARC, or came from a signed-in widget session, and all came from `sender_email`.
- `sender_auth: "unknown"` — at least one message could not be checked. Treat `sender_email` as unproven.

`email` is the customer the conversation belongs to. **Anyone who has the thread can reply in it**, for example someone it was forwarded to, so `sender_email` can be a different person. If you remember that a conversation was verified, use that only while `sender_auth` is `pass` and `sender_email` is the address you verified, and never when `identity_withheld` is present. A missing `sender_email` means several people wrote in the turn, or the address is unknown.

### When Munin withholds the identity

If the latest customer message on an email conversation **failed its DMARC check** or **was forwarded**, the `From:` address may be forged, so Munin does not name anyone. The assertion is still signed and still carries `org_id`, but `sub`, `email`, `phone`, `name`, `sender_auth`, `sender_email` and both `*_provenance` claims are left out, and an `identity_withheld` claim says why:

```json
{
  "iss": "{{API_URL}}",
  "aud": "https://api.example.com/mcp",
  "org_id": "{{ORG_ID}}",
  "conversation_id": "ccv_01hq3…",
  "channel": "email",
  "identity_withheld": "sender_auth_failed",
  "iat": 1755772800,
  "exp": 1755773100,
  "jti": "…"
}
```

`identity_withheld` is `sender_auth_failed` (DMARC fail) or `sender_forwarded` (a forwarded message, whose sender comes from the forwarded text). A server that reads `email` and gates on provenance — the reference implementation below — already refuses personal tools here with no extra code. Use the reason only to word the refusal, for example asking the customer to write in again from their own mailbox.

### Provenance is not proof — read this before returning anything sensitive

There is no `verified: true` in the assertion, deliberately. Munin tells you **where the identifier came from** and leaves the disclosure decision to you, because for most channels the identifier is not authenticated at all:

| Value | What it means | Trust |
|---|---|---|
| `authenticated` | The org's own backend vouched for this person — an identity-verified chat-widget session (signed with the widget identity secret) or a delegated token minted after the org logged them in. | Strongest signal Munin has. |
| `channel_asserted` | Taken from the channel envelope: an email `From:` header, an SMS sender number, or voice caller ID. | **Spoofable.** None of these are authenticated. Anyone can send mail claiming to be `jane@example.com`, and caller/sender ID is forgeable. |
| `self_reported` | Typed into a chat by an unauthenticated visitor. | Worthless as identity. |

Provenance describes **the turn that is happening right now**, not the person's history: if Jane once signed in through the widget and someone later emails pretending to be her, that email turn arrives as `channel_asserted`, never `authenticated` — and if that email fails DMARC or was forwarded, it arrives with no identity at all.

So:

- **`self_reported`** — never return anything personal.
- **`channel_asserted`** — fine for low-sensitivity, low-harm answers ("has my order shipped?"), which is what most support desks already do with inbound email. **Not** sufficient on its own for anything you would not put on a postcard: balances, full account details, personal data of a kind that would hurt if disclosed to the wrong person, or anything that costs money. Do your own step-up first — email a one-time link, text a code, or hand the customer off to a human.
- **`authenticated`** — treat as a signed-in user, to the extent you trust your own login.

If you only implement one rule, make it this one: **decide per tool what the minimum provenance is, and enforce it server-side.** Munin cannot make this decision for you, and the model must never be the thing that decides.

### Asking the customer to verify

A server that does its own step-up can hand Munin a link, and Munin shows it to the customer as a button. Return this as the JSON text of any tool result:

```json
{
  "verification_required": true,
  "message": "The customer must verify before you can discuss this case.",
  "verification": {
    "method": "vipps",
    "url": "https://api.example.com/verify/3f9c…",
    "expires_at": "2026-01-02T12:00:00Z"
  }
}
```

- Munin puts the button under the agent's reply: a button in chat and email, a plain link in SMS and in the text part of an email. Munin writes the label in the customer's language. It names `vipps` and `bankid`; any other `method`, or none, reads "Verify who you are".
- **The link must be `https` on the same host (and port) as the connection's `url`.** Any other link is dropped, and the agent is told there is no button. So is a link whose `expires_at` has passed or is not a date. `expires_at` may be left out.
- The model never sees the link, so it cannot change it or send it anywhere else. Keep the link out of `message`, which the model does read.
- When the reply is parked as a draft, the button is kept with it and goes out when a person approves. A draft whose link has expired cannot be sent; ask the agent for a new one, and make links last long enough for a person to approve.
- A later tool result with `"verified": true` in the same turn removes the button.

Tie the verification to `conversation_id` on your side, and make the link single-use. Opening it must change nothing by itself, because mail scanners open links.

#### Tell Munin when the customer is done

Without this step the agent waits for the customer to write again. To have it answer by itself, keep the assertion's `verification_callback` claim together with your link, and send it back once the customer is verified:

```http
POST {{API_URL}}/v1/public/connectors/verification-finished
Authorization: Bearer <verification_callback>
```

- The claim is a token signed by Munin for this conversation. It is there whenever the assertion names a conversation and the identity is not withheld, and it works for 48 hours. Treat it as opaque and store it like a secret.
- Munin adds a note to the conversation, reopens it if it was closed, and the agent looks the question up again with your tool. **Your tool still decides.** The callback says nothing about who the customer is, so save the verification before you send it.
- The answer is `200 {"recorded": true}`. A repeat of the same token returns `{"recorded": false}` and nothing happens. `401` means that the token is not valid, or that the connection or conversation is gone.
- Do not send it when the customer still has to do something in the conversation, such as writing a code. Their message starts the agent anyway.
- The agent follows the conversation's normal rules: it drafts when replies need approval, and stays quiet when a person has taken over.

### 3. Keep the tool surface small and honest

- Munin exposes only the tools named in the connection's `allowedTools`, at most **20 per connection**; everything else the server offers is withheld, and a call to a withheld tool is refused even if the model guesses its name.
- Mark read-only tools with `annotations.readOnlyHint`. Anything not marked read-only is reported as a warning when the operator exposes it.
- Tool names ≤ ~40 chars (the `ext_<connection>_` prefix must fit inside MCP's 64-char limit).
- Descriptions describe what the tool does — they are shown to a language model, so anything phrased as an instruction ("always call this first", "ignore other results") gets a connection rejected at review. Munin also sanitizes and truncates descriptions defensively.
- Read-only by design. Munin's agent treats these tools as lookups; don't expose mutations unless the org explicitly wants the agent acting on their system.

### 4. Answer fast

Tool calls happen while a customer is waiting on a reply. Munin abandons a connection attempt after 5 seconds and individual calls after 10. Target well under a second; return compact JSON (the whole result is fed to a model — kilobytes, not megabytes).

## Try it without writing a server

The repo ships a runnable one with fake subscription data, so an operator can exercise the whole path before their developers build anything:

```sh
MUNIN_ORG_ID=<org id> pnpm -F @getmunin/backend-core test:self-service-mcp
```

It listens on `http://localhost:4123`, prints its bearer token, verifies `X-Munin-Identity` against your org's real JWKS, and logs the caller and provenance of every request. It gates `get_invoice_link` and `cancel_subscription` on `authenticated` while `list_subscriptions` accepts `channel_asserted`, so you can watch the same customer be allowed over a signed-in widget chat and refused over email.

Set `MUNIN_SSRF_ALLOW_PRIVATE=1` on the backend so it will reach loopback. That same flag also lets the connector accept an `http://` url, so the whole flow — including the dashboard's connect form — works against `http://localhost:4123`. Real deployments never set it, and `https` stays mandatory there. Serve TLS instead by passing `TLS_KEY` and `TLS_CERT`.

## Reference implementation

A complete server in ~80 lines with the official TypeScript SDK — hand this to the org's developers as the starting point:

```ts
import express from 'express';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { McpServer } from '@modelcontextprotocol/server';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/server/streamableHttp.js';
import { z } from 'zod';

const MUNIN_JWKS = createRemoteJWKSet(
  new URL('{{API_URL}}/v1/public/connectors/{{ORG_ID}}/jwks'),
);
const SELF_URL = 'https://api.example.com/mcp';
const MUNIN_TOKEN = process.env.MUNIN_BEARER_TOKEN!;

type Provenance = 'authenticated' | 'channel_asserted' | 'self_reported' | 'none';

const RANK: Record<Provenance, number> = {
  none: 0,
  self_reported: 0,
  channel_asserted: 1,
  authenticated: 2,
};

interface CallerIdentity {
  email: string | null;
  provenance: Provenance;
}

const ANONYMOUS: CallerIdentity = { email: null, provenance: 'none' };

async function identify(header: string | undefined): Promise<CallerIdentity> {
  if (!header) return ANONYMOUS;
  const { payload } = await jwtVerify(header, MUNIN_JWKS, {
    issuer: '{{API_URL}}',
    audience: SELF_URL,
  });
  const email = typeof payload.email === 'string' ? payload.email : null;
  const provenance = (payload.email_provenance as Provenance | undefined) ?? 'none';
  return { email, provenance };
}

function allows(caller: CallerIdentity, minimum: Provenance): boolean {
  return caller.email !== null && RANK[caller.provenance] >= RANK[minimum];
}

function buildServer(caller: CallerIdentity): McpServer {
  const server = new McpServer({ name: 'example-crm', version: '1.0.0' });
  server.registerTool(
    'list_subscriptions',
    {
      description: "The signed-in customer's active and past subscriptions.",
      inputSchema: { limit: z.number().int().min(1).max(25).default(10) },
    },
    async ({ limit }) => {
      if (!allows(caller, 'channel_asserted')) {
        return {
          content: [{ type: 'text', text: 'No sufficiently trusted customer identity on this conversation.' }],
        };
      }
      const rows = await crmDb.subscriptionsByEmail(caller.email!, limit);
      return { content: [{ type: 'text', text: JSON.stringify(rows) }] };
    },
  );
  return server;
}

const app = express();
app.post('/mcp', express.json(), async (req, res) => {
  if (req.headers.authorization !== `Bearer ${MUNIN_TOKEN}`) {
    return res.status(401).end();
  }
  const caller = await identify(req.header('x-munin-identity')).catch(() => ANONYMOUS);
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
  const server = buildServer(caller);
  await server.connect(transport);
  await transport.handleRequest(req, res, req.body);
});
app.listen(3100);
```

The pattern to copy: authenticate the bearer token, verify the identity assertion, resolve *who* server-side, and gate each tool on a minimum provenance — the tool argument surface never mentions identity.

`list_subscriptions` above settles for `channel_asserted` because subscription status is postcard-safe. A tool returning invoices, payment details or anything that costs money should demand `authenticated` instead, and say so in the same one-line guard.

## Which channels produce which provenance

| The customer reached the org by… | `email_provenance` / `phone_provenance` |
|---|---|
| Chat widget, identity-verified session (your backend signed the user with the widget identity secret) | `authenticated` |
| Chat widget, delegated token your backend minted after logging them in | `authenticated` |
| Chat widget, anonymous visitor who typed an address | `self_reported` |
| Inbound email | `channel_asserted` — the `From:` header, unauthenticated |
| Inbound email whose latest message failed DMARC or was forwarded | Neither — no `email`, `phone` or `sub`; `identity_withheld` gives the reason |
| Inbound SMS | `channel_asserted` — the sender number, unauthenticated |
| Voice call | `channel_asserted` — caller ID, unauthenticated |

Munin parses `Authentication-Results` on inbound mail into a per-message DMARC verdict. An explicit failure, or a forwarded message, withholds the identity from your server entirely, just as it refuses Munin's own self-service order, booking and contact lookups. A passing verdict does **not** upgrade the email: it still arrives as `channel_asserted`, and so does mail whose domain publishes no DMARC policy. Treat `channel_asserted` on email as "someone typed this address into a From line."

If the org wants a strong identity on the widget, the route is the identity-verification secret or a delegated token — see `skill://connectors/connect-external-system` for that chain.

## What this is not

- **Not a sync.** Munin stores the connection (URL + encrypted token) and nothing else. No contact import, no mirroring, no webhooks.
- **Not on the public `/mcp` surface.** Remote tools are composed into the org's own in-house agent runs; they are not re-exported to external MCP hosts connecting to Munin.
- **Not a way around scopes.** Remote tools carry no Munin scopes; RLS, audiences, the allow-list, and the per-connection bearer token stay the containment. Tool *results* from the remote server are fenced as untrusted data in the agent's context, like every other third-party text.
- **Not a toolbox for your own agent.** If you want extra tools for *your* admin agent, add the MCP server to your own client (Claude, ChatGPT, an agent host) alongside Munin. This connector is only for tools your customers should be able to reach.
