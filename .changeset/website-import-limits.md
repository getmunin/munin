---
"@getmunin/agent-runtime": patch
---

Website import reads each page in a separate worker with a time and memory limit. A page that takes too long is skipped and the import goes on with the next one. Each sitemap is read once, at most 15 sitemaps are fetched per import, and an import stops reading new pages after five minutes.
