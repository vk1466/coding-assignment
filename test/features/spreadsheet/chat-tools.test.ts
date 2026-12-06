import { describe, expect, it } from "vitest";

import { createSpreadsheetChatTools } from "@/features/spreadsheet/chat-tools";
import { assertReadOnlySheetQuery } from "@/features/spreadsheet/data/sheet-query-guard";
import { type SpreadsheetRepository } from "@/features/spreadsheet/data/spreadsheet-repository";
import { SheetQueryError } from "@/features/spreadsheet/errors";
import { SpreadsheetService } from "@/features/spreadsheet/spreadsheet-service";
import {
  type SheetCatalogEntry,
  type SheetPreview,
  type SheetQueryResult,
  type SpreadsheetSummary,
} from "@/features/spreadsheet/types";

const TABLE = "s_abcdefghijklmnop";

const salesSheet: SheetCatalogEntry = {
  spreadsheetId: "file-1",
  fileName: "sales.csv",
  sheetId: "sheet-1",
  sheetName: "sales",
  tableName: TABLE,
  rowCount: 4,
  columns: [
    { name: "Region", sqlName: "region", type: "text" },
    { name: "Amount", sqlName: "amount", type: "numeric" },
    { name: "Order ID", sqlName: "order_id", type: "text" },
    { name: "Unit Price", sqlName: "unit_price", type: "numeric" },
  ],
};

class FakeSpreadsheetRepository implements SpreadsheetRepository {
  saveSpreadsheet(): Promise<SpreadsheetSummary> {
    return Promise.reject(new Error("not used"));
  }

  listSpreadsheets(): Promise<SpreadsheetSummary[]> {
    return Promise.resolve([]);
  }

  getSheetPreview(): Promise<SheetPreview> {
    return Promise.reject(new Error("not used"));
  }

  deleteSpreadsheet(): Promise<void> {
    return Promise.resolve();
  }

  listSheetCatalog(workspaceId: string): Promise<SheetCatalogEntry[]> {
    return Promise.resolve(workspaceId === "workspace-a" ? [salesSheet] : []);
  }

  async querySheets(
    workspaceId: string,
    statement: string,
  ): Promise<SheetQueryResult> {
    if (/order id/i.test(statement)) {
      throw new SheetQueryError('column "Order ID" does not exist');
    }
    const catalog = await this.listSheetCatalog(workspaceId);
    if (catalog.length === 0) {
      throw new SheetQueryError(
        "No spreadsheet is uploaded in this workspace.",
      );
    }
    const checked = assertReadOnlySheetQuery(
      statement,
      new Set(catalog.map((entry) => entry.tableName)),
    );
    return {
      columns: [{ name: "total" }],
      rows: [[167.75]],
      sql: checked.sql,
      truncated: false,
      sheets: catalog
        .filter((entry) => checked.tableNames.includes(entry.tableName))
        .map((entry) => ({
          fileName: entry.fileName,
          sheetName: entry.sheetName,
        })),
    };
  }
}

const options = {
  toolCallId: "call-1",
  messages: [],
  context: undefined,
} as never;

function toolsFor(workspaceId: string) {
  return createSpreadsheetChatTools({
    workspaceId,
    spreadsheets: new SpreadsheetService(new FakeSpreadsheetRepository()),
  });
}

describe("spreadsheet chat tools", () => {
  it("lists sheets for the request workspace only", async () => {
    const listed = await toolsFor("workspace-a").listSheets.execute(
      {},
      options,
    );
    expect(listed).toMatchObject({
      spreadsheets: [
        {
          fileName: "sales.csv",
          sheets: [
            {
              sheetName: "sales",
              qualifiedTable: `sheet_data.${TABLE}`,
              columns: [
                {
                  name: "Region",
                  sqlName: "region",
                  type: "text",
                  sqlColumn: "region (original header 'Region')",
                },
                {
                  name: "Amount",
                  sqlName: "amount",
                  type: "numeric",
                  sqlColumn: "amount (original header 'Amount')",
                },
                {
                  name: "Order ID",
                  sqlName: "order_id",
                  type: "text",
                  sqlColumn: "order_id (original header 'Order ID')",
                },
                {
                  name: "Unit Price",
                  sqlName: "unit_price",
                  type: "numeric",
                  sqlColumn: "unit_price (original header 'Unit Price')",
                },
              ],
            },
          ],
        },
      ],
    });

    const empty = await toolsFor("workspace-b").listSheets.execute({}, options);
    expect(empty).toEqual({ spreadsheets: [] });
  });

  it("returns query rows from the fake repository", async () => {
    const result = await toolsFor("workspace-a").querySheets.execute(
      { sql: `select sum(amount) as total from sheet_data.${TABLE}` },
      options,
    );
    expect(result).toMatchObject({
      columns: [{ name: "total" }],
      rows: [[167.75]],
      truncated: false,
      sheets: [{ sheetName: "sales" }],
    });
  });

  it("returns a tool error the model can retry", async () => {
    const query = toolsFor("workspace-a").querySheets;
    await expect(
      query.execute({ sql: `delete from sheet_data.${TABLE}` }, options),
    ).rejects.toThrow(/read-only/i);
    await expect(
      query.execute({ sql: `delete from sheet_data.${TABLE}` }, options),
    ).rejects.toThrow(/Do not state numbers from this rejected query/);
    await expect(
      query.execute(
        { sql: "select * from information_schema.tables" },
        options,
      ),
    ).rejects.toThrow(/sheet_data/i);
    await expect(
      query.execute(
        { sql: "select * from sheet_data.s_zzzzzzzzzzzzzzzz" },
        options,
      ),
    ).rejects.toThrow(/not in this workspace/i);
  });

  it("tells the model the valid SQL columns when a header is not a column", async () => {
    const query = toolsFor("workspace-a").querySheets;
    await expect(
      query.execute(
        { sql: `select "Order ID" from sheet_data.${TABLE}` },
        options,
      ),
    ).rejects.toThrow(/order_id \(header 'Order ID'\)/);
    await expect(
      query.execute(
        { sql: `select "Order ID" from sheet_data.${TABLE}` },
        options,
      ),
    ).rejects.toThrow(/unit_price \(header 'Unit Price'\)/);
    await expect(
      query.execute(
        { sql: `select "Order ID" from sheet_data.${TABLE}` },
        options,
      ),
    ).rejects.toThrow(/Do not state numbers from this rejected query/);
  });
});
