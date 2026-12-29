---
'@getmunin/types': minor
'@getmunin/agent-runtime': minor
'@getmunin/agent-host': minor
'@getmunin/backend-core': minor
---

Background agent jobs use far fewer model tokens.

- The weekly knowledge-base, contact clean-up and first-touch passes are only queued for organizations that have something new to process. The knowledge-base pass now names the conversations to review: ones where a person answered in the last 7 days and no earlier pass, pending candidate or decision covers that answer. A handover that was closed without a human answer, or answered with an unedited draft, is no longer reviewed. One pass covers at most 10 conversations; the server logs how many it left out.
- Setting a topic and title, and extracting a contact when a conversation closes, start with the conversation already loaded and stop as soon as their writes succeed, so they usually need one model call instead of several.
- Background jobs read a compact version of a conversation, without delivery state, repeated ids and empty fields. `conv_get_conversation` returns the same result as before to every other caller.
