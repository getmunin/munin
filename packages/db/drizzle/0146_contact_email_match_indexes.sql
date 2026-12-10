-- The Contacts tab resolves a conversation's CRM contact on every conversation
-- detail, and filters conversations by contact, by comparing email addresses
-- case-insensitively. lower(email) cannot use the plain (org_id, email) indexes,
-- so add expression indexes on both sides, plus a phone index on conv_contacts for
-- the phone half of the same match.
CREATE INDEX IF NOT EXISTS "crm_contacts_email_lower_idx" ON "crm_contacts" USING btree ("org_id", lower("email"));--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "conv_contacts_email_lower_idx" ON "conv_contacts" USING btree ("org_id", lower("email"));--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "conv_contacts_phone_idx" ON "conv_contacts" USING btree ("org_id", "phone");
