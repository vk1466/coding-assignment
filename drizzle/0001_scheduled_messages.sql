CREATE TABLE "delivered_messages" (
	"id" text PRIMARY KEY NOT NULL,
	"workspace_id" text NOT NULL,
	"scheduled_message_id" text NOT NULL,
	"body" text NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"read_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "scheduled_messages" (
	"id" text PRIMARY KEY NOT NULL,
	"workspace_id" text NOT NULL,
	"channel" text NOT NULL,
	"target" jsonb,
	"kind" text NOT NULL,
	"content" text NOT NULL,
	"time_zone" text NOT NULL,
	"run_at" timestamp with time zone NOT NULL,
	"status" text NOT NULL,
	"sent_at" timestamp with time zone,
	"error" text,
	"created_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "delivered_messages" ADD CONSTRAINT "delivered_messages_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "delivered_messages" ADD CONSTRAINT "delivered_messages_scheduled_message_id_scheduled_messages_id_fk" FOREIGN KEY ("scheduled_message_id") REFERENCES "public"."scheduled_messages"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scheduled_messages" ADD CONSTRAINT "scheduled_messages_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "delivered_messages_scheduled_message_id_idx" ON "delivered_messages" USING btree ("scheduled_message_id");--> statement-breakpoint
CREATE INDEX "delivered_messages_workspace_id_idx" ON "delivered_messages" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "scheduled_messages_workspace_id_idx" ON "scheduled_messages" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "scheduled_messages_workspace_status_idx" ON "scheduled_messages" USING btree ("workspace_id","status");