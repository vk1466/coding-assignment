import type { CellValue, ColumnType } from "../types";

type Kind = "integer" | "numeric" | "boolean" | "date" | "timestamp" | "text";

const INT4_MIN = -2_147_483_648;
const INT4_MAX = 2_147_483_647;

function isMidnight(value: Date, utc: boolean): boolean {
  if (utc) {
    return (
      value.getUTCHours() === 0 &&
      value.getUTCMinutes() === 0 &&
      value.getUTCSeconds() === 0 &&
      value.getUTCMilliseconds() === 0
    );
  }
  return (
    value.getHours() === 0 &&
    value.getMinutes() === 0 &&
    value.getSeconds() === 0 &&
    value.getMilliseconds() === 0
  );
}

function isIsoDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (
    !Number.isInteger(year) ||
    !Number.isInteger(month) ||
    !Number.isInteger(day)
  ) {
    return false;
  }
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

function isTimestamp(value: string): boolean {
  if (
    !/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})?$/.test(
      value,
    )
  ) {
    return false;
  }
  const parsed = new Date(
    value.includes("T") ? value : value.replace(" ", "T"),
  );
  return !Number.isNaN(parsed.getTime());
}

function classify(value: CellValue): Kind | "empty" {
  if (value === null) return "empty";
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return "text";
    return isMidnight(value, true) || isMidnight(value, false)
      ? "date"
      : "timestamp";
  }
  if (typeof value === "boolean") return "boolean";
  if (typeof value === "number") {
    if (!Number.isFinite(value)) return "text";
    if (Number.isInteger(value) && value >= INT4_MIN && value <= INT4_MAX) {
      return "integer";
    }
    return "numeric";
  }

  const text = value.trim();
  if (text.length === 0) return "empty";
  if (/^(true|false|yes|no)$/i.test(text)) return "boolean";
  if (/^-?\d+$/.test(text)) {
    if (/^-?0\d+/.test(text)) return "text";
    const parsed = Number(text);
    if (Number.isInteger(parsed) && parsed >= INT4_MIN && parsed <= INT4_MAX) {
      return "integer";
    }
    return "numeric";
  }
  if (/^-?(?:\d+\.\d+|\d+\.|\.\d+)(?:e[+-]?\d+)?$/i.test(text)) {
    return Number.isFinite(Number(text)) ? "numeric" : "text";
  }
  if (/^-?\d+e[+-]?\d+$/i.test(text)) {
    return Number.isFinite(Number(text)) ? "numeric" : "text";
  }
  if (isIsoDate(text)) return "date";
  if (isTimestamp(text)) return "timestamp";
  return "text";
}

export function inferColumnType(values: readonly CellValue[]): ColumnType {
  const kinds = new Set<Kind>();
  for (const value of values) {
    const kind = classify(value);
    if (kind !== "empty") kinds.add(kind);
  }
  if (kinds.size === 0) return "text";
  if (kinds.size === 1) {
    const only = [...kinds][0];
    if (
      only === "integer" ||
      only === "numeric" ||
      only === "boolean" ||
      only === "date" ||
      only === "timestamp"
    ) {
      return only;
    }
    return "text";
  }
  if ([...kinds].every((kind) => kind === "integer" || kind === "numeric")) {
    return "numeric";
  }
  if ([...kinds].every((kind) => kind === "date" || kind === "timestamp")) {
    return "timestamp";
  }
  return "text";
}
