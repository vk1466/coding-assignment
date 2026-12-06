import { z } from "zod";

import { defineChatTool, type ToolSet } from "@/lib/clients/ai-gateway";

import { SheetQueryError } from "./errors";
import { SPREADSHEET_LIMITS } from "./limits";
import {
  isUndefinedColumnError,
  withModelQueryError,
} from "./query-error-hint";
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
      columns: {
        name: string;
        sqlName: string;
        type: string;
        sqlColumn: string;
      }[];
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
        sqlColumn: `${column.sqlName} (original header '${column.name.replace(/'/g, "''")}')`,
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

interface QuerySheetFailure {
  ok: false;
  retryHint: string;
}

function queryFailure(
  error: unknown,
  catalog: readonly SheetCatalogEntry[],
): QuerySheetFailure {
  const message =
    error instanceof SheetQueryError
      ? error.message
      : "The query failed. Check the table and column names from listSheets and try again.";
  return { ok: false, retryHint: withModelQueryError(message, catalog) };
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
        "List spreadsheets in this workspace. Each sheet includes qualifiedTable (schema sheet_data), row count, and columns. sqlName is the SQL column; name and sqlColumn show the original header (for example order_id (original header 'Order ID')). Always use sqlName in SQL, double-quoted if needed. Never use the original header as a column name. Call this before querySheets.",
      inputSchema: z.object({}),
      execute: (): Promise<SpreadsheetListPayload> =>
        spreadsheets.listSheetCatalog(workspaceId).then(toListPayload),
    }),
    querySheets: defineChatTool({
      description: `Run one read-only PostgreSQL SELECT or WITH query on this workspace's sheet_data tables. Use qualifiedTable and sqlName from listSheets. Never call system or version functions. Do not ask the user to confirm. Returns columns, rows, the SQL, the sheets used, and truncated=true past ${String(SPREADSHEET_LIMITS.queryRowCap)} rows. Include ORDER BY and LIMIT for top-N. If the result is ok false, read retryHint, fix the SQL, and call this once more.`,
      inputSchema: queryInput,
      execute: async ({
        sql,
      }): Promise<SheetQueryResult | QuerySheetFailure> => {
        try {
          return await spreadsheets.querySheets(workspaceId, sql);
        } catch (error) {
          const catalog =
            error instanceof SheetQueryError &&
            isUndefinedColumnError(error.message)
              ? await spreadsheets.listSheetCatalog(workspaceId).catch(() => [])
              : [];
          return queryFailure(error, catalog);
        }
      },
    }),
  } satisfies ToolSet;
}
