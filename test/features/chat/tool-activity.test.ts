import { describe, expect, it } from "vitest";

import { toolActivityFromPart } from "@/features/chat/tool-activity";

describe("toolActivityFromPart", () => {
  it("does not show raw tool error text", () => {
    const activity = toolActivityFromPart({
      type: "tool-querySheets",
      toolCallId: "call-1",
      state: "output-error",
      errorText:
        'Error: column "Order ID" does not exist Do not state numbers from this rejected query.',
      input: { sql: 'select "Order ID" from sheet_data.sales' },
    });
    const rendered = JSON.stringify(activity);
    expect(activity?.label).toBe("Couldn't run that query, trying again");
    expect(rendered).not.toMatch(/does not exist|Do not state numbers|select /);
    expect(activity).not.toHaveProperty("error");
  });

  it("shows the sheet name instead of the internal table", () => {
    const activity = toolActivityFromPart({
      type: "tool-querySheets",
      toolCallId: "call-2",
      state: "output-available",
      input: { sql: "select sum(units) from sheet_data.s_ba6cl5t1yc3j5b4f" },
      output: {
        sql: "select sum(units) from sheet_data.s_ba6cl5t1yc3j5b4f",
        sheets: [{ fileName: "units.csv", sheetName: "Units" }],
        truncated: false,
      },
    });
    expect(activity?.sql).toBe("select sum(units) from Units");
    expect(JSON.stringify(activity)).not.toContain("sheet_data.");
  });

  it("omits a rejected query from the visible parts", () => {
    const activity = toolActivityFromPart({
      type: "tool-querySheets",
      toolCallId: "call-3",
      state: "output-available",
      input: { sql: "select version()" },
      output: {
        ok: false,
        retryHint:
          'The function "version" is not allowed. Do not state numbers from this rejected query.',
      },
    });
    expect(activity?.label).toBe("Couldn't run that query, trying again");
    expect(activity).not.toHaveProperty("sql");
    expect(JSON.stringify(activity)).not.toMatch(
      /not allowed|Do not state numbers|version\(/i,
    );
  });
});
