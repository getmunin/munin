---
'@getmunin/backend-core': patch
---

Move the parts of the Slack operator bridge that are not Slack-specific into a shared `operator-bridge` module: the conversation and message snapshot types, the mirrored event list, delivery ordering for message events, and the reader that loads a conversation, its authors and its claim state. Slack behaves exactly as before. This prepares for a second operator bridge (Microsoft Teams) that mirrors conversations the same way.
