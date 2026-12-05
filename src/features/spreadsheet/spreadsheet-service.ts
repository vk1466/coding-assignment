import { type SpreadsheetRepository } from "./data/spreadsheet-repository";
import { parseSpreadsheet } from "./parse/parse-spreadsheet";
import {
  type SheetCatalogEntry,
  type SheetPreview,
  type SheetQueryResult,
  type SpreadsheetSummary,
} from "./types";

export class SpreadsheetService {
  constructor(private readonly spreadsheets: SpreadsheetRepository) {}

  async upload(input: {
    workspaceId: string;
    fileName: string;
    bytes: Uint8Array;
  }): Promise<SpreadsheetSummary> {
    const parsed = parseSpreadsheet({
      fileName: input.fileName,
      bytes: input.bytes,
    });
    return this.spreadsheets.saveSpreadsheet({
      workspaceId: input.workspaceId,
      fileName: input.fileName,
      parsed,
    });
  }

  listSpreadsheets(workspaceId: string): Promise<SpreadsheetSummary[]> {
    return this.spreadsheets.listSpreadsheets(workspaceId);
  }

  listSheetCatalog(workspaceId: string): Promise<SheetCatalogEntry[]> {
    return this.spreadsheets.listSheetCatalog(workspaceId);
  }

  querySheets(
    workspaceId: string,
    statement: string,
  ): Promise<SheetQueryResult> {
    return this.spreadsheets.querySheets(workspaceId, statement);
  }

  getSheetPreview(
    workspaceId: string,
    sheetId: string,
    limit: number,
  ): Promise<SheetPreview> {
    return this.spreadsheets.getSheetPreview(workspaceId, sheetId, limit);
  }

  deleteSpreadsheet(workspaceId: string, spreadsheetId: string): Promise<void> {
    return this.spreadsheets.deleteSpreadsheet(workspaceId, spreadsheetId);
  }
}
