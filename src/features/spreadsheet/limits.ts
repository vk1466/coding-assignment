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

/**
 * Multipart framing sits on top of the file bytes. A file at `maxBytes`
 * still has a larger Content-Length, so the early body check allows this much
 * extra before rejecting. The file itself is still capped at `maxBytes`.
 */
export const UPLOAD_BODY_OVERHEAD_BYTES = 64 * 1024;
