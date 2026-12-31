# @getmunin/docs-pages

## 5.68.0

### Patch Changes

- Updated dependencies [886720b]
  - @getmunin/backend-core@5.68.0
  - @getmunin/types@5.68.0

## 5.67.0

### Patch Changes

- Updated dependencies [b866554]
  - @getmunin/backend-core@5.67.0
  - @getmunin/types@5.67.0

## 5.66.0

### Patch Changes

- Updated dependencies [83bda9c]
- Updated dependencies [f4ceaa9]
- Updated dependencies [992ff6c]
- Updated dependencies [d6c9131]
- Updated dependencies [24a61ca]
- Updated dependencies [cc1bb10]
- Updated dependencies [6efbc5e]
- Updated dependencies [6e79684]
  - @getmunin/types@5.66.0
  - @getmunin/backend-core@5.66.0

## 5.65.0

### Patch Changes

- 1852da4: The signed `X-Munin-Identity` assertion sent to custom MCP servers now says which conversation a call belongs to and who wrote the latest message. `conversation_id` and `channel` are set on every call made from a conversation. `sender_auth` (`pass` or `unknown`) and `sender_email` describe the customer's latest turn on channels that record a sender check.

  A server that verifies customers itself can tie that verification to the conversation, and notice when someone else replies in an email thread: `email` still names the customer the thread belongs to, while `sender_email` names who actually wrote. When the identity is withheld, the conversation is still named but both sender claims are left out. Existing claims are unchanged.

- ba1d85a: A custom MCP server can now ask the customer to verify who they are. When a tool result says `verification_required` and carries a link, Munin shows it as a button under the agent's reply in the chat widget and in email, and as a plain link in SMS and in the text part of an email. The label is written in the customer's language.

  The link is only used when it is `https` on the same host as the connection, and it is kept out of what the model reads. A reply that waits for approval keeps its button. The inbox shows that the draft has one, and a draft whose link has expired can no longer be sent.

- 1e1c9e1: A custom MCP server can tell Munin that the customer has finished verifying, and the agent answers the original question without waiting for a new message. The identity assertion carries a `verification_callback` token for the conversation, valid for 48 hours. The server sends it to `POST /v1/public/connectors/verification-finished` once the customer is verified.

  Munin adds a note to the conversation, reopens it if it was closed, and lets the agent look the question up again. The server's tool still decides whether the customer is verified. A repeated callback does nothing. Drafts, handover and conversations a person has taken over work as before. New event: `conversation.verification_finished`.

- Updated dependencies [1852da4]
- Updated dependencies [2c9317e]
- Updated dependencies [ba1d85a]
- Updated dependencies [1e1c9e1]
  - @getmunin/backend-core@5.65.0
  - @getmunin/types@5.65.0

## 5.64.0

### Patch Changes

- Updated dependencies [de1f6a6]
- Updated dependencies [44ad268]
  - @getmunin/backend-core@5.64.0
  - @getmunin/types@5.64.0

## 5.63.0

### Patch Changes

- Updated dependencies [3577e3f]
- Updated dependencies [f3cec3e]
- Updated dependencies [db37327]
- Updated dependencies [4d4105d]
- Updated dependencies [abfd6de]
- Updated dependencies [a976e66]
- Updated dependencies [a5724ff]
- Updated dependencies [c47ee86]
  - @getmunin/backend-core@5.63.0
  - @getmunin/types@5.63.0

## 5.62.0

### Patch Changes

- Updated dependencies [3d6459c]
- Updated dependencies [3d6459c]
  - @getmunin/backend-core@5.62.0
  - @getmunin/types@5.62.0

## 5.61.1

### Patch Changes

- Updated dependencies [c39f142]
- Updated dependencies [1049a05]
  - @getmunin/backend-core@5.61.1
  - @getmunin/types@5.61.1

## 5.61.0

### Patch Changes

- @getmunin/backend-core@5.61.0
  - @getmunin/types@5.61.0

## 5.60.0

### Minor Changes

- 5baa145: Bring the developer portal onto the Threll 2.0 design.

  - **Tokens:** every colour, radius and font in `docs.css` now comes from the shared tokens. The hard-coded dark palette and status colours are gone, so dark mode matches the dashboard.
  - **Type:** headings are Geist semibold with no italic accents, and text follows the 13 / 14.5 / 16 scale. No more 9–11px uppercase mono labels. Mono is kept for identifiers, paths and figures.
  - **Navigation:**
    - A 62px top bar carries the logo, search and the "Get a key" button.
    - The sections are pill tabs, and on narrow screens the active one scrolls into view.
  - **Surfaces:**
    - Cards are grey sunken planes with no borders, and code blocks are rounded.
    - Badges, scopes and HTTP methods are pills coloured from the success, warning and alert ramps.
    - Sidebar selection is a grey fill instead of a blue left border.
  - **Blue:** kept to links, focus rings and the targeted endpoint or tool.

### Patch Changes

- @getmunin/backend-core@5.60.0
  - @getmunin/types@5.60.0

## 5.59.0

### Minor Changes

- 4d5de58: Bring the chat widget onto the Threll 2.0 design the dashboard uses.

  **Embedded widgets change appearance without any change to the embed code.** The panel is now white with grey surfaces instead of warm paper, set in Geist instead of Instrument Serif, and rounded by default. Add `data-munin-corners="square"` to the script tag to keep the square shape.

  What changed for visitors:

  - Corners are rounded by default: a circular launcher, pill buttons, a 22px panel and 18px message bubbles. `data-munin-corners="square"` still removes every radius, the bubbles included.
  - Message bubbles have no outline. The visitor's own messages are ink with white text, AI replies sit on a neutral cool tint and a human teammate's replies on green.
  - Labels are sentence-case sans at 13px. The uppercase mono labels are gone, and no text is smaller than 13px apart from the unread count on the launcher. Messages are 14.5px, titles 16px.
  - The greeting is one heading in a single weight and color. The part after the first sentence is no longer italic and muted by default; set `--munin-greeting-emphasis: italic` on `[data-munin-widget]` to bring the italic back.
  - `data-munin-theme-color` now colors the send button, focus rings, the unread badge and the nudge. The email-save button and the start-conversation card are ink, like the dashboard's primary buttons.
  - Cards, the email prompt, product cards and the empty state are grey fills without borders. Input fields keep a border that meets 3:1 contrast.
  - Every button, link and field shows a solid 2px focus ring, and icon buttons grow to 44px on touch screens.
  - The message list is announced to screen readers as new messages arrive, and the connection banner and typing indicator are exposed as status messages.
  - The "Save" and "Saved" labels on the email prompt lose their arrow and dot in all 21 languages.
  - Arrows are drawn as icons instead of text characters, so they look the same on every platform, and past-conversation rows carry a chevron so they read as tappable on touch screens.
  - Switching between the welcome and chat screens, and each newly arrived message, fades in over 240ms. This is off under `prefers-reduced-motion`.
  - In dark mode a hairline separates the header from the panel body, which share a color there.
  - The "Powered by Munin" credit moves from above the greeting to a footer on the welcome screen, matching the chat screen. `data-munin-eyebrow` still puts a label above the greeting, and nothing shows there when it is unset.
  - The welcome screen says how fast replies come once, in the start-conversation card. The separate "Replies right away" status line above it is removed.
  - A conversation stays at the newest message while images load. Attachment thumbnails reserve their size up front, and the list only stops following the bottom once the visitor scrolls up.
  - Product photos sit inside the grey card instead of on a white tile, and are dimmed slightly in dark mode.
  - When a teammate has taken over, the chat header shows their name on one line; the reply-time note appears next to it only when it fits.
  - The call screen shows the initials of whoever is on the call, and the line explaining that voice runs in the browser is shown only while the call connects.
  - A theme color close to the panel color (a pale yellow on white, a navy on the dark panel) gets a contrasting ring on the send buttons, and a theme color close to the default launcher swaps the unread badge to white, so both stay visible at 3:1.

  Keyboard and screen-reader support:

  - Opening the panel moves focus into it, and closing it hands focus back to the launcher. Escape closes the image viewer, then the call screen, then the panel, and dismisses the nudge.
  - On phones, where the panel covers the page, Tab stays inside it. The image viewer is a dialog that takes focus and returns it to the thumbnail.
  - The launcher announces the unread count, the email field has a name and is tied to its error message, typing and call status are announced, and call controls are named by their visible text.
  - The conversation status tag ("Open", "Closed", "Snoozed") is translated in all 21 languages, and the widget carries a `lang` attribute for its language.
  - In a window shorter than 480px the panel docks to the full window height instead of shrinking, so the message list stays usable at 200% zoom.
  - The header close icon is drawn at full strength, the attachment remove button is 24px, and the focus ring is measured against the grey surfaces it can sit on.

  `data-munin-fonts="bundled"` now ships Geist and JetBrains Mono (about 60 KB, as before); JetBrains Mono is used only for figures and code. The bundled Geist subset covers Latin and Western European characters, so letters outside it, such as Polish ł or Czech ř, fall back to the system sans. `data-munin-fonts="inherit"` is unaffected.

  The `setup-chat-widget` skill and the chat widget guide describe the new defaults.

### Patch Changes

- Updated dependencies [4d5de58]
  - @getmunin/backend-core@5.59.0
  - @getmunin/types@5.59.0

## 5.58.0

### Patch Changes

- Updated dependencies [bdcee7f]
- Updated dependencies [84d088b]
- Updated dependencies [3d24455]
- Updated dependencies [7ec58cd]
- Updated dependencies [20214ac]
  - @getmunin/backend-core@5.58.0
  - @getmunin/types@5.58.0

## 5.57.0

### Patch Changes

- Updated dependencies [14f8c49]
- Updated dependencies [c8630e2]
  - @getmunin/backend-core@5.57.0
  - @getmunin/types@5.57.0

## 5.56.1

### Patch Changes

- Updated dependencies [f13b9d1]
  - @getmunin/backend-core@5.56.1
  - @getmunin/types@5.56.1

## 5.56.0

### Patch Changes

- e954c5e: Bump dependencies to their latest minor and patch releases, including better-auth 1.7.28, NestJS 12.6, React 19.3, nodemailer 10.6 and mailparser 3.15. No major versions change. `@nestjs/common` is held at exactly 12.6.0 because 12.6.1 types `applyDecorators` with a return value that TypeScript rejects as a method or class decorator. Norwegian mobile numbers now display as `+47 999 99 999` instead of in pairs, following libphonenumber's updated metadata.
- Updated dependencies [e954c5e]
- Updated dependencies [5361aab]
- Updated dependencies [343ad7d]
- Updated dependencies [3cab42c]
- Updated dependencies [cc41f5f]
  - @getmunin/backend-core@5.56.0
  - @getmunin/types@5.56.0

## 5.55.0

### Patch Changes

- Updated dependencies [be3ae49]
  - @getmunin/backend-core@5.55.0
  - @getmunin/types@5.55.0

## 5.54.2

### Patch Changes

- 6e830c5: Build and test against Next.js 16.4.5, which patches the 2026-11-03 Next.js security advisories (image optimizer SVG bypass, Edge HttpOnly cookie exposure, `use cache` leaks).
- @getmunin/backend-core@5.54.2
  - @getmunin/types@5.54.2

## 5.54.1

### Patch Changes

- Updated dependencies [eb2c801]
- Updated dependencies [3231fb6]
  - @getmunin/backend-core@5.54.1
  - @getmunin/types@5.54.1

## 5.54.0

### Patch Changes

- Updated dependencies [3f1fad2]
- Updated dependencies [07e6d79]
  - @getmunin/backend-core@5.54.0
  - @getmunin/types@5.54.0

## 5.53.0

### Patch Changes

- Updated dependencies [5b5c344]
- Updated dependencies [a473a7d]
- Updated dependencies [cf2d407]
- Updated dependencies [99eb7fd]
- Updated dependencies [1f25916]
- Updated dependencies [b6067b8]
- Updated dependencies [5dbb12a]
- Updated dependencies [ae0ae20]
  - @getmunin/backend-core@5.53.0
  - @getmunin/types@5.53.0

## 5.52.1

### Patch Changes

- Updated dependencies [b05fa82]
  - @getmunin/backend-core@5.52.1
  - @getmunin/types@5.52.1

## 5.52.0

### Patch Changes

- Updated dependencies [bfedd0b]
- Updated dependencies [51a0423]
- Updated dependencies [f049b3c]
  - @getmunin/backend-core@5.52.0
  - @getmunin/types@5.52.0

## 5.51.0

### Patch Changes

- Updated dependencies [965df22]
  - @getmunin/backend-core@5.51.0
  - @getmunin/types@5.51.0

## 5.50.0

### Patch Changes

- Updated dependencies [7e18952]
  - @getmunin/backend-core@5.50.0
  - @getmunin/types@5.50.0

## 5.49.0

### Patch Changes

- Updated dependencies [188f43b]
- Updated dependencies [f854002]
- Updated dependencies [1ea7795]
- Updated dependencies [ffdfdf2]
- Updated dependencies [e9e172b]
- Updated dependencies [0510ace]
- Updated dependencies [131c31e]
- Updated dependencies [0dad486]
- Updated dependencies [17ee11f]
- Updated dependencies [ea4a2c8]
- Updated dependencies [7fcea45]
- Updated dependencies [109a97f]
- Updated dependencies [9bb0e17]
- Updated dependencies [07b8cec]
- Updated dependencies [d67a2db]
- Updated dependencies [7b6a351]
- Updated dependencies [8d5a43c]
- Updated dependencies [2e84199]
- Updated dependencies [008a9a3]
- Updated dependencies [69e88f8]
- Updated dependencies [c07c18a]
- Updated dependencies [9b266c6]
- Updated dependencies [7714bc9]
- Updated dependencies [6a2de58]
- Updated dependencies [3af36fe]
- Updated dependencies [2309f29]
- Updated dependencies [819a5c7]
- Updated dependencies [188f43b]
- Updated dependencies [853391a]
- Updated dependencies [853391a]
- Updated dependencies [853391a]
- Updated dependencies [853391a]
- Updated dependencies [18b266f]
- Updated dependencies [b775772]
- Updated dependencies [dddac05]
- Updated dependencies [82430d1]
- Updated dependencies [e32a230]
- Updated dependencies [910e921]
- Updated dependencies [8f3e2b5]
- Updated dependencies [bccea5a]
- Updated dependencies [ca5f1c7]
- Updated dependencies [1abd29e]
- Updated dependencies [4152b48]
- Updated dependencies [5331110]
- Updated dependencies [82d0987]
- Updated dependencies [f8732c6]
- Updated dependencies [e8a1b2f]
- Updated dependencies [91d8afb]
  - @getmunin/backend-core@5.49.0
  - @getmunin/types@5.49.0

## 5.48.4

### Patch Changes

- 768fb05: The Connect Claude and Connect ChatGPT guides now describe OAuth sign-in instead of pasting an `mn_admin_` API key. Neither client can send a static bearer token to a remote MCP server: Claude's custom connector dialog offers OAuth client settings (request headers are a limited beta), and ChatGPT offers OAuth or no authentication. Following the old steps produced a connector that could never authenticate. Both guides now walk through adding the server, signing in to Munin and approving the consent screen, which organization the connection binds to, and revoking access under Settings → Agents. The ChatGPT guide also follows OpenAI's current flow (Plugins → Add custom MCP server), since the separate Developer Mode toggle has been removed.
- Updated dependencies [0e9445b]
  - @getmunin/backend-core@5.48.4
  - @getmunin/types@5.48.4

## 5.48.3

### Patch Changes

- Updated dependencies [2143742]
  - @getmunin/backend-core@5.48.3
  - @getmunin/types@5.48.3

## 5.48.2

### Patch Changes

- Updated dependencies [d2cc203]
- Updated dependencies [b7c5291]
  - @getmunin/backend-core@5.48.2
  - @getmunin/types@5.48.2

## 5.48.1

### Patch Changes

- Updated dependencies [a27703a]
  - @getmunin/backend-core@5.48.1
  - @getmunin/types@5.48.1

## 5.48.0

### Patch Changes

- bb78813: Custom MCP servers no longer receive a customer's identity when the email that prompted the reply may be forged. If the latest customer message on an email conversation failed its DMARC check or was forwarded, the signed `X-Munin-Identity` assertion now leaves out `sub`, `email`, `phone`, `name` and their provenance, and carries an `identity_withheld` claim (`sender_auth_failed` or `sender_forwarded`) instead. A spoofed `From:` address could previously reach the org's own server as `channel_asserted` and let a personal tool act as that customer; servers that gate on `email` and its provenance, as the reference implementation does, now refuse with no change on their side. This matches the refusal Munin's own order, booking and contact self-service tools already apply. The custom MCP connector skill and the "Connect your own system" guide describe the withheld assertion.
- Updated dependencies [85153b7]
- Updated dependencies [e676699]
- Updated dependencies [bb78813]
- Updated dependencies [f9f30fc]
- Updated dependencies [cdb062c]
- Updated dependencies [3576592]
- Updated dependencies [9e2c63e]
  - @getmunin/backend-core@5.48.0
  - @getmunin/types@5.48.0

## 5.47.0

### Patch Changes

- 2e47422: fix(widget): keep a signed-in visitor's chats away from the next person on the same browser, and refuse widget keys on `/mcp`

  A widget session that a signed-in user has used now belongs to that user everywhere, not only on attachment uploads and `PATCH /v1/widget/visitor`. An anonymous caller, or one verified as a different `externalId`, gets an empty `GET /v1/widget/messages`, does not see the session in `GET /v1/widget/conversations`, receives none of its realtime events or typing indicators, and gets `403 conversation_identity_mismatch` from `POST /v1/widget/messages` and `POST /v1/widget/conversations`. Previously the reads and the realtime socket only checked ownership for verified callers, so after a sign-out on a shared browser the next anonymous visitor reused the stored session id and saw the previous user's conversation. All paths now share one ownership check.

  Anonymous widget traffic can no longer attach itself to a signed-in contact: an anonymous visitor who types an email a signed-in contact already uses gets a contact of its own, and an `externalId` placed in `visitor.metadata` is dropped instead of being stored as an identity claim. A new anonymous visitor whose email another end user already holds no longer fails with a 500; the email is left off their record, as it already was for returning visitors.

  The chat widget records which user its stored session belongs to. A page that loads without `data-external-id` after a signed-in user, or an `identify` call with a different `externalId`, starts a fresh session with no history. `window.mn.widget.logout()` does the same on demand for sign-outs that don't reload the page. If the server reports that a session belongs to someone else, the widget moves to a new session and resends.

  `mn_widget_*` keys are refused on `/mcp` with `403 mcp_widget_key_rejected`, before the per-org burst limiter and daily quota run. No MCP tool accepts the widget's only scope, so the key had no use there, but every call it made counted against the organization's MCP limits and let anyone holding a site's public key throttle its admin clients.

- Updated dependencies [a481097]
- Updated dependencies [47c7301]
- Updated dependencies [e29ed5c]
- Updated dependencies [76f98ce]
- Updated dependencies [773fa18]
- Updated dependencies [47c7301]
- Updated dependencies [9e80684]
- Updated dependencies [9e80684]
- Updated dependencies [9e80684]
- Updated dependencies [76f98ce]
- Updated dependencies [fcc6699]
- Updated dependencies [47c7301]
- Updated dependencies [a481097]
- Updated dependencies [36a0190]
- Updated dependencies [fdc79d3]
- Updated dependencies [2e47422]
  - @getmunin/backend-core@5.47.0
  - @getmunin/types@5.47.0

## 5.46.0

### Patch Changes

- Updated dependencies [3a9d690]
- Updated dependencies [51ea7c0]
- Updated dependencies [db1ef83]
  - @getmunin/backend-core@5.46.0
  - @getmunin/types@5.46.0

## 5.45.0

### Patch Changes

- Updated dependencies [c450995]
- Updated dependencies [99eb704]
- Updated dependencies [c40a8e7]
- Updated dependencies [c533e86]
- Updated dependencies [65f3da3]
- Updated dependencies [5260afc]
- Updated dependencies [75fff57]
- Updated dependencies [4c1c679]
- Updated dependencies [2f8ba18]
  - @getmunin/backend-core@5.45.0
  - @getmunin/types@5.45.0

## 5.44.0

### Patch Changes

- Updated dependencies [80f946a]
- Updated dependencies [80f946a]
- Updated dependencies [80f946a]
  - @getmunin/backend-core@5.44.0
  - @getmunin/types@5.44.0

## 5.43.0

### Patch Changes

- Updated dependencies [327cfcd]
- Updated dependencies [f336f40]
  - @getmunin/backend-core@5.43.0
  - @getmunin/types@5.43.0

## 5.42.0

### Patch Changes

- 2d52fe3: Let a page start a voice call in the chat widget directly. Any element with `data-munin-call` opens the panel and starts the call when clicked, and `window.mn.widget.call()` does the same from script. `call()` resolves to `{ started: true }`, or to `{ started: false, reason }` so the page can fall back to a phone number when no voice channel is linked or the visitor denies the microphone. `window.mn.widget.endCall()` hangs up. The call joins the visitor's current conversation, or starts one if there is none. Two quick triggers no longer race into two calls, and this also applies to the in-panel call button.
- Updated dependencies [d75847f]
- Updated dependencies [2647f25]
- Updated dependencies [f22be10]
- Updated dependencies [2d52fe3]
  - @getmunin/backend-core@5.42.0
  - @getmunin/types@5.42.0

## 5.41.0

### Patch Changes

- bd86dd9: Chat widget nudge: lifted pieces, and a compact form on phones.

  - The nudge drops the eyebrow (org name · now). The dismiss button is now a round 32px chip floating above the message, and the message bubble and input field each carry a soft shadow, so the three pieces read as lifted off the page. The field uses the lighter rule border instead of the ink one.
  - On phone-sized screens (600px wide or less, where the panel goes full-screen) the nudge shows only the message and the dismiss button; tapping the message opens the full-screen chat with the composer focused. The inline input was the piece that fought the on-screen keyboard over a fixed-position element, and it saved no steps on a phone since sending opens the full-screen panel anyway.
  - On phones the nudge also steps aside once the visitor scrolls more than 60% of a screen away from where it appeared. That is not a dismissal: it is not snoozed and returns on the next page load.
  - `skill://conv/setup-chat-widget` and the chat-widget docs guide describe the mobile behavior.

- Updated dependencies [32f3356]
- Updated dependencies [32f3356]
- Updated dependencies [186b3c6]
- Updated dependencies [a58e120]
- Updated dependencies [bd86dd9]
  - @getmunin/backend-core@5.41.0
  - @getmunin/types@5.41.0

## 5.40.0

### Minor Changes

- c333e4c: Chat widget: an opt-in nudge above the closed launcher, plus launcher refinements.

  - `data-munin-nudge` shows a short teaser after a delay: an eyebrow (org name · now), a message bubble, a dismiss button and an inline input. Leave the value empty for a localized default (all 21 bundled languages). Sending from the input opens the panel straight into a new conversation with that message as the first turn. The launcher badge reads `1` while it shows; real unread messages take precedence.
  - It never appears once the panel has been opened or the current session already has messages, and a dismissal or open snoozes it for 7 days per channel (stored in `localStorage`).
  - `data-munin-nudge-delay` sets the delay in seconds (default 8, 0–3600). The bubble defaults to a light tint of the theme color; `data-munin-nudge-color` sets it explicitly, with the text flipping between ink and paper for contrast.
  - The launcher now follows `data-munin-corners`: square (the default) gives a square launcher, rounded keeps the circle. On the square launcher the unread badge sits centered on the corner; the badge is slightly larger and no longer has a border.
  - Opening the widget when the visitor has no past or current conversation goes straight to a new chat instead of the welcome screen.
  - `skill://conv/setup-chat-widget` and the chat-widget docs guide document the new attributes and `data-munin-corners`.

### Patch Changes

- Updated dependencies [c333e4c]
  - @getmunin/backend-core@5.40.0
  - @getmunin/types@5.40.0

## 5.39.2

### Patch Changes

- Updated dependencies [481a40e]
  - @getmunin/backend-core@5.39.2
  - @getmunin/types@5.39.2

## 5.39.1

### Patch Changes

- @getmunin/backend-core@5.39.1
  - @getmunin/types@5.39.1

## 5.39.0

### Patch Changes

- Updated dependencies [f5b61a1]
  - @getmunin/backend-core@5.39.0
  - @getmunin/types@5.39.0

## 5.38.1

### Patch Changes

- @getmunin/backend-core@5.38.1
  - @getmunin/types@5.38.1

## 5.38.0

### Patch Changes

- Updated dependencies [55e57fe]
- Updated dependencies [8ea998d]
- Updated dependencies [aa2917d]
  - @getmunin/backend-core@5.38.0
  - @getmunin/types@5.38.0

## 5.37.0

### Patch Changes

- 0ea66cf: Keep the unread badge distinct from a custom launcher, and give mid-tone theme colours white text on filled buttons.

  The launcher's unread badge was always filled with the theme colour. A site that set
  `data-munin-launcher-color` to the same colour as its theme got a badge the same colour as the
  bubble under it, separated only by the ring, so it stopped reading as a notification. With a custom
  launcher the badge now takes the launcher's colours inverted — the icon colour as fill, the launcher
  colour as the count, floored to 4.5:1 when an explicit icon colour sits too close. Over the default
  ink launcher it stays on the theme colour. The ring around it is 1px instead of 2px.

  Filled theme surfaces — the email-save button and the badge over the default launcher — now paint
  `--munin-theme-fill`: the theme colour darkened by at most 12% when that is enough for paper text to
  reach AA. A mid-tone such as `#4577F6` passed AA only with ink text (4.60:1), which read as muddy on
  a primary button; it now fills `#3F6CE0` with paper text. Light brand colours (yellow, emerald,
  coral, amber) are out of that reach and keep their exact colour with ink text. Outlines, focus rings
  and the send arrow keep the configured colour unchanged.

  The welcome CTA arrow now uses `--munin-theme-edge` rather than the raw theme colour, so a pale theme
  still gets an arrow at 3:1 against the panel.

  The chat-widget guide and the `setup-chat-widget` skill describe both colours accordingly, and no
  longer claim the theme colour paints links and visitor bubbles, which it hasn't since the WCAG
  palette pass.

- Updated dependencies [b6bbdd7]
- Updated dependencies [f01b611]
- Updated dependencies [09d81c8]
- Updated dependencies [2b2d59a]
- Updated dependencies [11d73ca]
- Updated dependencies [692bdbe]
- Updated dependencies [1e6b073]
- Updated dependencies [4b1378b]
- Updated dependencies [8c3ceb9]
- Updated dependencies [f4f514e]
- Updated dependencies [88301e6]
- Updated dependencies [126b291]
- Updated dependencies [afaf944]
- Updated dependencies [4c333bc]
- Updated dependencies [6fbbe6f]
- Updated dependencies [dd19a4a]
- Updated dependencies [b9ed9d5]
- Updated dependencies [9fb0ec4]
- Updated dependencies [8b218f0]
- Updated dependencies [8781428]
- Updated dependencies [022b4ed]
- Updated dependencies [df70b38]
- Updated dependencies [1421181]
- Updated dependencies [0ea66cf]
  - @getmunin/backend-core@5.37.0
  - @getmunin/types@5.37.0

## 5.36.0

### Patch Changes

- Updated dependencies [cc68c99]
- Updated dependencies [72209ca]
- Updated dependencies [26413c0]
- Updated dependencies [8ebf90e]
  - @getmunin/backend-core@5.36.0
  - @getmunin/types@5.36.0

## 5.35.0

### Patch Changes

- Updated dependencies [c351bfa]
- Updated dependencies [c351bfa]
  - @getmunin/backend-core@5.35.0
  - @getmunin/types@5.35.0

## 5.34.0

### Patch Changes

- Updated dependencies [b3103d8]
- Updated dependencies [f94f4e2]
  - @getmunin/backend-core@5.34.0
  - @getmunin/types@5.34.0

## 5.33.0

### Patch Changes

- Updated dependencies [bb4fa0d]
- Updated dependencies [3c570fe]
- Updated dependencies [96529f3]
  - @getmunin/backend-core@5.33.0
  - @getmunin/types@5.33.0

## 5.32.0

### Patch Changes

- Updated dependencies [2b7d025]
- Updated dependencies [2e3c303]
  - @getmunin/backend-core@5.32.0
  - @getmunin/types@5.32.0

## 5.31.0

### Patch Changes

- Updated dependencies [4bab452]
- Updated dependencies [dc54f0a]
  - @getmunin/backend-core@5.31.0
  - @getmunin/types@5.31.0

## 5.30.1

### Patch Changes

- Updated dependencies [2633f68]
- Updated dependencies [2633f68]
  - @getmunin/backend-core@5.30.1
  - @getmunin/types@5.30.1

## 5.30.0

### Patch Changes

- Updated dependencies [fa3e72e]
- Updated dependencies [d6fa084]
  - @getmunin/backend-core@5.30.0
  - @getmunin/types@5.30.0

## 5.29.0

### Patch Changes

- @getmunin/backend-core@5.29.0
  - @getmunin/types@5.29.0

## 5.28.0

### Patch Changes

- Updated dependencies [a3881ba]
- Updated dependencies [88588e0]
- Updated dependencies [bfc4369]
- Updated dependencies [efc2d61]
- Updated dependencies [cb89e7f]
- Updated dependencies [d948367]
- Updated dependencies [68828d0]
- Updated dependencies [c7c43da]
- Updated dependencies [9d68e6d]
- Updated dependencies [cb89e7f]
- Updated dependencies [bfc4369]
- Updated dependencies [b313935]
- Updated dependencies [bfc4369]
- Updated dependencies [011af1a]
- Updated dependencies [3c732fe]
- Updated dependencies [5104064]
- Updated dependencies [9ef22f0]
  - @getmunin/backend-core@5.28.0
  - @getmunin/types@5.28.0

## 5.27.0

### Patch Changes

- Updated dependencies [5c38fab]
- Updated dependencies [dad4ff1]
- Updated dependencies [551dce9]
  - @getmunin/backend-core@5.27.0
  - @getmunin/types@5.27.0

## 5.26.0

### Patch Changes

- 7572eb4: Stop shipping test files in published tarballs.

  Every package listed `src` and/or `dist` in `files` with no `.npmignore`, so each
  tarball carried the full test suite: `@getmunin/agent-runtime` published 226 files
  of which 100 were `*.test.ts`, `*.test.js`, their declaration files and source maps.
  Test fixtures are the one place a repository accumulates captured real-world
  data — addresses, names, message bodies — and a published tarball is immutable,
  so anything that reaches one cannot later be edited or rewritten out.

  `files` now carries `!**/*.test.*` (plus `!src/test/**` for `@getmunin/dashboard-pages`,
  whose render and fixture helpers live there). No published entry point referenced
  either: `@getmunin/dashboard-pages` exposes only `.`, `./server`, `./setup-gate`
  and `./messages/*.json`, and nothing in this repo or munin-cloud imports a test
  file across a package boundary. `@getmunin/agent-runtime` drops to 126 files,
  `@getmunin/backend-core` and `@getmunin/dashboard-pages` to zero test files each.

- Updated dependencies [9bdf853]
- Updated dependencies [7572eb4]
- Updated dependencies [ed50fb4]
- Updated dependencies [8322ecb]
- Updated dependencies [e98febb]
- Updated dependencies [8c49080]
- Updated dependencies [f42363f]
- Updated dependencies [570e387]
- Updated dependencies [ff02e59]
  - @getmunin/backend-core@5.26.0
  - @getmunin/types@5.26.0

## 5.25.1

### Patch Changes

- @getmunin/backend-core@5.25.1
  - @getmunin/types@5.25.1

## 5.25.0

### Patch Changes

- Updated dependencies [2b00a18]
- Updated dependencies [c88c894]
- Updated dependencies [95a5426]
- Updated dependencies [2392431]
- Updated dependencies [2bf9032]
- Updated dependencies [0ab35ca]
- Updated dependencies [7127c88]
- Updated dependencies [0dbd9a6]
  - @getmunin/backend-core@5.25.0
  - @getmunin/types@5.25.0

## 5.24.1

### Patch Changes

- Updated dependencies [7db0272]
- Updated dependencies [2125993]
  - @getmunin/backend-core@5.24.1
  - @getmunin/types@5.24.1

## 5.24.0

### Patch Changes

- Updated dependencies [9f28c8a]
- Updated dependencies [9f28c8a]
- Updated dependencies [c7997e2]
- Updated dependencies [5187e80]
- Updated dependencies [19da6d9]
- Updated dependencies [eed5055]
- Updated dependencies [0075b67]
- Updated dependencies [a2b6100]
- Updated dependencies [91179f9]
  - @getmunin/backend-core@5.24.0
  - @getmunin/types@5.24.0

## 5.23.3

### Patch Changes

- Updated dependencies [96d2ca2]
- Updated dependencies [6640bb1]
- Updated dependencies [9419210]
- Updated dependencies [c73c424]
  - @getmunin/backend-core@5.23.3
  - @getmunin/types@5.23.3

## 5.23.2

### Patch Changes

- Updated dependencies [f24b8a4]
  - @getmunin/backend-core@5.23.2
  - @getmunin/types@5.23.2

## 5.23.1

### Patch Changes

- Updated dependencies [7def0de]
  - @getmunin/backend-core@5.23.1
  - @getmunin/types@5.23.1

## 5.23.0

### Patch Changes

- Updated dependencies [c1ca0d2]
- Updated dependencies [c1ca0d2]
- Updated dependencies [c1ca0d2]
- Updated dependencies [c8d437d]
  - @getmunin/backend-core@5.23.0
  - @getmunin/types@5.23.0

## 5.22.0

### Patch Changes

- @getmunin/backend-core@5.22.0
  - @getmunin/types@5.22.0

## 5.21.0

### Patch Changes

- Updated dependencies [b787e96]
- Updated dependencies [b787e96]
- Updated dependencies [25857bf]
- Updated dependencies [727e2a3]
- Updated dependencies [68a769c]
- Updated dependencies [0817af4]
- Updated dependencies [b787e96]
- Updated dependencies [8ddf18f]
- Updated dependencies [9b48cf5]
  - @getmunin/types@5.21.0
  - @getmunin/backend-core@5.21.0

## 5.20.0

### Patch Changes

- Updated dependencies [0f80a64]
  - @getmunin/backend-core@5.20.0
  - @getmunin/types@5.20.0

## 5.19.0

### Patch Changes

- Updated dependencies [f46a162]
  - @getmunin/backend-core@5.19.0
  - @getmunin/types@5.19.0

## 5.18.0

### Patch Changes

- 56a3349: Bring the palette up to WCAG 2.2 AA

  Five token pairs failed AA where they actually meet in components. Measured against every
  surface each token lands on, not just the one it was tuned against.

  **Mute text.** `--munin-fg-3` (`#7E8590`) reached 3.56:1 on paper, 3.21 on paper-deep and
  2.93 on bone — below even the 3:1 large-text floor — across 250 uses of `text-ink-mute`, 116
  of them at `text-xs` or smaller, plus every `Label` and every `Input` placeholder. Now
  `#5E646C` (4.71 on bone, its binding surface). Light and dark needed opposite moves: the
  light value lands at 3.24:1 on ink, so dark gets its own `--munin-fg-3: #868D97`, which also
  fixes a separate 4.26:1 failure on the dark `--secondary` sidebar that the old shared value
  had. The chat widget keeps a literal copy of the same grey across 20 rules and moves with it.

  **Field boundaries.** `Input` drew its edge with `border-rule-soft` (`ink / 0.09`, 1.20:1)
  on `bg-paper` inside a `Card` that is also `bg-paper` — nothing identified the field, failing
  1.4.11. Adds `--munin-rule-field`, which form controls use while cards, dividers and
  hairlines keep the decorative 0.09 rule. Light mode takes the solid ink edge the chat widget
  already shipped; dark takes `fg-on-dark-2 / 0.36` (3.06:1). The same override in the widget's
  dark palette had dropped its own fix back to 1.50:1, and the focused border is identical to
  the resting one, so focus rested entirely on the outline below.

  **Cobalt.** `#0066FF` was tuned on paper (4.63:1) and used at 8.5–11px on paper-deep (4.17)
  and bone (3.81). Now `#0059DE`, which also lifts paper-on-accent from 4.63 to 5.78.

  **Widget brand colour.** `themeColor` arrives from the customer and was used raw as the active
  send icon and as the only focus outline on the composer and card forms — amber `#F59E0B` put
  those at 2.06:1. Adds `contrastFloor()`, which darkens or lightens along the colour's own hue
  only until it reaches 3:1 against the surface and returns a passing colour untouched. Also
  fixes `.launcher-badge`, which hardcoded `#fff` over the brand colour (1.30:1 on a light one)
  instead of the contrast-picked `--munin-theme-fg`.

  **Verdigris.** The counterparty hue is identity text in the widget, not only a fill: 4.38:1 on
  paper and 4.04:1 on its own tint. Now `#1B7153`.

  The widget's default `themeColor` tracks cobalt to `#0059DE` so the brand blue is one value
  across the product rather than two that differ by a contrast fix. It is a fill with
  `--munin-theme-fg` on top, so it passed either way — this is consistency, not a contrast
  repair. The `data-munin-theme-color` docs and the `setup-chat-widget` skill move with it.

  `readableOn()` guaranteed only a 4.21:1 floor, because best-of-two across ink and paper bottoms
  out at their crossover. It now falls through to black or white — whichever the background
  actually favours — when neither palette value clears AA, raising the floor to exactly 4.50:1,
  verified by sweeping 132k backgrounds. Picking the extreme on the same side as the palette
  winner is wrong near the crossover and was the first version of this fix.

  `--destructive` went `#b53d3d` → `#b23b3b` to clear 4.48:1 on bone.

  Unchanged and re-verified: every dark-mode pair outside the mute finding, both identity
  bubbles, all button fills, the alert and invite pairs, and both focus rings.

- Updated dependencies [ac7ea66]
- Updated dependencies [56a3349]
  - @getmunin/backend-core@5.18.0
  - @getmunin/types@5.18.0

## 5.17.0

### Patch Changes

- Updated dependencies [19c91b2]
  - @getmunin/backend-core@5.17.0
  - @getmunin/types@5.17.0

## 5.16.0

### Patch Changes

- Updated dependencies [e0e49f0]
- Updated dependencies [7e6e223]
- Updated dependencies [f781f5f]
- Updated dependencies [fb77fed]
- Updated dependencies [f781f5f]
- Updated dependencies [e464792]
- Updated dependencies [1a6de43]
- Updated dependencies [f781f5f]
- Updated dependencies [daf5e55]
- Updated dependencies [f781f5f]
- Updated dependencies [1378212]
- Updated dependencies [f781f5f]
- Updated dependencies [d443f42]
- Updated dependencies [356885c]
- Updated dependencies [f781f5f]
- Updated dependencies [f781f5f]
- Updated dependencies [f781f5f]
- Updated dependencies [f781f5f]
- Updated dependencies [f781f5f]
- Updated dependencies [b085fe1]
  - @getmunin/backend-core@5.16.0
  - @getmunin/types@5.16.0

## 5.15.0

### Patch Changes

- 3252cd1: Bump Next.js to 16.3.4 and other dependencies to their latest compatible minor/patch versions.
- Updated dependencies [3252cd1]
- Updated dependencies [e85d6d1]
- Updated dependencies [4fae13c]
- Updated dependencies [776cec6]
- Updated dependencies [bbbb395]
- Updated dependencies [ef6e40e]
- Updated dependencies [2122850]
- Updated dependencies [a5145ad]
- Updated dependencies [5f4e118]
- Updated dependencies [c4bd6f4]
  - @getmunin/backend-core@5.15.0
  - @getmunin/types@5.15.0

## 5.14.0

### Patch Changes

- be82132: Stop the docs pages from widening the viewport on phones.

  Three rules in `docs.css` let content push the document past the viewport, which on iOS
  Safari shrink-to-fits the whole page rather than scrolling the offending element:

  - `.field-block` had no scroll container, so a REST parameter table (365px min-content)
    pushed `/docs/rest` to 410px inside a 390px viewport. It now scrolls on its own axis,
    matching how `.curl > pre` and `.docs-switcher` already behave.
  - Inline `<code>` had no wrap opportunity, so a single long token — e.g.
    `window.mn.widget.identify(externalId, userHash)` in the chat-widget guide — measured
    311px inside a 280px column. `overflow-wrap: anywhere` applies to inline code only
    (`:not(pre) > code`), so scrollable code blocks are untouched: `white-space: pre`
    suppresses wrapping there regardless.
  - `.docs-attrs dt` kept `white-space: nowrap` in the ≤720px single-column layout. That is
    right for short mono keys but not for the prose `dt`s in the
    skills-vs-tools-vs-rest guide, whose min-content was a whole 399px sentence.

  Verified across 13 viewport widths (320–1024) on all 22 docs routes — 286 page-loads,
  `documentElement.scrollWidth == clientWidth` everywhere. Desktop rendering is unchanged:
  every rule either applies only below a breakpoint or only engages when content would
  otherwise overflow.

- Updated dependencies [a5acd6c]
- Updated dependencies [80d6f34]
- Updated dependencies [12fe29d]
- Updated dependencies [701413c]
  - @getmunin/backend-core@5.14.0
  - @getmunin/types@5.14.0

## 5.13.1

### Patch Changes

- Updated dependencies [447b2b8]
  - @getmunin/backend-core@5.13.1
  - @getmunin/types@5.13.1

## 5.13.0

### Patch Changes

- Updated dependencies [36b5a46]
- Updated dependencies [a990278]
  - @getmunin/backend-core@5.13.0
  - @getmunin/types@5.13.0

## 5.12.0

### Minor Changes

- c7039b9: Widget speaks eight more languages: Estonian, Latvian, Lithuanian, Czech, Slovak, Hungarian,
  Romanian and Nynorsk.

  The set was Nordics + Western Europe + Polish, which left conspicuous holes: the Baltics, where a
  Nordic-first product's customers already operate as one region, and Central Europe, where Polish was
  in but its neighbours were not. Twenty-one locales now ship: `en nb nn da sv fi is et lv lt de fr es
it pt nl pl cs sk hu ro`.

  Nynorsk is the odd one out and the cheapest: it was previously _aliased away_ — `nn`, `nno` and `nn-NO`
  all resolved to Bokmål. It now has its own strings, so `nn` gets Nynorsk while `no`, `nob` and `nor`
  stay on Bokmål. Norwegian public bodies are obliged to serve both written standards, which makes this
  closer to a requirement than a nicety for public-sector deals.

  Locales are statically imported, so every visitor downloads every language. Measured cost of the
  eight: **+4.4 KB gzipped** on the widget bundle (174.1 → 178.6 KB), about 0.55 KB per language.

  `FALLBACK_LOCALES` in `@getmunin/agent-runtime` mirrors the widget list and moves with it, so the
  runtime's canned greeting and handover notice speak the new languages too rather than silently
  dropping to English. The chat-widget guide documents `data-munin-locale` for the first time — the
  attribute has existed since the widget shipped, was described in `skill://conv/setup-chat-widget`,
  and was missing from the human-facing optional-attributes list.

  Translation notes worth a native reviewer's eye before this reaches production traffic: register is
  informal for Estonian and Nynorsk, polite for Latvian, Lithuanian, Czech, Slovak, Hungarian and
  Romanian, matching how support desks in each market actually address customers. Where a template
  interpolates an agent's name into a case-inflecting language, the copy uses a colon form
  (`Kõne: {who}`, `Hovor: {who}`, `Hívás: {who}`) rather than a preposition that would demand a
  declined name. The Romanian month abbreviation `{n} l` and the Estonian `{n} k` are the two terse
  relative-time strings most likely to want a second opinion.

### Patch Changes

- d1ad5a5: Restore the spaces that vanished after inline `<code>`/`<em>`/`<strong>` in the guide prose.

  Seven guides rendered joined-up words — "Open \_Choose tools*on the connection's menu", "must not
  take an `email` or `customerId`argument", "\*_All spoofable.__Anyone can send mail". The space was in
  the source; Next's bundled SWC dropped it. A multi-line JSX text run whose text contains an HTML
  entity (`&rsquo;`, `&quot;`, `&lt;`, …) loses its \_leading_ space during the entity decode — the
  trailing space survives, a single-line run survives, and the same source compiled with upstream
  `@swc/core` keeps it, so this only shows up in a Next build. It reproduces on both 16.2.12 (OSS
  `apps/web`) and 16.2.6 (cloud marketing), and there is nothing in the source to hint at it: the
  paragraph looks correct.

  Each of the 18 affected boundaries now carries an explicit `{' '}`, which compiles to its own string
  child and is immune to the bug. Verified by compiling every `.tsx` in the repo with Next's SWC and
  asserting no element child is followed by a text child that starts mid-word, and by diffing the
  rendered text of the touched files against the same files compiled with an unaffected SWC. Only
  `packages/docs-pages/src/guides/` was affected; nothing under `apps/web` hit the pattern.

  One neighbouring defect fixed along the way, this one genuinely in the source: in the chat-widget
  guide, `<code>"dark"</code>` ended a line and `pins the panel` began the next, so ordinary JSX
  line-joining left no space at all.

  Also gives a `docs-attrs` definition list breathing room before a following paragraph. On the
  custom-MCP-server guide the "Provenance describes the turn happening right now" paragraph butted
  straight against the `self_reported` row, reading as a fourth definition rather than prose.

- Updated dependencies [1836666]
  - @getmunin/backend-core@5.12.0
  - @getmunin/types@5.12.0

## 5.11.0

### Minor Changes

- 2169915: Custom MCP connector: connect any proprietary system as a live tool source for the support agent.

  Orgs can now point Munin at an MCP server they host themselves (`vendor: "custom-mcp"`, new `mcp` connector domain). While the in-house agent handles a conversation, the remote server's tools are composed alongside the built-in ones under an `ext_<connection>_` namespace, so the agent can answer from the org's own system of record — subscriptions, memberships, internal CRM data — without Munin persisting any of it.

  The trust model externalizes the discipline the built-in self-service tools already follow: remote tools take no identity parameters. Munin sends a short-lived ES256-signed identity assertion (`X-Munin-Identity` JWT) on every call, verifiable against a new public per-org JWKS endpoint (`/v1/public/connectors/:orgId/jwks`, keys minted lazily into the new `connector_signing_keys` table).

  The assertion deliberately carries no `verified` boolean. It reports `email_provenance` / `phone_provenance` — `authenticated` (identity-verified widget session or delegated token), `channel_asserted` (an email `From:`, SMS sender or caller ID, all spoofable), or `self_reported` (typed by an anonymous visitor) — and the receiving server decides what each level may disclose. Provenance is computed from the channel the current turn arrived on, not from the end-user record, so an identity that was authenticated once in the widget is still reported as `channel_asserted` when someone later emails claiming to be that person. Unknown channels fall back to `channel_asserted` rather than over-claiming.

  Because the connected server is a _customer-facing_ tool source rather than a toolbox for admin agents, a connection exposes nothing by default: only tool names listed in the connection's `allowedTools` reach a conversation, a call to a withheld tool is refused even if the model guesses the name, and a server with an empty allow-list stays connected and silent. `connectors_test_connection` reports what the server offers versus what is actually exposed, warns about exposed tools the server has not marked read-only, and flags allow-listed names the server does not provide.

  Remote listings are capped at 20 tools, descriptions are sanitized and truncated before reaching the model, results stay fenced as untrusted data, all outbound traffic goes through the SSRF-guarded fetch (new `safeFetchCompat` in `@getmunin/core`), and a down or slow server degrades to "agent runs without those tools" — never a failed conversation.

  Setup follows the existing connector flow (credential link for the bearer token, `connectors_test_connection` probes the server and lists its tools), the dashboard Integrations page gets a Custom MCP card, and `skill://connectors/connect-custom-mcp-server` documents the server contract with a reference implementation to hand to the customer's developers.

  `skill://connectors/connect-external-system` also gains the same caveat for the built-in commerce and bookings connectors, whose self-service tools have always trusted an inbound email `From:` header or SMS sender the same way: fine for order status, not sufficient on its own for anything whose disclosure to the wrong person causes real harm.

  `SectionHead` in `@getmunin/ui` gains an optional `subtitle` slot, and the Integrations page's private copy of that component is deleted in favour of it — the copy had drifted to a smaller heading than every other settings page used.

  The docs site gains an Integrations guide category and a "Connect your own system" guide covering the customer-facing warning, the allow-list flow and the provenance levels — the first guide-level documentation for connectors of any kind.

### Patch Changes

- Updated dependencies [adf6c2b]
- Updated dependencies [9d09f89]
- Updated dependencies [e055fa3]
- Updated dependencies [2169915]
- Updated dependencies [0106285]
- Updated dependencies [ca3c846]
- Updated dependencies [26364fd]
- Updated dependencies [c8ed388]
- Updated dependencies [9991922]
- Updated dependencies [e8a76f0]
- Updated dependencies [8ebf92a]
  - @getmunin/backend-core@5.11.0
  - @getmunin/types@5.11.0

## 5.10.0

### Patch Changes

- Updated dependencies [3136f2b]
- Updated dependencies [3136f2b]
- Updated dependencies [b8690cb]
- Updated dependencies [3136f2b]
- Updated dependencies [2e95f5e]
- Updated dependencies [58f255d]
- Updated dependencies [12d3b36]
- Updated dependencies [b8690cb]
  - @getmunin/backend-core@5.10.0
  - @getmunin/types@5.10.0

## 5.9.0

### Patch Changes

- Updated dependencies [2e00517]
- Updated dependencies [2e00517]
- Updated dependencies [692813d]
- Updated dependencies [974470b]
- Updated dependencies [77442a5]
  - @getmunin/backend-core@5.9.0
  - @getmunin/types@5.9.0

## 5.8.0

### Patch Changes

- Updated dependencies [2c7e3fd]
- Updated dependencies [3f7b9b6]
- Updated dependencies [112d6de]
- Updated dependencies [34a42b4]
  - @getmunin/backend-core@5.8.0
  - @getmunin/types@5.8.0

## 5.7.0

### Patch Changes

- Updated dependencies [5818e0e]
- Updated dependencies [54134ea]
- Updated dependencies [233842d]
  - @getmunin/backend-core@5.7.0
  - @getmunin/types@5.7.0

## 5.6.0

### Patch Changes

- Updated dependencies [c3ed630]
  - @getmunin/backend-core@5.6.0
  - @getmunin/types@5.6.0

## 5.5.0

### Patch Changes

- Updated dependencies [67ba421]
  - @getmunin/backend-core@5.5.0
  - @getmunin/types@5.5.0

## 5.4.0

### Patch Changes

- Updated dependencies [e05b1f4]
  - @getmunin/backend-core@5.4.0
  - @getmunin/types@5.4.0

## 5.3.0

### Patch Changes

- Updated dependencies [55dc284]
  - @getmunin/backend-core@5.3.0
  - @getmunin/types@5.3.0

## 5.2.2

### Patch Changes

- Updated dependencies [8fd15f9]
  - @getmunin/backend-core@5.2.2
  - @getmunin/types@5.2.2

## 5.2.1

### Patch Changes

- Updated dependencies [9cb9394]
- Updated dependencies [f646c5d]
  - @getmunin/backend-core@5.2.1
  - @getmunin/types@5.2.1

## 5.2.0

### Patch Changes

- Updated dependencies [39d2c42]
  - @getmunin/backend-core@5.2.0
  - @getmunin/types@5.2.0

## 5.1.0

### Patch Changes

- be67821: refactor: one shared trailing-slash trim instead of 50 copies of a polynomial regex

  `replace(/\/+$/, '')` appeared at ~50 base-URL call sites. The pattern is
  quadratic on a long run of slashes — the engine retries the match from every
  start position — which CodeQL flags wherever the input can come from outside
  the process. Most sites read an env var and were never reachable, but the
  connector base URLs (`magento.adapter.ts`, `gastroplanner.adapter.ts`), the
  agent provider base URL, the SDK's `baseUrl` and the tracker's `data-api`
  attribute all take theirs from a request or a customer's config.

  `stripTrailingSlashes` now lives in `@getmunin/types` — the one package
  everything already depends on — and walks back from the end of the string in
  linear time. `@getmunin/sdk` and `@getmunin/analytics-tracker` ship standalone
  bundles with no workspace dependencies, so they keep a local copy of the same
  four lines rather than take one. Behavior is unchanged at every site, which
  `packages/types/src/url.test.ts` pins against the old regex case by case.

- Updated dependencies [be67821]
- Updated dependencies [7aea5d6]
- Updated dependencies [be67821]
  - @getmunin/types@5.1.0
  - @getmunin/backend-core@5.1.0

## 5.0.2

### Patch Changes

- Updated dependencies [b48db08]
- Updated dependencies [b48db08]
  - @getmunin/backend-core@5.0.2

## 5.0.1

### Patch Changes

- Updated dependencies [30ad9aa]
  - @getmunin/backend-core@5.0.1

## 5.0.0

### Patch Changes

- 68748a3: Namespace the browser API: `window.mn.analytics.*` and `window.mn.widget.*`

  **Breaking.** Both bundles used to install onto `window.mn` — the tracker owned the root, the widget owned `mn.widget` _and_ leaked `identify` onto the root. Since each also chained to whatever `identify` was already there, a page running both sent one hash to two verifiers that check different payloads against different secrets, so one always rejected. That failure was lopsided and the bad half was silent: the widget logs to the console, the tracker fires `sendBeacon` and never looks at the response, leaving only `identify.rejected: hmac_mismatch` in a server log an integrator can't see. An empty contact journey with no client-side error was the only symptom.

  Each surface now owns a namespace, and the chaining is gone:

  | Before                                | After                                  |
  | ------------------------------------- | -------------------------------------- |
  | `window.mn.track(...)`                | `window.mn.analytics.track(...)`       |
  | `window.mn.trackOnce(...)`            | `window.mn.analytics.trackOnce(...)`   |
  | `window.mn.trackPageView()`           | `window.mn.analytics.trackPageView()`  |
  | `window.mn.trackSearch(...)`          | `window.mn.analytics.trackSearch(...)` |
  | `window.mn.trackEntry(...)`           | `window.mn.analytics.trackEntry(...)`  |
  | `window.mn.getVisitorId()`            | `window.mn.analytics.getVisitorId()`   |
  | `window.mn.identify(...)` _(tracker)_ | `window.mn.analytics.identify(...)`    |
  | `window.mn.identify(...)` _(widget)_  | `window.mn.widget.identify(...)`       |
  | `window.mn.ready`                     | `window.mn.analytics.ready`            |
  | `munin:ready` event                   | `munin:analytics-ready` event          |

  `window.mn.widget.open/close/toggle/isOpen` are unchanged. The widget gains `ready` and a `munin:widget-ready` event, which it never had — needed now that `identify` lives behind a namespace that only exists once the widget mounts.

  **Declarative embeds need no changes.** Every `data-*` attribute — `data-key`, `data-subject-type`, `data-mn-event`, `data-mn-once`, `data-external-id`, `data-user-hash`, `data-mn-entry-token` — works exactly as before. This is a JS-API change only, so a site that never calls `window.mn` from its own code is unaffected by the upgrade.

  **Where the break lands is unusual.** Nothing fails at deploy: the backend starts, the API is unchanged, and the new bundles serve normally. What breaks is JavaScript on the _customer's_ pages, the moment the upgraded bundle is served. Anyone calling `window.mn.*` from their own code updates the calls above; the failure is a loud `TypeError` rather than silent wrong behaviour.

  **A rejected identify is no longer silent.** `POST /v1/a/identify` used to answer `204` for every outcome, and the tracker sent it with `sendBeacon` and never read the response — so a hash signed with the wrong secret produced no client-side signal at all, only a server log the integrator couldn't see. The endpoint now answers `400 identity_invalid` / `identity_secret_missing` / `identity_hash_mismatch` and `403 identity_origin_not_allowed`, the tracker posts with `fetch(..., { keepalive: true })` and logs a console warning naming the status. An unrecognized tracker key still answers `204`, so the endpoint doesn't confirm which keys exist. Direct callers of this endpoint that assumed "always 204" should expect real status codes now.

- Updated dependencies [ace185f]
- Updated dependencies [39613c3]
- Updated dependencies [68748a3]
  - @getmunin/backend-core@5.0.0

## 4.81.0

### Patch Changes

- 2d75df3: fix(docs-pages): resolve dashboard links against `NEXT_PUBLIC_APP_URL` instead of assuming same-origin

  The six links into `/dashboard/settings/api-keys` — the "Get a key →" button in the docs topbar plus the inline "Settings → API keys" links in the five `connect-*` guides — used the next-intl `Link`, which localizes the href against the _current_ app. In OSS that is correct: `apps/web` serves `/[locale]/docs` and `/[locale]/dashboard` from one origin. On the cloud marketing site it is not — there is no dashboard route there, so every one of the 66 built docs pages carried a dead `/en/dashboard/settings/api-keys`, the topbar button included.

  New `DashboardLink` component keeps the relative, locale-prefixed `Link` when `NEXT_PUBLIC_APP_URL` is unset (OSS, same-origin) and emits a plain `<a>` at `${NEXT_PUBLIC_APP_URL}${href}` when it is set. It has to be a plain anchor in that case: next-intl's `Link` would localize an absolute cross-origin href rather than pass it through. The unprefixed target is fine on the app side — `apps/web/proxy.ts` runs the next-intl middleware with `localePrefix: 'always'`, so `/dashboard/...` redirects to the visitor's negotiated locale.

  `NEXT_PUBLIC_APP_URL` is the existing convention on the consuming side (`marketing-cloud/lib/links.ts`, already baked into the marketing deploy for dev and prod), so no new configuration is needed — only the dependency bump.

- Updated dependencies [42abe67]
- Updated dependencies [978d28e]
- Updated dependencies [c37dd17]
  - @getmunin/backend-core@4.81.0

## 4.80.1

### Patch Changes

- 2ea6198: Expose the widget greeting's trailing-clause emphasis as the `--munin-greeting-emphasis` custom property, defaulting to the existing serif italic. Sites that want the clause upright can now set it to `normal` from their own stylesheet: custom properties inherit across the shadow boundary, so this is the one override route that does not depend on the panel's internal class names.
- Updated dependencies [0250c9c]
- Updated dependencies [0250c9c]
- Updated dependencies [c2a6218]
- Updated dependencies [2ea6198]
  - @getmunin/backend-core@4.80.1

## 4.80.0

### Patch Changes

- Updated dependencies [556e620]
- Updated dependencies [12dce01]
  - @getmunin/backend-core@4.80.0

## 4.79.0

### Minor Changes

- dfd3327: chat widget: `data-munin-fonts="inherit"` really adopts the page's typography, and the launcher bubble is themeable

  `data-munin-fonts` used to accept `"system"`, which did nothing to the type stack: `buildWidgetCss()`
  discarded its argument, so the only effect was skipping the `@font-face` injection and letting
  `'Munin Serif'` / `'Munin Mono'` fall through to `ui-serif` / `ui-monospace`. The widget still rendered
  serif headings and mono labels, and never picked up the host page's font — `all: initial` on the shadow
  host plus `font-family: var(--munin-sans)` on `:host` made that impossible.

  `"system"` is replaced by `"inherit"`, which does what the name says: no webfonts are downloaded and
  every string in the panel renders in the `font-family` the page applies to `<body>`. Sizes, weights and
  italics are unchanged. `"bundled"` remains the default and the designed look. An embed still passing
  `data-munin-fonts="system"` logs the usual console warning and falls back to `"bundled"`.

  The launcher bubble was hardcoded to the near-black ink of the panel header, with `data-munin-theme-color`
  only reaching the badge, links, send button and visitor bubbles. Two new attributes fix that:
  `data-munin-launcher-color` fills the bubble and `data-munin-launcher-icon-color` overrides the glyph.
  Given only a bubble color, the glyph picks whichever of ink/paper contrasts better — the same pick now
  also drives `--munin-theme-fg`, so a light `data-munin-theme-color` no longer paints near-white text on
  visitor bubbles.

  Three more gaps closed in the same pass:

  - **`data-munin-header-color`** themes the panel's top bar (org name + close button) the same way
    `data-munin-launcher-color` themes the bubble — auto-contrast text/icon, defaults to the same fixed
    chrome tone.
  - **`data-munin-color-scheme`** (`auto` default, `light`, `dark`) gives the panel a real dark mode.
    `auto` follows `prefers-color-scheme` live; `light`/`dark` pin it regardless of the visitor's OS
    setting. Only the panel body (welcome/chat/composer/cards/bubbles) inverts — the launcher, header bar
    and voice-call screen keep their fixed near-black chrome in every mode (introduced `--munin-chrome`/
    `--munin-chrome-fg`, decoupled from the `--munin-ink`/`--munin-paper` pair that now flips per scheme)
    so brand-color and dark-mode customization don't fight each other.
  - **`window.mn.widget`** exposes `open()`/`close()`/`toggle()`/`isOpen()` once the script has run, so a
    site's own "Chat with us" link (or a proactive prompt) can drive the panel instead of requiring a click
    on the launcher bubble. It's one global, so with two embeds on a page it stays bound to whichever
    mounted first and the second warns instead of silently stealing an already-wired control surface.

  Two latent bugs found while reviewing the above, both verified in a browser rather than from the source:

  - `color-scheme` was declared on `:host`, where the shadow host's inline `style="all: initial"` outranks
    it — so it computed to `normal` and every UA-rendered surface inside the panel (scrollbar track/thumb
    where scrollbars aren't overlay-style, autofill styling) stayed in light mode even with the panel fully
    dark. It now sits on `.root`, which the inline reset can't reach. The pre-existing `color-scheme: light`
    was inert for the same reason.
  - `HEX_COLOR` accepted `{3,8}` hex digits, including the 5- and 7-digit lengths CSS rejects. A typo'd
    `data-munin-header-color="#12345"` passed validation without a warning, reached CSS as an invalid token,
    and resolved to a _transparent_ header — near-white auto-contrast text on the near-white panel, so the
    org name and close button both became invisible. Now `{3,4}|{6}|{8}` only, so a bad value warns and
    falls back like every other malformed attribute.

  The panel's edge also moved to a `--munin-edge` token that inverts to a light hairline in dark mode; the
  only edge treatment was an `inset … rgba(15, 20, 25, 0.08)` hairline plus dark drop shadows, which made
  the panel dissolve entirely into a host page whose background was near `#1B1D22`. Light mode is
  byte-identical.

  Two more hardcoded colors became tokens, on opposite sides of the chrome/body split:

  - The two voice `[data-state='error']` dots used `#B91C1C` on the always-dark chrome — 2.8:1 against
    `#0F1419`, too weak for a 7px status dot. They now use a `--munin-chrome-danger` that is deliberately
    _not_ scheme-flipped (`#F87171`, ~6.6:1) because the surface under them never flips. Body-scoped
    `--munin-danger` still inverts per scheme for `.counter.over`.
  - `.pcard-shot` hardcoded `background: #fff`, a blinding tile in a dark panel. It's now `--munin-shot`:
    `#FFFFFF` in light, `#E8E4DC` in dark. It stays a _light_ tile in both because `object-fit: contain`
    letterboxes product photography that overwhelmingly assumes white — a dark tile would make
    transparent-PNG product art disappear and leave white-background JPEGs sitting in a bright rectangle.
    The `.pcard-shot-empty` placeholder is unaffected and still follows the scheme.

### Patch Changes

- Updated dependencies [a699168]
- Updated dependencies [ef55960]
- Updated dependencies [48ddaba]
- Updated dependencies [068fb46]
- Updated dependencies [dfd3327]
  - @getmunin/backend-core@4.79.0

## 4.78.0

### Patch Changes

- Updated dependencies [f3db6e6]
- Updated dependencies [fdf6734]
- Updated dependencies [1974c11]
- Updated dependencies [59634b2]
- Updated dependencies [5b4fb1a]
- Updated dependencies [992f78a]
- Updated dependencies [f5b2992]
- Updated dependencies [d78ff2a]
- Updated dependencies [f9f4d11]
- Updated dependencies [5802b45]
- Updated dependencies [180727a]
- Updated dependencies [cfa0241]
- Updated dependencies [144a49c]
  - @getmunin/backend-core@4.78.0

## 4.77.0

### Minor Changes

- cfa7b4f: refactor(outreach): first-touch replaces "initial" on the public surface

  `outreach_propose_initial_message` is now `outreach_propose_first_touch`, the campaign flag `autoDraftInitial` is now `autoDraftFirstTouch` (column `auto_draft_initial` → `auto_draft_first_touch`), and the three skills `skill://outreach/draft-initial-{email,sms,call}` are now `skill://outreach/draft-first-touch-{email,sms,call}`.

  The three propose tools file the three proposal kinds (`initial`, `reply`, `followup`), but only the first carried a medium in its name — `_message` was filler to make `outreach_propose_initial` grammatical, and inaccurate besides: the tool also files the script for an outbound voice call, which is not a message. Its description now says "first-touch outreach draft", the neutral term the input schema already uses (`draftSubject` / `draftBody`). The campaign flag had the same defect: `autoDraftInitial` paired with `autoDraftReplies` put a bare adjective next to a noun, while the surrounding descriptions had already switched to saying "first-touch".

  The weekly scheduled sweep follows: it is now `curator-outreach-first-touch`, reads `MUNIN_CURATOR_OUTREACH_FIRST_TOUCH_CRON`, and enqueues under the dedupe key `outreach-first-touch:scheduled`.

  Internals that track the stored kind keep `initial`: the `outreach_proposals.kind` value and `OutreachService.proposeInitial`.

  Breaking, with no aliases published:

  - callers that hardcode `outreach_propose_initial_message`
  - callers that send or read `autoDraftInitial` on `outreach_create_campaign` / `outreach_update_campaign` / `outreach_list_campaigns`
  - callers that read the old `skill://outreach/draft-initial-*` URIs via `skills_read` / `resources/read`
  - self-hosters who set `MUNIN_CURATOR_OUTREACH_INITIAL_CRON` — the old name is ignored and the sweep silently reverts to its weekly default, so rename it
  - campaign JSON exported before this release fails `outreach_import` validation on the renamed field

  Migration `0059_outreach_first_touch_rename` renames the column in place, so stored per-campaign values survive, and carries the persisted curator queue across. `job_uri`, `dedupe_key` and `source_event_type` are rewritten on every row — they point at things that were renamed, so history stays queryable and a pending row still dedupes against the next scheduled enqueue. `user_prompt` is rewritten only for `status = 'pending'` rows: the scheduler persists its prompt verbatim at enqueue time, so a queued job would otherwise wake up naming a tool and a skill that no longer exist, while a finished job's prompt is the record of what it was actually told. Every step is guarded and safe to re-run.

### Patch Changes

- 688db03: Dim the page behind the open mobile section-nav dropdown in the developer portal, and close it on a tap outside — the panel previously floated over undimmed content, unlike every dialog in the product.
- Updated dependencies [2d14917]
- Updated dependencies [cfa7b4f]
- Updated dependencies [d0d3d28]
  - @getmunin/backend-core@4.77.0

## 4.76.0

### Minor Changes

- 1461e0e: Rename MCP tools so a tool's name says which surface it acts on, and add a test that keeps names and titles in agreement

  The channel tools were the worst offenders: `conv_test_channel` and `conv_send_channel_test` sounded universal but only resolve vendors in the voice/SMS adapter registry, so calling either on an email channel failed with `unknown channel vendor 'smtp'`. Meanwhile `conv_create_channel` sounded universal but only handles email and chat. The unqualified names were the narrow ones, and three verbs (`create` / `setup` / `configure`) meant the same action across three channel families. Renames:

  - `conv_setup_email_channel` → `conv_configure_email_channel`
  - `conv_send_email_test` → `conv_send_email_channel_test`
  - `conv_widget_create_channel` → `conv_create_widget_channel`
  - `conv_widget_update_channel` → `conv_update_widget_channel`
  - `conv_widget_rotate_key` → `conv_rotate_widget_key`
  - `conv_widget_rotate_identity_secret` → `conv_rotate_widget_identity_secret`
  - `conv_configure_channel` → `conv_configure_voice_sms_channel`
  - `conv_test_channel` → `conv_test_voice_sms_channel`
  - `conv_send_channel_test` → `conv_send_voice_sms_channel_test`
  - `conv_list_channel_vendors` → `conv_list_voice_sms_vendors`

  `conv_create_channel` now rejects `voice` and `sms` at the schema instead of asking the model not to pass them. Taking that path used to insert a row with `active: true`, no adapter binding and no credential link — a channel that looked configured and could not send. `conv_import` still accepts all four types, since importing historical conversations is not the same as provisioning transport.

  Elsewhere the same operation carried different verbs, and four singular/plural pairs were distinguished by one letter where the rest of the surface uses `get_X` / `list_Xs`:

  - `crm_find_contact` → `crm_lookup_contact` (matches the connector modules' `lookup` for keyed-by-email reads)
  - `bookings_lookup_bookings` → `bookings_list_guest_bookings`
  - `bookings_get_my_bookings` → `bookings_list_my_bookings`
  - `commerce_lookup_orders` → `commerce_list_customer_orders`
  - `commerce_get_my_orders` → `commerce_list_my_orders`
  - `crm_change_stage` → `crm_change_deal_stage`
  - `cms_search` → `cms_search_entries`
  - `slack_test` → `slack_send_test_message`
  - `kb_import_website_status` → `kb_get_website_import_status`
  - `outreach_propose_initial` → `outreach_propose_initial_message`
  - `analytics_get_traffic_by_source` → `analytics_list_traffic_sources`
  - `feedback_get` → `feedback_get_item`, `feedback_create` → `feedback_create_item`, `feedback_list` → `feedback_list_pending_items`, `feedback_search` → `feedback_search_roadmap`, `feedback_vote` → `feedback_vote_on_roadmap_item`

  The `feedback_*` prefix covered two unrelated corpora with nothing in the names to say so: `feedback_list` reads the local outbox awaiting admin action, while `feedback_search` queries the public Munin roadmap.

  Descriptions that no longer matched behaviour are corrected. `outreach_propose_initial_message` and `outreach_approve_proposal` still described email-only sends after SMS and voice campaigns shipped; approving now documents an email, an SMS, or an outbound call, and `outreach_propose_followup` states that sequences are email-only. `conv_list_channels` claimed `voice` and `sms` were "reserved for upcoming adapters" — both have shipped. `conv_request_channel_credentials` is generically named and generically implemented but claimed to be email-only, so an agent holding a pending Twilio channel would have skipped the one tool that mints its credential link.

  Titles now restate their tool's name rather than drifting from it — they are what a host shows in a permission prompt. Analytics titles were noun phrases ("Top referrer hosts") where the rest of the surface is imperative, and the bookings titles said "Book a table" for a vendor-agnostic bookings contract that also serves non-restaurant venues.

  `tool-naming.test.ts` boots the registry and asserts, across every registered tool, that names carry a known module prefix, that titles start with that module's display prefix, that a title's leading word matches the verb in its name, that a title mentions the object its name acts on, and that no two tools share a title. It caught three tools this pass that the manual review missed: `conv_widget_rotate_key` and `conv_widget_rotate_identity_secret` kept the family-before-verb shape, `conv_request_callback` was titled "Place a phone call…" against a name that promises a request, and `analytics_export_config` was titled "Export trackers + visitor identities" — accurate about the payload, silent about the `config` its name promises.

### Patch Changes

- Updated dependencies [1461e0e]
  - @getmunin/backend-core@4.76.0

## 4.75.0

### Patch Changes

- Updated dependencies [c5a05c5]
- Updated dependencies [cc87bb6]
- Updated dependencies [3269f5c]
- Updated dependencies [b98f618]
- Updated dependencies [862b055]
- Updated dependencies [77820b0]
- Updated dependencies [eedcba5]
- Updated dependencies [c5a05c5]
- Updated dependencies [c5a05c5]
  - @getmunin/backend-core@4.75.0

## 4.74.0

### Patch Changes

- Updated dependencies [cad7227]
- Updated dependencies [0d6a0ce]
  - @getmunin/backend-core@4.74.0

## 4.73.0

### Patch Changes

- Updated dependencies [62776e2]
- Updated dependencies [62776e2]
- Updated dependencies [0ac33df]
- Updated dependencies [0ac33df]
  - @getmunin/backend-core@4.73.0

## 4.72.0

### Patch Changes

- Updated dependencies [852ba5c]
- Updated dependencies [f7113e4]
- Updated dependencies [58abfbc]
- Updated dependencies [c81065d]
- Updated dependencies [45b8b7c]
- Updated dependencies [1b52a3e]
  - @getmunin/backend-core@4.72.0

## 4.71.0

### Patch Changes

- Updated dependencies [426a66e]
- Updated dependencies [0b864a4]
- Updated dependencies [5b49ac1]
  - @getmunin/backend-core@4.71.0

## 4.70.1

### Patch Changes

- Updated dependencies [ff032db]
  - @getmunin/backend-core@4.70.1

## 4.70.0

### Patch Changes

- Updated dependencies [5cb5ff3]
- Updated dependencies [4601314]
- Updated dependencies [e123820]
  - @getmunin/backend-core@4.70.0

## 4.69.3

### Patch Changes

- Updated dependencies [137fe87]
  - @getmunin/backend-core@4.69.3

## 4.69.2

### Patch Changes

- Updated dependencies [5b82be8]
  - @getmunin/backend-core@4.69.2

## 4.69.1

### Patch Changes

- Updated dependencies [2d118b3]
  - @getmunin/backend-core@4.69.1

## 4.69.0

### Patch Changes

- Updated dependencies [352ba3e]
- Updated dependencies [dcf7022]
- Updated dependencies [7078b30]
- Updated dependencies [2f2ea9e]
- Updated dependencies [277080c]
- Updated dependencies [18dc6a6]
- Updated dependencies [6f31549]
  - @getmunin/backend-core@4.69.0

## 4.68.0

### Patch Changes

- Updated dependencies [8116ea6]
- Updated dependencies [c48d768]
- Updated dependencies [ab212f4]
- Updated dependencies [129e6e7]
- Updated dependencies [3870f04]
- Updated dependencies [1482bbe]
- Updated dependencies [8da0e90]
- Updated dependencies [2b3db51]
- Updated dependencies [491186c]
- Updated dependencies [cdff1ad]
- Updated dependencies [cdff1ad]
- Updated dependencies [cdff1ad]
- Updated dependencies [8037e74]
- Updated dependencies [cdff1ad]
- Updated dependencies [3677620]
- Updated dependencies [8788bd4]
  - @getmunin/backend-core@4.68.0

## 4.67.2

### Patch Changes

- Updated dependencies [fbb276c]
  - @getmunin/backend-core@4.67.2

## 4.67.1

### Patch Changes

- @getmunin/backend-core@4.67.1

## 4.67.0

### Patch Changes

- Updated dependencies [eead33b]
  - @getmunin/backend-core@4.67.0

## 4.66.1

### Patch Changes

- 47d67aa: widget: add `data-munin-cookie-domain` so a conversation can be shared across sibling subdomains

  The session and visitor ids are kept in `localStorage` with a cookie fallback, and both were host-only — a chat started on `www.example.com` did not carry over to `app.example.com`. Setting `data-munin-cookie-domain=".example.com"` now writes the session + visitor cookies with that `Domain`, so both subdomains read the same ids and the anonymous thread is claimed when the visitor signs in on the app. The value must be a suffix of the page's host or it is ignored (a rejected `Domain` would silently break persistence). Default behavior is unchanged (host-only).

- Updated dependencies [d266e86]
- Updated dependencies [47d67aa]
  - @getmunin/backend-core@4.66.1

## 4.66.0

### Patch Changes

- fb104ce: fix(docs): use the real `mn_admin_` admin key prefix in MCP connect guides and setup placeholder (was the non-existent `mn_live_`)
- Updated dependencies [44a9d34]
- Updated dependencies [abeb2ef]
- Updated dependencies [37c95e9]
  - @getmunin/backend-core@4.66.0

## 4.65.0

### Patch Changes

- Updated dependencies [07f1d6e]
  - @getmunin/backend-core@4.65.0

## 4.64.0

### Patch Changes

- Updated dependencies [3387922]
- Updated dependencies [1823364]
  - @getmunin/backend-core@4.64.0

## 4.63.1

### Patch Changes

- Updated dependencies [8c8b89c]
  - @getmunin/backend-core@4.63.1

## 4.63.0

### Patch Changes

- Updated dependencies [cadc2c8]
- Updated dependencies [5902396]
- Updated dependencies [834138e]
  - @getmunin/backend-core@4.63.0

## 4.62.1

### Patch Changes

- @getmunin/backend-core@4.62.1

## 4.62.0

### Patch Changes

- Updated dependencies [73491b2]
- Updated dependencies [398077b]
- Updated dependencies [4d7d83a]
- Updated dependencies [5f7319d]
  - @getmunin/backend-core@4.62.0

## 4.61.1

### Patch Changes

- @getmunin/backend-core@4.61.1

## 4.61.0

### Patch Changes

- Updated dependencies [86bf3d0]
- Updated dependencies [f92d186]
- Updated dependencies [8e0d50e]
  - @getmunin/backend-core@4.61.0

## 4.60.0

### Patch Changes

- Updated dependencies [c713b77]
- Updated dependencies [84ee716]
- Updated dependencies [a393617]
- Updated dependencies [6719043]
  - @getmunin/backend-core@4.60.0

## 4.59.2

### Patch Changes

- Updated dependencies [0d4aef1]
- Updated dependencies [39443cb]
- Updated dependencies [6f941e1]
  - @getmunin/backend-core@4.59.2

## 4.59.1

### Patch Changes

- Updated dependencies [7c3fa39]
- Updated dependencies [1940b63]
- Updated dependencies [b8c162b]
  - @getmunin/backend-core@4.59.1

## 4.59.0

### Patch Changes

- Updated dependencies [2e3b87a]
- Updated dependencies [0fb358d]
  - @getmunin/backend-core@4.59.0

## 4.58.0

### Patch Changes

- Updated dependencies [cd6b338]
  - @getmunin/backend-core@4.58.0

## 4.57.1

### Patch Changes

- @getmunin/backend-core@4.57.1

## 4.57.0

### Patch Changes

- Updated dependencies [3ce6c5d]
- Updated dependencies [4c3a9f7]
  - @getmunin/backend-core@4.57.0

## 4.56.1

### Patch Changes

- @getmunin/backend-core@4.56.1

## 4.56.0

### Patch Changes

- Updated dependencies [2d69094]
  - @getmunin/backend-core@4.56.0

## 4.55.0

### Patch Changes

- @getmunin/backend-core@4.55.0

## 4.54.0

### Patch Changes

- @getmunin/backend-core@4.54.0

## 4.53.0

### Patch Changes

- Updated dependencies [c3a62e1]
- Updated dependencies [95f2983]
- Updated dependencies [82fef68]
  - @getmunin/backend-core@4.53.0

## 4.52.1

### Patch Changes

- 2669ca2: Fix the developer-portal docs on mobile. The decorative 320px sidebar-column fill (`.docs-body::before`) was painting an opaque stripe over the article on phones — `:has(.docs-side)` still matched the in-DOM sidebar even though it was `display:none` — leaving content clipped against the right edge. The stripe is now hidden below 880px, and each section's sidebar (REST endpoints, MCP tools, guides, skills) becomes a collapsible "Browse…" dropdown so in-section navigation works on mobile instead of disappearing.
  - @getmunin/backend-core@4.52.1

## 4.52.0

### Patch Changes

- Updated dependencies [72869c4]
- Updated dependencies [e0a87c0]
  - @getmunin/backend-core@4.52.0

## 4.51.4

### Patch Changes

- @getmunin/backend-core@4.51.4

## 4.51.3

### Patch Changes

- Updated dependencies [139d00e]
- Updated dependencies [0cc9260]
  - @getmunin/backend-core@4.51.3

## 4.51.2

### Patch Changes

- Updated dependencies [657b2bf]
  - @getmunin/backend-core@4.51.2

## 4.51.1

### Patch Changes

- @getmunin/backend-core@4.51.1

## 4.51.0

### Patch Changes

- Updated dependencies [7ea516e]
  - @getmunin/backend-core@4.51.0

## 4.50.1

### Patch Changes

- Updated dependencies [d612e6a]
  - @getmunin/backend-core@4.50.1

## 4.50.0

### Patch Changes

- Updated dependencies [3dafe87]
- Updated dependencies [3f034de]
  - @getmunin/backend-core@4.50.0

## 4.49.0

### Patch Changes

- Updated dependencies [2b8fd7d]
- Updated dependencies [38f4775]
- Updated dependencies [f13f5c5]
  - @getmunin/backend-core@4.49.0

## 4.48.0

### Patch Changes

- Updated dependencies [dc70c67]
  - @getmunin/backend-core@4.48.0

## 4.47.0

### Patch Changes

- Updated dependencies [4b889cf]
- Updated dependencies [448953f]
  - @getmunin/backend-core@4.47.0

## 4.46.0

### Patch Changes

- Updated dependencies [bfb850e]
- Updated dependencies [1892d75]
  - @getmunin/backend-core@4.46.0

## 4.45.1

### Patch Changes

- @getmunin/backend-core@4.45.1

## 4.45.0

### Patch Changes

- Updated dependencies [c1b4b58]
  - @getmunin/backend-core@4.45.0

## 4.44.1

### Patch Changes

- Updated dependencies [ea18794]
  - @getmunin/backend-core@4.44.1

## 4.44.0

### Patch Changes

- Updated dependencies [10ae30e]
- Updated dependencies [10ae30e]
- Updated dependencies [70d50ed]
  - @getmunin/backend-core@4.44.0

## 4.43.2

### Patch Changes

- @getmunin/backend-core@4.43.2

## 4.43.1

### Patch Changes

- @getmunin/backend-core@4.43.1

## 4.43.0

### Minor Changes

- d3c5d6f: Three new skill markdown surfaces aimed at coding agents wiring a fresh frontend (Lovable, Bolt, Replit, v0, Cursor, Claude Code) to a Munin tenant:
  - **`skill://playbooks/frontend-integration`** — end-to-end playbook covering the chat widget embed, analytics tracker embed, and live CMS delivery in one pass. Codifies the failures every coding agent currently hits cold: wrong API host (`munin.app` vs `api.getmunin.com`), legacy `/embed/widget.js` path, missing `data-munin-host` / `data-widget-key` / `data-channel-id` attributes, `originAllowlist` mis-set for preview origins, and the `Access to fetch … blocked by CORS policy` on `/v1/cms/*` that only resolves via server-side proxying. Resolves the host via `NEXT_PUBLIC_API_URL` / `VITE_API_URL` / etc. with per-framework table; explicit about empty-allowlist semantics under `MUNIN_WIDGET_REQUIRE_ALLOWLIST` / `MUNIN_TRACKER_REQUIRE_ALLOWLIST` (open-by-default in OSS dev, fail-closed in prod when set).
  - **`skill://webhooks/subscribe-to-events`** — first markdown skill for the webhooks module. Walks through event-type selection, signed receiver implementation (HMAC-SHA256 verification with constant-time compare, raw-body capture per framework), idempotency via `x-munin-delivery-id`, 15s ack budget, and `webhooks_list_deliveries` for audit. Common patterns include forwarding `conversation.message.sent` into a widget UI over your own SSE/WebSocket, rebuilding a static site on `cms.entry.published`, and Slack-on-`crm.deal.stage_changed`.
  - **`skill://cms/design-collection`** — the missing prequel to `migrate-content` and `publish-entry`. Catalogues all 14 field types with editor/storage shapes, walks through localization decisions, field-order-as-render-order, the two-pass setup for circular references, and the lossy semantics of `cms_update_collection` (drop = data orphaned but preserved in jsonb; rename = catastrophic without manual migration). Includes archetype sketches for blog, author, product, FAQ, and landing-page section collections.

  Docs renderer (`@getmunin/docs-pages`):
  - Enable `remark-gfm` so skill markdown tables and other GitHub-flavored syntax render correctly. Previously pipe-tables in `track-website-traffic.md` and the new skills collapsed into single paragraphs.
  - New `renderSkillContent` helper substitutes `{{API_URL}}` in skill markdown with `NEXT_PUBLIC_API_URL` (falls back to `http://localhost:3001` for OSS dev). Lets prose show the live host while preserving `${API_URL}` inside real JS template literals in code samples.

### Patch Changes

- Updated dependencies [3858d3e]
- Updated dependencies [d3c5d6f]
  - @getmunin/backend-core@4.43.0

## 4.42.0

### Patch Changes

- Updated dependencies [15d6ed4]
  - @getmunin/backend-core@4.42.0

## 4.41.1

### Patch Changes

- Updated dependencies [360b7d4]
- Updated dependencies [e9ec27d]
  - @getmunin/backend-core@4.41.1

## 4.41.0

### Patch Changes

- Updated dependencies [145dbd9]
  - @getmunin/backend-core@4.41.0

## 4.40.4

### Patch Changes

- Updated dependencies [335d67f]
- Updated dependencies [ed2161a]
  - @getmunin/backend-core@4.40.4

## 4.40.3

### Patch Changes

- Updated dependencies [1fe3019]
- Updated dependencies [1fe3019]
  - @getmunin/backend-core@4.40.3

## 4.40.2

### Patch Changes

- @getmunin/backend-core@4.40.2

## 4.40.1

### Patch Changes

- Updated dependencies [706d8c9]
- Updated dependencies [09c75ea]
  - @getmunin/backend-core@4.40.1

## 4.40.0

### Patch Changes

- Updated dependencies [547a97b]
- Updated dependencies [e166c78]
- Updated dependencies [8e4dee8]
- Updated dependencies [f8e82f2]
- Updated dependencies [67c91c3]
- Updated dependencies [014b431]
  - @getmunin/backend-core@4.40.0

## 4.39.0

### Patch Changes

- dcd8a6b: Restore list bullets inside `.docs .markdown` (Tailwind preflight in `apps/web` was zeroing out `list-style` on every `<ul>`/`<ol>`, leaving skill articles' list items as a mysteriously indented block with no marker). Now `disc` for unordered and `decimal` for ordered.

  Also moves inline `<code>` and `<pre>` backgrounds from `--docs-page` (the bone/beige page background) to `--docs-card` (paper white), so code reads distinctly against the article body in both light and dark mode.

- Updated dependencies [1b757bc]
  - @getmunin/backend-core@4.39.0

## 4.38.0

### Patch Changes

- Updated dependencies [0110a7e]
  - @getmunin/backend-core@4.38.0

## 4.37.0

### Patch Changes

- Updated dependencies [bb39ece]
- Updated dependencies [8e88ac1]
  - @getmunin/backend-core@4.37.0

## 4.36.0

### Patch Changes

- Updated dependencies [c3feb08]
- Updated dependencies [15796b9]
- Updated dependencies [584420d]
- Updated dependencies [c10c12e]
- Updated dependencies [de1b520]
  - @getmunin/backend-core@4.36.0

## 4.35.0

### Patch Changes

- Updated dependencies [73320e2]
- Updated dependencies [b502fe6]
  - @getmunin/backend-core@4.35.0

## 4.34.0

### Patch Changes

- Updated dependencies [290472e]
  - @getmunin/backend-core@4.34.0

## 4.33.0

### Patch Changes

- Updated dependencies [9042f0e]
  - @getmunin/backend-core@4.33.0

## 4.32.0

### Patch Changes

- Updated dependencies [bd8cd79]
- Updated dependencies [03d62af]
  - @getmunin/backend-core@4.32.0

## 4.31.0

### Patch Changes

- Updated dependencies [8b270d4]
  - @getmunin/backend-core@4.31.0

## 4.30.0

### Patch Changes

- @getmunin/backend-core@4.30.0

## 4.29.2

### Patch Changes

- @getmunin/backend-core@4.29.2

## 4.29.1

### Patch Changes

- Updated dependencies [84b988d]
- Updated dependencies [84b988d]
  - @getmunin/backend-core@4.29.1

## 4.29.0

### Patch Changes

- Updated dependencies [bc0d601]
  - @getmunin/backend-core@4.29.0

## 4.28.0

### Patch Changes

- Updated dependencies [7436b8c]
- Updated dependencies [4e09934]
  - @getmunin/backend-core@4.28.0

## 4.27.1

### Patch Changes

- @getmunin/backend-core@4.27.1

## 4.27.0

### Minor Changes

- b46a41c: Rename agent recipes to role/task-shaped names that match how teams already describe the work: Lead Enricher → **Lead Research**, Lead Scorer → **Lead Scoring**, Bug Spotter → **Bug Triage**, Renewal Watcher → **Renewal Watch**, Win-Back Agent → **Win-Back**, Outreach Drafter → **SDR**. Recipe slugs in `packages/docs-pages/src/guides/` follow (e.g. `recipe-bug-spotter` → `recipe-bug-triage`, `recipe-outreach-drafter` → `recipe-sdr`); `dashboard-pages` `RECIPES` data updated to match. Cloud-side dependants need a coordinated bump of `@getmunin/docs-pages` to pick up the new exports.

  Add two client guides: **Connect Hermes Agent** (Nous Research) and **Connect OpenClaw**, each with config snippets verified against the upstream MCP reference docs and the standard mint-key / verify / scope flow. Sort the Recipes and Clients categories alphabetically in `guidesByCategory()` so the sidebar and overview grid stay predictable as the library grows.

  Tighten cloud landing-page copy and tool chips to match the actual recipes: drop the non-existent `task://web/scrape-website` chip from Lead Research; fix Bug Triage's italic ("hiding in conversations", not "tickets") and body (filed as internal notes via `conv_send_message`, not "structured proposals"); soften Renewal Watch's body ("account signals" rather than a fabricated "usage + sentiment + open issues"); fill in tool chips that were omitted (Lead Scoring, Renewal Watch, Event Follow-up, SDR, Conversation Distiller).

  When the AI provider is unreachable on a brand-new conversation, the runtime now posts a generic hardcoded greeting (`"Hi, what can we do for you?"`) instead of escalating to a human — there is nothing for an operator to reply to before the visitor has said anything. The handover fallback path is unchanged for visitor replies: those still escalate with `"I'm having trouble responding right now. A teammate will follow up shortly."` (the trailing `"Thanks for your message —"` opener was dropped — the lead-in doesn't fit a turn where the visitor hasn't messaged us yet).

### Patch Changes

- Updated dependencies [ee1098c]
- Updated dependencies [489b65c]
- Updated dependencies [2605e0f]
- Updated dependencies [524a812]
- Updated dependencies [6c585ba]
  - @getmunin/backend-core@4.27.0

## 4.26.0

### Minor Changes

- 5d27a9b: docs: refresh agent-recipe library

  Replace recipes that the built-in curator already runs automatically (KB Curator → `skill://kb/review-content` weekly; CRM Deduper → `skill://crm/clean-contact-data` weekly) with four BYO-agent recipes that don't overlap with the auto-scheduler: Lead Enricher (event-driven), Lead Scorer (weekly), Win-Back Agent (weekly), and Event Follow-up (on-demand). Rename Content Marketer → Conversation Distiller and broaden its scope beyond FAQs to cover any recurring theme in conversations (questions, complaints, feature asks).

  Surfaces affected: `guides/_lib/guides.ts` registry, new `guides/recipe-{lead-enricher,lead-scorer,conversation-distiller,win-back,event-followup}/page.tsx`, and exports in `index.ts`. Orphan source pages for kb-curator / crm-deduper / content-marketer are removed.

### Patch Changes

- @getmunin/backend-core@4.26.0

## 4.25.0

### Patch Changes

- Updated dependencies [33b6613]
- Updated dependencies [7ddf932]
  - @getmunin/backend-core@4.25.0

## 4.24.3

### Patch Changes

- Updated dependencies [622745a]
  - @getmunin/backend-core@4.24.3

## 4.24.2

### Patch Changes

- Updated dependencies [b8da5b6]
  - @getmunin/backend-core@4.24.2

## 4.24.1

### Patch Changes

- @getmunin/backend-core@4.24.1

## 4.24.0

### Patch Changes

- Updated dependencies [e095d61]
- Updated dependencies [bbfc677]
  - @getmunin/backend-core@4.24.0

## 4.23.5

### Patch Changes

- @getmunin/backend-core@4.23.5

## 4.23.4

### Patch Changes

- Updated dependencies [6dfabd2]
  - @getmunin/backend-core@4.23.4

## 4.23.3

### Patch Changes

- @getmunin/backend-core@4.23.3

## 4.23.2

### Patch Changes

- Updated dependencies [377e87d]
- Updated dependencies [f0e5389]
  - @getmunin/backend-core@4.23.2

## 4.23.1

### Patch Changes

- Updated dependencies [1f1a139]
  - @getmunin/backend-core@4.23.1

## 4.23.0

### Patch Changes

- Updated dependencies [2dd56ef]
- Updated dependencies [31f5346]
  - @getmunin/backend-core@4.23.0

## 4.22.0

### Patch Changes

- Updated dependencies [6b4276d]
  - @getmunin/backend-core@4.22.0

## 4.21.0

### Patch Changes

- Updated dependencies [cc45f6c]
  - @getmunin/backend-core@4.21.0

## 4.20.0

### Patch Changes

- Updated dependencies [cedba8d]
- Updated dependencies [75ad065]
  - @getmunin/backend-core@4.20.0

## 4.19.4

### Patch Changes

- Updated dependencies [aa30308]
  - @getmunin/backend-core@4.19.4

## 4.19.3

### Patch Changes

- @getmunin/backend-core@4.19.3

## 4.19.2

### Patch Changes

- dfae814: Align `@getmunin/docs-pages` version with the rest of the fixed-group public packages and add it to the changesets `fixed` set so future releases keep all OSS package versions in lockstep.
  - @getmunin/backend-core@4.19.2

## 1.3.2

### Patch Changes

- @getmunin/backend-core@4.19.1

## 1.3.1

### Patch Changes

- Updated dependencies [0501880]
  - @getmunin/backend-core@4.19.0

## 1.3.0

### Minor Changes

- a0d31d7: Collapse the public URL surface to three vars, drop the path rewriter,
  and split MCP from auth.
  - Rename Nest mount `/api/v1` → `/v1` everywhere (controllers, OpenAPI
    spec, frontend calls, docs, skills, tests, fixtures). External and
    internal paths are now identical, so the `MUNIN_API_URL` rewriter
    branch is gone.
  - Rename env var `MUNIN_MCP_URL` → `NEXT_PUBLIC_MCP_URL`. Node still
    reads it on the backend; the `NEXT_PUBLIC_` prefix lets the dashboard
    inline the canonical MCP URL into the bundle at build time.
  - New env var `NEXT_PUBLIC_AUTH_URL` carries the OAuth issuer / auth
    callback host. Backend uses it as BetterAuth `baseURL` (falling back
    to `NEXT_PUBLIC_MCP_URL` origin when unset). Cloud points this at
    `api.getmunin.com` so Google sign-in callbacks live on the
    user-facing host instead of `mcp.*`.
  - Drop `MUNIN_API_URL`, `MUNIN_AUTH_URL`, `MUNIN_BASE_URL` — all
    collapsed into the three `NEXT_PUBLIC_*` vars above.
  - `oauth.constants.ts`: `authorizationServerUrl()` now reads
    `NEXT_PUBLIC_AUTH_URL` (with the same fallback). Drop the unused
    `apiExternalUrl()` helper. Drop ornamental doc comments.
  - `bootstrap-app.ts` `publicUrlRewriteMiddleware` simplified to MCP-only.
  - `docs-pages`: new guides `connect-claude`, `connect-chatgpt`,
    `connect-gemini` under a new `clients` category. MCP overview links
    to them. Docs cURL examples derive `/v1` from `NEXT_PUBLIC_API_URL`.
    REST sidebar/section headings prettified via the new `prettifyTag()`
    helper. The hamburger menu and stale `MCP_SETUPS` cloud-host
    fallbacks are gone.
  - `dashboard-pages`: dashboard MCP-setup card uses runtime fetch +
    env-derived defaults so OSS dev sees localhost URLs (no cloud-host
    flash), and cloud sees the real subdomain.
  - Dark mode follows the OS via Tailwind `darkMode: 'media'` and
    `@media (prefers-color-scheme: dark)` blocks — no flip-the-class
    script, no FOUC.
  - Sticky docs header + sidebar use a `--docs-stuck-h` CSS var measured
    by a `ResizeObserver`, so the header height matches the sidebar's
    `top` offset regardless of viewport. Sidebar background extended to
    full body height via a `:has()` pseudo-element.

  No production users yet, so no migration shim — set the new env vars
  on first deploy.

### Patch Changes

- Updated dependencies [a0d31d7]
  - @getmunin/backend-core@4.18.0

## 1.2.0

### Minor Changes

- f1cff47: Update Next.js to 16.2.6, React to 19.2.6, next-intl to 4.12.0, move
  `apps/web` fully to Turbopack, and clear the `pnpm audit` finding for `qs`
  via a workspace override.

  Notes on the Next 16 upgrade:
  - The root layout now lives at `app/[locale]/layout.tsx` (the empty
    `app/layout.tsx` shim is gone). The locale layout retains the standard
    `setRequestLocale` + `NextIntlClientProvider` setup; `force-dynamic` is
    set at the locale layout so every route SSRs at request time.
  - Cache Components / `experimental.rootParams` are **not** enabled. The
    Next 16 cacheComponents model interacts badly with next-intl's client
    hooks (open tracker amannn/next-intl#1493) — once next-intl supports it
    natively, the locale layout can switch to `await connection()` inside a
    `<Suspense>` boundary and recover Partial Prerender.
  - `middleware.ts` → `proxy.ts` (Next 16 rename).
  - `next.config.mjs` swaps the custom `webpack:` hook for a `turbopack:`
    block. Both `next dev` and `next build` run on Turbopack. The
    `resolveAlias` entry redirects `tw-animate-css` to its concrete CSS
    file because the package only declares the `style` export condition,
    which Turbopack does not honour.
  - TypeScript source across the workspace now uses `.ts`/`.tsx`
    extensions in relative imports (replacing the previous NodeNext
    `.js` convention). The `packages/tsconfig/base.json` enables
    `allowImportingTsExtensions` + `rewriteRelativeImportExtensions`, so
    tsc still emits `.js` extensions in compiled `dist/` output for Node
    ESM consumers. This closes the Turbopack gap from
    vercel/next.js#82945 without waiting on an upstream extensionAlias
    implementation.
  - `packages/dashboard-pages` and `packages/docs-pages` set
    `declaration: false` in their tsconfigs to silence TS2742 portability
    warnings from next-intl's destructured re-exports — these packages ship
    source (`"main": "./src/index.ts"`), so declarations were never emitted
    anyway.
  - Root `package.json` adds two `pnpm.overrides` entries:
    - `qs >= 6.15.2` — clears the moderate transitive vulnerability that
      reached the workspace through `supertest → superagent → qs`.
    - `next-intl ^4.12.0` — forces a single resolved version across the
      workspace. Without this, the loose peer-dep range (`^4.0.0`) on
      `@getmunin/dashboard-pages` and `@getmunin/docs-pages` let pnpm keep
      older copies of next-intl alongside the bumped one in `apps/web`,
      producing two distinct React contexts so `useTranslations` in
      dashboard/docs client components could not find the
      `NextIntlClientProvider` set up by the locale layout.

### Patch Changes

- @getmunin/backend-core@4.17.0

## 1.1.2

### Patch Changes

- Updated dependencies [7e16468]
  - @getmunin/backend-core@4.16.0

## 1.1.1

### Patch Changes

- Updated dependencies [d8ed4f6]
  - @getmunin/backend-core@4.15.0

## 1.1.0

### Minor Changes

- 1fe1031: Make public-facing URLs configurable instead of hardcoding `api.munin.eu` / `docs.getmunin.com`.
  - `packages/docs-pages/src/page.tsx` and `_components/rest-endpoint.tsx`: the example `curl` URL is built from `process.env.NEXT_PUBLIC_API_URL` (defaulting to `http://localhost:3001`), matching the existing pattern in `guides/chat-widget/page.tsx`.
  - `packages/backend-core/scripts/generate-openapi.ts`: the OpenAPI spec's `servers[0]` is built from `MUNIN_OPENAPI_SERVER_URL` / `MUNIN_OPENAPI_SERVER_DESCRIPTION` (defaulting to `http://localhost:3001` / `local dev`). Cloud deploys set these at build time to render docs against the right host.
  - `packages/dashboard-pages/src/data/mcp-setups.ts`: `buildMcpSetups` takes an optional second `docsHost` argument; `MCP_SETUPS` keeps using the cloud-prod default. `get-started.tsx` reads `process.env.NEXT_PUBLIC_DOCS_URL` so dev points at `docs.dev.getmunin.com` and prod at `docs.getmunin.com`.

  Brand-attribution links (`getmunin.com` in the chat-widget "Powered by" footer, the web-crawler User-Agent) stay hardcoded — they identify Munin itself, not the deployment.

### Patch Changes

- Updated dependencies [1fe1031]
  - @getmunin/backend-core@4.14.0

## 1.0.14

### Patch Changes

- Updated dependencies [7977f92]
  - @getmunin/backend-core@4.13.0

## 1.0.13

### Patch Changes

- Updated dependencies [458b548]
  - @getmunin/backend-core@4.12.0

## 1.0.12

### Patch Changes

- Updated dependencies [2f2eff8]
  - @getmunin/backend-core@4.11.0

## 1.0.11

### Patch Changes

- Updated dependencies [024a314]
  - @getmunin/backend-core@4.10.0

## 1.0.10

### Patch Changes

- @getmunin/backend-core@4.9.0

## 1.0.9

### Patch Changes

- Updated dependencies [7c9a3d3]
- Updated dependencies [0a0e2a1]
  - @getmunin/backend-core@4.8.0

## 1.0.8

### Patch Changes

- Updated dependencies [8c79922]
  - @getmunin/backend-core@4.7.1

## 1.0.7

### Patch Changes

- Updated dependencies [5108510]
  - @getmunin/backend-core@4.7.0

## 1.0.6

### Patch Changes

- Updated dependencies [04edb03]
- Updated dependencies [afcf3a1]
  - @getmunin/backend-core@4.6.1

## 1.0.5

### Patch Changes

- Updated dependencies [b770bce]
  - @getmunin/backend-core@4.6.0

## 1.0.4

### Patch Changes

- Updated dependencies [8d6b8b9]
  - @getmunin/backend-core@4.5.1

## 1.0.3

### Patch Changes

- Updated dependencies [9367ac8]
  - @getmunin/backend-core@4.5.0

## 1.0.2

### Patch Changes

- @getmunin/backend-core@4.4.1

## 1.0.1

### Patch Changes

- @getmunin/backend-core@4.4.0

## 1.0.0

### Major Changes

- 21a8189: Introduce `@getmunin/docs-pages`: lifts the developer-portal routes (`/docs`, `/docs/rest`, `/docs/mcp`, `/docs/skills`, `/docs/guides`) out of `apps/web` into a shared package so munin-cloud can mount the same docs under its own auth/header chrome. The OSS `apps/web/app/[locale]/docs/*` routes are now thin one-liner shells that re-export from the package.

  `@getmunin/backend-core` now publishes the OpenAPI spec and docs fixtures (mcp-tools.json, skills.json) via package subpath exports (`@getmunin/backend-core/openapi.json`, `@getmunin/backend-core/docs-fixtures/*`) so downstream consumers can read them at build time.

  Dashboard: removes the CONV pill from the Last conversations rows — the conversation rows in that section are conversations by definition; the pill was redundant.

### Patch Changes

- Updated dependencies [21a8189]
- Updated dependencies [21a8189]
  - @getmunin/backend-core@4.3.0
