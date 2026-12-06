/** The last path segment of a client-supplied file name, trimmed. */
export function baseFileName(name: string): string {
  return name.split(/[/\\]/u).pop()?.trim() ?? "";
}
