CREATE SCHEMA "sheet_data";
--> statement-breakpoint
CREATE TABLE "spreadsheet_sheets" (
	"id" text PRIMARY KEY NOT NULL,
	"spreadsheet_id" text NOT NULL,
	"sheet_name" text NOT NULL,
	"table_name" text NOT NULL,
	"columns" jsonb NOT NULL,
	"row_count" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "spreadsheets" (
	"id" text PRIMARY KEY NOT NULL,
	"workspace_id" text NOT NULL,
	"file_name" text NOT NULL,
	"uploaded_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "workspaces" (
	"id" text PRIMARY KEY NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"last_seen_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "spreadsheet_sheets" ADD CONSTRAINT "spreadsheet_sheets_spreadsheet_id_spreadsheets_id_fk" FOREIGN KEY ("spreadsheet_id") REFERENCES "public"."spreadsheets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "spreadsheets" ADD CONSTRAINT "spreadsheets_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "spreadsheet_sheets_spreadsheet_id_idx" ON "spreadsheet_sheets" USING btree ("spreadsheet_id");--> statement-breakpoint
CREATE UNIQUE INDEX "spreadsheet_sheets_table_name_idx" ON "spreadsheet_sheets" USING btree ("table_name");--> statement-breakpoint
CREATE INDEX "spreadsheets_workspace_id_idx" ON "spreadsheets" USING btree ("workspace_id");