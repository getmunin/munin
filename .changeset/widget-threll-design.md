---
'@getmunin/chat-widget': minor
'@getmunin/backend-core': minor
'@getmunin/docs-pages': minor
---

Bring the chat widget onto the Threll 2.0 design the dashboard uses.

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
