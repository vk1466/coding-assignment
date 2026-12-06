import { describe, expect, it } from "vitest";

import { sanitizeColumnNames } from "@/features/spreadsheet/parse/sanitize-column-name";

const SAFE_IDENT = /^[a-z_][a-z0-9_]{0,62}$/;

describe("sanitizeColumnNames", () => {
  it("snake-cases headers, dedupes, and keeps the original name", () => {
    expect(
      sanitizeColumnNames([
        "Order Date",
        "Revenue ($)",
        "",
        "123abc",
        "Order Date",
        "Café",
        "row_number",
      ]),
    ).toEqual([
      { name: "Order Date", sqlName: "order_date" },
      { name: "Revenue ($)", sqlName: "revenue" },
      { name: "", sqlName: "col" },
      { name: "123abc", sqlName: "col_123abc" },
      { name: "Order Date", sqlName: "order_date_2" },
      { name: "Café", sqlName: "cafe" },
      { name: "row_number", sqlName: "row_number_value" },
    ]);
  });

  it("truncates long names and still dedupes inside the limit", () => {
    const header = "A".repeat(80);
    const [first, second] = sanitizeColumnNames([header, header]);
    expect(first?.sqlName.length).toBeLessThanOrEqual(60);
    expect(second?.sqlName.length).toBeLessThanOrEqual(60);
    expect(first?.sqlName).not.toBe(second?.sqlName);
    expect(second?.sqlName.endsWith("_2")).toBe(true);
  });

  it("only produces safe identifiers", () => {
    const names = sanitizeColumnNames([
      "Select",
      "a-b",
      "  ",
      "9",
      "Hello World!",
      "___",
    ]);
    for (const column of names) {
      expect(column.sqlName).toMatch(SAFE_IDENT);
    }
    expect(new Set(names.map((column) => column.sqlName)).size).toBe(
      names.length,
    );
  });
});
