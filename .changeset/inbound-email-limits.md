---
"@getmunin/backend-core": patch
---

Limit how much of a very large inbound email is read. Text is read up to 256 KB and HTML up to 2 MB before quotes and signatures are removed. If the server stops while it is storing a message from an IMAP mailbox, the message is tried again up to three times and then skipped, with the skip written to the log.
