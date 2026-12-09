---
'@getmunin/backend-core': minor
'@getmunin/dashboard-pages': minor
'@getmunin/db': patch
---

Adds a read-only **Contacts** tab to the admin console, for owners and admins, placed before Content.

- **Directory**: every contact with search across name, email, phone, title and company, filters for segment, reachability, whose turn it is and company, and sorting by last updated, last contacted or name. Merged duplicates are hidden. Each row shows who is waiting and any reachability problem.
- **Profile**: what we know about the person. Status pills for reachability (can be contacted, missing consent, unsubscribed, do not contact, email bouncing) and for whose turn it is, the next move, key figures, the AI summary, drafts waiting for approval, company and colleagues, journeys, deals, segments, consent and custom fields. A pending merge proposal shows as a notice, and opening a merged duplicate points to the contact that was kept.
- **Timeline**: fourteen kinds of activity grouped by day, filtered on the server by who acted (the contact, the team or the system), keyset-paged.
- **Orders and bookings**: read live from the org's commerce and bookings connections, five per connection, with a failing connection kept to its own group. Nothing is stored, and a caller without `commerce:read` or `bookings:read` never sees that domain.
- **Links between surfaces**: contact names link to the profile from Conversations, Review and Journeys. The conversation header offers the contact profile, or "Add as contact" when the sender is not in the CRM. A profile's "All conversations" opens Conversations filtered to that person.

The list, the open profile and its timeline update live when an agent changes the contact, logs activity, proposes a merge or a conversation moves.

Backed by new `/v1` routes, each a thin wrapper over a service method: `GET /v1/crm/contacts`, `/:id`, `/:id/timeline`, `/:id/records` and `POST /v1/crm/contacts/from-conversation`. `GET /v1/conversations` and `/v1/conversations/queue` take a `contactId` filter. A missing contact answers a 404 with a translatable code.

Agents get a new read-only tool, `crm_get_contact_timeline`, with the `skill://crm/review-contact-history` skill, and `conv_get_conversation` now returns `crmContactId`. `crm_search_contacts` matches `%` and `_` literally instead of as wildcards.

Migration `0146_contact_email_match_indexes` adds `lower(email)` indexes on `crm_contacts` and `conv_contacts` and a phone index on `conv_contacts` for matching conversations to contacts.
