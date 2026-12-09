---
'@getmunin/backend-core': minor
'@getmunin/dashboard-pages': minor
---

Adds a read-only **Content** tab to the admin console, for owners and admins, with three views:

- **Knowledge base**: browse documents by space, with a count per space, and read each document rendered as Markdown. The curation inbox stays hidden. The agent's own configuration documents are shown under their own heading and marked as configuration.
- **CMS**: browse entries by collection, status and locale, with counts. Read every field and switch between translations of the same entry.
- **Media**: a grid of CMS files with thumbnails and a usage count. Each file shows a preview, its sizes, alt text and the entries that use it.

Both lists can be searched, including by part of a word, which the English full-text index alone misses. Document and entry panes have a history tab that compares each stored version with the one before. Lists, counts and the open item update live when an agent changes knowledge or CMS content.

Backed by new read-only `/v1` routes, each a thin wrapper over a service method: `/v1/kb/spaces/summary`, `/v1/kb/documents` (+ `/search`, `/:id/versions[/:version]`), `/v1/cms/collections`, `/v1/cms/entries` (+ `/search`, `/:id`, `/:id/versions[/:version]`) and `/v1/cms/assets[/:id]`. Lists are keyset-paged. A missing item answers a 404 with a translatable code.

One change reaches agents too: `kb_search`, `cms_search_entries` and the public CMS delivery search now fall back to full-text results when the embedding provider fails, instead of answering 500. The response shape is unchanged.
