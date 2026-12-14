-- Teams escalation mentions: the Teams people an escalations route @mentions
-- on every handover alert, the counterpart of slack_channel_routes.mention.
-- Slack takes free-form mention syntax (<!here>, a user group); Teams has no
-- such string, so the route keeps the resolved members instead: each entry is
-- { id, aadObjectId, name }, where id is the Bot Framework member id the
-- mention entity needs and name is the display text inside <at>…</at>.
-- Existing rows get an empty list, which renders no mention.
ALTER TABLE "teams_channel_routes" ADD COLUMN IF NOT EXISTS "mentions" jsonb DEFAULT '[]'::jsonb NOT NULL;
