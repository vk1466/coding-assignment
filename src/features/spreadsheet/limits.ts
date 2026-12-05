export const SPREADSHEET_LIMITS = {
  maxBytes: 10 * 1024 * 1024,
  maxRowsPerSheet: 50_000,
  maxColumns: 100,
  previewDefault: 20,
  previewMax: 100,
  /** Rows returned from one chat query. One extra row is fetched to detect truncation. */
  queryRowCap: 200,
  maxQueryChars: 8_000,
} as const;

export interface SpreadsheetLimits {
  maxRowsPerSheet: number;
  maxColumns: number;
}
