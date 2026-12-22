---
'@getmunin/types': minor
'@getmunin/agent-runtime': minor
'@getmunin/agent-host': minor
'@getmunin/backend-core': minor
'@getmunin/chat-widget': minor
'@getmunin/dashboard-pages': minor
'@getmunin/docs-pages': patch
---

A custom MCP server can now ask the customer to verify who they are. When a tool result says `verification_required` and carries a link, Munin shows it as a button under the agent's reply in the chat widget and in email, and as a plain link in SMS and in the text part of an email. The label is written in the customer's language.

The link is only used when it is `https` on the same host as the connection, and it is kept out of what the model reads. A reply that waits for approval keeps its button. The inbox shows that the draft has one, and a draft whose link has expired can no longer be sent.
