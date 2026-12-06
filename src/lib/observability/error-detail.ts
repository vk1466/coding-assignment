/** A log-safe message for any thrown value. */
export function errorDetail(error: unknown): string {
  return error instanceof Error ? error.message : "unknown";
}
