import { baseFileName } from "@/lib/file-name";

import {
  SPREADSHEET_EXTENSION,
  SPREADSHEET_LIMITS,
  UPLOAD_BODY_OVERHEAD_BYTES,
} from "./limits";

const MIB = 1024 * 1024;

export const EMPTY_FILE_MESSAGE = "The file is empty.";
export const INVALID_EXTENSION_MESSAGE = "Upload a .csv or .xlsx file.";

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
  const name = baseFileName(file.name);
  if (!SPREADSHEET_EXTENSION.test(name)) {
    return INVALID_EXTENSION_MESSAGE;
  }
  if (file.size <= 0) {
    return EMPTY_FILE_MESSAGE;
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
