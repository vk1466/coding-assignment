import { SheetQueryError } from "../errors";

export type Token =
  | { kind: "word"; value: string }
  | { kind: "ident"; value: string }
  | { kind: "punct"; value: string }
  | { kind: "other" };

function sheetQueryError(message: string): SheetQueryError {
  return new SheetQueryError(message);
}

function isIdentChar(char: string | undefined): boolean {
  return char !== undefined && /[A-Za-z0-9_]/u.test(char);
}

function readStandardString(
  source: string,
  start: number,
): { text: string; next: number } {
  let text = "'";
  let index = start + 1;
  while (index < source.length) {
    const char = source[index] ?? "";
    text += char;
    index += 1;
    if (char === "'") {
      if (source[index] === "'") {
        text += "'";
        index += 1;
        continue;
      }
      return { text, next: index };
    }
  }
  throw sheetQueryError("The query has an unclosed string.");
}

function readEscapeString(
  source: string,
  start: number,
): { text: string; next: number } {
  let text = source.slice(start, start + 2);
  let index = start + 2;
  while (index < source.length) {
    const char = source[index] ?? "";
    if (char === "\\") {
      const escaped = source[index + 1];
      if (escaped === undefined) {
        throw sheetQueryError("The query has an unclosed string.");
      }
      text += char + escaped;
      index += 2;
      continue;
    }
    text += char;
    index += 1;
    if (char === "'") {
      if (source[index] === "'") {
        text += "'";
        index += 1;
        continue;
      }
      return { text, next: index };
    }
  }
  throw sheetQueryError("The query has an unclosed string.");
}

function readQuotedIdent(
  source: string,
  start: number,
): { text: string; value: string; next: number } {
  let text = '"';
  let value = "";
  let index = start + 1;
  while (index < source.length) {
    const char = source[index] ?? "";
    text += char;
    index += 1;
    if (char === '"') {
      if (source[index] === '"') {
        text += '"';
        value += '"';
        index += 1;
        continue;
      }
      return { text, value, next: index };
    }
    value += char;
  }
  throw sheetQueryError("The query has an unclosed identifier.");
}

function readDollarQuote(
  source: string,
  start: number,
): { text: string; next: number } | null {
  const match = /^\$([A-Za-z_][A-Za-z0-9_]*)?\$/u.exec(source.slice(start));
  if (!match) return null;
  const tag = match[0];
  const end = source.indexOf(tag, start + tag.length);
  if (end === -1) {
    throw sheetQueryError("The query has an unclosed string.");
  }
  const next = end + tag.length;
  return { text: source.slice(start, next), next };
}

function hasMoreSql(rest: string): boolean {
  let index = 0;
  while (index < rest.length) {
    const char = rest[index];
    const next = rest[index + 1];
    if (char === " " || char === "\n" || char === "\t" || char === "\r") {
      index += 1;
      continue;
    }
    if (char === "-" && next === "-") {
      index += 2;
      while (index < rest.length && rest[index] !== "\n") index += 1;
      continue;
    }
    if (char === "/" && next === "*") {
      const end = rest.indexOf("*/", index + 2);
      if (end === -1) return true;
      index = end + 2;
      continue;
    }
    return true;
  }
  return false;
}

export function tokenize(source: string): { sql: string; tokens: Token[] } {
  if (source.includes("\0")) {
    throw sheetQueryError("The query contains an unsupported character.");
  }
  const tokens: Token[] = [];
  let sql = "";
  let index = 0;
  while (index < source.length) {
    const char = source[index] ?? "";
    const next = source[index + 1];
    if (char === " " || char === "\n" || char === "\t" || char === "\r") {
      sql += char;
      index += 1;
      continue;
    }
    if (char === "-" && next === "-") {
      index += 2;
      while (index < source.length && source[index] !== "\n") index += 1;
      sql += " ";
      continue;
    }
    if (char === "/" && next === "*") {
      const end = source.indexOf("*/", index + 2);
      if (end === -1) {
        throw sheetQueryError("The query has an unclosed comment.");
      }
      index = end + 2;
      sql += " ";
      continue;
    }
    if (char === "'") {
      const parsed = readStandardString(source, index);
      sql += parsed.text;
      tokens.push({ kind: "other" });
      index = parsed.next;
      continue;
    }
    if (
      (char === "E" || char === "e") &&
      next === "'" &&
      !isIdentChar(source[index - 1])
    ) {
      const parsed = readEscapeString(source, index);
      sql += parsed.text;
      tokens.push({ kind: "other" });
      index = parsed.next;
      continue;
    }
    if (char === "$") {
      const parsed = readDollarQuote(source, index);
      if (parsed) {
        sql += parsed.text;
        tokens.push({ kind: "other" });
        index = parsed.next;
        continue;
      }
    }
    if (char === '"') {
      const parsed = readQuotedIdent(source, index);
      sql += parsed.text;
      tokens.push({ kind: "ident", value: parsed.value });
      index = parsed.next;
      continue;
    }
    if (char === ";") {
      if (hasMoreSql(source.slice(index + 1))) {
        throw sheetQueryError("Send one SQL statement at a time.");
      }
      break;
    }
    if (/[0-9]/u.test(char)) {
      let end = index + 1;
      while (end < source.length && /[0-9.]/u.test(source[end] ?? "")) end += 1;
      sql += source.slice(index, end);
      tokens.push({ kind: "other" });
      index = end;
      continue;
    }
    if (/[A-Za-z_]/u.test(char)) {
      let end = index + 1;
      while (end < source.length && /[A-Za-z0-9_$]/u.test(source[end] ?? "")) {
        end += 1;
      }
      const raw = source.slice(index, end);
      sql += raw;
      tokens.push({ kind: "word", value: raw.toLowerCase() });
      index = end;
      continue;
    }
    sql += char;
    if (char === "." || char === "," || char === "(" || char === ")") {
      tokens.push({ kind: "punct", value: char });
    } else {
      tokens.push({ kind: "other" });
    }
    index += 1;
  }
  return { sql: sql.trim(), tokens };
}
