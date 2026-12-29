---
'@getmunin/backend-core': patch
---

The realtime connection now checks the shape of each message it receives and ignores ones it does not recognise. Errors while handling a message, or in the lookups behind typing and widget events, are logged instead of left unhandled. Upgrade requests for paths other than `/v1/realtime` are closed.
