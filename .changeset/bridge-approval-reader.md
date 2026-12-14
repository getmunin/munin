---
'@getmunin/backend-core': patch
---

Move approval-card loading and approve/dismiss execution out of the Slack bridge into shared operator-bridge pieces, so a second bridge can reuse them. `BridgeApprovalReader` loads a card's subject and returns a vendor-neutral view (snapshot, button value, approve label, resolution); `BridgeApprovalExecutor` runs an approve or dismiss as the mapped org member and returns a typed result instead of posting a message; `notificationStep()` decides whether an approval event posts, refreshes, resolves or is ignored. Slack keeps its own rendering and messages, and its behaviour is unchanged.
