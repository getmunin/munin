---
"@getmunin/agent-host": patch
"@getmunin/dashboard-pages": patch
---

Checking an AI provider's address and key now stops after eight seconds, and so does fetching its model list. Only one provider change is checked at a time for each organization. A second one sent meanwhile gets a message asking to try again.
