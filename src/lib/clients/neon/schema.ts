import {
  index,
  integer,
  jsonb,
  pgSchema,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

/**
 * Per-sheet rows live in real tables under this schema (`sheet_data.s_<id>`),
 * created when a file is uploaded. Drizzle tracks the schema itself; the
 * tables are dynamic so phase 4 can run read-only SQL against them.
 */
export const sheetDataSchema = pgSchema("sheet_data");

export const workspaces = pgTable("workspaces", {
  id: text("id").primaryKey(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
  lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull(),
});

export const spreadsheets = pgTable(
  "spreadsheets",
  {
    id: text("id").primaryKey(),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    fileName: text("file_name").notNull(),
    uploadedAt: timestamp("uploaded_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("spreadsheets_workspace_id_idx").on(table.workspaceId)],
);

export const spreadsheetSheets = pgTable(
  "spreadsheet_sheets",
  {
    id: text("id").primaryKey(),
    spreadsheetId: text("spreadsheet_id")
      .notNull()
      .references(() => spreadsheets.id, { onDelete: "cascade" }),
    sheetName: text("sheet_name").notNull(),
    tableName: text("table_name").notNull(),
    columns: jsonb("columns").notNull(),
    rowCount: integer("row_count").notNull(),
  },
  (table) => [
    index("spreadsheet_sheets_spreadsheet_id_idx").on(table.spreadsheetId),
    uniqueIndex("spreadsheet_sheets_table_name_idx").on(table.tableName),
  ],
);

/**
 * One-time scheduled sends. `target` is null for web. Teams stores
 * `{ serviceUrl, conversationId, tenantId, botId }`. Recurrence is not
 * stored yet — add it beside `runAt` when repeating jobs land.
 */
export const scheduledMessages = pgTable(
  "scheduled_messages",
  {
    id: text("id").primaryKey(),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    channel: text("channel").notNull(),
    target: jsonb("target"),
    kind: text("kind").notNull(),
    content: text("content").notNull(),
    timeZone: text("time_zone").notNull(),
    runAt: timestamp("run_at", { withTimezone: true }).notNull(),
    status: text("status").notNull(),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    error: text("error"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    index("scheduled_messages_workspace_id_idx").on(table.workspaceId),
    index("scheduled_messages_workspace_status_idx").on(
      table.workspaceId,
      table.status,
    ),
  ],
);

/** Inbox rows for messages a channel has delivered. */
export const deliveredMessages = pgTable(
  "delivered_messages",
  {
    id: text("id").primaryKey(),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    scheduledMessageId: text("scheduled_message_id")
      .notNull()
      .references(() => scheduledMessages.id, { onDelete: "cascade" }),
    body: text("body").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    readAt: timestamp("read_at", { withTimezone: true }),
  },
  (table) => [
    uniqueIndex("delivered_messages_scheduled_message_id_idx").on(
      table.scheduledMessageId,
    ),
    index("delivered_messages_workspace_id_idx").on(table.workspaceId),
  ],
);

/**
 * Recent chat turns for one channel conversation. Teams reads this before
 * each agent call. The website still keeps its transcript in the browser.
 * Rows are trimmed to the last 20 per channel and conversation id.
 */
export const conversationMessages = pgTable(
  "conversation_messages",
  {
    id: text("id").primaryKey(),
    channel: text("channel").notNull(),
    conversationId: text("conversation_id").notNull(),
    role: text("role").notNull(),
    content: text("content").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    index("conversation_messages_thread_idx").on(
      table.channel,
      table.conversationId,
      table.createdAt,
    ),
  ],
);

/** One Teams conversation linked to one workspace. */
export const teamsConversations = pgTable(
  "teams_conversations",
  {
    conversationId: text("conversation_id").primaryKey(),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    serviceUrl: text("service_url").notNull(),
    tenantId: text("tenant_id").notNull(),
    botId: text("bot_id").notNull(),
    linkedAt: timestamp("linked_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    index("teams_conversations_workspace_id_idx").on(table.workspaceId),
  ],
);
