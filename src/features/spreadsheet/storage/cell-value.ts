import type { CellValue, ColumnType } from "../types";

function formatDate(value: Date): string {
  const utcMidnight =
    value.getUTCHours() === 0 &&
    value.getUTCMinutes() === 0 &&
    value.getUTCSeconds() === 0 &&
    value.getUTCMilliseconds() === 0;
  const year = utcMidnight ? value.getUTCFullYear() : value.getFullYear();
  const month = (utcMidnight ? value.getUTCMonth() : value.getMonth()) + 1;
  const day = utcMidnight ? value.getUTCDate() : value.getDate();
  return `${String(year)}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function toDbValue(
  value: CellValue,
  type: ColumnType,
): string | number | boolean | null {
  if (value === null || (typeof value === "string" && value.trim() === "")) {
    return null;
  }
  switch (type) {
    case "integer": {
      const parsed = typeof value === "number" ? value : Number(String(value));
      return Number.isInteger(parsed) ? parsed : null;
    }
    case "numeric":
      if (typeof value === "number") return String(value);
      if (typeof value === "string") return value.trim();
      return String(value);
    case "boolean":
      if (typeof value === "boolean") return value;
      return /^(true|yes)$/i.test(String(value).trim());
    case "date":
      return value instanceof Date
        ? formatDate(value)
        : String(value).slice(0, 10);
    case "timestamp":
      if (value instanceof Date) return value.toISOString();
      return new Date(String(value)).toISOString();
    case "text":
      return value instanceof Date ? value.toISOString() : String(value);
  }
}

export function previewCell(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean")
    return String(value);
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value.toISOString();
  }
  return null;
}
