/** A spreadsheet query the model can read and retry. Safe to show as a tool error. */
export class SheetQueryError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SheetQueryError";
  }
}

export class SpreadsheetUserError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "SpreadsheetUserError";
    this.status = status;
  }
}
