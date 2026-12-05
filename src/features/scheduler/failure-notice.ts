const GENERIC_REASON = "Something went wrong while sending it.";

const FRIENDLY_ERROR_NAMES = new Set([
  "SheetQueryError",
  "SpreadsheetUserError",
  "ScheduleValidationError",
  "SchedulerUserError",
]);

/** A short reason safe to store and show. Stacks and driver text are dropped. */
export function scheduleFailureReason(error: unknown): string {
  if (!(error instanceof Error)) return GENERIC_REASON;
  const raw = error.message.trim();
  if (!raw) return GENERIC_REASON;
  const collapsed = raw.replace(/\s+/g, " ").slice(0, 240);
  if (FRIENDLY_ERROR_NAMES.has(error.name)) return collapsed;
  if (
    raw.includes("\n") ||
    collapsed.length > 160 ||
    /\bat\s+\S+\s+\(/.test(raw) ||
    /node:|postgres|failed query|syntax error at/i.test(collapsed)
  ) {
    return GENERIC_REASON;
  }
  return collapsed;
}

export function promptFailureNotice(reason: string): string {
  return `Your scheduled question failed. ${reason}`;
}

export function deliveryFailureNotice(reason: string): string {
  return `Your scheduled message could not be delivered. ${reason}`;
}

export const MISSING_CHANNEL_REASON =
  "This channel cannot deliver messages yet.";
