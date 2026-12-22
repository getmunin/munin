---
'@getmunin/types': minor
'@getmunin/backend-core': minor
'@getmunin/dashboard-pages': minor
---

Threll is set up in one place, with one API key. The new Threll card under Settings → Integrations connects phone, chat and email together: pick a threll, choose whether it takes calls, and tick which of its tools customers may use in chat and email. Lookup tools are ticked from the start. Tools that can change data are not. When a tool needs the customer to verify with Vipps, the dialog lists what is left to set up, with the return address to paste into the Vipps portal.

The Channels page opens the same dialog, so Threll voice channels no longer have their own form. Existing Threll voice channels show up on the card as phone only and can add chat and email without a new key. The channel's knowledge settings moved to its More actions menu.

Removing a Threll voice channel now also removes the webhook in Threll.

New endpoints under `/v1/threll`: list, save and remove setups, and read the thrells, tools and Vipps status behind a key.
