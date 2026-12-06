import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { customAlphabet, nanoid } from "nanoid";
import { z } from "zod";

import { getDb, spreadsheets, spreadsheetSheets } from "@/lib/clients/neon";
import { logger } from "@/lib/observability";

import { SheetQueryError, SpreadsheetUserError } from "../errors";
import { SPREADSHEET_LIMITS } from "../limits";
import {
  COLUMN_TYPES,
  type ParsedSpreadsheet,
  type SheetCatalogEntry,
  type SheetColumn,
  type SheetPreview,
  type SheetQueryResult,
  type SpreadsheetSummary,
} from "../types";
import { previewCell, toDbValue } from "./cell-value";
import { assertReadOnlySheetQuery, wrapCappedQuery } from "./sheet-query-guard";
import { assertAffordablePlan } from "./sheet-query-plan";
import { assertSqlName, assertTableName } from "./sql-ident";

const INSERT_BATCH = 200;
const tableId = customAlphabet("abcdefghijklmnopqrstuvwxyz0123456789", 16);

const StoredColumnSchema = z.object({
  name: z.string(),
  sqlName: z.string().regex(/^[a-z_][a-z0-9_]{0,62}$/),
  type: z.enum(COLUMN_TYPES),
});

const PG_TYPE: Record<(typeof COLUMN_TYPES)[number], string> = {
  integer: "integer",
  numeric: "numeric",
  boolean: "boolean",
  date: "date",
  timestamp: "timestamptz",
  text: "text",
};

function storedColumns(value: unknown): SheetColumn[] {
  const parsed = z.array(StoredColumnSchema).safeParse(value);
  if (!parsed.success) {
    throw new Error("Stored sheet columns are invalid.");
  }
  return parsed.data;
}

function qualifiedTable(tableName: string) {
  return sql`${sql.identifier("sheet_data")}.${sql.identifier(assertTableName(tableName))}`;
}

function createTable(tableName: string, columns: SheetColumn[]) {
  const definitions = [
    sql`${sql.identifier("row_number")} integer not null primary key`,
    ...columns.map((column) => {
      assertSqlName(column.sqlName);
      return sql`${sql.identifier(column.sqlName)} ${sql.raw(PG_TYPE[column.type])}`;
    }),
  ];
  return sql`create table ${qualifiedTable(tableName)} (${sql.join(definitions, sql`, `)})`;
}

function insertRows(
  tableName: string,
  columns: SheetColumn[],
  rows: ParsedSpreadsheet["sheets"][number]["rows"],
  startRowNumber: number,
) {
  const idents = [
    sql.identifier("row_number"),
    ...columns.map((column) => sql.identifier(assertSqlName(column.sqlName))),
  ];
  const tuples = rows.map((row, index) => {
    const values = [
      sql`${startRowNumber + index}`,
      ...columns.map(
        (column, columnIndex) =>
          sql`${toDbValue(row[columnIndex] ?? null, column.type)}`,
      ),
    ];
    return sql`(${sql.join(values, sql`, `)})`;
  });
  return sql`insert into ${qualifiedTable(tableName)} (${sql.join(idents, sql`, `)}) values ${sql.join(tuples, sql`, `)}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function queryRows(result: unknown): Record<string, unknown>[] {
  if (!isRecord(result) || !Array.isArray(result.rows)) return [];
  return result.rows.flatMap((row) => {
    if (!isRecord(row)) return [];
    const parsed: unknown = JSON.parse(JSON.stringify(row));
    return isRecord(parsed) ? [parsed] : [];
  });
}

function toSummary(
  file: { id: string; fileName: string; uploadedAt: Date },
  sheets: {
    id: string;
    sheetName: string;
    rowCount: number;
    columns: unknown;
  }[],
): SpreadsheetSummary {
  return {
    id: file.id,
    fileName: file.fileName,
    uploadedAt: file.uploadedAt.toISOString(),
    sheets: sheets.map((sheet) => ({
      id: sheet.id,
      sheetName: sheet.sheetName,
      rowCount: sheet.rowCount,
      columnCount: storedColumns(sheet.columns).length,
    })),
  };
}

export interface SpreadsheetRepository {
  saveSpreadsheet(input: {
    workspaceId: string;
    fileName: string;
    parsed: ParsedSpreadsheet;
  }): Promise<SpreadsheetSummary>;
  listSpreadsheets(workspaceId: string): Promise<SpreadsheetSummary[]>;
  listSheetCatalog(workspaceId: string): Promise<SheetCatalogEntry[]>;
  querySheets(
    workspaceId: string,
    statement: string,
  ): Promise<SheetQueryResult>;
  getSheetPreview(
    workspaceId: string,
    sheetId: string,
    limit: number,
  ): Promise<SheetPreview>;
  deleteSpreadsheet(workspaceId: string, spreadsheetId: string): Promise<void>;
}

export class DrizzleSpreadsheetRepository implements SpreadsheetRepository {
  async saveSpreadsheet(input: {
    workspaceId: string;
    fileName: string;
    parsed: ParsedSpreadsheet;
  }): Promise<SpreadsheetSummary> {
    const spreadsheetId = nanoid();
    const uploadedAt = new Date();
    const sheets = input.parsed.sheets.map((sheet, index) => ({
      ...sheet,
      id: `${String(index).padStart(3, "0")}_${nanoid(16)}`,
      tableName: `s_${tableId()}`,
    }));

    const db = getDb();
    await db.transaction(async (tx) => {
      await tx.insert(spreadsheets).values({
        id: spreadsheetId,
        workspaceId: input.workspaceId,
        fileName: input.fileName,
        uploadedAt,
      });
      await tx.execute(
        sql`create schema if not exists ${sql.identifier("sheet_data")}`,
      );
      for (const sheet of sheets) {
        await tx.execute(createTable(sheet.tableName, sheet.columns));
        for (
          let offset = 0;
          offset < sheet.rows.length;
          offset += INSERT_BATCH
        ) {
          const batch = sheet.rows.slice(offset, offset + INSERT_BATCH);
          await tx.execute(
            insertRows(sheet.tableName, sheet.columns, batch, offset + 1),
          );
        }
        await tx.insert(spreadsheetSheets).values({
          id: sheet.id,
          spreadsheetId,
          sheetName: sheet.sheetName,
          tableName: sheet.tableName,
          columns: sheet.columns,
          rowCount: sheet.rows.length,
        });
      }
    });

    return toSummary(
      { id: spreadsheetId, fileName: input.fileName, uploadedAt },
      sheets.map((sheet) => ({
        id: sheet.id,
        sheetName: sheet.sheetName,
        rowCount: sheet.rows.length,
        columns: sheet.columns,
      })),
    );
  }

  async listSpreadsheets(workspaceId: string): Promise<SpreadsheetSummary[]> {
    const db = getDb();
    const files = await db
      .select()
      .from(spreadsheets)
      .where(eq(spreadsheets.workspaceId, workspaceId))
      .orderBy(desc(spreadsheets.uploadedAt));
    if (files.length === 0) return [];

    const sheets = await db
      .select()
      .from(spreadsheetSheets)
      .where(
        inArray(
          spreadsheetSheets.spreadsheetId,
          files.map((file) => file.id),
        ),
      )
      .orderBy(asc(spreadsheetSheets.id));

    return files.map((file) =>
      toSummary(
        file,
        sheets.filter((sheet) => sheet.spreadsheetId === file.id),
      ),
    );
  }

  async listSheetCatalog(workspaceId: string): Promise<SheetCatalogEntry[]> {
    const db = getDb();
    const rows = await db
      .select({
        spreadsheetId: spreadsheets.id,
        fileName: spreadsheets.fileName,
        sheetId: spreadsheetSheets.id,
        sheetName: spreadsheetSheets.sheetName,
        tableName: spreadsheetSheets.tableName,
        columns: spreadsheetSheets.columns,
        rowCount: spreadsheetSheets.rowCount,
      })
      .from(spreadsheetSheets)
      .innerJoin(
        spreadsheets,
        eq(spreadsheetSheets.spreadsheetId, spreadsheets.id),
      )
      .where(eq(spreadsheets.workspaceId, workspaceId))
      .orderBy(desc(spreadsheets.uploadedAt), asc(spreadsheetSheets.id));

    return rows.map((row) => ({
      spreadsheetId: row.spreadsheetId,
      fileName: row.fileName,
      sheetId: row.sheetId,
      sheetName: row.sheetName,
      tableName: row.tableName,
      rowCount: row.rowCount,
      columns: storedColumns(row.columns).map((column) => ({
        name: column.name,
        sqlName: column.sqlName,
        type: column.type,
      })),
    }));
  }

  async querySheets(
    workspaceId: string,
    statement: string,
  ): Promise<SheetQueryResult> {
    const catalog = await this.listSheetCatalog(workspaceId);
    if (catalog.length === 0) {
      throw new SheetQueryError(
        "No spreadsheet is uploaded in this workspace.",
      );
    }
    const allowed = new Set(catalog.map((entry) => entry.tableName));
    const checked = assertReadOnlySheetQuery(statement, allowed);
    const byTable = new Map(catalog.map((entry) => [entry.tableName, entry]));
    const sheets = checked.tableNames.flatMap((tableName) => {
      const entry = byTable.get(tableName);
      return entry
        ? [{ fileName: entry.fileName, sheetName: entry.sheetName }]
        : [];
    });
    const rowCap = SPREADSHEET_LIMITS.queryRowCap;
    const wrapped = wrapCappedQuery(checked.sql, rowCap);
    try {
      const result = await getDb().transaction(async (tx) => {
        await tx.execute(sql`set transaction read only`);
        await tx.execute(sql`set local statement_timeout = '5s'`);
        await tx.execute(sql`set local search_path = sheet_data`);
        const explained = await tx.execute(
          sql.raw(`explain (format json) ${wrapped}`),
        );
        assertAffordablePlan(explained);
        return tx.execute(sql.raw(wrapped));
      });
      return toSheetQueryResult(result, checked.sql, sheets, rowCap);
    } catch (error) {
      if (error instanceof SheetQueryError) throw error;
      const message = queryErrorMessage(error);
      logger.warn("spreadsheet.query_failed", { workspaceId, error: message });
      throw new SheetQueryError(message);
    }
  }

  async getSheetPreview(
    workspaceId: string,
    sheetId: string,
    limit: number,
  ): Promise<SheetPreview> {
    const db = getDb();
    const found = await db
      .select({
        sheetId: spreadsheetSheets.id,
        sheetName: spreadsheetSheets.sheetName,
        tableName: spreadsheetSheets.tableName,
        columns: spreadsheetSheets.columns,
        rowCount: spreadsheetSheets.rowCount,
        fileName: spreadsheets.fileName,
      })
      .from(spreadsheetSheets)
      .innerJoin(
        spreadsheets,
        eq(spreadsheetSheets.spreadsheetId, spreadsheets.id),
      )
      .where(
        and(
          eq(spreadsheetSheets.id, sheetId),
          eq(spreadsheets.workspaceId, workspaceId),
        ),
      )
      .limit(1);

    const sheet = found[0];
    if (!sheet) {
      throw new SpreadsheetUserError("Sheet not found.", 404);
    }
    const columns = storedColumns(sheet.columns);
    const bounded = Math.min(Math.max(Math.trunc(limit), 1), 100);
    if (columns.length === 0) {
      return {
        sheetId: sheet.sheetId,
        sheetName: sheet.sheetName,
        fileName: sheet.fileName,
        rowCount: sheet.rowCount,
        columns: [],
        rows: [],
      };
    }

    const selected = columns.map((column) =>
      sql.identifier(assertSqlName(column.sqlName)),
    );
    const result = await db.execute(sql`
      select ${sql.join(selected, sql`, `)}
      from ${qualifiedTable(sheet.tableName)}
      order by ${sql.identifier("row_number")}
      limit ${bounded}
    `);
    const rows = queryRows(result).map((row) =>
      columns.map((column) => previewCell(row[column.sqlName])),
    );

    return {
      sheetId: sheet.sheetId,
      sheetName: sheet.sheetName,
      fileName: sheet.fileName,
      rowCount: sheet.rowCount,
      columns: columns.map((column) => ({
        name: column.name,
        type: column.type,
      })),
      rows,
    };
  }

  async deleteSpreadsheet(
    workspaceId: string,
    spreadsheetId: string,
  ): Promise<void> {
    const db = getDb();
    await db.transaction(async (tx) => {
      const found = await tx
        .select({ id: spreadsheets.id })
        .from(spreadsheets)
        .where(
          and(
            eq(spreadsheets.id, spreadsheetId),
            eq(spreadsheets.workspaceId, workspaceId),
          ),
        )
        .limit(1);
      if (!found[0]) {
        throw new SpreadsheetUserError("Spreadsheet not found.", 404);
      }

      const sheets = await tx
        .select({ tableName: spreadsheetSheets.tableName })
        .from(spreadsheetSheets)
        .where(eq(spreadsheetSheets.spreadsheetId, spreadsheetId));

      for (const sheet of sheets) {
        await tx.execute(
          sql`drop table if exists ${qualifiedTable(sheet.tableName)}`,
        );
      }
      await tx.delete(spreadsheets).where(eq(spreadsheets.id, spreadsheetId));
    });
  }
}

function cellValue(value: unknown): string | number | boolean | null {
  if (value === null || value === undefined) return null;
  if (typeof value === "string" || typeof value === "boolean") return value;
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  return JSON.stringify(value);
}

function columnNames(
  result: unknown,
  rows: Record<string, unknown>[],
): string[] {
  if (isRecord(result) && Array.isArray(result.fields)) {
    const names = result.fields.flatMap((field) => {
      if (!isRecord(field) || typeof field.name !== "string") return [];
      return [field.name];
    });
    if (names.length > 0) return names;
  }
  return Object.keys(rows[0] ?? {});
}

function toSheetQueryResult(
  result: unknown,
  statement: string,
  sheets: SheetQueryResult["sheets"],
  rowCap: number,
): SheetQueryResult {
  const records = queryRows(Array.isArray(result) ? { rows: result } : result);
  const truncated = records.length > rowCap;
  const kept = truncated ? records.slice(0, rowCap) : records;
  const names = columnNames(result, kept);
  return {
    columns: names.map((name) => ({ name })),
    rows: kept.map((row) => names.map((name) => cellValue(row[name]))),
    sql: statement,
    truncated,
    sheets,
  };
}

function queryErrorMessage(error: unknown): string {
  const messages: string[] = [];
  const seen = new Set<unknown>();
  let current: unknown = error;
  while (isRecord(current) && !seen.has(current)) {
    seen.add(current);
    if (typeof current.message === "string") messages.push(current.message);
    current = current.cause;
  }
  const preferred = messages.find(
    (message) =>
      !message.startsWith("Failed query") &&
      /column|relation|syntax|does not exist|timeout|permission|read-only|invalid/i.test(
        message,
      ),
  );
  if (!preferred) {
    return "The query failed. Check the table and column names from listSheets and try again.";
  }
  return preferred.replace(/\s+/g, " ").slice(0, 500);
}
