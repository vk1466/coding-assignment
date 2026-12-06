const TOOL_NOTE_CHARS = 240;

/**
 * Short note stored with the assistant turn. The caller supplies the output
 * summary, so this module knows no tool output shapes.
 */
export function toolNoteFromResults(
  results: readonly { toolName: string; output?: unknown }[],
  summarizeOutput: (output: unknown) => string,
): string {
  const parts: string[] = [];
  for (const result of results) {
    const name = result.toolName.trim();
    if (name.length === 0) continue;
    const detail = summarizeOutput(result.output);
    parts.push(detail.length > 0 ? `${name} (${detail})` : name);
  }
  if (parts.length === 0) return "";
  const note = `Tools: ${parts.join("; ")}`;
  if (note.length <= TOOL_NOTE_CHARS) return note;
  return `${note.slice(0, TOOL_NOTE_CHARS - 1)}…`;
}
