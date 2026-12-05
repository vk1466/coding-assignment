import * as XLSX from "xlsx";

import { SpreadsheetUserError } from "../errors";
import {
  sheetColumnLimitMessage,
  sheetRowLimitMessage,
  SPREADSHEET_LIMITS,
  type SpreadsheetLimits,
} from "../limits";
import type { CellValue, ParsedSheet, ParsedSpreadsheet } from "../types";
import { inferColumnType } from "./infer-column-type";
import { sanitizeColumnNames } from "./sanitize-column-name";

function normalizeCell(value: unknown): CellValue {
  if (value === null || value === undefined) return null;
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null;
  }
  if (typeof value === "boolean") return value;
  if (value instanceof Date) return value;
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed.length === 0 ? null : trimmed;
  }
  return null;
}

function isBlankRow(row: readonly CellValue[]): boolean {
  return row.every((cell) => cell === null);
}

function headerText(value: CellValue): string {
  if (value === null) return "";
  if (value instanceof Date) return value.toISOString();
  return String(value);
}

function sheetLabel(
  fileName: string,
  sheetName: string,
  onlySheet: boolean,
): string {
  if (!onlySheet || sheetName !== "Sheet1") return sheetName;
  const stem = fileName.replace(/\.[^.]+$/u, "").trim();
  return stem.length > 0 ? stem : sheetName;
}

function parseMatrix(
  matrix: readonly unknown[][],
  sheetName: string,
  limits: SpreadsheetLimits,
): ParsedSheet | null {
  const width = matrix.reduce((max, row) => Math.max(max, row.length), 0);
  if (width === 0) return null;
  if (width > limits.maxColumns) {
    throw new SpreadsheetUserError(
      sheetColumnLimitMessage(width, limits.maxColumns),
      400,
    );
  }

  const headerRow = (matrix[0] ?? []).map((cell) => normalizeCell(cell));
  const headers = Array.from({ length: width }, (_, index) =>
    headerText(headerRow[index] ?? null),
  );
  const sanitized = sanitizeColumnNames(headers);

  const rows: CellValue[][] = [];
  for (const rawRow of matrix.slice(1)) {
    const row = Array.from({ length: width }, (_, index) =>
      normalizeCell(rawRow[index]),
    );
    if (isBlankRow(row)) continue;
    rows.push(row);
    if (rows.length > limits.maxRowsPerSheet) {
      throw new SpreadsheetUserError(
        sheetRowLimitMessage(rows.length, limits.maxRowsPerSheet),
        400,
      );
    }
  }

  const columns = sanitized.map((column, index) => ({
    name: column.name,
    sqlName: column.sqlName,
    type: inferColumnType(rows.map((row) => row[index] ?? null)),
  }));

  return { sheetName, columns, rows };
}

export function parseSpreadsheet(
  input: { fileName: string; bytes: Uint8Array },
  limits: SpreadsheetLimits = SPREADSHEET_LIMITS,
): ParsedSpreadsheet {
  let workbook: XLSX.WorkBook;
  try {
    workbook = XLSX.read(input.bytes, { type: "array", cellDates: true });
  } catch {
    throw new SpreadsheetUserError(
      "Could not read this file. Upload a CSV or Excel workbook.",
      400,
    );
  }

  const sheets: ParsedSheet[] = [];
  const names = workbook.SheetNames;
  for (const name of names) {
    const sheet = workbook.Sheets[name];
    if (!sheet) continue;
    const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
      header: 1,
      raw: true,
      defval: null,
      blankrows: false,
    });
    const parsed = parseMatrix(
      matrix,
      sheetLabel(input.fileName, name, names.length === 1),
      limits,
    );
    if (parsed) sheets.push(parsed);
  }

  if (sheets.length === 0) {
    throw new SpreadsheetUserError("The file has no rows to import.", 400);
  }
  return { sheets };
}
