import type {
  ParsedSpreadsheet,
  SheetPreview,
  SpreadsheetSummary,
} from "./types";

export interface SpreadsheetStore {
  saveSpreadsheet(input: {
    workspaceId: string;
    fileName: string;
    parsed: ParsedSpreadsheet;
  }): Promise<SpreadsheetSummary>;
  listSpreadsheets(workspaceId: string): Promise<SpreadsheetSummary[]>;
  getSheetPreview(
    workspaceId: string,
    sheetId: string,
    limit: number,
  ): Promise<SheetPreview>;
  deleteSpreadsheet(workspaceId: string, spreadsheetId: string): Promise<void>;
}
