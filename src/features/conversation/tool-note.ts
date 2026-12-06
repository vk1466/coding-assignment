const TOOL_NOTE_CHARS = 240;

function briefOutput(output: unknown): string {
  if (typeof output !== "object" || output === null || Array.isArray(output)) {
    return "";
  }
  const record = output as Record<string, unknown>;
  if (typeof record.error === "string" && record.error.trim().length > 0) {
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

/** Short note stored with the assistant turn. Omits row values and SQL. */
export function toolNoteFromResults(
  results: readonly { toolName: string; output?: unknown }[],
): string {
  const parts: string[] = [];
  for (const result of results) {
    const name = result.toolName.trim();
    if (name.length === 0) continue;
    const detail = briefOutput(result.output);
    parts.push(detail.length > 0 ? `${name} (${detail})` : name);
  }
  if (parts.length === 0) return "";
  const note = `Tools: ${parts.join("; ")}`;
  if (note.length <= TOOL_NOTE_CHARS) return note;
  return `${note.slice(0, TOOL_NOTE_CHARS - 1)}…`;
}
