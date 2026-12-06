import { SafeMessageError, UserFacingError } from "@/core/errors";

/** A schedule the model can read and correct. The UI must not render it raw. */
export class ScheduleValidationError extends SafeMessageError {
  constructor(message: string) {
    super(message);
    this.name = "ScheduleValidationError";
  }
}

export class SchedulerUserError extends UserFacingError {
  constructor(message: string, status: number) {
    super(message, status);
    this.name = "SchedulerUserError";
  }
}
