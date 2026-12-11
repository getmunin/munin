---
'@getmunin/dashboard-pages': minor
---

The dashboard header now shows the organization's own logo, and the whole brand pill is one control.

- New `BrandPill`, `BrandPillContent`, `brandPillClassName` and `OrgLogo` exports. The pill is 40px tall with the logo at 24px and 8px of room on every side; hover tints the whole pill, an open state turns it white with a hairline outline, and keyboard focus rings the whole pill. `OrgLogo` draws an uploaded logo whole on a white circle, so square, wide and transparent-dark logos all read in both themes, and falls back to the Munin raven (or the org's initial with `fallback="initial"`).
- `DashboardShell` and `ConsoleShell` take `orgLogoUrl`, shown in the default pill and the phone menu sheet in place of the raven when the org has uploaded a logo, and `brandSlot`, which replaces the entire pill so a host can make the whole pill its own trigger (Munin Cloud's org switcher). `leftSlot` / `headSlot` keep their old rendering.
- `ActiveMembership` carries the `logoUrl` that `/v1/me/memberships` already returns, including in the server-read dashboard bootstrap.
- `invalidateActiveMembershipCache()` now refetches every mounted reader, and uploading or removing the logo calls it, so a new logo or org name reaches the header without a reload. `subscribeActiveMembership` is exported for hosts that keep their own membership list.
