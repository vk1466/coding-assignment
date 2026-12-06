/** An error whose message is safe for the model. Do not show it to users. */
export class SafeMessageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SafeMessageError";
  }
}

/** A safe error that maps to an HTTP status. */
export class UserFacingError extends SafeMessageError {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "UserFacingError";
    this.status = status;
  }
}
