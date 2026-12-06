import { describe, expect, it } from "vitest";

import { summarizeToolOutput } from "@/features/spreadsheet/tool-output-summary";

describe("summarizeToolOutput", () => {
  it("summarizes errors, files, rows, and row counts", () => {
    expect(summarizeToolOutput({ error: "bad" })).toBe("failed");
    expect(
      summarizeToolOutput({ ok: false, retryHint: "fix the column" }),
    ).toBe("failed");
    expect(summarizeToolOutput({ spreadsheets: [1, 2] })).toBe("2 files");
    expect(summarizeToolOutput({ rows: [1, 2, 3] })).toBe("3 rows");
    expect(summarizeToolOutput({ rowCount: 7 })).toBe("7 rows");
  });

  it("returns nothing for unknown shapes", () => {
    expect(summarizeToolOutput(null)).toBe("");
    expect(summarizeToolOutput([1])).toBe("");
    expect(summarizeToolOutput({ ok: true })).toBe("");
  });
});
