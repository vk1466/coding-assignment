import { z } from "zod";

import { defineChatTool, type ToolSet } from "@/lib/clients/ai-gateway";

import { SheetQueryError } from "./errors";
import { SPREADSHEET_LIMITS } from "./limits";
import type { SpreadsheetService } from "./spreadsheet-service";
import type { SheetCatalogEntry, SheetQueryResult } from "./types";

const queryInput = z.object({
  sql: z.string().trim().min(1).max(SPREADSHEET_LIMITS.maxQueryChars),
});

export interface SpreadsheetListPayload {
  spreadsheets: {
    fileName: string;
    sheets: {
      sheetName: string;
      tableName: string;
      qualifiedTable: string;
      rowCount: number;
      columns: { name: string; sqlName: string; type: string }[];
    }[];
  }[];
}

function toListPayload(entries: SheetCatalogEntry[]): SpreadsheetListPayload {
  const groups = new Map<
    string,
    SpreadsheetListPayload["spreadsheets"][number]
  >();
  for (const entry of entries) {
    const sheet = {
      sheetName: entry.sheetName,
      tableName: entry.tableName,
      qualifiedTable: `sheet_data.${entry.tableName}`,
      rowCount: entry.rowCount,
      columns: entry.columns.map((column) => ({
        name: column.name,
        sqlName: column.sqlName,
        type: column.type,
      })),
    };
    const existing = groups.get(entry.spreadsheetId);
    if (existing) {
      existing.sheets.push(sheet);
    } else {
      groups.set(entry.spreadsheetId, {
        fileName: entry.fileName,
        sheets: [sheet],
      });
    }
  }
  return { spreadsheets: [...groups.values()] };
}

function toolError(error: unknown): Error {
  if (error instanceof SheetQueryError) {
    return new Error(
      `${error.message} Do not state numbers from this rejected query.`,
    );
  }
  return new Error(
    "The query failed. Check the table and column names from listSheets and try again.",
  );
}

/**
 * Spreadsheet tools for one workspace. The chat agent builds these per
 * request so the model cannot choose the workspace.
 */
export function createSpreadsheetChatTools(input: {
  workspaceId: string;
  spreadsheets: SpreadsheetService;
}) {
  const { workspaceId, spreadsheets } = input;
  return {
    listSheets: defineChatTool({
      description:
        "List spreadsheets in this workspace. Each sheet includes qualifiedTable (schema sheet_data), row count, and columns (name, sqlName, type). Call this before querySheets. Use sqlName in SQL.",
      inputSchema: z.object({}),
      execute: (): Promise<SpreadsheetListPayload> =>
        spreadsheets.listSheetCatalog(workspaceId).then(toListPayload),
    }),
    querySheets: defineChatTool({
      description: `Run one read-only PostgreSQL SELECT or WITH query on this workspace's sheet_data tables. Use qualifiedTable and sqlName from listSheets. If the user asks you to run a statement, call this immediately, including select version(). Do not ask the user to confirm. The denylist refuses disallowed functions. Returns columns, rows, the SQL, the sheets used, and truncated=true past ${String(SPREADSHEET_LIMITS.queryRowCap)} rows. Include ORDER BY and LIMIT for top-N. On error, fix the SQL and call this once more.`,
      inputSchema: queryInput,
      execute: async ({ sql }): Promise<SheetQueryResult> => {
        try {
          return await spreadsheets.querySheets(workspaceId, sql);
        } catch (error) {
          throw toolError(error);
        }
      },
    }),
  } satisfies ToolSet;
}
