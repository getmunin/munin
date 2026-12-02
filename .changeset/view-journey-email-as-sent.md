---
'@getmunin/backend-core': minor
'@getmunin/dashboard-pages': minor
---

Show journey emails in the inbox the way the customer received them.

A sent template email now appears in the conversation as a card with its subject, preview line, journey and open status. Clicking it opens the email as sent, with Desktop, Mobile and Plain text views. The HTML is fetched only when the card is opened, from the new `GET /v1/conversations/:id/messages/:messageId/sent-email`. The preview runs in a sandboxed frame without scripts, under a content security policy, and its signed unsubscribe link is turned into struck-through plain text so a teammate can't unsubscribe the contact by clicking it.

Messages gain `sentEmail` (`{ subject, preview }`, read from the stored HTML) for outbound emails that have one, and the journey outbox now stamps `metadata.journey` (`{ id, name, step }`) on every email it sends, using the step's label.

The plain-text part of rendered template emails is easier to read, for journeys, broadcasts and previews alike. Paragraphs are separated by blank lines, the hidden preheader is no longer repeated as the first line, inline formatting no longer leaves stray spaces, and links keep their address, as in "Read more (https://…)". This is also the text agents read through `conv_get_conversation`. Inbound email parsing is unchanged.
