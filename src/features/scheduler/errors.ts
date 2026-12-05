/** A schedule the model can read and correct. Safe to show as a tool error. */
export class ScheduleValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ScheduleValidationError";
  }
}

export class SchedulerUserError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "SchedulerUserError";
    this.status = status;
  }
}
