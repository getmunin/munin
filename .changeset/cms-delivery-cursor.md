---
'@getmunin/backend-core': minor
---

The public CMS list endpoint can now be paged to the end. `GET /v1/cms/{orgId}/{collection}` returns `nextCursor`: pass it back as `cursor` to get the next page, until it is `null`. A cursor that is not valid gives a 400.

A page still holds at most 100 entries, also when `limit` asks for more. Before, nothing in the response told a site that the list had been cut, so once a collection passed 100 published entries in a locale the oldest ones disappeared from sitemaps and archives. The existing `before` parameter still works, but it skips entries published at the same moment as the last one on the page; `cursor` does not.

Entries published at the same moment now come in a fixed order.
