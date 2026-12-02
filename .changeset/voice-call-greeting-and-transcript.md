---
"@getmunin/backend-core": patch
---

Widget voice calls no longer leave a stray chat greeting or empty transcript bubbles behind.

- A conversation started for a voice call no longer gets the chat agent's opening greeting. Starting a voice session stamps `voiceRequestedAt` on the conversation, and a greeting posted after that is refused as `greet_superseded`, the same as when the visitor has already written. Before, a call started through `mn.widget.call()` began straight away while the chat agent was still composing its greeting, so the chat showed two greetings once the call ended.
- Voice turns still waiting on transcription (`voicePending`) are left out of the widget's message list, and when Threll delivers the final text the message's `ingested_at` moves forward. Before, the widget drew an empty bubble for each caller turn and never updated it because the revised message stayed behind the widget's cursor, so the caller's words only appeared after a reload.
