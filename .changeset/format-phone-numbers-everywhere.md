---
'@getmunin/dashboard-pages': patch
'@getmunin/backend-core': patch
'@getmunin/inspector-app': patch
---

Phone numbers are shown in grouped international form (`+47 999 99 999`) wherever the dashboard and the inspector panel display one: the contact list and pane, merge proposals, decided review cards, and SMS outreach senders and recipients. A number stored without a country code is now read as Norwegian, so a bare national number formats too. Links, search and stored values keep the raw number.

The conversation tabs "In progress" and "Finished" get the same headline empty state as "Needs you".
