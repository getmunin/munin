---
'@getmunin/docs-pages': minor
---

Bring the developer portal onto the Threll 2.0 design.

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
