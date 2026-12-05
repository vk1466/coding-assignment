import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";
import * as XLSX from "xlsx";

import { SpreadsheetUserError } from "../errors";
import { parseSpreadsheet } from "./parse-spreadsheet";

function csv(text: string, fileName = "data.csv") {
  return parseSpreadsheet({
    fileName,
    bytes: new TextEncoder().encode(text),
  });
}

describe("parseSpreadsheet", () => {
  it("parses the sales sample and infers column types", () => {
    const bytes = new Uint8Array(
      readFileSync(path.join(process.cwd(), "samples/sales.csv")),
    );
    const parsed = parseSpreadsheet({ fileName: "sales.csv", bytes });
    expect(parsed.sheets).toHaveLength(1);
    const sheet = parsed.sheets[0];
    expect(sheet?.sheetName).toBe("sales");
    expect(sheet?.rows).toHaveLength(4);
    expect(sheet?.columns.map((column) => [column.name, column.type])).toEqual([
      ["Order ID", "integer"],
      ["Region", "text"],
      ["Amount", "numeric"],
      ["Closed", "boolean"],
      ["Sold On", "date"],
      ["Notes", "text"],
    ]);
    expect(sheet?.rows[0]?.[1]).toBe("North");
  });

  it("parses every tab of an xlsx workbook", () => {
    const sales = XLSX.utils.aoa_to_sheet([
      ["Order ID", "Region", "Amount", "Closed", "Sold On"],
      [1001, "North", 19.5, true, new Date(Date.UTC(2024, 0, 15))],
      [1002, "South", 40, false, new Date(Date.UTC(2024, 1, 2))],
    ]);
    const targets = XLSX.utils.aoa_to_sheet([
      ["Region", "Year", "Target"],
      ["North", 2024, 1200],
      ["South", 2024, 900],
    ]);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, sales, "Sales");
    XLSX.utils.book_append_sheet(workbook, targets, "Targets");
    const bytes = XLSX.write(workbook, {
      type: "buffer",
      bookType: "xlsx",
    }) as Buffer;

    const parsed = parseSpreadsheet({
      fileName: "multi-tab.xlsx",
      bytes: new Uint8Array(bytes),
    });

    expect(parsed.sheets.map((sheet) => sheet.sheetName)).toEqual([
      "Sales",
      "Targets",
    ]);
    expect(parsed.sheets[0]?.columns.map((column) => column.type)).toEqual([
      "integer",
      "text",
      "numeric",
      "boolean",
      "date",
    ]);
    expect(parsed.sheets[1]?.rows).toHaveLength(2);
    expect(parsed.sheets[1]?.columns.map((column) => column.sqlName)).toEqual([
      "region",
      "year",
      "target",
    ]);
  });

  it("reads the committed multi-tab sample", () => {
    const bytes = new Uint8Array(
      readFileSync(path.join(process.cwd(), "samples/multi-tab.xlsx")),
    );
    const parsed = parseSpreadsheet({ fileName: "multi-tab.xlsx", bytes });
    expect(parsed.sheets.map((sheet) => sheet.sheetName)).toEqual([
      "Sales",
      "Targets",
    ]);
    expect(parsed.sheets[0]?.rows.length).toBeGreaterThan(0);
    expect(parsed.sheets[1]?.rows.length).toBeGreaterThan(0);
  });

  it("rejects empty files, bad workbooks, and sheets over the row limit", () => {
    expect(() => csv("")).toThrow(SpreadsheetUserError);
    expect(() => csv("")).toThrow(/no rows to import/);
    expect(() =>
      parseSpreadsheet({
        fileName: "bad.xlsx",
        bytes: new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0, 0, 0, 0]),
      }),
    ).toThrow(/Could not read this file/);
    expect(() => csv("Name\nA\nB", "tiny.csv")).not.toThrow();
    expect(() =>
      parseSpreadsheet(
        {
          fileName: "tiny.csv",
          bytes: new TextEncoder().encode("Name\nA\nB"),
        },
        { maxRowsPerSheet: 1, maxColumns: 100 },
      ),
    ).toThrow(/Sheet has 2 rows; max is 1/);
  });
});
