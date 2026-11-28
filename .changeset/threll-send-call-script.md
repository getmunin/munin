---
"@getmunin/backend-core": patch
---

Calls through a Threll voice channel now keep Threll's standard voice-agent instructions. Munin used to send the voice prompt to Threll as `instructions`, which replaces Threll's whole prompt, so calls lost the worker's name, today's date and time, and Threll's rules for switching language, hanging up and reading out numbers. Munin now sends the same text as `callScript`, both in the `call.worker_request` webhook response for phone calls and when the chat widget starts a Threll web call. Threll uses it in place of the worker's own call script and wraps it in its standard instructions.

This needs a Threll release that reads `callScript`. Until then, Threll ignores the field and calls use the worker's own call script. Vapi channels are unchanged.

`skill://conv/setup-voice-sms-channel` now explains how Threll and Vapi each use the `agent-runtime` voice documents.
