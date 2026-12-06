/** A short, value-free summary of a tool result for stored conversation notes. */
export function summarizeToolOutput(output: unknown): string {
  if (typeof output !== "object" || output === null || Array.isArray(output)) {
    return "";
  }
  const record = output as Record<string, unknown>;
  if (
    record.ok === false ||
    (typeof record.error === "string" && record.error.trim().length > 0)
  ) {
    return "failed";
  }
  if (Array.isArray(record.spreadsheets)) {
    return `${String(record.spreadsheets.length)} files`;
  }
  if (Array.isArray(record.rows)) return `${String(record.rows.length)} rows`;
  if (typeof record.rowCount === "number" && Number.isFinite(record.rowCount)) {
    return `${String(record.rowCount)} rows`;
  }
  return "";
}
