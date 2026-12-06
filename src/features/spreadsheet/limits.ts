export const SPREADSHEET_LIMITS = {
  maxBytes: 4 * 1024 * 1024,
  maxRowsPerSheet: 50_000,
  maxColumns: 50,
  maxFilesPerWorkspace: 10,
  maxTotalRowsPerWorkspace: 200_000,
  previewDefault: 20,
  previewMax: 100,
  /** Rows returned from one chat query. One extra row is fetched to detect truncation. */
  queryRowCap: 200,
  maxQueryChars: 8_000,
  /**
   * EXPLAIN estimates above either limit are rejected before execution.
   * A 50k-row sheet stays under both. A 300³ cartesian product does not.
   */
  maxPlanRows: 1_000_000,
  maxPlanCost: 100_000,
} as const;

export interface SpreadsheetLimits {
  maxRowsPerSheet: number;
  maxColumns: number;
}

/** CSV and XLSX only. Shared by the upload form and the request parser. */
export const SPREADSHEET_EXTENSION = /\.(csv|xlsx)$/i;

const MIB = 1024 * 1024;

/**
 * Multipart framing sits on top of the file bytes. A file at `maxBytes`
 * still has a larger Content-Length, so the early body check allows this much
 * extra before rejecting. The file itself is still capped at `maxBytes`.
 */
export const UPLOAD_BODY_OVERHEAD_BYTES = 64 * 1024;

function countLabel(value: number): string {
  return value.toLocaleString("en-US");
}

function megabyteLabel(bytes: number): string {
  const rounded = Math.round((bytes / MIB) * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

export function fileTooLargeMessage(bytes: number): string {
  const maxBytes = SPREADSHEET_LIMITS.maxBytes;
  let label = megabyteLabel(bytes);
  const maxLabel = megabyteLabel(maxBytes);
  if (bytes > maxBytes && label === maxLabel) {
    const bumped = Math.ceil((bytes / MIB) * 10 - 1e-9) / 10;
    label = Number.isInteger(bumped) ? String(bumped) : bumped.toFixed(1);
  }
  return `File is ${label} MB; max is ${maxLabel} MB`;
}

export function sheetColumnLimitMessage(
  columnCount: number,
  maxColumns: number,
): string {
  return `Sheet has ${countLabel(columnCount)} columns; max is ${countLabel(maxColumns)}`;
}

export function sheetRowLimitMessage(
  rowCount: number,
  maxRows: number,
): string {
  return `Sheet has ${countLabel(rowCount)} rows; max is ${countLabel(maxRows)}`;
}

export function workspaceFileLimitMessage(fileCount: number): string {
  return `Workspace already has ${countLabel(fileCount)} files; delete one first`;
}

export function workspaceRowLimitMessage(totalRows: number): string {
  return `Workspace would have ${countLabel(totalRows)} rows; max is ${countLabel(SPREADSHEET_LIMITS.maxTotalRowsPerWorkspace)}`;
}

export function uploadLimitHint(): string {
  const limits = SPREADSHEET_LIMITS;
  return `Up to ${megabyteLabel(limits.maxBytes)} MB, ${countLabel(limits.maxRowsPerSheet)} rows, and ${countLabel(limits.maxColumns)} columns per sheet. ${countLabel(limits.maxFilesPerWorkspace)} files and ${countLabel(limits.maxTotalRowsPerWorkspace)} rows per workspace.`;
}

export function uploadFileError(file: {
  name: string;
  size: number;
}): string | null {
  const name = file.name.split(/[/\\]/u).pop()?.trim() ?? "";
  if (!SPREADSHEET_EXTENSION.test(name)) {
    return "Upload a .csv or .xlsx file.";
  }
  if (file.size <= 0) {
    return "The file is empty.";
  }
  if (file.size > SPREADSHEET_LIMITS.maxBytes) {
    return fileTooLargeMessage(file.size);
  }
  return null;
}

/** Clear message for an oversize request body, before the handler reads it. */
export function contentLengthError(header: string | null): string | null {
  if (header === null || header.trim().length === 0) return null;
  const length = Number(header);
  if (!Number.isFinite(length) || length < 0) return null;
  if (length <= SPREADSHEET_LIMITS.maxBytes + UPLOAD_BODY_OVERHEAD_BYTES) {
    return null;
  }
  return fileTooLargeMessage(length);
}
