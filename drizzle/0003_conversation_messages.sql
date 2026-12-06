CREATE TABLE "conversation_messages" (
	"id" text PRIMARY KEY NOT NULL,
	"channel" text NOT NULL,
	"conversation_id" text NOT NULL,
	"role" text NOT NULL,
	"content" text NOT NULL,
	"created_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE INDEX "conversation_messages_thread_idx" ON "conversation_messages" USING btree ("channel","conversation_id","created_at");