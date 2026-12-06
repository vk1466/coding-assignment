import { hideInternalTables } from "@/core/public-error";
import { isRecord } from "@/lib/type-guards";

export interface ToolActivity {
  id: string;
  label: string;
  sql?: string;
  truncated: boolean;
}

function readSql(value: unknown): string | undefined {
  if (!isRecord(value) || typeof value.sql !== "string") return undefined;
  const sql = value.sql.trim();
  return sql.length > 0 ? sql : undefined;
}

function sheetNameList(value: unknown): string[] {
  if (!isRecord(value) || !Array.isArray(value.sheets)) return [];
  const names: string[] = [];
  for (const sheet of value.sheets) {
    if (!isRecord(sheet) || typeof sheet.sheetName !== "string") continue;
    const name = sheet.sheetName.trim();
    if (name.length > 0 && !names.includes(name)) names.push(name);
  }
  return names;
}

function readSheetNames(value: unknown): string | undefined {
  const names = sheetNameList(value);
  return names.length > 0 ? names.join(", ") : undefined;
}

function failureLabel(name: string): string {
  if (name === "querySheets" || name === "listSheets") {
    return "Couldn't run that query, trying again";
  }
  if (
    name === "scheduleMessage" ||
    name === "cancelScheduledMessage" ||
    name === "listScheduledMessages"
  ) {
    return "Couldn't update that reminder";
  }
  return "Couldn't finish that step";
}

function toolLabel(
  name: string,
  failed: boolean,
  state: string,
  output: unknown,
): string {
  if (failed) return failureLabel(name);
  if (name === "listSheets") {
    return state === "output-available" ? "Listed sheets" : "Listing sheets…";
  }
  if (name === "querySheets") {
    const sheets = readSheetNames(output);
    if (sheets) return `Queried ${sheets}`;
    return state === "output-available" ? "Queried sheet" : "Querying…";
  }
  return state === "output-available" ? name : `${name}…`;
}

/**
 * What the chat UI shows for one tool part. `errorText` is ignored so a
 * database message or model instruction never reaches the user.
 */
export function toolActivityFromPart(part: unknown): ToolActivity | null {
  if (!isRecord(part) || typeof part.type !== "string") return null;
  const name =
    part.type === "dynamic-tool" && typeof part.toolName === "string"
      ? part.toolName
      : part.type.startsWith("tool-")
        ? part.type.slice("tool-".length)
        : null;
  if (!name || typeof part.toolCallId !== "string") return null;
  const state = typeof part.state === "string" ? part.state : "";
  const rejected = isRecord(part.output) && part.output.ok === false;
  const failed = state === "output-error" || rejected;
  const rawSql =
    !failed && name === "querySheets"
      ? (readSql(part.output) ?? readSql(part.input))
      : undefined;
  const sql = rawSql
    ? hideInternalTables(rawSql, sheetNameList(part.output))
    : undefined;
  return {
    id: part.toolCallId,
    label: toolLabel(name, failed, state, part.output),
    ...(sql ? { sql } : {}),
    truncated:
      state === "output-available" &&
      isRecord(part.output) &&
      part.output.truncated === true,
  };
}
