import { SheetQueryError } from "../errors";
import { SPREADSHEET_LIMITS } from "../limits";
import { sqlCallProblem } from "./allowed-sql-functions";

const TABLE_NAME = /^s_[a-z0-9]{16}$/;

const FORBIDDEN_WORDS = new Set([
  "alter",
  "analyze",
  "begin",
  "call",
  "checkpoint",
  "cluster",
  "comment",
  "commit",
  "copy",
  "create",
  "deallocate",
  "delete",
  "discard",
  "do",
  "drop",
  "execute",
  "explain",
  "grant",
  "import",
  "insert",
  "into",
  "listen",
  "load",
  "lock",
  "merge",
  "notify",
  "prepare",
  "reassign",
  "refresh",
  "reindex",
  "reset",
  "revoke",
  "rollback",
  "savepoint",
  "security",
  "set",
  "set_config",
  "show",
  "truncate",
  "unlisten",
  "update",
  "vacuum",
]);

const CLAUSE_END = new Set([
  "except",
  "fetch",
  "for",
  "group",
  "having",
  "intersect",
  "limit",
  "offset",
  "order",
  "union",
  "where",
  "window",
]);

const JOIN_WORDS = new Set([
  "cross",
  "full",
  "inner",
  "join",
  "left",
  "natural",
  "right",
]);

type Token =
  | { kind: "word"; value: string }
  | { kind: "ident"; value: string }
  | { kind: "punct"; value: string }
  | { kind: "other" };

export interface ReadOnlySheetQuery {
  sql: string;
  tableNames: string[];
}

function sheetQueryError(message: string): SheetQueryError {
  return new SheetQueryError(message);
}

function isBlockedSchema(name: string): boolean {
  const lower = name.toLowerCase();
  return (
    lower === "public" ||
    lower === "information_schema" ||
    lower === "pg_catalog" ||
    lower === "pg_toast" ||
    lower.startsWith("pg_")
  );
}

function tableError(name: string): SheetQueryError {
  if (TABLE_NAME.test(name)) {
    return sheetQueryError("That sheet table is not in this workspace.");
  }
  return sheetQueryError("Only this workspace's sheet tables can be queried.");
}

function schemaError(): SheetQueryError {
  return sheetQueryError(
    "Only sheet_data tables in this workspace can be queried.",
  );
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

function tokenize(source: string): { sql: string; tokens: Token[] } {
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

function tokenName(token: Token | undefined): string | null {
  if (!token) return null;
  if (token.kind === "word" || token.kind === "ident") return token.value;
  return null;
}

function isWord(token: Token | undefined, value: string): boolean {
  return token?.kind === "word" && token.value === value;
}

function isPunct(token: Token | undefined, value: string): boolean {
  return token?.kind === "punct" && token.value === value;
}

function skipParens(tokens: Token[], start: number): number {
  let depth = 0;
  for (let index = start; index < tokens.length; index += 1) {
    const token = tokens[index];
    if (token?.kind === "punct" && token.value === "(") depth += 1;
    if (token?.kind === "punct" && token.value === ")") {
      depth -= 1;
      if (depth === 0) return index + 1;
    }
  }
  throw sheetQueryError("The query has unbalanced parentheses.");
}

function collectCtes(tokens: Token[]): Set<string> {
  const ctes = new Set<string>();
  const first = tokens[0];
  if (first?.kind !== "word" || first.value !== "with") return ctes;
  let index = 1;
  if (isWord(tokens[index], "recursive")) index += 1;
  while (index < tokens.length) {
    const name = tokenName(tokens[index]);
    const ahead = tokens[index + 1];
    const looksLikeCte = isWord(ahead, "as") || isPunct(ahead, "(");
    if (!name || !looksLikeCte) break;
    ctes.add(name);
    index += 1;
    if (isPunct(tokens[index], "(")) index = skipParens(tokens, index);
    if (!isWord(tokens[index], "as")) {
      throw sheetQueryError("The WITH query is invalid.");
    }
    index += 1;
    if (isWord(tokens[index], "not")) index += 1;
    if (isWord(tokens[index], "materialized")) index += 1;
    if (!isPunct(tokens[index], "(")) {
      throw sheetQueryError("The WITH query is invalid.");
    }
    index = skipParens(tokens, index);
    if (isPunct(tokens[index], ",")) {
      index += 1;
      continue;
    }
    break;
  }
  return ctes;
}

function readChain(
  tokens: Token[],
  start: number,
): { names: string[]; next: number } | null {
  const first = tokenName(tokens[start]);
  if (!first) return null;
  const names = [first];
  let index = start + 1;
  while (isPunct(tokens[index], ".") && tokenName(tokens[index + 1])) {
    const name = tokenName(tokens[index + 1]);
    if (!name) break;
    names.push(name);
    index += 2;
  }
  return { names, next: index };
}

function rememberTable(
  tables: string[],
  name: string,
  allowed: ReadonlySet<string>,
): void {
  if (!allowed.has(name)) throw tableError(name);
  if (!tables.includes(name)) tables.push(name);
}

function assertChain(
  names: string[],
  allowed: ReadonlySet<string>,
  tables: string[],
): void {
  const schema = names[0];
  const table = names[1];
  if (names.length > 3 || !schema) throw schemaError();
  if (names.length === 3) {
    if (schema !== "sheet_data" || !table) throw schemaError();
    rememberTable(tables, table, allowed);
    return;
  }
  if (names.length !== 2 || !table) return;
  if (schema === "sheet_data") {
    rememberTable(tables, table, allowed);
    return;
  }
  if (isBlockedSchema(schema)) throw schemaError();
}

function skipAlias(tokens: Token[], start: number): number {
  const token = tokens[start];
  if (token?.kind === "word" && token.value === "as") {
    const alias = tokenName(tokens[start + 1]);
    if (!alias) throw sheetQueryError("The query has an invalid table alias.");
    return start + 2;
  }
  if (!token) return start;
  if (
    token.kind === "word" &&
    (CLAUSE_END.has(token.value) ||
      JOIN_WORDS.has(token.value) ||
      token.value === "on" ||
      token.value === "using")
  ) {
    return start;
  }
  if (token.kind === "word" || token.kind === "ident") return start + 1;
  return start;
}

function readTable(
  tokens: Token[],
  start: number,
  allowed: ReadonlySet<string>,
  ctes: ReadonlySet<string>,
  tables: string[],
): number {
  let index = start;
  while (isWord(tokens[index], "only") || isWord(tokens[index], "lateral")) {
    index += 1;
  }
  if (isPunct(tokens[index], "(")) return index;
  const chain = readChain(tokens, index);
  if (!chain) {
    throw sheetQueryError("Only this workspace's sheet tables can be queried.");
  }
  if (chain.names.length === 1) {
    const name = chain.names[0];
    if (!name) throw tableError("");
    if (!ctes.has(name)) rememberTable(tables, name, allowed);
  } else {
    assertChain(chain.names, allowed, tables);
  }
  return skipAlias(tokens, chain.next);
}

function readFromList(
  tokens: Token[],
  start: number,
  allowed: ReadonlySet<string>,
  ctes: ReadonlySet<string>,
  tables: string[],
): number {
  let index = readTable(tokens, start, allowed, ctes, tables);
  while (isPunct(tokens[index], ",")) {
    index = readTable(tokens, index + 1, allowed, ctes, tables);
  }
  return index;
}

function opensSubquery(tokens: Token[], openIndex: number): boolean {
  let index = openIndex + 1;
  while (isPunct(tokens[index], "(")) index += 1;
  const token = tokens[index];
  return (
    token?.kind === "word" &&
    (token.value === "select" || token.value === "with")
  );
}

function assertAllowedCalls(tokens: Token[]): void {
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index];
    if (token?.kind !== "word" && token?.kind !== "ident") continue;
    const called = isPunct(tokens[index + 1], "(");
    if (token.kind === "ident" && !called) continue;
    const problem = sqlCallProblem(token.value.toLowerCase(), called);
    if (problem) throw sheetQueryError(problem);
  }
}

function safeAllowed(names: ReadonlySet<string>): Set<string> {
  const allowed = new Set<string>();
  for (const name of names) {
    if (TABLE_NAME.test(name)) allowed.add(name);
  }
  return allowed;
}

/** Outer limit so the database returns at most `rowCap` rows plus one truncation marker. */
export function wrapCappedQuery(statement: string, rowCap: number): string {
  const cap = Math.max(0, Math.trunc(rowCap));
  return `select * from (\n${statement}\n) as sheet_query limit ${String(cap + 1)}`;
}

/**
 * Accepts one read-only SELECT or WITH against the workspace's sheet tables.
 * Returns the comment-stripped statement that is safe to execute.
 */
export function assertReadOnlySheetQuery(
  statement: string,
  allowedTableNames: ReadonlySet<string>,
): ReadOnlySheetQuery {
  const trimmed = statement.trim();
  if (trimmed.length === 0) {
    throw sheetQueryError("The query is empty.");
  }
  if (trimmed.length > SPREADSHEET_LIMITS.maxQueryChars) {
    throw sheetQueryError("The query is too long.");
  }
  const { sql, tokens } = tokenize(trimmed);
  if (sql.length === 0) throw sheetQueryError("The query is empty.");
  for (const token of tokens) {
    if (token.kind === "word" && FORBIDDEN_WORDS.has(token.value)) {
      throw sheetQueryError(
        `Only a read-only SELECT or WITH query is allowed ("${token.value}" is not).`,
      );
    }
  }
  assertAllowedCalls(tokens);
  const first = tokens[0];
  if (
    first?.kind !== "word" ||
    (first.value !== "select" && first.value !== "with")
  ) {
    throw sheetQueryError("The query must start with SELECT or WITH.");
  }

  const allowed = safeAllowed(allowedTableNames);
  const ctes = collectCtes(tokens);
  const tables: string[] = [];
  const parenStack: boolean[] = [];
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index];
    if (token?.kind === "punct" && token.value === "(") {
      parenStack.push(opensSubquery(tokens, index));
      continue;
    }
    if (token?.kind === "punct" && token.value === ")") {
      parenStack.pop();
      continue;
    }
    if (token?.kind !== "word") continue;
    if (token.value !== "from" && token.value !== "join") continue;
    if (parenStack.some((subquery) => !subquery)) continue;
    const next = tokens[index + 1];
    if (next?.kind === "punct" && next.value === "(") continue;
    index = readFromList(tokens, index + 1, allowed, ctes, tables) - 1;
  }
  for (let index = 0; index < tokens.length; index += 1) {
    const chain = readChain(tokens, index);
    if (!chain || chain.names.length < 2) continue;
    assertChain(chain.names, allowed, tables);
    index = chain.next - 1;
  }
  if (tables.length === 0) {
    throw sheetQueryError(
      "Query a sheet table from listSheets (schema sheet_data).",
    );
  }
  return { sql, tableNames: tables };
}
