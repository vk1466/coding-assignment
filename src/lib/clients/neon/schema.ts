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
