---
"@getmunin/backend-core": patch
---

Webhooks, outgoing messages and mailbox checks now run for several organizations at a time, and each organization has a limited share of every round. A slow webhook receiver or mail server no longer holds back deliveries for other organizations. Connections to SMTP and IMAP servers also have a time limit. When a mailbox is slow, the messages already downloaded are stored and the rest are fetched in the next check.
