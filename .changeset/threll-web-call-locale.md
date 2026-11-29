---
"@getmunin/backend-core": patch
---

A voice call started from the chat widget on a Threll voice channel now tells Threll the widget's language. Munin sends it as `locale` when it creates the Threll web call, so Threll's own voice-agent instructions ask for that language, give the date in it, and recognise speech in it. Before, only Munin's prompt text named the widget's language, so a Swedish or Danish widget could get a prompt from Threll asking for Norwegian. Widgets without a language are unchanged: Threll uses the worker's language. Vapi channels are unchanged.
