export class SpreadsheetUserError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "SpreadsheetUserError";
    this.status = status;
  }
}
