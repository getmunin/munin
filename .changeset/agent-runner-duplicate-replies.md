---
'@getmunin/agent-host': patch
'@getmunin/backend-core': patch
---

Stop the built-in agent from greeting or replying several times in one chat.

After a database outage, the agent host's 30-second reconcile kept firing while the first one was still waiting on the database. Once the database came back, every queued reconcile started a runner for the same organization, and a runner that was replaced was never unsubscribed. Each copy shares the replica's runner identity, so all of them passed the conversation claim and answered: a widget visitor saw the opening greeting up to five times, and sometimes two answers to one question.

- Reconcile runs one at a time; a tick that arrives while one is still running is skipped.
- Starting, restarting and stopping an organization's runner go through one per-organization queue, and a runner is always torn down before another takes its place.
- Sending an agent reply now locks the conversation before checking for a newer reply, so two replies racing to answer the same message can no longer both be stored.
- A conversation keeps at most one opening greeting: a second one is refused with `greet_superseded`, which the agent already treats as a silent skip.
- Runner start-up now looks up whether the chat model accepts images inside the organization's context; it used to fail on every start and treat every model as text-only.
