---
'@getmunin/backend-core': minor
'@getmunin/db': minor
---

Push notifications for the Munin iOS and Android apps. A signed-in owner or admin registers a phone with `POST /v1/push/devices`, choosing which kinds to receive: a conversation that needs a person, a customer message in a conversation they handle, a conversation assigned to them, and proposals waiting for approval.

- The notification says which organization and conversation number it concerns. It never carries a customer's name or message, because it passes through Apple or Google.
- Conversation notifications go to the person who handles the conversation, or to every admin when nobody does. People are not notified about what they did themselves.
- Proposals are gathered into one notification, at most one every half hour per phone.
- The two device routes accept the app's MCP token through the new `@AdmitMcpToken()` marker. Every other `/v1` route still rejects it.
- Set `MUNIN_APNS_TEAM_ID`, `MUNIN_APNS_KEY_ID` and `MUNIN_APNS_PRIVATE_KEY` to turn it on for iPhones, and `MUNIN_FCM_PROJECT_ID`, `MUNIN_FCM_CLIENT_EMAIL` and `MUNIN_FCM_PRIVATE_KEY` for Android phones. Nothing is queued or sent to a platform without its key.
