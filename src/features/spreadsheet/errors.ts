import { SafeMessageError, UserFacingError } from "@/core/errors";

/** A spreadsheet query the model can read and retry. Safe to show as a tool error. */
export class SheetQueryError extends SafeMessageError {
  constructor(message: string) {
    super(message);
    this.name = "SheetQueryError";
  }
}

export class SpreadsheetUserError extends UserFacingError {
  constructor(message: string, status: number) {
    super(message, status);
    this.name = "SpreadsheetUserError";
  }
}
