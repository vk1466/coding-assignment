import { type SpreadsheetRepository } from "./data/spreadsheet-repository";
import { SpreadsheetUserError } from "./errors";
import { SPREADSHEET_LIMITS } from "./limits";
import { parseSpreadsheet } from "./parse/parse-spreadsheet";
import {
  type ParsedSpreadsheet,
  type SheetCatalogEntry,
  type SheetPreview,
  type SheetQueryResult,
  type SpreadsheetSummary,
} from "./types";
import {
  fileTooLargeMessage,
  sheetColumnLimitMessage,
  sheetRowLimitMessage,
  workspaceFileLimitMessage,
  workspaceRowLimitMessage,
} from "./upload-validation";

function assertSheetShape(parsed: ParsedSpreadsheet): void {
  for (const sheet of parsed.sheets) {
    if (sheet.columns.length > SPREADSHEET_LIMITS.maxColumns) {
      throw new SpreadsheetUserError(
        sheetColumnLimitMessage(
          sheet.columns.length,
          SPREADSHEET_LIMITS.maxColumns,
        ),
        400,
      );
    }
    if (sheet.rows.length > SPREADSHEET_LIMITS.maxRowsPerSheet) {
      throw new SpreadsheetUserError(
        sheetRowLimitMessage(
          sheet.rows.length,
          SPREADSHEET_LIMITS.maxRowsPerSheet,
        ),
        400,
      );
    }
  }
}

export class SpreadsheetService {
  constructor(private readonly spreadsheets: SpreadsheetRepository) {}

  async upload(input: {
    workspaceId: string;
    fileName: string;
    bytes: Uint8Array;
    contentType: string;
  }): Promise<SpreadsheetSummary> {
    const contentType = input.contentType.trim();
    if (contentType.length === 0 || contentType.length > 200) {
      throw new SpreadsheetUserError("Upload a CSV or Excel file.", 400);
    }
    if (input.bytes.byteLength > SPREADSHEET_LIMITS.maxBytes) {
      throw new SpreadsheetUserError(
        fileTooLargeMessage(input.bytes.byteLength),
        400,
      );
    }

    const existing = await this.spreadsheets.listSpreadsheets(
      input.workspaceId,
    );
    if (existing.length >= SPREADSHEET_LIMITS.maxFilesPerWorkspace) {
      throw new SpreadsheetUserError(
        workspaceFileLimitMessage(existing.length),
        400,
      );
    }

    const parsed = parseSpreadsheet({
      fileName: input.fileName,
      bytes: input.bytes,
    });
    assertSheetShape(parsed);

    const existingRows = existing.reduce(
      (sum, file) =>
        sum +
        file.sheets.reduce((sheetSum, sheet) => sheetSum + sheet.rowCount, 0),
      0,
    );
    const incomingRows = parsed.sheets.reduce(
      (sum, sheet) => sum + sheet.rows.length,
      0,
    );
    const totalRows = existingRows + incomingRows;
    if (totalRows > SPREADSHEET_LIMITS.maxTotalRowsPerWorkspace) {
      throw new SpreadsheetUserError(workspaceRowLimitMessage(totalRows), 400);
    }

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

  /** Sheet names for a workspace, in catalog order. */
  async listSheetNames(workspaceId: string): Promise<string[]> {
    const entries = await this.listSheetCatalog(workspaceId);
    return entries.map((entry) => entry.sheetName);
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
