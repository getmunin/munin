---
'@getmunin/backend-core': patch
---

Built-in journey templates now wait for a reply after an email that answers replies.

In the trial onboarding, win-back and satisfaction-after-a-conversation templates, the email with an `onReply` step used to end the run as soon as it was sent. A reply only reaches `onReply` while the run is still open, so replies were never routed and the on-reply step never ran. The satisfaction template's answer-reading agent step was never reached. Each of those emails now leads into a `reply_window` wait (7 days, or 14 for win-back) before the journey ends. A reply during the wait cancels it and takes the `onReply` path. Journeys already created from these templates keep their spec. Add the same wait to fix them.

`journeys_validate` now warns `no_reply_window` on a message step whose `onReply` can never fire because the run can end right after the send. It does not warn when `onReply` only leads to an exit, or on call steps. The build-journey skill and the trial onboarding playbook describe the reply window.
