---
'@getmunin/backend-core': minor
'@getmunin/dashboard-pages': minor
---

Usage key figures now open detail pages. AI tokens, MCP and API calls, and latency each get a subpage under Settings → Usage with a day-by-day chart, a period switch (this month, last 7 days, last 30 days) and a ranking table. Clicking a day narrows the table to that day, and the period, day and tab live in the URL so a view can be linked.

- AI tokens are split by source: replies in conversations, background jobs, journey steps and website import, ranked per job URI. Tokens the meter recorded that no job or sent reply accounts for (for example translations) show as "Not attributed", so the parts always add up to the key figure.
- Calls rank tools, API endpoints (ids collapsed to `:id`) and agents, with error counts and an error rate. MCP calls from OAuth connectors count as agent calls; dashboard clicks do not.
- Latency shows the median and 95th percentile per day, and per tool and per agent, slowest first.
- The Conversations key figure links to the inbox.

New control-plane endpoints: `GET /v1/usage/ai-tokens`, `GET /v1/usage/calls` and `GET /v1/usage/latency`, each taking `period` and an optional `day`.
