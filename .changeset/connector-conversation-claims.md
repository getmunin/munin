---
'@getmunin/backend-core': minor
'@getmunin/docs-pages': patch
---

The signed `X-Munin-Identity` assertion sent to custom MCP servers now says which conversation a call belongs to and who wrote the latest message. `conversation_id` and `channel` are set on every call made from a conversation. `sender_auth` (`pass` or `unknown`) and `sender_email` describe the customer's latest turn on channels that record a sender check.

A server that verifies customers itself can tie that verification to the conversation, and notice when someone else replies in an email thread: `email` still names the customer the thread belongs to, while `sender_email` names who actually wrote. When the identity is withheld, the conversation is still named but both sender claims are left out. Existing claims are unchanged.
