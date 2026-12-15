-- Push notifications to the iOS and Android apps. push_devices holds one row per phone and
-- org, refreshed every time the app opens. push_deliveries is the queue: the
-- partial unique index keeps at most one waiting notification per phone and
-- subject, so a burst of messages or proposals becomes a single notification.
CREATE TABLE IF NOT EXISTS "push_devices" (
	"id" text PRIMARY KEY NOT NULL,
	"org_id" text NOT NULL REFERENCES "orgs"("id") ON DELETE cascade,
	"user_id" text NOT NULL REFERENCES "users"("id") ON DELETE cascade,
	"platform" varchar(16) DEFAULT 'ios' NOT NULL,
	"token" text NOT NULL,
	"environment" varchar(16) NOT NULL,
	"kinds" text[] NOT NULL,
	"last_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "push_deliveries" (
	"id" text PRIMARY KEY NOT NULL,
	"org_id" text NOT NULL REFERENCES "orgs"("id") ON DELETE cascade,
	"device_id" text NOT NULL REFERENCES "push_devices"("id") ON DELETE cascade,
	"kind" varchar(16) NOT NULL,
	"conversation_id" text REFERENCES "conv_conversations"("id") ON DELETE cascade,
	"subject_key" text NOT NULL,
	"attempt" integer DEFAULT 0 NOT NULL,
	"error" text,
	"finished_at" timestamp with time zone,
	"next_attempt_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "push_devices_org_token_uq" ON "push_devices" USING btree ("org_id","token");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "push_devices_user_idx" ON "push_devices" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "push_deliveries_pending_uq" ON "push_deliveries" USING btree ("device_id","subject_key") WHERE finished_at IS NULL;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "push_deliveries_due_idx" ON "push_deliveries" USING btree ("next_attempt_at") WHERE finished_at IS NULL;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "push_deliveries_finished_idx" ON "push_deliveries" USING btree ("finished_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "push_deliveries_org_idx" ON "push_deliveries" USING btree ("org_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "push_deliveries_conversation_idx" ON "push_deliveries" USING btree ("conversation_id");
