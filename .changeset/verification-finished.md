---
'@getmunin/types': minor
'@getmunin/agent-runtime': minor
'@getmunin/agent-host': minor
'@getmunin/backend-core': minor
'@getmunin/dashboard-pages': minor
'@getmunin/docs-pages': patch
---

A custom MCP server can tell Munin that the customer has finished verifying, and the agent answers the original question without waiting for a new message. The identity assertion carries a `verification_callback` token for the conversation, valid for 48 hours. The server sends it to `POST /v1/public/connectors/verification-finished` once the customer is verified.

Munin adds a note to the conversation, reopens it if it was closed, and lets the agent look the question up again. The server's tool still decides whether the customer is verified. A repeated callback does nothing. Drafts, handover and conversations a person has taken over work as before. New event: `conversation.verification_finished`.
