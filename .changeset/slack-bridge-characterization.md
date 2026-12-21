---
'@getmunin/backend-core': patch
---

The vendor-neutral approval types for operator bridges now live in `operator-bridge/bridge-approvals.ts`: the approval subject types and their button-value encoding, the approval snapshots, `ApprovalOutcome` and `ApprovalResolution`. `slack-projection.ts` re-exports them, so nothing that imports them changes. The Teams bridge's approval cards will use the same types.

Characterization tests now pin down Slack behavior that had no coverage, so the coming extraction of shared approval code can be checked against it:
- An SMS or voice draft can't be approved from Slack. The card still shows *Approve & send*, but a click gets an ephemeral pointing to the dashboard and the draft stays pending. *Dismiss* still works.
- Journey guardrail pauses and approval requests are announced in the content channel, falling back to default. A pause a person made isn't announced.
- Journey step drafts thread under a parent named for the journey, and each card is labeled with its step.
- When the bot isn't in the routed channel (`not_in_channel`), a standalone card, a campaign parent, a CMS locale-group parent, a CMS announcement or a journey notice fails terminally with `bot_not_in_channel`. None of them is retried.
