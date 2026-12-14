ALTER TABLE "teams_deliveries" ADD COLUMN IF NOT EXISTS "subject_key" text;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "teams_deliveries_subject_idx" ON "teams_deliveries" USING btree ("subject_key","order_at","order_seq","created_at");--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "teams_notification_links" (
	"id" text PRIMARY KEY NOT NULL,
	"org_id" text NOT NULL,
	"integration_id" text NOT NULL,
	"subject_type" varchar(32) NOT NULL,
	"subject_id" text NOT NULL,
	"teams_channel_id" text NOT NULL,
	"root_activity_id" text NOT NULL,
	"activity_id" text NOT NULL,
	"service_url" text NOT NULL,
	"resolved_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "teams_notification_links_org_id_orgs_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."orgs"("id") ON DELETE cascade ON UPDATE no action,
	CONSTRAINT "teams_notification_links_integration_id_teams_integrations_id_fk" FOREIGN KEY ("integration_id") REFERENCES "public"."teams_integrations"("id") ON DELETE cascade ON UPDATE no action
);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "teams_notification_links_subject_uq" ON "teams_notification_links" USING btree ("integration_id","subject_type","subject_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "teams_notification_links_org_idx" ON "teams_notification_links" USING btree ("org_id");
