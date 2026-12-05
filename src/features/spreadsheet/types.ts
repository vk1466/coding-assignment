import { z } from "zod";

export const COLUMN_TYPES = [
  "integer",
  "numeric",
  "boolean",
  "date",
  "timestamp",
  "text",
] as const;

export type ColumnType = (typeof COLUMN_TYPES)[number];

export type CellValue = string | number | boolean | Date | null;

export interface SheetColumn {
  name: string;
  sqlName: string;
  type: ColumnType;
}

export interface ParsedSheet {
  sheetName: string;
  columns: SheetColumn[];
  rows: CellValue[][];
}

export interface ParsedSpreadsheet {
  sheets: ParsedSheet[];
}

export interface SpreadsheetSheetSummary {
  id: string;
  sheetName: string;
  rowCount: number;
  columnCount: number;
}

export interface SpreadsheetSummary {
  id: string;
  fileName: string;
  uploadedAt: string;
  sheets: SpreadsheetSheetSummary[];
}

export interface SheetCatalogEntry {
  spreadsheetId: string;
  fileName: string;
  sheetId: string;
  sheetName: string;
  tableName: string;
  rowCount: number;
  columns: { name: string; sqlName: string; type: ColumnType }[];
}

export interface SheetQueryResult {
  columns: { name: string }[];
  rows: (string | number | boolean | null)[][];
  sql: string;
  truncated: boolean;
  sheets: { fileName: string; sheetName: string }[];
}

export interface SheetPreview {
  sheetId: string;
  sheetName: string;
  fileName: string;
  rowCount: number;
  columns: { name: string; type: ColumnType }[];
  rows: (string | null)[][];
}

export const SpreadsheetSheetSummarySchema = z.object({
  id: z.string(),
  sheetName: z.string(),
  rowCount: z.number(),
  columnCount: z.number(),
});

export const SpreadsheetSummarySchema = z.object({
  id: z.string(),
  fileName: z.string(),
  uploadedAt: z.string(),
  sheets: z.array(SpreadsheetSheetSummarySchema),
});

export const SheetPreviewSchema = z.object({
  sheetId: z.string(),
  sheetName: z.string(),
  fileName: z.string(),
  rowCount: z.number(),
  columns: z.array(
    z.object({
      name: z.string(),
      type: z.enum(COLUMN_TYPES),
    }),
  ),
  rows: z.array(z.array(z.string().nullable())),
});
