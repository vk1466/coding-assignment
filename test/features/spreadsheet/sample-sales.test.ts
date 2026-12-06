import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import {
  SAMPLE_SALES_CSV,
  SAMPLE_SALES_FILE_NAME,
} from "@/features/spreadsheet/sample-sales";

describe("sample sales sheet", () => {
  it("matches samples/sales.csv", () => {
    const file = readFileSync(
      path.join(process.cwd(), "samples/sales.csv"),
      "utf8",
    );
    expect(SAMPLE_SALES_FILE_NAME).toBe("sales.csv");
    expect(SAMPLE_SALES_CSV).toBe(file);
  });
});
